# VentureBridge AI

VentureBridge AI is a startup ecosystem platform for entrepreneurs, investors and mentors.

- **Entrepreneurs** describe an idea in a four-step form (drafts autosave) and get an AI idea validation scored on eight categories, a SWOT analysis, market analysis, competitor analysis, a marketing strategy with a 30-day plan, an editable business plan and a cost estimate. Each report can be downloaded as a PDF. An AI startup roadmap turns the plan into eight milestones with target dates and task checklists.
- **Investors** set their investment interests, discover the startups founders choose to share, save them, and send or answer connection requests.
- **Mentors** publish a profile, accept mentorship requests, schedule sessions, give feedback and help update the roadmap of startups they mentor.
- Everyone gets notifications and plain-text messages with accepted connections and mentorships.

Stack: Next.js 14.2 (App Router, TypeScript, Tailwind, light theme only), FastAPI with sync SQLAlchemy 2.0, PostgreSQL 16, Alembic migrations `0001_core` to `0004_roadmap`, Gemini for AI output (or a built-in mock), ReportLab for PDFs.

The browser only talks to the Next.js origin. Next rewrites `/api/*` to the backend, so the auth cookies are first-party and httpOnly.

## Option 1: Docker

Requirements: Docker Desktop with Compose.

```powershell
Copy-Item .env.example .env
# Edit .env: set POSTGRES_PASSWORD, the same password inside DATABASE_URL, and a random JWT_SECRET of 32+ characters.
docker compose up --build
docker compose exec backend python -m app.seed
```

Open http://localhost:3000. The backend container runs `alembic upgrade head` before it starts. Postgres and the backend are bound to `127.0.0.1` only.

## Option 2: Windows without Docker

This is the path used to build and verify the project. Run every command in PowerShell and separate commands with `;` (Windows PowerShell 5 does not support `&&`). If a script is blocked, run this first in the same window:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

### 1. PostgreSQL 16 (portable, no admin rights)

Download the PostgreSQL 16 Windows x64 binaries zip from EnterpriseDB and extract it so that `.agents\pg\pgsql\bin\pg_ctl.exe` exists. Then create and start a cluster:

```powershell
$pg = "$PWD\.agents\pg\pgsql\bin"
& "$pg\initdb.exe" -D "$PWD\.agents\pg\data" -U postgres -A scram-sha-256 -W -E UTF8
& "$pg\pg_ctl.exe" -D "$PWD\.agents\pg\data" -l "$PWD\.agents\pg\pg.log" -o "-p 5432 -h 127.0.0.1" start
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "CREATE ROLE venturebridge LOGIN PASSWORD '<choose-a-password>';"
& "$pg\psql.exe" -h 127.0.0.1 -U postgres -c "CREATE DATABASE venturebridge OWNER venturebridge;"
```

Stop it later with `& "$pg\pg_ctl.exe" -D "$PWD\.agents\pg\data" stop`.

### 2. Backend

Create the virtual environment from the full path of a real Python 3.12 install. On many Windows machines a bare `python` opens the Microsoft Store stub instead.

```powershell
cd backend
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item ..\.env.example .env
# Edit backend\.env: DATABASE_URL with the password you chose, and a random JWT_SECRET.
.venv\Scripts\alembic.exe upgrade head
.venv\Scripts\python.exe -m app.seed
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers --reload
```

Health check: http://127.0.0.1:8000/api/health returns `db`, `ai_mode` (`mock` or `gemini`) and `password_reset` (`backend_log`).

### 3. Frontend

In a second PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** (use `localhost`, not `127.0.0.1`: the CSRF origin check compares against `FRONTEND_ORIGIN=http://localhost:3000`). `BACKEND_URL` defaults to `http://localhost:8000`.

## Option 3: Render preview

The `render.yaml` Blueprint provisions the Next.js frontend, FastAPI backend and PostgreSQL database on Render's free tier. To publish it, sign in to Render, choose **New → Blueprint**, connect this repository, and apply the Blueprint. Render builds and deploys the services from the default branch.

The Blueprint attaches `www.venturebridge.com` to the frontend. Follow Render's custom-domain instructions to point that domain's DNS records to Render; the domain must be verified before it serves traffic. The backend is a separate public HTTPS service on the free tier, while the browser still sends requests through the frontend's `/api/*` rewrite. Keep the configured HTTPS origin and secure cookies enabled.

This is a preview, not a production hosting plan: free web services can sleep when idle, and the free database is temporary and has limited storage. Do not store important user data there. The database connection is migrated automatically at backend startup; demo users are not seeded in production. For persistent production use, move to paid services and a persistent database before accepting real user data. Leave `GEMINI_API_KEY` unset to use mock AI, or add it as a secret in the backend service settings.

## Environment variables

Copy `.env.example` to `backend/.env` (Windows path) or `.env` (Docker). Never commit real values. No secret uses a `NEXT_PUBLIC_` prefix.

| Variable | Example | Purpose |
|---|---|---|
| `APP_ENV` | `development` | The code default is `production`. The seed and API docs run only in `development`. |
| `DATABASE_URL` | `postgresql+psycopg://venturebridge:<password>@localhost:5432/venturebridge` | Backend database connection. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `venturebridge`, `<password>`, `venturebridge` | Used by Docker Compose to create the database. |
| `JWT_SECRET` | 32+ random characters | Signs access tokens. |
| `ACCESS_TOKEN_MINUTES` | `15` | Access cookie lifetime. |
| `REFRESH_TOKEN_DAYS` | `14` | Refresh cookie lifetime (rotated on use). |
| `REFRESH_FAMILY_MAX_DAYS` | `30` | Absolute limit of a refresh token family. |
| `RESET_TOKEN_MINUTES` | `30` | Password reset link lifetime. |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS. |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | CORS and CSRF origin. |
| `BACKEND_URL` | `http://localhost:8000` | Where Next.js forwards `/api/*`. |
| `TRUSTED_PROXY` | `false` | Keep `false`: the Next.js rewrite does not add the real client address to `X-Forwarded-For`. |
| `AI_RATE_LIMIT_PER_MIN` | `10` | AI generations per user per minute. |
| `AI_TIMEOUT_SECONDS` | `45` | Deadline for one AI generation including one retry. |
| `GEMINI_API_KEY` | empty | Empty means mock AI mode. Backend only. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name. |
| `SEED_DEMO_PASSWORD` | empty | Password for the demo users. Empty uses `Demo@12345678`. |
| `NEXT_PUBLIC_SOCIAL_LINKEDIN`, `NEXT_PUBLIC_SOCIAL_X`, `NEXT_PUBLIC_SOCIAL_GITHUB` | empty | Optional public footer links. Unset links render as disabled icons. |

## Demo accounts

`python -m app.seed` (development only, safe to run more than once) creates three users. The password is `Demo@12345678` unless `SEED_DEMO_PASSWORD` is set.

| Role | Email |
|---|---|
| Entrepreneur | `founder@demo.venturebridge.ai` |
| Investor | `investor@demo.venturebridge.ai` |
| Mentor | `mentor@demo.venturebridge.ai` |

## What is demo data

Everything the seed creates is demo data and is labelled as such in the UI:

- The three demo users and their profiles ("Example profile", "Example Ventures (demo)").
- The startups FreshFarm, MediTrack Rural and LearnLoop (`is_demo`, shown with a "Demo data" badge), their seven reports and their roadmaps. All of these are mock AI output.
- The seeded connection, mentorship, sessions, feedback, messages and notifications. Their text starts with "Demo".
- The dashboard preview, sample figures and mentor cards on the public landing page, each labelled "Demo data" or "Example profile".

Nothing on the landing page is a live metric. Match percentages compare stated preferences only and are not predictions.

## AI: mock mode and Gemini

With `GEMINI_API_KEY` empty, the backend uses a deterministic mock provider. Mock output follows the same schemas, never names real companies and never states market statistics. Every screen showing a report that was generated from the template shows a "Demo output" banner. The banner belongs to the stored report, not to the server's current mode, so reports created in mock mode (including all seeded demo reports) keep it until they are regenerated with Gemini. To replace every stored mock report at once, run `.venv\Scripts\python.exe -m scripts.regenerate_mock` from `backend` while the backend is configured for Gemini.

To use Gemini, put a key from Google AI Studio in `backend/.env` (or `.env` for Docker) as `GEMINI_API_KEY=...` and restart the backend. The key stays on the server. `/api/health` then reports `ai_mode: gemini`. Every AI screen and PDF still says "AI-generated estimate, not verified market data".

## Password reset in development

No email is sent. When someone requests a reset, the backend writes the time-limited reset link (valid for `RESET_TOKEN_MINUTES`, single use) to the backend log: `backend/logs/app.log` and the uvicorn console. Copy the link from there. The forgot-password page says this too.

## Operational notes

- **Google Fonts need network access at build time.** `next/font/google` downloads the fonts during `npm run build` and `npm run dev`.
- **Run the backend with one worker.** Rate limits (login, register, password reset, AI) are kept in process memory. Several workers or instances would each keep their own counters. With `TRUSTED_PROXY=false` all browsers reach the backend through Next.js, so per-IP limits apply per proxy address.
- **Keep the backend private in local/Docker deployments.** Compose binds it to `127.0.0.1`, and the local commands above use `--host 127.0.0.1`. The free Render preview uses a public HTTPS backend service because Render's free services do not provide private networking; the API still enforces its origin and CSRF checks.
- **Privacy rules are enforced in the backend.** Investors see only discoverable startups and only the sections the founder shares, and the founder's name only after an accepted connection. Mentors see a startup and its roadmap only while a mentorship is accepted. Others get 404. No email address appears in any payload about another user.

## Colours outside the brand palette

The Tailwind tokens carry the brief palette. A few screens use extra colours on purpose, so they are listed here as deliberate deviations:

- Status and SWOT tints from the Tailwind defaults: `green-50`, `amber-100`, `red-50`, `blue-100`. They tint badges and the four SWOT quadrants so that meaning does not rely on the brand colours alone.
- Text and fill variants chosen for contrast on light surfaces: `#475569` (secondary text), `#DBEAFE` (light blue fill), `#0F766E` (teal text) and `#15803D` (green text).

All of them are light tints or dark text colours. The light-only theme check (`npm run check:light`) still passes with them.

## Checks

```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests -q
powershell -ExecutionPolicy Bypass -File backend/scripts/smoke_flows.ps1   # starts its own server on 127.0.0.1:8000
cd frontend; npx tsc --noEmit; npm run lint; npm run check:light; npm run check:ai-label; npm run build
```

`smoke_flows.ps1` needs port 8000 free and takes about five minutes, because it waits out the registration rate limit once.
