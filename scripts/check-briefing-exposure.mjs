// Exposure checks for the public briefing. Run after `npm run build`.
//   1. Static briefing output (dist/briefing) served as its own site.
//   2. Production Express bundle (dist/server.cjs) with the raw-read boundary in public mode.
// Exits 1 if any check fails. Uses only Node built-ins plus the built output.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const briefingDir = join(root, 'dist', 'briefing');
const serverBundle = join(root, 'dist', 'server.cjs');
const types = { '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2' };

let failures = 0;
function check(name, ok, detail = '') {
  if (ok) console.log(`PASS ${name}`);
  else {
    failures++;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
  }
}

function listHtml(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listHtml(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

function startStaticServer(dir) {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(dir, path));
      if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        res.end(readFileSync(join(dir, '404.html')));
        return;
      }
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolveServer({ server, port: server.address().port }));
  });
}

async function get(base, path) {
  const res = await fetch(base + path, { redirect: 'manual' });
  return { status: res.status, type: res.headers.get('content-type') ?? '', body: await res.text() };
}

async function checkStatic() {
  console.log('\n== Static briefing (dist/briefing) ==');
  if (!existsSync(join(briefingDir, 'index.html'))) {
    check('briefing output exists', false, 'run npm run build first');
    return;
  }
  for (const file of listHtml(briefingDir)) {
    const html = readFileSync(file, 'utf8');
    const rel = file.slice(briefingDir.length + 1).replace(/\\/g, '/');
    check(`${rel} has no API references`, !html.includes('/api/'));
    check(`${rel} has no scripts`, !/<script/i.test(html));
  }

  const { server, port } = await startStaticServer(briefingDir);
  const base = `http://127.0.0.1:${port}`;
  try {
    check('home page is served', (await get(base, '/')).status === 200);
    const storiesDir = join(briefingDir, 'stories');
    const slugs = existsSync(storiesDir) ? readdirSync(storiesDir) : [];
    for (const slug of slugs) {
      const res = await get(base, `/stories/${slug}/`);
      check(`story ${slug} is served`, res.status === 200);
    }
    for (const path of ['/api/v1/stories', '/api/v1/stories/anything', '/api/v1/articles', '/stories/no-such-story/']) {
      const res = await get(base, path);
      check(`${path} is not served`, res.status === 404, `got ${res.status}`);
      if (path.startsWith('/stories/')) check('unknown story returns the 404 page', res.body.includes('Page not found'));
    }
  } finally {
    server.close();
  }
}

async function waitForServer(base, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) return false;
    try {
      await fetch(base + '/');
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  return false;
}

async function checkExpress() {
  console.log('\n== Express bundle in public mode (dist/server.cjs) ==');
  if (!existsSync(serverBundle)) {
    check('server bundle exists', false, 'run npm run build first');
    return;
  }
  const port = 18000 + Math.floor(Math.random() * 1000);
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [serverBundle], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (d) => (logs += d));
  child.stderr.on('data', (d) => (logs += d));
  try {
    const up = await waitForServer(base, child, 30000);
    check('production server starts', up, logs.slice(-400));
    if (!up) return;
    for (const path of ['/api/v1/stories', '/api/v1/stories/00000000-0000-4000-8000-000000000000', '/api/v1/articles']) {
      const res = await get(base, path);
      const json = res.type.includes('application/json');
      check(`${path} is a JSON 404`, res.status === 404 && json, `got ${res.status} ${res.type}`);
      check(`${path} returns no story data`, !/"stories"|"articles"|"items"/.test(res.body));
    }
    const stats = await get(base, '/api/v1/enrichment/stats');
    check('enrichment stats requires a session', stats.status === 401 || stats.status === 403, `got ${stats.status}`);
    const rss = await get(base, '/api/rss?url=http://example.com');
    console.log(`INFO /api/rss responds ${rss.status}: a public fetch proxy. Keep the Express server off the public briefing host.`);
  } finally {
    child.kill();
  }
}

await checkStatic();
await checkExpress();
console.log(failures === 0 ? '\nAll briefing exposure checks passed.' : `\n${failures} exposure check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
