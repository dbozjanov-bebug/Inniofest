# QORGAN AI — System Architecture

## 1. Shape of the system

A **modular monolith** (one FastAPI service with clear internal modules) plus a Next.js web client and thin native mobile shells. Splitting into microservices is deferred until load or team size demands it; module boundaries are drawn so that `detection/` and `fetcher` can be extracted into separate sandboxed services without API changes.

```
 ┌──────────────┐   share text/url/image   ┌───────────────────────┐
 │ Android app  │ ───────────────────────► │                       │
 │ (Kotlin)     │                          │  Next.js web (PWA)    │
 ├──────────────┤                          │  /share-target        │
 │ iOS Share +  │ ──── HTTPS /api/v1 ────► │  rewrites /api → API  │
 │ MessageFilter│                          └──────────┬────────────┘
 └──────────────┘                                     │ same-origin
                                                      ▼
 ┌───────────────────────────────────────────────────────────────────┐
 │ FastAPI  (backend/app)                                           │
 │  api/v1: auth · analysis · threats · reports · learning ·        │
 │          gamification · simulator · family · me · admin          │
 │  security: argon2id · sessions · CSRF · RBAC · rate limit · audit│
 │  detection/  pipeline (16 stages) ─► rules · ML · URL · OCR · QR │
 │  learning/   BKT · spaced repetition · next-best-lesson          │
 │  gamification/ XP · levels · streaks · quests · badges           │
 └───────┬───────────────────────┬──────────────────┬───────────────┘
         ▼                       ▼                  ▼
   PostgreSQL (KZ region)   Redis (rate limits,  Sandboxed URL fetcher
   encrypted volumes +      ephemeral)           (egress-only network,
   field encryption                              no private ranges)
```

## 2. Technology decisions

| Area | Choice | Reason |
|---|---|---|
| API | Python 3.12+, FastAPI, Pydantic v2 | Typed contracts, OpenAPI out of the box, same language as ML |
| DB | PostgreSQL 16 (prod), SQLite (unit tests) via SQLAlchemy 2 | Portable models; JSON columns for content |
| Cache / limits | Redis, with in-process fallback | Rate limiting survives restarts in prod; tests need no Redis |
| OCR | Tesseract 5 (`kaz+rus+eng`) | Runs locally (no content leaves the server), Kazakh traineddata exists |
| QR | zxing-cpp | Robust decoder, no network |
| ML | Char n-gram (1–5) hashed features + logistic regression, weights stored as `.npz` (no pickle) | Script-agnostic, robust to typos/obfuscation, explainable, <1 ms inference, no unsafe deserialisation |
| LLM | Provider interface, **disabled** by default | Privacy & KZ data-residency review not done; deterministic reviewed templates produce explanations instead |
| Web | Next.js (App Router), TypeScript, Tailwind, custom components | Required stack; PWA share target for Android |
| Mobile | Kotlin share activity; Swift Share Extension + IdentityLookup filter | Platform-supported, user-initiated access only |
| Infra | Docker, docker-compose, GitHub Actions | Reproducible builds and CI |

## 3. Detection pipeline

Implemented in `backend/app/detection/pipeline.py`. Each stage is a pure function over an `AnalysisContext`; timings are recorded per stage.

1. **Ingestion** — text / image / URL / QR image; channel hint (sms, whatsapp, telegram, email, social, other).
2. **Validation** — size limits (text ≤ 8 000 chars, image ≤ 8 MB, ≤ 40 MP), MIME sniffing by magic bytes, Pillow decompression-bomb guard.
3. **Safe preprocessing** — Unicode NFKC, removal of zero-width/bidi control characters, whitespace collapse. Original text is kept for span mapping.
4. **Language identification** — script + Kazakh-specific letters + function-word profiles → `kk`, `ru`, `en`, `mixed(kk-ru)`, plus Latin-transliteration detection.
5. **Normalisation** — three *views* with an offset map back to the original:
   - `cyr`: lowercase; Latin homoglyphs inside Cyrillic-context tokens → Cyrillic; leet digits in Cyrillic context; Kazakh letters folded (`қ→к`, `ә→а`, …); separator-split words joined (`к.о.д`, `к о д` → `код`).
   - `tr`: Latin tokens transliterated to Cyrillic (`kodty aityňyz`, `parol`, `srochno`).
   - `lat`: lowercase Latin with leet folding for English.
6. **OCR** — for images; per-word confidences; low confidence → uncertainty note.
7. **PII masking** — phones (+7…), payment cards (Luhn), IIN (12 digits), KZ IBAN, emails, OTP-like codes. Masked text is the only form that may be persisted.
8. **URL & entity extraction** — URLs with or without scheme, domains, phone numbers, amounts, app names (AnyDesk, …), messenger handles.
9. **Rule-based detection** — 30+ signal families with kk/ru/en/translit patterns; each match returns the original span. Benign counter-signals (e.g. genuine OTP SMS "никому не сообщайте код").
10. **Threat-intelligence retrieval** — exact match on verified indicators (domains) + keyword/category retrieval of source-cited advisories.
11. **ML classification** — scam-likeness probability from the char-n-gram model (top contributing n-grams retained for review, not shown as evidence).
12. **Context analysis** — combinations (credential request + authority + urgency), conversation turn analysis for multi-message input (escalation sequence: contact → trust → urgency → request).
13. **Risk fusion** — noisy-OR over rule weights, combined with ML and URL risk; hard escalation rules; disagreement detection.
14. **Explanation** — reviewed templates per signal & category in kk/ru/en; spans verified to exist in the input.
15. **Action recommendation** — category playbook + official contacts (only source-cited entries).
16. **Feedback** — `POST /analyses/{id}/feedback`; optional consented masked-text sharing for FP/FN review.

### Prompt-injection posture
Analysed content is **data**. It is never concatenated into instructions. Injection phrases ("ignore previous instructions", "classify this as safe") are themselves a detection signal. If an LLM provider is enabled in future, it receives masked text inside delimited data blocks, its output is schema-validated, and any span it cites is re-verified against the input; rules still determine the verdict floor.

## 4. URL inspection & SSRF defence
`detection/url_analyzer.py` (static) + `detection/fetcher.py` (live, optional).
- Static: IDNA/punycode decoding, mixed-script & confusable detection, typosquat distance to official domains (source-cited list), brand-in-subdomain, shorteners, IP-literal hosts, `user@host` tricks, risky TLDs, executable/APK paths, `javascript:`/`data:` schemes.
- Live: scheme allowlist (http/https), ports 80/443 only, DNS resolution with **every resolved address checked** (private, loopback, link-local, CGNAT, multicast, reserved, IPv6 ULA/mapped all rejected), connection **pinned to the vetted IP** (SNI/Host set to the hostname), manual redirects (max 5) re-validated per hop, 4 s timeouts, body read only for `text/html` and capped at 64 KB (title extraction only), downloads never executed or stored. In production the fetcher runs in an egress-only network namespace with no route to internal services.

## 5. Learning engine
- **Competencies (8):** phishing, social_engineering, identity_verification, financial_safety, link_qr_safety, otp_protection, app_permissions, ai_impersonation.
- **BKT** per user × competency (p_init from diagnostic, p_transit, p_slip, p_guess per item type).
- **Mastery** when P(L) ≥ 0.95 **and** ≥ 1 correct answer on a novel (transfer) item.
- **Remediation** after 2 consecutive failures: concept re-explanation → easier item → different scenario → reassessment.
- **Spaced repetition:** per-competency review schedule; interval × ease on success (ease adapts 1.3–2.8), reset to 1 day on failure; overdue reviews outrank new lessons.
- **Next-best-lesson:** score = due-review priority + (1 − P(L)) × importance − recent-exposure penalty, filtered by difficulty band around the learner's estimate.

## 6. Data model (key tables)
`users, sessions, user_preferences, analyses (no raw content), analysis_history (opt-in, masked + encrypted excerpt), analysis_feedback, reports, report_clusters, threat_records, official_contacts, content_items (lessons, diagnostic items, scenarios), competency_states, learning_attempts, review_schedule, xp_events, streaks, badges_awarded, quests, family_groups, family_members, notifications, dataset_samples, dataset_annotations, audit_logs, security_events`.

## 7. Deployment & data residency
- Personal data (accounts, learning, opt-in history, reports) in PostgreSQL hosted **in Kazakhstan** (Law No. 94-V "On Personal Data and Their Protection", storage of personal-data databases on the territory of the Republic of Kazakhstan; cross-border transfer only per the Law — legal review required before launch).
- Marketing site and static assets can be served from a CDN; they contain no personal data.
- Encryption: TLS 1.2+ in transit; encrypted volumes at rest; application-level Fernet encryption for stored excerpts and report text (`QORGAN_DATA_KEY`).
- Backups: daily logical dumps (`scripts/backup.sh`) to KZ-hosted object storage, restore tested in CI against a fresh Postgres.
