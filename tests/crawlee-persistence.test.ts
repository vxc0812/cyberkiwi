import assert from 'node:assert/strict';
import test from 'node:test';
import { CRAWL_MAX_BACKOFF_MS, classifyCrawlFailure, crawlBackoffMs } from '../server/crawling/persistence';

test('crawl backoff is exponential and capped', () => {
  assert.equal(crawlBackoffMs(1), 60_000);
  assert.equal(crawlBackoffMs(2), 120_000);
  assert.equal(crawlBackoffMs(20), CRAWL_MAX_BACKOFF_MS);
  assert.equal(crawlBackoffMs(0), 60_000);
});

test('crawl failures normalize to stable codes', () => {
  assert.equal(classifyCrawlFailure({ httpStatus: 429 }), 'HTTP_429');
  assert.equal(classifyCrawlFailure(new Error('redirect crossed approved host')), 'REDIRECT');
  assert.equal(classifyCrawlFailure(new Error('private host is not allowed')), 'BLOCKED');
  assert.equal(classifyCrawlFailure(Object.assign(new Error('socket reset'), { code: 'ECONNRESET' })), 'NETWORK');
  assert.equal(classifyCrawlFailure(new Error('parser selector missing')), 'PARSE_ERROR');
});
