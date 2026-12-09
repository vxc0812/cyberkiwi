# Publisher Content and Licensing Policy

**Draft status:** Required operating policy; not a grant of rights  
**Owner:** `[CONTENT RIGHTS OWNER]`  
**Contact:** `[CONTACT EMAIL]`

## 1. Rule

CyberKiwi may ingest a feed or API only for a recorded purpose. Public accessibility, an RSS/Atom endpoint, or a permissive robots file does not by itself grant a copyright license to store, publicly display, translate, summarize, cache, or redistribute the underlying work.

## 2. Permission matrix

The source register must separately approve each use:

| Use | Evidence required |
| --- | --- |
| Fetch | Terms, API documentation, or permission allowing automated requests |
| Store | Permission for the fields retained and the retention period |
| Public display | Permission/license for title, excerpt, image, author, and attribution as shown |
| Reader extraction | Terms or permission supporting temporary retrieval and display of full text |
| AI processing | Terms or permission supporting transmission to the selected AI provider and derived output |
| Alerts | Permission and source reliability approval for notifications |
| Export/briefing | Permission to redistribute the selected fields to the intended audience |

If evidence is unclear, the use is **Pending**. The default fallback is title + publisher + original link only, with no copied image, excerpt, full-text extraction, AI processing, alert, or export.

## 3. Current CyberKiwi risk assessment

- **NVD/CVE identifiers:** generally suitable for security correlation when the applicable notices and attribution are preserved. NVD request limits and key terms still apply; keep the key server-side and use incremental, rate-limited requests.
- **CVE records:** MITRE’s terms grant broad reuse rights but require reproducing MITRE’s copyright designation and license with copies. Add that notice to the app’s legal/source surface.
- **EPSS:** the daily CSV is the appropriate bulk-access mechanism; attribution is requested. Keep the official source URL, date, and attribution with stored scores. Do not describe EPSS as a complete risk score.
- **CISA/NIST and other government sources:** government-origin data may be reusable, but pages can contain third-party material, logos, or images and must not imply endorsement. Record the exact data set and notice used.
- **Commercial and nonprofit RSS publishers:** the current catalog contains many publishers whose terms have not been individually recorded. Titles, 300-character excerpts, image URLs, cached feed HTML, and reader-mode full-text extraction require source-specific review. These feeds are not certified by this repository merely because they publish RSS.
- **GitHub Atom feeds:** treat GitHub-hosted project metadata and commit feeds as third-party service data. Follow GitHub terms, rate limits, attribution, and any repository license; do not copy source code into CyberKiwi records.
- **OpenRouter and model providers:** provider and model terms flow down to CyberKiwi. Inputs may be transmitted to the selected model provider and provider retention/training practices vary. Use only models whose terms permit the intended product use and disclose the routing.
- **OpenRouter:** platform AI requests are routed through OpenRouter and may be sent to the selected model provider. Track the applicable model terms and provider data practices; do not send confidential content unless the approved terms support it.

## 4. Technical controls required

The operator must keep API keys out of clients, URLs, logs, and exports; identify CyberKiwi where a provider permits; use conditional requests and documented intervals; honor rate limits and opt-outs; revalidate redirects; cap response sizes; preserve original URLs and source identity; avoid downloading publisher images unless approved; and delete or disable records when permission expires or a valid removal request is received.

## 5. Review cadence

Review every active source at least annually and whenever its terms, feed URL, ownership, license, API policy, or displayed fields change. A source with expired or missing evidence is automatically restricted to no public use until re-approved.
