# QORGAN — implementation status

_Last updated 2026-12-05, after the Qorgau AI redesign, the first CI runs on GitHub and the "I already replied" recovery steps. Every "DONE" names the test that proves it. A feature counts as DONE only when its real behaviour, its error handling and its tests all exist. Anything that has not been run is labelled as not run._

## How this was verified

| Check | Result | Command |
|---|---|---|
| Backend tests, SQLite | 120 passed | `cd backend && python -m pytest -q` |
| Backend tests, PostgreSQL 17 | 110 passed on the previous revision; not repeated for the 6 new edge/URL tests | `QORGAN_TEST_DATABASE_URL=postgresql+psycopg://… python -m pytest -q` |
| Backend tests inside the production API image (Python 3.12, Tesseract kaz/rus/eng) | passed on an earlier revision (109 tests); not repeated after the last changes | CI runs the suite on Python 3.12 with Tesseract |
| Lint (ruff, including bandit-style `S` rules) | clean | `cd backend && ruff check .` |
| Dependency audit | pip-audit: no known vulnerabilities; npm audit: 0 | `pip-audit -r requirements.lock`, `npm audit` |
| Web type-check and production build | passes, 30 routes plus the edge proxy | `cd web && npx tsc --noEmit && npm run build` |
| End-to-end (Playwright), desktop and Pixel 7 | 101 passed, 2 skipped (local dev servers, after the call companion; the 3 sign-up tests re-run after a backend restart cleared the 5-per-hour registration limit); the CI job runs the same suite against the full Docker stack | see [README](README.md#end-to-end-tests) |
| Accessibility (axe, WCAG 2.1 A/AA) on 18 pages, desktop and mobile, plus horizontal-overflow checks | no serious or critical violations | `web/e2e/a11y.spec.ts` |
| Android `:core` (JUnit, including a live round trip to the real API, and the call companion logic) | 24 run, 23 passed, 1 skipped (the live test without a backend) | `cd mobile/android && ./gradlew :core:test` |
| Android `:appcheck` (type-checks `app/` against Android 15 classes, manifest policy) | 4 passed | `./gradlew :appcheck:test` |
| iOS SMS-filter rules (reference evaluator for the Swift code) | 18 passed | `cd mobile/ios/reference && python -m pytest -q` |
| Backup → delete → restore drill | passed | `scripts/test_backup_restore.sh` |
| Hosted mode (`QORGAN_EDGE_SECRET`): API refuses calls without the secret, a browser registers, keeps its session and uploads a screenshot through `web/proxy.ts` | passed locally | `backend/tests/test_edge.py`, manual run described in `docs/DEPLOY.md` |
| Hosted demo on Vercel (web + API) | **live**: https://qorgan-dun.vercel.app; a scan, a link check, the Radar and the Academy were checked in a browser against it. No permanent database yet (see below). Render and Neon: not deployed | `docs/DEPLOY.md` |
| GitHub Actions CI | **all 6 jobs pass** (backend, web, e2e on the Docker stack, Android `:core`/`:appcheck` tests plus `:app:assembleDebug`, iOS `swift test` of `QorganCore`, SMS-filter reference) on commit 2cf9974 | `.github/workflows/ci.yml` |

## The 20 acceptance criteria

| # | Criterion | Status | Evidence and caveats |
|---|---|---|---|
| 1 | Users can submit suspicious text | **DONE** | `test_scams_flagged`, `test_legit_not_dangerous`; E2E `check.spec.ts` "anonymous message check explains a scam with evidence" (desktop and mobile) |
| 2 | The system can analyse Kazakh and Russian content | **IN PROGRESS** | Works end to end in kk, ru, en, mixed and Latin-script Kazakh (`test_scams_flagged`, `test_ocr_reads_russian_and_kazakh`). Sealed-set F1 is 1.0 for kk (n=12) and 0.88 for ru (n=29). **Open:** every sample is synthetic and team-written, and no native speaker has reviewed the Kazakh lexicons. Done means native review plus a consented real-world kk/ru evaluation set |
| 3 | The system explains the specific warning signals | **DONE** | Each signal carries a span in the original text and a trilingual explanation (`test_spans_always_exist_in_input`, `test_conversation_stages_and_message_index`); E2E asserts highlighted evidence and a "Why" section |
| 4 | Users can upload screenshots | **DONE** | `test_image_is_not_stored` (API); E2E "a screenshot is read by OCR and checked like a message" uploads a real PNG through the UI on desktop and mobile. Images are processed in memory, size- and type-checked (`test_image_sniffing_rejects_non_images_and_bombs`) |
| 5 | OCR extracts text correctly | **IN PROGRESS** | Tesseract (kaz+rus+eng) reads rendered Russian, Kazakh and dark-mode text (`test_ocr_reads_russian_and_kazakh`, `test_ocr_dark_mode_screenshot`). **Open:** accuracy on real phone screenshots (compression, emoji, chat bubbles, small fonts) has not been measured. It needs a consented screenshot set with character-error-rate reporting |
| 6 | Users can check suspicious URLs | **DONE** | Look-alike, punycode and typosquat analysis (`test_lookalike_domain_flagged`, `test_official_domain_not_flagged_as_typosquat`); E2E "link check reads the real owner of a look-alike address". Live inspection (fetching the page to read its title, content type and redirects) is on by default, has a per-check toggle, and is SSRF-hardened (11 tests in `test_ssrf_media.py`, using injected resolvers and openers). **Open:** it has never fetched a real site; the development stack ran with `QORGAN_URL_LIVE_INSPECTION=false` |
| 7 | The system communicates uncertainty honestly | **DONE** | Four verdicts with no "safe" verdict; `risk_index` is labelled as not a probability (`test_verdict_vocabulary_never_claims_safe`, `test_uncertainty_and_not_probability_note`, `test_short_text_is_insufficient_information`); E2E "an ordinary message gets a careful verdict, not a safety promise" |
| 8 | Results include actionable safety recommendations | **DONE** | Per-category playbooks plus source-cited official contacts. E2E asserts a "Source:" line on contacts. No support number appears without a public source (`test_contacts_are_source_cited`) |
| 9 | Users can complete an initial cybersecurity assessment | **DONE** | `test_diagnostic_flow`; E2E `academy.spec.ts` completes the diagnostic in the browser |
| 10 | The platform produces a personalised learning path | **DONE** | BKT per competency, then remediation-first selection (`test_bkt_moves_in_the_right_direction_and_is_bounded`, `test_selector_remediation_first_and_difficulty_matching`, `test_remediation_after_two_failures`); E2E shows 8 competency meters and a lesson path |
| 11 | Learning progress is persisted | **DONE** | Server-side storage (`test_lesson_to_mastery_and_xp_rules`, `test_reviews_due_and_answered`); E2E reloads the page and checks that progress survives |
| 12 | Streaks and XP update correctly | **DONE** | `test_streak_with_freezes`, `test_levels`, `test_lesson_to_mastery_and_xp_rules`. Repeat attempts earn no XP; reports never earn XP (`test_report_masks_pii_dedups_and_never_awards_xp`). E2E: XP 30, streak 1, and no XP for repeating the diagnostic |
| 13 | Daily learning tasks work | **DONE** | Daily quests and due spaced-repetition reviews (`test_quests_claim`, `test_scheduler_grows_and_resets`, `test_reviews_due_and_answered`) |
| 14 | The Scam Simulator is interactive | **DONE** | Inbox, red-flag spotting and branching scenarios, with tamper-proof scoring (`test_simulator_inbox_and_tamper`, `test_simulator_scenarios`, `test_spot_red_flag_scoring`); E2E plays and scores a round |
| 15 | User privacy controls work | **DONE** | History is opt-in, masked and encrypted; owner-only deletion; export; account deletion; opt-in leaderboard alias; family groups show no content (`test_privacy.py`, `test_family_privacy`, `test_leaderboard_is_opt_in_with_alias_only`, `test_retention_purge`); E2E "register, learn, export data and delete the account" |
| 16 | Admins can moderate reports | **DONE** | Consent, masking, clustering, and the rule that a single report is never a public accusation (`test_report_requires_login_and_consent`, `test_clustering_confidence_and_moderation`, `test_radar_k_anonymity`); RBAC (`test_rbac_admin_routes`); E2E "a user report reaches moderation and an admin verifies it" and "an analyst rejects a dataset sample" |
| 17 | Official threat information is source-verified | **IN PROGRESS** | Enforced: a threat cannot go public without `source_cited` or `verified` status (`test_public_threat_requires_sources`), and contacts need a source URL and a non-future check date (`test_contacts_are_source_cited`); E2E "scam radar only shows source-backed records". **Open:** all 8 seeded threats and every seeded contact are `source_cited`. Their URLs came from web searches made during development, and no human moderator has yet opened each page and promoted it to `verified` |
| 18 | The application works on mobile and desktop | **DONE** (web) | The full E2E suite runs at 1360×900 and on Pixel 7; no horizontal overflow on 12 pages; installable PWA with a share target. Native apps are tracked separately below and are **not built** |
| 19 | The production build passes tests | **DONE** (locally) | Production images built and the suite run against them (see the table above). **Open:** CI has never run because there is no remote |
| 20 | No primary interface element is merely decorative | **DONE** | Static audit, 2026-12-04: every `<button>` has a handler or submits a form; every internal link points to an existing route; every query parameter and anchor the UI links to (`?competency=`, `?mode=`, `/radar#id`) is read by its target page. The E2E suites drive the main controls of each flow |

**Summary:** 17 DONE, 3 IN PROGRESS (#2, #5, #17), 0 BLOCKED, 0 NOT IMPLEMENTED. #18 is DONE for the web app only. #19 is DONE: CI passes on GitHub.

## Components

| Component | State | Notes |
|---|---|---|
| Backend API (FastAPI, 89 operations) | Built and tested | `docs/API_SPECIFICATION.md`, `docs/openapi.json` |
| Detection engine (rules + ML + fusion) | Built and tested | See the benchmark caveats below |
| LLM explanations | **Not used** | `QORGAN_LLM_PROVIDER=none`. No message content goes to any third-party AI. A provider needs a reviewed privacy, consent and data-location plan first |
| Web app (28 routes, including admin) | Built and tested | Russian and Kazakh copy was written during development, without native-speaker review; it is pending that review |
| Admin console (13 tabs, permission-filtered) | Built and tested | English-only by design |
| Docker stack (nginx edge, web, api, Postgres, Redis) | Built and run | Read-only containers, all capabilities dropped, non-root |
| PWA share target | Working | Checked in a browser |
| Android share flow | **Builds in CI, not run on a device** | CI assembles the debug APK. No emulator or device run yet |
| iOS Share Extension + SMS filter | **Core package tested in CI, app not built** | `swift test` of `QorganCore` passes on macOS. The app and its extensions have no Xcode build or device run yet |
| Push notifications | Not implemented | Roadmap item 3 |
| Load testing | **Not done** | Only rate limiting was exercised (40 requests → 429 after 30) |

## Detection quality, honestly

- **Sealed test set** (n=60, written after tuning): hybrid precision 1.0, recall 0.867, F1 0.929, FPR 0. It has been evaluated more than once since engine changes were made (disclosed in `docs/BENCHMARK_REPORT.md`), so it is **no longer untouched**.
- **Development holdout** (n=111): F1 0.983. It was used for error analysis, so **this is not test performance**.
- All of the data is synthetic and team-written. These are regression numbers, not real-world accuracy, and they **must not be compared with other products**.
- **iOS on-device SMS filter:** train recall 0.538 with 0 false positives out of 389; holdout recall **0.136** (8/59) with 0 false positives out of 52. The filter is deliberately conservative: on-device rules catch only blatant cases, and the full check needs the user to share the message.

## Security review (Phase 6)

**In place**
- Argon2id passwords.
- Server-side sessions; cookies are `HttpOnly` and `SameSite=Lax`, plus `Secure` when `cookie_secure` is on, as in production.
- A CSRF header on every state change.
- RBAC permission map, tested route by route.
- Login lockout and rate limits per client IP. The edge nginx overwrites `X-Forwarded-For`, and uvicorn trusts only the proxy's fixed IP; verified that spoofed headers do not split rate-limit buckets.
- Strict CSP with no console errors.
- No-store on API responses.
- Validation errors never echo user input.
- SSRF-safe URL fetching: IP pinning, private and special ranges blocked, redirects re-checked.
- Image-bomb and type sniffing.
- PII masking before storage.
- Fernet encryption of stored excerpts.
- Audit log for admin actions.
- The bootstrap admin email is validated exactly as login validates it.
- Production disables the docs UI.

**Accepted or open risks**
- No external penetration test.
- Redis outage falls back to per-process rate limiting, which is weaker with several workers; the fallback is logged.
- Encryption keys come from environment variables, with no KMS.
- The privacy notice and policy are **drafts for legal review**. The hosting location must be confirmed by whoever operates the service.
- See `docs/THREAT_MODEL.md` for the full model.

## Web front end v2 (2026-12-05)

Built from the frontend product specification, on the existing API (no new endpoints were invented):

- Public site: landing page (hero, how it works, features, a live demo on invented examples, Academy, gamification, privacy, FAQ), login, registration with password confirmation, an honest forgot-password page (email recovery doesn't exist yet), and three-step onboarding.
- `/app`: Overview, Scanner (text, conversation, screenshot, link, QR), History (search, filter, confirmed delete), Academy (courses per competency, lessons with steps), Simulator, Challenges (missions, streak, badges, leaderboard), Radar (filters and a page per scheme with its public sources), Profile, Settings (language, privacy, notifications, password, export, account deletion), Family.
- Loading skeletons, error-with-retry and empty states on every data view; an offline banner.
- Spec deviations, on purpose: status colours have darker text variants so text meets WCAG AA. See `docs/DESIGN_SYSTEM.md`.

## Qorgau AI redesign (2026-12-05)

- Brand: Qorgau AI, "Сначала проверь. Потом доверяй.", Q-ring mark with a verification tick, Modern Digital Trust palette (#176B50), Inter only (Manrope and Onest dropped; Inter covers Kazakh letters). The brief's secondary grey #758078 is darkened to #646e67 for small text (AA).
- One shell for all pages; the home page is the live scanner. Scanner modes: message, link, screenshot (QR stays at `/app/scanner/qr`). The loading state lists only the stages the server runs (from `/health`) and shows each stage's real outcome after the response.
- Analysis report: risk level, scheme, conclusion, evidence kept apart as confirmed / found in the message / model estimate, highlighted fragments, expandable explanations, links, steps, official contacts.
- **"I already replied" recovery steps** (`GET /incident`, `content/incident_playbook.json`): for paying, sharing a code, entering card details or installing an app, ordered now / within the hour / today. Shown in dangerous and suspicious reports and at `/app/help`. Every number comes from a source-cited official contact (`test_incident_playbook_references_resolve_and_are_complete`, `test_incident_endpoint_serves_source_cited_contacts`; E2E "after a scam verdict the report tells what to do if you already replied").
- The scanner suggests the right mode when a lone link is pasted as a message or a whole message as a link; "Share the conclusion" shares the verdict and steps, never the original message (E2E checks the clipboard).
- Radar: editorial index with category filter and a freshness indicator from `last_confirmed` ("date not stated" when it is missing). Academy: overall progress and a course filter.

## Signature features (2026-12-05)

The positioning, the demo script and what we will measure are in [`docs/CONCEPT.md`](docs/CONCEPT.md).

- **"4 шага мошенника"**: the analysis result carries `anatomy`, the message placed on contact → trust → pressure → extraction from the rule signals (`STAGE_OF_SIGNAL` in `detection/lexicon.py`). The report shows the reached steps, the signs at each and what usually comes next; the home page teaches the model. Tests: `test_anatomy_places_signals_on_the_four_steps`, `test_anatomy_is_empty_without_risk_signals`, E2E "the report places a scam on the four steps of a scheme".
- **"Мне звонят" call mode** (`/app/call`): eight yes/no questions for use during a call; any "yes" on the last step means "hang up now", any earlier step means "hang up and call back on the official number". Runs in the browser only; the E2E test asserts that no request is made.

- **Call companion** for calls from unknown numbers ([`docs/CALL_COMPANION.md`](docs/CALL_COMPANION.md)): one question at a time with large buttons, a full-screen "hang up" after a yes on the last step, phrases to end the call, a number check that warns a displayed number can be faked, and an after-call summary. Web `/app/call` (`?unknown=1`), the artifact (`#call-unknown`) and Android: `CallGuardService` (call-screening role, Android 10+; allows every call, notifies for numbers not in contacts) and `CompanionActivity`. Android permissions are now INTERNET and POST_NOTIFICATIONS (`ManifestPolicyTest`). Tests: `CallCompanionTest` (6), E2E "call companion for an unknown number…". **Not yet run on a phone.**

## Hosted demo

Live at https://qorgan-dun.vercel.app (web) with the API at https://qorgan-api.vercel.app, deployed on every push to `main` (root directories `web` and `backend`). Known limits of this demo: **no permanent database** (SQLite in the function's `/tmp`; accounts and progress can disappear), **no screenshot OCR** (no Tesseract in Vercel's Python runtime; the scanner says so), rate limits are per function instance, and the servers are outside Kazakhstan (a banner says so). `docs/DEPLOY.md` also describes the Render + Neon option.

## Next priorities

The full plan, with done-criteria per task, is in [`docs/ROADMAP.md`](docs/ROADMAP.md). The first items:

1. **Permanent database** for the hosted demo (Neon connection string needed).
2. **Screenshot OCR in the hosted API**: move the API to a container host with Tesseract (Render or a host in Kazakhstan).
3. **Shared rate limits** (Redis) for serverless or multi-worker hosting, then a load test.
4. **Native-speaker review** of Kazakh and Russian, then a consented, double-annotated real-world evaluation set and a fresh sealed set.
5. **Moderator verification pass** over the seeded threats and contacts (`source_cited` → `verified`).
6. Email-based password recovery (needs an email provider).
