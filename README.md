# CyberKiwi

CyberKiwi is a cybersecurity news intelligence client. It aggregates security news feeds, groups duplicate coverage into stories, and offers reader mode and AI briefings. It runs as a web app, an Electron desktop app, a Tauri desktop build, and Capacitor Android and iOS apps.

> **Status: pre-beta.** The current build is a local reader backed by a small Express server. Centralized ingestion, accounts and grounded AI chat are planned, not implemented. See [`CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md`](../CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md).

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

Copy `.env.example` to `.env` (or `.env.local`) and set values as needed:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Google Gemini key. Never sent to the browser. |
| `PORT` | Server port (default `3000`). |
| `ALLOWED_ORIGIN` | Allowed CORS origin in production. |
| `TRUST_PROXY_HOPS` | Number of trusted reverse proxies in front of the server (default `0`). Set only when a proxy is in front. |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server (Vite + API). |
| `npm run lint` | Type check (`tsc --noEmit`). |
| `npm test` | Unit tests: clustering, OPML, readability, outbound network safety. |
| `npm run build` | Production web build and server bundle. |
| `npm run start` | Run the built server (production mode). |
| `npm run desktop` | Build and launch the Electron app. |
| `npm run build:win` / `build:linux` | Electron installers. |
| `npm run desktop:tauri` / `build:tauri` | Tauri desktop (requires Rust). |
| `npm run build:android` | Build web assets and sync to Android. Then `cd android && ./gradlew assembleDebug`. |
| `npx cap sync ios` | Sync web assets to iOS. Open with `npx cap open ios`. |

See [DEVELOPMENT.md](DEVELOPMENT.md) for platform details.

## Security

- The browser never holds an AI key. AI calls go through the CyberKiwi server.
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
