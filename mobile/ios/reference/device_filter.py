"""Reference evaluator for the iOS on-device SMS filter rules.

This is the tested specification. mobile/ios/QorganCore/Sources/QorganCore/DeviceFilter.swift
is a line-for-line port and must keep the same semantics:

1. text = NFKC(text).lower().replace("ё", "е")
2. a rule matches if any of its patterns has a match that is not negated
   (negatable rules only: a negation pattern found in the 25 chars before the match
   or inside the match itself cancels that match)
3. score = sum of weights of matched rules
4. junk  = score >= junk_threshold and at least one matched rule is critical or is suspicious_link
"""
from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

RULES_PATH = Path(__file__).resolve().parents[1] / "QorganCore/Sources/QorganCore/Resources/filter_rules.json"


@dataclass(frozen=True)
class Decision:
    junk: bool
    score: float
    matched: tuple[str, ...]


class DeviceFilter:
    def __init__(self, path: Path = RULES_PATH):
        cfg = json.loads(path.read_text(encoding="utf-8"))
        self.version = cfg["version"]
        self.threshold = cfg["junk_threshold"]
        self.requires = set(cfg["junk_requires_any_of"])
        self.window = cfg["negation_window_chars"]
        self.negations = [re.compile(p) for p in cfg["negations"]]
        self.rules = [(r["id"], r["weight"], r["critical"], r["negatable"], [re.compile(p) for p in r["patterns"]])
                      for r in cfg["rules"]]

    @staticmethod
    def normalize(text: str) -> str:
        return unicodedata.normalize("NFKC", text).lower().replace("ё", "е")

    def _negated(self, text: str, start: int, end: int) -> bool:
        ctx = text[max(0, start - self.window):end]
        return any(n.search(ctx) for n in self.negations)

    def decide(self, text: str) -> Decision:
        t = self.normalize(text)
        matched, score, gate = [], 0.0, False
        for rid, weight, critical, negatable, pats in self.rules:
            hit = any(not (negatable and self._negated(t, m.start(), m.end()))
                      for p in pats for m in p.finditer(t))
            if hit:
                matched.append(rid)
                score += weight
                gate = gate or (critical and "critical" in self.requires) or rid in self.requires
        score = round(score, 4)
        return Decision(junk=score >= self.threshold and gate, score=score, matched=tuple(matched))
