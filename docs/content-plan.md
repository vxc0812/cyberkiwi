# Public story content and publishing

The first build is a public, mobile-friendly Latest list and stable story pages. The audience is everyday technology users, including people helping someone else. When a story involves a school or work account, explain what the reader can do and when to contact the organization.

## Reader experience

Every story answers **What changed?**, **Does this affect me?**, and **What should I do next?** Use the following labels with a plain-language explanation.

| Label | When to use it |
| --- | --- |
| Act now | A verified action is timely for the people described. |
| Check if this applies | The reader needs to verify a product, account, region, or official notice first. |
| Monitor | The event matters, but no immediate action is supported by the available evidence. |
| No action needed right now | The available evidence supports that conclusion for the audience described. Explain what would change it. |

Latest lists meaningful updates chronologically. Highlight an action when it is timely and the affected group is clear. Show why the event matters, the first safe step, claim-level evidence state, official source links, verification date, and any material uncertainty. Keep prerequisites, escalation conditions, technical details, archive history, translation provenance, geographic context, and the dated timeline below the main answers. Use plain verbs, short sentences, and labels that work without color.

## Publishing contract

The existing ingestion and story API can supply candidates and supporting coverage. The pilot can use version-controlled, manually prepared records. Each record has a stable public identifier, title, impact explanation, action state, ordered next steps, sources tied to material claims, verification date, and dated updates. As the evidence-chain model lands, material claims must link to `EvidenceArtifact` and `VerificationRun` records, with optional `ArchiveSnapshot`, `TranslationArtifact`, and `GeoContext` records. Action guidance must link to an `ImpactAssessment`, `ActionPlan`, and `ActionStep` record or state why no plan is appropriate. Publish only approved revisions. Keep the same URL through updates and show material corrections in the timeline. Keep drafts private and retain the last approved revision if a later update fails.

An editor verifies each material claim and action against its sources. Review applicability by product, region, account, or device ownership where relevant. If evidence is incomplete, state what is unknown and where a reader can verify it. AI drafts, if introduced later, use supporting sources and require the same editorial approval as a manually written story.

## Pilot record format

Use UTF-8 JSON, one complete approved revision per story in `cyberkiwi-client/content/published/<slug>.json`. Keep drafts and approval notes in the private editorial workflow, outside the public checkout and build inputs. Serve the story at `/stories/<slug>`. Keep the slug through revisions.

| Field | Required shape |
| --- | --- |
| `schemaVersion`, `slug`, `revision` | Schema version `1`, lowercase hyphenated slug matching the file name, positive integer revision |
| `title`, `topics` | Nonempty title and one or more topic IDs from `phones-apps`, `accounts-passwords`, `scams-shopping`, `school-family`, `home-devices` |
| `whatChanged`, `whoIsAffected`, `nextStep` | Objects with nonempty `text` and `sourceIds`. In the no-action state, explain why and what would change the answer. |
| `actionStatus` | `act-now`, `check-if-this-applies`, or `no-action-needed-right-now` |
| `impactAssessment`, `actionPlan` | Planned evidence-chain references for why the event applies and how the ordered next steps were reviewed |
| `uncertainty` | Optional plain-language text describing material unknowns and where readers can check |
| `sources` | Nonempty array of `{ id, registerId, publisher, title, url }` objects. URLs must use HTTPS. |
| `verifiedAt`, `publishedAt` | ISO 8601 UTC timestamps. Set `publishedAt` to the first publication and advance verification on subsequent checks. |
| `updates` | Nonempty array of `{ at, kind, text, sourceIds }` in chronological order. Kinds are `publication`, `update`, and `correction`. Latest sorts by the last timeline timestamp. |
| `approval` | `{ status, approvedAt }` with `status: "approved"` and an ISO 8601 UTC timestamp. The private editorial history records the reviewer. |

The current pilot format remains schema version 1. The planned evidence-chain migration will introduce a reviewed schema version with claim, evidence, impact, and action references: `claims`, `evidenceArtifactIds`, `verificationRunIds`, `archiveSnapshotIds`, `translationArtifactIds`, `geoContextIds`, `impactAssessmentId`, and `actionPlanId`. The validator must reject dangling, unauthorized, expired, unsafe, or unreviewed references before that version can publish.

Implement a build-time validator before connecting the public routes. Reject malformed JSON, missing or unknown fields, duplicate slugs or source IDs, invalid values and timestamps, dangling citations, unauthorized source uses, and revisions without approval. Reviewers verify claims and approve the exact revision through the repository review process. A JSON flag alone cannot prove review. Reject the entire publication build on validation failure so the last approved release stays live.

## Public data boundary

The public Latest list, topic views, and story detail load only the validated published records with approved evidence-chain references. Never query, proxy, or fall back to `GET /api/v1/stories` or `GET /api/v1/stories/:id` for a public briefing. Those routes expose ingestion clusters without approval filtering. Their private cache header controls caching and supplies no authorization. Keep raw routes outside the public deployment or behind authenticated access if the reader and briefing share a host. Use existing ingestion internally to discover candidates.

Before launch, test that an unapproved record and a raw cluster are absent from the list, topic views, direct story URLs, and any public API on the deployment. Verify an unknown slug returns a 404.

## Source register and corrections

Use the [source register](source-register.md) to confirm permission for the intended use before collection, AI processing, publication, or export. Review action guidance separately from source claims. Phase 0 publishes corrections at the original story URL with a dated timeline entry. When the Phase 1 digest is live, include material corrections to previously distributed claims and guidance in a subsequent issue.

## First build and pilot

1. Prepare three approved stories covering a recognizable scam, an incident that affects only some readers, and a headline that requires monitoring or no immediate action.
2. Build the Latest list and the story view from the approved records. Verify no-account access, everyday topic navigation, mobile readability, keyboard navigation, source links, and approved-only access.
3. Run one story through a meaningful update, duplicate coverage, and a visible correction. Verify it continues to resolve at the same URL.
4. Ask pilot readers to explain applicability, the first step, and the reason for that step in their own words. Use the launch plan's four-week measures before expanding ingestion, distribution, or guidance automation.

See [design-plan.md](design-plan.md) for visual guidance and [ingestion-contract.md](ingestion-contract.md) for the existing ingestion interface.
