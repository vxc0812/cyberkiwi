/**
 * Operator control for trustedForBreakingAlerts. Trust is granted only for a feed whose source has an approved
 * source-register entry with the "breaking-alerts" use. Revoking trust needs no approval. Every change writes an
 * audit row in the same transaction, so no change is ever unrecorded.
 */
import type { PrismaClient } from '../../generated/prisma/client';
import type { SourceRegister } from '../publishing/published';

const REGISTER_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const BREAKING_USE = 'breaking-alerts';

export class TrustRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrustRefused';
  }
}

export interface FeedTrustInput {
  feedUrl: string;
  trusted: boolean;
  registerId: string;
  actor: string;
  register: SourceRegister;
  now?: Date;
}

/** Throws TrustRefused with a plain reason when the change is not allowed. */
export function checkTrustAllowed(input: {
  trusted: boolean;
  registerId: string;
  feedSourceSlug: string;
  register: SourceRegister;
  now: Date;
}): void {
  if (!input.trusted) return; // Revocation is always allowed.
  if (!REGISTER_ID.test(input.registerId)) throw new TrustRefused('register id must be a lowercase hyphenated identifier');
  const entry = input.register.sources.find((s) => s.id === input.registerId);
  if (!entry) throw new TrustRefused(`no source register entry "${input.registerId}"`);
  if (entry.status !== 'approved') throw new TrustRefused(`register entry "${input.registerId}" is not approved`);
  if (!entry.approvedUses.includes(BREAKING_USE)) {
    throw new TrustRefused(`register entry "${input.registerId}" is not approved for ${BREAKING_USE}`);
  }
  if (entry.expiresAt && Date.parse(entry.expiresAt) <= input.now.getTime()) {
    throw new TrustRefused(`register entry "${input.registerId}" has expired`);
  }
  if (input.feedSourceSlug !== input.registerId) {
    throw new TrustRefused(`the feed's source is "${input.feedSourceSlug}", not "${input.registerId}"`);
  }
}

/** Sets or revokes trust for one feed and records the change. */
export async function setFeedTrust(db: PrismaClient, input: FeedTrustInput): Promise<{ feedId: string; trusted: boolean }> {
  const now = input.now ?? new Date();
  const actor = input.actor.trim();
  if (actor.length === 0 || actor.length > 120) throw new TrustRefused('actor is required (up to 120 characters)');

  const feed = await db.feed.findUnique({
    where: { url: input.feedUrl },
    select: { id: true, source: { select: { slug: true } } },
  });
  if (!feed) throw new TrustRefused(`no feed with url ${input.feedUrl}`);

  checkTrustAllowed({
    trusted: input.trusted,
    registerId: input.registerId,
    feedSourceSlug: feed.source.slug,
    register: input.register,
    now,
  });

  await db.$transaction([
    db.feed.update({ where: { id: feed.id }, data: { trustedForBreakingAlerts: input.trusted } }),
    db.feedTrustChange.create({
      data: { feedId: feed.id, trusted: input.trusted, registerId: input.registerId, actor, createdAt: now },
    }),
  ]);
  return { feedId: feed.id, trusted: input.trusted };
}
