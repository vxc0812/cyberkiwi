/**
 * Public API contract for /api/v1. This file is type-only and is shared with the client.
 * Changing a field is a contract change: update docs/ingestion-contract.md and the client mapper.
 */

export const API_VERSION = 1;

/** Stable error codes. Clients branch on `code`, never on `message`. */
export type ApiErrorCode =
  | 'invalid_limit'
  | 'invalid_cursor'
  | 'invalid_id'
  | 'invalid_feed_id'
  | 'invalid_status'
  | 'not_found'
  | 'unauthorized'
  | 'store_unavailable';

export interface ApiErrorEnvelope {
  success: false;
  error: { code: ApiErrorCode; message: string };
}

export interface SourceRef {
  feedId: string;
  sourceSlug: string;
  name: string;
  feedTitle: string | null;
  category: string;
}

export interface ArticleRef {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  author: string | null;
  imageUrl: string | null;
  publishedAt: string | null;
  firstSeenAt: string;
  source: SourceRef;
}

export interface StoryItem {
  id: string;
  title: string;
  summary: string | null;
  articleCount: number;
  firstPublishedAt: string | null;
  lastPublishedAt: string | null;
  /** Distinct sources among the articles included in this response. */
  sources: SourceRef[];
  /** Newest first. Up to 10 in a list response, up to 100 in a detail response. */
  articles: ArticleRef[];
  /** True when articleCount is larger than articles.length. */
  articlesTruncated: boolean;
}

export interface StoriesPage {
  success: true;
  items: StoryItem[];
  /** Pass as ?cursor= to fetch the next page. Null on the last page. */
  nextCursor: string | null;
  hasMore: boolean;
}

export interface StoryDetail {
  success: true;
  story: StoryItem;
}

export interface ArticlesPage {
  success: true;
  items: ArticleRef[];
  nextCursor: string | null;
  hasMore: boolean;
}

export type FeedHealthStatus = 'never_fetched' | 'ok' | 'failing';

export interface FeedHealthItem {
  feedId: string;
  sourceSlug: string;
  sourceName: string;
  feedTitle: string | null;
  category: string;
  status: FeedHealthStatus;
  consecutiveFailures: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  /** Stable code only (for example HTTP_404). Raw messages are never public. */
  lastErrorCode: string | null;
  nextAttemptAt: string | null;
}

export interface FeedHealthPage {
  success: true;
  counts: { total: number; ok: number; failing: number; never_fetched: number };
  items: FeedHealthItem[];
}

export type ApiResponse<T> = T | ApiErrorEnvelope;

export const PAGE_LIMITS = { default: 20, max: 50 } as const;
