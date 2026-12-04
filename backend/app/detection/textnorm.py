"""Script-aware normalisation with offset maps back to the original text.

The analysed text is never rewritten for the user. Instead we build *views* — normalised
strings in which every character remembers which slice of the original it came from — so
that any regex match on a view can be reported as an exact span of the submitted text.

Offsets are Unicode code-point offsets (Python `str` indexing). Clients that use UTF-16
(JavaScript) must convert, e.g. by slicing `Array.from(text)`.

Views
-----
cyr : lowercase; Latin homoglyphs and leet digits inside Cyrillic-context tokens mapped to
      Cyrillic; Kazakh letters folded to their nearest Russian letter (қ→к, ә→а, …) so one
      pattern covers kk, ru and mixed text. Pure-Latin tokens stay Latin (brand names).
tr  : like cyr, but pure-Latin tokens are transliterated to Cyrillic (romanised Russian /
      Kazakh: "kodty aitynyz", "srochno perevedite").
lat : lowercase Latin; Cyrillic homoglyphs inside Latin-context tokens mapped to Latin;
      leet digits/symbols folded (p@ssw0rd → password). Used for English patterns, brand
      and app names.
Both views drop zero-width/bidi controls, apply NFKC per character, collapse whitespace and
join words that were split letter-by-letter ("к о д", "s.m.s").
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

INVISIBLE = {
    "\u200B", "\u200C", "\u200D", "\u2060", "\uFEFF", "\u00AD", "\u180E", "\u200E", "\u200F", "\u202A", "\u202B", "\u202C", "\u202D", "\u202E", "\u2066", "\u2067", "\u2068", "\u2069",
}

KAZAKH_FOLD = str.maketrans({
    "ә": "а", "ғ": "г", "қ": "к", "ң": "н", "ө": "о", "ұ": "у", "ү": "у", "һ": "х",
    "і": "и", "ё": "е", "й": "и",
})

# Latin letters that look like Cyrillic ones (lowercase after casefold)
LAT_TO_CYR = {
    "a": "а", "b": "в", "c": "с", "e": "е", "h": "н", "k": "к", "m": "м", "o": "о",
    "p": "р", "t": "т", "x": "х", "y": "у", "i": "і",
}
CYR_TO_LAT = {
    "а": "a", "в": "b", "с": "c", "е": "e", "н": "h", "к": "k", "м": "m", "о": "o",
    "р": "p", "т": "t", "х": "x", "у": "y", "і": "i", "ј": "j", "ѕ": "s",
}
LEET_TO_CYR = {"0": "о", "3": "з", "4": "ч", "6": "б", "@": "а", "$": "с"}
LEET_TO_LAT = {"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s"}

# Romanisation → Cyrillic (Russian common chat translit + Kazakh Latin 2021 letters).
TRANSLIT_MULTI = [
    ("shch", "щ"), ("sch", "щ"), ("sh", "ш"), ("ch", "ч"), ("zh", "ж"), ("kh", "х"),
    ("ts", "ц"), ("ya", "я"), ("yu", "ю"), ("yo", "е"), ("ia", "я"), ("iu", "ю"),
]
TRANSLIT_SINGLE = {
    "a": "а", "b": "б", "v": "в", "g": "г", "d": "д", "e": "е", "z": "з", "i": "и",
    "k": "к", "l": "л", "m": "м", "n": "н", "o": "о", "p": "п", "r": "р", "s": "с",
    "t": "т", "u": "у", "f": "ф", "h": "х", "c": "ц", "w": "в", "q": "к", "j": "ж",
    "x": "кс", "y": "ы",
    # Kazakh Latin (2021) letters
    "ä": "ә", "ğ": "г", "ı": "ы", "ñ": "ң", "ö": "ө", "ş": "ш", "ü": "ү", "ū": "ұ",
    "ç": "ч",
}
VOWELS_LAT = set("aeiouäöüıū")

TOKEN_RE = re.compile(r"[^\W_]+(?:[@$][^\W_]+)*", re.UNICODE)
# Letters split one-by-one by a single separator: "к о д", "s.m.s", "п-а-р-о-л-ь"
SPLIT_WORD_RE = re.compile(r"(?<![^\W_])[^\W\d_](?:[ .\-_*·][^\W\d_]){2,}(?![^\W_])", re.UNICODE)


def is_cyrillic(ch: str) -> bool:
    return "Ѐ" <= ch <= "ӿ" or "Ԁ" <= ch <= "ԯ"


def is_latin(ch: str) -> bool:
    return ("a" <= ch.lower() <= "z") or ch.lower() in "äğıñöşüūç"


@dataclass
class View:
    text: str
    starts: list[int]
    ends: list[int]

    def to_original(self, s: int, e: int) -> tuple[int, int]:
        if e <= s:
            return self.starts[s], self.starts[s]
        return self.starts[s], self.ends[e - 1]


class _Builder:
    def __init__(self) -> None:
        self.chars: list[str] = []
        self.starts: list[int] = []
        self.ends: list[int] = []

    def emit(self, out: str, start: int, end: int) -> None:
        for ch in out:
            self.chars.append(ch)
            self.starts.append(start)
            self.ends.append(end)

    def build(self) -> View:
        return View("".join(self.chars), self.starts, self.ends)


def _nfkc_lower(ch: str) -> str:
    return unicodedata.normalize("NFKC", ch).casefold()


def _transliterate_token(token: str, offset: int, b: _Builder) -> None:
    low = token.casefold()
    i = 0
    n = len(low)
    while i < n:
        matched = False
        for src, dst in TRANSLIT_MULTI:
            if low.startswith(src, i):
                b.emit(dst.translate(KAZAKH_FOLD), offset + i, offset + i + len(src))
                i += len(src)
                matched = True
                break
        if matched:
            continue
        ch = low[i]
        if ch == "y" and i > 0 and low[i - 1] in VOWELS_LAT:
            out = "и"  # й folded
        elif ch.isdigit():
            out = ch
        else:
            out = TRANSLIT_SINGLE.get(ch, ch)
        b.emit(out.translate(KAZAKH_FOLD), offset + i, offset + i + 1)
        i += 1


def _split_word_spans(text: str) -> set[int]:
    """Indices of separator characters to drop because they split a single word."""
    drop: set[int] = set()
    for m in SPLIT_WORD_RE.finditer(text):
        for i in range(m.start(), m.end()):
            if not text[i].isalpha():
                drop.add(i)
    return drop


def _build(text: str, mode: str) -> View:
    b = _Builder()
    drop = _split_word_spans(text)
    tokens = {m.start(): m for m in TOKEN_RE.finditer(text)}
    i = 0
    last_space = True
    n = len(text)
    while i < n:
        if i in drop or text[i] in INVISIBLE:
            i += 1
            continue
        tok = tokens.get(i)
        if tok is not None:
            word = tok.group()
            # A split-up word ("к о д") arrives as single letters; gather the whole span
            letters = [c for c in word]
            n_cyr = sum(1 for c in letters if is_cyrillic(c))
            n_lat = sum(1 for c in letters if is_latin(c))
            if mode in ("cyr", "tr"):
                if n_cyr == 0 and n_lat > 0 and mode == "tr":
                    _transliterate_token(word, i, b)
                elif n_cyr == 0:
                    for j, ch in enumerate(word):
                        b.emit(_nfkc_lower(ch), i + j, i + j + 1)
                else:
                    for j, ch in enumerate(word):
                        low = _nfkc_lower(ch)
                        if n_cyr >= 1 and low in LAT_TO_CYR:
                            low = LAT_TO_CYR[low]
                        elif n_cyr >= 2 and low in LEET_TO_CYR:
                            low = LEET_TO_CYR[low]
                        b.emit(low.translate(KAZAKH_FOLD), i + j, i + j + 1)
            else:  # lat
                for j, ch in enumerate(word):
                    low = _nfkc_lower(ch)
                    if n_lat >= 1 and low in CYR_TO_LAT and n_lat >= n_cyr:
                        low = CYR_TO_LAT[low]
                    elif n_lat >= 2 and low in LEET_TO_LAT:
                        low = LEET_TO_LAT[low]
                    b.emit(low, i + j, i + j + 1)
            i = tok.end()
            last_space = False
            continue
        ch = text[i]
        if ch.isspace():
            if not last_space:
                b.emit(" ", i, i + 1)
                last_space = True
            i += 1
            continue
        b.emit(_nfkc_lower(ch), i, i + 1)
        last_space = False
        i += 1
    return b.build()


@dataclass
class NormalizedText:
    original: str
    cyr: View
    tr: View
    lat: View

    def views(self) -> dict[str, View]:
        return {"cyr": self.cyr, "tr": self.tr, "lat": self.lat}


def normalize(text: str) -> NormalizedText:
    return NormalizedText(
        original=text, cyr=_build(text, "cyr"), tr=_build(text, "tr"), lat=_build(text, "lat")
    )


def fold_pattern(pattern: str) -> str:
    """Apply the cyr-view letter folding to a hand-written (already lowercase) regex.

    Only letters are translated; regex escapes such as \\W or \\B are left untouched."""
    return pattern.translate(KAZAKH_FOLD)


def strip_invisible(text: str) -> str:
    return "".join(ch for ch in text if ch not in INVISIBLE)


def has_mixed_script_tokens(text: str) -> bool:
    for m in TOKEN_RE.finditer(text):
        w = m.group()
        if any(is_cyrillic(c) for c in w) and any("a" <= c.lower() <= "z" for c in w):
            return True
    return False
