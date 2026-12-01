/**
 * End-to-end breaking-alert path on PostgreSQL:
 *   operator grant (register-checked) → ingestion (no push yet) → enrichment links a known-exploited CVE
 *   → the CVE job queues one push per wanting device.
 * The first-seen article is the important case: it is enriched after ingestion, so it must still alert.
 */
import assert from 'node:assert/strict';
import { createPrisma, databaseUrl } from '../../server/db/client';
import type { RawFeedItem } from '../../server/ingestion/contract';
import { ingestFeed } from '../../server/ingestion/worker';
import { listActiveFeeds, upsertFeed, upsertSource } from '../../server/repositories/ingestion';
import { runEnrichmentBatch, PROVIDER_CVE } from '../../server/enrichment/providers';
import { setFeedTrust } from '../../server/feeds/trust';
import type { SourceRegister } from '../../server/publishing/published';

const url = databaseUrl();
const dbName = new URL(url).pathname.replace(/^\//, '');
if (!dbName.endsWith('_test')) {
  console.error(`Refusing to run: database "${dbName}" does not end in "_test".`);
  process.exit(1);
}

const db = createPrisma(url);
const NOW = new Date();
let failures = 0;

async function check(name: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err: any) {
    failures++;
    console.log(`❌ [FAIL] ${name}: ${err?.message ?? err}`);
  }
}

async function resetDatabase(): Promise<void> {
  await db.$executeRawUnsafe(
    'TRUNCATE "PushJob", "EnrichmentJob", "ArticleCve", "Cve", "FeedTrustChange", "Device", "Session", "User", "IngestionRun", "StoryArticle", "Story", "Article", "Feed", "Source" RESTART IDENTITY CASCADE'
  );
}

/** Register with one approved source for breaking alerts. Only the entry that matches the feed's slug is needed. */
function register(sourceId: string, approvedUses: string[] = ['public-display', 'breaking-alerts']): SourceRegister {
  return {
    schemaVersion: 1,
    sources: [
      {
        id: sourceId,
        publisher: 'Breaking Test Office',
        officialUrl: 'https://breaking.test',
        status: 'approved',
        approvedUses,
        evidenceUrl: 'https://breaking.test/terms',
        approvedAt: '2026-11-01T00:00:00Z',
        reviewAt: '2026-12-01T00:00:00Z',
        expiresAt: null,
      },
    ],
  };
}

async function device(name: string, token: string) {
  const user = await db.user.create({ data: { email: `${name}@breaking.test`, passwordHash: 'x' } });
  return db.device.create({
    data: { userId: user.id, platform: 'IOS', pushToken: token, appVersion: '1.0.0', notificationPrefs: { breaking: true, categories: [] } },
    select: { id: true },
  });
}

/** Creates a feed for the source (untrusted by default) and runs one ingestion pass, network stubbed out. */
async function ingestItems(sourceSlug: string, feedUrl: string, items: RawFeedItem[]): Promise<string> {
  const sourceId = await upsertSource(db, { slug: sourceSlug, name: 'Src', category: 'news' });
  const feedId = await upsertFeed(db, { sourceId, url: feedUrl, category: 'news', title: 'F' });
  const feed = (await listActiveFeeds(db)).find((f) => f.id === feedId)!;
  const result = await ingestFeed(
    {
      db,
      fetchFeed: async () => ({ kind: 'ok', httpStatus: 200, body: '<rss/>', etag: null, lastModified: null }),
      parseFeed: async () => ({ title: 'F', items }),
      now: () => NOW,
    } as any,
    feed
  );
  if (result.status !== 'SUCCEEDED') throw new Error(`ingestion did not succeed: ${result.status}`);
  return feedId;
}

async function main(): Promise<void> {
  await resetDatabase();
  const wants = await device('wants', 'wants-' + 'a'.repeat(40));
  const other = await device('other', 'other-' + 'b'.repeat(40));
  await db.device.update({ where: { id: other.id }, data: { notificationPrefs: { breaking: false, categories: [] } } });

  const item = (guid: string, cve: string): RawFeedItem => ({
    guid,
    link: `https://breaking.test/${guid}`,
    title: `Actively exploited ${cve} in Example VPN`,
    isoDate: NOW.toISOString(),
  });

  await check('operator grant: an approved register entry sets trust and writes an audit row', async () => {
    const sourceId = await upsertSource(db, { slug: 'trusted-src', name: 'Trusted', category: 'news' });
    const feedId = await upsertFeed(db, { sourceId, url: 'https://trusted.test/rss', category: 'news', title: 'T' });
    const result = await setFeedTrust(db, {
      feedUrl: 'https://trusted.test/rss',
      trusted: true,
      registerId: 'trusted-src',
      actor: 'operator-test',
      register: register('trusted-src'),
      now: NOW,
    });
    assert.equal(result.trusted, true);
    assert.equal((await db.feed.findUniqueOrThrow({ where: { id: feedId } })).trustedForBreakingAlerts, true);
    const audit = await db.feedTrustChange.findMany({ where: { feedId } });
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actor, 'operator-test');
    assert.equal(audit[0].registerId, 'trusted-src');
  });

  await check('first-seen article: ingestion queues nothing, and enrichment queues one push per wanting device', async () => {
    const feedId = (await db.feed.findUniqueOrThrow({ where: { url: 'https://trusted.test/rss' } })).id;
    await ingestItems('trusted-src', 'https://trusted.test/rss', [item('first-1', 'CVE-2026-9010')]);
    assert.equal(await db.pushJob.count(), 0, 'ingestion does not queue breaking alerts');

    // The CVE is on the known-exploited list. Enrichment then links it to the article.
    await db.cve.upsert({
      where: { id: 'CVE-2026-9010' },
      create: { id: 'CVE-2026-9010', provider: 'kev', knownExploited: true },
      update: { knownExploited: true },
    });
    const summary = await runEnrichmentBatch(db, undefined, { limit: 100, now: new Date(Date.now() + 1000) });
    assert.ok(summary.done >= 1, 'enrichment jobs ran');
    const cveJob = await db.enrichmentJob.findFirstOrThrow({ where: { provider: PROVIDER_CVE, article: { feedId } } });
    assert.equal(cveJob.status, 'DONE');
    const links = await db.articleCve.count({ where: { cveId: 'CVE-2026-9010' } });
    assert.equal(links, 1, 'enrichment linked the CVE');

    const jobs = await db.pushJob.findMany({ select: { deviceId: true } });
    assert.deepEqual(jobs.map((j) => j.deviceId), [wants.id], 'only the device that wants breaking alerts');
  });

  await check('idempotent: enriching the same article again adds no push rows', async () => {
    const before = await db.pushJob.count();
    await runEnrichmentBatch(db, undefined, { limit: 100, now: new Date(Date.now() + 2000) });
    assert.equal(await db.pushJob.count(), before);
  });

  await check('an untrusted feed with the same enrichment queues nothing', async () => {
    await ingestItems('plain-src', 'https://plain.test/rss', [item('plain-1', 'CVE-2026-9011')]);
    await db.cve.upsert({
      where: { id: 'CVE-2026-9011' },
      create: { id: 'CVE-2026-9011', provider: 'kev', knownExploited: true },
      update: { knownExploited: true },
    });
    const before = await db.pushJob.count();
    await runEnrichmentBatch(db, undefined, { limit: 100, now: new Date(Date.now() + 3000) });
    assert.equal(await db.pushJob.count(), before, 'untrusted feed: no jobs');
  });

  await check('a queueing failure is logged and leaves the enrichment job DONE', async () => {
    const feedId = (await db.feed.findUniqueOrThrow({ where: { url: 'https://trusted.test/rss' } })).id;
    await ingestItems('trusted-src', 'https://trusted.test/rss', [item('isolate-1', 'CVE-2026-9012')]);
    await db.cve.upsert({
      where: { id: 'CVE-2026-9012' },
      create: { id: 'CVE-2026-9012', provider: 'kev', knownExploited: true },
      update: { knownExploited: true },
    });
    const summary = await runEnrichmentBatch(db, undefined, {
      limit: 100,
      now: new Date(Date.now() + 4000),
      onCveLinked: async () => {
        throw new Error('push store unavailable');
      },
    });
    assert.ok(summary.done >= 1);
    assert.equal(summary.failed, 0, 'a queueing failure does not fail enrichment');
    const job = await db.enrichmentJob.findFirstOrThrow({ where: { provider: PROVIDER_CVE, article: { feedId, title: { contains: 'CVE-2026-9012' } } } });
    assert.equal(job.status, 'DONE');
  });

  await check('revocation: trust can be removed without approval and is audited', async () => {
    const result = await setFeedTrust(db, {
      feedUrl: 'https://trusted.test/rss',
      trusted: false,
      registerId: 'trusted-src',
      actor: 'operator-test',
      register: { schemaVersion: 1, sources: [] },
      now: NOW,
    });
    assert.equal(result.trusted, false);
    const feed = await db.feed.findUniqueOrThrow({ where: { url: 'https://trusted.test/rss' } });
    assert.equal(feed.trustedForBreakingAlerts, false);
    assert.equal(await db.feedTrustChange.count({ where: { feedId: feed.id, trusted: false } }), 1);
  });

  await db.$disconnect();
  if (failures > 0) {
    console.log(`\n${failures} breaking-enrichment database check(s) failed.`);
    process.exitCode = 1;
  }
}

main().catch(async (err) => {
  console.error('[breaking-enrichment.db] fatal:', err);
  await db.$disconnect();
  process.exitCode = 1;
});
