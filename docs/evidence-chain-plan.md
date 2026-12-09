# CyberKiwi evidence-chain plan

**Status:** Schema foundation added in the current checkout; ingestion, API, publishing, and UI integration remain planned.

CyberKiwi's product position is **security and global news with an evidence chain**. The evidence chain connects each important claim to the source material, verification work, historical snapshots, language handling, and geographic context that support it. The product then turns that evidence into context-aware, step-by-step action. This applies to the practitioner dashboard, Global News, and the public everyday-reader briefing.

The six Prisma models and migration now exist as a persistence foundation. They are intentionally not described as live capability until workers, permissions, APIs, validators, and product surfaces populate and enforce them. The planned Crawlee lane is one capture mechanism, not a new evidence model. Its boundaries are documented in [`crawlee-integration-plan.md`](crawlee-integration-plan.md).

The chain is a trust and explanation system, not an automated truth machine. A model, feed, or verification service may add evidence or an assessment, but it must not silently convert an uncertain observation into a confirmed fact.

## Planned records

| Record | Purpose | Minimum fields |
|---|---|---|
| `EvidenceArtifact` | Immutable or versioned source material collected from an approved source | ID, source ID, artifact kind, canonical URL, retrieved/published times, content hash, title/excerpt or safe reference, language, permissions snapshot, retention state |
| `Claim` | Atomic assertion shown in a story, briefing, alert, or analyst view | ID, story/article link, claim text, claim type, status (`confirmed`, `corroborated`, `disputed`, `unverified`, or `analysis`), confidence, review state, timestamps |
| `VerificationRun` | A recorded check performed against one or more claims and artifacts | ID, claim/artifact links, method, tool or model version, checks performed, result, confidence, reviewer or system actor, timestamp, notes |
| `ArchiveSnapshot` | Historical copy or pointer showing what a source said at a given time | ID, artifact link, provider, snapshot URL or stored object reference, captured time, content hash, availability, retention and permission state |
| `TranslationArtifact` | A traceable translation or OCR-derived text representation | ID, source artifact, source/target language, translated text or reference, provider/model, created time, quality state, human-review state |
| `GeoContext` | Location context for origin, affected area, event site, or source—not an assumed exact point | ID, story/artifact link, region/country, coordinates or bounding box when justified, precision, method, confidence, ambiguity, timestamps |

## Relationships

```text
Story / Article
  ├─ Claim ── EvidenceArtifact
  │           ├─ VerificationRun
  │           ├─ ArchiveSnapshot
  │           └─ TranslationArtifact
  └─ GeoContext ── EvidenceArtifact
      └─ ImpactAssessment ── ActionPlan ── ActionStep
```

One claim may cite several independent artifacts. Multiple articles repeating the same source should remain one evidence chain rather than being counted as independent corroboration. A global story may have separate origin and affected-area geography, and a translation must never replace the original-language artifact.

## Evidence-to-action layer

The evidence chain answers **what is known**. The action layer answers **what this means for you and what to do next**. The action layer must keep facts, impact assessment, recommendations, and user-provided context separate.

| Record | Purpose | Minimum fields |
|---|---|---|
| `ImpactAssessment` | Explains whether and why an event may affect a person, role, product, organization, region, or team | ID, story/claim link, scope, affected subject, applicability, rationale, confidence, evidence links, reviewer, timestamps |
| `ActionPlan` | A reviewed response plan for a specific impact assessment | ID, impact link, audience, urgency, status, rationale, escalation condition, source links, approval state, timestamps |
| `ActionStep` | One ordered, actionable step within a plan | ID, plan link, order, instruction, prerequisite, risk, completion state, verification step, escalation note |

User context should remain minimal and optional. It may include device ownership, role, region, products, or responsibilities, but it must not require sensitive personal or organizational data to read general news.

The AI guide may draft an impact assessment or action plan, but the evidence chain remains the source of factual support. The guide must ask for missing context, show uncertainty, cite supporting claims, distinguish advice from fact, and offer a safe fallback when evidence or context is insufficient.

## Product behavior

- Story cards show a compact evidence state and freshness indicator.
- Reader mode exposes claim-level source links, original-language text, translation provenance, and what remains unknown.
- Analyst views show verification methods, archive history, source independence, and conflicts.
- Public briefing records publish only approved claims with permitted artifacts and attribution.
- Global News uses the same chain as cybersecurity stories; it does not create a second trust model.
- Action guidance explains relevance and next steps without changing the underlying evidence.
- No-action states are valid outcomes. The product must say when monitoring is sufficient.
- Indicator observations remain bounded, expiring evidence. They are never rendered as ordinary headlines merely because they exist.

## Safety and rights requirements

- Treat fetched text, HTML, media, metadata, and IOC values as untrusted input.
- Allow Crawlee to visit only approved source domains and story-lane URLs. Do not use it to visit raw IOC or malicious URLs.
- Record the crawler, adapter, parser version, retrieval time, final URL, content hash, permission snapshot, and retention decision for every stored artifact.
- Make crawl retries idempotent. A repeated request must not create duplicate artifacts, claims, archive snapshots, or story links.
- Never automatically visit an observed malicious URL or run active scanning from ingestion.
- Preserve source permissions for collection, storage, display, AI processing, alerts, exports, and retention on every artifact.
- Keep artifacts append-only or versioned. Corrections create a new reviewed state while preserving the prior record and public history.
- Make third-party uploads and remote media analysis explicit and opt-in. Prefer local metadata, OCR, and model processing for sensitive material.
- Label AI/deepfake/geolocation results as assessments with method and uncertainty; never present them as definitive proof.

## Delivery sequence

1. Approve the record vocabulary, state transitions, source-register linkage, retention rules, and migration strategy.
2. Add Prisma models, migrations, indexes, and server types for the six records and their relationships.
3. Capture artifacts at approved feed or Crawlee ingestion and attach claims to stories without changing the existing feed safety boundary.
4. Add verification, archive, translation, and geographic adapters behind explicit provider and permission policies.
5. Add impact assessments, action plans, and action steps with minimal user-context controls.
6. Add API and UI surfaces for evidence state, claim inspection, correction history, original-language content, location context, and next steps.
7. Rebuild Global News and public briefing acceptance tests around evidence completeness and safe action quality rather than feed count.

## Acceptance criteria

- Every published material claim has at least one permitted artifact and a visible source path.
- Every crawled artifact records its source, retrieval method, parser version, content hash, permission state, and retention state.
- Corroboration counts independent evidence chains, not duplicate outlets quoting one source.
- Corrections preserve the prior version, explain the change, and invalidate affected claims when required.
- Translation, OCR, geolocation, and media-analysis outputs retain their original input and method metadata.
- Source rights and retention decisions are enforceable before public display, AI processing, alerts, or exports.
- A story can be useful while remaining explicitly uncertain; the UI never implies certainty from a score alone.
- Users can tell whether CyberKiwi recommends acting, checking applicability, monitoring, or taking no action.
- Each recommended step has a reason, evidence path, prerequisite, and escalation condition where relevant.
- The AI guide cannot produce an unsupported action plan when evidence or user context is insufficient.
