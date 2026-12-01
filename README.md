# CyberKiwi

CyberKiwi is a cybersecurity news intelligence client. It aggregates security news feeds, groups duplicate coverage into stories, and offers reader mode and AI briefings. It runs as a web app, an Electron desktop app, a Tauri desktop build, and Capacitor Android and iOS apps.

> **Status: pre-beta.** The current build uses a server-side ingestion worker and a read-only stories API. Accounts and grounded AI chat remain planned. See [`CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md`](../CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md).

## Features

- Curated cybersecurity feed catalog, plus custom RSS/Atom feeds and OPML import/export.
- Story clustering: duplicate coverage from several outlets is grouped under one story.
- Reader mode: full article extraction (Readability + DOMPurify sanitization).
- Bookmarks, archive, dark and light themes, English and Portuguese UI.
- Optional AI briefings, translation and block curation, served by the CyberKiwi server.
- Desktop notifications for breaking-news keywords.

## Quick start

Requirements: Node.js 18 or newer.

```bash
npm install
npm run dev          # http://localhost:3000
```

Without an AI key, reading, feeds and reader mode work normally. AI features show as unavailable.

## Configuration

Copy `.env.example` to `.env` and set values as needed:

Use `.env` for shared defaults and `.env.local` for git-ignored local overrides. Real process environment variables take priority over both files. The ingestion worker and catalog checker load both files in that order.

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Google Gemini key. Never sent to the browser. |
| `NVD_API_KEY` | Optional NVD API key used only by the server-side CVE ingestion adapter. |
| `VITE_CYBERKIWI_API_BASE_URL` | API origin embedded into web and native builds. Required for release targets. |
| `WORKER_INTERVAL_MS` | Continuous worker interval in milliseconds (default `300000`). |
| `WORKER_CONCURRENCY` | Maximum parallel feed fetches (default `4`). |
| `PORT` | Server port (default `3000`). |
| `ALLOWED_ORIGIN` | Allowed CORS origin in production. |
| `TRUST_PROXY_HOPS` | Number of trusted reverse proxies in front of the server (default `0`). Set only when a proxy is in front. |
| `PUBLIC_BRIEFING_DEPLOYMENT` | Treat the process as a public briefing deployment; raw ingestion routes are disabled (production defaults to `true`). |
| `ENABLE_RAW_READ_API` | Explicitly enables raw ingestion routes only on a non-public deployment; `npm run dev` sets this for local use. |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server (Vite + API). |
| `npm run lint` | Type check (`tsc --noEmit`). |
| `npm test` | Unit tests for clustering, feeds, API contracts, environment loading and category migration. |
| `npm run build` | Production web build and server bundle. |
| `npm run build:workers` | Bundle ingestion, enrichment and push workers for Railway. |
| `npm run start` | Run the built server (production mode). |
| `npm run worker:once` | Fetch one due-feed ingestion cycle. |
| `npm run worker:ingest:once` / `worker:enrich:once` | Run the bundled Railway cron workers once. |
| `npm run worker:ingest` | Run the ingestion scheduler continuously. |
| `npm run catalog:check` | Check catalog URLs without writing to the database. |
| `npm run desktop` | Build and launch the Electron app. |
| `npm run build:win` / `build:linux` | Electron installers. |
| `npm run desktop:tauri` / `build:tauri` | Tauri desktop (requires Rust). |
| `npm run build:android` | Build web assets and sync to Android. Then `cd android && ./gradlew assembleDebug`. |
| `npx cap sync ios` | Sync web assets to iOS. Open with `npx cap open ios`. |

See [DEVELOPMENT.md](DEVELOPMENT.md) for platform details.

See [docs/railway.md](docs/railway.md) for the production API and worker service setup. The web server does not start ingestion or enrichment automatically; Railway must run those workers as separate services.

## Security

- The browser never holds an AI key. AI calls go through the CyberKiwi server.
- The browser never holds the NVD API key. The worker sends it only as the NVD `apiKey` request header.
- Outbound fetches (feeds, validation, article extraction) resolve DNS first and refuse private, loopback, link-local and reserved addresses. Redirects are re-validated at every hop.
- Response sizes are capped, and API requests are rate limited.
- In production the server binds to `127.0.0.1` and only accepts the configured origin.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Project layout

```
server.ts              Express API: feeds, validation, article extraction, AI endpoints
server/netSafety.ts    Shared private-address checks for all outbound requests
src/                   React client (App, components, services, i18n)
electron/              Electron main and preload processes
src-tauri/             Tauri (Rust) desktop target
android/ ios/          Capacitor native projects
tests/                 Unit tests
```

## License

MIT. See [LICENSE](LICENSE).
