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
| YouTube upload | Real code, but there is no MP4 to upload until the render engine (phase 6) exists |
| Claude script writing | Real Anthropic API call, needs `ANTHROPIC_API_KEY` |
| Project storage and sync between devices | Real, for signed in users. Conflicts between devices keep the newest server copy |
| Analytics numbers, video rendering | Still simulated (render engine is phase 6) |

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

## Tests

```bash
cd apps/api && pytest -q
```

48 tests cover project storage and sync conflicts, registration, consent, login, lockout, rate limiting, logout, session expiry, password reset, email verification, protected routes, terms versioning and re-acceptance, CSRF, OAuth state and PKCE, callback success, denial and partial grants, token encryption and refresh, revoked access, permission separation, duplicate upload protection, disconnect, data export, account deletion and AI configuration errors and budgets. Google and Anthropic are replaced by a mock transport in tests.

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
- Switch `Base.metadata.create_all` to Alembic migrations once the schema settles.

## Database tables

projects, users, user_sessions, email_verifications, password_reset_tokens, legal_documents, legal_acceptances, privacy_consents, connected_accounts, oauth_tokens, oauth_states, social_permissions, publishing_approvals, account_deletion_requests, audit_logs, ai_usage.
