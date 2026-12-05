# QORGAN AI — Roadmap

Live implementation status is in [`../STATUS.md`](../STATUS.md). This file is the plan.

## Phase 0 — Research & definition ✔
PRD, competitive analysis, architecture, threat model, privacy draft, API spec, roadmap.

## Phase 1 — Foundation
Monorepo, FastAPI core, SQLAlchemy models, auth (argon2id, server sessions, CSRF), RBAC, rate limiting, audit log, design system, app shell, dashboard.

## Phase 2 — AI protection
Normalisation & language ID, PII masking, rules (kk/ru/en/translit), ML model + benchmark, risk fusion, explanations & playbooks, OCR, QR, URL analysis + SSRF-safe live inspection, threat intelligence, feedback, reports & moderation.

## Phase 3 — Academy
Diagnostic, BKT competency profile, next-best-lesson, remediation, spaced repetition, learning analytics.

## Phase 4 — Gamification
XP, levels, streaks + freeze, badges, daily quests, weekly challenge, seasons, leaderboards (opt-in), Scam Simulator (6 modes), family groups.

## Phase 5 — Mobile companion
PWA (installable, share target for text/URL/images, camera QR). Native Android share activity (Kotlin). iOS Share Extension + IdentityLookup Message Filter (Swift).

## Phase 6 — QA & production readiness
pytest (unit/integration/security), Playwright E2E incl. mobile viewport, axe accessibility checks, load smoke test, backup/restore test, Docker images, CI.

## MVP development plan (from 2026-12-05)

The product loop is detect → explain → protect → teach → measure → improve. Detect and explain are strong; the plan closes the gaps in protect (what to do after replying), measure (whether a check helped) and improve (feedback reaching the model). Estimates assume one developer.

### Stage 1: reliability (1–2 weeks)

| # | Task | Done when | State |
|---|---|---|---|
| 1.1 | Permanent database for the hosted demo (Neon) | Accounts, history and progress survive restarts; backend tests pass on PostgreSQL | Needs a connection string |
| 1.2 | Screenshot OCR in the hosted API (container host with Tesseract) | `/health` reports `ocr_available: true` on the live site; the screenshot E2E passes there | Needs a hosting decision |
| 1.3 | Shared rate limits (Redis) | 40 rapid requests hit 429 on the live site | Open |
| 1.4 | CI fully green, including the Android build | All six CI jobs pass; a debug APK is built | **Done** (2b08ed1) |
| 1.5 | Email password recovery | One-time, expiring link; tests | Needs an email provider |
| 1.6 | Monitoring: uptime, content-free error log, alerts | An API outage is noticed within minutes | Open |
| 1.7 | `STATUS.md` matches reality | | **Done** |

### Stage 2: scanner and analysis (3–6 weeks)

| # | Task | State |
|---|---|---|
| 2.1 | Consented real samples from reports, double-annotated (`ANNOTATION_GUIDELINES.md`), 300–500 kk/ru | Open |
| 2.2 | Native-speaker review of the Kazakh lexicons, then the UI | Needs a reviewer |
| 2.3 | New sealed test set written by someone who has not seen the rules; publish the protocol before any accuracy claim | Open |
| 2.4 | OCR on real phone screenshots, character error rate per language | Open |
| 2.5 | "I already replied" recovery steps (paid / code / card / app), ordered by urgency, official contacts only | **Done** (`/incident`, `/app/help`, in the report) |
| 2.6 | Suggest the right scanner mode for a lone link or a whole message | **Done** |
| 2.7 | Several screenshots of one chat analysed as one conversation | Open |
| 2.8 | Share the conclusion without the original message | **Done** |
| 2.9 | Feedback → analyst queue → dataset → retrain; a model ships only if it is no worse on the sealed set; version shown in the report | Open |
| 2.10 | Optional "what did you do?" question after a report, stored without content | Open |

### Signature features (what sets the project apart, see `CONCEPT.md`)

| # | Task | State |
|---|---|---|
| S.1 | "4 шага мошенника": every report places the message on contact → trust → pressure → extraction, with the signals found at each step and what usually comes next (`anatomy` in the analysis result); the same model on the home page | **Done** |
| S.2 | "Мне звонят" call mode: eight yes/no questions during a call, advice updates on each answer, nothing is sent to the server (`/app/call`) | **Done** |
| S.3 | On-device check: the JavaScript engine port (parity with the server engine on 1,705 messages and links) built into the site as an offline mode | Open |
| S.4 | Academy lesson on the four steps; diagnostic before and after it | Open |
| S.5 | Simulator debrief by step: where the user stopped, where they should have | Open |
| S.6 | Call companion (`CALL_COMPANION.md`): on Android 10+ a notification for calls from numbers not in contacts (call-screening role, never blocks a call, no contacts/call-log/SMS access) opens one-question-at-a-time mode; the same on the web (`/app/call?unknown=1`) and in the artifact. Remaining: test on real devices (Android 10, 13, 15) | **Done**, device test open |

### Stage 3: Radar (in parallel, 2–3 weeks)

3.1 Moderator verification of the 8 seeded threats. 3.2 A weekly review of official sources (National Bank, ARDFM, KZ-CERT, police, eGov); entries unconfirmed for a year go to an archive. 3.3 Regular moderation of user reports (the clustering and k ≥ 5 rule already exist). 3.4 Measure how often a check matches a Radar entry.

### Stage 4: Academy (3–4 weeks)

4.1 Native review of all lessons. 4.2 Four to five lessons per competency (now two), with practice on anonymised real samples from 2.1. 4.3 A one-to-two-minute exercise on the scheme just found, offered from the report. 4.4 Start measuring the 30-day retention check.

### Stage 5: distribution (after stages 1–2)

5.1 Android closed testing. 5.2 iOS TestFlight (only the core package is tested in CI today). 5.3 Hosting in Kazakhstan, required before real users. 5.4 Legal review of the privacy notice.

### Not planned

Automatic reading of WhatsApp, SMS or call-log permissions, complex family or social features, sending message content to third-party AI, accuracy claims without measurement.

## Later (prioritised)

1. Native-speaker review of all Kazakh content and lexicons; collect consented real-world kk samples → retrain and re-benchmark.
2. Independent evaluation set annotated by two external annotators; publish benchmark protocol; then comparative evaluation of available competitors.
3. Web push / FCM / APNs notifications for verified Scam Radar alerts.
4. Android build & instrumentation tests in CI; iOS build on macOS runner; store submissions.
5. School dashboard (aggregate-only, k-anonymity ≥ 5) and curriculum mapping.
6. Optional on-device model (ONNX Runtime Mobile) for offline checks.
7. Partner API (banks/telecom) with per-tenant keys, SLA, and data processing agreements.
8. Voice-transcript analysis (user-provided).
9. LLM explanation provider hosted in Kazakhstan after privacy/legal review.
