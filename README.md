
# ViArena backend and deployment guide

ViArena uses a React/Vite frontend and an Express/Mongoose API in separate repositories. MongoDB stores accounts, cookie sessions, events, registrations, teams, tasks, schedules, streams, participation and audit records. The frontend calls `/api` through a same-origin proxy.

## Requirements

- Node.js 22 or 24 LTS and npm; both projects support Node.js 20+.
- MongoDB Atlas or a local replica set. Registration transactions do not work with standalone MongoDB.
- Both repositories. Substitute your folders for the Windows paths below on another machine.

## Run locally

### MongoDB setup

In Atlas, create a database user with read/write access to `viarena`, add your public IP under Network Access, then copy the URI from Connect → Drivers. Use the database user's password, not your Atlas website password. Percent-encode special characters in the username/password and include the database name.

```env
MONGODB_URI=mongodb+srv://DATABASE_USER:ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/viarena?retryWrites=true&w=majority
```

For local MongoDB, initialize a replica set named `rs0` and use the URI in [.env.example](./.env.example).

### Backend: terminal 1

```powershell
cd C:\Users\shean\Documents\GitHub\viarena-backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` privately with your database URI, then start:

```powershell
npm run dev
```

Expect `MongoDB connected` and a listener at `http://localhost:5000`. Keep the terminal running. `npm start` runs without file watching.

| Backend variable | Local value / purpose |
| --- | --- |
| `NODE_ENV` | `development`; `production` enables Secure cookies |
| `PORT` | `5000` locally; managed hosts supply their own port |
| `MONGODB_URI` | Private database URI, required |
| `CLIENT_ORIGIN` | `http://localhost:5173`; comma-separated exact origins if needed |
| `COOKIE_NAME` | `viarena_session` |
| `SESSION_DAYS` | `7` |
| `SCHOOL_EMAIL_DOMAIN` | `adnu.edu.ph` |
| `LOG_DEV_RESET_LINKS` | `false`; enable only on your local development server |
| `RESET_BASE_URL` | `http://localhost:5173/reset-password` |
| `TRUST_PROXY_HOPS` | `0` locally; increase only for a verified proxy chain |

Sessions use random tokens stored as hashes in MongoDB. `SESSION_SECRET` is unused and may be removed from older environment files. Never commit `.env` or put database credentials in frontend `VITE_` variables.

### Frontend: terminal 2

```powershell
cd C:\Users\shean\Documents\GitHub\ViArena\client
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Frontend `.env`:

```env
VITE_API_BASE_URL=/api
API_PROXY_TARGET=http://127.0.0.1:5000
```

Open **http://localhost:5173**. Use one hostname consistently for cookies. Restart the relevant server after environment changes.

### Verify the connection

```powershell
Invoke-RestMethod http://localhost:5000/api/health
Invoke-RestMethod http://localhost:5173/api/health
Invoke-RestMethod http://localhost:5173/api/workspace
```

Health returns `status: ok`; workspace also checks database access. Health alone is a process check, not database readiness. New databases contain no demo accounts or events.

Test signup → login → refresh → profile save → refresh → logout. Accounts and changes persist in MongoDB, not browser localStorage.

## First administrator and application use

Public signup creates Participants. New passwords require at least eight characters, an uppercase letter, a lowercase letter, and a digit. The maximum is 72 UTF-8 bytes. In the backend folder with `.env` pointing to the intended database:

```powershell
$adminPassword = Read-Host 'New administrator password' -AsSecureString
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $adminPassword).Password
try {
  npm run create-admin -- admin@adnu.edu.ph ADMIN-001 "Campus Administrator"
} finally {
  Remove-Item Env:ADMIN_PASSWORD
  Remove-Variable adminPassword
}
```

This creates a new Participant/Organizer/Admin account and refuses existing emails/student IDs. It writes to the configured database. Do not put passwords in command arguments or source files.

1. As Admin, grant Organizer access from User Management with an audit reason.
2. As Organizer, create/publish events and configure staff, teams, schedules and stream links.
3. Participants discover published events and register while capacity remains and registration is open.
4. Staff manage registrations and verify participation. Managers assign team tasks; participants update status.
5. Reassign an Organizer's owned events before revoking their role.

Streams are external links. Images use bounded JSON/data URLs. The API accepts no multipart uploads.

## Backend security

| Control | How it works | Where to find it |
| --- | --- | --- |
| Browser write protection | Requests that change state are rejected with `403` when their browser `Origin` is outside the exact `CLIENT_ORIGIN` allowlist. This also protects login and logout. Command-line clients may omit `Origin` and still go through the endpoint's normal authentication and authorization checks. | [App middleware](./src/app.js) |
| Session cookies | Login issues a random token in an HttpOnly, SameSite=Lax cookie. Production adds Secure, so the browser sends it over HTTPS. MongoDB stores only the token hash. Logout removes the matching session. | [Auth controller](./src/controllers/auth.js), [Auth service](./src/services/auth.js), [Session model](./src/models/Session.js) |
| Request throttling | An IP can make 60 total auth requests every 15 minutes. Within that budget, endpoint limits are 10 signups, 20 logins, 5 recovery requests, and 10 reset attempts. The workspace snapshot allows 120 requests per minute and join-code lookup allows 30. Throttled requests return `429` and include `Retry-After`. | [Global auth limit](./src/app.js), [Auth routes](./src/routes/auth.js), [Workspace routes](./src/routes/workspace.js), [Limiter helper](./src/middleware/rate-limit.js) |
| Public event responses | The event list and public event detail omit co-organizer IDs and their permission assignments. Users with permission to edit the event can still see its staff assignments in the detail response. | [Event service](./src/services/events.js) |
| Password handling | bcrypt hashes passwords before storage. Signup, administrator creation, and password reset cap new passwords at 72 UTF-8 bytes to prevent bcrypt from silently ignoring trailing bytes. Existing accounts can still sign in with their current passwords. | [Password validation](./src/validators/auth.js), [Auth service](./src/services/auth.js), [Administrator script](./scripts/create-admin.js) |
| Password recovery | The API generates a token valid for 15 minutes and stores only its hash. A MongoDB transaction consumes the token, updates the password, and deletes the account's stored sessions. Local reset links appear in the backend terminal only with `NODE_ENV=development` and `LOG_DEV_RESET_LINKS=true`. | [Recovery controller](./src/controllers/auth.js), [Auth service](./src/services/auth.js), [Example configuration](./.env.example) |

Set `CLIENT_ORIGIN` to the browser-facing frontend origin, including the scheme and any non-default port. List additional trusted origins as comma-separated values. Set `NODE_ENV=production` on the deployed API and use HTTPS. Verify `TRUST_PROXY_HOPS` against the deployment setup so the limiter sees client IPs. The limiter counters reset when the process restarts and are per instance. A shared store or gateway is needed for a single quota across multiple instances.

Production recovery requires `RESEND_API_KEY`, a verified sender in `RESET_FROM`, and an HTTPS `RESET_BASE_URL` ending in `/reset-password` whose origin matches a `CLIENT_ORIGIN` entry. Missing delivery configuration returns `503`. Signup still checks only the email domain and student ID format and uniqueness. Verifying mailbox ownership and matching student IDs to a trusted roster require separate systems. The workspace snapshot still returns the full published event set for frontend compatibility.

With a local copy of `tests/`, run `npm test` to verify origin checks, event field visibility, concurrent password resets, and rate-limit responses against a disposable MongoDB replica set.

## Tests and commands

Backend:

```powershell
npm run check
npm test
```

These use a disposable MongoDB replica set, not your `.env` database. The first run may download MongoDB and needs internet.

Frontend, from `client`:

```powershell
npm test
npx playwright install chromium
npm run test:e2e
```

Browser tests build the frontend and use temporary ports `5001`, `5174`, `5175`. They expect a sibling backend named `viarena-backend`; otherwise set `$env:BACKEND_DIR` to its absolute path. Install dependencies in both repositories first. [scripts/browser-test-server.js](./scripts/browser-test-server.js) is test-only; never deploy it.

| Command | Purpose |
| --- | --- |
| Backend `npm run dev` / `npm start` | Watch mode / ordinary Node server |
| Backend `npm run create-admin -- ...` | Create a new administrator |
| Frontend `npm run dev` | Vite with local API proxy |
| Frontend `npm run build` | Production assets in `dist` |
| Frontend `npm run preview` | Local build preview |
| Frontend `npm start` | Serve `dist` and proxy `/api` on an ordinary Node host |

## Deploy the API on Render

1. Connect this repository to a Node web service. Use the repository root, build with `npm ci --omit=dev`, start with `npm start`, and set the health check to `/api/health`. Render supplies `PORT`.
2. Set `NODE_ENV=production`, `MONGODB_URI`, and `CLIENT_ORIGIN` in Render. Use the frontend HTTPS origin without a trailing slash. Allow the service's outbound IP ranges in Atlas. Check the trusted proxy path before configuring `TRUST_PROXY_HOPS`.
3. Configure the recovery variables above and keep `LOG_DEV_RESET_LINKS=false`. Store credentials in the service environment.
4. Point the frontend's same-origin API proxy at the Render HTTPS origin. Verify both `/api/health` and `/api/workspace` through the frontend, then test login and a session refresh.

## Deploy both repositories on Vercel

Create **two Vercel projects**, one API and one frontend. Browser requests stay at the frontend's `/api`; external rewrites forward them to the backend for same-origin HTTP-only sessions.

The default export in [src/app.js](./src/app.js) is the Vercel entry. Database connections initialize on API requests and are reused within each warm function. Vercel does not run the local watcher. See [Vercel's Express guide](https://vercel.com/docs/frameworks/backend/express).

### 1. Prepare Atlas and Git

1. Commit/push intended changes in both repositories. These instructions do not push or deploy automatically.
2. Prepare an Atlas database/user for deployment and allow the Vercel backend network. Serverless outbound addresses can change: use an Atlas integration, fixed egress/private networking where available, or an access list appropriate to your hosting. `0.0.0.0/0` allows connections from anywhere and should be an explicit choice with strong database credentials. See [Atlas connection requirements](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/).
3. Choose a stable frontend URL. Replace all example domains below with your actual project domains.

### 2. Deploy the backend first

Choose **Add New → Project** in Vercel and import the backend repository:

| Setting | Value |
| --- | --- |
| Root Directory | Repository root (`.`) |
| Framework Preset | Express / automatic Express detection |
| Install Command | `npm ci` |
| Build Command / Output Directory | Framework defaults; no frontend build or `dist` |
| Node.js version | 22.x or 24.x, matching local development |

Set these server-only environment variables for the intended environment, then deploy:

```env
NODE_ENV=production
MONGODB_URI=YOUR_PRIVATE_ATLAS_URI_WITH_DATABASE_NAME
CLIENT_ORIGIN=https://viarena-web.vercel.app
COOKIE_NAME=viarena_session
SESSION_DAYS=7
SCHOOL_EMAIL_DOMAIN=adnu.edu.ph
RESET_BASE_URL=https://viarena-web.vercel.app/reset-password
TRUST_PROXY_HOPS=1
```

`TRUST_PROXY_HOPS=1` assumes direct deployment behind Vercel's ingress; reassess it when adding proxies. Do not set `PORT` or `VERCEL` manually. Record the backend production origin, e.g. `https://viarena-api.vercel.app`. Check `/api/health` and `/api/workspace`. The root `/` intentionally returns JSON 404 because this project serves the API only.

If deployment protection returns a protection/login page to the frontend proxy, configure production access so the intended proxy can reach the API. Treat preview protection/databases separately.

### 3. Configure and deploy the frontend

For a frontend using `client/vercel.ts`, set `API_PROXY_TARGET` to the HTTPS backend origin without `/api` in the frontend Vercel project. If the frontend still uses `client/vercel.json`, set both API rewrite destinations there and keep them before the SPA fallback.

| Setting | Value |
| --- | --- |
| Root Directory | `client` |
| Framework Preset | Vite |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Node.js version | Same as backend |
| Environment variable | `VITE_API_BASE_URL=/api` |

Vercel serves static assets and applies rewrites. It does **not** run `npm start` or `scripts/serve.mjs`. `API_PROXY_TARGET` also configures local Vite and Node hosting. Rewrite changes need deployment; Vite environment changes need rebuild. See [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) and [external rewrites](https://vercel.com/docs/routing/rewrites).

### 4. Finish and verify

1. Set backend `CLIENT_ORIGIN` and `RESET_BASE_URL` to the final frontend URL and redeploy. Align them again when adding a custom domain.
2. Create the first Admin using the script above from a private local environment pointing to the deployed database.
3. Visit `https://YOUR_FRONTEND/api/health` and `/api/workspace`. Expect JSON, not frontend HTML or a protection page.
4. Test signup → login → refresh → save → refresh → logout, then Organizer publishing and Participant registration/cancellation.
5. Refresh `/profile` to check SPA routing. Missing `/api` routes must remain JSON 404s.
6. Check backend function logs for database/errors without logging secrets or session cookies.

For Preview deployments, use a separate database and explicitly configure backend destinations and allowed frontend origins. Avoid connecting unreviewed previews to production data.

## Ordinary Node hosting alternative

Backend: `npm ci --omit=dev`, then `npm start`. Frontend: `npm ci`, `npm run build`, then `npm start` with runtime `API_PROXY_TARGET=https://YOUR_BACKEND` and host-supplied `PORT`. The frontend server does not load Vite `.env` at runtime; supply runtime values in the host or shell. HTTPS is required for production Secure cookies.

## API and Postman reference

Set a Postman variable `baseUrl=http://localhost:5000/api`. Send JSON with `Content-Type: application/json`. Postman keeps login cookies in its cookie jar; no bearer token is needed. API signup does not log in automatically; the frontend explicitly logs in afterward.

| Method/path relative to `/api` | Purpose |
| --- | --- |
| `GET /health`, `GET /workspace` | Process health / permission-filtered snapshot |
| `POST /auth/signup` | `{name,email,studentId,password}`; Participant only |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Cookie sessions |
| `POST /auth/forgot-password`, `POST /auth/reset-password` | Recovery / `{token,password}` reset |
| `PATCH /users/me` | Own `name`, `studentId`, `bio`, `avatar`; roles rejected |
| `GET /events`, `GET /events/:eventId` | Published list / detail; drafts restricted |
| `POST /events`, `PUT /events/:eventId`, `PATCH /events/:eventId` | Create draft / edit permitted fields |
| `POST /events/:eventId/publish`, `POST /events/:eventId/unpublish` | Visibility |
| `POST /events/:eventId/registrations` | Atomic registration/capacity check |
| `DELETE /events/:eventId/registrations/me` | Own cancellation before start |
| `GET /me/registrations` | Own active registrations |
| `GET /events/:eventId/registrations` | Authorized roster |
| `DELETE /events/:eventId/registrations/:registrationId` | Staff cancellation |
| `GET /admin/users`, `GET /admin/users/:userId` | Admin user list/detail |
| `POST /admin/users/:userId/organizer-role` | `{grant,reason}`; audited role change |
| `GET /admin/users/:userId/role-history` | Role history |
| `GET /workspace/join/:code` | Enabled published-event join code lookup |
| `POST /workspace/actions/:action` | Authorized workspace mutation |

Workspace actions: `createTeam`, `placeMember`, `assignTeamRole`, `saveTask`, `updateTaskStatus`, `saveSchedule`, `removeSchedule`, `saveStream`, `confirmParticipation`, `setCoOrganizer`, `reassignEventOwner`, `generateJoinCode`, `disableJoinCode`. Exact bodies are in [action schemas](./src/validators/workspace.js).

## Code map

| Location | Responsibility |
| --- | --- |
| [server.js](./server.js) | Environment, database, ordinary Node listener |
| [src/app.js](./src/app.js) | Express, API/errors, Vercel export |
| [src/config/db.js](./src/config/db.js) | Reusable database connection |
| [routes/](./src/routes/) | Auth, profiles, events, registrations, admin, workspace |
| [controllers/](./src/controllers/), [services/](./src/services/) | Request handling / database and business operations for every API area |
| [src/middleware/auth.js](./src/middleware/auth.js) | Sessions and event permissions |
| [models/](./src/models/) | MongoDB schemas/indexes |
| [validators/](./src/validators/) | express-validator middleware and shared input schemas |
| [scripts/](./scripts/) | Admin CLI, disposable browser server, syntax checks |

## Troubleshooting

| Symptom | Check |
| --- | --- |
| MongoDB error `8000` | Database user, encoded password, URI database/auth settings |
| MongoDB timeout | Atlas IP list, network, DNS, cluster availability |
| Replica set required | Atlas or initialized local `rs0` |
| Frontend connection error / 502 | Backend port 5000; proxy target has no `/api` suffix |
| Session lost on refresh | Consistent hostname, cookies, production HTTPS, API rewrites |
| Vercel API returns HTML | Protection page, wrong backend domain, SPA fallback intercepting API |
| Vercel 500 | Server-side environment/function logs; health does not check MongoDB |
| Empty events | New database; an Organizer must publish content |
| Port in use | Stop the earlier process with Ctrl+C before restarting |

Older standalone API, file, integration and Postman guides were consolidated here.


VIA-INT-004
For the backend, updated the environment and dependency setup, improved the API and database/server wiring, added shared HTTP utilities, created a disposable browser-test server, and added or updated integration and application smoke tests. I also refreshed the backend documentation for installation, testing, and deployment.

.env.example — updated environment variable examples
package.json — updated scripts and dependencies
package-lock.json — synchronized dependency lockfile
README.md — updated setup, testing, and deployment instructions
src/app.js — connected the API routes and middleware
src/config/db.js — improved database configuration
server.js - server startup and database connection handling
src/utils/http.js — added shared HTTP helpers
scripts/browser-test-server.js — added a disposable backend server for browser tests
tests/integration.test.js — added API integration tests
tests/crud.test.js - CRUD, persistence and application smoke tests
## Instructor architecture and implementation notes

The repository itself is the backend folder; no second nested backend/package installation is needed. The instructor reference is [backend-structure](https://github.com/Accerly13/backend-structure/tree/main/backend). Its server, controller, service and express-validator examples were inspected. The lecture PDF was not present in this workspace, so PDF-specific details could not be verified.

`Frontend ? routes ? validators ? controllers ? services ? Mongoose models ? MongoDB`

`server.js` loads dotenv, starts Express from `src/app.js`, connects through `src/config/db.js`, and listens only after MongoDB connects. The app remains separately importable for tests and Vercel. The root entry is the only server launcher.

~~~text
viarena-backend/
+-- server.js
+-- package.json / package-lock.json
+-- .env                  # private; never commit
+-- .env.example          # placeholders only
+-- .gitignore
+-- src/
|   +-- app.js            # Express configuration and serverless export
|   +-- routes/           # API endpoints and their middleware
|   +-- controllers/      # Request handling and HTTP responses
|   +-- services/         # Business rules and database queries
|   +-- validators/       # Shared and feature-specific input rules
|   +-- models/           # Mongoose schemas and indexes
|   +-- config/db.js
|   +-- middleware/
|   +-- utils/http.js
+-- scripts/              # administrator creation, syntax check, browser test API
~~~

Routes contain HTTP methods, validation and authentication middleware, and controller calls. Controllers check express-validator results and pass plain input values to services; services receive no Express request/response objects. Database session lookup also runs in the authentication service. Session and audit records are internal records with controlled operations, not public unrestricted CRUD resources.

All input validation uses express-validator directly, including the administrator CLI and tests. The former Zod dependency and schema adapter have been removed. Routes run body, ID and query rules before controllers. This preserves the existing frontend error format: HTTP 400 with `error` and `details.fieldErrors`. Unknown fields on profile edits, event edits and workspace actions are rejected. Signup ignores requested roles and event creation ignores requested ownership; the server assigns these fields. Existing cookie sessions, permission checks and registration transactions are preserved.

### Models and MongoDB collections

| Model | Collection | Purpose / constraints |
| --- | --- | --- |
| User | users | School accounts, hashed passwords; unique email and student ID |
| Session | sessions | Hashed cookie tokens; unique token and expiry TTL index |
| Event | events | Draft/published events, bounded text, positive integer capacity, owner/staff and stream settings |
| Registration | registrations | Unique event/user pair, Registered or Cancelled |
| Team | teams | Unique event/team name, members, manager and handlers |
| Task | tasks | Team assignment, deadline, To Do/In Progress/Done |
| Schedule | schedules | Event agenda with start/end times |
| Attendance | attendances | Unique event/user verified participation |
| JoinCode | joincodes | Unique event and code; enabled flag |
| AuditLog | auditlogs | Actor, action, event/user target, reason and changes |

Workspace models share [models/Workspace.js](./src/models/Workspace.js) and their related routes/controllers/services/validators use the workspace files. Streams are embedded in events. The existing action API is preserved for the React store; teams/tasks/attendance/join codes do not expose unrestricted generic CRUD endpoints.

### Event REST additions

| Method | Path | Input and behavior |
| --- | --- | --- |
| PUT | /api/events/:eventId | All required event fields, same permissions as PATCH; replaces editable fields |
| DELETE | /api/events/:eventId | Owner/Admin only; draft with no registration history; removes dependent workspace records atomically |

Published events and any event with registration history return 409 on deletion. Unpublish those events to hide them while preserving history. Malformed IDs return 400, missing records 404, duplicate unique values 409, forbidden operations 403, and unexpected errors a generic 500. Mongoose validation failures return 400. PUT and PATCH run schema validation and document validation on save.

### Example requests and Postman walkthrough

If you have a local Postman collection, set its base URL to `http://localhost:5000/api`.

Event POST/PUT example:

~~~json
{
  "title": "Campus Tournament",
  "category": "Esports",
  "description": "Campus event",
  "venue": "Campus Hall",
  "start": "2035-06-15T09:00:00+08:00",
  "end": "2035-06-15T17:00:00+08:00",
  "deadline": "2035-06-14T17:00:00+08:00",
  "capacity": 100,
  "cover": "",
  "eligibility": "Students"
}
~~~

For partial updates use `PATCH /api/events/:eventId` with `{"title":"Updated Campus Tournament"}`. Team creation uses `POST /api/workspace/actions/createTeam` with `{"eventId":"YOUR_EVENT_ID","name":"Team Alpha"}`. Set `taskId`/`scheduleId` to null when creating and an existing ID when editing with saveTask/saveSchedule.

1. Sign up a Participant, repeat signup to verify 409, and submit an invalid email/password to verify 400.
2. Create an Admin with the documented CLI; log in as Admin and grant Organizer with a reason. Log in as that Organizer.
3. Create a draft, GET it as its owner, PATCH/PUT it, publish it, and GET the public list/detail. Guest access to a draft must return 404.
4. Log in as Participant and register. Repeat to verify 409; verify own registration and the Organizer's roster. Test concurrent registrations against capacity.
5. As staff, create a team and place a registered participant; repeat the team name to verify 409. Assign Manager/Handler, create/edit a task, update task status, create/edit/remove a schedule, save stream settings, verify participation, and enable/disable a join code. Check each change in GET /workspace and refresh the frontend.
6. For each ID-taking operation, replace its ID with `invalid` (400) and an unused valid 24-character ID (404 where a record is required). Retry as a guest (401) and an unauthorized Participant (403).
7. Cancel the registration and verify team/task/attendance cleanup. Confirm deletion rejects published events or registration history (409); use a separate unused draft to test successful DELETE and subsequent 404.
8. Restart the backend against the same database and verify event/profile/registration data persists. Restarting a disposable test database intentionally clears it.

### Validation results and limits

The automated backend suite uses disposable MongoDB replica sets and covers account duplication, event POST/GET/PUT/PATCH/DELETE, malformed JSON, bad/missing IDs, invalid dates/capacity, query validation, duplicate teams, authorization, registration concurrency and cleanup, workspace features, and API/database reconnection with persisted records and sessions. Existing browser tests exercise the React frontend through both development and production proxies. Run `npm run check` in this backend and `npm test` if you have a local copy of `tests/`; run `npm run test:e2e` in the frontend for current results. Importing the collection does not itself execute tests.

The instructor PDF remains unavailable. Production password recovery still requires an email provider. Atlas or a local replica set is required for transactions. No private Atlas database was used for automated tests. Credential values previously present in the tracked environment example were replaced with placeholders; rotate any credentials that were exposed there. The actual private .env is preserved.
