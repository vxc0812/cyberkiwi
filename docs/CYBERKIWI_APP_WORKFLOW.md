# CyberKiwi application workflow

**Status:** Current product workflow, documented December 2026  
**Audience:** Product, design, engineering, QA, and support  
**Primary product promise:** Give a general daily technology user a calm, understandable briefing of important stories, with deeper controls available after sign-in.

## 1. Product model

CyberKiwi is organized around four concepts:

| Concept | Meaning | User-facing result |
| --- | --- | --- |
| Story | A grouped news item assembled from one or more articles | A headline, source, summary, and reader view |
| Source | An RSS/Atom feed or managed source catalog entry | A stream that can contribute stories to topics |
| Topic | A saved filter and presentation configuration | A block on the dashboard |
| Briefing | The default dashboard view | Primary topics first, with additional topics below |

The product should use “topic” for the user’s interest and “block” only when explaining the layout/configuration behind it.

## 2. Entry and access workflow

### 2.1 First visit

1. The app loads the English interface and the saved local settings, topics, sources, bookmarks, and reading history.
2. If no saved configuration exists, CyberKiwi loads the default CyberKiwi topics and default source catalog.
3. The app checks the API and authentication session.
4. If public headlines are available, the user can see the headline briefing without signing in.
5. If the API requires authentication before stories can be loaded, the app shows one account gate with a clear **Sign in** action instead of repeating an empty gate in every topic.

### 2.2 Public visitor mode

Public visitors can:

- See the public headline stream and the latest-alert strip.
- Browse the visible briefing structure.
- See topic names and high-level empty states.
- Open the sign-in modal from the primary sign-in button.

The following actions require sign-in and open the authentication flow:

- Opening a full article reader from public headlines.
- Bookmarking or archiving a public story.
- Creating or editing a topic.
- Managing sources.
- Opening the global source directory.
- Opening AI curator, AI chat, or AI summaries.

### 2.3 Sign-in flow

1. The user selects **Sign in**.
2. The authentication modal handles registration, login, logout, session refresh, and account state.
3. After successful authentication, the app retries the protected story and topic requests.
4. The signed-in dashboard replaces the public-only headline behavior with the user’s protected stories and controls.
5. If authentication expires, the app returns to the sign-in gate and leaves public headlines available when the API supports them.

## 3. Main dashboard workflow

### 3.1 Default briefing

The default view is **Your daily briefing**.

The page is read from top to bottom:

1. Global navigation and sign-in/account status.
2. Topic navigation tabs.
3. Latest alerts, capped at seven unique alerts and manually browsable.
4. The daily briefing heading.
5. Primary topics:
   - Security news
   - Breaking vulnerabilities
   - Privacy
   - Cloud security
6. Additional user-created and secondary topics inside **More topics**.
7. A status footer showing the last update and story count.
8. Pagination via **Load more stories** when the API reports another page.

### 3.2 Topic navigation

The navigation tabs filter the visible topic set. The **All** view is the briefing. Other tabs show the matching category, while **More topics** exposes additional categories without overcrowding the main navigation.

Saved and read-history views are separate filters:

- **Saved** shows bookmarked stories.
- **Read history** shows archived/read stories.
- Returning to the dashboard clears the special filter.

### 3.3 Topic block behavior

Each topic block has a title, category filter, optional keyword filter, layout, article limit, refresh interval, and accent color. Supported layouts include hero, grid, list, compact, media wall, and ticker where configured.

When a topic has no usable stories, the block should explain the reason:

- **No new stories in this topic** — the topic is configured but nothing currently matches.
- **This topic has no connected sources yet** — the topic needs sources.
- **Sources are not responding right now** — a source or ingestion path is unhealthy.

In the default briefing, quiet topics are collapsed into a compact **topics are quiet right now** row. The user can select **Add topic** to create or adjust coverage. On a filtered topic view, the full empty state remains visible so the user can act on that topic directly.

## 4. Story consumption workflow

1. The user selects a story card, ticker alert, toast, notification, or deep link.
2. CyberKiwi opens the article reader.
3. Opening a story marks it as read/archived locally so the main briefing stays focused on new stories.
4. The reader can show the grouped story, source attribution, article text/snippet, and original link.
5. The user can:
   - Bookmark or unbookmark the story.
   - Share the story.
   - Open the original source.
   - Move to the previous or next story.
   - Start or stop Read Aloud.
   - Generate an AI summary when signed in and the feature is available.
6. Closing the reader returns the user to the current dashboard position.

### Read Aloud

Read Aloud first requests the configured server-side free speech model. If the remote audio cannot be generated or played, the app falls back to the browser/device Web Speech API. The current server speech model is configured through the OpenRouter-backed speech route.

## 5. Creating and managing topics

CyberKiwi currently has two topic-creation entry points. They create the same saved topic type but use different setup methods.

### 5.1 Manual topic creation — **Add topic**

1. The user selects **Add topic**.
2. The Create Topic dialog opens.
3. The user chooses or enters:
   - Topic title
   - Category
   - Optional keyword expression
   - Display layout
   - Maximum story count
   - Auto-refresh interval
4. The user can start from a quick template.
5. **Save Block** creates the topic or updates the existing topic.
6. The app refreshes stories for the changed topic.

### 5.2 AI topic creation — **Build a topic**

1. The user selects **Build a topic**.
2. The AI curator asks for a plain-language description, such as “security news about small businesses and cloud accounts.”
3. The app sends the prompt to the AI curation route.
4. The returned configuration is converted into a normal CyberKiwi topic with a generated title, category, keyword filter, layout, and story limit.
5. The new topic is saved through the same topic handler as a manually created topic.
6. The app closes the curator and refreshes the dashboard.

### 5.3 Where a new topic is saved

The current implementation saves topics in browser local storage under `cyberkiwi_blocks_v1`.

That means:

- The topic survives reloads in the same browser profile.
- It is available on the home dashboard after creation.
- It appears in **More topics** on the default briefing unless it matches one of the fixed primary topic IDs.
- It may be hidden by a selected category tab or the quiet-topic compaction if it has no stories.
- It is not currently synchronized to the user account or Railway database.
- Clearing browser storage, resetting the app, or using another browser/device removes or hides the local topic unless it was exported.
- The configuration can be included in the app’s JSON backup/export workflow.

The current labels are too similar for everyday users. The intended future labels are:

- **Create topic** — manual setup.
- **Describe a topic** — AI-assisted setup.

## 6. Source workflow

### 6.1 What “Connect sources” means

Sources are the feeds that provide stories. A topic is only a filter and display definition; it needs working source coverage to produce stories.

The source workflow is:

1. Open **Sources** or **Manage sources**.
2. Review active, inactive, healthy, and failing feeds.
3. Enable or disable a source.
4. Add a custom RSS/Atom feed when needed.
5. Remove a feed when it is no longer useful.
6. Import or export OPML for feed portability.
7. Return to the dashboard and refresh the affected topics.

The global source directory is for discovering available catalog sources. The local source manager controls which sources are active for the user’s dashboard.

### 6.2 Source and ingestion states

Each source can be:

- Active and healthy.
- Active but temporarily failing.
- Disabled by the user.
- Disabled by policy because the upstream feed is invalid, unsafe, or unavailable.
- Present in the catalog but not connected to the user’s current topic coverage.

The UI should always tell the user which of these states applies instead of showing an unexplained empty block.

## 7. AI and assistant workflow

### AI summaries

1. The user opens a topic with stories.
2. The user selects the AI summary action.
3. CyberKiwi sends a bounded set of topic stories to the configured AI route.
4. The returned summary is stored on that topic configuration and timestamped.
5. The topic displays the updated summary until a newer summary is generated.

### AI chat

1. The user opens CyberKiwi Chat.
2. The user submits a question or follow-up.
3. The app sends the conversation to the configured OpenRouter-backed chat route.
4. The response is displayed in the chat modal.
5. Authentication, API availability, and configured model/key state determine whether the request can proceed.

### AI safety and limits

AI actions should remain behind authentication, use bounded inputs, show loading and failure states, and avoid treating generated text as authoritative security advice. Source links and original article context remain the system of record.

## 8. Settings workflow

Settings controls presentation and local behavior, including:

- Theme.
- Accent color.
- Layout column count.
- English interface language.
- Notification and breaking-story behavior.
- Sound and taskbar notification preferences where supported.
- AI configuration and account-related settings.
- Data export/import and reset options.

Reset restores the default CyberKiwi topics, feeds, settings, and local reading state. It is a destructive local action and should require confirmation.

## 9. Persistence and data boundaries

| Data | Current storage | Protected by sign-in? | Notes |
| --- | --- | --- | --- |
| Topics | Browser local storage | No account sync currently | Includes manual and AI-created topics |
| Active feeds | Browser local storage | No account sync currently | Includes custom feed additions |
| Bookmarks | Browser local storage | No account sync currently | Used by Saved view |
| Read/archive history | Browser local storage | No account sync currently | Opening a story marks it read |
| Settings | Browser local storage | No account sync currently | Theme, layout, notifications, etc. |
| Public headlines | API/server response | Public when enabled | No private actions without sign-in |
| Protected stories | Authenticated API response | Yes | Depends on session and server policy |
| AI requests | Server/API routes | Yes for protected features | Uses configured provider/model and limits |

This boundary is important: signing in protects access to private server-backed features, but it does not currently make local topics, bookmarks, or history available on another device.

## 10. Refresh, pagination, and failure workflow

### Refresh

- The user can use the refresh control, browser refresh, or mobile pull-to-refresh.
- Auto-refresh follows each topic’s configured interval where enabled.
- A refresh updates source health and topic stories.
- The alert strip does not auto-scroll; users navigate it manually.

### Pagination

- The initial story request is bounded.
- If another page is available, the app shows **Load more stories**.
- Loading another page appends stories while preserving the current filters and archive state.

### Failure states

1. The app preserves the last usable local state where possible.
2. The status footer reports whether stories are checking, updated, or require sign-in.
3. A source-specific failure is shown inside the affected topic/source view.
4. A global API failure shows a concise message and leaves retry available.
5. AI failures explain that the action could not be completed and leave the underlying story/topic intact.

## 11. Notifications and deep links

For breaking stories, CyberKiwi may:

1. Show an in-app toast.
2. Play an optional alert sound.
3. Send a browser/device notification when enabled.
4. Flash the Windows taskbar when supported.
5. Open the story reader when the user selects the notification.

Notification opens also mark the story as read/archived. Story deep links follow the same reader workflow when the story can be resolved.

## 12. Security and privacy workflow

The intended security boundary is:

- Public users receive only bounded public headlines.
- Protected story, source, bookmark, archive, AI, and account operations require authentication.
- Authentication uses session and CSRF protections provided by the server routes.
- API requests must honor validated CORS, rate limits, pagination limits, and strict read-only behavior for public reads.
- External feed content is untrusted input and must be sanitized before display or AI processing.
- Secrets such as `OPENROUTER_API_KEY` remain server-side and must be configured as deployment secrets, never exposed in client bundles.

Users should be able to understand what is local to their device, what is sent to the server, and what requires an account before they take an action.

## 13. End-to-end happy path

```text
Open CyberKiwi
  -> See English daily briefing and latest alerts
  -> Choose a headline
      -> Public visitor: sign-in gate
      -> Signed-in user: article reader
  -> Browse a topic
  -> Bookmark, archive, share, or read aloud
  -> Create topic manually or describe it to AI
  -> Save topic
  -> Topic appears under More topics on the briefing
  -> Refresh stories
  -> Continue reading, filtering, or managing sources
```

## 14. Product decisions still to make

These are the remaining workflow decisions that should be made before presenting the experience as fully cloud-based:

1. Should topics, bookmarks, feeds, and reading history sync to the signed-in account?
2. Should a newly created topic be promoted into the primary briefing automatically, or remain under More topics?
3. Should manual and AI topic creation remain separate, or become one **Create topic** flow with an “Use AI to help” option?
4. Should public visitors be allowed to open a read-only article reader, with only save and personalization actions gated?
5. Should source connections be selected per topic, per account, or globally for the dashboard?

