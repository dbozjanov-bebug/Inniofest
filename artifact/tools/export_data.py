"""Export the backend's detection rules, texts, model and Academy content for the in-browser build.

Run from the repository root:  python3 artifact/tools/export_data.py
Python regexes are converted to JavaScript (`u` flag) so that \\w, \\W, \\b and \\d keep
Python's Unicode meaning. Every converted pattern is checked to compile in Node by
artifact/tools/parity.mjs.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

import numpy as np  # noqa: E402
import tldextract  # noqa: E402

from app.detection import entities, explain_texts as E, langid, lexicon, pii, rules, textnorm, url_analyzer  # noqa: E402
from app.detection import pipeline  # noqa: E402
from app import gamification as gm  # noqa: E402
from app.learning import bkt, scheduler, simulator as simmod  # noqa: E402

W = r"\p{L}\p{N}_"


def py2js(p: str) -> str:
    """Translate a Python `re` pattern to a JavaScript one for the `u` flag."""
    out: list[str] = []
    i, in_cls, n = 0, False, len(p)
    while i < n:
        c = p[i]
        if c == "\\":
            nxt = p[i + 1]
            i += 2
            if in_cls:
                if nxt == "w":
                    out.append(W)
                elif nxt == "d":
                    out.append(r"\p{Nd}")
                elif nxt in "WDSbB":
                    raise ValueError(f"unsupported class escape \\{nxt} in {p!r}")
                elif nxt.isalnum() or nxt in "\\]^-[":
                    out.append("\\" + nxt)
                else:
                    out.append(nxt if nxt not in "/" else "\\/")
            else:
                if nxt == "w":
                    out.append(f"[{W}]")
                elif nxt == "W":
                    out.append(f"[^{W}]")
                elif nxt == "d":
                    out.append(r"\p{Nd}")
                elif nxt == "D":
                    out.append(r"\P{Nd}")
                elif nxt == "b":
                    out.append(f"(?:(?<=[{W}])(?![{W}])|(?<![{W}])(?=[{W}]))")
                elif nxt == "B":
                    out.append(f"(?:(?<=[{W}])(?=[{W}])|(?<![{W}])(?![{W}]))")
                elif nxt == "A":
                    out.append("^")
                elif nxt == "Z":
                    out.append("$")
                elif nxt.isalnum() or nxt in "^$\\.*+?()[]{}|/":
                    out.append("\\" + nxt)
                else:  # identity escape of a non-syntax character: invalid with the u flag
                    out.append(nxt)
            continue
        if not in_cls and c == "[":
            in_cls = True
            out.append(c)
            i += 1
            if i < n and p[i] == "^":
                out.append("^")
                i += 1
            if i < n and p[i] == "]":
                out.append("\\]")
                i += 1
            continue
        if in_cls and c == "]":
            in_cls = False
        if not in_cls and p.startswith("(?P<", i):
            out.append("(?<")
            i += 4
            continue
        out.append(c)
        i += 1
    return "".join(out)


def rx(pattern: re.Pattern) -> dict:
    flags = "u"
    if pattern.flags & re.IGNORECASE:
        flags += "i"
    if pattern.flags & re.MULTILINE:
        flags += "m"
    return {"source": py2js(pattern.pattern), "flags": flags}


def lang3(d):
    return {k: d[k] for k in ("en", "ru", "kk")}


# ---------------------------------------------------------------- engine
signals = []
for s in lexicon.SIGNALS:
    pats = []
    for p in s.patterns:
        if any(textnorm.is_cyrillic(c) for c in p):
            pats.append({"source": py2js(textnorm.fold_pattern(p)), "views": ["cyr", "tr"]})
        else:
            pats.append({"source": py2js(p), "views": ["lat"]})
    signals.append({"id": s.id, "weight": s.weight, "categories": list(s.categories), "manipulation": s.manipulation,
                    "critical": s.critical, "negatable": s.negatable, "kind": s.kind, "patterns": pats})

coef = np.load(ROOT / "backend/app/ml_model/weights.npz")
c = coef["coef"].astype(np.float32)
nz = np.nonzero(c)[0]
model_meta = json.loads((ROOT / "backend/app/ml_model/model.json").read_text())
# float32 values written with enough digits to round-trip exactly
model = {"meta": model_meta, "n_features": 2 ** 18, "intercept": float(coef["intercept"][0]),
         "idx": [int(x) for x in np.diff(np.concatenate([[0], nz]))],  # delta-encoded
         "w": [float(np.format_float_positional(c[x], unique=True, precision=9)) for x in nz]}

ext = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)
suffixes = list(ext._get_tld_extractor().public_tlds)  # ICANN section only, as the backend uses

engine = {
    "version": pipeline.ENGINE_VERSION,
    "signals": signals,
    "stage_of_signal": lexicon.STAGE_OF_SIGNAL,
    "strong_context": sorted(pipeline.STRONG_CONTEXT),
    "negation": {
        "before": rx(rules.NEGATION_BEFORE), "inside": rx(rules.NEGATION_INSIDE),
        "kk_verb": rx(rules.KK_NEGATED_VERB), "sentence": rx(rules.SENTENCE_NEGATOR),
    },
    "entities": {"url": rx(entities.URL_RE), "amount": rx(entities.AMOUNT_RE), "apps": list(entities.APPS)},
    "pii": {k: rx(getattr(pii, k)) for k in ("PHONE_RE", "INTL_PHONE_RE", "CARD_RE", "IIN_RE", "IBAN_RE", "EMAIL_RE",
                                               "OTP_RE", "OTP_CONTEXT_RE")},
    "pii_labels": pii.LABELS,
    "url": {
        "shorteners": sorted(url_analyzer.SHORTENERS), "free_hosting": sorted(url_analyzer.FREE_HOSTING),
        "risky_tlds": sorted(url_analyzer.RISKY_TLDS), "exec_ext": rx(url_analyzer.EXEC_EXT),
        "lure_words": rx(url_analyzer.LURE_WORDS), "suffixes": suffixes,
    },
    "norm": {
        "kazakh_fold": {chr(k): v for k, v in textnorm.KAZAKH_FOLD.items()},
        "lat_to_cyr": textnorm.LAT_TO_CYR, "cyr_to_lat": textnorm.CYR_TO_LAT,
        "leet_to_cyr": textnorm.LEET_TO_CYR, "leet_to_lat": textnorm.LEET_TO_LAT,
        "translit_multi": textnorm.TRANSLIT_MULTI, "translit_single": textnorm.TRANSLIT_SINGLE,
        "vowels_lat": "".join(sorted(textnorm.VOWELS_LAT)), "invisible": "".join(sorted(textnorm.INVISIBLE)),
    },
    "langid": {k: sorted(getattr(langid, k)) for k in ("KK_LETTERS", "KK_WORDS", "RU_WORDS", "EN_WORDS",
                                                       "TRANSLIT_HINTS", "TRANSLIT_KK")},
    "texts": {
        "category": E.CATEGORY_TEXT, "generic_actions": E.GENERIC_ACTIONS, "manipulation": E.MANIPULATION_TEXT,
        "notes": E.NOTES_TEXT, "playbooks": E.PLAYBOOKS, "signal": E.SIGNAL_TEXT, "uncertainty": E.UNCERTAINTY_TEXT,
        "url_signal": E.URL_SIGNAL_TEXT, "verdict": E.VERDICT_TEXT,
    },
    "model": model,
}

content = ROOT / "backend/app/content"
sources = json.loads((content / "official_sources.json").read_text("utf-8"))
threats = json.loads((content / "threats_seed.json").read_text("utf-8"))
intel = {"domains": sources["domains"], "contacts": sources["contacts"],
         # the API only matches and shows public records that cite a source or were verified
         "threats": [t for t in threats if t.get("is_public") and t.get("verification_status") in ("source_cited", "verified")]}

ac = content / "academy"
academy = {
    "competencies": json.loads((ac / "competencies.json").read_text("utf-8")),
    "diagnostic": json.loads((ac / "diagnostic.json").read_text("utf-8")),
    "lessons": json.loads((ac / "lessons_a.json").read_text("utf-8")) + json.loads((ac / "lessons_b.json").read_text("utf-8")),
    "simulator": json.loads((ac / "simulator.json").read_text("utf-8")),
    "bkt": {"p_init": bkt.DEFAULT.p_init, "p_transit": bkt.DEFAULT.p_transit, "p_slip": bkt.DEFAULT.p_slip,
            "p_guess": bkt.DEFAULT.p_guess, "mastery": bkt.MASTERY_THRESHOLD, "demastery": bkt.DEMASTERY_THRESHOLD,
            "remediation_after": bkt.REMEDIATION_AFTER_FAILURES},
    "scheduler": {"min_ease": scheduler.MIN_EASE, "max_ease": scheduler.MAX_EASE, "max_interval": scheduler.MAX_INTERVAL_DAYS},
    "sim": {"inbox_size": simmod.INBOX_SIZE, "mastery_size": simmod.MASTERY_SIZE,
            "unlock_competent": simmod.MASTERY_UNLOCK_COMPETENT, "pass": simmod.PASS},
    "xp": gm.XP_RULES,
    "badges": gm.BADGES,
}

out = ROOT / "artifact/data"
out.mkdir(exist_ok=True)
for name, obj in (("engine", engine), ("intel", intel), ("academy", academy)):
    (out / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(name, (out / f"{name}.json").stat().st_size, "bytes")
