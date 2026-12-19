# SPMS

**Sale & Product Management System** — a multi-tenant point-of-sale, inventory and
storefront platform: Express + PostgreSQL API, React + Vite frontend.

Each business (tenant) gets its own users, products, stock, orders, customers and
a public online store, all isolated in one database and served by one backend.

---

## Feature highlights

- **POS & orders** — sell screen with cart, customer picker, held sales, receipts,
  refunds/cancel with audit trail, online orders from the public storefront.
- **Inventory** — products, categories, suppliers, stock levels and stock log.
- **Customers & warranties** — customer records, warranty and service requests.
- **Payments** — Bakong KHQR subscription billing with a manual super-admin
  settlement ledger (no mock payment flow).
- **Reports & analytics** — dashboard, sales summary, exports (Excel/PDF).
- **Multi-tenant + super admin** — tenant onboarding, plans, suspension, system
  stats, activity logs.
- **Security** — JWT with token-version revocation, forced password change,
  2FA (SMS OTP / TOTP), role policy (admin / staff / cashier / viewer), RLS
  migrations, rate limiting, helmet, CORS allowlist, secret scanning.

---

## Architecture

```
                         ┌──────────────────────────────┐
  Browser (staff/admin)  │  React 18 + Vite + Router    │
  Public shopper  ──────▶│  TanStack Query · Tailwind 4 │
                         └──────────────┬───────────────┘
                                        │ /api (JSON, JWT Bearer, x-tenant-id)
                                        ▼
                         ┌──────────────────────────────┐
                         │  Express API (Node ≥ 20)     │
                         │  helmet · CORS · rate limits │
                         │  request-id · timing · logs  │
                         │  auth → rolePolicy → routes  │
                         └──────────────┬───────────────┘
                                        │ pg connection pool
                                        ▼
                         ┌──────────────────────────────┐
                         │  PostgreSQL 17               │
                         │  tenants · users · products  │
                         │  orders · stock · payments   │
                         │  RLS policies · migration    │
                         │  ledger (schema_migrations)  │
                         └──────────────────────────────┘
```

**Request lifecycle:** `backend/src/app.js` applies helmet → request id → timing → CORS →
body parsing → access log → rate limits → route mounting. `authenticate`
validates the JWT (HS256), reloads the user, checks token version, account and
tenant status, and enforces password-change rules. `rolePolicy` then gates
writes and admin-only routes. Tenant-scoped queries always take the tenant from
the authenticated scope (super admins must pass an explicit `x-tenant-id` for
writes), never from the request body.

**Frontend:** `frontend/src/App.jsx` lazy-loads every route behind `ProtectedRoute` /
`SuperAdminRoute`; `AuthContext` persists the session; the axios client injects
the bearer token and tenant headers and sanitizes errors before logging.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Node ≥ 20, Express 4, `pg`, JWT, bcryptjs, helmet, express-rate-limit, winston, morgan, multer + sharp, Bakong KHQR, qrcode, exceljs |
| Frontend | React 18, Vite 5, React Router 7, TanStack Query 5, Tailwind CSS 4, Recharts, framer-motion, lucide-react, axios, react-hot-toast |
| Database | PostgreSQL 17 (Docker locally; Supabase / Neon / Render-managed in production) |
| Testing | Jest + supertest (API/integration), Playwright (browser e2e), Dockerized disposable test database |
| CI/CD | GitHub Actions (`.github/workflows/ci.yml` = verify, `.github/workflows/nightly.yml` = verify:full), Render (backend), Vercel (frontend) |

---

## Repository layout

```
SPMS_App/
├─ backend/            Express API
│  ├─ src/
│  │  ├─ app.js        app wiring, health checks, middleware order
│  │  ├─ routes/       auth, dashboard, products, orders, customers, stock,
│  │  │                suppliers, users, tenants, categories, payment,
│  │  │                warranties, services, public, reports, uploads
│  │  ├─ middleware/   auth, rolePolicy, rateLimit, requestId, timing, cache
│  │  ├─ config/       env, postgres pool, plans
│  │  └─ utils/        logger, paging, openapi, smsOtp, totp, imageStorage
│  ├─ scripts/         dev orchestrator, migration runner, verify, e2e, tools
│  └─ tests/           Jest suites + DB harness (baseline → migrations)
├─ frontend/           React app
│  └─ src/
│     ├─ components/   sell/, orders/, domain screens
│     ├─ pages/        Landing, Pricing, Register, Storefront, Settings,
│     │                Help, SuperAdmin/
│     ├─ context/      AuthContext, ThemeContext
│     ├─ api/          axios client, base URL, list helpers, query keys
│     └─ utils/        roles, pdf export, production assets
├─ database/           canonical SQL for the app runner and tests
│  ├─ migrations/      001–034 (immutable once applied)
│  ├─ baseline.sql     generated by backend/scripts/make-baseline.js
│  ├─ seeds/           demo data
│  ├─ checks/          read-only pre-deploy checks
│  └─ local/           local PostgreSQL app-role setup
├─ supabase/           deployment packaging for Supabase
│  ├─ migrations/      consolidated schema migration
│  └─ seed.sql         local-only demo seed (never pushed remotely)
├─ e2e/                Playwright specs
├─ docs/               architecture, ops, release, restore, audits
└─ docker-compose*.yml test / dev / all-in-one local stacks
```

---

## Quick start

Requirements: **Node 20+**, npm, and either Docker Desktop or a native
PostgreSQL 17/18 install.

### Option A — native PostgreSQL (no Docker for dev)

1. As the `postgres` superuser, run `database/local/001_app_role.sql` once.
   It creates the least-privilege login role `spms_app`, makes it own `spms_db`,
   and adds `NOLOGIN` placeholders for the `anon` / `authenticated` names used by
   historical migrations. The app never connects as `postgres`.
2. Copy env templates and fill in local values (never commit `.env`):
   `backend/.env.example` → `backend/.env`,
   `frontend/.env.example` → `frontend/.env`.
3. Install and run:

```bash
npm run install:all
npm run dev
```

`npm run dev` runs preflight → migrate → seed → backend + frontend in one
command, and fails with a Windows-friendly message if PostgreSQL is down, the
password is wrong, or `spms_db` is missing. It refuses non-loopback databases
and cleans up both servers on Ctrl+C.

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:5000` (`/health` → `{"status":"healthy","db":"connected"}`)
- Demo login (seeded once, local only): `demo_admin` / `Demo1234!`

### Option B — Docker dev database

Without `backend/.env` (or with `DEV_DB_MODE=docker`), the dev database falls
back to the historical container `spms_dev` on `127.0.0.1:15433`.

### Useful local commands

```bash
npm run db:dev:preflight   # check PostgreSQL, database and app role
npm run db:dev:migrate     # baseline an empty DB, then run pending migrations
npm run db:dev:seed       # idempotent demo shop seed
npm run smoke:local       # /health, login, list routes, CRUD against the dev DB
npm run db:reset:local    # drops ONLY the public schema of spms_db, then rebuilds
```

`db:reset:local` requires typing a confirmation phrase and never drops the
database or the role.

---

## Everyday workflow

```
edit code ─▶ npm run dev ─▶ npm run verify ─▶ npm run test:e2e ─▶ commit/PR ─▶ CI ─▶ deploy
                              │
                              ├─ disposable test DB (Docker, 127.0.0.1:15432)
                              ├─ Jest --runInBand (API + integration)
                              ├─ test-name gate vs committed baseline
                              ├─ backend + frontend ESLint
                              ├─ frontend production build (chunk sizes)
                              ├─ npm audit --omit=dev --audit-level=high
                              └─ gitleaks secret scan
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Full local dev loop (DB + servers) |
| `npm run verify` | The one gate: tests, name gate, lint, build, audit, secrets, store check |
| `npm run test:e2e` | Playwright against a real backend on the test DB + built frontend (`127.0.0.1:5055` / `4173`) |
| `npm run verify:full` | verify + mutation run + Playwright + suite ×3 (owner-run / nightly) |
| `npm run docs:openapi` | Regenerate `docs/openapi.json` from mounted routes |
| `npm run names:diff` | Review proposed test-name baseline changes |

The test database is a disposable tmpfs container from `docker-compose.test.yml`
and is always separate from dev. `maxWorkers` stays 1 until parallel databases
are enabled.

---

## Configuration

Copy the templates in `backend/` and `frontend/`; production secrets belong in
the host's secret store, never in a committed file.

| Variable | Used by | Notes |
| --- | --- | --- |
| `DATABASE_URL` | backend | Postgres connection; local dev URLs must stay on loopback |
| `DEV_DB_MODE` | dev scripts | `local` = native PostgreSQL, anything else = Docker dev container |
| `DEV_DB_PORT`, `DEV_DB_NAME` | dev scripts | defaults `5432` / `spms_db` in local mode, `15433` / `spms_dev` in Docker mode |
| `TEST_DB_PORT` | jest / Playwright | disposable test container, default `15432` |
| `DB_POOL_MAX` | backend | pool size, integer 1–50, default `10` |
| `JWT_SECRET` | backend | generate a random value; rotating it signs users out |
| `CORS_ORIGINS`, `FRONTEND_URL` | backend | comma-separated / single frontend origin |
| `DB_SSL_CA` | backend | optional PEM text or path for a private CA; verification stays on |
| `VITE_API_URL` | frontend | backend API base for production builds, e.g. `https://api.example.com/api`; dev uses the same-origin `/api` proxy |
| `VITE_PROXY_TARGET` | frontend dev | where the Vite `/api` proxy connects; defaults to `http://localhost:5000` |
| `VITE_GA_ID` | frontend | optional analytics measurement ID; only loaded on production hosts |
| `API_DOCS_SERVER_URL` | backend | server URL advertised in `/api-docs.json` |
| `VITE_SENTRY_DSN` | frontend | optional error reporting |
| `BAKONG_ACCOUNT_ID`, `BAKONG_MERCHANT_NAME`, `BAKONG_MERCHANT_CITY` | backend | Bakong KHQR merchant settings |
| `INFOBIP_API_KEY`, `INFOBIP_BASE_URL` | backend | Infobip SMS provider (phone verification / login OTP); base URL is the portal value without `https://` |
| `INFOBIP_SENDER` | backend | optional Infobip sender ID; empty means the account default sender |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | backend | fallback SMS provider, used only when Infobip is not configured |

Stripe / SMTP entries are placeholders — subscription payment is **Bakong KHQR
with manual admin confirmation**: a QR is generated and a super admin marks the
session paid through the API. There is no mock or fake payment flow. See
`docs/OPERATIONS.md` for the settlement procedure.

---

## Database & migrations

There are two consumers of the SQL, with different rules:

- **`database/` is canonical for the app.** `backend/scripts/run_migration.js`
  applies `database/migrations/*.sql` with an advisory lock, per-migration
  transactions, sha256 checksums and a two-pass idempotency check against the
  `schema_migrations` ledger. Jest builds its DB from `database/baseline.sql`
  plus every migration, then replays the full upgrade on an already-migrated DB
  and asserts the schema is unchanged.
- **`supabase/` is deployment packaging.** `supabase/migrations/` holds the
  consolidated schema migration and `supabase/seed.sql` the local-only demo
  seed (`supabase db push` never sends the seed to a remote project).

Rules: migrations are immutable once applied (checksums enforce it); changes go
in a new additive, idempotent migration; never connect production tooling to a
live database from a local script.

---

## Security model

- **AuthN/AuthZ:** HS256 JWT; token version revocation; forced password change;
  account/tenant status checks; central role policy (`admin`, `manager`,
  `owner`, `staff`, `cashier`, `viewer`, super admin).
- **Tenant isolation:** scope from the token; explicit tenant for super-admin
  writes; orphaned-user protection.
- **Transport/app:** helmet, CORS allowlist, rate limits (general, auth,
  register, password, reports), 10 MB JSON limit, request IDs and timings on
  every response.
- **Data:** RLS and privilege migrations (`022`, `025`), least-privilege app
  role locally, TLS with certificate verification for cloud databases.
- **Supply chain:** `npm audit` gate, gitleaks secret scan, migration checksums,
  Gitleaks also runs in CI.

---

## Observability

- `GET /health` (compat), `GET /health/live` (process), `GET /health/ready`
  (DB check with timeout).
- Every response carries `X-Request-Id` (echoed if supplied) and
  `X-Response-Time`; 404/error bodies include `requestId`, and logs use the same
  ID so one value traces client → server.
- `GET /api-docs` (HTML viewer) and `GET /api-docs.json` (OpenAPI 3, generated
  from the mounted routes).
- Optional Sentry on the frontend (`VITE_SENTRY_DSN`).

---

## Deploy

- **Backend → Render** (`render.yaml`, owner-controlled): `NODE_ENV=production`,
  health check `/health`, secrets set in the Render dashboard.
- **Frontend → Vercel** (`frontend/vercel.json` rewrites `/api` to the Render
  backend and serves the SPA).
- **Database → Supabase / Neon / other** via `DATABASE_URL` in the host env.
  Never put the connection string in git. `NODE_ENV=production` enables TLS with
  certificate verification; use `DB_SSL_CA` for a private CA.

Before deploying: `npm run verify` and `npm run test:e2e`. For schema changes,
rehearse (`npm run rehearse -- <schema-only-dump.sql>`) and apply with the
approved migration path. After deploying: monitor `/health`. Rollback is a
redeploy of the previous tag — never by hand-editing files or dropping tables
(see `docs/OPERATIONS.md`, `docs/RELEASE.md`, `docs/RESTORE.md`).

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `port 5173/5000 already in use` | Close the process or set `DEV_BACKEND_PORT` / `DEV_FRONTEND_PORT` |
| `Start Docker Desktop` during verify/e2e | Start Docker (the test DB needs it) or set `TEST_DB_PORT` |
| Port reserved on Windows | `netsh interface ipv4 show excludedportrange protocol=tcp`, then pick another port |
| `database "spms_db" does not exist` | Run `database/local/001_app_role.sql` once as postgres |
| `ECONNREFUSED` on backend start | Start PostgreSQL (`services.msc` → postgresql-x64-18) |
| `PASSWORD_CHANGE_REQUIRED` | The account must change its password first (`/change-password`) |

---

## Documentation

`docs/README.md` (API overview) · `docs/PRODUCT.md` · `docs/ROUTES.md` ·
`docs/SCHEMA_CONTRACT.md` · `docs/LIVE_SCHEMA.md` · `docs/OPERATIONS.md` ·
`docs/RELEASE.md` · `docs/RESTORE.md` · `docs/ELON_5_STEP_AUDIT.md` ·
`ADMIN_GUIDE.md` · `USER_GUIDE.md` · `DEPLOY_CHECKLIST.md` ·
`PRODUCTION_READINESS.md`

## Contributing rules

- No production DB access from local scripts; no committed secrets; the test
  database stays separate from the dev database.
- Tests may only be changed by the owner; a test must fail when the behaviour in
  its title is removed.
- `npm run verify` must pass before a commit; CI runs it on every push/PR.
