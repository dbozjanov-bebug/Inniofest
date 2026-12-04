"""Threat-intelligence retrieval over source-cited records."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from .textnorm import KAZAKH_FOLD, normalize

CONTENT = Path(__file__).resolve().parent.parent / "content"


def _fold_kw(kw: str) -> str:
    return normalize(kw).tr.text.strip()


def match_threats(records: list[dict], signal_ids: list[str], categories: list[str], text: str,
                  limit: int = 2) -> list[dict]:
    sig = set(signal_ids)
    cats = set(categories[:3])
    scored = []
    for r in records:
        ind = r.get("indicators") or {}
        kw_hits = [k for k in ind.get("keywords", []) if _fold_kw(k) and _fold_kw(k) in text]
        sig_hits = sig & set(ind.get("signals", []))
        cat_hit = r.get("category") in cats
        if not kw_hits or not (sig_hits or cat_hit):
            continue
        score = 2 * len(sig_hits) + len(kw_hits) + (1.5 if cat_hit else 0)
        if score < 3:
            continue
        scored.append((score, r, kw_hits))
    scored.sort(key=lambda x: -x[0])
    out = []
    for score, r, kw in scored[:limit]:
        out.append({
            "id": r["id"], "category": r["category"], "title": r["title"],
            "verification_status": r["verification_status"], "last_confirmed": r.get("last_confirmed"),
            "sources": r.get("sources", []), "recommended_actions": r.get("recommended_actions", {}),
            "match": {"score": round(score, 2), "keywords": kw},
        })
    return out


class StaticIntel:
    """File-backed intel (used for offline evaluation and as a fallback)."""

    def __init__(self, lang: str = "ru"):
        data = _sources()
        self._domains = {d["domain"]: d for d in data["domains"]}
        self._contacts = data["contacts"]
        self._threats = _threats()
        self.lang = lang

    def official_domains(self) -> dict[str, dict]:
        return self._domains

    def malicious_domains(self) -> set[str]:
        return set()

    def related_threats(self, signal_ids, categories, text) -> list[dict]:
        return match_threats([t for t in self._threats if t.get("is_public")], signal_ids, categories, text)

    def contacts_for(self, categories) -> list[dict]:
        return [c for c in self._contacts if c["category"] in categories]


@lru_cache(maxsize=1)
def _sources() -> dict:
    return json.loads((CONTENT / "official_sources.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _threats() -> list[dict]:
    return json.loads((CONTENT / "threats_seed.json").read_text(encoding="utf-8"))


__all__ = ["StaticIntel", "match_threats", "KAZAKH_FOLD"]
