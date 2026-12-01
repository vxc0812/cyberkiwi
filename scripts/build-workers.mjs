// Bundles the long-running and Railway cron worker entry points.
// Keeping these as plain Node artifacts means worker services do not need tsx at runtime.
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workers = [
  ['ingest', 'server/ingestion/run-worker.ts'],
  ['enrich', 'server/enrichment/run-worker.ts'],
  ['push', 'server/push/run-worker.ts'],
];

await Promise.all(
  workers.map(([name, entry]) =>
    build({
      entryPoints: [join(root, entry)],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      packages: 'external',
      sourcemap: true,
      outfile: join(root, 'dist', 'workers', `${name}.cjs`),
      banner: {
        // The generated Prisma client reads import.meta.url. A CJS bundle has none, so supply the bundle's own URL.
        js: 'var __importMetaUrl = require("url").pathToFileURL(__filename).href;',
      },
      define: {
        'process.env.NODE_ENV': '"production"',
        'import.meta.url': '__importMetaUrl',
      },
    })
  )
);

console.log(`Bundled ${workers.length} worker artifacts into dist/workers/.`);
