/**
 * Read-only API for persisted CyberKiwi content (mounted at /api/v1).
 *
 * - Clients can only read stored data. No endpoint fetches a URL or accepts one.
 * - Pagination is keyset-based on (sortAt desc, id desc), so pages are stable while new rows arrive.
 * - Public responses omit raw error messages; operator-only data needs ADMIN_TOKEN.
 */
import { Router, type Request, type Response } from 'express';
import { timingSafeEqual } from 'crypto';
import type { PrismaClient } from '../../generated/prisma/client';
import { nextAttemptDelayMinutes } from '../ingestion/contract';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
const MAX_ARTICLES_PER_STORY = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------
// Cursor and paging helpers
// ---------------------------------------------------------------------------

export interface Cursor {
  sortAt: Date;
  id: string;
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify({ t: c.sortAt.toISOString(), i: c.id }), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof parsed?.t !== 'string' || typeof parsed?.i !== 'string' || !UUID.test(parsed.i)) return null;
    const sortAt = new Date(parsed.t);
    if (Number.isNaN(sortAt.getTime())) return null;
    return { sortAt, id: parsed.i };
  } catch {
    return null;
  }
}

/** Keyset condition for "rows strictly after the cursor" in (sortAt desc, id desc) order. */
export function afterCursor(c: Cursor | null): object {
  if (!c) return {};
  return {
    OR: [{ sortAt: { lt: c.sortAt } }, { sortAt: c.sortAt, id: { lt: c.id } }],
  };
}

export type LimitParse = { ok: true; value: number } | { ok: false };

export function parseLimit(raw: unknown): LimitParse {
  if (raw === undefined) return { ok: true, value: DEFAULT_LIMIT };
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return { ok: false };
  const n = Number(raw);
  if (n < 1 || n > MAX_LIMIT) return { ok: false };
  return { ok: true, value: n };
}

/** Takes limit+1 rows, so the presence of an extra row tells us whether another page exists. */
export function pageOf<T extends { id: string; sortAt: Date }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ sortAt: last.sortAt, id: last.id }) : null,
  };
}

// ---------------------------------------------------------------------------
// Response shaping
// ---------------------------------------------------------------------------

type ArticleWithFeed = {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  author: string | null;
  imageUrl: string | null;
  publishedAt: Date | null;
  firstSeenAt: Date;
  sortAt: Date;
  feed: {
    id: string;
    title: string | null;
    category: string;
    source: { slug: string; name: string };
  };
};

export function articleView(a: ArticleWithFeed) {
  return {
    id: a.id,
    title: a.title,
    url: a.url,
    excerpt: a.excerpt,
    author: a.author,
    imageUrl: a.imageUrl,
    publishedAt: a.publishedAt,
    firstSeenAt: a.firstSeenAt,
    source: {
      feedId: a.feed.id,
      sourceSlug: a.feed.source.slug,
      name: a.feed.source.name,
      feedTitle: a.feed.title,
      category: a.feed.category,
    },
  };
}

const articleSelect = {
  id: true,
  title: true,
  url: true,
  excerpt: true,
  author: true,
  imageUrl: true,
  publishedAt: true,
  firstSeenAt: true,
  sortAt: true,
  feed: {
    select: {
      id: true,
      title: true,
      category: true,
      source: { select: { slug: true, name: true } },
    },
  },
} as const;

/** Health label derived from persisted state only. */
export function feedStatus(f: { lastAttemptAt: Date | null; consecutiveFailures: number }): 'never_fetched' | 'ok' | 'failing' {
  if (!f.lastAttemptAt) return 'never_fetched';
  return f.consecutiveFailures > 0 ? 'failing' : 'ok';
}

/** The public part of lastError is the stable code, never the raw message. */
export function publicErrorCode(lastError: string | null): string | null {
  if (!lastError) return null;
  return lastError.split(':')[0].slice(0, 40) || null;
}

function tokenMatches(presented: string | undefined, expected: string): boolean {
  if (!presented) return false;
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export interface ReadApiOptions {
  /** Enables /ingestion/runs when set. Unset means the operator endpoint does not exist. */
  adminToken?: string;
}

export function createReadApi(db: PrismaClient, options: ReadApiOptions = {}): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, max-age=30');
    next();
  });

  const fail = (res: Response, err: unknown) => {
    console.error('[read-api] database error:', (err as Error).message);
    res.status(503).json({ success: false, error: 'store_unavailable' });
  };

  // GET /stories?limit=&cursor=  (story-first, newest first)
  router.get('/stories', async (req: Request, res: Response) => {
    const limit = parseLimit(req.query.limit);
    if (!limit.ok) return res.status(400).json({ success: false, error: 'invalid_limit' });
    let cursor: Cursor | null = null;
    if (req.query.cursor !== undefined) {
      cursor = decodeCursor(String(req.query.cursor));
      if (!cursor) return res.status(400).json({ success: false, error: 'invalid_cursor' });
    }
    try {
      const rows = await db.story.findMany({
        where: afterCursor(cursor) as any,
        orderBy: [{ sortAt: 'desc' }, { id: 'desc' }],
        take: limit.value + 1,
        select: {
          id: true,
          title: true,
          summary: true,
          articleCount: true,
          firstPublishedAt: true,
          lastPublishedAt: true,
          sortAt: true,
          articles: {
            take: MAX_ARTICLES_PER_STORY,
            orderBy: { article: { sortAt: 'desc' } },
            select: { article: { select: articleSelect } },
          },
        },
      });
      const page = pageOf(rows, limit.value);
      res.json({
        success: true,
        items: page.items.map((s) => {
          const articles = s.articles.map((l) => articleView(l.article as ArticleWithFeed));
          const sources = [...new Map(articles.map((a) => [a.source.feedId, a.source])).values()];
          return {
            id: s.id,
            title: s.title,
            summary: s.summary,
            articleCount: s.articleCount,
            firstPublishedAt: s.firstPublishedAt,
            lastPublishedAt: s.lastPublishedAt,
            sources,
            articles,
            articlesTruncated: s.articleCount > articles.length,
          };
        }),
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      fail(res, err);
    }
  });

  // GET /stories/:id  (one story with its articles, newest first)
  router.get('/stories/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) return res.status(400).json({ success: false, error: 'invalid_id' });
    try {
      const s = await db.story.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          summary: true,
          articleCount: true,
          firstPublishedAt: true,
          lastPublishedAt: true,
          articles: {
            take: 100,
            orderBy: { article: { sortAt: 'desc' } },
            select: { article: { select: articleSelect } },
          },
        },
      });
      if (!s) return res.status(404).json({ success: false, error: 'not_found' });
      const articles = s.articles.map((l) => articleView(l.article as ArticleWithFeed));
      res.json({
        success: true,
        story: {
          id: s.id,
          title: s.title,
          summary: s.summary,
          articleCount: s.articleCount,
          firstPublishedAt: s.firstPublishedAt,
          lastPublishedAt: s.lastPublishedAt,
          articles,
          articlesTruncated: s.articleCount > articles.length,
        },
      });
    } catch (err) {
      fail(res, err);
    }
  });

  // GET /articles?feedId=&limit=&cursor=  (newest first)
  router.get('/articles', async (req: Request, res: Response) => {
    const limit = parseLimit(req.query.limit);
    if (!limit.ok) return res.status(400).json({ success: false, error: 'invalid_limit' });
    let cursor: Cursor | null = null;
    if (req.query.cursor !== undefined) {
      cursor = decodeCursor(String(req.query.cursor));
      if (!cursor) return res.status(400).json({ success: false, error: 'invalid_cursor' });
    }
    const feedId = req.query.feedId;
    if (feedId !== undefined && (typeof feedId !== 'string' || !UUID.test(feedId))) {
      return res.status(400).json({ success: false, error: 'invalid_feed_id' });
    }
    try {
      const rows = await db.article.findMany({
        where: { ...(feedId ? { feedId: feedId as string } : {}), ...afterCursor(cursor) } as any,
        orderBy: [{ sortAt: 'desc' }, { id: 'desc' }],
        take: limit.value + 1,
        select: articleSelect,
      });
      const page = pageOf(rows, limit.value);
      res.json({
        success: true,
        items: page.items.map((a) => articleView(a as ArticleWithFeed)),
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      fail(res, err);
    }
  });

  // GET /feeds/health  (persisted fetch state; public view has codes only)
  router.get('/feeds/health', async (_req: Request, res: Response) => {
    try {
      const feeds = await db.feed.findMany({
        where: { active: true },
        orderBy: [{ consecutiveFailures: 'desc' }, { url: 'asc' }],
        select: {
          id: true,
          url: true,
          title: true,
          category: true,
          fetchIntervalMinutes: true,
          lastAttemptAt: true,
          lastSuccessAt: true,
          lastFailureAt: true,
          lastError: true,
          consecutiveFailures: true,
          source: { select: { slug: true, name: true } },
        },
      });
      const counts = { total: feeds.length, ok: 0, failing: 0, never_fetched: 0 };
      const items = feeds.map((f) => {
        const status = feedStatus(f);
        counts[status]++;
        return {
          feedId: f.id,
          sourceSlug: f.source.slug,
          sourceName: f.source.name,
          feedTitle: f.title,
          category: f.category,
          status,
          consecutiveFailures: f.consecutiveFailures,
          lastAttemptAt: f.lastAttemptAt,
          lastSuccessAt: f.lastSuccessAt,
          lastFailureAt: f.lastFailureAt,
          lastErrorCode: publicErrorCode(f.lastError),
          nextAttemptAt:
            f.lastAttemptAt && f.consecutiveFailures > 0
              ? new Date(
                  f.lastAttemptAt.getTime() +
                    nextAttemptDelayMinutes(f.fetchIntervalMinutes, f.consecutiveFailures) * 60_000
                )
              : null,
        };
      });
      res.json({ success: true, counts, items });
    } catch (err) {
      fail(res, err);
    }
  });

  // GET /ingestion/runs  (operator only; disabled unless ADMIN_TOKEN is configured)
  router.get('/ingestion/runs', async (req: Request, res: Response) => {
    if (!options.adminToken) return res.status(404).json({ success: false, error: 'not_found' });
    const presented = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    if (!tokenMatches(presented, options.adminToken)) {
      return res.status(401).json({ success: false, error: 'unauthorized' });
    }
    const limit = parseLimit(req.query.limit);
    if (!limit.ok) return res.status(400).json({ success: false, error: 'invalid_limit' });
    const feedId = req.query.feedId;
    if (feedId !== undefined && (typeof feedId !== 'string' || !UUID.test(feedId))) {
      return res.status(400).json({ success: false, error: 'invalid_feed_id' });
    }
    const status = req.query.status;
    const allowed = ['RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED', 'SKIPPED'];
    if (status !== undefined && (typeof status !== 'string' || !allowed.includes(status))) {
      return res.status(400).json({ success: false, error: 'invalid_status' });
    }
    try {
      const runs = await db.ingestionRun.findMany({
        where: {
          ...(feedId ? { feedId: feedId as string } : {}),
          ...(status ? { status: status as any } : {}),
        },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: limit.value,
        select: {
          id: true,
          feedId: true,
          trigger: true,
          status: true,
          startedAt: true,
          finishedAt: true,
          durationMs: true,
          httpStatus: true,
          itemsSeen: true,
          itemsNew: true,
          itemsUpdated: true,
          errorCode: true,
          errorMessage: true,
        },
      });
      res.json({ success: true, items: runs });
    } catch (err) {
      fail(res, err);
    }
  });

  return router;
}
