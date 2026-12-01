/**
 * Operator command for breaking-alert trust. Run from the server machine, with DATABASE_URL set.
 *
 *   npm run feed:trust -- grant  --feed <url> --register-id <id> --actor <name>
 *   npm run feed:trust -- revoke --feed <url> --actor <name> [--register-id <id>]
 *
 * "grant" needs an approved source-register entry with the breaking-alerts use, matching the feed's source slug.
 * There is no web route for this. Every change is written to FeedTrustChange.
 */
import '../ingestion/loadEnv';
import { resolve } from 'node:path';
import { closePrisma, getPrisma } from '../db/client';
import { validateSourceRegisterFile } from '../publishing/published';
import { setFeedTrust, TrustRefused } from './trust';

function flag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

async function main(): Promise<number> {
  const [command, ...args] = process.argv.slice(2);
  if (command !== 'grant' && command !== 'revoke') {
    console.error('usage: feed:trust -- grant|revoke --feed <url> [--register-id <id>] --actor <name>');
    return 1;
  }
  const feedUrl = flag(args, '--feed');
  const actor = flag(args, '--actor');
  const registerId = flag(args, '--register-id') ?? '';
  if (!feedUrl || !actor) {
    console.error('--feed and --actor are required');
    return 1;
  }
  if (command === 'grant' && !registerId) {
    console.error('--register-id is required to grant trust');
    return 1;
  }

  const now = new Date();
  const register = validateSourceRegisterFile(resolve(process.cwd(), 'docs', 'source-register.json'), now);
  const db = getPrisma();
  try {
    const result = await setFeedTrust(db, {
      feedUrl,
      trusted: command === 'grant',
      registerId,
      actor,
      register,
      now,
    });
    console.log(`${result.trusted ? 'granted' : 'revoked'} breaking-alert trust for feed ${result.feedId}`);
    return 0;
  } catch (err) {
    if (err instanceof TrustRefused) {
      console.error(`refused: ${err.message}`);
      return 2;
    }
    throw err;
  } finally {
    await closePrisma();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(async (err) => {
    console.error('feed:trust failed:', (err as Error).message);
    await closePrisma();
    process.exitCode = 1;
  });
