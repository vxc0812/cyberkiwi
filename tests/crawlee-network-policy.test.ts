import assert from 'node:assert/strict';
import { CrawleeNetworkPolicy, CrawleePolicyHttpClient } from '../server/crawling/networkPolicy';
import { safeLookup } from '../server/netSafety';

const policy = new CrawleeNetworkPolicy({
  allowedHosts: ['msrc-blog.microsoft.com', 'www.microsoft.com'],
  maxBytes: 1024,
  timeoutMs: 5000,
  maxRedirects: 2,
});

function it_(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log(`✅ [PASS] ${name}`))
    .catch((error) => {
      console.log(`❌ [FAIL] ${name}: ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    });
}

async function run(): Promise<void> {
  await it_('allows the approved MSRC hosts', () => {
    assert.equal(policy.validateUrl('https://msrc-blog.microsoft.com/').hostname, 'msrc-blog.microsoft.com');
    assert.equal(policy.validateUrl('https://www.microsoft.com/en-us/msrc/blog/').hostname, 'www.microsoft.com');
  });

  await it_('rejects hosts outside the source allowlist', () => {
    assert.throws(() => policy.validateUrl('https://evil.example/'), /allowlist/);
  });

  await it_('rejects private IP literals and URL credentials', () => {
    assert.throws(() => policy.validateUrl('http://127.0.0.1/'), /Private IP/);
    assert.throws(() => policy.validateUrl('https://user:pass@msrc-blog.microsoft.com/'), /Credentials/);
  });

  await it_('rejects DNS results that resolve to a private address', async () => {
    await assert.rejects(
      new Promise((resolve, reject) => safeLookup('localhost', {}, (error: Error | null, address: unknown) => {
        if (error) reject(error);
        else resolve(address);
      })),
      /private or reserved address/,
    );
  });

  await it_('rejects non-read methods and credential headers', () => {
    assert.throws(() => policy.validateRequest(new Request('https://msrc-blog.microsoft.com/', { method: 'POST' })), /method not allowed/);
    assert.throws(() => policy.validateRequest(new Request('https://msrc-blog.microsoft.com/', { headers: { cookie: 'sid=secret' } })), /credential header/);
    const validated = policy.validateRequest(new Request('https://msrc-blog.microsoft.com/'));
    assert.equal(validated.headers.get('accept-encoding'), 'identity');
    assert.equal(validated.headers.get('user-agent'), 'CyberKiwi/0.2 (+https://cyberkiwi.app)');
  });

  await it_('validates each redirect against the allowlist', () => {
    assert.equal(policy.validateRedirect('https://msrc-blog.microsoft.com/', 'https://www.microsoft.com/en-us/msrc/blog/').hostname, 'www.microsoft.com');
    assert.throws(() => policy.validateRedirect('https://msrc-blog.microsoft.com/', 'https://evil.example/'), /allowlist/);
    assert.throws(() => policy.validateRedirect('https://msrc-blog.microsoft.com/', 'http://127.0.0.1/'), /Private IP/);
  });

  await it_('enforces declared and streamed response limits', () => {
    assert.doesNotThrow(() => policy.assertContentLength('1024'));
    assert.throws(() => policy.assertContentLength('1025'), /1024 byte limit/);
    assert.doesNotThrow(() => policy.assertBodyLength(1024));
    assert.throws(() => policy.assertBodyLength(1025), /1024 byte limit/);
  });

  await it_('rejects unsupported proxy and TLS overrides before network I/O', async () => {
    const client = new CrawleePolicyHttpClient(policy);
    await assert.rejects(
      client.sendRequest(new Request('https://msrc-blog.microsoft.com/'), { proxyUrl: 'http://proxy.example:8080' }),
      /proxies are not enabled/,
    );
    await assert.rejects(
      client.sendRequest(new Request('https://msrc-blog.microsoft.com/'), { ignoreTlsErrors: true }),
      /TLS verification cannot be disabled/,
    );
    await assert.rejects(
      client.sendRequest(new Request('https://msrc-blog.microsoft.com/'), {
        session: { proxyInfo: { url: 'http://proxy.example:8080' } } as never,
      }),
      /proxies are not enabled/,
    );
    await assert.rejects(
      client.sendRequest(new Request('https://msrc-blog.microsoft.com/'), {
        session: { proxyInfo: { ignoreTlsErrors: true } } as never,
      }),
      /TLS verification cannot be disabled/,
    );
    await assert.rejects(
      client.sendRequest(new Request('https://msrc-blog.microsoft.com/'), { signal: AbortSignal.abort() }),
      /aborted/,
    );
  });
}

void run();
