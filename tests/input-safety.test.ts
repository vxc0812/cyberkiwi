import assert from 'node:assert/strict';
import { normalizeEmail } from '../server/auth/password';
import { rotateRefreshToken } from '../server/auth/session';
import { hasControlCharacters, platformFromInput } from '../server/devices/routes';
import { asyncRoute } from '../server/http/asyncRoute';
import { FeedParseError, parseFeedBounded } from '../server/feedParser';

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

// A database stand-in that fails on any use. The refresh check must reject bad input before reaching it.
const untouchableDb = new Proxy({} as any, {
  get() {
    throw new Error('database was used for invalid input');
  },
});

async function main(): Promise<void> {
  await check('normal email addresses still normalize', () => {
    assert.equal(normalizeEmail('  Person@Example.COM '), 'person@example.com');
  });

  await check('emails with NUL or other control characters are rejected', () => {
    assert.equal(normalizeEmail('a\u0000@b.co'), null);
    assert.equal(normalizeEmail('a\u0007@b.co'), null);
    assert.equal(normalizeEmail('a\u007f@b.co'), null);
  });

  await check('non-string refresh tokens are rejected before any database access', async () => {
    for (const value of [1, { a: 1 }, ['x'], true, null, undefined]) {
      const outcome = await rotateRefreshToken(untouchableDb, value as any);
      assert.equal(outcome.ok, false);
    }
  });

  await check('platform names resolve only from listed keys, never inherited ones', () => {
    assert.equal(platformFromInput('iOS'), 'IOS');
    assert.equal(platformFromInput('android'), 'ANDROID');
    assert.equal(platformFromInput('web'), 'WEB');
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'ios ', '', 42]) {
      assert.equal(platformFromInput(name as any), null, String(name));
    }
  });

  await check('push tokens and app versions with control characters are detected', () => {
    assert.equal(hasControlCharacters('abc\u0000def'), true);
    assert.equal(hasControlCharacters('plain-token-value-1234'), false);
  });

  await check('an async route rejection is passed to next(), not left unhandled', async () => {
    const boom = new Error('boom');
    const handler = asyncRoute(async () => {
      throw boom;
    });
    const received = await new Promise<unknown>((resolve) => {
      handler({} as any, {} as any, (err?: unknown) => resolve(err));
    });
    assert.equal(received, boom);
  });

  await check('a feed with deeply nested item fields is rejected quickly, not parsed to the end', () => {
    const nested = '<title>'.repeat(5_000) + 'x' + '</title>'.repeat(5_000);
    const xml = `<rss><channel><item>${nested}</item></channel></rss>`;
    const started = performance.now();
    assert.throws(() => parseFeedBounded(xml), (err: any) => err instanceof FeedParseError);
    assert.ok(performance.now() - started < 1_000, 'parse should stop at the depth limit');
  });

  await check('a successful async route does not call next()', async () => {
    let nextCalled = false;
    const handler = asyncRoute(async () => {});
    await new Promise<void>((resolve) => {
      handler({} as any, {} as any, () => {
        nextCalled = true;
      });
      setTimeout(resolve, 10);
    });
    assert.equal(nextCalled, false);
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
