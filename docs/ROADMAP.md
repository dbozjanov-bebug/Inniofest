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

## After MVP (prioritised)
1. Native-speaker review of all Kazakh content and lexicons; collect consented real-world kk samples → retrain and re-benchmark.
2. Independent evaluation set annotated by two external annotators; publish benchmark protocol; then comparative evaluation of available competitors.
3. Web push / FCM / APNs notifications for verified Scam Radar alerts.
4. Android build & instrumentation tests in CI; iOS build on macOS runner; store submissions.
5. School dashboard (aggregate-only, k-anonymity ≥ 5) and curriculum mapping.
6. Optional on-device model (ONNX Runtime Mobile) for offline checks.
7. Partner API (banks/telecom) with per-tenant keys, SLA, and data processing agreements.
8. Voice-transcript analysis (user-provided).
9. LLM explanation provider hosted in Kazakhstan after privacy/legal review.
