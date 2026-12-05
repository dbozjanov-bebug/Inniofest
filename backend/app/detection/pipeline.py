"""QORGAN detection pipeline.

ingest → validate → preprocess → language ID → normalise → (OCR) → PII mask → entities/URLs →
rules → threat intel → ML → context/conversation → risk fusion → explanation → actions.

The pipeline is deterministic given its inputs. It never sends content to third parties.
"""
from __future__ import annotations

import hashlib
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Protocol

from . import fetcher as fetcher_mod
from .entities import extract_entities, extract_urls
from .explain_texts import (
    CATEGORY_TEXT,
    GENERIC_ACTIONS,
    MANIPULATION_TEXT,
    NOTES_TEXT,
    PLAYBOOKS,
    SIGNAL_TEXT,
    UNCERTAINTY_TEXT,
    URL_SIGNAL_TEXT,
    VERDICT_TEXT,
)
from .langid import identify
from .lexicon import STAGE_OF_SIGNAL
from .ml import get_model
from .pii import mask
from .rules import RuleHit, run_rules
from .textnorm import normalize
from .url_analyzer import UrlReport, analyze_url

ENGINE_VERSION = "qorgan-engine-0.3"
VERDICTS = ("DANGEROUS", "SUSPICIOUS", "INSUFFICIENT_INFORMATION", "NO_OBVIOUS_THREAT_INDICATORS")
LANGS = ("en", "ru", "kk")
STRONG_CONTEXT = {"authority_claim", "urgency", "link_cta", "account_threat", "secrecy",
                  "family_emergency", "tech_support", "messenger_switch", "loan_cancellation",
                  "prize_lure", "callback_request", "marketplace_payment", "gov_payment_lure"}


class IntelProvider(Protocol):
    def official_domains(self) -> dict[str, dict]: ...
    def malicious_domains(self) -> set[str]: ...
    def related_threats(self, signal_ids: list[str], categories: list[str], text: str) -> list[dict]: ...
    def contacts_for(self, categories: list[str]) -> list[dict]: ...


class NullIntel:
    def official_domains(self) -> dict[str, dict]:
        return {}

    def malicious_domains(self) -> set[str]:
        return set()

    def related_threats(self, signal_ids, categories, text) -> list[dict]:
        return []

    def contacts_for(self, categories) -> list[dict]:
        return []


@dataclass
class Message:
    text: str
    sender: str = "other"  # other | me


@dataclass
class PipelineOptions:
    lang: str = "ru"
    channel: str = "other"
    live_url_inspection: bool = False
    fetch_timeout: float = 4.0
    fetch: Callable[[str], fetcher_mod.LiveResult] | None = None
    max_urls: int = 5


@dataclass
class Timings:
    stages: dict[str, float] = field(default_factory=dict)
    _t: float = field(default_factory=time.perf_counter)

    def mark(self, name: str) -> None:
        now = time.perf_counter()
        self.stages[name] = round((now - self._t) * 1000, 2)
        self._t = now


def _lang(lang: str) -> str:
    return lang if lang in LANGS else "ru"


def _content_hash(text: str) -> str:
    nt = normalize(text)
    return hashlib.sha256(" ".join(nt.tr.text.split()).encode()).hexdigest()


def _url_dict(rep: UrlReport, lang: str) -> dict:
    return {
        "input": rep.input,
        "defanged": rep.defanged,
        "host": rep.host,
        "host_unicode": rep.host_unicode,
        "registrable_domain": rep.registrable_domain,
        "is_official": rep.is_official,
        "official_organization": rep.official_organization,
        "verdict": rep.verdict,
        "risk": rep.risk,
        "known_malicious": rep.known_malicious,
        "signals": [
            {"id": s.id, "label": URL_SIGNAL_TEXT.get(s.id, {}).get(lang, s.id), "detail": s.detail,
             "weight": s.weight}
            for s in rep.signals
        ],
        "live": rep.live,
    }


def _apply_live(rep: UrlReport, live: fetcher_mod.LiveResult, intel: IntelProvider) -> UrlReport:
    rep.live = live.to_dict()
    if not live.ok or not live.final_url:
        return rep
    from .url_analyzer import UrlSignal

    final = analyze_url(live.final_url, intel.official_domains(), intel.malicious_domains())
    if final.registrable_domain and final.registrable_domain != rep.registrable_domain:
        rep.signals.append(UrlSignal("redirects_elsewhere", 0.2, final.registrable_domain))
        for s in final.signals:
            if s.id not in {x.id for x in rep.signals}:
                rep.signals.append(s)
        rep.is_official = rep.is_official and final.is_official
    if live.tls and live.tls.get("age_days") is not None and live.tls["age_days"] < 7:
        rep.signals.append(UrlSignal("new_certificate", 0.15, f"{live.tls['age_days']} days"))
    risk = 1.0
    for s in rep.signals:
        risk *= 1 - s.weight
    rep.risk = round(1 - risk, 3) if not rep.is_official else min(round(1 - risk, 3), 0.1)
    if rep.risk >= 0.55 or rep.known_malicious:
        rep.verdict = "DANGEROUS"
    elif rep.risk >= 0.25:
        rep.verdict = "SUSPICIOUS"
    return rep


def _drop_neutralised(hits: list[RuleHit]) -> list[RuleHit]:
    """A request span that overlaps a benign 'never share this code' span is not a request."""
    benign = [(e.start, e.end) for h in hits if h.signal.kind == "benign" for e in h.evidence]
    if not benign:
        return hits
    out = []
    for h in hits:
        if h.signal.kind == "risk" and h.signal.negatable:
            ev = [e for e in h.evidence if not any(a < e.end and e.start < b for a, b in benign)]
            if not ev:
                continue
            h = RuleHit(h.signal, ev)
        out.append(h)
    return out


def _rule_score(hits: list[RuleHit]) -> tuple[float, bool, bool]:
    prod = 1.0
    critical = False
    benign = 0.0
    for h in hits:
        sig = h.signal
        if sig.kind == "benign":
            benign = max(benign, -sig.weight)
            continue
        if sig.kind == "context":
            continue
        w = sig.weight
        if len(h.evidence) > 1:
            w = min(0.95, w * 1.1)
        prod *= 1 - w
        critical = critical or sig.critical
    score = 1 - prod
    if benign and not critical:
        score *= 1 - benign
    if _weak_only(hits):
        score = min(score, 0.28)
    return score, critical, benign > 0


def _weak_only(hits: list[RuleHit]) -> bool:
    """Exactly one weak, non-critical lure with fewer than 3 distinct cues (e.g. only 'urgent')."""
    risk_hits = [h for h in hits if h.signal.kind == "risk"]
    return (len(risk_hits) == 1 and not risk_hits[0].signal.critical
            and risk_hits[0].signal.weight < 0.35 and len(risk_hits[0].evidence) < 3)


def _categories(hits: list[RuleHit], url_reports: list[UrlReport]) -> list[str]:
    votes: dict[str, float] = {}
    for h in hits:
        if h.signal.kind != "risk":
            continue
        for i, c in enumerate(h.signal.categories):
            votes[c] = votes.get(c, 0) + h.signal.weight * (1.0 if i == 0 else 0.6)
    if any(r.verdict != "NO_OBVIOUS_THREAT_INDICATORS" for r in url_reports):
        votes["phishing"] = votes.get("phishing", 0) + max(r.risk for r in url_reports) * 0.8
    ids = {h.signal.id for h in hits}
    # Context refinements
    if "authority_claim" in ids and ("gov_payment_lure" in ids):
        votes["fake_government"] = votes.get("fake_government", 0) + 0.3
    if "otp_request" in ids and "gov_payment_lure" in ids:
        votes["fake_government"] = votes.get("fake_government", 0) + 0.2
    return [c for c, _ in sorted(votes.items(), key=lambda kv: kv[1], reverse=True)]


def _stage_analysis(messages: list[Message], offsets: list[tuple[int, int]], hits: list[RuleHit]) -> dict:
    per_msg: list[set[str]] = [set() for _ in messages]
    for h in hits:
        stage = STAGE_OF_SIGNAL.get(h.signal.id)
        if not stage:
            continue
        for ev in h.evidence:
            for idx, (a, b) in enumerate(offsets):
                if a <= ev.start < b and messages[idx].sender != "me":
                    per_msg[idx].add(stage)
    order = {"contact": 0, "trust": 1, "pressure": 2, "extraction": 3}
    sequence = []
    for idx, stages in enumerate(per_msg):
        for st in sorted(stages, key=order.get):
            sequence.append((idx, st))
    first = {}
    for idx, st in sequence:
        first.setdefault(st, idx)
    staged = (
        "extraction" in first
        and ("pressure" in first or "trust" in first or "contact" in first)
        and len({i for i, _ in sequence}) >= 2
        and min(first.get("pressure", 99), first.get("trust", 99), first.get("contact", 99)) <= first["extraction"]
    )
    return {
        "messages": [{"index": i, "sender": m.sender, "stages": sorted(per_msg[i], key=order.get)}
                     for i, m in enumerate(messages)],
        "staged_pattern": staged,
    }


STAGE_ORDER = ("contact", "trust", "pressure", "extraction")


def _anatomy(hits: list[RuleHit]) -> dict:
    """Where the text sits on the four-step path every scheme follows: contact, trust, pressure, extraction.

    Built only from risk signals that fired, with the signal ids per step, so the UI can show which
    words put the message on which step. `furthest` is the latest step reached, or None.
    """
    by_stage: dict[str, list[str]] = {st: [] for st in STAGE_ORDER}
    for h in hits:
        st = STAGE_OF_SIGNAL.get(h.signal.id)
        if st and h.signal.kind == "risk" and h.signal.id not in by_stage[st]:
            by_stage[st].append(h.signal.id)
    reached = [st for st in STAGE_ORDER if by_stage[st]]
    return {"stages": [{"id": st, "signals": by_stage[st]} for st in STAGE_ORDER],
            "reached": reached, "furthest": reached[-1] if reached else None}


def _span_out(ev, offsets: list[tuple[int, int]] | None) -> dict:
    out = {"start": ev.start, "end": ev.end, "text": ev.text}
    if offsets:
        for idx, (a, b) in enumerate(offsets):
            if a <= ev.start < b:
                out["message_index"] = idx
                break
    return out


def analyze_text(
    text: str | None,
    intel: IntelProvider | None = None,
    options: PipelineOptions | None = None,
    messages: list[Message] | None = None,
    source: str = "text",
    ocr_info: dict | None = None,
) -> dict:
    intel = intel or NullIntel()
    opts = options or PipelineOptions()
    lang = _lang(opts.lang)
    tm = Timings()

    # 1–3 ingest / validate / preprocess (original preserved for spans)
    offsets: list[tuple[int, int]] | None = None
    if messages:
        parts, offsets, pos = [], [], 0
        for m in messages:
            t = m.text.strip()
            parts.append(t)
            offsets.append((pos, pos + len(t)))
            pos += len(t) + 2
        text = "\n\n".join(parts)
    text = text or ""
    tm.mark("ingest")

    # 4 language identification
    li = identify(text)
    tm.mark("language_id")
    # 5 normalisation
    nt = normalize(text)
    tm.mark("normalize")
    # 7 PII masking (masked text is what may be persisted downstream)
    masked, pii_spans = mask(text)
    tm.mark("pii_mask")
    # 8 entities & URLs
    entities = extract_entities(text)
    url_ents = extract_urls(text)[: opts.max_urls]
    official = intel.official_domains()
    malicious = intel.malicious_domains()
    url_reports = [analyze_url(u.value, official, malicious) for u in url_ents]
    if opts.live_url_inspection and url_reports:
        fetch = opts.fetch or (lambda u: fetcher_mod.inspect(u, timeout=opts.fetch_timeout))
        for rep in url_reports:
            if not rep.is_official:
                _apply_live(rep, fetch(rep.normalized), intel)
    tm.mark("entities_urls")
    # 9 rules
    hits = _drop_neutralised(run_rules(nt))
    tm.mark("rules")
    signal_ids = [h.signal.id for h in hits]
    # 11 ML
    model = get_model()
    ml_score = model.score(text) if (model and text.strip()) else None
    tm.mark("ml")

    # 12 context
    rule_score, critical, benign = _rule_score(hits)
    url_score = max((r.risk for r in url_reports), default=0.0)
    categories = _categories(hits, url_reports)
    conversation = None
    if messages and len(messages) >= 2:
        conversation = _stage_analysis(messages, offsets or [], hits)
        if conversation["staged_pattern"]:
            categories = ["multi_stage"] + [c for c in categories if c != "multi_stage"]
    # 10 threat intel (after categories are known)
    threat_matches = intel.related_threats(signal_ids, categories, nt.tr.text)
    tm.mark("context_intel")

    # 13 risk fusion
    evidence = 1 - (1 - rule_score) * (1 - url_score)
    if ml_score is not None:
        fused = 0.75 * evidence + 0.25 * ml_score if evidence > 0.05 else 0.45 * ml_score
    else:
        fused = evidence
    if _weak_only(hits) and url_score < 0.25 and (ml_score or 0) < 0.8:
        fused = min(fused, 0.29)
    injection = "prompt_injection" in signal_ids
    ids = set(signal_ids)
    critical_ids = {h.signal.id for h in hits if h.signal.critical}
    escalate = (
        (critical and (ids & STRONG_CONTEXT or url_score >= 0.4))
        or len(critical_ids) >= 2
        or any(r.known_malicious for r in url_reports)
        or any(r.verdict == "DANGEROUS" for r in url_reports) and evidence >= 0.3
        or bool(conversation and conversation["staged_pattern"])
    )
    notes: list[str] = []
    disagreement = False
    word_count = len(text.split())
    if escalate or fused >= 0.6:
        verdict = "DANGEROUS"
        fused = max(fused, 0.7)
    elif fused >= 0.3 or any(r.verdict == "DANGEROUS" for r in url_reports):
        verdict = "SUSPICIOUS"
    elif word_count < 5 and not url_reports:
        verdict = "INSUFFICIENT_INFORMATION"
        notes.append("short_text")
    else:
        verdict = "NO_OBVIOUS_THREAT_INDICATORS"
    if ml_score is not None and ml_score >= 0.8 and evidence < 0.15 and word_count >= 5:
        disagreement = True
        notes.append("disagree_ml_high")
        if verdict == "NO_OBVIOUS_THREAT_INDICATORS":
            verdict = "SUSPICIOUS"
            fused = max(fused, 0.3)
    elif ml_score is not None and ml_score <= 0.2 and evidence >= 0.6:
        disagreement = True
        notes.append("disagree_ml_low")
    if injection:
        notes.append("injection")
        if verdict in ("NO_OBVIOUS_THREAT_INDICATORS", "INSUFFICIENT_INFORMATION"):
            verdict = "SUSPICIOUS"
            fused = max(fused, 0.35)
    if ocr_info and ocr_info.get("low_confidence"):
        notes.append("ocr_low")
        if verdict == "NO_OBVIOUS_THREAT_INDICATORS":
            verdict = "INSUFFICIENT_INFORMATION"
    if opts.live_url_inspection and any(r.live and not r.live.get("ok") for r in url_reports):
        notes.append("live_unavailable")
    if url_reports and all(r.is_official for r in url_reports) and verdict != "DANGEROUS":
        notes.append("official_domain")
    notes.append("not_probability")
    risk_index = int(round(100 * min(1.0, fused)))
    tm.mark("fusion")

    # Uncertainty: how many independent components point the same way
    agree = sum([
        rule_score >= 0.3,
        url_score >= 0.25,
        (ml_score or 0) >= 0.6,
        bool(threat_matches),
    ])
    if verdict in ("DANGEROUS", "SUSPICIOUS"):
        level = "high" if agree >= 2 and not disagreement else ("medium" if agree >= 1 else "low")
    elif verdict == "INSUFFICIENT_INFORMATION":
        level = "low"
    else:
        level = "medium" if (ml_score is not None and ml_score < 0.3) else "low"

    # 14 explanations (every span is a verified substring of `text`)
    reasons = []
    manip: dict[str, None] = {}
    for h in sorted(hits, key=lambda h: -h.signal.weight):
        if h.signal.kind == "context" and verdict == "NO_OBVIOUS_THREAT_INDICATORS":
            continue
        title, why = SIGNAL_TEXT.get(h.signal.id, {}).get(lang, (h.signal.id, ""))
        spans = []
        for ev in h.evidence:
            assert text[ev.start:ev.end] == ev.text, "span integrity violated"
            spans.append(_span_out(ev, offsets))
        reasons.append({
            "signal": h.signal.id,
            "kind": h.signal.kind,
            "title": title,
            "why": why,
            "strength": "high" if h.signal.weight >= 0.45 else ("medium" if h.signal.weight >= 0.2 else "low"),
            "critical": h.signal.critical,
            "spans": spans,
        })
        if h.signal.manipulation and h.signal.kind in ("risk", "injection"):
            manip[h.signal.manipulation] = None
    anatomy = _anatomy(hits)
    tm.mark("explain")

    # 15 actions
    primary = categories[0] if categories and verdict in ("DANGEROUS", "SUSPICIOUS") else None
    if primary and primary in PLAYBOOKS:
        pb = PLAYBOOKS[primary]
        actions = pb["actions"][lang]
        contacts = intel.contacts_for(pb["contacts"])
        competency = pb["competency"]
    else:
        actions = GENERIC_ACTIONS.get(verdict, GENERIC_ACTIONS["SUSPICIOUS"])[lang]
        contacts = intel.contacts_for(["bank_fraud"]) if verdict == "SUSPICIOUS" else []
        competency = "phishing" if url_reports else "social_engineering"
    tm.mark("actions")

    return {
        "engine_version": ENGINE_VERSION,
        "model_version": model.info.version if model else None,
        "source": source,
        "channel": opts.channel,
        "text": text,
        "masked_text": masked,
        "pii_found": sorted({p.kind for p in pii_spans}),
        "verdict": verdict,
        "verdict_label": VERDICT_TEXT[verdict][lang],
        "risk_index": risk_index,
        "category": primary,
        "category_label": CATEGORY_TEXT.get(primary, {}).get(lang) if primary else None,
        "categories": [{"id": c, "label": CATEGORY_TEXT[c][lang]} for c in categories[:4] if c in CATEGORY_TEXT],
        "language": {"detected": li.language, "mixed": li.mixed, "scripts": li.scripts,
                     "romanized": li.romanized, "scores": li.scores},
        "reasons": reasons,
        "manipulation_patterns": [{"id": m, "label": MANIPULATION_TEXT[m][lang]} for m in manip if m in MANIPULATION_TEXT],
        "urls": [_url_dict(r, lang) for r in url_reports],
        "entities": [{"kind": e.kind, "start": e.start, "end": e.end, "value": e.value}
                     for e in entities if e.kind in ("url", "app", "amount", "handle", "phone")],
        "threat_matches": threat_matches,
        "actions": actions,
        "contacts": contacts,
        "uncertainty": {"level": level, "text": UNCERTAINTY_TEXT[level][lang],
                        "notes": [{"id": n, "text": NOTES_TEXT[n][lang]} for n in notes]},
        "components": {
            "rules": round(rule_score, 3), "ml": round(ml_score, 3) if ml_score is not None else None,
            "url": round(url_score, 3), "intel": bool(threat_matches), "benign_signal": benign,
        },
        "disagreement": disagreement,
        "injection_detected": injection,
        "conversation": conversation,
        "anatomy": anatomy,
        "ocr": ocr_info,
        "academy": {"competency": competency},
        "content_hash": _content_hash(text),
        "signal_ids": signal_ids,
        "timings_ms": tm.stages,
    }


def analyze_single_url(url: str, intel: IntelProvider | None = None,
                       options: PipelineOptions | None = None) -> dict:
    """URL-only check: the URL is the content."""
    return analyze_text(url.strip(), intel, options, source="url")
