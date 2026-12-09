# Crawlee integration plan

**Content type:** Reference  
**Goal:** Implement approved, bounded web crawling for source coverage and evidence capture.  
**Audience:** CyberKiwi maintainers, security reviewers, and source editors.  
**Status:** Implementation in progress. Crawlee `4.0.0`, the reusable network-policy adapter, durable crawl schema migration (`0013_crawl_jobs`), repository transitions, and PostgreSQL coverage are complete; the dry-run MSRC adapter remains next.

This plan defines how [Crawlee](https://github.com/apify/crawlee) fits into CyberKiwi. Crawlee will add a separate web-source and article-evidence lane. It will not replace the existing RSS, Atom, or National Vulnerability Database (NVD) ingestion worker.

## Decision

Use Crawlee for approved HTML sources, JavaScript-rendered advisories, bounded link traversal, and article evidence capture. Keep the existing feed worker responsible for RSS, Atom, NVD, CISA Known Exploited Vulnerabilities (KEV), and FIRST Exploit Prediction Scoring System (EPSS) inputs.

Pin the first implementation to Crawlee `4.0.0` after dependency review. CyberKiwi already requires Node.js `22.22.2` or newer, which satisfies Crawlee’s current Node.js requirement. Run Crawlee as a supervised worker, not inside the public API request path.

The first pilot source is the [Microsoft Security Response Center (MSRC) blog](https://msrc-blog.microsoft.com/), which currently redirects to Microsoft’s MSRC blog page. CyberKiwi’s existing MSRC feed entry is marked unreliable because it returns malformed XML. The pilot will use the blog’s HTML pages as a source-specific fallback. It will not crawl the JavaScript-based [Security Update Guide](https://msrc.microsoft.com/security-guidance/advisory) in the first milestone.

The MSRC pilot remains a source-register candidate until collection, storage, display, artificial intelligence processing, alert, export, and retention permissions are recorded. Crawlee code must support dry-run output before any public publication.

## Fallback routing

Crawlee is a policy-controlled fallback, not a general retry path:

- Prefer an approved RSS feed or official API when it returns valid, permitted data
- Use Crawlee when an approved source has no reliable feed or when a feed item needs permitted article resolution
- Keep retry and exponential backoff for transient network, rate-limit, and server errors
- Do not switch to Crawlee to bypass a permission refusal, robots.txt restriction, domain block, or access control
- Record the selected route, reason, source policy, and final outcome in the crawl attempt

The first implementation covers MSRC blog discovery and article resolution with `CheerioCrawler`. Add browser rendering only after a source proves that server-rendered HTML cannot provide the approved fields.

## Scope and non-goals

The first release may:

- Crawl approved vendor, government, and research pages that lack reliable feeds
- Resolve article URLs already present in an approved `Article` record
- Follow approved advisory indexes, pagination, and sitemaps within fixed limits
- Extract title, author, publication date, canonical URL, main text, and linked advisories
- Create permitted `EvidenceArtifact` and `ArchiveSnapshot` records
- Record retries, failures, source health, content hashes, and retrieval timestamps

The first release must not:

- Replace the current feed scheduler or feed normalization contract
- Visit raw phishing, malware, indicator, or attacker-controlled URLs
- Run active scanning, attack-surface discovery, or exploit validation
- Treat Crawlee’s Dataset or KeyValueStore as CyberKiwi’s canonical database
- Store or publish copied full text without a source-specific permission decision
- Accept arbitrary crawl targets from an unauthenticated client

## Data flow

```text
Approved Source / Feed
        │
        ├─ RSS, Atom, or NVD ──> existing ingestion worker ──> Article / Story
        │                                                  │
        └─ approved HTML source or article URL ──> CrawlJob
                                                     │
                                                     v
                                             Crawlee worker
                                                     │
                                                     v
                                   EvidenceArtifact / ArchiveSnapshot
                                                     │
                                                     v
                                  enrichment and publishing gates
```

The existing PostgreSQL schema remains authoritative. Crawlee’s request queue manages crawl work, while Prisma records the durable CyberKiwi state and provenance.

## Source and permission policy

Every crawl target must map to an approved source-register entry. The entry must separately record permission for collection, storage, display, artificial intelligence processing, alerts, exports, and retention.

Use these crawl modes:

- **Article resolution:** Fetch an article URL already present in an approved `Article` record
- **Advisory index:** Follow an approved index to individual advisory pages
- **Sitemap:** Read an approved sitemap with a maximum URL count and domain boundary
- **Dynamic advisory:** Use a browser only when server-rendered HTML cannot provide the approved fields

Source approval does not grant permission to copy every page field. The adapter must select only the fields allowed by the source-register decision. Unknown, expired, or conflicting permissions stop storage and public publication.

## Network and browser boundary

The current feed contract requires every feed request to use [`server/netSafety.ts`](../server/netSafety.ts). Crawlee must preserve the same guarantees before the web-source lane enters production:

- Allow only `http` and `https`
- Allow only source-register domains and explicitly approved subdomains
- Reject loopback, private, link-local, multicast, metadata, and reserved addresses
- Validate every redirect and pin the DNS result used for the connection
- Enforce per-source response-size, page-count, depth, timeout, and total-run budgets
- Do not forward credentials, cookies, or authorization headers across domains
- Treat HTML, scripts, metadata, media URLs, and extracted text as untrusted input

Crawlee’s custom HTTP-client interface is documented as experimental. The integration must either implement a tested CyberKiwi policy adapter at that boundary or run the crawler in an isolated worker with equivalent egress controls. Pre-validating a URL once is not enough because redirects and DNS rebinding can change the destination.

The first adapter implementation is [`server/crawling/networkPolicy.ts`](../server/crawling/networkPolicy.ts). `CrawleeNetworkPolicy` owns source host allowlists, URL and redirect validation, method and credential-header restrictions, response byte limits, and timeouts. `CrawleePolicyHttpClient` applies that policy to every request and redirect, reuses the DNS-pinning lookup from [`server/netSafety.ts`](../server/netSafety.ts), and rejects proxy or TLS-verification overrides. The focused regression suite is [`tests/crawlee-network-policy.test.ts`](../tests/crawlee-network-policy.test.ts).

Use `CheerioCrawler` for server-rendered pages. Add `PlaywrightCrawler` only for sources that require JavaScript. `AdaptivePlaywrightCrawler` requires extra review because its handler can run more than once. Keep Prisma writes and external side effects outside speculative handler execution, or make them idempotent and commit-aware.

Enable robots.txt handling and per-domain pacing where the source permits crawling. A rate-limit response must delay that domain without starving unrelated sources.

## Planned persistence contract

Reuse these existing records:

- `Source` and `Feed` for ownership, category, language, and source health
- `Article` for normalized story candidates and canonical URLs
- `EvidenceArtifact` for permitted retrieved source material
- `ArchiveSnapshot` for historical copies or provider pointers
- `EnrichmentJob` for downstream CVE, technique, entity, and catalog work

The durable crawl schema and repository transitions are now present in migration `0013_crawl_jobs`; add the source adapter and a supervised worker before enabling recurring crawls in production:

- `CrawlJob`: source, article or target URL, crawl mode, state, priority, depth, retry budget, next attempt, and permission snapshot
- `CrawlAttempt`: start and finish times, response status, final URL, parser version, content hash, byte count, error code, and retention decision

The records must support idempotent retries. A retry may repeat a request after a partial failure, so an attempt must never create duplicate artifacts, claims, or story links.

## Adapter contract

Each adapter should expose a narrow function with these responsibilities:

1. Validate the target against the source policy
2. Fetch only the page types and fields approved for that source
3. Normalize title, date, author, canonical URL, language, and permitted text
4. Return links as typed follow-up requests with a depth and route label
5. Return a content hash and parser version
6. Report whether the page is empty, blocked, incomplete, or valid

Adapters must not call the AI provider, send push notifications, or mutate unrelated records from a request handler. The worker persists a successful result, then queues enrichment and publication evaluation.

## Delivery sequence

### Phase 1: prove one source

- Pin Crawlee and install only the HTTP crawler dependencies
- Select one approved source with a stable HTML page
- Implement an article-resolution adapter with `CheerioCrawler`
- Add source allowlisting, response limits, and SSRF regression tests
- Store a non-public artifact and compare its normalized output with the source page

### Phase 2: add evidence capture

- Add `CrawlJob` and `CrawlAttempt` migrations and repository transitions — complete
- Connect successful crawls to `EvidenceArtifact` and `ArchiveSnapshot`
- Add permission, retention, correction, and deletion checks
- Add operator health metrics and failed-request inspection
- Verify that retries remain idempotent

### Phase 3: add dynamic sources

- Choose one JavaScript-rendered advisory source
- Add `PlaywrightCrawler` with a fixed browser budget
- Capture only approved fields and avoid storing browser state
- Measure memory, latency, browser failures, and extraction completeness

### Phase 4: add bounded discovery

- Add advisory-index and sitemap adapters
- Enforce per-run URL, depth, domain, byte, and time limits
- Enable robots.txt and domain pacing
- Add source-specific link filters and duplicate suppression
- Keep raw indicator URLs outside this lane

## Acceptance criteria

- Every crawl target maps to an approved source-register decision
- Feed ingestion continues to pass the existing ingestion-contract tests
- SSRF, redirect, DNS-rebinding, oversized-response, timeout, and cross-domain credential tests pass
- A source failure records a stable error code and does not stop another source
- A retry never duplicates an `Article`, `EvidenceArtifact`, `ArchiveSnapshot`, claim, or story link
- Public display and artificial intelligence processing remain blocked when permissions are missing or expired
- A browser crawl has a measured memory and page-count budget
- Crawled evidence shows its source, retrieval time, content hash, parser version, permission state, and retention state
- The indicator pipeline never sends an observed malicious URL to Crawlee

## Open decisions

- Whether to implement a custom Crawlee HTTP client or enforce the boundary through worker-level network isolation
- Whether approved archive providers may store snapshots or only pointers
- Whether full article text may be retained for each source
- Whether crawl jobs share the existing scheduler process or run as a separate Railway service
- Whether a database-backed Crawlee storage adapter is worth the maintenance cost after the pilot

See the [Crawlee documentation](https://crawlee.dev/js/docs/next/guides) for the current crawler, queue, retry, storage, and scaling APIs. Recheck the API before implementation because Crawlee 4.x storage and HTTP-client interfaces are still evolving.
