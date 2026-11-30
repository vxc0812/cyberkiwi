import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  ACTION_LABELS,
  BRIEFING_TOPICS,
  PALETTE,
  buildBriefingPages,
  renderBriefing,
  sortLatest,
  type BriefingPage,
} from '../server/publishing/briefingSite';
import { validatePublishedRecord, validateSourceRegisterFile, type PublishedStory } from '../server/publishing/published';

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

const clientRoot = resolve(process.cwd());
const fixtureRoot = resolve(clientRoot, 'tests', 'fixtures');
const fixtureRegisterPath = resolve(fixtureRoot, 'source-register-approved.json');
const fixturePublishedDir = resolve(fixtureRoot, 'published');
const now = new Date('2026-11-30T12:30:00Z');

function pageMap(pages: BriefingPage[]): Map<string, string> {
  return new Map(pages.map((page) => [page.path, page.html]));
}

function fixtureStory(): PublishedStory {
  const register = validateSourceRegisterFile(fixtureRegisterPath, now);
  const raw = JSON.parse(readFileSync(join(fixturePublishedDir, 'credential-reset-scam.json'), 'utf8'));
  return validatePublishedRecord(raw, { sourceRegister: register, fileName: 'credential-reset-scam.json', now });
}

function withStatus(story: PublishedStory, actionStatus: PublishedStory['actionStatus'], slug: string): PublishedStory {
  return { ...structuredClone(story), actionStatus, slug };
}

// WCAG relative luminance and contrast ratio.
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

async function main(): Promise<void> {
  const story = fixtureStory();

  await check('fixture build produces home, one page per topic, the story, and a 404 page', () => {
    const pages = pageMap(renderBriefing([story]));
    assert.ok(pages.has('index.html'));
    assert.ok(pages.has('404.html'));
    assert.ok(pages.has('stories/credential-reset-scam/index.html'));
    for (const topic of BRIEFING_TOPICS) assert.ok(pages.has(`topics/${topic.id}/index.html`), topic.id);
    assert.equal(pages.size, 1 + 1 + 1 + BRIEFING_TOPICS.length);
  });

  await check('story page shows the three reader questions, the action label, and sources', () => {
    const html = pageMap(renderBriefing([story])).get('stories/credential-reset-scam/index.html')!;
    assert.match(html, /What changed\?/);
    assert.match(html, /Does this affect me\?/);
    assert.match(html, /Do I need to act\?/);
    assert.match(html, /Check if this applies/);
    assert.match(html, /What to do/);
    assert.match(html, /What is not yet known/);
    assert.match(html, /href="https:\/\/security-office\.example\.org\/alerts\/account-reset-scam"/);
    assert.match(html, /Consumer Security Office/);
    assert.match(html, /Timeline/);
  });

  await check('home has one canonical list with action-needed stories first and labels kept', () => {
    // The no-action story is the newest, so the test shows that action status outranks recency.
    const at = (day: string) => [{ ...structuredClone(story).updates[0], at: `2026-11-${day}T09:00:00Z` }];
    const quiet = { ...withStatus(story, 'no-action-needed-right-now', 'alpha-quiet'), updates: at('29') };
    const check = { ...withStatus(story, 'check-if-this-applies', 'beta-check'), updates: at('10') };
    const act = { ...withStatus(story, 'act-now', 'gamma-act'), updates: at('05') };
    const html = pageMap(renderBriefing([quiet, check, act])).get('index.html')!;
    assert.equal(html.includes('id="needs-action"'), false, 'no separate action section');
    const order = ['beta-check', 'gamma-act', 'alpha-quiet'].map((slug) => html.indexOf(`stories/${slug}/`));
    assert.ok(order.every((index) => index > 0), 'each story is listed once');
    assert.ok(order[0] < order[1] && order[1] < order[2], 'action-needed stories first, newest first within each group');
    assert.equal(html.split('stories/gamma-act/').length - 1, 1, 'no duplicate card for a story');
    assert.match(html, /Act now/);
    assert.match(html, /Check if this applies/);
  });

  await check('technical values in Technical details use the monospace class', () => {
    const html = pageMap(renderBriefing([story])).get('stories/credential-reset-scam/index.html')!;
    assert.match(html, /<dd class="tech">credential-reset-scam<\/dd>/);
    assert.match(html, /\.tech\{font-family:"JetBrains Mono"/);
  });

  await check('metadata groups do not wrap internally', () => {
    const html = pageMap(renderBriefing([story])).get('index.html')!;
    assert.match(html, /\.meta span\{display:inline-block;white-space:nowrap/);
  });

  await check('topic pages show the story only under its own topics', () => {
    const pages = pageMap(renderBriefing([story]));
    assert.match(pages.get('topics/accounts-passwords/index.html')!, /credential-reset-scam/);
    assert.match(pages.get('topics/scams-shopping/index.html')!, /credential-reset-scam/);
    assert.match(pages.get('topics/school-family/index.html')!, /No approved stories in this topic yet/);
  });

  await check('empty publication shows an honest empty state and no story pages', () => {
    const pages = pageMap(renderBriefing([]));
    assert.match(pages.get('index.html')!, /No stories have been approved for publication yet/);
    assert.equal([...pages.keys()].filter((path) => path.startsWith('stories/')).length, 0);
  });

  await check('no page references the API, raw ingestion routes, or client scripts', () => {
    const pages = renderBriefing([story, withStatus(story, 'act-now', 'second-story')]);
    for (const page of pages) {
      assert.doesNotMatch(page.html, /\/api\//, page.path);
      assert.doesNotMatch(page.html, /<script/i, page.path);
    }
  });

  await check('an unknown slug has no page and resolves to the 404 page', () => {
    const pages = pageMap(renderBriefing([story]));
    assert.equal(pages.has('stories/does-not-exist/index.html'), false);
    assert.match(pages.get('404.html')!, /Page not found/);
    assert.match(pages.get('404.html')!, /noindex/);
  });

  await check('all three action labels render with their text, not color alone', () => {
    const records = [
      withStatus(story, 'act-now', 'alpha-story'),
      withStatus(story, 'check-if-this-applies', 'beta-story'),
      withStatus(story, 'no-action-needed-right-now', 'gamma-story'),
    ];
    const html = pageMap(renderBriefing(records)).get('stories/gamma-story/index.html')!;
    assert.match(html, new RegExp(ACTION_LABELS['no-action-needed-right-now']));
    assert.match(html, /Why no action is needed now/);
    assert.match(pageMap(renderBriefing(records)).get('stories/alpha-story/index.html')!, /Act now/);
  });

  await check('a correction appears on the timeline with a visible label', () => {
    const corrected = structuredClone(story);
    corrected.updates.push({
      at: '2026-11-29T09:00:00Z',
      kind: 'correction',
      text: 'The earlier version named the wrong sender.',
      sourceIds: ['office-alert'],
    });
    const html = pageMap(renderBriefing([corrected])).get('stories/credential-reset-scam/index.html')!;
    assert.match(html, /<span class="kind">Correction<\/span>: The earlier version named the wrong sender\./);
  });

  await check('record text is escaped, so markup in titles cannot inject elements', () => {
    const hostile = { ...structuredClone(story), title: '<img src=x onerror=alert(1)>' };
    const pages = renderBriefing([hostile]);
    for (const page of pages) {
      assert.doesNotMatch(page.html, /<img src=x/, page.path);
    }
    assert.match(pageMap(pages).get('stories/credential-reset-scam/index.html')!, /&lt;img src=x/);
  });

  await check('latest ordering uses the newest timeline entry first', () => {
    const older = withStatus(story, 'act-now', 'older-story');
    older.updates = [{ ...older.updates[0], at: '2026-10-01T00:00:00Z' }];
    const newer = withStatus(story, 'act-now', 'newer-story');
    newer.updates = [{ ...newer.updates[0], at: '2026-11-20T00:00:00Z' }];
    assert.deepEqual(sortLatest([older, newer]).map((record) => record.slug), ['newer-story', 'older-story']);
  });

  await check('a record that fails validation stops the build with no pages', () => {
    const dir = mkdtempSync(join(tmpdir(), 'briefing-invalid-'));
    try {
      const publishedDir = join(dir, 'published');
      mkdirSync(publishedDir);
      const broken = JSON.parse(readFileSync(join(fixturePublishedDir, 'credential-reset-scam.json'), 'utf8'));
      broken.nextStep.sourceIds = ['missing-citation'];
      writeFileSync(join(publishedDir, 'credential-reset-scam.json'), JSON.stringify(broken));
      copyFileSync(fixtureRegisterPath, join(dir, 'register.json'));
      assert.throws(
        () => buildBriefingPages({ publishedDir, sourceRegisterPath: join(dir, 'register.json'), now }),
        /dangling citation/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await check('the real publication input builds an empty briefing while no sources are approved', () => {
    const pages = pageMap(
      buildBriefingPages({
        publishedDir: resolve(clientRoot, 'content', 'published'),
        sourceRegisterPath: resolve(clientRoot, 'docs', 'source-register.json'),
        now,
      }),
    );
    assert.match(pages.get('index.html')!, /No stories have been approved for publication yet/);
  });

  await check('text and focus colors meet the contrast thresholds in both themes', () => {
    for (const [theme, palette] of Object.entries(PALETTE)) {
      const textPairs: [string, string, string][] = [
        ['text on page', palette.text, palette.page],
        ['text on surface', palette.text, palette.surface],
        ['text on panel', palette.text, palette.panel],
        ['muted on page', palette.muted, palette.page],
        ['muted on surface', palette.muted, palette.surface],
        ['link on surface', palette.link, palette.surface],
        ['link on page', palette.link, palette.page],
      ];
      for (const [label, fg, bg] of textPairs) {
        const ratio = contrast(fg, bg);
        assert.ok(ratio >= 4.5, `${theme} ${label} is ${ratio.toFixed(2)}:1`);
      }
      for (const bg of [palette.page, palette.surface]) {
        const ratio = contrast(palette.focus, bg);
        assert.ok(ratio >= 3, `${theme} focus on ${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
