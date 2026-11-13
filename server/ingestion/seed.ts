/**
 * Loads the bundled cybersecurity feed catalog into the database.
 * Idempotent: sources are keyed by slug and feeds by URL, so re-running updates metadata
 * and keeps fetch state.
 *
 *   npm run db:seed
 */
import { CYBERSEC_DEFAULT_FEEDS } from '../../src/data/cybersecFeeds';
import { closePrisma, getPrisma } from '../db/client';
import { upsertFeed, upsertSource } from '../repositories/ingestion';

export async function seedCatalog(db = getPrisma()): Promise<{ sources: number; feeds: number }> {
  let feeds = 0;
  for (const feed of CYBERSEC_DEFAULT_FEEDS) {
    const sourceId = await upsertSource(db, {
      slug: feed.id,
      name: feed.title,
      category: feed.category,
      homepageUrl: null,
    });
    await upsertFeed(db, {
      sourceId,
      url: feed.url,
      category: feed.category,
      title: feed.title,
      fetchIntervalMinutes: 15,
    });
    feeds++;
  }
  return { sources: feeds, feeds };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('server/ingestion/seed.ts')) {
  seedCatalog()
    .then(async (r) => {
      console.log(`[seed] upserted ${r.sources} sources and ${r.feeds} feeds`);
      await closePrisma();
    })
    .catch(async (err) => {
      console.error('[seed] failed:', (err as Error).message);
      await closePrisma();
      process.exitCode = 1;
    });
}
