"""Deterministic rule engine. Every match is mapped back to an exact span of the input."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

from .lexicon import SIGNALS, SignalDef
from .textnorm import NormalizedText, fold_pattern, is_cyrillic

NEGATION_BEFORE = re.compile(
    r"(?:\bне|\bникому|\bни\s+кому|\bникогда\s+не|\bешкімге|\bешкимге|\bnever|\bdo\s+not|\bdon't|\bdont|\bnot)\s+(?:\w+\s+){0,2}$"
)
# Kazakh negation is a verb suffix: айт-па-ңыз, жібер-ме-ңіз, бер-ме-ңіз
NEGATION_INSIDE = re.compile(r"(?:^|\s)(?:не|никому|никогда|ешкімге|ешкимге|never|not|don't|dont)\s")
KK_NEGATED_VERB = re.compile(r"\b(?:аит|жибер|жаз|енгиз|корсет|бер|раста)(?:па|пе|ма|ме|ба|бе)\w*")


@dataclass
class Evidence:
    signal: str
    start: int
    end: int
    text: str


@dataclass
class RuleHit:
    signal: SignalDef
    evidence: list[Evidence] = field(default_factory=list)


@lru_cache(maxsize=1)
def _compiled() -> list[tuple[SignalDef, list[tuple[re.Pattern, tuple[str, ...]]]]]:
    out = []
    for sig in SIGNALS:
        pats = []
        for p in sig.patterns:
            if any(is_cyrillic(c) for c in p):
                pats.append((re.compile(fold_pattern(p), re.UNICODE), ("cyr", "tr")))
            else:
                pats.append((re.compile(p, re.UNICODE), ("lat",)))
        out.append((sig, pats))
    return out


# Strong negators negate a request anywhere earlier in the same sentence:
# "we will NEVER ask you to share your password", "банк НИКОГДА не попросит перевести на безопасный счёт"
SENTENCE_NEGATOR = re.compile(r"\b(?:never|никогда|ешкашан|ни\s+при\s+каких|не\s+просим|не\s+запрашиваем|не\s+попросит|сурамаимыз|отинбеимиз)\b")


def _sentence_prefix(view_text: str, start: int) -> str:
    cut = max(view_text.rfind(".", 0, start), view_text.rfind("!", 0, start),
              view_text.rfind("?", 0, start), view_text.rfind("\n", 0, start))
    return view_text[cut + 1: start]


def _negated(view_text: str, start: int, matched: str) -> bool:
    before = view_text[max(0, start - 30): start]
    if NEGATION_BEFORE.search(before) or NEGATION_INSIDE.search(matched):
        return True
    if SENTENCE_NEGATOR.search(_sentence_prefix(view_text, start)) or SENTENCE_NEGATOR.search(matched):
        return True
    return bool(KK_NEGATED_VERB.search(matched))


def run_rules(nt: NormalizedText) -> list[RuleHit]:
    views = nt.views()
    hits: list[RuleHit] = []
    for sig, pats in _compiled():
        seen: set[tuple[int, int]] = set()
        evid: list[Evidence] = []
        for rx, view_names in pats:
            for vn in view_names:
                view = views[vn]
                for m in rx.finditer(view.text):
                    if m.end() == m.start():
                        continue
                    if sig.negatable and _negated(view.text, m.start(), m.group()):
                        continue
                    # Trim trailing whitespace/punctuation from the span
                    s, e = m.start(), m.end()
                    while e > s and not view.text[e - 1].isalnum():
                        e -= 1
                    os_, oe = view.to_original(s, e)
                    if (os_, oe) in seen or oe <= os_:
                        continue
                    # Skip spans fully contained in an existing span for this signal
                    if any(a <= os_ and oe <= b for a, b in seen):
                        continue
                    seen.add((os_, oe))
                    evid.append(Evidence(sig.id, os_, oe, nt.original[os_:oe]))
        if evid:
            evid.sort(key=lambda e: e.start)
            hits.append(RuleHit(sig, evid))
    return hits
