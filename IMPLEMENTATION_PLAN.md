# CyberKiwi Implementation Plan

**Original plan date:** 2026-11-16
**Current status:** Historical roadmap; do not use the old aggregate count as the project status.
**Current authority:** [`../CYBERKIWI_CURRENT_STATUS.md`](../CYBERKIWI_CURRENT_STATUS.md) and [`HANDOFF.md`](HANDOFF.md).

The plan below describes an earlier practitioner-product roadmap. The repository now also contains a separate public everyday-reader briefing track. The unifying product direction is **security and global news with an evidence chain**. Several entries are superseded by later decisions: the active UI is English-only, the live AI path is server-mediated platform access rather than the original browser BYOK design, authentication and enrichment are substantially implemented, and the public briefing is blocked on approved sources, evidence-chain records, and stories rather than on the original feature sequence. See [`docs/evidence-chain-plan.md`](docs/evidence-chain-plan.md) for the record contract.

## Current implementation summary

| Area | Current state |
|---|---|
| Production | Railway web service and PostgreSQL are online; scheduled workers are running with occasional feed-level failures. The deployment for the latest pushed branch tip is awaiting CI recovery and post-push verification because Railway waits for CI. |
| Release line | `main` is at `f804880`; `security-hardening-2026-11` is clean and pushed, and is not merged. |
| CI policy | GitHub Actions allows external actions and requires full-length commit-SHA pinning. Six workflow references were pinned; `apple-actions/authenticate-app-store@v2` remains unresolved in the iOS workflow. |
| Local checkout | Clean nested repository at the latest pushed branch tip; the outer gitlink still needs a separate canonical-source decision. |
| Verification | PostgreSQL Crawlee integration coverage passed in CI; the separate lint/test/build job still fails the known AI-access assertion, and the local build path is affected by the `tsx`/`uv_os_get_passwd ENOMEM` environment issue. |
| Security | 28 open Dependabot alerts on GitHub: 1 critical, 18 high, 9 moderate. Code scanning is not configured. |
| Public briefing | Validator and renderer exist; source register and published story set are empty. |
| OSINT/CTI review | OSINT Framework review completed 2026-12-07; no new source is approved yet. The next data-quality track is catalog reconciliation followed by a separate, bounded IOC-enrichment pipeline. |
| Global News tab | Planned native CyberKiwi surface inspired by World Monitor; not implemented and not a World Monitor embed, fork, or hosted-data redistribution. |
| Evidence chain | Prisma models and migration added; `EvidenceArtifact`, `Claim`, `VerificationRun`, `ArchiveSnapshot`, `TranslationArtifact`, and `GeoContext` are not yet populated, exposed, or enforced. |
| Evidence-to-action | Planned product loop for impact assessment, user context, and step-by-step AI guidance; no `ImpactAssessment`, `ActionPlan`, or `ActionStep` records exist yet. |

Treat the task tables as backlog context. Before a release, update task-level status only after reconciling the branch and current checks.


---

## 📋 Plan Overview

| Group | Tasks | Description |
|-------|-------|-------------|
| 1. BYOK for AI | 8 | Bring Your Own Key for Gemini API inferencing |
| 2. Remove Portuguese | 8 | Complete removal of PT language support |
| 3. Phase 2: Accounts | 10 | Invite-only auth, server-side user state |
| 4. Phase 3: Enrichment | 10 | CVE/KEV/EPSS/ATT&CK pipelines |
| 5. Phase 4: AI guidance | 16 | Grounded impact assessment, step-by-step action guidance, briefings, and chat |
| 6. Phase 5: Pre-beta Loop | 7 | Analytics, feedback, cohort program |
| 7. Mobile Delivery | 9 | iOS/Android native features & compliance |
| 8. OSINT/CTI quality track | 9 | Source reconciliation, official advisory coverage, and bounded indicator enrichment |
| 9. Native Global News tab | 9 | World Monitor-inspired global coverage using CyberKiwi-owned UI, ingestion, API, and source approvals |
| 10. Evidence-chain foundation | 9 | Claim-level provenance, verification, archives, translation, and geographic context shared by all product lanes |
| 11. Evidence-to-action guidance | 7 | Context-aware impact assessment and safe, step-by-step recommendations |
| 12. Crawlee web-source and evidence lane | 9 | Approved HTML crawling, dynamic advisory retrieval, bounded discovery, and evidence capture |

---

## 1️⃣ Superseded: BYOK (Bring Your Own Key) for AI Inferencing

The original browser BYOK design is not the current verified product path. The current worktree removes the legacy BYOK UI and services while AI access is being consolidated around authenticated users, the desktop access token, and the configured platform provider. Keep these rows as historical design context only.

| # | Task | Details | Status |
|---|------|---------|--------|
| 1.1 | **Design BYOK architecture and data flow** | Define: client-side secure storage (Capacitor Preferences + Web Crypto), server-side key validation endpoint, per-request key forwarding, fallback to server key, quota tracking per user key | Completed |
| 1.2 | **Add BYOK settings UI in SettingsModal** | Add API key input field with show/hide, validation button, clear button, status indicator (valid/invalid/not tested), help text with Gemini API key link | Completed |
| 1.3 | **Implement client-side secure key storage** | Use `@capacitor/preferences` on native, localStorage with Web Crypto encryption on web; never log or send key except to `/api/gemini/*` endpoints | Completed |
| 1.4 | **Add server-side key validation endpoint** | `POST /api/gemini/validate-key` — tests key with a minimal `generateContent` call, returns `{valid: boolean, model?: string, error?: string}`, rate-limited | Completed |
| 1.5 | **Modify AI endpoints to accept user-provided keys** | Update `/api/gemini/summarize`, `/curate`, `/translate` to read `X-User-AI-Key` header, validate format, use for request; fallback to `GEMINI_API_KEY` env var when header absent | Completed |
| 1.6 | **Add per-user-key quota tracking** | Track daily request count per hashed key in Redis/memory; return 429 with retry-after when exceeded; include quota headers in responses | Completed |
| 1.7 | **Update apiAdapter.ts to send user key** | Modify `aiAuthHeaders()` to include stored user key; update `summarizeBlockWithAi`, `curateBlockWithAi`, `translateWithAi` to pass key | Completed |
| 1.8 | **Add key migration for existing users** | One-time migration: if user had key in localStorage (old), migrate to secure storage; show toast on first load | Not started |

---

## 2️⃣ Completed direction: English-only active UI

The active application line has removed Portuguese from the user-facing product path. The detailed rows below are retained as historical implementation tasks.

| # | Task | Details | Status |
|---|------|---------|--------|
| 2.1 | **Audit all Portuguese strings and i18n usage** | Search codebase for `'pt'`, `'portuguese'`, `'pt-BR'`, `language === 'pt'`, `getTranslation('pt')` — map all locations | Not started |
| 2.2 | **Remove Portuguese translations from i18n/translations.ts** | Delete `'pt'` locale object; keep only `'en'`; update `getTranslation` to default to `'en'` | Not started |
| 2.3 | **Remove language selector from SettingsModal** | Delete language dropdown, `languageExplicitlySet` setting, related UI | Not started |
| 2.4 | **Remove PT-specific logic from App.tsx** | Remove `isPtSystem` detection, `effectiveLang` logic, language setting from settings state | Not started |
| 2.5 | **Clean up PT-specific breaking keywords** | Remove `'Bomba'`, `'Urgente'`, `'Última Hora'` from default `breakingKeywords`; keep only EN keywords | Not started |
| 2.6 | **Remove PT date formatting and locale references** | Replace `toLocaleString('pt-BR')` with `'en-US'` or ISO; check all date/time formatting | Not started |
| 2.7 | **Update README and documentation** | Remove `'English and Portuguese UI'` from features; update language config docs | Not started |
| 2.8 | **Delete README.pt-BR.md** | Remove Portuguese README file | Not started |

---

## 3️⃣ Phase 2: Accounts & Pre-beta Access — substantially implemented

| # | Task | Details | Status |
|---|------|---------|--------|
| 3.1 | **Design auth schema and add to Prisma** | Add `User`, `Session`, `InviteCode` models; fields: id, email, passwordHash, role, createdAt, updatedAt, lastLoginAt, preferences (JSON), apiKeyHash (for BYOK), quotaUsed, quotaResetAt | Completed |
| 3.2 | **Implement invite-only registration flow** | `POST /api/auth/register` (requires valid inviteCode), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`; JWT in HttpOnly cookie | Completed |
| 3.3 | **Build admin invite management API** | `POST /api/admin/invites` (create), `GET /api/admin/invites` (list), `DELETE /api/admin/invites/:id` (revoke); requires `ADMIN_TOKEN` | Completed |
| 3.4 | **Create admin dashboard UI (React)** | Simple page: list users, create/revoke invites, view user stats, suspend/activate accounts | Not started |
| 3.5 | **Migrate client state to server** | Blocks, feeds, bookmarks, settings, archive → server endpoints; client becomes cache + optimistic UI; sync on login | Not started |
| 3.6 | **Add device/session management** | `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`; show active sessions in settings | In progress |
| 3.7 | **Implement password reset flow** | `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`; token via email (dev: log to console) | Not started |
| 3.8 | **Add auth middleware and protect API routes** | Require auth for `/api/v1/*`, `/api/gemini/*` (except status); optional auth for `/api/rss` | In progress |
| 3.9 | **Update client AuthContext and hooks** | `useAuth()` hook, login/logout/register functions, token refresh, redirect on 401 | Browser smoke test passes; native refresh and resume not yet run on a device. | In progress |
| 3.10 | **Add privacy policy, terms, data export/delete endpoints** | `GET /api/legal/privacy`, `GET /api/legal/terms`, `POST /api/auth/export-data`, `DELETE /api/auth/delete-account` | Not started |

---

## 4️⃣ Phase 3: Cybersecurity Enrichment — implemented foundation

| # | Task | Details | Status |
|---|------|---------|--------|
| 4.1 | **Extend Prisma schema for enrichment data** | Add `Cve`, `kev`, `epss`, `mitreTechnique`, `malwareFamily`, `threatActor`, `product`, `Vendor` models; link to Article via many-to-many Decisions: `EnrichmentJob.status` is a PostgreSQL enum (PENDING, RUNNING, DONE, FAILED). Entities (vendor, product, malware, threat actor) share one `Entity` table distinguished by `type`. | Completed |
| 4.2 | **Build NVD CVE 2.0 ingestion adapter** | Fetch recent/modified CVEs; parse CVSS, CWE, affected products (CPE); upsert to Cve table; respect `NVD_API_KEY` rate limits | Completed |
| 4.3 | **Build CISA KEV ingestion adapter** | Fetch Known Exploited Vulnerabilities catalog; mark CVEs as `knownExploited`; add `dueDate`, `ransomwareCampaign` | Completed |
| 4.4 | **Build EPSS ingestion adapter** | Fetch daily EPSS scores; update `Cve.maxEPSS`; percentile ranking | Completed |
| 4.5 | **Build MITRE ATT&CK tagging pipeline** | Keyword/rule-based extraction from article titles/snippets; map to technique IDs; store in `MitreTechnique` table; link to Article | Completed |
| 4.6 | **Add entity extraction (vendor, product, malware, threat actor)** | NER or dictionary-based; normalize to `Vendor`/`Product`/`MalwareFamily`/`ThreatActor` tables; link to Article | Completed |
| 4.7 | **Enrich articles at ingestion time** | In `worker.ts`: after `upsertArticles`, run enrichment pipeline; attach CVE IDs, KEV status, EPSS, ATT&CK tags, entities | Completed |
| 4.8 | **Extend read API with enrichment filters** | Add `?cve=CVE-2024-xxxx`, `?severity=critical`, `?kev=true`, `?epss>0.5`, `?technique=T1190`, `?vendor=microsoft` to `/stories` and `/articles` | Completed |
| 4.9 | **Add enrichment health/monitoring endpoints** | `GET /api/v1/enrichment/stats` — counts, last run, error rates per adapter | Completed |
| 4.10 | **Build enrichment dashboard UI blocks** | Dynamic blocks for: Critical CVEs (KEV), High EPSS, Recent Exploits, ATT&CK Techniques, Vendor Advisories | | Completed |

---

## 4A. Active next track: OSINT-informed source quality and CTI enrichment — planned

The 2026-12-07 review of the [OSINT Framework Cyber Threat Intelligence section](https://osintframework.com/) found useful candidates, but it also reinforced an important boundary: a directory listing is discovery evidence, not proof of source quality, API stability, or redistribution permission.

CyberKiwi should keep two data lanes separate:

1. **Story lane:** official advisories and research publications that can produce readable, attributable stories.
2. **Indicator lane:** phishing, malware, IP, domain, URL, hash, and other IOC observations used to corroborate and enrich stories. Indicator feeds must not be treated as ordinary news feeds.

The current implementation already covers NVD, CISA KEV, FIRST EPSS, and ATT&CK. The review therefore prioritizes quality and coverage gaps rather than duplicating those providers.

| # | Task | Scope and acceptance evidence | Status |
|---|------|-------------------------------|--------|
| 8.1 | **Reconcile the bundled source catalog** | Compare `src/data/cybersecFeeds.ts` with `server/ingestion/catalogPolicy.ts`; remove or replace stale, malformed, blocked, and redirected defaults; keep disabled reasons visible and run `npm run catalog:check` | Not started |
| 8.2 | **Create source-register candidates** | Record official advisory, OSV, OpenPhish, and PhishTank candidates in a review queue; do not mark them approved until collection, storage, public display, AI, alert, and export permissions are evidenced | Not started |
| 8.3 | **Add OSV vulnerability coverage** | Build a bounded, rate-limited OSV adapter with provenance, ecosystem/package identity, affected ranges, fixed versions, and deduplication against CVE records | Not started |
| 8.4 | **Add official advisory coverage** | Evaluate Australian and Canadian cyber-security advisories and verified replacement feeds for disabled CERT/vendor sources; prefer official RSS, API, or downloadable data over scraping pages | Not started |
| 8.5 | **Design the indicator data model** | Add bounded source observations linked to `EvidenceArtifact`, with indicator type/value, provider record ID, first/last seen, confidence, expiry, source provenance, and article/story links; never fetch an observed URL automatically | Not started |
| 8.6 | **Add phishing enrichment** | Pilot OpenPhish and PhishTank as internal, expiring observations with caps, deduplication, false-positive handling, and no raw-IOC flood in the reader UI | Not started |
| 8.7 | **Add optional community corroboration** | Evaluate OTX behind an API/rate-limit boundary; treat MISP as a future authorized-instance integration, not as a public feed assumption | Not started |
| 8.8 | **Add CTI quality controls and metrics** | Track freshness, source uptime, parse/rejection rates, corroboration count, false-positive removals, expiry compliance, and source-specific licensing state | Not started |
| 8.9 | **Add operator and reader surfaces** | Provide analyst-only indicator evidence and claim-level provenance through the evidence-chain model; keep public headlines limited to approved, attributable content | Not started |

Do not add active scanning or attack-surface tools to the ingestion path. Resources such as ImmuniWeb are operational testing tools, not passive data providers. IOC extraction projects such as ThreatIngestor and iocextract are implementation references or optional parsing dependencies, not sources of truth.

---

## 4B. Active next track: native Global News tab — planned

CyberKiwi will build a native `Global News` tab inspired by World Monitor's global situation-awareness workflow. It will use CyberKiwi's own persisted stories, feed-health model, authentication, source register, and read API. It will not iframe World Monitor, scrape the hosted dashboard, copy hosted World Monitor outputs, or import the full World Monitor platform into the client.

World Monitor is a design and systems reference for regional lanes, source attribution, freshness, country context, and future map/correlation surfaces. Its AGPL source license, trademark policy, hosted API terms, upstream data licenses, and paid-plan restrictions must be treated separately from CyberKiwi's own code and content permissions.

The first release should stay focused on global news. Maps, markets, maritime layers, infrastructure, and multi-signal intelligence are later extensions, not prerequisites for the tab.

| # | Task | Scope and acceptance evidence | Status |
|---|------|-------------------------------|--------|
| 9.1 | **Define the native product boundary** | Record that CyberKiwi owns the Global News UI, API, ingestion, clustering, source approvals, attribution, and data retention; document that World Monitor is inspiration only | Planned |
| 9.2 | **Reconcile global source coverage** | Review `src/data/globalFeeds.ts` and existing `world` sources, promote verified feeds into the server catalog, remove stale entries, and add source-register evidence before public use | Not started |
| 9.3 | **Add geographic story metadata** | Implement `GeoContext` for region, country, source origin, affected area, precision, method, ambiguity, and confidence without changing security-alert semantics | Not started |
| 9.4 | **Build the Global News navigation surface** | Add a responsive `Global`/`World` tab, regional lanes, headline cards, source badges, timestamps, empty states, and clear separation from cybersecurity alerts | Not started |
| 9.5 | **Add global filters and query contracts** | Support region, country, source, time range, keyword, and impact filters through bounded server/API queries with keyset pagination | Not started |
| 9.6 | **Add freshness and live-update behavior** | Show last successful update, source-health degradation, refresh state, and bounded polling; do not claim second-by-second realtime without a supported stream | Not started |
| 9.7 | **Improve cross-source global clustering** | Extend current URL-based clustering with conservative semantic/event clustering, preserving article-level provenance, claim links, evidence independence, and corrections | Not started |
| 9.8 | **Add contextual intelligence** | Reuse CyberKiwi's existing AI path for impact assessment and optional “why it matters” context, with source citations, uncertainty, quota handling, and a non-AI fallback | Not started |
| 9.9 | **Add map and signal-correlation extensions** | Only after the news tab is reliable: evaluate a CyberKiwi-owned map, country-risk context, and cross-domain signals using approved upstream sources | Later |

The Global News tab must remain distinct from CyberKiwi's cybersecurity alert pipeline. Global stories may provide context, but they should not automatically trigger security push alerts or change CVE/KEV/EPSS decisions.

---

## 4E. Active next track: Crawlee web-source and evidence lane: planned

Use [the Crawlee integration plan](docs/crawlee-integration-plan.md) as the implementation contract. Crawlee adds coverage for approved HTML and JavaScript-rendered sources. The existing RSS, Atom, NVD, KEV, EPSS, and indicator lanes remain separate.

| # | Task | Scope and acceptance evidence | Status |
|---|------|-------------------------------|--------|
| 12.1 | **Pin and review Crawlee** | Add Crawlee `4.0.0` only after dependency, license, browser, and Node.js compatibility review; keep the first worker separate from the public API | Complete: exact pin, Apache-2.0 direct packages, Cheerio-only runtime boundary, worker separation, and repeatable checks added; strict project Node gate remains open until local Node is upgraded |
| 12.2 | **Define the network-policy adapter** | Preserve scheme, domain, DNS, redirect, private-address, byte, timeout, and credential-boundary checks from `server/netSafety.ts`; add SSRF and DNS-rebinding tests | Complete: `server/crawling/networkPolicy.ts` and focused regression tests added; worker integration remains 12.4 |
| 12.3 | **Add crawl job persistence** | Add `CrawlJob` and `CrawlAttempt` records for source, target, mode, permission snapshot, retries, status, content hash, parser version, and retention decision | Complete: Prisma models, migration `0013_crawl_jobs`, repository transitions, focused tests, and PostgreSQL CI coverage added |
| 12.4 | **Build the MSRC blog adapter** | Use the MSRC blog HTML surface as the first source-specific fallback; normalize title, date, author, canonical URL, permitted text, and linked advisory references | Next step: dry-run only; no publication |
| 12.5 | **Attach crawled evidence** | Create idempotent `EvidenceArtifact` and `ArchiveSnapshot` records; queue enrichment only after a successful, permission-valid write | Not started |
| 12.6 | **Add browser-only source support** | Use `PlaywrightCrawler` for one approved JavaScript-rendered source; enforce browser memory, page-count, timeout, and storage budgets | Not started |
| 12.7 | **Add bounded index and sitemap traversal** | Follow approved links with robots.txt, per-domain pacing, depth, URL-count, and total-run limits; never follow raw indicator URLs | Not started |
| 12.8 | **Add crawl health surfaces** | Expose operator-only attempts, stable error codes, source freshness, retry counts, extraction completeness, and resource usage | Not started |
| 12.9 | **Run source and rights acceptance tests** | Verify source-register permissions, attribution, retention, deletion, correction, duplicate suppression, and public-display gates | Not started |

---

## 4C. Active next track: evidence-chain foundation — planned

CyberKiwi's differentiator is **security and global news with an evidence chain**. The six shared records below must be implemented before the public briefing or Global News is treated as complete. The evidence-to-action layer in Section 4D must also be in place before CyberKiwi claims personalized guidance. These records apply to both the story lane and the bounded indicator lane.

| # | Task | Scope and acceptance evidence | Status |
|---|------|-------------------------------|--------|
| 10.1 | **Approve the evidence vocabulary** | Adopt [`docs/evidence-chain-plan.md`](docs/evidence-chain-plan.md), record status transitions, source-register linkage, permissions, retention, and correction rules | Planned |
| 10.2 | **Add evidence-chain schema** | Add `EvidenceArtifact`, `Claim`, `VerificationRun`, `ArchiveSnapshot`, `TranslationArtifact`, and `GeoContext` models with foreign keys, indexes, uniqueness rules, and migrations | In progress — schema and migration added; integration remains |
| 10.3 | **Capture source artifacts safely** | Create versioned artifacts during approved ingestion; store canonical URL, source, timestamps, content hash, language, permission snapshot, and retention state without widening SSRF or IOC-fetch behavior | Not started |
| 10.4 | **Attach claims and verification** | Extract or author atomic claims, link each material claim to artifacts, record independent corroboration, verification method/version, reviewer, uncertainty, and conflicts | Not started |
| 10.5 | **Preserve history** | Add archive snapshot pointers or stored copies, correction/revision history, content hashes, and public-safe availability states; retain prior approved versions | Not started |
| 10.6 | **Track translation and media analysis** | Store original-language text, OCR/translation outputs, provider/model, input reference, quality state, and human review; treat remote analysis as explicit and permission-gated | Not started |
| 10.7 | **Add geographic context** | Normalize region/country and optional coordinates or bounding boxes with method, precision, confidence, ambiguity, and origin-versus-affected-area semantics | Not started |
| 10.8 | **Expose the evidence chain** | Add API/UI evidence summaries, claim inspection, source comparison, archive history, translation provenance, geographic context, and non-AI fallback states | Not started |
| 10.9 | **Gate publishing and alerts** | Require permitted evidence for public material claims; block unsupported claims, expired permissions, and unreviewed high-impact alerts; test corrections and withdrawn artifacts | Not started |

---

## 4D. Active next track: evidence-to-action guidance — planned

CyberKiwi must help people decide whether an event affects them and what to do next. The AI guide may personalize an explanation, but it must ground factual claims in the evidence chain and keep recommendations separate from evidence. The planned records are `ImpactAssessment`, `ActionPlan`, and `ActionStep`; none are implemented yet.

| # | Task | Scope and acceptance evidence | Status |
|---|------|-------------------------------|--------|
| 11.1 | **Define user context boundaries** | Support optional region, device ownership, role, product, organization, and responsibility context; minimize collection, make it editable, and avoid sensitive data by default | Planned |
| 11.2 | **Add impact assessment records** | Store affected scope, applicability, rationale, confidence, evidence links, reviewer, and uncertainty for personal, professional, and regional relevance | Not started |
| 11.3 | **Add action plan records** | Store audience, urgency, status, rationale, approval state, source links, escalation conditions, and whether monitoring or no action is appropriate | Not started |
| 11.4 | **Add ordered action steps** | Store safe instructions, prerequisites, risk level, completion state, verification step, and escalation note; support partial completion and stop conditions | Not started |
| 11.5 | **Build grounded AI guidance** | Ask for missing context, explain impact, propose an ordered plan, cite claims, state uncertainty, avoid unsupported recommendations, and fall back safely when context or evidence is insufficient | Not started |
| 11.6 | **Add action guidance surfaces** | Show “why it matters,” affected audience, recommended next step, no-action state, escalation path, and source links in practitioner, Global News, and public briefing views | Not started |
| 11.7 | **Measure action quality** | Track applicability accuracy, first-step accuracy, unnecessary or missed actions, time to confidence, completion, escalation, corrections, and reader trust | Not started |

---

## 5️⃣ Phase 4: Grounded AI guidance, briefings, and story chat — partial

Platform-mediated chat and security inference exist in the application line. The retrieval, citation, impact assessment, action guidance, conversation persistence, and grounded-story acceptance criteria in this section are not complete.

| # | Task | Details | Status |
|---|------|---------|--------|
| 5.1 | **Design retrieval/context layer architecture** | Vector embeddings (pgvector or external), article/chunk indexing, hybrid search (BM25 + vector), citation tracking, context window management | Not started |
| 5.2 | **Add pgvector to PostgreSQL and create embeddings pipeline** | Enable pgvector extension; create embeddings table; batch-generate embeddings for article excerpts + titles using embedding model (Gemini `text-embedding-004` or local) | Not started |
| 5.3 | **Implement story briefing generation** | `POST /api/ai/briefing/:storyId` — retrieve top-k chunks, build prompt with citations, stream response; include source links, dates, confidence | Not started |
| 5.4 | **Implement story chat with conversation history** | `POST /api/ai/chat/:storyId` — multi-turn; retrieve context per turn; maintain conversation history per user+story; cite sources in each response | Not started |
| 5.5 | **Add per-user AI usage quotas and cost tracking** | Track tokens (prompt+completion) per user per day; enforce limits (configurable); return quota headers; log for billing prep | In progress |
| 5.6 | **Build AI briefing UI in ArticleReaderModal** | Add 'AI Briefing' tab/button; streaming response display; citation links to source articles; copy/regenerate actions | Not started |
| 5.7 | **Build story chat UI** | Chat panel in reader modal; message history; suggested prompts; source citations inline; feedback buttons (helpful/not) | Not started |
| 5.8 | **Add non-AI fallback experience** | When quota exceeded or model unavailable: show article summary + key facts + source list; disable chat input with explanation | Not started |
| 5.9 | **Add AI feedback and quality logging** | `POST /api/ai/feedback` — helpful/not helpful/inaccurate/missing-source; log prompt, response, sources, user rating | Not started |
| 5.10 | **Implement model abstraction layer** | `AIService` class with pluggable providers (Gemini, OpenAI, local); config-driven model selection; retry/fallback logic | Not started |
| 5.11 | **Define the grounded action prompt contract** | Separate source facts, impact assessments, recommendations, and user context; require citations, uncertainty, clarifying questions, and no-action outcomes | Not started |
| 5.12 | **Generate impact assessments** | Produce a structured `ImpactAssessment` draft only from approved claims and explicit user context; require reviewer or policy approval for high-impact guidance | Not started |
| 5.13 | **Generate ordered action plans** | Produce `ActionPlan` and `ActionStep` drafts with prerequisites, risk, stop conditions, verification, and escalation paths | Not started |
| 5.14 | **Add action-safety gates** | Refuse unsupported, high-risk, privacy-invasive, or operationally unsafe instructions; route users to official or professional help when appropriate | Not started |
| 5.15 | **Add action-guidance UI** | Show why an event matters, who is affected, what to do next, what remains unknown, and which sources support each recommendation | Not started |
| 5.16 | **Evaluate guidance quality** | Test personal-device, work-managed, small-team, regional, and no-action scenarios for applicability, first-step accuracy, over-action, and missed action | Not started |

---

## 6️⃣ Phase 5: Pre-beta Learning Loop — not started

| # | Task | Details | Status |
|---|------|---------|--------|
| 6.1 | **Define pre-beta metrics and instrumentation** | Events: `sign_up`, `first_login`, `story_view`, `story_chat`, `briefing_generated`, `bookmark_save`, `alert_trigger`, `feedback_submit`, `session_duration`; privacy-respecting, opt-in | Not started |
| 6.2 | **Add analytics endpoint and client logger** | `POST /api/analytics/events` (batched); client queue + flush; respect DNT; no PII in events | Not started |
| 6.3 | **Build admin pre-beta dashboard** | Metrics: DAU/MAU, activation rate, retention (D1/D7/D30), AI usage per user, top stories, top chat topics, feedback sentiment, feature adoption | Not started |
| 6.4 | **Create in-app feedback workflow** | Feedback button → modal (type: bug/feature/question + text + screenshot opt-in); `POST /api/feedback`; admin triage view | Not started |
| 6.5 | **Set up pre-beta cohort management** | Invite codes with cohort tags; track cohort behavior separately; cohort comparison dashboard | Not started |
| 6.6 | **Define and implement learning questions tracking** | Track: Which topics drive repeat visits? Summary vs alert vs chat preference? Recurring AI questions? Acceptable latency? Trust signals? Payment intent signals? | Not started |
| 6.7 | **Run structured pre-beta program** | Recruit 20-50 testers; weekly check-ins; NPS survey; feature usage analysis; iterate on AI quotas/limits; document findings | Not started |

---

## 7️⃣ Mobile Delivery (iOS/Android) — partial; release gates remain

| # | Task | Details | Status |
|---|------|---------|--------|
| 7.1 | **Audit Capacitor config and native permissions for new features** | Check `capacitor.config.ts` for new plugins (biometric, background-runner, push notifications); update `Info.plist` (`NSCameraUsageDescription`, `NSFaceIDUsageDescription`, `UIBackgroundModes`) and `AndroidManifest.xml` (`BIOMETRIC`, `INTERNET`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE`) | Not started |
| 7.2 | **Implement biometric authentication (Face ID / Touch ID / Android Biometric)** | Add `@capacitor/biometric` or custom plugin; store JWT/refresh token in Keychain (iOS) / Keystore (Android); fallback to PIN/password; prompt on app launch/foreground | Not started |
| 7.3 | **Integrate push notifications (FCM / APNs) for breaking news & alerts** | Configure `@capacitor/push-notifications` + FCM/APNs; notification categories (breaking, daily-digest, ai-ready); background fetch trigger; deep link to story; user preference per-category | Trigger, queue, dedupe, worker and FCM/APNs providers exist; no real provider credentials or native device test yet. | In progress |
| 7.4 | **Add background feed refresh (Background App Refresh / WorkManager)** | iOS: `BGAppRefreshTask` + `BGProcessingTask`; Android: WorkManager periodic worker; sync articles when app backgrounded; respect user settings and battery optimization | Not started |
| 7.5 | **Implement universal links / deep links for invites and stories** | iOS: Associated Domains + `applinks:cyberkiwi.app`; Android: intent-filter with `autoVerify`; routes: `/invite/:code`, `/story/:id`, `/settings`; handle cold start + foreground | Config files and routes exist; not deployed. Needs the Apple team ID, release SHA-256 and the Xcode entitlement attached. | In progress |
| 7.6 | **Build offline-first article cache and sync engine** | Cache stories/articles in `@capacitor/preferences` or SQLite (`capacitor-sqlite`); queue reads/bookmarks/chats offline; sync on reconnect with conflict resolution; show offline banner | Not started |
| 7.7 | **Mobile UI polish: safe areas, keyboard avoidance, touch targets, haptics** | `SafeAreaView` for notches/Dynamic Island; `KeyboardAvoidingView` for chat/input; 44×44pt minimum touch targets; `Haptics.impact` on actions; landscape iPad split view; Dynamic Type support | Not started |
| 7.8 | **App Store compliance: Privacy Manifest, Data Safety, ATTrackingManager** | iOS: `PrivacyInfo.xcprivacy` (`NSPrivacyTracking`, `NSPrivacyCollectedDataTypes`); Android: Play Console Data Safety form; `ATTrackingManager` request if analytics; export compliance (`ITSAppUsesNonExemptEncryption`) | Not started |
| 7.9 | **Update mobile build pipeline: Fastlane, Gradle, TestFlight/Play Console automation** | Fastlane match for certs; Gradle version catalog for deps; GitHub Actions: build → TestFlight (internal) → Play Console (internal testing); automatic version bump; changelog generation; screenshot capture | Not started |

---

## 🗓️ Suggested Execution Timeline

The original timeline below is historical and does not reflect the current release sequence. The active sequence is:

1. Reconcile the release branch and current verification failures.
2. Reconcile stale feed catalog entries and build the source-register candidate queue.
3. Add OSV and approved official advisory coverage.
4. Approve one Crawlee source and implement the bounded article-resolution pilot.
5. Design and test the separate indicator lane, beginning with OpenPhish and PhishTank.
6. Approve and implement the evidence-chain records and publishing gates.
7. Define user-context boundaries and implement impact assessment and action-guidance records.
8. Build grounded AI guidance and test personal, professional, regional, and no-action scenarios.
9. Build the native Global News tab from CyberKiwi-owned feeds and evidence-to-action API contracts.
10. Add optional OTX/MISP integrations only after access, rate limits, permissions, and artifact retention are documented.
11. Complete public briefing source approval and reader validation against claim-level evidence and action quality.

```
Week 1-2:  BYOK (1.1-1.8) + PT Removal (2.1-2.8) + Mobile: Capacitor Audit (7.1)
Week 3-4:  Phase 2 Accounts (3.1-3.10) + Mobile: Biometric Auth (7.2), Deep Links (7.5)
Week 5-7:  Phase 3 Enrichment (4.1-4.10) [backend-focused]
Week 8-11: Phase 4 AI Guidance (5.1-5.16) + Mobile: Push Notifications (7.3), Offline Cache (7.6), UI Polish (7.7)
Week 12+:  Phase 5 Pre-beta (6.1-6.7) + Mobile: Compliance (7.8), Build Pipeline (7.9), Background Refresh (7.4)
```

---

## 🔗 Key Dependencies

| Phase | Depends On | Blocks |
|-------|------------|--------|
| BYOK | — | Phase 4 quotas |
| PT Removal | — | — |
| Phase 2 (Accounts) | BYOK (for apiKeyHash) | Phase 4, Phase 5 |
| Phase 3 (Enrichment) | Phase 2 (schema) | Phase 4 (retrieval context) |
| Phase 4 (AI guidance) | Evidence chain, user-context boundaries, Phase 2 quotas, Phase 3 enrichment data | Phase 5 |
| Phase 5 (Pre-beta) | Phase 2, 3, 4 complete | — |
| Mobile Delivery | Parallel with each phase | App Store release |
| OSINT/CTI quality | Release-line decision, source-register policy, bounded ingestion controls, evidence artifacts | OSV/advisory coverage and indicator enrichment |
| Crawlee web-source lane | Approved source, network-policy adapter or worker egress isolation, crawl budgets, permission policy, durable crawl records | HTML advisory coverage and evidence capture |
| Evidence chain | Source register, retention/permission policy, migration strategy, safe ingestion | Public claims, verification, corrections, Global News, and grounded AI |
| Evidence-to-action | Evidence chain, privacy boundaries, impact assessment, action-plan policy, grounded AI controls | Safe next-step guidance, reader pilot, alerts, and subscriptions |
| Native Global News | Evidence chain, `GeoContext`, impact assessment, approved global sources, server read API, responsive navigation | Global stories, regional filters, freshness, and future map context |

---

## ✅ Acceptance Criteria Summary

- **BYOK**: User can add/validate/remove own Gemini key; quota tracked per key; server key fallback works
- **PT Removal**: No Portuguese strings remain; single EN locale; settings simplified
- **Phase 2**: Invite-only signup works; JWT sessions; admin manages invites; user state on server
- **Phase 3**: CVE/KEV/EPSS/ATT&CK data in DB; API filters work; dashboard blocks show enriched data
- **Phase 4**: Impact assessment and action plans use approved evidence, cite their claims, state uncertainty, support no-action outcomes, enforce quotas and safety gates, and provide a non-AI fallback
- **Phase 5**: Analytics dashboard live; feedback workflow works; 20+ testers onboarded; learning questions answered
- **OSINT/CTI quality**: stale catalog entries reconciled; official advisory candidates approved; OSV coverage verified; indicator observations are bounded, expiring, attributable, linked to evidence artifacts, and kept separate from ordinary stories
- **Crawlee web-source lane**: one approved HTML source is crawled with tested network policy, bounded retries and budgets, idempotent evidence writes, source-specific permissions, and no indicator-URL traversal
- **Evidence chain**: all six records exist with migrations, APIs, permissions, correction history, claim-level citations, verification state, translation provenance, and geographic context; publishing tests reject unsupported material claims
- **Evidence-to-action**: users can see why an event matters, whether it applies to them, what to do next, when to monitor, and when to escalate; guidance quality is measured across personal, professional, regional, and no-action scenarios
- **Native Global News**: a responsive CyberKiwi-owned tab shows approved global stories by region/country, supports bounded filters and pagination, exposes source/freshness/evidence/action state, preserves article provenance, and does not depend on an iframe or unauthorized World Monitor output
- **Mobile**: Biometric login; push notifications; background sync; offline read; App Store compliant; CI/CD automated

---

## 📝 Notes

- Status values: **Completed** (code and tests in the repo), **In progress** (partly built; see the task), **Not started**.
- Tasks are sized for ~1-2 day completion each
- Mobile tasks (Group 7) integrate with their dependent phases
- Run `npm run lint` and `npm test` after each task group
- Update this document as decisions evolve during implementation
- The OSINT Framework review is a candidate-discovery input only. Every new source still requires source-register evidence and a successful catalog/permission review.
- World Monitor is an inspiration and comparison reference for the Global News track. Reuse of its hosted API, data outputs, branding, or platform code requires a separate license/terms review and is not assumed by this plan.
