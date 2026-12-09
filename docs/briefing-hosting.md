# Public briefing hosting

Status: decided for the pilot. The static host vendor is an operator choice still to be made.

## Decision

The public briefing is served as static files from `dist/briefing`, on its own host. It is not served by the Express server (`server.cjs`). Published records must eventually include the shared evidence-chain state; the static host must never expose raw artifacts, private verification notes, or unapproved source material.

The Express server is the practitioner application's backend. Its SPA fallback answers unknown paths with HTML, so `/stories/<slug>` would return the app shell instead of a 404. Its fetch endpoints, including `/api/rss` and `/api/article/extract`, are open to the public and are not part of the briefing. Keep that server off any public host for the briefing.

## Host requirements

- Serve `dist/briefing` as the site root. Pages are plain HTML with relative paths, so the site works at a domain root or in its own folder.
- Return the real `404.html` for unknown paths, with HTTP status 404. Do not configure a single-page-app fallback to `index.html`.
- Serve over HTTPS only.
- Send no server-side API routes. The static host should answer only files that exist in the build output.
- Prefer a `Content-Security-Policy` response header that matches the `<meta>` policy in each page. Every page already sets the meta policy.
- Redeploy only from a successful build. Keep the previous deployment live when a build fails, as `scripts/build-briefing.ts` does locally.

## What the build produces

`npm run build` runs `content:check`, the Vite build, then `briefing:build`, then the server bundle. The briefing step writes `dist/briefing`. Validation runs before any file is written, so an invalid approved record stops the build.

## Verification

`scripts/check-briefing-exposure.mjs` checks both sides:

- **Static output:** the briefing has no references to `/api/`, no scripts, and a noindex 404 page. Unknown slugs and the raw story routes return 404.
- **Express bundle (production):** `/api/v1/public/headlines` may serve the bounded anonymous headline list used by the dashboard; `/api/v1/stories`, `/api/v1/stories/:id`, and `/api/v1/articles` remain private. The enrichment stats route requires an admin session.

CI runs this check after the build. See `.github/workflows/briefing.yml`.

## Gates before the Express backend is public

The static briefing does not expose the Express routes, so the pilot can proceed without these. They are hard gates: none may be skipped if the Express backend is deployed on a public host.

- **AI quota retention (accepted for the static pilot only).** Before the Express backend is public, add a retention job for `AiQuotaUsage` rows and confirm that provider-side AI requests are limited to the approved OpenRouter integration.
- **Re-scan.** The security scan must cover the revision being deployed, with its findings resolved or accepted in writing.
- **Database integration suites.** `npm run test:db` must pass on that revision in CI.
