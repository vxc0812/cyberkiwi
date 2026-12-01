import assert from 'node:assert/strict';
import { checkTrustAllowed, setFeedTrust, TrustRefused } from '../server/feeds/trust';
import type { SourceRegister } from '../server/publishing/published';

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

const NOW = new Date('2026-12-01T00:00:00Z');

function register(overrides: Partial<SourceRegister['sources'][number]> = {}): SourceRegister {
  return {
    schemaVersion: 1,
    sources: [
      {
        id: 'office-alerts',
        publisher: 'Office',
        officialUrl: 'https://office.test',
        status: 'approved',
        approvedUses: ['public-display', 'breaking-alerts'],
        evidenceUrl: 'https://office.test/terms',
        approvedAt: '2026-11-01T00:00:00Z',
        reviewAt: '2026-12-15T00:00:00Z',
        expiresAt: null,
        ...overrides,
      },
    ],
  };
}

/** A stub that records what the operator path writes. */
function stubDb(feedSourceSlug: string | null) {
  const writes: { feed?: unknown; audit?: unknown } = {};
  const db: any = {
    feed: {
      findUnique: async () => (feedSourceSlug === null ? null : { id: 'feed-1', source: { slug: feedSourceSlug } }),
      update: (args: unknown) => {
        writes.feed = args;
        return { op: 'feed.update' };
      },
    },
    feedTrustChange: {
      create: (args: unknown) => {
        writes.audit = args;
        return { op: 'audit.create' };
      },
    },
    $transaction: async (ops: unknown[]) => ops,
  };
  return { db, writes };
}

async function refused(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  await assert.rejects(promise, (err: any) => err instanceof TrustRefused && pattern.test(err.message));
}

async function main(): Promise<void> {
  await check('granting trust needs an approved register entry for breaking-alerts that matches the feed source', () => {
    checkTrustAllowed({ trusted: true, registerId: 'office-alerts', feedSourceSlug: 'office-alerts', register: register(), now: NOW });
  });

  await check('granting trust is refused when the register entry lacks the breaking-alerts use', async () => {
    const { db } = stubDb('office-alerts');
    await refused(
      setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'office-alerts', actor: 'ops', register: register({ approvedUses: ['public-display'] }), now: NOW }),
      /not approved for breaking-alerts/
    );
  });

  await check('granting trust is refused for an entry that is not approved or has expired', async () => {
    const { db: db1 } = stubDb('office-alerts');
    await refused(
      setFeedTrust(db1, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'office-alerts', actor: 'ops', register: register({ status: 'blocked' }), now: NOW }),
      /not approved/
    );
    const { db: db2 } = stubDb('office-alerts');
    await refused(
      setFeedTrust(db2, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'office-alerts', actor: 'ops', register: register({ expiresAt: '2026-11-30T00:00:00Z' }), now: NOW }),
      /has expired/
    );
  });

  await check('granting trust is refused when the feed belongs to a different source', async () => {
    const { db } = stubDb('some-other-source');
    await refused(
      setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'office-alerts', actor: 'ops', register: register(), now: NOW }),
      /the feed's source is "some-other-source"/
    );
  });

  await check('granting trust is refused for an unknown register id and a malformed one', async () => {
    const { db } = stubDb('office-alerts');
    await refused(
      setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'missing', actor: 'ops', register: register(), now: NOW }),
      /no source register entry/
    );
    await refused(
      setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'Bad Id', actor: 'ops', register: register(), now: NOW }),
      /lowercase hyphenated/
    );
  });

  await check('a grant writes the feed change and an audit row together', async () => {
    const { db, writes } = stubDb('office-alerts');
    const result = await setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: true, registerId: 'office-alerts', actor: '  ops@example  ', register: register(), now: NOW });
    assert.deepEqual(result, { feedId: 'feed-1', trusted: true });
    assert.deepEqual(writes.feed, { where: { id: 'feed-1' }, data: { trustedForBreakingAlerts: true } });
    assert.deepEqual(writes.audit, { data: { feedId: 'feed-1', trusted: true, registerId: 'office-alerts', actor: 'ops@example', createdAt: NOW } });
  });

  await check('revoking trust needs no approval and is still audited', async () => {
    const { db, writes } = stubDb('office-alerts');
    const result = await setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: false, registerId: 'anything', actor: 'ops', register: { schemaVersion: 1, sources: [] }, now: NOW });
    assert.equal(result.trusted, false);
    assert.deepEqual(writes.feed, { where: { id: 'feed-1' }, data: { trustedForBreakingAlerts: false } });
    assert.equal((writes.audit as any).data.trusted, false);
  });

  await check('an empty actor and an unknown feed are refused', async () => {
    const { db } = stubDb('office-alerts');
    await refused(
      setFeedTrust(db, { feedUrl: 'https://x.test/rss', trusted: false, registerId: 'x', actor: '   ', register: register(), now: NOW }),
      /actor is required/
    );
    const { db: none } = stubDb(null);
    await refused(
      setFeedTrust(none, { feedUrl: 'https://missing.test/rss', trusted: false, registerId: 'x', actor: 'ops', register: register(), now: NOW }),
      /no feed with url/
    );
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
