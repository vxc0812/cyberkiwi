# Source register

This is the operational register for the public CyberKiwi briefing and the shared evidence chain. Candidate sources have no approved uses by default. Each use requires a recorded decision and supporting evidence. The existing ingestion catalog describes the practitioner reader's technical configuration. A catalog entry alone grants no use for the public briefing.

| Source ID and publisher | Official URL or feed | Collection method | Terms or permission evidence and date | Approved uses | Retention and removal | Required attribution | Owner and review date |
| --- | --- | --- | --- | --- | --- | --- | --- |
| No public briefing sources approved yet | | | | | | | |

Record separate permissions for collection, storage, public display, AI processing, and redistribution through digests or exports. Specify permitted fields or excerpts and retention limits. Record restrictions and link the applicable terms or written permission. Unknown or expired permissions block the corresponding use. Before collecting, publishing, processing with AI, or exporting, the editor checks the relevant permissions. When rights change, review existing copies, derived records, and future collection.

For a Crawlee source, record the allowed crawl mode, domains and subdomains, robots.txt expectation, request rate, page and response limits, permitted fields, browser requirement, archive policy, and deletion process. A source approved for RSS metadata is not automatically approved for HTML crawling, full-text extraction, browser rendering, or archive storage.

The first Crawlee candidate is the MSRC blog at `https://msrc-blog.microsoft.com/`, which redirects to Microsoft’s MSRC blog page. Record it as a candidate, not an approved public source, until the source-specific collection and retention review is complete. The Security Update Guide is a separate JavaScript application and requires a separate adapter and permission review.

When the evidence-chain records are implemented, record permission and retention decisions on every `EvidenceArtifact` and derived `ArchiveSnapshot`, `TranslationArtifact`, or media-analysis result. A `Claim` cannot be published solely because a source is approved: it also needs a permitted artifact, attribution, a review state, and a correction path. See [`evidence-chain-plan.md`](evidence-chain-plan.md).

The publisher policy is [`docs/policies/publisher-content-policy.md`](policies/publisher-content-policy.md). Its owner must confirm ownership, fill in the operator-approved contact and effective date, and review the text before it is published.

See the complete [policy set](policies/README.md) and the [RSS/API licensing audit](licensing-audit.md). These drafts are not legal advice and do not replace source-specific permission review.

The build uses the machine-readable companion [`source-register.json`](source-register.json). Keep it synchronized with this register. A source may be referenced by a published record only when its status is `approved`, its permission includes `public-display`, and its permission has not expired.
