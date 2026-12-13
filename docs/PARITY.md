# Frontend feature parity checklist

The classic frontend (`apps/web/index.html`, served at `/`) stays the default until every row below is ticked for the new React app (`apps/frontend`, served at `/app/`).

Status: done = built in the new app and covered by tests. classic = still only in the classic frontend (linked from the new app).

## Authentication and legal

| Workflow | API | Status |
|---|---|---|
| Sign up with name, email, password, confirm, Terms + Privacy consent, optional marketing (not preselected), strength meter | `POST /api/v1/auth/register`, `GET /api/v1/legal/{kind}` | done |
| Sign in with remember me, generic errors, lockout message | `POST /api/v1/auth/login` | done |
| Session persistence across reloads | `GET /api/v1/auth/me` | done |
| Sign out (CSRF rotated by server) | `POST /api/v1/auth/logout` | done |
| Verify email from link, resend verification (from notifications and the verify page) | `POST /api/v1/auth/verify-email`, `/resend-verification` | done (link from email still opens classic page; new app accepts `?token=`) |
| Forgot password (no enumeration) | `POST /api/v1/auth/forgot-password` | done |
| Reset password from link | `POST /api/v1/auth/reset-password` | done (same link note as verify) |
| Re-accept updated Terms / Privacy | `POST /api/v1/legal/accept` | done |
| Read Terms and Privacy with table of contents | `GET /api/v1/legal/{kind}` | done |
| Protected routes, redirect back after sign in | | done |
| Preview mode when the API is unreachable | `GET /api/v1/health` | done (clear offline screen, no fake data) |

## Application shell

| Item | Status |
|---|---|
| Grouped sidebar, collapsible | done |
| Top bar, breadcrumbs, document titles | done |
| Profile menu with account, theme, sign out | done |
| Notifications from real account state | done |
| Dark and light themes, remembered | done |
| Mobile drawer and bottom tabs | done |
| Skip link, focus management, keyboard navigation | done |

## Studio (Phase 3 and 4 in the new app)

| Workflow | API | Status |
|---|---|---|
| Workspace overview with real projects and setup status | `GET /api/v1/projects`, `/auth/me` | done |
| Create video (prompt, language en/si/ta, style, duration, advanced settings) | projects sync | classic |
| My projects grid/list, search, sort, rename, duplicate, delete with undo | `PUT/DELETE /api/v1/projects/{id}` | classic (read-only list in new app) |
| Guest project import after sign in | `POST /api/v1/projects/import` | classic |
| Script and storyboard: scene edit, reorder, versions, Write with Claude, SRT export | `POST /api/v1/ai/script` | classic |
| Video editor: timeline, scene props, render MP4 with progress, cancel, player, download | `/api/v1/projects/{id}/render`, `/render-jobs/*` | classic |
| Publishing: checklist, calendar, approval, upload rendered MP4 | `/api/v1/publishing/*`, `/connections` | classic |
| Analytics (demo labelled) | none yet | classic |
| Settings (10 tabs) | local | classic |
| Account: profile, sessions, connections with consent, legal history, privacy, export, delete | `/api/v1/account/*`, `/connections/*`, `/legal/history/me` | classic |
| Development plan and setup checklist | `/auth/me` features | classic |
| Landing page with skull hero | none | classic |
