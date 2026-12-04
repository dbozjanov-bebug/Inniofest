# QORGAN API specification

Generated from the application's OpenAPI schema by `scripts/gen_api_spec.py` (78 paths, 89 operations).
The machine-readable schema is `docs/openapi.json`; a running API serves it at `/api/v1/openapi.json`; the interactive `/api/v1/docs` page exists only outside production.

## Conventions

- Base path `/api/v1`. JSON in and out, except image uploads (`multipart/form-data`).
- Auth: server-side session in the `qorgan_session` cookie (httpOnly). State-changing requests from a
  signed-in browser must send `X-CSRF-Token` equal to the `qorgan_csrf` cookie. Anonymous analysis needs neither.
- Errors: `{"detail": "<code>"}` with a stable machine code (`rate_limited`, `forbidden`, `not_found`, ...).
  Validation errors return 422 with field locations but never echo the submitted values.
- Rate limits return 429 with `Retry-After`. Limits key on the user when signed in, otherwise on a keyed hash of the client IP.
- `/admin/*` routes need a staff role; each checks a named permission (see `app/security.py` `PERMISSIONS`).
- Analysis results: `verdict` is one of `DANGEROUS`, `SUSPICIOUS`, `INSUFFICIENT_INFORMATION`,
  `NO_OBVIOUS_THREAT_INDICATORS`. `risk_index` (0-100) is a detector score, not a probability.

## academy

| Method | Path | Summary |
|---|---|---|
| `GET` | `/api/v1/academy/analytics` | Get Analytics |
| `GET` | `/api/v1/academy/competencies` | Get Competencies |
| `GET` | `/api/v1/academy/diagnostic` | Get Diagnostic |
| `POST` | `/api/v1/academy/diagnostic` | Post Diagnostic |
| `GET` | `/api/v1/academy/lessons` | Get Lessons |
| `GET` | `/api/v1/academy/lessons/{key}` | Get Lesson |
| `POST` | `/api/v1/academy/lessons/{key}/answer` | Answer Lesson |
| `GET` | `/api/v1/academy/path` | Get Path |
| `GET` | `/api/v1/academy/profile` | Get Profile |
| `GET` | `/api/v1/academy/reviews` | Get Reviews |
| `POST` | `/api/v1/academy/reviews` | Post Review |
| `GET` | `/api/v1/family` | Family List |
| `POST` | `/api/v1/family` | Family Create |
| `POST` | `/api/v1/family/join` | Family Join |
| `POST` | `/api/v1/family/{group_id}/invite` | Family Rotate |
| `POST` | `/api/v1/family/{group_id}/leave` | Family Leave |
| `DELETE` | `/api/v1/family/{group_id}/members/{member_id}` | Family Remove |
| `GET` | `/api/v1/leaderboard` | Get Leaderboard |
| `GET` | `/api/v1/notifications` | Notifications |
| `POST` | `/api/v1/notifications/read` | Notifications Read |
| `GET` | `/api/v1/progress` | Progress |
| `GET` | `/api/v1/quests` | Get Quests |
| `POST` | `/api/v1/quests/{key}/claim` | Claim |
| `GET` | `/api/v1/simulator` | Sim Catalog |
| `GET` | `/api/v1/simulator/inbox` | Sim Inbox |
| `POST` | `/api/v1/simulator/inbox` | Sim Inbox Grade |
| `GET` | `/api/v1/simulator/scenarios/{key}` | Sim Scenario |
| `POST` | `/api/v1/simulator/scenarios/{key}` | Sim Scenario Grade |

## admin

| Method | Path | Summary |
|---|---|---|
| `GET` | `/api/v1/admin/audit` | Audit Log |
| `GET` | `/api/v1/admin/clusters` | Clusters |
| `POST` | `/api/v1/admin/clusters/{cluster_id}/promote` | Promote |
| `GET` | `/api/v1/admin/contacts` | List Contacts |
| `PUT` | `/api/v1/admin/contacts/{contact_id}` | Upsert Contact |
| `GET` | `/api/v1/admin/content` | List Content |
| `POST` | `/api/v1/admin/content` | Create Content |
| `GET` | `/api/v1/admin/content/{item_id}` | Get Content |
| `PATCH` | `/api/v1/admin/content/{item_id}` | Update Content |
| `POST` | `/api/v1/admin/content/{item_id}/translation-review` | Translation Review |
| `GET` | `/api/v1/admin/dataset` | List Dataset |
| `POST` | `/api/v1/admin/dataset` | Add Sample |
| `GET` | `/api/v1/admin/dataset/agreement` | Agreement |
| `GET` | `/api/v1/admin/dataset/export` | Export Dataset |
| `POST` | `/api/v1/admin/dataset/{sample_id}/annotate` | Annotate |
| `POST` | `/api/v1/admin/dataset/{sample_id}/resolve` | Resolve |
| `PUT` | `/api/v1/admin/domains/{domain}` | Upsert Domain |
| `GET` | `/api/v1/admin/feedback` | List Feedback |
| `GET` | `/api/v1/admin/feedback/{fb_id}` | Feedback Detail |
| `POST` | `/api/v1/admin/feedback/{fb_id}/review` | Review Feedback |
| `GET` | `/api/v1/admin/indicators` | List Indicators |
| `POST` | `/api/v1/admin/indicators` | Add Indicator |
| `DELETE` | `/api/v1/admin/indicators/{value}` | Remove Indicator |
| `GET` | `/api/v1/admin/language-quality` | Language Quality |
| `GET` | `/api/v1/admin/models` | Models |
| `GET` | `/api/v1/admin/overview` | Overview |
| `GET` | `/api/v1/admin/reports` | Reports |
| `GET` | `/api/v1/admin/reports/{report_id}` | Report Detail |
| `POST` | `/api/v1/admin/reports/{report_id}/moderate` | Moderate |
| `GET` | `/api/v1/admin/security` | Security Events |
| `GET` | `/api/v1/admin/threats` | List Threats |
| `PUT` | `/api/v1/admin/threats/{threat_id}` | Upsert Threat |
| `GET` | `/api/v1/admin/users` | Users |
| `PATCH` | `/api/v1/admin/users/{user_id}` | Patch User |

## analysis

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/v1/analyses/{analysis_id}/feedback` | Feedback |
| `POST` | `/api/v1/analyze/conversation` | Analyze Conversation |
| `POST` | `/api/v1/analyze/image` | Analyze Image |
| `POST` | `/api/v1/analyze/qr` | Analyze Qr |
| `POST` | `/api/v1/analyze/qr-payload` | Analyze Qr Payload |
| `POST` | `/api/v1/analyze/text` | Analyze Text Ep |
| `POST` | `/api/v1/analyze/url` | Analyze Url Ep |

## auth

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/v1/auth/login` | Login |
| `POST` | `/api/v1/auth/logout` | Logout |
| `POST` | `/api/v1/auth/logout-all` | Logout All |
| `GET` | `/api/v1/auth/me` | Me |
| `POST` | `/api/v1/auth/password` | Change Password |
| `POST` | `/api/v1/auth/register` | Register |

## me

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/v1/me/delete` | Delete Account |
| `GET` | `/api/v1/me/export` | Export |
| `GET` | `/api/v1/me/history` | History |
| `DELETE` | `/api/v1/me/history` | Clear History |
| `DELETE` | `/api/v1/me/history/{item_id}` | Delete History Item |
| `GET` | `/api/v1/me/preferences` | Get Prefs |
| `PATCH` | `/api/v1/me/preferences` | Patch Prefs |

## meta

| Method | Path | Summary |
|---|---|---|
| `GET` | `/api/v1/health` | Health |

## reports

| Method | Path | Summary |
|---|---|---|
| `GET` | `/api/v1/contacts` | Contacts |
| `GET` | `/api/v1/radar` | Radar |
| `POST` | `/api/v1/reports` | Create Report |
| `GET` | `/api/v1/reports/mine` | My Reports |
| `GET` | `/api/v1/threats` | Threats |
| `GET` | `/api/v1/threats/{threat_id}` | Threat |
