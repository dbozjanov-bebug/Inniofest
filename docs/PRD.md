# QORGAN AI — Product Requirements Document

_Version 0.1 (MVP) · 2026-12-04 · Slogan: "Think. Verify. Stay Protected." / «Күмәндан. Тексер. Қорған.»_

## 1. Problem

Phone and messenger fraud in Kazakhstan is high-volume and fast-changing: impersonation of the National Bank, banks' "security services", eGov (abuse of real 1414 SMS codes), fake fines sites, marketplace "receive payment" links and fraudulent loans (see `COMPETITIVE_ANALYSIS.md` and the threat records in `backend/app/content/threats_seed.json`). Network-level blocking by operators and the National Bank Anti-Fraud Centre stops a share of attacks, but every successful scam ends with a **person making a decision**. Most people get no help at the moment of doubt and no training afterwards.

## 2. Vision and differentiation

QORGAN closes the loop **DETECT → EXPLAIN → PROTECT → TEACH → MEASURE → IMPROVE**:

1. **Detect** — hybrid engine (rules + ML + URL/QR + OCR + threat intelligence) for text, screenshots, links and QR codes, in kk / ru / mixed / en.
2. **Explain** — exact suspicious spans that exist in the submitted text, named manipulation patterns, honest uncertainty.
3. **Protect** — category playbook with safe actions and source-cited official contacts.
4. **Teach** — the analysis links to the Academy lesson for the competency involved.
5. **Measure** — Bayesian Knowledge Tracing per competency, retention checks.
6. **Improve** — feedback → moderated dataset → re-evaluated model; reports → moderated threat records.

## 3. Users and personas

| Persona | Context | Job to be done |
|---|---|---|
| **Aigerim, 34, accountant, Almaty** | Receives Kazakh/Russian SMS from "banks" and WhatsApp calls | "When a message makes me anxious, help me decide in 30 seconds whether to act." |
| **Serik, 67, retired teacher, Shymkent** | Kazakh-first, low digital confidence, family worries | "Let me check something without embarrassment, and tell me who to call." |
| **Dana, 16, school student** | Telegram, games, "easy money" job offers | "Make learning about scams not boring; let me prove I'm good at it." |
| **Marat, 41, parent** | Wants family safety without spying | "Help my parents and kids learn, without reading their messages." |
| **School IT/teacher** | Needs curriculum + aggregate progress | "Run a cyber-literacy module and see class-level progress." |
| **Bank / telecom partner** | Wants fewer victims, lower call-centre load | "Embed explainable checks and education in our app." |

## 4. Segments, market sizing method (TAM/SAM/SOM)

Numbers are **methodology only** — we do not publish estimates we have not sourced.
- **TAM:** smartphone users in Kazakhstan × share using messengers (source: Bureau of National Statistics / operator reports — to be collected).
- **SAM:** adults + teens reachable through kk/ru channels and partner distribution (banks, operators, schools).
- **SOM (3 yrs):** partner-distributed installs + school licences × measured activation rate from pilots.

## 5. MVP scope (in)

Web platform (19 surfaces listed in the master prompt), anonymous scanning without account, account features (history opt-in, Academy, gamification, family), admin platform with RBAC, PWA share target for Android, native Android share activity and iOS share/message-filter extension source code, API v1 with OpenAPI.

## 6. Out of MVP scope

Voice transcript analysis, push notifications (web push/APNs/FCM), default SMS handler on Android, school dashboard UI (API placeholder only), deepfake media analysis, third-party LLM explanations (abstraction exists, disabled), billing.

## 7. Functional requirements → acceptance criteria

The 20 acceptance criteria from the master prompt are tracked in `STATUS.md` with DONE / IN PROGRESS / BLOCKED / NOT IMPLEMENTED, each linked to the test that proves it.

Key behavioural requirements:
- Four verdicts: `DANGEROUS`, `SUSPICIOUS`, `INSUFFICIENT_INFORMATION`, `NO_OBVIOUS_THREAT_INDICATORS`. Never "safe". The risk index (0–100) is labelled as **not a probability**.
- Every evidence span must be a substring of the submitted content at the returned offsets (enforced by code + tests).
- When components disagree (ML vs rules), the result says so.
- Learning XP is never awarded for scanning or for unverified reports.

## 8. Non-functional requirements

- Privacy: no raw message/screenshot storage by default; PII masking before any persistence; user deletion and export; consent for sharing.
- Security: OWASP ASVS L2 targets; argon2id; server-side sessions; CSRF; rate limiting; SSRF-safe URL inspection; prompt-injection detection.
- Performance: p95 text analysis < 300 ms server-side (excluding live URL inspection and OCR).
- Accessibility: WCAG 2.1 AA targets; keyboard navigation; colour is never the only risk signal.
- Localisation: UI and learning content in kk, ru, en. Kazakh content requires native-speaker review (tracked in admin Language Quality).

## 9. Business model (summary — see `STRATEGY.md`)

Free core safety (scanning, explanations, playbooks, Academy basics) forever. Premium (family groups extras, advanced challenges), school licences (curriculum + aggregate analytics), B2B2C SDK/API for banks and operators. **We never sell or monetise communication data.**

## 10. Success metrics

- Activation: % new users completing diagnostic.
- Learning: median mastery gain per competency after 2 weeks; 30-day retention-check accuracy.
- Protection: % analyses where the user chose the recommended action (self-reported), FP/FN feedback rate.
- Trust: % users enabling optional history (signals trust, not a target to maximise).
