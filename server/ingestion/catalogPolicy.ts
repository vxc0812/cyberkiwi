/**
 * Trusted, server-side feed policy.
 *
 * Size limits are code-owned. They are keyed by the catalog feed URL, never by anything a
 * client sends, and no override may exceed HARD_FEED_MAX_BYTES. The 2 MB default protects
 * memory for arbitrary feeds. The article-page limit (3 MB) lives elsewhere and is unchanged.
 */

const MB = 1024 * 1024;

export const DEFAULT_FEED_MAX_BYTES = 2 * MB;
export const HARD_FEED_MAX_BYTES = 10 * MB;

export interface FeedPolicy {
  label: string;
  maxBytes: number;
  /** True when the limit comes from an override rather than the default. */
  overridden: boolean;
}

interface Override {
  url: string;
  label: string;
  maxBytes: number;
}

const OVERRIDES: readonly Override[] = [
  {
    url: 'https://www.cisa.gov/uscert/ics/advisories/advisories.xml',
    label: 'CISA ICS',
    maxBytes: 8 * MB,
  },
];

// Fail at load time, not at fetch time, if an override breaks the hard ceiling.
for (const o of OVERRIDES) {
  if (!Number.isInteger(o.maxBytes) || o.maxBytes <= DEFAULT_FEED_MAX_BYTES || o.maxBytes > HARD_FEED_MAX_BYTES) {
    throw new Error(`Invalid feed size override for ${o.label}: ${o.maxBytes} bytes`);
  }
}

const DEFAULT_POLICY: FeedPolicy = {
  label: 'default',
  maxBytes: DEFAULT_FEED_MAX_BYTES,
  overridden: false,
};

export function feedPolicyFor(feedUrl: string): FeedPolicy {
  const override = OVERRIDES.find((o) => o.url === feedUrl);
  if (!override) return DEFAULT_POLICY;
  return { label: override.label, maxBytes: override.maxBytes, overridden: true };
}

/** Message shown when a feed exceeds its limit. It names the limit that applied. */
export function feedTooLargeMessage(policy: FeedPolicy): string {
  const mb = policy.maxBytes / MB;
  return policy.overridden
    ? `Feed document exceeded configured ${mb} MB limit for ${policy.label}`
    : `Feed document exceeded ${mb} MB limit`;
}

/** Read-only view of the trusted overrides, for tests and operator tooling. */
export function listFeedOverrides(): ReadonlyArray<{ url: string; label: string; maxBytes: number }> {
  return OVERRIDES.map((o) => ({ ...o }));
}
