/**
 * Feed fetch and parse for the ingestion worker.
 *
 * All network access goes through safeFetchText in server/netSafety.ts. Do not
 * add a second fetch implementation here: the SSRF, redirect and size protections
 * live only in that shared path.
 */
import Parser from 'rss-parser';
import { safeFetchText } from '../netSafety';
import type { RawFeedItem } from './contract';
import { feedPolicyFor, feedTooLargeMessage } from './catalogPolicy';

export const FEED_FETCH_TIMEOUT_MS = 8000;
export { DEFAULT_FEED_MAX_BYTES as FEED_MAX_BYTES } from './catalogPolicy';

export type FeedFetchResult =
  | { kind: 'not_modified'; httpStatus: 304 }
  | { kind: 'ok'; httpStatus: number; body: string; etag: string | null; lastModified: string | null };

export interface ConditionalHeaders {
  etag?: string | null;
  lastModified?: string | null;
}

/** Conditional GET. Throws on SSRF violations, timeouts, oversize bodies and non-2xx responses. */
export async function fetchFeedXml(url: string, conditional: ConditionalHeaders = {}): Promise<FeedFetchResult> {
  const headers: Record<string, string> = {
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
  };
  if (conditional.etag) headers['If-None-Match'] = conditional.etag;
  if (conditional.lastModified) headers['If-Modified-Since'] = conditional.lastModified;

  // The size limit comes only from the trusted catalog policy, never from the request.
  const policy = feedPolicyFor(url);
  let response;
  try {
    response = await safeFetchText(url, {
      headers,
      maxBytes: policy.maxBytes,
      timeoutMs: FEED_FETCH_TIMEOUT_MS,
    });
  } catch (err) {
    if (/size limit/i.test((err as Error).message)) {
      throw Object.assign(new Error(feedTooLargeMessage(policy)), { errorCode: 'TOO_LARGE' });
    }
    throw err;
  }

  if (response.status === 304) return { kind: 'not_modified', httpStatus: 304 };
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { httpStatus: response.status });
  return {
    kind: 'ok',
    httpStatus: response.status,
    body: response.text,
    etag: response.etag ?? null,
    lastModified: response.lastModified ?? null,
  };
}

const parser = new Parser({
  timeout: FEED_FETCH_TIMEOUT_MS,
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail', { keepArray: true }],
      ['enclosure', 'enclosure', { keepArray: true }],
    ],
  },
});

/** Parses RSS or Atom XML into raw items. Throws on malformed documents. */
export async function parseFeedXml(xml: string): Promise<{ title: string | null; items: RawFeedItem[] }> {
  const feed = await parser.parseString(xml.trim().replace(/^﻿/, ''));
  const items: RawFeedItem[] = (feed.items ?? []).map((item: any) => ({
    guid: item.guid ?? item.id,
    link: item.link,
    title: item.title,
    contentSnippet: item.contentSnippet,
    summary: item.summary,
    description: item.content,
    creator: item.creator ?? item.author,
    isoDate: item.isoDate,
    pubDate: item.pubDate,
    imageUrl: imageFrom(item),
  }));
  return { title: feed.title ?? null, items };
}

function imageFrom(item: any): string | undefined {
  const media = Array.isArray(item.mediaContent) ? item.mediaContent : [];
  const thumb = Array.isArray(item.mediaThumbnail) ? item.mediaThumbnail : [];
  const enclosure = Array.isArray(item.enclosure) ? item.enclosure : item.enclosure ? [item.enclosure] : [];
  const candidates = [...media, ...thumb, ...enclosure]
    .map((m: any) => m?.$?.url ?? m?.url)
    .filter((u: unknown): u is string => typeof u === 'string');
  return candidates[0];
}
