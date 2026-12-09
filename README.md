# CyberKiwi

CyberKiwi is an evidence-first security and global news platform. It helps people understand events affecting their personal or professional lives and take the right next step. The [About CyberKiwi](../ABOUT_CYBERKIWI.md) draft describes the product position, evidence chain, and AI-guided action model.

The application is live in a pilot state at [cyberkiwi-production.up.railway.app](https://cyberkiwi-production.up.railway.app). The authoritative cross-repository status is in [`../CYBERKIWI_CURRENT_STATUS.md`](../CYBERKIWI_CURRENT_STATUS.md), and the engineering handoff is in [`HANDOFF.md`](HANDOFF.md).

## Current status

- The deployed Railway application is the practitioner-oriented dashboard.
- PostgreSQL and scheduled ingestion/enrichment workers are online.
- Authentication, protected story reads, enrichment, reader mode, saved content, and AI access paths are implemented.
- The `security-hardening-2026-11` branch is not merged into GitHub `main` and the local checkout has uncommitted changes.
- The separate public everyday-reader briefing pipeline exists, but its source register is empty and it has no approved public stories.
- A Crawlee web-source and article-evidence lane is planned but is not installed or connected to production.
- GitHub currently reports 28 open Dependabot alerts. Resolve critical and high findings before release.

## Features

- Curated cybersecurity feed catalog, custom RSS/Atom feeds, and OPML import/export.
- Story clustering and duplicate coverage grouping.
- Reader mode with Readability extraction and DOMPurify sanitization.
- Bookmarks, archive, dark/light themes, and English-only active UI.
- Authentication, invite access, protected story/article reads, and session handling.
- CVE, KEV, EPSS, ATT&CK, vendor, product, malware, and threat-actor enrichment.
- Server-mediated chat, security inference, summaries, translation, read aloud, and optional headline polishing.
- Desktop notifications and native push/deep-link foundations.

The old browser BYOK Gemini implementation is not the current verified product path. Do not document BYOK as active until the replacement behavior is decided and tested.

## Quick start

Requirements: Node.js 22.22.2 or newer.

```bash
npm ci
npm run dev          # http://localhost:3000
```

Without a configured AI provider, feeds and reader mode remain available while AI features report as unavailable.

## Configuration

Copy `.env.example` to `.env.local` for local overrides. Real process environment variables take priority over `.env` and `.env.local`.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. |
| `NVD_API_KEY` | Optional server-only NVD API key. |
| `VITE_CYBERKIWI_API_BASE_URL` | API origin embedded into web and native builds. |
| `AI_ACCESS_TOKEN` | Desktop AI access token. |
| `GEMINI_API_KEY` | Server-side Gemini provider key, when that provider is configured. |
| `ADMIN_TOKEN` | Server-only administrative access. |
| `WORKER_INTERVAL_MS` | Continuous worker interval; default `300000`. |
| `WORKER_CONCURRENCY` | Maximum parallel feed fetches; default `4`. |
| `PORT` | Server port; default `3000`. |
| `ALLOWED_ORIGIN` | Allowed CORS origins in production. |
| `TRUST_PROXY_HOPS` | Explicit trusted proxy count; default `0`. |
| `PUBLIC_BRIEFING_DEPLOYMENT` | Disables raw ingestion routes for a public briefing deployment. |
| `ENABLE_RAW_READ_API` | Explicitly enables raw read routes only for a non-public deployment. |

Keep all credentials out of `VITE_*` variables, browser storage, logs, and source control.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the local development server. |
| `npm run lint` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the unit and contract test suite. |
| `npm run build` | Validate published content and build web, server, and worker bundles. |
| `npm run start` | Run the built production server. |
| `npm run worker:once` | Fetch one due-feed ingestion cycle. |
| `npm run worker:ingest` | Run the ingestion scheduler continuously. |
| `npm run worker:enrich` | Run the enrichment worker. |
| `npm run worker:push` | Run the push worker. |
| `npm run briefing:build` | Build the validated public briefing output. |
| `npm run content:check` | Validate public story records and source permissions. |
| `npm run db:generate` | Generate the Prisma client. |
| `npm run db:deploy` | Apply production migrations. |
| `npm run build:android` | Build web assets and sync Capacitor Android assets. |
| `npx cap sync ios` | Sync web assets to iOS. |

See [DEVELOPMENT.md](DEVELOPMENT.md) for platform details and [docs/railway.md](docs/railway.md) for Railway service setup. Railway runs the web server and workers as separate services.

## Security

- Outbound feed and article requests reject private, loopback, link-local, metadata, and reserved addresses.
- Redirects are revalidated at every hop and response bodies are bounded.
- The browser does not hold server provider keys or the NVD key.
- API routes are rate limited and protected according to the access model.
- Stored story and article reads require an active session; public headlines are deliberately bounded.
- Review the [Security policy](SECURITY.md) before reporting a vulnerability.

## Project layout

```text
server.ts              Express API and route mounts
server/netSafety.ts    Shared outbound URL safety checks
server/auth/            Sessions, invites, CSRF, and admin routes
server/ingestion/       Feed fetching, normalization, and ingestion workers
server/crawling/        Planned approved web-source and article-evidence worker
server/enrichment/      CVE/KEV/EPSS/ATT&CK enrichment and worker
server/push/            Push registration, queueing, and worker
server/publishing/      Validated public briefing renderer
prisma/                 Database schema and migrations
src/                    React client
electron/               Electron desktop target
src-tauri/              Tauri desktop target
android/ ios/           Capacitor native targets
tests/                  Unit and integration tests
```

## Public briefing and source rights

The public briefing reads only approved records under `content/published/`. Source permissions are tracked in `docs/source-register.json`; the checked-in register is currently empty. Do not publish copied excerpts, images, full article text, AI derivatives, alerts, or exports for a source until the relevant permission is recorded.

Policy drafts and the RSS/API licensing audit are in [`docs/policies`](docs/policies/README.md) and [`docs/licensing-audit.md`](docs/licensing-audit.md). They are not effective until the operator fills in the legal placeholders, approves the source register, and completes review.

The planned Crawlee boundary is documented in [`docs/crawlee-integration-plan.md`](docs/crawlee-integration-plan.md). Do not add a crawler dependency or worker command until its network-policy, source-permission, persistence, and regression-test gates pass.

## License

MIT. See [LICENSE](LICENSE).
