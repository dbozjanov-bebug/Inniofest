# QORGAN AI — Threat Model (STRIDE)

_Scope: web app, API, detection engine, URL fetcher, admin platform, mobile shells. Version 0.1._

## Assets
1. User accounts and sessions.
2. Learning profiles (sensitive behaviourally, low financial value).
3. Opt-in analysis history and consented reports (may contain third-party PII even after masking).
4. Threat intelligence records & official contacts (integrity-critical: a tampered phone number turns QORGAN into a scam vector).
5. Model weights and lexicons (integrity: an attacker who whitelists their phrasing wins).
6. Admin capabilities.

## Trust boundaries
Browser/mobile ↔ API; API ↔ DB/Redis; API ↔ the public internet (URL fetcher); analysed content ↔ any LLM (future); moderators ↔ public Scam Radar.

## Threats and mitigations

| # | STRIDE | Threat | Mitigation (implemented unless marked) |
|---|---|---|---|
| T1 | S | Credential stuffing / brute force | argon2id; per-IP & per-account rate limits on login; generic error messages; security events logged |
| T2 | S | Session theft | Random 256-bit tokens, only SHA-256 hash stored; httpOnly + SameSite=Lax + Secure cookies; idle (7 d) & absolute (30 d) expiry; logout revokes server-side; "log out everywhere" |
| T3 | T | CSRF on state-changing requests | Double-submit token (`qorgan_csrf` cookie ↔ `X-CSRF-Token` header) on all non-GET authenticated routes |
| T4 | T | Malicious edit of official contacts / threat records | RBAC (`analyst`/`admin` only), audit log with before/after, verification status + source URL required for publication |
| T5 | T | Poisoning via community reports | Reports never auto-publish; moderation; duplicate clustering; single report ≠ public accusation; no phone numbers published |
| T6 | T | Dataset / model poisoning via feedback | Feedback enters a candidate pool; double annotation required; model retrain is offline & reviewed |
| T7 | R | Admin denies destructive action | Append-only audit log (actor, action, target, diff, IP hash, timestamp) |
| T8 | I | PII leakage from stored content | No raw storage by default; masking before persistence; Fernet encryption of excerpts; retention purge; export/delete endpoints |
| T9 | I | PII leakage to family/school | Family sees only coarse learning progress and only when the member opts in; no history/scans exposed; school analytics aggregate-only with k ≥ 5 (planned) |
| T10 | I | SSRF through URL inspection | Scheme/port allowlist, every DNS answer vetted, IP pinning, per-hop redirect re-validation, response caps, isolated egress namespace in prod |
| T11 | I | Prompt injection in analysed content | Content treated as data; injection phrases raise risk; no LLM by default; future LLM output schema-validated and spans re-verified |
| T12 | D | Resource exhaustion (huge images, decompression bombs, regex DoS) | Size & pixel limits; Pillow bomb guard; linear-time regexes (no nested quantifiers over user input); rate limits per IP/user; OCR timeout |
| T13 | E | Privilege escalation to admin | Role checked server-side on every admin route; roles changeable only by `admin`; admin cannot demote last admin; tested |
| T14 | I | Stored XSS from reports / content | React escaping; no `dangerouslySetInnerHTML` with user data; CSP headers; server never renders HTML from fetched pages (title only, text) |
| T15 | S | Phishing *of* QORGAN users using our brand | Official domains published in-app; we never send links in SMS; in-app notifications only |
| T16 | I | User enumeration | Registration/login return generic messages; timing equalised via dummy hash |
| T17 | T | Opening a suspicious link by accident | UI never renders analysed URLs as clickable links; shows defanged form (`hxxps://exa[.]mple`) |

## Incident response (summary)
1. Detect (security_events, error tracking alerts) → 2. Triage (severity matrix) → 3. Contain (revoke sessions, disable feature flag, rotate keys) → 4. Notify (users / authorised body per KZ law within required timelines — legal to confirm) → 5. Post-mortem in `docs/incidents/`.

## Residual risks / open items
- DNS rebinding between vetting and connection is mitigated by IP pinning; TLS certificate is still validated against the hostname.
- Native mobile apps not yet built or penetration-tested.
- No WAF / bot management in MVP.
- Third-party dependency CVE scanning runs in CI (`pip-audit`, `npm audit`) — results must be triaged.
