import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { createRawReadApiBoundary, rawReadApiConfig } from '../server/api/rawReadBoundary';
import { PRINCIPAL_LOCAL } from '../server/auth/middleware';
import { createEnrichmentStatsRouter } from '../server/enrichment/stats';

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

async function main(): Promise<void> {
  await check('public production config disables raw reads by default', () => {
    assert.deepEqual(rawReadApiConfig({ NODE_ENV: 'production' }), {
      enabled: false,
      publicBriefingDeployment: true,
    });
    assert.equal(rawReadApiConfig({ NODE_ENV: 'production', ENABLE_RAW_READ_API: 'true' }).enabled, false);
  });

  await check('raw reads require an explicit opt-in in every environment', () => {
    assert.equal(rawReadApiConfig({}).enabled, false);
    assert.equal(rawReadApiConfig({ NODE_ENV: 'development' }).enabled, false);
    assert.equal(rawReadApiConfig({ NODE_ENV: 'development', ENABLE_RAW_READ_API: 'true' }).enabled, true);
    assert.equal(
      rawReadApiConfig({ NODE_ENV: 'production', PUBLIC_BRIEFING_DEPLOYMENT: 'false' }).enabled,
      false,
    );
    assert.equal(
      rawReadApiConfig({ NODE_ENV: 'production', PUBLIC_BRIEFING_DEPLOYMENT: 'false', ENABLE_RAW_READ_API: 'true' }).enabled,
      true,
    );
  });

  await check('public boundary does not serve raw story or article routes', async () => {
    const app = express();
    app.use('/api/v1', createRawReadApiBoundary({} as any, { NODE_ENV: 'production' }));
    const server: Server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const { port } = server.address() as { port: number };
      for (const path of ['/stories', '/stories/00000000-0000-0000-0000-000000000000', '/articles']) {
        const response = await fetch(`http://127.0.0.1:${port}/api/v1${path}`);
        assert.equal(response.status, 404, path);
        assert.deepEqual(await response.json(), {
          success: false,
          error: { code: 'not_found', message: 'resource not found' },
        });
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await check('enabled raw reads require a signed-in principal', async () => {
    const app = express();
    app.use('/api/v1', createRawReadApiBoundary({} as any, {
      NODE_ENV: 'production',
      PUBLIC_BRIEFING_DEPLOYMENT: 'false',
      ENABLE_RAW_READ_API: 'true',
    }));
    const server: Server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const { port } = server.address() as { port: number };
      const response = await fetch(`http://127.0.0.1:${port}/api/v1/stories`);
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        success: false,
        error: { code: 'unauthorized', message: 'missing or invalid credentials' },
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await check('enabled raw reads serve bounded content to a signed-in principal', async () => {
    const app = express();
    app.use((req, res, next) => {
      res.locals[PRINCIPAL_LOCAL] = {
        sessionId: 'session',
        userId: 'user',
        email: 'user@example.com',
        role: 'USER',
        kind: 'WEB',
        csrfHash: null,
      };
      next();
    });
    app.use('/api/v1', createRawReadApiBoundary({ story: { findMany: async () => [] } } as any, {
      NODE_ENV: 'production',
      PUBLIC_BRIEFING_DEPLOYMENT: 'false',
      ENABLE_RAW_READ_API: 'true',
    }));
    const server: Server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const { port } = server.address() as { port: number };
      const response = await fetch(`http://127.0.0.1:${port}/api/v1/stories?limit=50`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, max-age=30, stale-while-revalidate=30');
      assert.equal(response.headers.get('vary'), 'Origin, Cookie, Authorization');
      assert.deepEqual(await response.json(), { success: true, items: [], nextCursor: null, hasMore: false });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await check('public enrichment stats require an admin session', async () => {
    const app = express();
    app.use('/api/v1/enrichment', createEnrichmentStatsRouter({} as any));
    const server: Server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const { port } = server.address() as { port: number };
      const response = await fetch(`http://127.0.0.1:${port}/api/v1/enrichment/stats`);
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { success: false, error: 'Sign in required' });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  if (failures > 0) process.exitCode = 1;
}

void main();
