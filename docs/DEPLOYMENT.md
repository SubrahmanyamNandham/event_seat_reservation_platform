# SeatFlow — Deployment

## Local development (this machine — no Docker)

PostgreSQL 18 dev cluster is provisioned at `d:\Event_reservation_platform\.dev\pgdata` on port
5433, user `seatflow`, database `seatflow` (trust auth).

1. Create a Python venv and install backend dependencies:
   ```
   cd backend
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -e ".[dev]"
   ```
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` to
   `postgresql+asyncpg://seatflow@127.0.0.1:5433/seatflow`.
3. Run migrations: `alembic upgrade head`.
4. Start the API: `uvicorn app.main:app --reload --port 8000`.
5. Start the expiration worker (separate process): `python -m app.workers.expiration_worker`.
6. Frontend: `cd frontend && npm install && npm run dev` (Vite), then deploy to Vercel.

## Production

- Frontend: Vercel.
- Backend: Render or Railway (stateless; multiple replicas safe because locking is in PostgreSQL).
- Database: Managed PostgreSQL.
- Redis: optional (rate limiting / caching), never authoritative.
- Worker: separate backend process running `app.workers.expiration_worker`.
- `docker-compose.yml` starts PostgreSQL, runs Alembic once, then starts the API, expiration worker,
  and Nginx-served frontend. The frontend proxies `/api` to the backend on the Compose network.
- Docker is not installed in the development environment, so this Compose topology has not been
  run or verified locally.
- Vercel builds must set `VITE_API_URL` to the deployed API origin. Configure the backend CORS
  allowlist to include the deployed frontend origin.
- Authentication rate limits are shared across API replicas through PostgreSQL.
- Before `docker compose up`, set `POSTGRES_PASSWORD`, a Compose-network `DATABASE_URL`, a unique
  `JWT_SECRET` with at least 32 characters, and explicit `CORS_ORIGINS`.

## Environment variables

`DATABASE_URL`, `JWT_SECRET`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `HOLD_TTL_SECONDS`
(default 120), `MAX_HOLD_TTL_SECONDS` (default 3600), `MAX_HOLD_QUANTITY`, `EXPIRATION_BATCH_SIZE`, `EXPIRATION_POLL_SECONDS`,
`DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `AUTH_LOGIN_RATE_LIMIT`, `AUTH_REGISTER_RATE_LIMIT`,
`ENVIRONMENT`, `LOG_LEVEL`, and `CORS_ORIGINS`.

## Migrations

Alembic (`backend/alembic.ini`, `backend/migrations/`). Run `alembic upgrade head` on deploy.

## CI

`.github/workflows/ci.yml`: backend (Python 3.12 + Postgres 18 service: install, migrate, test)
and frontend (Node 24: install, strict typecheck/build, unit tests).
