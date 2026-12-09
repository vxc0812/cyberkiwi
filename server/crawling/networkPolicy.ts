import http from 'http';
import https from 'https';
import { URL } from 'url';
import { ResponseWithUrl } from '@crawlee/http-client';
import type { IHttpClient, SendRequestOptions } from '@crawlee/types';
import { safeLookup, validateOutboundUrl } from '../netSafety';

const DEFAULT_MAX_BYTES = 3 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_USER_AGENT = 'CyberKiwi/0.2 (+https://cyberkiwi.app)';
const ALLOWED_METHODS = new Set(['GET', 'HEAD']);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export interface CrawleeNetworkPolicyOptions {
  allowedHosts: readonly string[];
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  userAgent?: string;
}

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

function hostAllowed(hostname: string, allowedHosts: readonly string[]): boolean {
  const host = normalizeHost(hostname);
  return allowedHosts.some((entry) => {
    const allowed = normalizeHost(entry);
    if (allowed.startsWith('*.')) return host.endsWith(allowed.slice(1)) && host !== allowed.slice(2);
    return host === allowed;
  });
}

function headerRecord(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, name) => {
    result[name] = value;
  });
  return result;
}

function responseHeaders(headers: http.IncomingHttpHeaders): Headers {
  const result = new Headers();
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((item) => result.append(name, item));
    else result.set(name, value);
  }
  return result;
}

function timeoutError(): Error {
  return new Error('Crawlee request timed out');
}

function abortError(): Error {
  return new Error('Crawlee request aborted');
}

/**
 * Shared source allowlist and resource policy for Crawlee HTTP requests.
 * This class does not perform network I/O by itself.
 */
export class CrawleeNetworkPolicy {
  readonly allowedHosts: readonly string[];
  readonly maxBytes: number;
  readonly timeoutMs: number;
  readonly maxRedirects: number;
  readonly userAgent: string;

  constructor(options: CrawleeNetworkPolicyOptions) {
    if (options.allowedHosts.length === 0) throw new RangeError('Crawlee allowedHosts cannot be empty');
    if (!Number.isInteger(options.maxBytes ?? DEFAULT_MAX_BYTES) || (options.maxBytes ?? DEFAULT_MAX_BYTES) <= 0) {
      throw new RangeError('Crawlee maxBytes must be a positive integer');
    }
    if (!Number.isInteger(options.timeoutMs ?? DEFAULT_TIMEOUT_MS) || (options.timeoutMs ?? DEFAULT_TIMEOUT_MS) <= 0) {
      throw new RangeError('Crawlee timeoutMs must be a positive integer');
    }
    if (!Number.isInteger(options.maxRedirects ?? DEFAULT_MAX_REDIRECTS) || (options.maxRedirects ?? DEFAULT_MAX_REDIRECTS) < 0) {
      throw new RangeError('Crawlee maxRedirects must be a non-negative integer');
    }

    this.allowedHosts = options.allowedHosts.map(normalizeHost);
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  }

  validateUrl(urlString: string): URL {
    const result = validateOutboundUrl(urlString);
    if (!result.valid || !result.url) throw new Error(`Crawlee URL blocked: ${result.error ?? 'invalid URL'}`);

    const hostname = result.url.hostname.replace(/^\[|\]$/g, '');
    if (!hostAllowed(hostname, this.allowedHosts)) {
      throw new Error(`Crawlee host blocked by source allowlist: ${hostname}`);
    }
    return result.url;
  }

  validateRequest(request: Request): { url: URL; method: string; headers: Headers } {
    const method = request.method.toUpperCase();
    if (!ALLOWED_METHODS.has(method)) throw new Error(`Crawlee method not allowed: ${method}`);
    if (request.body) throw new Error('Crawlee request bodies are not allowed in the source lane');

    const headers = new Headers(request.headers);
    for (const name of ['authorization', 'proxy-authorization', 'cookie']) {
      if (headers.has(name)) throw new Error(`Crawlee credential header is not allowed: ${name}`);
    }
    headers.set('user-agent', headers.get('user-agent') ?? this.userAgent);
    headers.set('accept-encoding', 'identity');
    return { url: this.validateUrl(request.url), method, headers };
  }

  validateRedirect(currentUrl: string, location: string): URL {
    let nextUrl: URL;
    try {
      nextUrl = new URL(location, currentUrl);
    } catch {
      throw new Error('Crawlee redirect URL is invalid');
    }
    return this.validateUrl(nextUrl.toString());
  }

  assertContentLength(contentLength: string | null): void {
    if (!contentLength) return;
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > this.maxBytes) {
      throw new Error(`Crawlee response exceeds ${this.maxBytes} byte limit`);
    }
  }

  assertBodyLength(length: number): void {
    if (length > this.maxBytes) throw new Error(`Crawlee response exceeds ${this.maxBytes} byte limit`);
  }
}

/**
 * Crawlee HTTP client that applies CyberKiwi URL, DNS, redirect, credential,
 * timeout, and response-size rules to every request and redirect hop.
 */
export class CrawleePolicyHttpClient implements IHttpClient {
  constructor(private readonly policy: CrawleeNetworkPolicy) {}

  async sendRequest(request: Request, options: SendRequestOptions = {}): Promise<Response> {
    if (options.proxyUrl || options.session?.proxyInfo?.url) {
      throw new Error('Crawlee proxies are not enabled by the CyberKiwi source lane');
    }
    if (options.ignoreTlsErrors || options.session?.proxyInfo?.ignoreTlsErrors) {
      throw new Error('Crawlee TLS verification cannot be disabled by the CyberKiwi source lane');
    }

    const validated = this.policy.validateRequest(request);
    let currentUrl = validated.url.toString();
    let method = validated.method;
    const headers = validated.headers;
    const deadline = Date.now() + (options.timeoutMillis ?? this.policy.timeoutMs);

    for (let redirects = 0; ; redirects++) {
      const response = await this.requestOnce(currentUrl, method, headers, options.signal ?? request.signal, deadline);
      if (!REDIRECT_STATUSES.has(response.status) || !response.headers.get('location')) return response;
      if (redirects >= this.policy.maxRedirects) throw new Error(`Too many Crawlee redirects (max ${this.policy.maxRedirects})`);

      const nextUrl = this.policy.validateRedirect(currentUrl, response.headers.get('location')!);
      response.body?.cancel().catch(() => undefined);
      currentUrl = nextUrl.toString();
      if (response.status === 303 || ((response.status === 301 || response.status === 302) && method === 'POST')) method = 'GET';
    }
  }

  private requestOnce(urlString: string, method: string, headers: Headers, signal: AbortSignal | undefined, deadline: number): Promise<Response> {
    const target = this.policy.validateUrl(urlString);
    const remaining = deadline - Date.now();
    if (remaining <= 0) return Promise.reject(timeoutError());
    const transport = target.protocol === 'https:' ? https : http;

    return new Promise<Response>((resolve, reject) => {
      let settled = false;
      let timer: NodeJS.Timeout | undefined;
      let request: http.ClientRequest;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn();
      };
      const fail = (error: Error) => finish(() => reject(error));
      const onAbort = () => {
        fail(abortError());
        request.destroy();
      };

      if (signal?.aborted) return fail(abortError());
      request = transport.request(target, {
        method,
        headers: headerRecord(headers),
        lookup: safeLookup as any,
        timeout: remaining,
      }, (response) => {
        const responseHeadersValue = responseHeaders(response.headers);
        this.policy.assertContentLength(responseHeadersValue.get('content-length'));
        const chunks: Buffer[] = [];
        let total = 0;

        response.on('data', (chunk: Buffer) => {
          total += chunk.length;
          try {
            this.policy.assertBodyLength(total);
          } catch (error) {
            fail(error as Error);
            response.destroy();
            return;
          }
          chunks.push(chunk);
        });
        response.on('aborted', () => fail(new Error('Crawlee response aborted')));
        response.on('error', (error) => fail(error));
        response.on('end', () => finish(() => resolve(new ResponseWithUrl(
          method === 'HEAD' ? null : Buffer.concat(chunks),
          {
            status: response.statusCode ?? 0,
            statusText: response.statusMessage ?? '',
            headers: responseHeadersValue,
            url: target.toString(),
          },
        ))));
      });

      timer = setTimeout(() => {
        fail(timeoutError());
        request.destroy();
      }, remaining);
      request.on('timeout', () => {
        fail(timeoutError());
        request.destroy();
      });
      request.on('error', (error) => fail(error));
      signal?.addEventListener('abort', onAbort, { once: true });
      request.end();
    });
  }
}
