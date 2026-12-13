# VideoFetch

Paste a YouTube or TikTok link, see the video's details, preview it, and download media when an authorized
source provides it. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

> VideoFetch uses only official platform APIs and embeds. It does not bypass DRM, paywalls, private videos or
> platform access controls, and metadata access is never treated as permission to download.

## Status

Phase 1 (project setup) is complete. See the phase table in `docs/ARCHITECTURE.md`.

## Requirements

* Node.js 20.19+ (22 LTS recommended)
* PostgreSQL 14+ (or Docker, using the included `docker-compose.yml`)

## Local setup

```bash
# 1. Database
docker compose up -d            # or point DATABASE_URL at your own PostgreSQL

# 2. Backend
cd backend
cp .env.example .env            # then set JWT_SECRET (openssl rand -hex 32)
npm install                     # also runs prisma generate
npx prisma migrate dev          # creates the tables
npm run dev                     # http://localhost:4000/api/health

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

The home page shows a live "Service online" badge when the frontend can reach the API and the API can reach
the database.

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | no | `development`, `test` or `production` |
| `PORT` | no | API port, default `4000` |
| `CORS_ORIGINS` | no | Comma-separated allowed frontend origins |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `JWT_SECRET` | yes | Secret for signing JWTs, at least 32 chars in production |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `1h` |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | no | Rate limiting window and request cap |
| `YOUTUBE_API_KEY` | Phase 3 | YouTube Data API v3 key (server-side only) |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REDIRECT_URI` | Phase 3 | TikTok Login Kit app credentials |
| `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `DOWNLOAD_LINK_TTL_SECONDS` | Phase 5 | Authorized media storage and limits |

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend URL. Leave empty in dev to use the Vite `/api` proxy |
| `VITE_CONTACT_EMAIL` | Optional address shown on the Contact page |

`VITE_` variables are public. Never put API keys or secrets in the frontend.

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| backend | `npm run dev` | API with auto-reload |
| backend | `npm test` | Vitest unit + integration tests (needs the database) |
| backend | `npm run prisma:migrate` | Create/apply migrations in development |
| backend | `npm run prisma:deploy` | Apply migrations in production |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | Production build to `dist/` |
| frontend | `npm run lint` | oxlint |

## API (so far)

`GET /api/health` returns `200 { success: true, status: "ok", database: "connected" }`, or `503` when the
database is unreachable. All errors use `{ success: false, message }`.
