// Bundles server.ts into dist/server.cjs for production.
// Uses the esbuild JS API so the NODE_ENV define avoids shell-quoting issues on Windows.
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: [join(root, 'server.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  sourcemap: true,
  outfile: join(root, 'dist', 'server.cjs'),
  banner: {
    // The generated Prisma client reads import.meta.url. A CJS bundle has none, so supply the bundle's own URL.
    js: 'var __importMetaUrl = require("url").pathToFileURL(__filename).href;',
  },
  define: {
    // Fold the dev branch (vite middleware) out of the production bundle.
    'process.env.NODE_ENV': '"production"',
    'import.meta.url': '__importMetaUrl',
  },
});

console.log('Bundled dist/server.cjs (production)');
