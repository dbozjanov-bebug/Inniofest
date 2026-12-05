# QORGAN

**Think. Verify. Stay Protected.**

QORGAN helps people in Kazakhstan check a suspicious message, link, screenshot or QR code before they act on it, and learn to spot fraud themselves. It works in Kazakh, Russian and English.

- **Scanner**: paste text, upload a screenshot, enter a link or scan a QR code. The result names the specific warning signs, highlights them in the original text, says honestly how sure it is, and tells you what to do next. Checking works without an account; content is analysed in memory and not stored.
- **Academy**: a short diagnostic builds a personal learning path across 8 competencies, followed by lessons, spaced-repetition reviews and daily tasks.
- **Scam Simulator**: practise on realistic fake inboxes and conversations, then see what you missed.
- **Challenges**: daily missions, streaks, badges and an opt-in leaderboard. XP rewards learning only, never checks or reports.
- **Scam Radar**: schemes reported in Kazakhstan, each with a public source. Community reports are moderated, and a single report never becomes a public accusation.
- **Family**: shared learning goals with no access to each other's messages.

> **Current status:** see [STATUS.md](STATUS.md). It tracks the 20 acceptance criteria, what has and has not been verified, and the known limitations. In short: the web app and API are built and tested end to end. The Android and iOS apps are written but **have not been built or run yet**. Detection quality has only been measured on small synthetic datasets ([docs/BENCHMARK_REPORT.md](docs/BENCHMARK_REPORT.md)).

## Repository layout

```
backend/   FastAPI API, detection engine, learning engine, admin (Python 3.12)
web/       Next.js web app and PWA, including the admin console
mobile/    Android share flow (Kotlin) and iOS Share Extension + SMS filter (Swift)
ml/        dataset builder, training and benchmark scripts
deploy/    nginx edge proxy config (render.yaml at the root: hosted API)
scripts/   backup/restore and API-spec generation
docs/      PRD, architecture, threat model, privacy draft, API spec, design system, guidelines
```

## Run it locally (Docker)

You need Docker with Compose v2.

1. Create `.env` from the template and fill in the two secrets. The template shows how to generate them.

   ```bash
   cp .env.example .env
   ```

2. Optionally, set `QORGAN_BOOTSTRAP_ADMIN_EMAIL` and `QORGAN_BOOTSTRAP_ADMIN_PASSWORD` to create the first admin. Use a real email domain (`.local` and similar are rejected, just as they are at login). Remove both values after the first start.

3. Build and start the stack:

   ```bash
   docker compose up --build --wait
   ```

4. Open http://localhost:8080. Only the nginx edge proxy is published, and only on 127.0.0.1.

For a free hosted demo (Vercel + Render + Neon), see [docs/DEPLOY.md](docs/DEPLOY.md).

To back up the database, and to restore a dump into the running stack (restoring replaces the current data):

```bash
scripts/backup.sh
```

```bash
scripts/backup.sh --restore backups/<file>.dump
```

## Development

The backend needs Python 3.12+, plus Tesseract with the `kaz`, `rus` and `eng` language data for OCR:

```bash
cd backend && pip install -r requirements-dev.txt
```

```bash
cd backend && uvicorn app.main:app --reload --port 8000
```

The web app needs Node 22+. The dev server proxies `/api` to port 8000:

```bash
cd web && npm ci && npm run dev
```

## Tests

Backend tests run on SQLite by default:

```bash
cd backend && python -m pytest -q
```

Run the same suite on PostgreSQL by pointing it at an empty database:

```bash
cd backend && QORGAN_TEST_DATABASE_URL=postgresql+psycopg://user:pass@127.0.0.1:5432/qorgan_test python -m pytest -q
```

Lint and dependency audit:

```bash
cd backend && ruff check . && pip-audit -r requirements.lock
```

Web type-check and production build:

```bash
cd web && npx tsc --noEmit && npm run build
```

Android core tests (JVM only; no Android SDK needed):

```bash
cd mobile/android && ./gradlew :core:test :appcheck:test
```

iOS filter rules (reference evaluator); the Swift tests need macOS (`swift test` in `mobile/ios/QorganCore`):

```bash
cd mobile/ios/reference && python -m pytest -q
```

### End-to-end tests

The Playwright suite runs against the full Docker stack on desktop and on a Pixel 7 viewport, including axe accessibility checks. The moderation tests need the stack's bootstrap admin credentials; they are skipped without them.

```bash
cd web && E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… npx playwright test --trace off
```

The stack rate-limits registrations per IP, so clear the counters between repeated runs:

```bash
docker compose exec -T redis redis-cli FLUSHDB
```

CI (`.github/workflows/ci.yml`) runs all of the above, plus Android and macOS builds. **It has not run yet**: the repository has no remote.

## Principles that shape the code

- No verdict ever says a message is "safe". The best a check can say is that it found no obvious threat indicators.
- No raw messages or screenshots are stored by default. History is opt-in, masked and encrypted.
- No message content is sent to third-party AI services (`QORGAN_LLM_PROVIDER=none`).
- QORGAN never asks for card numbers, passwords, one-time codes or identity documents, and requests no SMS, call-log or contacts permissions on mobile.
- Threat information and support numbers are published only with a public source.
- Core protection is free; personal communication data is never monetised.
