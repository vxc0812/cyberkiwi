import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { BRIEFING_FONTS, buildBriefingPages } from '../server/publishing/briefingSite';

const root = resolve(process.cwd());
const outDir = resolve(root, 'dist', 'briefing');
const stagingDir = resolve(root, 'dist', 'briefing.next');

function main(): void {
  // Validation runs before anything is written, so a bad record leaves the last good output untouched.
  const pages = buildBriefingPages({
    publishedDir: resolve(root, 'content', 'published'),
    sourceRegisterPath: resolve(root, 'docs', 'source-register.json'),
  });

  const fontSources = BRIEFING_FONTS.map((font) => ({
    from: resolve(root, 'node_modules', '@fontsource', font.pkg, 'files', font.file),
    to: font.file,
  }));
  const missing = fontSources.find((font) => !existsSync(font.from));
  if (missing) {
    throw new Error(`Missing font file: ${missing.from}. Run npm install before building the briefing.`);
  }

  rmSync(stagingDir, { recursive: true, force: true });
  try {
    for (const page of pages) {
      const target = join(stagingDir, page.path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, page.html, 'utf8');
    }
    mkdirSync(join(stagingDir, 'fonts'), { recursive: true });
    for (const font of fontSources) {
      copyFileSync(font.from, join(stagingDir, 'fonts', font.to));
    }
    rmSync(outDir, { recursive: true, force: true });
    renameSync(stagingDir, outDir);
  } catch (error) {
    rmSync(stagingDir, { recursive: true, force: true });
    throw error;
  }
  console.log(`Built ${pages.length} briefing page${pages.length === 1 ? '' : 's'} into dist/briefing.`);
}

try {
  main();
} catch (error) {
  console.error(`Briefing build failed: ${(error as Error).message}`);
  process.exitCode = 1;
}
