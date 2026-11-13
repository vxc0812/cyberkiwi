import dns from 'dns';
import http from 'http';
import https from 'https';
import net from 'net';
import { URL } from 'url';

// Shared outbound-network safety. Every server-side fetch (feeds, validation,
// article extraction and the Phase 1 ingestion worker) MUST use safeFetchText.

/**
 * True if an IP address (IPv4 or IPv6, including IPv4-mapped IPv6) is private,
 * loopback, link-local, multicast, documentation or otherwise reserved.
 * Anything that is not a parseable IP is treated as unsafe (fail closed).
 */
export function isPrivateAddress(ip: string): boolean {
  let addr = ip.toLowerCase().replace(/^\[|\]$/g, '');
  const mappedDotted = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedDotted) addr = mappedDotted[1];
  const mappedHex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    addr = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }

  if (net.isIPv4(addr)) {
    const [a, b, c] = addr.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||           // 192.0.0.0/24 IETF protocol assignments
      (a === 192 && b === 0 && c === 2) ||           // 192.0.2.0/24 documentation (TEST-NET-1)
      (a === 198 && b === 51 && c === 100) ||        // 198.51.100.0/24 documentation (TEST-NET-2)
      (a === 203 && b === 0 && c === 113) ||         // 203.0.113.0/24 documentation (TEST-NET-3)
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }

  if (net.isIPv6(addr)) {
    const groups = addr.split(':');
    const first = parseInt(groups[0] || '0', 16);
    if (first === 0) return true;
    if ((first & 0xfe00) === 0xfc00) return true;
    if ((first & 0xffc0) === 0xfe80) return true;
    if ((first & 0xffc0) === 0xfec0) return true;
    if ((first & 0xff00) === 0xff00) return true;
    if (first === 0x2001 && groups[1]?.toLowerCase() === 'db8') return true;
    return false;
  }

  return true;
}

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 5;
const USER_AGENT = 'CyberKiwi/0.2 (+https://cyberkiwi.app)';
// Allowed schemes for outbound requests
const ALLOWED_SCHEMES = ['http:', 'https:'];

/**
 * DNS lookup hook used for every outbound connection. It resolves the host,
 * rejects the whole lookup if ANY returned address is private, and returns the
 * validated address(es) to the socket. Because validation and connection use the
 * same lookup result, a rebinding DNS server cannot swap in a private IP later.
 */
function safeLookup(hostname: string, options: any, callback: any): void {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addrs) => {
    if (err) return callback(err);
    if (!addrs || addrs.length === 0 || addrs.some((a) => isPrivateAddress(a.address))) {
      return callback(new Error('Blocked: host resolves to a private or reserved address'));
    }
    if (options && options.all) return callback(null, addrs);
    return callback(null, addrs[0].address, addrs[0].family);
  });
}

/** Validate URL against SSRF and format requirements */
export function validateOutboundUrl(urlString: string): { valid: boolean; error?: string; url?: URL } {
  if (!urlString || typeof urlString !== 'string') {
    return { valid: false, error: 'URL is required' };
  }
  if (urlString.length > MAX_URL_LENGTH) {
    return { valid: false, error: `URL exceeds maximum length of ${MAX_URL_LENGTH}` };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  // Scheme check
  if (!ALLOWED_SCHEMES.includes(parsed.protocol)) {
    return { valid: false, error: `Scheme ${parsed.protocol} not allowed` };
  }

  // Hostname validation (string-level; DNS-level checks happen in safeLookup)
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { valid: false, error: 'Missing hostname' };
  }

  const lowerHost = hostname.toLowerCase();
  if (lowerHost === 'localhost' || lowerHost.endsWith('.localhost') || lowerHost.endsWith('.local') || lowerHost.endsWith('.internal')) {
    return { valid: false, error: 'Local hostnames not allowed' };
  }

  // IP literals are checked directly; names are checked after DNS resolution
  if (net.isIP(hostname) && isPrivateAddress(hostname)) {
    return { valid: false, error: 'Private IP addresses not allowed' };
  }

  return { valid: true, url: parsed };
}

export interface SafeTextResponse { ok: boolean; status: number; text: string; etag?: string; lastModified?: string; }

interface SafeFetchOptions {
  headers?: Record<string, string>;
  maxBytes: number;
  timeoutMs: number;
}

/**
 * Outbound GET with: scheme/host validation, DNS-pinned SSRF lookup, manual
 * redirect validation (each hop re-checked), a hard byte cap and a timeout.
 * Returns decoded text. Used for RSS, validation and article extraction.
 */
export function safeFetchText(urlString: string, opts: SafeFetchOptions, redirects = 0): Promise<SafeTextResponse> {
  const validation = validateOutboundUrl(urlString);
  if (!validation.valid || !validation.url) {
    return Promise.reject(new Error(validation.error || 'Invalid URL'));
  }
  const target = validation.url;
  const lib = target.protocol === 'https:' ? https : http;

  return new Promise<SafeTextResponse>((resolve, reject) => {
    const req = lib.request(
      target,
      {
        method: 'GET',
        headers: { 'User-Agent': USER_AGENT, ...(opts.headers || {}) },
        lookup: safeLookup as any,
        timeout: opts.timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0;

        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirects >= MAX_REDIRECTS) return reject(new Error(`Too many redirects (max ${MAX_REDIRECTS})`));
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, target).toString();
          } catch {
            return reject(new Error('Invalid redirect URL'));
          }
          safeFetchText(nextUrl, opts, redirects + 1).then(resolve, reject);
          return;
        }

        const declared = Number(res.headers['content-length'] || 0);
        if (declared > opts.maxBytes) {
          res.destroy();
          return reject(new Error('Response exceeds size limit'));
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > opts.maxBytes) {
            res.destroy(new Error('Response exceeds size limit'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () => {
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text: Buffer.concat(chunks).toString("utf8"),
            etag: typeof res.headers.etag === "string" ? res.headers.etag : undefined,
            lastModified: typeof res.headers["last-modified"] === "string" ? res.headers["last-modified"] : undefined,
          });
        });
      }
    );

    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    req.end();
  });
}
