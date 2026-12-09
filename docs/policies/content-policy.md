# CyberKiwi Content and Editorial Policy

**Draft status:** Operational draft; publish after operator approval  
**Owner:** `[EDITORIAL OWNER]`  
**Contact:** `[CONTACT EMAIL]`

## 1. Purpose

CyberKiwi is a reader and research aid, not the original publisher. This policy governs source selection, display, clustering, AI assistance, alerts, corrections, and removal.

## 2. Source standards

Every source used for public display, AI processing, breaking alerts, or export must have an entry in `docs/source-register.json` and `docs/source-register.md`. The entry records the source owner, official URL/feed, collection method, terms or written permission, allowed fields and uses, attribution, rate limits, retention, removal contact, reviewer, and review date.

Allowed statuses are:

- **Approved:** the recorded use is supported and current.
- **Restricted:** only the recorded fields or surfaces are allowed.
- **Pending:** do not use for public display, AI, alerts, or export.
- **Disabled:** stop collection and review retained records.

## 3. Display rules

- Preserve the original headline’s meaning and identify the publisher.
- Link prominently to the original article or authoritative record.
- Show only the excerpt length, image, author, and other fields approved for that source.
- Do not publish full articles, substantial copied text, paywalled text, or publisher images unless permission or a license expressly allows it.
- Do not remove copyright, trademark, attribution, or license notices.
- Do not imply endorsement by a publisher, NIST, CISA, MITRE, FIRST, a vendor, or any other source.
- A source’s presence in an RSS/Atom feed is not itself a license to republish its content.

## 4. Clustering and AI

Story clustering, summaries, translations, assessments, headline rewrites, and text-to-speech are derived features. They must be labeled as CyberKiwi-generated or AI-assisted when shown to users, retain links to the underlying sources, and never replace the original record for audit purposes. AI output must not add severity, blame, urgency, attribution, or facts absent from the supplied material.

The service must not send a source’s content to an AI provider unless the source-register entry allows that processing or the processing is otherwise approved by counsel. Do not send confidential user material or secrets.

## 5. Security content

CyberKiwi may report vulnerabilities, malware, exploit code, and attack techniques for defensive awareness. It must not provide instructions intended to facilitate unauthorized access, credential theft, evasion, persistence, or harm. Dangerous details should be minimized, contextualized, and linked to the responsible source. A breaking alert requires an approved trusted source and a verified record; a sensational headline alone is not enough.

## 6. Accuracy and corrections

Source text, CyberKiwi enrichment, and CyberKiwi analysis must be distinguishable. CVE identifiers, vendor severity, NVD severity, CVSS, KEV, and EPSS values must retain provenance and timestamps. Corrections should preserve a short internal change record and update the displayed record promptly. If a source disputes a record, mark it under review and pause alerting or redistribution when appropriate.

## 7. Removal and complaints

Send correction, copyright, privacy, or source-removal requests to `[CONTACT EMAIL]`. Include the original URL, CyberKiwi record or page, the requested correction or removal, and evidence of authority where relevant. CyberKiwi may temporarily disable a feed, image, excerpt, AI derivative, alert, or export while reviewing the request.

## 8. User-supplied feeds and content

Users may add feeds and import OPML only when they have the right to access and process them. User-supplied sources are not automatically approved for public briefing, alerts, AI processing, or exports. CyberKiwi may reject unsafe, private, paywall-bypassing, abusive, or infringing sources.
