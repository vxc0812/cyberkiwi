import assert from 'node:assert/strict';
import { queueBreakingPushes, MAX_BREAKING_STORIES_PER_RUN } from '../server/push/jobs';
import { redactUrlForLog } from '../server/http/logRedact';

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

const BREAKING_TITLE = 'Zero-day flaw in router firmware';

/**
 * One article per story. kev controls whether the article links to a known-exploited CVE.
 * trusted controls whether its feed is operator-approved for breaking alerts (default true for the fixtures).
 */
function articles(count: number, opts: { kev: boolean; title?: string; trusted?: boolean }) {
  return Array.from({ length: count }, (_, i) => ({
    title: opts.title ?? BREAKING_TITLE,
    storyLink: { storyId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}` },
    feed: { category: 'phones', trustedForBreakingAlerts: opts.trusted ?? true },
    cves: opts.kev ? [{ cve: { knownExploited: true } }] : [{ cve: { knownExploited: false } }],
  }));
}

function stubDb(rows: unknown[], deviceCount: number) {
  const created: any[] = [];
  const devices = Array.from({ length: deviceCount }, (_, i) => ({
    id: `device-${i}`,
    notificationPrefs: { breaking: true },
  }));
  const db = {
    created,
    article: { findMany: async () => rows },
    device: { findMany: async () => devices },
    pushJob: {
      createMany: async ({ data }: { data: unknown[] }) => {
        created.push(...data);
        return { count: data.length };
      },
    },
  };
  return db as any;
}

async function main(): Promise<void> {
  const externalIds = ['x'];

  await check('a breaking title alone queues nothing (no known-exploited link)', async () => {
    const db = stubDb(articles(3, { kev: false }), 4);
    const queued = await queueBreakingPushes(db, { feedId: 'f', externalIds });
    assert.equal(queued, 0);
    assert.equal(db.created.length, 0);
  });

  await check('a breaking title with a known-exploited CVE queues one push per device', async () => {
    const db = stubDb(articles(1, { kev: true }), 3);
    const queued = await queueBreakingPushes(db, { feedId: 'f', externalIds });
    assert.equal(queued, 3);
    assert.deepEqual(db.created.map((r: any) => r.deviceId).sort(), ['device-0', 'device-1', 'device-2']);
  });

  await check('feed-controlled KEV text from an untrusted feed queues nothing', async () => {
    // The feed's own text supplies the phrase and the CVE mention, but the feed is not operator-approved.
    const db = stubDb(articles(3, { kev: true, trusted: false }), 4);
    assert.equal(await queueBreakingPushes(db, { feedId: 'f', externalIds }), 0);
    assert.equal(db.created.length, 0);
  });

  await check('an approved trusted feed with a breaking title and KEV link can queue', async () => {
    const db = stubDb(articles(1, { kev: true, trusted: true }), 2);
    assert.equal(await queueBreakingPushes(db, { feedId: 'f', externalIds }), 2);
  });

  await check('a title without a breaking phrase never queues, even with a KEV link', async () => {
    const db = stubDb(articles(1, { kev: true, title: 'Quarterly product news' }), 3);
    assert.equal(await queueBreakingPushes(db, { feedId: 'f', externalIds }), 0);
  });

  await check('one run fans out to at most MAX_BREAKING_STORIES_PER_RUN stories', async () => {
    const db = stubDb(articles(MAX_BREAKING_STORIES_PER_RUN + 15, { kev: true }), 2);
    await queueBreakingPushes(db, { feedId: 'f', externalIds });
    const stories = new Set(db.created.map((r: any) => r.storyId));
    assert.equal(stories.size, MAX_BREAKING_STORIES_PER_RUN);
    assert.equal(db.created.length, MAX_BREAKING_STORIES_PER_RUN * 2);
  });

  await check('devices that turned breaking off receive nothing', async () => {
    const db = stubDb(articles(1, { kev: true }), 0);
    db.device.findMany = async () => [{ id: 'quiet', notificationPrefs: { breaking: false } }];
    assert.equal(await queueBreakingPushes(db, { feedId: 'f', externalIds }), 0);
  });

  await check('feed URLs are logged without query tokens or userinfo', () => {
    assert.equal(redactUrlForLog('https://feeds.example/rss?token=abc123#frag'), 'https://feeds.example/rss');
    assert.equal(redactUrlForLog('https://user:secret@feeds.example:8443/a/b.xml?key=zzz'), 'https://feeds.example:8443/a/b.xml');
  });

  await check('unparseable URLs are not echoed, since they may hold a token', () => {
    assert.equal(redactUrlForLog('not a url token=abc'), '[unparseable url]');
    assert.equal(redactUrlForLog(''), '[empty url]');
    assert.equal(redactUrlForLog(undefined), '[empty url]');
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
