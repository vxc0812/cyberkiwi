import assert from 'node:assert/strict';
import { MIN_AI_TOKEN_LENGTH, requireAiCaller } from '../server/aiGuard';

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

const GOOD_TOKEN = 'd'.repeat(MIN_AI_TOKEN_LENGTH);

function fakeDb() {
  const counts = new Map<string, number>();
  return {
    counts,
    $queryRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      const identity = String(values[0]);
      const limit = Number(values[values.length - 1]);
      const current = counts.get(identity) ?? 0;
      if (current >= limit) return [];
      counts.set(identity, current + 1);
      return [{ count: current + 1 }];
    },
  } as any;
}

function fakeReq(headers: Record<string, string>) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { headers: lower, get: (name: string) => lower[name.toLowerCase()] } as any;
}

function fakeRes(locals: Record<string, unknown> = {}) {
  const res: any = { statusCode: 200, body: undefined, headers: {} as Record<string, string>, locals };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  res.set = (k: string, v: string) => { res.headers[k] = v; return res; };
  return res;
}

async function run(middleware: ReturnType<typeof requireAiCaller>, req: any, res: any): Promise<boolean> {
  let called = false;
  await middleware(req, res, () => { called = true; });
  return called;
}

async function main(): Promise<void> {
  await check('AI access: requests without credentials are refused', async () => {
    const mw = requireAiCaller({ db: fakeDb(), platformKeyConfigured: () => true });
    const res = fakeRes();
    assert.equal(await run(mw, fakeReq({}), res), false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.headers['WWW-Authenticate'], 'Bearer');
  });

  await check('AI access: the desktop token is counted against desktop and platform budgets', async () => {
    const savedToken = process.env.AI_ACCESS_TOKEN;
    process.env.AI_ACCESS_TOKEN = GOOD_TOKEN;
    const db = fakeDb();
    try {
      const mw = requireAiCaller({ db, platformKeyConfigured: () => true, limits: { desktopPerDay: 1, platformPerDay: 10 } });
      const res = fakeRes();
      assert.equal(await run(mw, fakeReq({ Authorization: `Bearer ${GOOD_TOKEN}` }), res), true);
      assert.equal(res.locals.aiCaller.kind, 'desktop');
      const second = fakeRes();
      assert.equal(await run(mw, fakeReq({ Authorization: `Bearer ${GOOD_TOKEN}` }), second), false);
      assert.equal(second.statusCode, 429);
    } finally {
      if (savedToken === undefined) delete process.env.AI_ACCESS_TOKEN;
      else process.env.AI_ACCESS_TOKEN = savedToken;
    }
  });

  await check('AI access: a signed-in user is counted per user and requires the platform key', async () => {
    const principal = { sessionId: 's', userId: 'user-1', email: 'a@b.co', role: 'USER', kind: 'WEB' };
    const db = fakeDb();
    const mw = requireAiCaller({ db, platformKeyConfigured: () => true, limits: { userPerDay: 1, platformPerDay: 10 } });
    assert.equal(await run(mw, fakeReq({}), fakeRes({ principal })), true);
    const again = fakeRes({ principal });
    assert.equal(await run(mw, fakeReq({}), again), false);
    assert.equal(again.statusCode, 429);
    assert.equal(db.counts.get('user:user-1'), 1);

    const off = requireAiCaller({ db: fakeDb(), platformKeyConfigured: () => false });
    const unavailable = fakeRes({ principal });
    assert.equal(await run(off, fakeReq({}), unavailable), false);
    assert.equal(unavailable.statusCode, 503);
  });

  await check('AI access: user-key headers cannot bypass authentication', async () => {
    const mw = requireAiCaller({ db: fakeDb(), platformKeyConfigured: () => true });
    const res = fakeRes();
    assert.equal(await run(mw, fakeReq({ 'X-Obsolete-AI-Key': 'obsolete-key' }), res), false);
    assert.equal(res.statusCode, 401);
  });

  if (failures > 0) {
    console.log(`\n${failures} AI access check(s) failed.`);
    process.exitCode = 1;
  }
}

main();
