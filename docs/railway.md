# Railway deployment

The application has three runtime responsibilities: the HTTP server, feed ingestion, and enrichment. They must not be collapsed into the web process. The checked-in [`railway.toml`](../railway.toml) configures the HTTP service; the worker services use the same repository and database with different start commands.

## Web/API service

The production web service currently tracks the `security-hardening-2026-11` branch and keeps the repository root as its root directory. Railway uses `railway.toml` to:

- generate Prisma and build the web, briefing, server, and worker artifacts;
- apply committed migrations before startup;
- run `npm run start`; and
- wait for `/health` before routing traffic.

Set these variables on the service:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Reference the Railway PostgreSQL service's connection URL. |
| `ALLOWED_ORIGIN` | The exact HTTPS origin that serves the client, with no trailing slash. |
| `VITE_CYBERKIWI_API_BASE_URL` | The public HTTPS origin of this API service; it is embedded into client builds. |
| `PUBLIC_BRIEFING_DEPLOYMENT` | `false` only for the protected practitioner/API deployment. |
| `ENABLE_RAW_READ_API` | `true` only after the raw-read deployment gates are accepted. |

Do not put database credentials or API keys in the repository. Run the catalog seed once after the database is available:

```bash
railway run npm run db:seed
```

The public approved briefing is a separate static deployment. It must not be pointed at the raw ingestion API; publish only approved records from `content/published`.

## Ingestion cron service

Create a second service from the same branch and set:

- Build command: `npm run db:generate && npm run build:workers`
- Start command: `npm run worker:ingest:once`
- Cron schedule: `*/5 * * * *`
- `DATABASE_URL`: the same Railway PostgreSQL reference

The command exits after one pass. Railway cron jobs require that behavior, and the worker's feed interval/backoff rules decide which feeds are due.

## Enrichment cron service

Create a third service with the same build command and variables, then set:

- Start command: `npm run worker:enrich:once`
- Cron schedule: `*/5 * * * *`

This processes article enrichment and performs the daily KEV/EPSS catalog sync when due. The enrichment path also evaluates breaking alerts after CVE links have been written.

## Push worker

If push notifications are enabled, create a fourth long-running service with:

- Build command: `npm run db:generate && npm run build:workers`
- Start command: `npm run start:push`
- `DATABASE_URL` and the required FCM/APNs variables

The push service is intentionally separate from ingestion and enrichment. It can also use `npm run worker:push:once` on a `*/5 * * * *` cron schedule when a five-minute delivery delay is acceptable.

## Freshness checks

After deployment, verify:

1. `GET /health` returns `200` from the web service.
2. The ingestion cron logs a cycle every five minutes and reports successful feeds.
3. The enrichment cron drains its queue rather than accumulating pending jobs.
4. The API's feed-health view shows recent `lastAttemptAt` and `lastSuccessAt` values.
5. A newly ingested article appears through the API after the next client refresh.

CI validates the build and tests; it does not run production ingestion or deploy Railway services.

## Current deployment handoff

- Railway project: `Cyberkiwi`; production environment is active.
- Web service: `cyberkiwi`; automatic deploys are enabled and `Wait for CI` is enabled.
- The previous web deployment for `8361acc` was skipped because the GitHub CI check suite rejected unpinned actions.
- GitHub Actions policy has since been updated to allow external actions while requiring full-length commit-SHA pins. The six resolvable workflow references were pinned in commit `3031a35`; the current branch tip is `9d02caa`, which also contains the Crawlee persistence work and the authenticated-read warning fix.
- The PostgreSQL Crawlee integration job passed, but the separate lint/test/build job still fails the pre-existing AI-access quota assertion. Do not mark the redeployment healthy until the required checks pass, Railway creates a deployment for `9d02caa`, `/health` returns `200`, and the worker freshness checks are observed.
- Railway's `Wait for CI` setting should remain enabled during this verification. It prevents a build from becoming live while the required checks are failing.
