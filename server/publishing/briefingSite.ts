import { validatePublishedDirectory, type ActionStatus, type PublishedStory, type PublishedUpdate } from './published';

/**
 * Static public briefing. Every page is rendered from validated, approved
 * records only. No raw ingestion data, API calls, or client scripts are emitted.
 */

export interface BriefingPage {
  path: string;
  html: string;
}

export const BRIEFING_TOPICS = [
  { id: 'phones-apps', label: 'Phones & apps' },
  { id: 'accounts-passwords', label: 'Accounts & passwords' },
  { id: 'scams-shopping', label: 'Scams & shopping' },
  { id: 'school-family', label: 'School & family' },
  { id: 'home-devices', label: 'Home devices' },
] as const;

export const ACTION_LABELS: Record<ActionStatus, string> = {
  'act-now': 'Act now',
  'check-if-this-applies': 'Check if this applies',
  'no-action-needed-right-now': 'No action needed right now',
};

const KIND_LABELS: Record<PublishedUpdate['kind'], string> = {
  publication: 'Published',
  update: 'Updated',
  correction: 'Correction',
};

const NEEDS_ACTION: ActionStatus[] = ['act-now', 'check-if-this-applies'];

/** Local font files copied from @fontsource packages at build time. */
export const BRIEFING_FONTS = [
  { family: 'Inter', weight: 400, pkg: 'inter', file: 'inter-latin-400-normal.woff2' },
  { family: 'Inter', weight: 500, pkg: 'inter', file: 'inter-latin-500-normal.woff2' },
  { family: 'Inter', weight: 600, pkg: 'inter', file: 'inter-latin-600-normal.woff2' },
  { family: 'Plus Jakarta Sans', weight: 600, pkg: 'plus-jakarta-sans', file: 'plus-jakarta-sans-latin-600-normal.woff2' },
  { family: 'Plus Jakarta Sans', weight: 700, pkg: 'plus-jakarta-sans', file: 'plus-jakarta-sans-latin-700-normal.woff2' },
  { family: 'JetBrains Mono', weight: 400, pkg: 'jetbrains-mono', file: 'jetbrains-mono-latin-400-normal.woff2' },
] as const;

/** Palette from docs/design-plan.md. Every text pair is checked by the briefing tests. */
export const PALETTE = {
  light: {
    page: '#f5f5f5',
    surface: '#ffffff',
    text: '#171717',
    muted: '#525252',
    panel: '#fff4e8',
    focus: '#9a3412',
    link: '#9a3412',
  },
  dark: {
    page: '#0a0b0e',
    surface: '#262626',
    text: '#f5f5f5',
    muted: '#a3a3a3',
    panel: '#2b2519',
    focus: '#f97316',
    link: '#fdba74',
  },
} as const;

function tokenDeclarations(palette: Record<keyof (typeof PALETTE)['light'], string>): string {
  return [
    `--page:${palette.page}`,
    `--surface:${palette.surface}`,
    `--text:${palette.text}`,
    `--muted:${palette.muted}`,
    `--panel:${palette.panel}`,
    `--focus:${palette.focus}`,
    `--link:${palette.link}`,
  ].join(';');
}

const CSS_TOKENS = [
  `:root{${tokenDeclarations(PALETTE.light)};--r-card:16px;--r-control:12px;--r-chip:8px}`,
  `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${tokenDeclarations(PALETTE.dark)}}}`,
  `:root[data-theme="dark"]{${tokenDeclarations(PALETTE.dark)}}`,
].join('');

const CSS_RULES = `
body{margin:0;background:var(--page);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.55}
.wrap{max-width:42rem;margin:0 auto;padding:0 16px}
h1,h2,h3{font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.25;color:var(--text)}
h1{font-size:28px;font-weight:700;margin:24px 0 8px}
h2{font-size:22px;font-weight:600;margin:32px 0 8px}
h3{font-size:22px;font-weight:600;margin:0 0 8px}
p{margin:0 0 12px}
a{color:var(--link)}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.skip{position:absolute;left:-9999px;top:0}
.skip:focus{left:16px;top:8px;background:var(--surface);color:var(--text);padding:8px 12px;border-radius:var(--r-control);z-index:1}
.site{padding:16px 0;border-bottom:1px solid var(--muted)}
.site-name{font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:20px;margin:0 0 12px}
.site-name a{color:var(--text);text-decoration:none}
.topics{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.topics a{display:inline-block;min-height:44px;box-sizing:border-box;padding:10px 12px;border:1px solid var(--muted);border-radius:var(--r-control);color:var(--text);text-decoration:none;line-height:1.25}
.lede{margin-top:0;color:var(--muted)}
.card{background:var(--surface);border-radius:var(--r-card);padding:16px;margin:0 0 16px}
.card-list{list-style:none;margin:0;padding:0}
.badge{display:inline-block;margin:0 0 8px;padding:2px 8px;border:1px solid var(--muted);border-radius:var(--r-chip);font-size:14px;font-weight:600;color:var(--text)}
.meta{font-size:14px;color:var(--muted);margin:8px 0 0}
.meta span{display:inline-block;white-space:nowrap;margin-right:16px}
.tech{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;overflow-wrap:anywhere}
.small{font-size:14px;color:var(--muted)}
.answer-label{font-size:14px;font-weight:600;color:var(--muted);margin:16px 0 0}
.panel{background:var(--panel);color:var(--text);border:1px solid var(--muted);border-radius:var(--r-control);padding:16px;margin:12px 0}
.panel h3{font-size:18px;margin-bottom:4px}
.cite{font-size:14px;color:var(--muted)}
.cite a{margin-right:8px}
.timeline{padding-left:20px;margin:0}
.timeline li{margin-bottom:12px}
.kind{font-weight:600}
.sources li{margin-bottom:8px}
details{margin-top:24px;color:var(--muted)}
summary{cursor:pointer;color:var(--text)}
dl{margin:8px 0 0}
dt{font-weight:600}
dd{margin:0 0 8px}
.footer{margin-top:40px;padding-bottom:32px}
@media (prefers-reduced-motion: reduce){*{transition:none!important;animation:none!important}}
`;

export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatUtc(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

function lastUpdateAt(story: PublishedStory): string {
  return story.updates[story.updates.length - 1].at;
}

/** Newest timeline entry first. Ties break by slug so output is deterministic. */
export function sortLatest(stories: PublishedStory[]): PublishedStory[] {
  return [...stories].sort((a, b) => {
    const diff = Date.parse(lastUpdateAt(b)) - Date.parse(lastUpdateAt(a));
    return diff !== 0 ? diff : a.slug.localeCompare(b.slug);
  });
}

function prefixFor(depth: number): string {
  return depth === 0 ? './' : '../'.repeat(depth);
}

interface PageOptions {
  depth: number;
  title: string;
  description: string;
  body: string;
  noindex?: boolean;
}

function renderPage(options: PageOptions): string {
  const prefix = prefixFor(options.depth);
  const fonts = BRIEFING_FONTS.map(
    (font) =>
      `@font-face{font-family:"${font.family}";font-style:normal;font-weight:${font.weight};font-display:swap;src:url("${prefix}fonts/${font.file}") format("woff2")}`,
  ).join('');
  const topicLinks = BRIEFING_TOPICS.map(
    (topic) => `<li><a href="${prefix}topics/${topic.id}/">${esc(topic.label)}</a></li>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
${options.noindex ? '<meta name="robots" content="noindex">\n' : ''}<title>${esc(options.title)} · CyberKiwi</title>
<meta name="description" content="${esc(options.description)}">
<style>${fonts}${CSS_TOKENS}${CSS_RULES}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="wrap">
<p class="site-name"><a href="${prefix}">CyberKiwi</a></p>
<nav aria-label="Topics"><ul class="topics">${topicLinks}</ul></nav>
</div></header>
<main id="main" class="wrap">
${options.body}
</main>
<footer class="wrap footer small"><p>CyberKiwi links to original sources. Each story shows when its sources were last checked.</p></footer>
</body>
</html>
`;
}

function storyCard(story: PublishedStory, prefix: string): string {
  return `<li><article class="card" aria-labelledby="card-${story.slug}">
<p class="badge">${esc(ACTION_LABELS[story.actionStatus])}</p>
<h3 id="card-${story.slug}"><a href="${prefix}stories/${story.slug}/">${esc(story.title)}</a></h3>
<p>${esc(story.whatChanged.text)}</p>
<p class="meta"><span>Updated ${esc(formatUtc(lastUpdateAt(story)))}</span><span>Verified ${esc(formatUtc(story.verifiedAt))}</span></p>
</article></li>`;
}

function cardList(stories: PublishedStory[], prefix: string): string {
  return `<ul class="card-list">${stories.map((story) => storyCard(story, prefix)).join('')}</ul>`;
}

function homeBody(records: PublishedStory[]): string {
  const intro = `<h1 id="page-title">Latest updates</h1>
<p class="lede">Verified developments explained for everyday technology users. Each story says what changed, whether it affects you, and whether you need to act.</p>`;
  if (records.length === 0) {
    return `${intro}\n<p>No stories have been approved for publication yet.</p>`;
  }
  // One canonical list: action-needed stories first, then the rest. Each card keeps its action label.
  const needsAction = sortLatest(records.filter((story) => NEEDS_ACTION.includes(story.actionStatus)));
  const others = sortLatest(records.filter((story) => !NEEDS_ACTION.includes(story.actionStatus)));
  return `${intro}
<section aria-labelledby="page-title">
${cardList([...needsAction, ...others], './')}
</section>`;
}

function topicBody(topicLabel: string, records: PublishedStory[]): string {
  const intro = `<h1>${esc(topicLabel)}</h1>
<p class="lede">Approved stories about ${esc(topicLabel.toLowerCase())}.</p>`;
  if (records.length === 0) {
    return `${intro}\n<p>No approved stories in this topic yet.</p>`;
  }
  return `${intro}\n${cardList(sortLatest(records), '../../')}`;
}

function citeLinks(sourceIds: string[], numbers: Map<string, number>): string {
  return sourceIds
    .map((id) => `<a href="#source-${id}">Source ${numbers.get(id)}</a>`)
    .join(' ');
}

function storyBody(story: PublishedStory): string {
  const numbers = new Map(story.sources.map((source, index) => [source.id, index + 1]));
  const actionLabel = ACTION_LABELS[story.actionStatus];
  const needsAction = NEEDS_ACTION.includes(story.actionStatus);
  const panelHeading = needsAction ? 'What to do' : 'Why no action is needed now';
  const sourcesList = story.sources
    .map(
      (source) =>
        `<li id="source-${source.id}"><a href="${esc(source.url)}" rel="noopener">${esc(source.title)}</a>, ${esc(source.publisher)}</li>`,
    )
    .join('');
  const timeline = story.updates
    .map(
      (update) =>
        `<li><time datetime="${esc(update.at)}">${esc(formatUtc(update.at))}</time> <span class="kind">${KIND_LABELS[update.kind]}</span>: ${esc(update.text)} <span class="cite">${citeLinks(update.sourceIds, numbers)}</span></li>`,
    )
    .join('');
  const uncertainty = story.uncertainty
    ? `<section aria-labelledby="unknown">
<h2 id="unknown">What is not yet known</h2>
<p>${esc(story.uncertainty)}</p>
</section>`
    : '';
  return `<article>
<p class="badge">${esc(actionLabel)}</p>
<h1>${esc(story.title)}</h1>
<p class="meta"><span>Updated ${esc(formatUtc(lastUpdateAt(story)))}</span><span>Verified ${esc(formatUtc(story.verifiedAt))}</span><span>First published ${esc(formatUtc(story.publishedAt))}</span></p>

<section aria-labelledby="changed">
<h2 id="changed">What changed?</h2>
<p>${esc(story.whatChanged.text)}</p>
<p class="cite">${citeLinks(story.whatChanged.sourceIds, numbers)}</p>
</section>

<section aria-labelledby="affects">
<h2 id="affects">Does this affect me?</h2>
<p>${esc(story.whoIsAffected.text)}</p>
<p class="cite">${citeLinks(story.whoIsAffected.sourceIds, numbers)}</p>
</section>

<section aria-labelledby="act">
<h2 id="act">Do I need to act?</h2>
<p class="answer-label">Status: ${esc(actionLabel)}</p>
<div class="panel">
<h3>${panelHeading}</h3>
<p>${esc(story.nextStep.text)}</p>
<p class="cite">${citeLinks(story.nextStep.sourceIds, numbers)}</p>
</div>
</section>
${uncertainty}

<section aria-labelledby="sources">
<h2 id="sources">Sources</h2>
<ol class="sources">${sourcesList}</ol>
</section>

<section aria-labelledby="timeline">
<h2 id="timeline">Timeline</h2>
<ol class="timeline">${timeline}</ol>
</section>

<details>
<summary>Technical details</summary>
<dl>
<dt>Story identifier</dt><dd class="tech">${esc(story.slug)}</dd>
<dt>Revision</dt><dd class="tech">${story.revision}</dd>
<dt>Approved</dt><dd class="tech">${esc(formatUtc(story.approval.approvedAt))}</dd>
</dl>
</details>
<p><a href="../../">Back to latest updates</a></p>
</article>`;
}

function notFoundBody(): string {
  return `<h1>Page not found</h1>
<p>This story or topic is not available. Return to the <a href="./">latest updates</a>.</p>`;
}

/**
 * Renders the full static site from already-validated records. Callers must
 * validate first; this function trusts its input shape and escapes all text.
 */
export function renderBriefing(records: PublishedStory[]): BriefingPage[] {
  const pages: BriefingPage[] = [];
  pages.push({
    path: 'index.html',
    html: renderPage({
      depth: 0,
      title: 'Latest updates',
      description: 'Verified cybersecurity developments explained for everyday technology users.',
      body: homeBody(records),
    }),
  });
  for (const topic of BRIEFING_TOPICS) {
    const topicRecords = records.filter((story) => story.topics.includes(topic.id));
    pages.push({
      path: `topics/${topic.id}/index.html`,
      html: renderPage({
        depth: 2,
        title: topic.label,
        description: `Approved CyberKiwi stories about ${topic.label.toLowerCase()}.`,
        body: topicBody(topic.label, topicRecords),
      }),
    });
  }
  for (const story of records) {
    pages.push({
      path: `stories/${story.slug}/index.html`,
      html: renderPage({
        depth: 2,
        title: story.title,
        description: story.whatChanged.text,
        body: storyBody(story),
      }),
    });
  }
  pages.push({
    path: '404.html',
    html: renderPage({
      depth: 0,
      title: 'Page not found',
      description: 'This CyberKiwi page is not available.',
      body: notFoundBody(),
      noindex: true,
    }),
  });
  return pages;
}

export interface BriefingBuildOptions {
  publishedDir: string;
  sourceRegisterPath: string;
  now?: Date;
}

/** Validates every record and source, then renders. Throws on any validation failure. */
export function buildBriefingPages(options: BriefingBuildOptions): BriefingPage[] {
  const records = validatePublishedDirectory(options);
  return renderBriefing(records);
}
