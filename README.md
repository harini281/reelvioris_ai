# REELFORGE AI

AI YouTube Shorts studio: a single page frontend (`apps/web`) served by a FastAPI backend (`apps/api`) that handles accounts, legal consent, optional YouTube connection, publishing approvals and Claude script generation.

## What is real and what is still simulated

| Area | Status |
|---|---|
| Sign up, sign in, sessions, sign out, lockout, rate limits | Real, server side |
| Email verification and password reset | Real tokens. Emails go to the server log until SMTP is configured |
| Terms and Privacy versioning, acceptance records, re-acceptance | Real |
| YouTube OAuth (Google OAuth 2.0, PKCE, state, encrypted tokens, refresh, revoke) | Real code, needs your Google Cloud OAuth client to run |
| Publishing approvals, permission checks, duplicate protection, audit log | Real |
| Video rendering | Real. FFmpeg makes a 1080x1920 H.264 MP4 with motion, burned-in English, Sinhala and Tamil subtitles, transitions and a generated music bed, with real progress, cancel, download and reuse when nothing changed |
| Narration in the MP4 | Uses a system voice on Windows when one is installed for the language; otherwise the video is silent apart from music, and the render says so |
| YouTube upload | Real: uploads the rendered MP4 after your approval. Needs your Google Cloud OAuth client |
| Claude script writing | Real Anthropic API call, needs `ANTHROPIC_API_KEY` |
| Project storage and sync between devices | Real, for signed in users. Conflicts between devices keep the newest server copy |
| Analytics numbers | Still simulated and labelled as demo data |
| Scene visuals | Generated gradient backgrounds, not stock footage or AI images yet |

## Run locally

**Windows:** double-click `start.bat`. **Mac or Linux:** run `./start.sh`. The first run creates a Python environment, installs packages, creates `.env` with a fresh encryption key, then opens http://localhost:8000. Verification and reset links appear in that window until SMTP is set up.

Manual steps, if you prefer:

```bash
cd apps/api
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp ../../.env.example ../../.env                        # then fill in TOKEN_ENCRYPTION_KEY at least
set -a && source ../../.env && set +a                   # Windows PowerShell: load the variables your preferred way
python ../../scripts/build_web.py                        # embeds the current legal text into the page
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000. With `SMTP_HOST` empty, the verification and reset links appear in the terminal.

## The new studio (React) and the classic studio

Two frontends run side by side on the same server, sharing one account, one session and the same projects:

| Address | What it is |
|---|---|
| http://localhost:8000/app/ | **New studio** (React + TypeScript + Vite + Tailwind). Accounts, Overview, AI Studio, My projects, Storyboard and Video editor with real MP4 rendering. |
| http://localhost:8000/ | **Classic studio**. Still the default address, and still where you publish, see analytics and manage account settings until those screens move over (Phase 4). Links in the new studio marked with an arrow open it. |

Both studios save the same project format to your account. Edits are saved automatically after a short pause. If the same project was changed on another device or in the other studio, the new studio stops and asks which version to keep instead of overwriting.

In the AI Studio, scripts come from Claude when `ANTHROPIC_API_KEY` is set and your email is verified. Otherwise you get a template draft: a timed structure whose fact lines are clearly marked placeholders for you to replace. Nothing is presented as researched when it is not.

`docs/PARITY.md` lists every workflow and where it lives. The classic studio stays the default until every row is done in the new one.

The built new studio is committed in `apps/web/app`, so `start.bat` does not need Node. To change it you need Node 20 or newer:

```bash
cd apps/frontend
npm install
npm run dev        # http://localhost:5173/app/ with /api proxied to the server on port 8000
npm run build      # type checks, then writes apps/web/app (commit it)
npm test           # Vitest unit and component tests
```

Source layout: `src/styles/tokens.css` (design tokens, dark and light themes), `src/components/ui` (buttons, fields, menus, alerts, toasts), `src/components/shell` (sidebar, top bar, notifications, mobile navigation), `src/layouts`, `src/pages`, `src/auth` (session hooks and route guards), `src/api` (typed client with CSRF handling), `src/state` (theme and sidebar, saved in the browser), `src/hooks`, `src/lib`, `src/types`.

## Tests

```bash
cd apps/api && pytest -q                    # backend
cd apps/frontend && npm test                # frontend unit and component tests
```

Browser tests for the new studio run against a real server (no mocked API). Start the server with its output in a log file, then:

```bash
pip install playwright && playwright install chromium
cd apps/frontend
API_LOG=server.log DB_FILE=../../reelforge.db BASE_URL=http://127.0.0.1:8000 python e2e/test_studio_e2e.py
BASE_URL=http://127.0.0.1:8000 python e2e/test_projects_e2e.py       # needs ffmpeg/ffprobe on PATH
npm i --no-save axe-core && AXE_JS=node_modules/axe-core/axe.min.js python e2e/test_a11y.py
AXE_JS=node_modules/axe-core/axe.min.js python e2e/test_a11y_projects.py
```

Backend: 
61 tests cover rendering (including mixed cut and fade transitions), migrations, serving the new studio, project storage and sync conflicts, registration, consent, login, lockout, rate limiting, logout, session expiry, password reset, email verification, protected routes, terms versioning and re-acceptance, CSRF, OAuth state and PKCE, callback success, denial and partial grants, token encryption and refresh, revoked access, permission separation, duplicate upload protection, disconnect, data export, account deletion and AI configuration errors and budgets. Google and Anthropic are replaced by a mock transport in tests.

## Connect YouTube (Google Cloud setup)

1. In Google Cloud Console create a project and enable **YouTube Data API v3**.
2. Configure the **OAuth consent screen**: app name, support email, your Privacy Policy and Terms URLs, and the scopes `youtube.readonly` and `youtube.upload`.
3. Create an **OAuth client ID** of type Web application. Add the redirect URI `{PUBLIC_BASE_URL}/api/v1/connections/youtube/callback`.
4. Put the client ID and secret in `.env`. They stay on the server.
5. While the app is in Testing mode only listed test users can connect. Public launch needs Google's verification for these scopes, and YouTube API Services compliance review. Uploads from unverified projects may be locked to private by YouTube.

## Claude API

A Claude Pro subscription does not include API access for a deployed app. Create an API key in the Anthropic Console (billed per use), set `ANTHROPIC_API_KEY`, and set the monthly token limits. Without a key the app shows a clear "not configured" error and generates nothing.

## Before going public

- Complete every `[[OWNER: ...]]` placeholder in `legal/terms.md` and `legal/privacy.md`, and have a lawyer review them (Sri Lanka PDPA No. 9 of 2022 and every market you serve). When you change a document, give it a new `version` (and `material: true` if users must re-accept), then run `scripts/build_web.py`.
- Set `APP_ENV=production`, HTTPS `PUBLIC_BASE_URL`, `COOKIE_SECURE=true`, real SMTP and PostgreSQL. The server refuses to start in production if these are missing.
- Keep `TOKEN_ENCRYPTION_KEY` in a secret manager. Losing it makes stored OAuth tokens unreadable (users would need to reconnect).
- Rate limiting is in memory: run one API process, or move it to Redis before scaling out.
- Rendering runs in one background thread inside the API process. Move it to a separate worker (Celery or RQ with Redis) before running several servers.
- Only the last 3 renders per project are kept; older MP4 files are deleted.

- The new studio is served from `/app/` by FastAPI. Its hashed files under `/app/assets/` are cached for a year; `index.html` is never cached, so a new build reaches people on their next page load.
- When the new studio reaches feature parity, switch the email links in `apps/api/app/routers/auth.py` from `/?verify_token=` and `/?reset_token=` to `/app/verify-email?token=` and `/app/reset-password?token=`, then make `/` serve the new studio.

## Database migrations

The server runs `alembic upgrade head` on start, and adopts a database created by an older version without recreating tables. After changing `app/models.py`:

```
cd apps/api
alembic revision --autogenerate -m "what changed"
```

Review the generated file in `migrations/versions/`, then restart the server.

## Database tables

projects, users, user_sessions, email_verifications, password_reset_tokens, legal_documents, legal_acceptances, privacy_consents, connected_accounts, oauth_tokens, oauth_states, social_permissions, publishing_approvals, render_jobs, account_deletion_requests, audit_logs, ai_usage, alembic_version.

Fonts in `apps/api/app/render/fonts` are Noto Sans, Noto Sans Sinhala and Noto Sans Tamil under the SIL Open Font License (`OFL.txt`).
