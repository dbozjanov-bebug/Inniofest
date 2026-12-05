# Free hosted demo: Vercel + Render + Neon

This puts QORGAN online for a demo using free plans:

| Part | Where | Why |
|---|---|---|
| Web app (Next.js) | Vercel, Hobby plan | Native Next.js hosting, HTTPS, global CDN |
| API (FastAPI + Tesseract OCR) | Render, free web service (Docker) | Runs the existing `backend/Dockerfile` unchanged |
| Database | Neon, free Postgres | Doesn't expire (Render's free Postgres is deleted after 30 days) |

Redis is optional. Without it the API uses its in-process rate limiter, which is correct for a single instance.

> **This is a demo, not the production setup.** All three services run outside Kazakhstan. Kazakhstan's personal-data law requires the personal data of its citizens to be stored in the country, so a public launch needs hosting in KZ (the Docker stack in this repository runs anywhere). The hosted demo shows a banner telling visitors not to enter real personal data (`NEXT_PUBLIC_QORGAN_DEMO=1`).

## Option B: everything on Vercel (live demo)

The current demo runs this way: **https://qorgan-dun.vercel.app** (web) and **https://qorgan-api.vercel.app** (API, answers only `/api/v1/health` to anyone; every other path needs the edge secret, so call it through the web URL).

| Project | Root directory | What it is |
|---|---|---|
| `qorgan` | `web` | Next.js, same env vars as in step 5 below, `QORGAN_API_URL=https://qorgan-api.vercel.app` |
| `qorgan-api` | `backend` | FastAPI as one Python function: `backend/api/index.py`, `backend/vercel.json` |

API env vars: `QORGAN_ENV=production`, `QORGAN_COOKIE_SECURE=true`, `QORGAN_LLM_PROVIDER=none`, `QORGAN_URL_LIVE_INSPECTION=true`, `QORGAN_DATA_KEY`, `QORGAN_EDGE_SECRET` (same value as on the web project).

Deploy each from its directory with the Vercel CLI: `vercel link --project <name>`, then `vercel deploy --prod`.

Both projects are also connected to the GitHub repository, so every push to `main` deploys them. Their **Root Directory** setting must be `web` (project `qorgan`) and `backend` (project `qorgan-api`). With the repository root instead, a push builds the API from the wrong folder and replaces the working API with an empty deployment that answers 404.

Limits of this option, on top of those below:

- **No permanent database yet.** Without `QORGAN_DATABASE_URL` the API uses SQLite in the function's `/tmp`. It belongs to one function instance: when Vercel starts a new instance, accounts, history and progress made earlier are gone, and two instances running at once don't see each other's data. Seeded content (Academy, Radar) is recreated on every start. Set `QORGAN_DATABASE_URL` to a Neon connection string and redeploy to fix this.
- **No screenshot OCR.** Tesseract isn't installed in Vercel's Python runtime (`ocr_available: false` in health). Text, link and QR checks work. Render (Docker) has OCR.

Verified on 2026-12-05 against the live URLs: health ok; the API refuses `/api/v1/threats` without the secret (403) and serves it through the web domain; in a browser the scanner example returns "Dangerous"; registration returns 201, leads to onboarding, and the session held for 8 consecutive requests.

## Option A: Vercel + Render + Neon

## How the pieces connect

```
browser ──HTTPS──> Vercel (Next.js)
                     │  proxy.ts: /api/* → QORGAN_API_URL
                     │  adds X-Qorgan-Edge: <secret> and X-Qorgan-Client-IP: <visitor IP>
                     ▼
                   Render (API) ──> Neon (Postgres)
```

- The browser only ever talks to the Vercel domain, so the session and CSRF cookies are first-party and `Secure`.
- With `QORGAN_EDGE_SECRET` set, the API refuses every request (403) that doesn't carry the secret, except `/api/v1/health`. Nobody can bypass the front end or fake their IP by calling the Render URL directly.
- The visitor's IP comes from `x-forwarded-for`, which Vercel overwrites with the address that connected to it ([Vercel request headers](https://vercel.com/docs/headers/request-headers)). The API uses it for rate limits and salted IP hashes.
- Code: `web/proxy.ts`, `backend/app/edge.py`, tests in `backend/tests/test_edge.py`.

## Limits of the free plans

- **Cold starts.** Render's free web services stop after about 15 minutes without traffic. The first request after that waits while the API starts (often close to a minute). Open the site once before a demo.
- **Upload size.** Vercel limits request bodies to 4.5 MB ([Vercel Functions limits](https://vercel.com/docs/functions/limitations)). Set `NEXT_PUBLIC_QORGAN_MAX_UPLOAD_MB=4` so the screenshot form says 4 MB and checks it before uploading. The API itself still accepts 8 MB in the Docker stack.
- **Memory.** Render's free instance has 512 MB. OCR on very large screenshots is the heaviest operation.

## Steps

You need accounts on GitHub, Neon, Render and Vercel. Each signs in with GitHub.

### 1. Push the repository to GitHub

Create an empty repository (private is fine), then from the repository root:

```bash
git remote add origin https://github.com/<you>/qorgan.git
```

```bash
git push -u origin main
```

### 2. Create the database (Neon)

1. Create a project, region **Frankfurt (eu-central-1)**, so it's next to the API.
2. Copy the connection string (`postgresql://…?sslmode=require`). The API accepts it as-is and creates its tables on first start.

### 3. Generate two secrets

```bash
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

That is `QORGAN_DATA_KEY` (encrypts history excerpts; keep it, data encrypted with a lost key can't be read).

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

That is `QORGAN_EDGE_SECRET`. It goes into both Render and Vercel.

### 4. Deploy the API (Render)

1. **New → Blueprint**, pick the repository. Render reads `render.yaml`.
2. Fill in `QORGAN_DATABASE_URL`, `QORGAN_DATA_KEY` and `QORGAN_EDGE_SECRET`. To create the first admin, also set the two `QORGAN_BOOTSTRAP_ADMIN_*` values, then delete them after the first successful start.
3. Wait for the build (the image installs Tesseract, so the first build takes several minutes).
4. Check `https://<service>.onrender.com/api/v1/health` returns `{"status":"ok"…}` and `https://<service>.onrender.com/api/v1/threats` returns 403. The 403 is expected: only the front end may call it.

### 5. Deploy the web app (Vercel)

1. **Add New → Project**, import the repository, and set **Root Directory** to `web`. Vercel detects Next.js.
2. Environment variables (Production):

   | Name | Value |
   |---|---|
   | `QORGAN_API_URL` | `https://<service>.onrender.com` |
   | `QORGAN_EDGE_SECRET` | the same secret as on Render |
   | `NEXT_PUBLIC_QORGAN_DEMO` | `1` |
   | `NEXT_PUBLIC_QORGAN_MAX_UPLOAD_MB` | `4` |

3. Deploy, open the Vercel URL, and run a check on the Scanner page.

### 6. Smoke test

- Landing page loads and shows the demo banner.
- Scanner → "Try an example" → "Check message" returns a verdict with highlighted evidence.
- Register, finish onboarding, open Academy and Challenges.
- Screenshot check with a small PNG.
- `https://<service>.onrender.com/api/v1/threats` still answers 403.

## What has and hasn't been verified

Verified locally (2026-12-05): the API in edge mode refuses requests without the secret and keeps health open; through `proxy.ts` a browser registers, keeps its session, uploads a screenshot and gets an OCR-based verdict; per-IP rate limits follow `X-Qorgan-Client-IP` (`backend/tests/test_edge.py`).

Not verified: an actual deployment on Vercel, Render and Neon. Those services couldn't be reached from the environment where this was built. In particular, the Render build of `backend/Dockerfile` (it uses an optional BuildKit secret mount) and the behaviour of Vercel's 4.5 MB limit on proxied uploads are untested there.
