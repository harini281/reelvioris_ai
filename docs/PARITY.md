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

## Studio

| Workflow | API | Status |
|---|---|---|
| Workspace overview with real projects and setup status | `GET /api/v1/projects`, `/auth/me` | done |
| Create video: idea, samples, language en/si/ta with auto detect, length, styles, music, subtitles | `PUT /api/v1/projects/{id}` | done (AI Studio). The classic simulated pipeline is not copied: drafts come from Claude or are labelled templates |
| Write the first script with Claude | `POST /api/v1/ai/script`, `GET /api/v1/ai/status` | done |
| My projects: grid and list, search, status filters, sort, rename, duplicate, delete with confirm and undo | `GET/PUT/DELETE /api/v1/projects` | done |
| Storyboard: narration, visuals, lengths, reorder, add and remove with undo, title, versions and restore, SRT export, browser voice, template alternatives, rewrite with Claude | projects, `POST /api/v1/ai/script` | done |
| Video editor: scene rail, live preview, transitions, subtitle position and style, visual style, music and volume, timeline | projects | done |
| Render MP4 with real progress, cancel, player, download, history, reuse when unchanged | `/api/v1/projects/{id}/render`, `/render-jobs/*` | done |
| Autosave with conflict handling between devices and the classic studio | `PUT /api/v1/projects/{id}` with `rev` | done |
| Guest project import after sign in | `POST /api/v1/projects/import` | classic (guest projects live only in the classic studio's browser storage) |
| Publishing: checklist, calendar, approval, upload rendered MP4 | `/api/v1/publishing/*`, `/connections` | classic (Phase 4) |
| Analytics (demo labelled) | none yet | classic (Phase 4) |
| Settings (10 tabs) | local | classic (Phase 4) |
| Account: profile, sessions, connections with consent, legal history, privacy, export, delete | `/api/v1/account/*`, `/connections/*`, `/legal/history/me` | classic (Phase 4) |
| Help and support | none | Phase 4 |
| Development plan and setup checklist | `/auth/me` features | classic (setup status also on the new Overview) |
| Landing page with skull hero | none | classic (Phase 4) |
