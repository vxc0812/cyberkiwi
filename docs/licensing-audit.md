# CyberKiwi RSS and API licensing audit

**Audit date:** 2026-12-09  
**Scope:** repository implementation, configured feeds, server ingestion, planned Crawlee web crawling, reader mode, enrichment, and AI integrations.  
**Conclusion:** **partially compliant by design, but not yet certifiable for the whole catalog.**

This is an engineering and product-risk review, not legal advice. A lawyer or rights specialist should approve the final source register and public notices.

## What the code currently does

The catalog contains roughly fifty cybersecurity feeds plus a separate global-news catalog. The server worker stores publisher/source metadata, original URLs, titles, authors, short excerpts, image URLs, and publication dates; the read API returns those fields to authenticated readers and a bounded anonymous headline surface. The local RSS route can parse feed HTML, and native clients can fetch feeds directly. Reader mode fetches the linked page and temporarily caches extracted full text and HTML. Optional AI features send bounded feed/article/user text to OpenRouter and the selected model provider.

That is more than link aggregation. It is a combination of feed ingestion, caching, excerpt/image display, temporary full-text extraction, and AI transformation. Each use needs a rights basis.

## Provider-by-provider result

| Integration | Observed use | Assessment | Required action |
| --- | --- | --- | --- |
| NVD CVE API 2.0 | Server-only CVE ingestion and NVD detail links | Conditionally acceptable if API terms, key terms, and rate limits are followed | Keep key server-only; use incremental/rate-limited sync; retain NVD attribution and disclaimers; record the API terms URL and review date |
| MITRE CVE | Feed/CVE identifiers and links | Strong reuse permission, subject to the CVE notice/license | Reproduce MITRE’s copyright designation and license notice wherever copied CVE material is displayed |
| FIRST EPSS | Daily CSV enrichment | Access pattern matches FIRST’s bulk-download guidance | Use the current official download URL; retain score date/provenance; request attribution and state that EPSS is not a complete risk score |
| CISA/NIST data | CISA KEV, CISA RSS, NIST/NVD data | Government-origin data is often reusable, but embedded third-party material and endorsement restrictions remain | Record the exact dataset notice; do not use agency logos or imply endorsement; separate public-domain facts from publisher content |
| Other RSS/Atom publishers | Titles, excerpts, images, feed HTML, full-text reader extraction | **Not certified**; no blanket RSS license | Review every source and field in the source register; until approved, default to title/publisher/original-link only |
| GitHub Atom | Metasploit commit feed | **Not certified** as a redistribution license for repository content | Follow GitHub terms/rate limits and repository license; keep CyberKiwi records to approved metadata and links |
| OpenRouter | Platform chat, summaries, decisions, speech | Technically proxied server-side; contractual/data-use review required | Track model terms; disclose routing and provider retention variance; block confidential content; re-review free-model use before launch |
| Crawlee 4.0.0 | Planned HTTP and browser crawling for approved sources | Apache-2.0 library license does not grant permission to collect or redistribute publisher content; the crawler also adds browser, storage, and outbound-network risk | Exact production pin reviewed. Direct Crawlee packages are Apache-2.0; the installed package requires Node `>=22.15.0`; the first Cheerio lane has no Playwright/Puppeteer browser runtime installed. Keep source-specific crawl permissions, rate limits, attribution, retention, deletion, and archive terms separate; keep Crawlee out of the indicator lane; run `npm run crawlee:check` and complete the project Node gate before production |

## Immediate launch blockers

1. Populate `docs/source-register.json` for every source used by the public app. The checked-in register is currently empty, so the public-display gate cannot prove permission.
2. Decide whether reader-mode full-text extraction is a permitted feature for each source. If not, disable it for that source and keep the original link.
3. Decide whether images may be displayed or hotlinked. Do not assume an image URL in a feed grants CyberKiwi permission to display it.
4. Add visible attribution and license notices for CVE/NVD/EPSS/CISA/NIST data where applicable.
5. Add retention/deletion jobs for quota, ingestion, and extraction caches and publish the actual periods in the Privacy Policy.
6. Add the operator’s legal identity, contact address, governing law, and rights-request process before publication.
7. Before enabling Crawlee, approve its dependency version, network-policy boundary, source-specific crawl permissions, archive terms, and browser-resource budget.

## Crawlee 4.0.0 review record

- `crawlee`, `@crawlee/http-client`, and `@crawlee/types` are exact `4.0.0` production dependencies in both `package.json` and `package-lock.json`.
- The direct Crawlee package manifests declare the Apache-2.0 license. This covers the library code only; it does not grant permission to copy or redistribute publisher content.
- Crawlee 4.0.0 declares Node.js `>=22.15.0`. CyberKiwi intentionally keeps the stricter project requirement at Node.js `>=22.22.2`.
- The installed dependency tree includes Crawlee's Cheerio and browser integration packages, but no Playwright or Puppeteer runtime package is installed. Browser crawling remains a later, separately budgeted task.
- `server.ts` has no Crawlee import or initialization. The first crawler must remain a separately supervised worker.
- Run `npm run crawlee:check` for dependency and architecture checks. Use `npm run crawlee:check:strict` as the release gate; on this checkout it reports the local Node.js `22.19.0` mismatch without changing dependencies.

## Recommended safe operating baseline

Until a source is approved, show the source name, original title, publication date, and original link only. Do not store or publicly serve copied excerpts, images, feed HTML, full article text, AI derivatives, alerts, or exports for that source. A source can be expanded later after the register records evidence for the specific use.
