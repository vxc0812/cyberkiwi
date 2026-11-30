import { resolve } from 'node:path';
import { validatePublishedDirectory } from '../server/publishing/published';

const root = resolve(process.cwd());

try {
  const records = validatePublishedDirectory({
    publishedDir: resolve(root, 'content', 'published'),
    sourceRegisterPath: resolve(root, 'docs', 'source-register.json'),
  });
  console.log(`Validated ${records.length} published record${records.length === 1 ? '' : 's'}; all sources are approved for public display.`);
} catch (error) {
  console.error(`Published content validation failed: ${(error as Error).message}`);
  process.exitCode = 1;
}
