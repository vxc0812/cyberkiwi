# Ingestion contract (Phase 1, version 1)

This document defines how CyberKiwi fetches, normalizes and stores feed data. It is the contract between the ingestion worker, the database schema (`prisma/schema.prisma`), and the read API that clients will use. Rules are implemented in `server/ingestion/contract.ts` and tested in `tests/ingestion-contract.test.ts`. Changing a rule means bumping `INGESTION_CONTRACT_VERSION` and updating this file.

Clients do not perform feed ingestion. Until the read API below exists, the existing client flow stays unchanged.

## 1. Data model

| Model | Purpose | Key rules |
|---|---|---|
| `Source` | A publisher or curated source | `slug` is unique. Holds category and language defaults. |
| `Feed` | One RSS/Atom endpoint | `url` is unique. Holds fetch state: ETag, Last-Modified, last success and failure, consecutive failures, and fetch interval. |
| `Article` | A normalized item | Identity is `(feedId, externalId)`. Stores `canonicalUrl` for cross-feed matching and `contentHash` for change detection. |
| `Story` | A cluster of articles about one event | Holds the representative article and article count. |
| `StoryArticle` | Story membership | An article belongs to at most one story (`articleId` is unique). |
| `IngestionRun` | One fetch attempt for one feed | Records status, HTTP status, counts, timing, and error code and message. |

Enums: `IngestionStatus` = `RUNNING | SUCCEEDED | PARTIAL | FAILED | SKIPPED`; `IngestionTrigger` = `SCHEDULED | MANUAL`.

## 2. Network rules

- Every outbound request goes through `safeFetchText` in `server/netSafety.ts`. Workers must not create their own HTTP clients.
- Scheme must be `http` or `https`.
- Private, loopback, link-local, multicast, and reserved addresses are refused at DNS-resolution time, for IPv4, IPv6, and IPv4-mapped IPv6.
- Redirects are followed manually, and each hop is validated again.
- Responses are capped at `FEED_MAX_BYTES` (2 MB). Requests time out after `FEED_FETCH_TIMEOUT_MS` (8 s).
- Conditional requests send `If-None-Match` and `If-Modified-Since` from the stored feed state. A `304` is a success.

## 3. Item normalization

Applied per item, in this order. Items that fail are rejected with a reason and never stored.

1. **Title** is required. Markup is stripped, and the result is capped at 300 characters. Empty means `missing_title`.
2. **Link** is required. It must be a valid `http(s)` URL after canonicalization. Otherwise `invalid_link`.
3. **Identity** is `guid:<feed guid>` when the feed provides a GUID, or `link:<canonical URL>` otherwise. Values longer than 512 characters are hashed to `sha256:<hex>`.
4. **Excerpt** is the first non-empty of content snippet, summary, or description. Capped at 500 characters.
5. **Publish date** comes from `isoDate`, then `pubDate`. Invalid dates and dates more than 24 hours in the future become `null`. A missing date never rejects an item.
6. **Image URL** is kept only if it is a valid `http(s)` URL. It is not fetched during ingestion.

**Canonical URL**: lowercase host; no fragment; tracking parameters removed (`utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref`, `ref_src`, `igshid`); remaining parameters sorted; default port removed; trailing slash removed except on the root path.

**Content hash**: first 32 hex characters of SHA-256 over the lowercased, whitespace-collapsed title and excerpt. A changed hash on a known identity means the article was updated.

## 4. Batch rules

- At most 200 items per feed. Extra items are dropped, and the batch is marked `truncated`.
- Within a batch, the first occurrence of each `externalId` wins. Later occurrences count as duplicates.

## 5. Feed health and backoff

- A failure (network, SSRF refusal, timeout, non-2xx, oversize, or parse error) increments `consecutiveFailures`, sets `lastFailureAt`, and records `lastError` (max 500 characters).
- A success or `304` sets `consecutiveFailures = 0`, sets `lastSuccessAt`, and clears `lastError`.
- Next attempt delay: the base interval when healthy; otherwise base × 2^failures, capped at 24 hours.

## 6. Run status

| Condition | Status |
|---|---|
| Fetch or parse failed | `FAILED` |
| Fetch and parse succeeded, and some (not all) items were rejected | `PARTIAL` |
| Fetch and parse succeeded and all items were rejected | `PARTIAL` |
| Otherwise (including an empty valid feed) | `SUCCEEDED` |

`SKIPPED` is used when a feed is inactive or not yet due.

## 7. Failure isolation

- Each feed is processed independently. One feed's failure must not stop others.
- Ingestion writes are idempotent. Re-running the same feed upserts on `(feedId, externalId)` and never duplicates articles.
- External enrichment (CVE, KEV, EPSS) is out of scope for ingestion and must never block article writes.

## 8. Read API (proposed, not implemented)

Clients will consume persisted data through these endpoints. The client is not changed until they exist.

| Method and path | Returns |
|---|---|
| `GET /api/v1/stories?cursor=&limit=` | Story list, newest first, with article counts and source names |
| `GET /api/v1/stories/:id` | One story with its articles |
| `GET /api/v1/articles?feedId=&cursor=` | Article list |
| `GET /api/v1/feeds/health` | Feed health: last success, last failure, consecutive failures |
| `GET /api/v1/ingestion/runs?feedId=&status=` | Recent ingestion runs (operators only) |

Responses use the normalized fields from section 3, with the original source link and publisher name for attribution.

## 9. Out of scope for this version

- Story clustering and deduplication across feeds (Phase 1 follow-up).
- The scheduler and worker process. They must call only the functions above and `safeFetchText`.
- Authentication for the read API.
- Full-text article bodies. Only excerpts are stored.
