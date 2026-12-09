# CyberKiwi engineering handoff

## Current snapshot

- Project: `cyberkiwi-client`
- Local branch: `security-hardening-2026-11`
- Local commit: latest pushed branch tip (see the nested repository log for the exact commit)
- Remote: `origin/security-hardening-2026-11`
- Status: clean development checkout, synchronized with `origin/security-hardening-2026-11`; not a release checkout.
- Current status summary: [`../CYBERKIWI_CURRENT_STATUS.md`](../CYBERKIWI_CURRENT_STATUS.md)
- Live application: [https://cyberkiwi-production.up.railway.app](https://cyberkiwi-production.up.railway.app)

The GitHub default branch is separate from this checkout. GitHub `main` is at `f804880` and has 3/3 checks passing. The security-hardening branch is clean and pushed, is reported as 136 commits ahead and 17 behind `main`, and has no open pull request. Its latest deployment remains gated by CI. Resolve that release-line decision before merging further changes.

The outer workspace also contains a nested Git repository. The outer gitlink and the checked-out client commit do not currently match. The nested client worktree is clean at the latest pushed branch tip; preserve the outer gitlink until the owner decides whether the nested repository should be reconciled or archived as the canonical source.

## Production status

Railway currently shows:

- PostgreSQL online.
- The main `cyberkiwi` web service online at `cyberkiwi-production.up.railway.app`.
- One web replica in US West running Node 22.23.5.
- Scheduled ingestion/enrichment worker services whose latest displayed runs succeeded.
- Recent ingestion cycles with most due feeds succeeding; one recent cycle reported one failed feed.

The live dashboard is the practitioner-oriented product: stories, alerts, topic blocks, authentication, reader mode, enrichment, and protected user actions. The product direction is **security and global news with an evidence chain**. The outcome is evidence-backed action: help people decide whether an event affects them, understand why, and follow a safe next step. The public everyday-reader briefing is a separate validated static pipeline and has not launched: the source register is empty and there are no approved public stories.

## Implemented capabilities

### Security and server boundary

- SSRF protection, DNS validation, redirect revalidation, private-network refusal, response limits, request limits, and rate limiting.
- Cookie-backed web sessions and bearer/refresh-token support for native clients.
- Invite/account/session models and authentication routes.
- Session-specific CSRF tokens and origin validation for cookie-authenticated writes.
- Protected versioned story/article reads and an explicit raw-read boundary for public deployments.

### Ingestion and enrichment

- PostgreSQL-backed feed, article, story, and ingestion-run data.
- Bounded ingestion workers with retries, backoff, health state, and conditional requests.
- NVD CVE, CISA KEV, EPSS, MITRE ATT&CK, vendor, product, malware, and threat-actor enrichment paths.
- Enrichment filters and admin-only enrichment health data.

### Crawlee integration

- Task 12.1 is reviewed. `crawlee` `4.0.0` is installed as an exact production dependency in `package.json` and `package-lock.json`; `npm run crawlee:check` verifies the pin, direct-package licenses, browser-runtime boundary, and public-API separation.
- A smoke import confirmed that the package exposes `CheerioCrawler`, `PlaywrightCrawler`, and `RequestQueue`.
- Task 12.2 is complete. `server/crawling/networkPolicy.ts` provides `CrawleeNetworkPolicy` and `CrawleePolicyHttpClient` for source allowlists, scheme and credential checks, GET/HEAD-only requests, redirect revalidation, shared DNS-pinning, response byte caps, deadlines, and rejection of proxy/TLS-verification overrides.
- Task 12.3 is complete at the persistence layer. Prisma defines durable `CrawlJob` and `CrawlAttempt` records, the repository owns claim/retry/success/blocked transitions, migration `0013_crawl_jobs` validates, and the PostgreSQL CI suite covers retry backoff, permission snapshots, attempt sequencing, success, and terminal blocked jobs. No source adapter or recurring crawl worker consumes these records yet.
- GitHub Actions policy now allows external actions while requiring every action to be pinned to a full-length commit SHA. The six resolvable workflow dependencies were pinned and pushed in `3031a35`.
- The remaining non-SHA reference is `apple-actions/authenticate-app-store@v2` in the iOS workflow. Its public repository/ref could not be resolved during this pass, so iOS workflow verification remains an explicit follow-up rather than being silently treated as complete.
- `tests/crawlee-network-policy.test.ts` covers approved MSRC hosts, blocked hosts and private IP literals, private DNS results, credential headers, redirect boundaries, response limits, and proxy/session TLS overrides. The focused suite passes under the available Node 26.12.1 toolchain; the default Node 22.19.0 `tsx` launcher still fails before test loading with the known `uv_os_get_passwd ENOMEM` environment error.
- No Crawlee worker, MSRC adapter, browser launch, or public endpoint has been added.
- The MSRC blog is the first source-specific fallback pilot. The Security Update Guide remains a separate JavaScript application and is out of the first milestone.
- The local Node version is `22.19.0`, below CyberKiwi's project requirement of `22.22.2` or newer. Crawlee itself declares `>=22.15.0`, so the dependency is compatible with the local runtime, but `npm run crawlee:check:strict` remains an open release gate until Node is upgraded.
- The install reported 20 npm audit findings: 1 critical, 6 high, and 13 moderate. Do not run `npm audit fix` without reviewing the existing dependency changes and lockfile impact.
- The next implementation task is the dry-run MSRC blog adapter. Worker wiring will inject the policy HTTP client into the first `CheerioCrawler`; no recurring crawler or public crawl endpoint exists yet.

### OSINT-informed next track

- The OSINT Framework CTI review is complete as candidate discovery only; no new source has been approved.
- First reconcile `src/data/cybersecFeeds.ts` with `server/ingestion/catalogPolicy.ts`, because some bundled defaults are stale while the server already records them as disabled.
- Prefer OSV and verified official advisory sources for the story lane.
- Keep OpenPhish, PhishTank, OTX, and any future MISP integration in a separate, bounded indicator lane with provenance, confidence, expiry, and source-register evidence.
- Never automatically visit raw observed URLs or add active scanning tools to scheduled ingestion.

### Native Global News tab (planned)

- Build a native CyberKiwi `Global News` tab inspired by World Monitor's regional lanes, source attribution, freshness, country context, and eventual map/correlation concepts.
- Use CyberKiwi's persisted stories, feed-health state, source register, authentication, and read API. Do not iframe, scrape, or silently redistribute World Monitor's hosted dashboard/API outputs.
- Start with global news only: regional lanes, country/source/time filters, bounded pagination, freshness indicators, conservative event clustering, and cited optional AI context.
- Keep the tab separate from cybersecurity alerts. Global news may provide context but must not automatically affect CVE/KEV/EPSS decisions or trigger security pushes.
- Treat World Monitor's AGPL code, MIT client packages, hosted-service terms, trademark policy, and upstream data licenses as separate review items if any direct reuse is proposed.

### Evidence-chain foundation (planned)

- The shared evidence-chain contract is [`docs/evidence-chain-plan.md`](docs/evidence-chain-plan.md).
- Prisma models and migration for `EvidenceArtifact`, `Claim`, `VerificationRun`, `ArchiveSnapshot`, `TranslationArtifact`, and `GeoContext` now exist; workers, APIs, validators, permissions, and UI do not populate or enforce them yet.
- Complete those integrations before treating Global News or the public briefing as complete.
- Link material claims to permitted source artifacts, preserve independent corroboration and corrections, retain original-language material beside translations, and represent geographic uncertainty explicitly.
- Keep AI, media-forensics, OCR, translation, and geolocation outputs as attributed assessments with method/version and confidence—not as automatic proof.
- Keep IOC observations separate from ordinary stories and never automatically visit observed malicious URLs.

### Evidence-to-action layer (planned)

- Add `ImpactAssessment`, `ActionPlan`, and `ActionStep` records above the evidence chain.
- Keep optional user context minimal: region, device ownership, role, product, organization, or responsibility.
- Show why an event may apply, whether the reader should act, check, monitor, or take no action, and what escalation path exists.
- Ground every recommendation in approved claims. The AI guide must ask for missing context, state uncertainty, and fall back safely when evidence is insufficient.

### AI and user features

- Current application AI access uses authenticated users or the desktop access token against the configured platform provider.
- OpenRouter-backed chat, security inference, summaries, translation, read aloud, and optional headline polishing are present in the application line.
- The legacy browser BYOK Gemini implementation has been removed from the current worktree; do not describe BYOK as a current verified feature until the replacement behavior is decided and tested.
- Bookmarks, archive, sources, topic blocks, reader mode, and public headline access are present.

### Push and native delivery

- Device registration endpoints exist.
- Breaking-story detection, deduplicated push jobs, retry/backoff, and FCM/APNs provider paths exist.
- Custom story deep links exist.
- Native device behavior, live provider delivery, association files, offline sync, and background refresh remain unverified.

## Verification status

### Current worktree checks

- `npm run lint`: passed.
- `npm test`: the focused PostgreSQL integration job passed, but the separate lint/test/build job still fails one pre-existing AI-access assertion for desktop-token quota accounting.
- `npm run build`: currently stops during `content:check` because the local `tsx` runner raises `uv_os_get_passwd ENOMEM`.
- Local Node: 22.19.0.
- Required Node: 22.22.2 or newer.
- `npm run crawlee:check`: passed on the current branch.
- `npm run crawlee:check:strict`: blocked by local Node `22.19.0`; the project requires `22.22.2` or newer.
- The latest workflow-only `git diff --check` passed; the older worklog whitespace issue is historical and unchanged.

### Previously verified, not current-worktree proof

- Historical TypeScript, Vite, unit, database, server-boot, route, Android sync, and browser smoke checks passed on earlier commits.
- Historical GitHub and Railway checks passed for earlier deployment commits.
- Re-run these checks after the branch, dependency, and uncommitted-work decisions are complete.

## Security and release gates

GitHub currently reports 28 open Dependabot alerts: 1 critical, 18 high, and 9 moderate. Representative findings include DOMPurify template bypasses, `ws` memory exhaustion, `cross-spawn` Windows command injection, and multiple `node-tar` archive/symlink issues.

Other repository security state:

- Security policy: enabled.
- Dependabot alerts: enabled.
- Secret scanning: enabled.
- Code scanning: not configured.
- Private vulnerability reporting: disabled.

Before calling the project release-ready:

- [ ] Choose and reconcile the canonical release branch.
- [ ] Reconcile the outer repository and nested client checkout.
- [ ] Resolve the AI-access quota failure.
- [ ] Upgrade Node and complete a clean lint/test/build run.
- [ ] Remediate critical and high dependency alerts.
- [ ] Enable code scanning.
- [ ] Verify clean-database migrations and production backup/monitoring settings.
- [ ] Configure and test live FCM/APNs delivery.
- [ ] Run Android/iOS device, deep-link, push, and resume testing.
- [ ] Deploy Apple and Android association files.
- [ ] Complete browser visual QA.
- [ ] Approve sources and publish the first three public briefing stories.
- [ ] Reconcile stale source-catalog entries and approve the next official advisory candidates.
- [ ] Decide whether to build an OSV adapter and separate IOC-observation model before adding high-volume CTI feeds.
- [ ] Wire the evidence-chain models into ingestion, publishing validation, and story APIs; add permission and retention enforcement.
- [ ] Add claim-level evidence, verification, archive, translation, and geographic-context surfaces to both cybersecurity stories and Global News.
- [ ] Add impact assessments, ordered action plans, user-context controls, action-safety gates, and guidance-quality evaluation.
- [ ] Define and implement the native Global News tab with CyberKiwi-owned data and API contracts.
- [ ] Run the reader pilot and record comprehension results.

## Immediate next step

Resolve the remaining AI-access quota assertion, then rerun the required CI checks. Keep Railway's `Wait for CI` setting enabled; the authenticated-read warning fix and Task 12.3 persistence changes are pushed but are not live until CI passes and Railway deploys the latest branch tip. After that, begin Task 12.4 with a dry-run MSRC Cheerio adapter. The unresolved iOS action and the branch merge decision remain explicit follow-ups.

## Public briefing readiness

The public briefing documents define a separate everyday-reader experience. Its current blockers are operational, editorial, and legal rather than parser or renderer implementation:

- `docs/source-register.json` contains no approved sources.
- `content/published/` contains no approved story records.
- Publisher permissions, retention, attribution, and AI-processing decisions are not complete.
- The three pilot stories have not been prepared and approved.
- Mobile and reader comprehension checks are not complete.

Until those gates are closed, keep the public briefing disabled or limited to approved test fixtures.

## Setup and operations

From a clean, intentionally selected client checkout:

```bash
npm ci
cp .env.example .env.local
npm run db:generate
npm run lint
npm test
npm run build
```

Configure deployment-specific values in `.env.local` or Railway secrets. Never place credentials in `VITE_*` variables. Important server-only variables include `DATABASE_URL`, `ALLOWED_ORIGIN`, `GEMINI_API_KEY` or the configured platform-provider key, `AI_ACCESS_TOKEN`, `ADMIN_TOKEN`, and `NVD_API_KEY`.

Run services independently in production:

```bash
npm start
npm run worker:ingest
npm run worker:enrich
npm run worker:push
```

Use `npm run worker:once` for a single ingestion cycle. Do not deploy the public briefing host directly against raw ingestion routes.

## Historical records

The Dec. 1–2 development record remains useful for understanding decisions and earlier verification, but it is historical. Consult [`docs/WORKLOG-2026-12-02.md`](docs/WORKLOG-2026-12-02.md) together with [`../CYBERKIWI_CURRENT_STATUS.md`](../CYBERKIWI_CURRENT_STATUS.md) rather than treating the historical commit and verification sections as current.
