# VideoFetch architecture

## Overview

```
 Browser (React + Vite, Tailwind)
   │  HTTPS, JSON (Axios)          no API keys in the frontend
   ▼
 Express REST API  ──────────────► YouTube Data API v3          (metadata)
   │  helmet, CORS, rate limit  ──► TikTok oEmbed / Login Kit / Display API (metadata, user-authorized videos)
   │  validators, JWT auth
   ├──► PostgreSQL (Prisma)        users, cached video metadata, download records
   └──► Object storage (S3-compatible; local dir in dev)
                                    only authorized media, short-lived signed download links
```

Principles

* Frontend and backend are separate deployables (Vercel / Render or Railway).
* The backend never fetches arbitrary user-supplied URLs. A URL is parsed, its hostname is matched exactly
  against an allowlist, the video ID is extracted, and only the ID is sent to fixed official API endpoints.
  This is the core SSRF defence.
* Metadata access is never treated as download permission. A download is offered only when an authorized
  source provides the file (user's own upload, or an official platform download mechanism).
* No DRM, paywall, private-video or access-control circumvention, and no stream extraction.

## Folder structure

```
videofetch/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          User, Video, Download models
│   │   └── migrations/
│   ├── prisma.config.js           Prisma 7 config (DATABASE_URL)
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js        Prisma client (pg driver adapter)
│   │   │   └── environment.js     env loading + validation
│   │   ├── controllers/           video, download, auth           (Phases 2, 3, 5)
│   │   ├── routes/                health, video, download, auth
│   │   ├── services/              youtube, tiktok, tiktokShortLink, tiktokAccount, metadata,
│   │   │                          auth, download, storage (+ storage/local, storage/s3 drivers)
│   │   ├── middleware/            error, rateLimit, auth
│   │   ├── validators/            url.validator.js, platforms/{youtube,tiktok}.js
│   │   ├── utils/                 platformDetector.js, response.js
│   │   ├── app.js                 Express app factory (used by tests)
│   │   └── server.js              process entry, graceful shutdown
│   ├── tests/                     Vitest unit + Supertest integration tests
│   ├── railway.json
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/            Navbar, Footer, Layout, PageShell
│   │   │   ├── ui/                Logo, ThemeToggle, StatusBadge, ...
│   │   │   ├── account/           MyFiles (uploads, links)
│   │   │   ├── home/              HowItWorksSection
│   │   │   └── video/             UrlInput, VideoPreview, VideoResult, DownloadPanel
│   │   ├── context/               ThemeContext, AuthContext
│   │   ├── hooks/                 useTheme, useBackendStatus, ...
│   │   ├── pages/                 Home, HowItWorks, About, Privacy, Terms, Contact, Account, 404
│   │   ├── services/api.js        Axios instance + error normalisation
│   │   ├── App.jsx                routes
│   │   └── main.jsx
│   ├── vite.config.js             Tailwind plugin, /api dev proxy
│   ├── vercel.json                SPA rewrites
│   └── .env.example
├── docs/
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
├── render.yaml                    Render Blueprint (API + PostgreSQL)
├── docker-compose.yml             local PostgreSQL
└── README.md
```

## Request flow: analyze a URL (Phases 2 to 4)

1. `POST /api/video/analyze { url }` hits the rate limiter, then the URL validator.
2. `platformDetector` parses with WHATWG `URL`, requires `https:`/`http:`, matches hostname exactly against
   per-platform allowlists, and extracts the video ID with strict patterns.
3. `metadata.service` checks the `Video` cache, otherwise calls `youtube.service` / `tiktok.service`.
4. Response: `{ success, platform, videoId, metadata, downloadAvailable }`. Missing fields stay `null`.

## Request flow: authorized download (Phase 5)

1. Authenticated user uploads their own file, or the backend obtains a file through an official mechanism.
2. File type (magic bytes + MIME) and size are verified, stored under a server-generated key.
3. `POST /api/download/request` creates a `Download` row with `expiresAt` and returns a one-time link.
4. `GET /api/download/:downloadId` checks ownership + expiry and streams with `Content-Disposition: attachment`.

## Phases

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Project setup: Vite React app, Express API, env config, PostgreSQL + Prisma | Done |
| 2 | URL validation, platform detection, video ID extraction, endpoints | Done |
| 3 | YouTube Data API, TikTok OAuth / Display API, metadata | Done |
| 4 | Landing page, URL input, preview, download status, account page | Done |
| 5 | Authorized uploads, permission checks, temporary links, expiry | Done |
| 6 | Security hardening and full test pass | Done |
| 7 | Deployment configuration and docs (Render, Railway, Vercel, S3) | Done |
