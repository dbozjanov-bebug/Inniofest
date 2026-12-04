"""Lightweight language identification for kk / ru / en and code-switched text.

Deliberately simple and transparent: script counts, Kazakh-specific letters, function-word
profiles, and detection of romanised (Latin-script) Russian/Kazakh. Returns the dominant
language plus a `mixed` flag; original-language evidence is preserved (no translation).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .textnorm import is_cyrillic

KK_LETTERS = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")
KK_WORDS = {
    "және", "сіз", "сізге", "сіздің", "үшін", "бар", "жоқ", "екен", "керек", "мен", "біз",
    "бұл", "осы", "қазір", "кейін", "арқылы", "немесе", "дейін", "туралы", "болып", "болады",
    "сәлем", "рахмет", "иә", "жоқ", "қалай", "неге", "кім", "ақша", "шот", "картаңыз",
    "құрметті", "тез", "бүгін", "ертең", "жібер", "айтыңыз", "емес", "деп", "да", "де",
}
RU_WORDS = {
    "и", "в", "не", "на", "что", "вы", "ваш", "ваша", "ваш", "вам", "для", "это", "по", "с",
    "как", "от", "у", "из", "за", "если", "или", "но", "уже", "только", "срочно", "здравствуйте",
    "пожалуйста", "мы", "я", "он", "она", "был", "будет", "есть", "нет", "да", "вас", "чтобы",
}
EN_WORDS = {
    "the", "and", "you", "your", "to", "of", "is", "for", "in", "on", "this", "that", "please",
    "we", "are", "have", "with", "will", "be", "account", "click", "code", "hello", "hi",
    "dear", "our", "it", "my", "me", "not", "now", "has", "been",
}
TRANSLIT_HINTS = {
    "vash", "vashu", "vashei", "kod", "srochno", "pozvonite", "karta", "kartu", "schet",
    "perevedite", "skazhite", "zdravstvuite", "zdravstvuyte", "pozhaluista", "parol",
    "siz", "sizdin", "kartanyz", "kodty", "aitynyz", "jiberiniz", "zhiberiniz", "tez",
    "shot", "shotynyz", "aqsha", "aksha", "salem", "rakhmet", "kerek", "bank", "nomer",
    "privet", "eto", "mama", "dengi", "nuzhno", "spasibo",
}
TRANSLIT_KK = {"siz", "sizdin", "kartanyz", "kodty", "aitynyz", "jiberiniz", "zhiberiniz",
               "shotynyz", "aqsha", "aksha", "salem", "rakhmet", "kerek", "tez"}

WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)


@dataclass
class LanguageResult:
    language: str  # kk | ru | en | mixed | unknown
    mixed: bool
    scripts: list[str] = field(default_factory=list)
    romanized: bool = False
    scores: dict[str, float] = field(default_factory=dict)
    components: list[str] = field(default_factory=list)


def identify(text: str) -> LanguageResult:
    words = [w.casefold() for w in WORD_RE.findall(text)]
    if not words:
        return LanguageResult("unknown", False)
    cyr = sum(1 for w in words if any(is_cyrillic(c) for c in w))
    lat = sum(1 for w in words if any("a" <= c <= "z" for c in w))
    scripts = []
    if cyr:
        scripts.append("cyrillic")
    if lat:
        scripts.append("latin")

    kk_letters = sum(1 for c in text if c in KK_LETTERS)
    kk = sum(1 for w in words if w in KK_WORDS) + sum(
        1 for w in words if any(c in KK_LETTERS for c in w)
    )
    ru = sum(1 for w in words if w in RU_WORDS and not any(c in KK_LETTERS for c in w))
    en = sum(1 for w in words if w in EN_WORDS)
    tr = sum(1 for w in words if w in TRANSLIT_HINTS)
    tr_kk = sum(1 for w in words if w in TRANSLIT_KK)

    # Cyrillic words with no Kazakh evidence lean Russian
    cyr_plain = sum(
        1 for w in words if any(is_cyrillic(c) for c in w) and not any(c in KK_LETTERS for c in w)
    )
    scores = {
        "kk": kk * 2.0 + kk_letters * 0.3 + tr_kk * 1.5,
        "ru": ru * 1.5 + cyr_plain * 0.4 + (tr - tr_kk) * 1.2,
        "en": en * 1.5 + max(0, lat - tr) * 0.4,
    }
    total = sum(scores.values()) or 1.0
    norm = {k: round(v / total, 3) for k, v in scores.items()}
    ranked = sorted(norm.items(), key=lambda kv: kv[1], reverse=True)
    top, second = ranked[0], ranked[1]
    components = [k for k, v in ranked if v >= 0.2]
    mixed = second[1] >= 0.25 and len(words) >= 3
    romanized = tr >= 1 and lat >= cyr
    if top[1] == 0:
        language = "unknown"
    elif mixed and {"kk", "ru"} <= set(components):
        language = "mixed"
    else:
        language = top[0]
    return LanguageResult(language, mixed, scripts, romanized, norm, components)
