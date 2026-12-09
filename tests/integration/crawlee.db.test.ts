/**
 * Integration tests for the durable Crawlee job and attempt records.
 *
 * Run with: npm run test:db
 * Safety: the suite only deletes its own CrawlJob/CrawlAttempt rows and uses a source slug scoped to this test.
 */
import assert from 'node:assert/strict';
import { createPrisma, databaseUrl } from '../../server/db/client';
import {
  claimDueCrawlJobs,
  createCrawlJob,
  markCrawlAttemptBlocked,
  markCrawlAttemptFailed,
  markCrawlAttemptSucceeded,
  startCrawlAttempt,
} from '../../server/crawling/persistence';

const url = databaseUrl();
const dbName = new URL(url).pathname.replace(/^\//, '');
if (!dbName.endsWith('_test')) {
  console.error(`Refusing to run: database "${dbName}" does not end in "_test". Set TEST_DATABASE_URL.`);
  process.exit(1);
}

const db = createPrisma(url);
let failures = 0;

async function check(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err: any) {
    failures++;
    console.log(`❌ [FAIL] ${name}: ${err?.message ?? err}`);
  }
}

async function main(): Promise<void> {
  await db.crawlAttempt.deleteMany();
  await db.crawlJob.deleteMany();
  const source = await db.source.create({
    data: { slug: `crawl-test-${Date.now()}`, name: 'Crawlee test source', category: 'vendor-advisories' },
  });
  const now = new Date('2026-12-09T18:00:00.000Z');

  await check('persistence: retries preserve permission snapshot and finish successfully', async () => {
    const job = await createCrawlJob(db, {
      sourceId: source.id,
      targetUrl: 'https://msrc-blog.microsoft.com/2026/12/advisory',
      mode: 'ARTICLE_RESOLUTION',
      maxAttempts: 2,
      permissionSnapshot: { registerId: 'msrc-test', collect: true, store: false, display: false },
    }, now);

    const firstClaim = await claimDueCrawlJobs(db, 10, now);
    assert.equal(firstClaim.length, 1);
    assert.equal(firstClaim[0].id, job.id);
    assert.equal(firstClaim[0].attemptCount, 1);
    await startCrawlAttempt(db, firstClaim[0], 'msrc-parser-v1', now);

    const retry = await markCrawlAttemptFailed(
      db,
      { ...firstClaim[0], maxAttempts: job.maxAttempts },
      { errorCode: 'TIMEOUT', responseStatus: 504, retentionDecision: 'not_stored' },
      now
    );
    assert.equal(retry, 'retry');
    assert.equal((await db.crawlJob.findUniqueOrThrow({ where: { id: job.id } })).state, 'QUEUED');
    assert.equal((await db.crawlAttempt.findUniqueOrThrow({ where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: 1 } } })).state, 'FAILED');

    const secondClaim = await claimDueCrawlJobs(db, 10, new Date(now.getTime() + 60_000));
    assert.equal(secondClaim.length, 1);
    assert.equal(secondClaim[0].attemptCount, 2);
    await startCrawlAttempt(db, secondClaim[0], 'msrc-parser-v1', new Date(now.getTime() + 60_000));
    await markCrawlAttemptSucceeded(
      db,
      secondClaim[0],
      { responseStatus: 200, finalUrl: 'https://msrc-blog.microsoft.com/2026/12/advisory', contentHash: 'sha256:test', bytesRead: 321, retentionDecision: 'pointer_only' },
      new Date(now.getTime() + 61_000)
    );

    const stored = await db.crawlJob.findUniqueOrThrow({ where: { id: job.id }, include: { attempts: { orderBy: { attemptNumber: 'asc' } } } });
    assert.equal(stored.state, 'SUCCEEDED');
    assert.deepEqual(stored.permissionSnapshot, { registerId: 'msrc-test', collect: true, store: false, display: false });
    assert.deepEqual(stored.attempts.map((a) => a.state), ['FAILED', 'SUCCEEDED']);
    assert.equal(stored.attempts[1].contentHash, 'sha256:test');
  });

  await check('persistence: blocked attempts are terminal and do not retry', async () => {
    const job = await createCrawlJob(db, {
      sourceId: source.id,
      targetUrl: 'https://unapproved.example/advisory',
      mode: 'ADVISORY_INDEX',
      permissionSnapshot: { registerId: 'missing', collect: false },
    }, now);
    const [claimed] = await claimDueCrawlJobs(db, 10, now);
    assert.equal(claimed.id, job.id);
    await startCrawlAttempt(db, claimed, 'index-v1', now);
    await markCrawlAttemptBlocked(db, claimed, { errorCode: 'BLOCKED', retentionDecision: 'discarded' }, now);

    const stored = await db.crawlJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(stored.state, 'BLOCKED');
    assert.equal(stored.lastErrorCode, 'BLOCKED');
    assert.equal((await claimDueCrawlJobs(db, 10, new Date(now.getTime() + 60_000))).some((x) => x.id === job.id), false);
  });

  await db.$disconnect();
  if (failures > 0) {
    console.log(`\n${failures} Crawlee persistence check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('\nAll Crawlee persistence checks passed.');
  }
}

main().catch(async (err) => {
  console.error(err);
  await db.$disconnect();
  process.exitCode = 1;
});
