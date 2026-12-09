# CyberKiwi Privacy Policy

**Draft status:** Not effective until approved and published  
**Effective date:** `[EFFECTIVE DATE]`  
**Operator:** `[LEGAL ENTITY NAME]` (“CyberKiwi,” “we,” “us”)  
**Contact:** `[CONTACT EMAIL]`  
**Address:** `[POSTAL ADDRESS]`

This draft describes the current pre-beta CyberKiwi web, desktop, and mobile applications. It should be reviewed by qualified privacy counsel before publication. It does not promise that a control exists merely because this document describes a desired future state.

## 1. What CyberKiwi does

CyberKiwi aggregates cybersecurity and technology feeds, groups related coverage, links readers to original publishers, provides optional reader-mode extraction, and offers optional AI summaries, translation, chat, assessment, headline rewriting, and text-to-speech.

## 2. Information we process

Depending on the product surface and features used, CyberKiwi may process:

- **Account information:** email address, password hash, invite-code redemption, account status, role, creation and login timestamps.
- **Session and device information:** opaque session hashes, session expiry and activity, user-agent string, platform, app version, push-notification token and notification preferences. Browser authentication uses an HttpOnly, Secure, SameSite cookie; native access and refresh credentials use the platform’s secure storage where available.
- **Reader and configuration data:** feed subscriptions, imported OPML data, blocks, filters, bookmarks, archived article IDs, settings, and locally cached article records. The web client stores much of this state in browser storage; native clients may use platform storage.
- **Ingestion and content metadata:** publisher/source name, feed URL, original article URL, title, author, short excerpt, publication time, image URL, health and fetch status, clustering data, and security enrichment such as CVE, KEV, EPSS, ATT&CK, and entity fields.
- **AI inputs and outputs:** text you send to AI features and model responses. This may include feed titles/excerpts, extracted article text, chat messages, and your curation prompts. AI requests are bounded and may be sent to OpenRouter and the selected model provider.
- **Technical and security data:** request timing, error class, rate-limit/quota counters, security events, and operational logs. We do not intentionally log passwords, session tokens, AI keys, or raw authorization headers.

Do not submit secrets, credentials, private incident data, regulated data, or another person’s personal information to CyberKiwi AI features unless you have authority to do so.

## 3. Why we use information

We use information to operate the service; authenticate accounts; fetch, normalize, cluster, and display feed records; maintain security and availability; enforce quotas and abuse controls; deliver optional notifications; provide AI features you request; respond to support, legal, and rights requests; and measure reliability using limited operational data.

## 4. Sources and sharing

CyberKiwi receives public feed/API data from publishers and data providers. It may send requested AI input to:

- **OpenRouter and the selected model provider** for platform AI features. OpenRouter states that inputs are transmitted to the selected model provider and that providers can have different retention and training practices.
- **OpenRouter and the selected model provider** for platform AI features. OpenRouter’s terms and privacy disclosures explain that model-provider data practices can vary by model.
- **Infrastructure providers** such as hosting, database, push-notification, and email providers, only as needed to operate the service. The final published policy must identify the actual vendors used in production.

We do not sell personal information. We do not use feed publishers’ content to build a separate commercial article archive beyond the operational records needed for the approved CyberKiwi features. Any public briefing or export is subject to the source register and publisher permissions.

## 5. Cookies and local storage

The service uses a first-party session cookie for browser login and browser storage for local preferences, subscriptions, bookmarks, archive state, and cached reading data. Clearing browser/site data removes local state but does not by itself delete server-side account or ingestion records.

## 6. Retention and deletion

Account and server records are retained while needed to operate the account, security controls, source catalog, ingestion history, and legal obligations. The current pre-beta build does not yet publish a complete, automated retention schedule for all ingestion runs, quota rows, operational logs, or extracted-article cache entries. Before general release, the operator must set and implement retention periods, including deletion of stale quota and operational records.

You may request account deletion, correction, or a copy of account data at `[CONTACT EMAIL]`. We will verify the request and delete or de-identify information unless retention is required for security, dispute resolution, accounting, or law. Local browser/native state must also be cleared on your device.

## 7. Security

CyberKiwi uses password hashing, token hashing, CSRF protection for cookie-authenticated writes, SSRF protections for outbound fetches, bounded requests, rate limits, sanitized article HTML, and server-side provider keys. No internet service is perfectly secure; report suspected vulnerabilities through the process in `SECURITY.md`.

## 8. Children and age limits

CyberKiwi is not directed to children. Do not use it if you are under 18 or if applicable provider terms prohibit your use. If we learn that we collected personal information from a child unlawfully, we will take reasonable steps to delete it.

## 9. International processing and rights

Service providers may process information in countries other than yours. Depending on where you live, you may have rights to access, correct, delete, restrict, object to, or port personal information, and to complain to a regulator. Requests go to `[CONTACT EMAIL]`.

## 10. Changes

We may update this policy as the service changes. We will post the revised version with a new effective date and provide any notice required by law.
