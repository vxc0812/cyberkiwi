/**
 * Durable state transitions for the bounded Crawlee lane.
 *
 * This module records queue ownership and observable attempts only. It does not
 * fetch URLs, decide source permissions, or write evidence artifacts.
 */
import { Prisma, type PrismaClient } from '../../generated/prisma/client';

export const DEFAULT_CRAWL_MAX_ATTEMPTS = 3;
export const CRAWL_BASE_BACKOFF_MS = 60_000;
export const CRAWL_MAX_BACKOFF_MS = 6 * 60 * 60 * 1000;
export const CRAWL_STALE_RUNNING_MS = 10 * 60 * 1000;

export type CrawlMode = 'ARTICLE_RESOLUTION' | 'ADVISORY_INDEX' | 'SITEMAP' | 'DYNAMIC_ADVISORY';

export interface CreateCrawlJobInput {
  sourceId: string;
  articleId?: string | null;
  targetUrl: string;
  mode: CrawlMode;
  priority?: number;
  depth?: number;
  maxAttempts?: number;
  permissionSnapshot: Prisma.InputJsonValue;
  nextAttemptAt?: Date;
}

export interface ClaimedCrawlJob {
  id: string;
  sourceId: string;
  articleId: string | null;
  targetUrl: string;
  mode: CrawlMode;
  attemptCount: number;
}

export function crawlBackoffMs(attemptCount: number): number {
  const exponent = Math.min(Math.max(attemptCount, 1) - 1, 20);
  return Math.min(CRAWL_BASE_BACKOFF_MS * 2 ** exponent, CRAWL_MAX_BACKOFF_MS);
}

/** Maps an arbitrary failure to a stable, low-cardinality crawl error code. */
export function classifyCrawlFailure(error: unknown): string {
  const value = error as { code?: string; name?: string; message?: string; httpStatus?: number };
  const message = String(value?.message ?? error ?? 'unknown error');
  if (typeof value?.httpStatus === 'number') return `HTTP_${value.httpStatus}`;
  if (/private|reserved|loopback|metadata|not allowed|credential|proxy|tls/i.test(message)) return 'BLOCKED';
  if (/timeout|timed out|ETIMEDOUT|aborted/i.test(message)) return 'TIMEOUT';
  if (/size limit|too large|bytes/i.test(message)) return 'TOO_LARGE';
  if (/redirect/i.test(message)) return 'REDIRECT';
  if (value?.code === 'ENOTFOUND' || value?.code === 'ECONNREFUSED' || value?.code === 'ECONNRESET') return 'NETWORK';
  if (value?.name === 'ParseError' || /html|parse|selector|extract/i.test(message)) return 'PARSE_ERROR';
  return 'FETCH_ERROR';
}

export async function createCrawlJob(
  db: Pick<PrismaClient, 'crawlJob'>,
  input: CreateCrawlJobInput,
  now: Date = new Date()
) {
  return db.crawlJob.create({
    data: {
      sourceId: input.sourceId,
      articleId: input.articleId ?? null,
      targetUrl: input.targetUrl,
      mode: input.mode,
      priority: input.priority ?? 0,
      depth: input.depth ?? 0,
      maxAttempts: input.maxAttempts ?? DEFAULT_CRAWL_MAX_ATTEMPTS,
      permissionSnapshot: input.permissionSnapshot,
      nextAttemptAt: input.nextAttemptAt ?? now,
    },
  });
}

/** Atomically claims due jobs and recovers jobs left RUNNING by a dead worker. */
export async function claimDueCrawlJobs(
  db: Pick<PrismaClient, '$queryRaw'>,
  limit: number,
  now: Date = new Date()
): Promise<ClaimedCrawlJob[]> {
  const boundedLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const staleBefore = new Date(now.getTime() - CRAWL_STALE_RUNNING_MS);
  return db.$queryRaw<ClaimedCrawlJob[]>`
    UPDATE "CrawlJob"
       SET "state" = 'RUNNING',
           "attemptCount" = "attemptCount" + 1,
           "startedAt" = COALESCE("startedAt", ${now}),
           "updatedAt" = ${now}
     WHERE "id" IN (
       SELECT "id" FROM "CrawlJob"
        WHERE ("state" = 'QUEUED' AND "nextAttemptAt" <= ${now} AND "attemptCount" < "maxAttempts")
           OR ("state" = 'RUNNING' AND "updatedAt" < ${staleBefore} AND "attemptCount" < "maxAttempts")
        ORDER BY "priority" DESC, "nextAttemptAt" ASC, "createdAt" ASC
        LIMIT ${boundedLimit}
        FOR UPDATE SKIP LOCKED
     )
    RETURNING "id", "sourceId", "articleId", "targetUrl", "mode", "attemptCount"`;
}

export async function startCrawlAttempt(
  db: Pick<PrismaClient, 'crawlAttempt'>,
  job: Pick<ClaimedCrawlJob, 'id' | 'attemptCount'>,
  parserVersion?: string,
  now: Date = new Date()
) {
  return db.crawlAttempt.create({
    data: {
      jobId: job.id,
      attemptNumber: job.attemptCount,
      startedAt: now,
      parserVersion: parserVersion ?? null,
    },
  });
}

export async function markCrawlAttemptSucceeded(
  db: PrismaClient,
  job: Pick<ClaimedCrawlJob, 'id' | 'attemptCount'>,
  result: { responseStatus?: number; finalUrl?: string; parserVersion?: string; contentHash?: string; bytesRead?: number; retentionDecision?: string },
  now: Date = new Date()
): Promise<void> {
  await db.$transaction([
    db.crawlAttempt.update({
      where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attemptCount } },
      data: { state: 'SUCCEEDED', finishedAt: now, ...result },
    }),
    db.crawlJob.update({
      where: { id: job.id },
      data: { state: 'SUCCEEDED', completedAt: now, lastErrorCode: null, updatedAt: now },
    }),
  ]);
}

export async function markCrawlAttemptFailed(
  db: PrismaClient,
  job: Pick<ClaimedCrawlJob, 'id' | 'attemptCount'> & { maxAttempts: number },
  result: { errorCode?: string; responseStatus?: number; finalUrl?: string; parserVersion?: string; contentHash?: string; bytesRead?: number; retentionDecision?: string },
  now: Date = new Date()
): Promise<'retry' | 'failed'> {
  const final = job.attemptCount >= job.maxAttempts;
  const errorCode = (result.errorCode ?? 'FETCH_ERROR').slice(0, 80);
  await db.$transaction([
    db.crawlAttempt.update({
      where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attemptCount } },
      data: { state: 'FAILED', finishedAt: now, ...result, errorCode },
    }),
    db.crawlJob.update({
      where: { id: job.id },
      data: {
        state: final ? 'FAILED' : 'QUEUED',
        nextAttemptAt: final ? undefined : new Date(now.getTime() + crawlBackoffMs(job.attemptCount)),
        completedAt: final ? now : null,
        lastErrorCode: errorCode,
        updatedAt: now,
      },
    }),
  ]);
  return final ? 'failed' : 'retry';
}

export async function markCrawlAttemptBlocked(
  db: PrismaClient,
  job: Pick<ClaimedCrawlJob, 'id' | 'attemptCount'>,
  result: { errorCode?: string; finalUrl?: string; parserVersion?: string; retentionDecision?: string },
  now: Date = new Date()
): Promise<void> {
  await db.$transaction([
    db.crawlAttempt.update({
      where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attemptCount } },
      data: { state: 'BLOCKED', finishedAt: now, ...result, errorCode: (result.errorCode ?? 'BLOCKED').slice(0, 80) },
    }),
    db.crawlJob.update({
      where: { id: job.id },
      data: { state: 'BLOCKED', completedAt: now, lastErrorCode: (result.errorCode ?? 'BLOCKED').slice(0, 80), updatedAt: now },
    }),
  ]);
}
