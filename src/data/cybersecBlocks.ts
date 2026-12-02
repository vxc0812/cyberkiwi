import { DynamicBlock } from '../types';

export const CYBERSEC_DEFAULT_BLOCKS: DynamicBlock[] = [
  {
    id: 'breaking-vulns',
    title: 'Urgent security updates',
    categoryFilter: 'vulnerabilities',
    layout: 'hero',
    itemCount: 5,
    autoRefreshSec: 300,
    isPinned: true,
    accentColor: 'red',
  },
  {
    id: 'vendor-patches',
    title: 'Updates from companies you use',
    categoryFilter: 'vendor-advisories',
    layout: 'grid',
    itemCount: 6,
    autoRefreshSec: 600,
    isPinned: true,
    accentColor: 'blue',
  },
  {
    id: 'sec-news',
    title: 'Latest security news',
    categoryFilter: 'news',
    layout: 'ticker',
    itemCount: 10,
    autoRefreshSec: 300,
    accentColor: 'orange',
  },
  {
    id: 'cloud-security',
    title: 'Cloud & work tools',
    categoryFilter: 'cloud',
    layout: 'grid',
    itemCount: 6,
    autoRefreshSec: 1800,
    accentColor: 'blue',
  },
  {
    id: 'privacy',
    title: 'Privacy & accounts',
    categoryFilter: 'privacy',
    layout: 'list',
    itemCount: 6,
    autoRefreshSec: 1800,
    accentColor: 'emerald',
  },
  {
    id: 'malware-analysis',
    title: 'Scams, malware & attacks',
    categoryFilter: 'malware',
    layout: 'media-wall',
    itemCount: 6,
    autoRefreshSec: 1800,
    accentColor: 'red',
  },
];

const LEGACY_DEFAULT_BLOCK_IDS = new Set([
  'breaking-vulns',
  'vendor-patches',
  'threat-intel',
  'exploit-dev',
  'malware-analysis',
  'sec-news',
  'cloud-security',
  'iot-security',
  'appsec',
  'devsecops',
  'privacy',
  'cert-alerts',
  'bug-bounty',
  'podcasts',
]);

/**
 * Updates saved pre-beta dashboards without discarding user-created blocks.
 * The original catalog combined Cloud and IoT into one Cloud-filtered block,
 * which made the IoT tab query the wrong category. New coverage blocks are
 * appended only to saved CyberKiwi defaults, not arbitrary custom dashboards.
 */
export function migrateCybersecBlocks(blocks: DynamicBlock[]): DynamicBlock[] {
  if (!blocks.some((block) => block.id === 'breaking-vulns')) return blocks;

  // Replace the untouched pre-beta catalog with the calmer daily dashboard.
  // Any custom block keeps the user's existing dashboard intact.
  if (blocks.length >= 10 && blocks.every((block) => LEGACY_DEFAULT_BLOCK_IDS.has(block.id))) {
    return CYBERSEC_DEFAULT_BLOCKS;
  }

  const migrated = blocks.flatMap((block) => {
    if (block.id !== 'cloud-iot') return [block];
    return [
      {
        ...block,
        id: 'cloud-security',
        title: '☁️ Cloud Security',
        categoryFilter: 'cloud',
        feedIds: undefined,
      },
      {
        ...block,
        id: 'iot-security',
        title: '📡 IoT Security',
        categoryFilter: 'iot',
        feedIds: ['iotsec'],
      },
    ];
  });
  const existingCategories = new Set(migrated.map((block) => block.categoryFilter));
  const legacyCoverageBlocks: DynamicBlock[] = [
    {
      id: 'appsec',
      title: 'Application security',
      categoryFilter: 'appsec',
      layout: 'list',
      itemCount: 8,
      autoRefreshSec: 1800,
      accentColor: 'blue',
    },
    {
      id: 'devsecops',
      title: 'Safe development tools',
      categoryFilter: 'devsecops',
      layout: 'list',
      itemCount: 8,
      autoRefreshSec: 1800,
      accentColor: 'purple',
    },
    CYBERSEC_DEFAULT_BLOCKS.find((block) => block.categoryFilter === 'privacy')!,
  ];
  const missingCoverage = legacyCoverageBlocks.filter((block) =>
    !existingCategories.has(block.categoryFilter)
  );

  return [...migrated, ...missingCoverage];
}
