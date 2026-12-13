# VideoFetch

Paste a YouTube or TikTok link, see the video's details, preview it, and download media when an authorized
source provides it. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

> VideoFetch uses only official platform APIs and embeds. It does not bypass DRM, paywalls, private videos or
> platform access controls, and metadata access is never treated as permission to download.

## Status

All seven phases are complete: setup, URL processing, platform integrations, frontend, authorized downloads,
security and testing, and deployment preparation. Deploy with [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). See the phase table in `docs/ARCHITECTURE.md`.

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
npx prisma generate             # Prisma 7: regenerate the client after schema changes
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
| `YOUTUBE_API_KEY` | for YouTube metadata | YouTube Data API v3 key (server-side only). Without it YouTube analysis returns "Video information is currently unavailable." |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REDIRECT_URI` | for TikTok linking | TikTok Login Kit app credentials. Public TikTok metadata (oEmbed) works without them |
| `TOKEN_ENCRYPTION_KEY` | for TikTok linking | 64 hex chars; encrypts stored OAuth tokens (AES-256-GCM) |
| `FRONTEND_URL` | no | Where the TikTok OAuth callback redirects the browser |
| `METADATA_CACHE_HOURS` | no | How long cached metadata is reused, default `24` |
| `STORAGE_DRIVER` | no | `local` (default) or `s3` |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `S3_PREFIX` | with `s3` | S3-compatible bucket (private) |
| `STORAGE_DIR` | no | Directory for the local driver, default `./storage` |
| `MAX_UPLOAD_BYTES` | no | Upload size limit, default 100 MB |
| `DOWNLOAD_LINK_TTL_SECONDS` | no | Lifetime of a signed download link, default 900 |
| `FILE_RETENTION_HOURS` | no | How long uploaded files are kept, default 24 |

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
| backend | `npm test` | 210 Vitest unit + Supertest integration tests (needs the database) |
| backend | `npm run prisma:migrate` | Create/apply migrations in development |
| backend | `npm run prisma:deploy` | Apply migrations in production |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | Production build to `dist/` |
| frontend | `npm run lint` | oxlint |

## API (so far)

All responses are JSON with a boolean `success`. Errors are `{ success: false, message, code? }`.

### `GET /api/health`
`200 { success: true, status: "ok", database: "connected" }`, or `503` when the database is unreachable.

### `POST /api/video/analyze`
Body: `{ "url": "https://www.youtube.com/watch?v=VIDEO_ID" }`

Accepted URLs

* YouTube: `youtube.com`, `www.`, `m.`, `music.` (`/watch?v=`, `/shorts/`, `/embed/`, `/live/`), `youtu.be/ID`,
  `youtube-nocookie.com/embed/ID`
* TikTok: `tiktok.com/@user/video/ID` (`www.`, `m.`), `tiktok.com/embed/v2/ID`
* TikTok share links `vm.tiktok.com/CODE`, `vt.tiktok.com/CODE`, `tiktok.com/t/CODE`, resolved by a controlled
  resolver that never follows redirects off TikTok's own HTTPS hosts (max 3 hops, 5 s timeout)

Success (`200`):
```json
{
  "success": true,
  "platform": "youtube",
  "videoId": "VIDEO_ID",
  "watchUrl": "https://www.youtube.com/watch?v=VIDEO_ID",
  "embedUrl": "https://www.youtube-nocookie.com/embed/VIDEO_ID",
  "metadata": null,
  "metadataMessage": "Video information is currently unavailable.",
  "downloadAvailable": false
}
```

Errors: `400` "Please provide a video URL." / "Invalid video URL." / "This platform is not supported.",
`422` short link could not be resolved, `429` rate limited.

Metadata sources: YouTube Data API v3 `videos.list` (title, channel, thumbnail, duration, embeddable). TikTok
oEmbed (title, creator, thumbnail; no duration). If the signed-in user linked TikTok and the video is theirs,
the Display API `/v2/video/query/` adds duration and `ownedByUser: true`. Fields a platform does not return stay
`null`. Results are cached in `Video`; stale cache is served if the platform is temporarily down
(`metadataStale: true`).

Additional errors: `404 VIDEO_UNAVAILABLE` (private, removed or non-existent) and `503 METADATA_UNAVAILABLE`
(API not configured, quota, outage). Both still include `platform`, `videoId`, `watchUrl` and `embedUrl` so the
UI can offer the official viewing option. `downloadAvailable` is always `false` here: metadata is never
download permission.

### `GET /api/video/:platform/:videoId`
Returns previously processed metadata, `404` "Video information is currently unavailable." when none is stored,
`400` for an unsupported platform or an ID that fails the platform's format rules.

### Auth

JWT in `Authorization: Bearer <token>`. Passwords are bcrypt-hashed (cost 12). Credential endpoints are limited
to 10 requests per 15 minutes per IP.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | no | `{ email, password }` (8 to 128 chars) -> `201 { user, token }` |
| POST | `/api/auth/login` | no | `{ email, password }` -> `{ user, token }`, `401` on bad credentials |
| POST | `/api/auth/logout` | yes | Invalidates all of the user's existing tokens |
| GET | `/api/auth/profile` | yes | `{ user, tiktok: { configured, linked, scope } }` |
| POST | `/api/auth/tiktok/connect` | yes | `{ authorizeUrl }` for TikTok Login Kit (scopes `user.info.basic,video.list`) |
| GET | `/api/auth/tiktok/callback` | no | OAuth redirect target; checks one-time `state`, stores encrypted tokens, redirects to `FRONTEND_URL/account` |
| DELETE | `/api/auth/tiktok` | yes | Revokes and deletes the linked TikTok tokens |

### Authorized downloads

VideoFetch never downloads media from YouTube or TikTok. A file is downloadable only when the signed-in user
uploaded it, confirmed they hold the rights (`X-Rights-Confirmation: owner`), and the server verified it.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/download/upload?fileName=&videoUrl=` | yes | Raw file body, `Content-Type` `video/mp4`, `video/quicktime` or `video/webm`. Content is checked by magic bytes and must match the declared type. `413` over `MAX_UPLOAD_BYTES`, `415` wrong type. Optional `videoUrl` links the file to a TikTok video, only if the Display API confirms the user owns it (YouTube ownership can't be verified, so `422`). |
| GET | `/api/download/mine` | yes | The user's active files |
| POST | `/api/download/request` | yes | `{ downloadId }` or `{ platform, videoId }` -> `201 { downloadId, downloadUrl, expiresAt }`. `404` "No authorized download source is available." for missing or someone else's files |
| GET | `/api/download/:downloadId?token=` | link token | Streams the file with `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `nosniff`. `401` no or bad token, `403` token for another file, `410` expired link or file |
| DELETE | `/api/download/:downloadId` | yes | Deletes the user's file |

Files are stored under server-generated UUID keys (never user-supplied paths), and expired files are deleted
by a cleanup job every 10 minutes. When a user analyzes a TikTok video they linked a file to,
`downloadAvailable` is `true` and `downloadId` is included.

## Security summary

* **SSRF**: user URLs are parsed with WHATWG `URL`, hostnames matched exactly against per-platform allowlists
  (lookalikes, IPs, credentials, custom ports and non-HTTP schemes rejected). Only validated IDs reach fixed
  official endpoints, and redirects are refused (`redirect: 'error'`). TikTok share links are resolved hop by
  hop, never leaving TikTok's HTTPS hosts.
* **Headers**: Helmet on the API with `default-src 'none'`, `frame-ancestors 'none'`, `no-referrer`, HSTS.
  The frontend's `vercel.json` sets a CSP that allows only its own scripts and the official YouTube/TikTok embeds.
* **CORS**: explicit origin allowlist (`CORS_ORIGINS`), no credentialed CORS.
* **Rate limiting**: global per-IP limit, stricter limits on analyze, login/register and uploads.
* **Auth**: bcrypt (cost 12), HS256 JWTs with server-side revocation on logout, constant-time-ish login.
* **OAuth**: one-time, expiring `state`; TikTok tokens AES-256-GCM encrypted at rest; client secret never leaves
  the backend.
* **Files**: magic-byte type checks, size limits while streaming, server-generated keys, path traversal guard,
  signed links bound to user and file, expiry with automatic deletion, `Content-Disposition: attachment`,
  `nosniff`, `no-store`.
* **Errors and logs**: generic 500 messages; logs never include bodies or headers, and `token`, `code`,
  `state` and similar query values are redacted.
* JWTs are stored in `localStorage` for simplicity. The strict CSP limits XSS exposure; moving to an
  httpOnly cookie is a possible future hardening.

## Getting platform credentials

**YouTube Data API v3**: in Google Cloud Console create a project, enable "YouTube Data API v3", create an API
key, and restrict it to that API (and to your backend's IP in production). Each analyze costs 1 quota unit
(default quota 10,000/day), and cached results cost nothing.

**TikTok**: at developers.tiktok.com create an app, add Login Kit (Web) and the Display API, request the
`user.info.basic` and `video.list` scopes, and register `TIKTOK_REDIRECT_URI` exactly (for example
`https://your-api.onrender.com/api/auth/tiktok/callback`).
