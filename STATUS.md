# QORGAN — implementation status

_Last updated 2026-12-05, after the v2 web front end and the hosted-demo configuration. Every "DONE" names the test that proves it. A feature counts as DONE only when its real behaviour, its error handling and its tests all exist. Anything that has not been run is labelled as not run._

## How this was verified

| Check | Result | Command |
|---|---|---|
| Backend tests, SQLite | 116 passed | `cd backend && python -m pytest -q` |
| Backend tests, PostgreSQL 17 | 110 passed on the previous revision; not repeated for the 6 new edge/URL tests | `QORGAN_TEST_DATABASE_URL=postgresql+psycopg://… python -m pytest -q` |
| Backend tests inside the production API image (Python 3.12, Tesseract kaz/rus/eng) | passed on an earlier revision (109 tests); not repeated after the last changes | CI runs the suite on Python 3.12 with Tesseract |
| Lint (ruff, including bandit-style `S` rules) | clean | `cd backend && ruff check .` |
| Dependency audit | pip-audit: no known vulnerabilities; npm audit: 0 | `pip-audit -r requirements.lock`, `npm audit` |
| Web type-check and production build | passes, 29 routes plus the edge proxy | `cd web && npx tsc --noEmit && npm run build` |
| End-to-end (Playwright) against the full Docker stack, desktop and Pixel 7 | 83 passed | see [README](README.md#end-to-end-tests) |
| Accessibility (axe, WCAG 2.1 A/AA) on 16 pages, desktop and mobile, plus horizontal-overflow checks | no serious or critical violations | `web/e2e/a11y.spec.ts` |
| Android `:core` (JUnit, including a live round trip to the real API) | 18 passed | `cd mobile/android && ./gradlew :core:test` |
| Android `:appcheck` (type-checks `app/` against Android 15 classes, manifest policy) | 3 passed | `./gradlew :appcheck:test` |
| iOS SMS-filter rules (reference evaluator for the Swift code) | 18 passed | `cd mobile/ios/reference && python -m pytest -q` |
| Backup → delete → restore drill | passed | `scripts/test_backup_restore.sh` |
| Hosted mode (`QORGAN_EDGE_SECRET`): API refuses calls without the secret, a browser registers, keeps its session and uploads a screenshot through `web/proxy.ts` | passed locally | `backend/tests/test_edge.py`, manual run described in `docs/DEPLOY.md` |
| Deployment to Vercel + Render + Neon | **not run**: those services can't be reached from the build environment | `docs/DEPLOY.md` |
| GitHub Actions CI | **not run**: the repository has no remote yet | `.github/workflows/ci.yml` |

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

**Summary:** 17 DONE, 3 IN PROGRESS (#2, #5, #17), 0 BLOCKED, 0 NOT IMPLEMENTED. #18 is DONE for the web app only, and #19 is DONE locally only: CI has not run.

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
| Android share flow | **Type-checked, not built** | The Android SDK host (`dl.google.com`) was blocked in the development environment. No APK, emulator or device run |
| iOS Share Extension + SMS filter | **Not built, not run** | No Swift toolchain was available. Rules are tested through the Python reference |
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
- Spec deviations, on purpose: headings use **Onest** instead of Manrope (Manrope lacks Kazakh letters), and status colours have darker text variants so text meets WCAG AA. See `docs/DESIGN_SYSTEM.md`.

## Hosted demo

`docs/DEPLOY.md` describes a free demo on Vercel (web), Render (API) and Neon (Postgres), with `render.yaml`. The hosted demo shows a banner because those servers are outside Kazakhstan; a real launch needs hosting in Kazakhstan.

## Next priorities

1. **Run CI**: push to a remote and fix anything the macOS and Android jobs reveal. This is the first real Swift compile and the first APK build.
2. **Native-speaker review** of the Kazakh and Russian UI, lessons and detection lexicons. Then build a consented, double-annotated real-world evaluation set (`docs/ANNOTATION_GUIDELINES.md`), and a fresh sealed set written by someone who has not seen the rules.
3. **Moderator verification pass** over the seeded threats and contacts (`source_cited` → `verified`).
4. Measure **OCR on real screenshots**, with character error rate per language.
5. Load test the Docker stack; then managed key storage and a production hosting decision in Kazakhstan (location, backups, monitoring).
6. Email-based password recovery (needs an email provider), then remove the "not available yet" page.
