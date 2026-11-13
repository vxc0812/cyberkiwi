import express, { Request, Response as ExpressResponse, NextFunction } from 'express';
import path from 'path';
import Parser from 'rss-parser';
import { GoogleGenAI } from '@google/genai';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import DOMPurify from 'dompurify';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { URL } from 'url';
import { createHash } from 'crypto';
import dns from 'dns';
import http from 'http';
import https from 'https';
import net from 'net';
import { isPrivateAddress } from './server/netSafety';

// ============================================================================
// CONFIGURATION & CONSTANTS
// ============================================================================

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const HOST = IS_PRODUCTION ? '127.0.0.1' : '0.0.0.0';
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || (IS_PRODUCTION ? 'https://cyberkiwi.app' : '*');
const MAX_URL_LENGTH = 2048;
const MAX_BODY_SIZE = '100kb';
const RSS_FETCH_TIMEOUT_MS = 8000;
const ARTICLE_FETCH_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 5;
const MAX_RSS_BYTES = 2 * 1024 * 1024;        // 2 MB per feed document
const MAX_ARTICLE_BYTES = 3 * 1024 * 1024;    // 3 MB per article page
const MAX_ITEM_HTML_CHARS = 64 * 1024;        // per-item content cap
const MAX_ITEMS_PER_FEED = 200;
const USER_AGENT = 'CyberKiwi/0.2 (+https://cyberkiwi.app)';

// Trusted reverse-proxy hops. 0 (default) means the socket address is used
// for rate limiting; only set this when exactly that many proxies sit in front.
const TRUST_PROXY_HOPS = Number(process.env.TRUST_PROXY_HOPS || 0);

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

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/** Validate URL against SSRF and format requirements */
function validateOutboundUrl(urlString: string): { valid: boolean; error?: string; url?: URL } {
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

interface SafeTextResponse { ok: boolean; status: number; text: string; }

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
function safeFetchText(urlString: string, opts: SafeFetchOptions, redirects = 0): Promise<SafeTextResponse> {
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
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    req.end();
  });
}

/** Cap for individual feed item HTML/text to protect memory. */
function capItemHtml(value: string): string {
  return value.length > MAX_ITEM_HTML_CHARS ? value.slice(0, MAX_ITEM_HTML_CHARS) : value;
}

/** Generate content hash for deduplication */
function contentHash(text: string): string {
  return createHash('sha256').update(text.trim().toLowerCase()).digest('hex').substring(0, 16);
}

/** Simple heuristic sentiment analyzer */
function calculateSentiment(text: string): 'positive' | 'negative' | 'neutral' {
  const lower = text.toLowerCase();
  const posWords = ['sucesso', 'cresce', 'lucro', 'recorde', 'avanço', 'alta', 'inovação', 'vitória', 'ganho', 'lançado', 'revolução', 'supera', 'bom'];
  const negWords = ['queda', 'crise', 'alerta', 'morte', 'risco', 'prejuízo', 'falha', 'ataque', 'crime', 'violência', 'guerra', 'ameaça', 'multa', 'processo'];

  let posCount = 0;
  let negCount = 0;
  posWords.forEach(w => { if (lower.includes(w)) posCount++; });
  negWords.forEach(w => { if (lower.includes(w)) negCount++; });

  if (posCount > negCount) return 'positive';
  if (negCount > posCount) return 'negative';
  return 'neutral';
}

// ============================================================================
// EXPRESS APP SETUP
// ============================================================================

const app = express();

// Trust X-Forwarded-For only when explicitly deployed behind N trusted proxies.
// Otherwise clients could spoof their IP and bypass rate limiting.
app.set('trust proxy', TRUST_PROXY_HOPS > 0 ? TRUST_PROXY_HOPS : false);

// Body parser with size limit
app.use(express.json({ limit: MAX_BODY_SIZE }));
app.use(express.urlencoded({ extended: true, limit: MAX_BODY_SIZE }));

// Security headers
app.use((req: Request, res: ExpressResponse, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CORS - restrictive in production, permissive in dev
app.use((req: Request, res: ExpressResponse, next: NextFunction) => {
  const origin = req.headers.origin;
  
  if (IS_PRODUCTION) {
    // Production: exact match only
    if (origin === ALLOWED_ORIGIN) {
      res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'false');
  } else {
    // Development: allow all for local testing
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: IS_PRODUCTION ? 60 : 300, // requests per window
  message: { success: false, error: 'Too many requests, please slow down' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || 'unknown'),
  skip: (req) => req.path === '/health', // Don't rate limit health checks
});
app.use('/api/', apiLimiter);

// Stricter rate limit for AI endpoints
const aiLimiter = rateLimit({
  keyGenerator: (req) => ipKeyGenerator(req.ip || 'unknown'),
  windowMs: 60 * 1000,
  max: IS_PRODUCTION ? 10 : 30,
  message: { success: false, error: 'AI rate limit exceeded' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/gemini/', aiLimiter);

// ============================================================================
// RSS PARSER CONFIGURATION
// ============================================================================

const rssParser = new Parser({
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail', { keepArray: true }],
      ['media:group', 'mediaGroup'],
      ['enclosure', 'enclosure', { keepArray: true }],
      ['content:encoded', 'contentEncoded'],
      ['image', 'image'],
      ['thumbnail', 'thumbnail'],
      ['thumb', 'thumb'],
      ['og:image', 'ogImage'],
      ['twitter:image', 'twitterImage'],
    ],
  },
  timeout: 4500,
});

// In-memory caches (will be replaced by DB in Phase 1)
interface CacheEntry { timestamp: number; data: any[]; }
const feedCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000;

interface ArticleCacheEntry { timestamp: number; data: any; }
const articleExtractCache = new Map<string, ArticleCacheEntry>();
const ARTICLE_CACHE_TTL_MS = 2 * 60 * 60 * 1000;

// ============================================================================
// HTML ENTITY DECODING & IMAGE EXTRACTION
// ============================================================================

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  // &amp; must be decoded last so "&amp;lt;" becomes "&lt;" and not "<"
  return str
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#0*39;|&#x0*27;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function extractImageUrl(item: any, baseUrl?: string): string | undefined {
  let src: string | undefined = undefined;

  // 1. enclosure
  if (item.enclosure) {
    const arr = Array.isArray(item.enclosure) ? item.enclosure : [item.enclosure];
    for (const enc of arr) {
      const url = enc.url || enc.$?.url || enc.href;
      const type = enc.type || enc.$?.type || '';
      if (url && (type.includes('image') || /\.(jpg|jpeg|gif|png|webp|bmp|svg|avif)/i.test(url) || !type)) {
        src = url; break;
      }
    }
  }

  // 2. mediaContent
  if (!src && item.mediaContent?.length > 0) {
    const img = item.mediaContent.find((m: any) => m.$?.url || m.url || m.href);
    if (img) src = img.$?.url || img.url || img.href;
  }

  // 3. mediaThumbnail
  if (!src && item.mediaThumbnail?.length > 0) {
    const img = item.mediaThumbnail.find((m: any) => m.$?.url || m.url || m.href);
    if (img) src = img.$?.url || img.url || img.href;
  }

  // 4. mediaGroup
  if (!src && item.mediaGroup) {
    const group = item.mediaGroup;
    const content = group['media:content'] || group.mediaContent;
    if (content) {
      const arr = Array.isArray(content) ? content : [content];
      const img = arr.find((m: any) => m.$?.url || m.url || m.href);
      if (img) src = img.$?.url || img.url || img.href;
    }
    if (!src) {
      const thumbnail = group['media:thumbnail'] || group.mediaThumbnail;
      if (thumbnail) {
        const arr = Array.isArray(thumbnail) ? thumbnail : [thumbnail];
        const img = arr.find((m: any) => m.$?.url || m.url || m.href);
        if (img) src = img.$?.url || img.url || img.href;
      }
    }
  }

  // 5. item.image, thumbnail, thumb, ogImage, twitterImage
  if (!src && item.image) src = typeof item.image === 'string' ? item.image : (item.image.url || item.image.$?.url || item.image.href);
  if (!src && item.thumbnail) src = typeof item.thumbnail === 'string' ? item.thumbnail : (item.thumbnail.url || item.thumbnail.$?.url || item.thumbnail.href);
  if (!src && item.thumb) src = typeof item.thumb === 'string' ? item.thumb : (item.thumb.url || item.thumb.$?.url);
  if (!src && (item.ogImage || item.twitterImage)) src = item.ogImage || item.twitterImage;

  // 6. Regex scan HTML content
  if (!src) {
    const rawHtml = `${item.contentEncoded || ''} ${item.content || ''} ${item.description || ''} ${item.summary || ''}`;
    const decoded = decodeHtmlEntities(rawHtml);
    const imgRegexes = [
      /<img[^>]+(?:data-src|data-original|data-lazy-src|data-hi-res-src)=["']([^"'\s>]+)["']/i,
      /<img[^>]+src=["']([^"'\s>]+)["']/i,
      /<img[^>]+srcset=["']([^"'\s,>]+)/i,
      /<source[^>]+srcset=["']([^"'\s,>]+)/i,
      /url\(["']?(https?:\/\/[^'"\)\s]+\.(?:jpg|jpeg|png|webp|avif|gif))["']?\)/i
    ];
    for (const rx of imgRegexes) {
      const match = decoded.match(rx);
      if (match?.[1]) {
        const candidate = match[1].trim();
        if (!candidate.startsWith('data:image') && !candidate.includes('1x1') && !candidate.includes('pixel') && !candidate.includes('tracker')) {
          src = candidate; break;
        }
      }
    }
  }

  if (!src) return undefined;
  src = decodeHtmlEntities(src).trim();

  // Filter tracking pixels
  if (src.includes('pixel') || src.includes('tracker') || src.includes('1x1') || src.includes('statcounter') || src.includes('doubleclick')) {
    return undefined;
  }

  // Handle protocol-relative and relative URLs
  if (src.startsWith('//')) src = `https:${src}`;
  if (src.startsWith('/') && baseUrl) {
    try { src = new URL(src, baseUrl).toString(); } catch {}
  }

  return src;
}

// ============================================================================
// GEMINI CLIENT (SERVER-SIDE ONLY)
// ============================================================================

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY not configured on server');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'CyberKiwi/1.0' } },
  });
}

// ============================================================================
// API ENDPOINTS
// ============================================================================

// Health check (no rate limit)
app.get('/health', (_req: Request, res: ExpressResponse) => {
  res.json({ status: 'ok', service: 'cyberkiwi-api', timestamp: Date.now() });
});

// 1. Fetch & parse RSS Feeds
app.get('/api/rss', async (req: Request, res: ExpressResponse) => {
  try {
    const urlsParam = req.query.urls as string;
    if (!urlsParam) return res.json({ success: true, items: [] });

    const urls = urlsParam.split(',').map(u => u.trim()).filter(Boolean);
    const allItems: any[] = [];

    await Promise.allSettled(
      urls.map(async (url) => {
        // Validate each URL
        const validation = validateOutboundUrl(url);
        if (!validation.valid) {
          console.warn(`[RSS] Invalid URL rejected: ${url} (${validation.error})`);
          return;
        }

        const cached = feedCache.get(url);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
          allItems.push(...cached.data);
          return;
        }

        try {
          const response = await safeFetchText(url, {
            headers: {
              'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, text/html;q=0.9, */*;q=0.8',
            },
            maxBytes: MAX_RSS_BYTES,
            timeoutMs: RSS_FETCH_TIMEOUT_MS,
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const cleanXml = response.text.trim().replace(/^\uFEFF/, '');
          const feed: any = await rssParser.parseString(cleanXml);

          const sourceTitle = feed.title || new URL(url).hostname.replace('www.', '');
          const parsedItems = (feed.items || []).slice(0, MAX_ITEMS_PER_FEED).map((item: any, idx: number) => {
            const rawSnippet = (item.contentSnippet || item.summary || item.content || '').replace(/<[^>]*>?/gm, '').trim();
            const cleanSnippet = rawSnippet.slice(0, 300) + (rawSnippet.length > 300 ? '...' : '');
            const imageUrl = extractImageUrl(item, feed.link || url);
            const pubTime = item.isoDate ? new Date(item.isoDate).getTime() : (item.pubDate ? new Date(item.pubDate).getTime() : Date.now());

            const baseGuid = (typeof item.guid === 'string' && item.guid.trim()) ? item.guid.trim() : (item.link || url);
            const itemId = `${baseGuid}#${idx}-${pubTime}`;

            return {
              id: itemId,
              title: (item.title || 'Sem título').trim(),
              link: item.link || url,
              contentSnippet: cleanSnippet,
              contentHtml: capItemHtml(item.contentEncoded || item.content || item.description || ''),
              pubDate: item.pubDate || new Date(pubTime).toLocaleString('pt-BR'),
              timestamp: isNaN(pubTime) ? Date.now() : pubTime,
              sourceId: url,
              sourceName: sourceTitle,
              sourceCategory: 'general',
              author: item.creator || item.author || sourceTitle,
              imageUrl,
              sentiment: calculateSentiment((item.title || '') + ' ' + cleanSnippet),
              contentHash: contentHash(item.title + ' ' + rawSnippet),
            };
          });

          feedCache.set(url, { timestamp: Date.now(), data: parsedItems });
          allItems.push(...parsedItems);
        } catch (err: any) {
          console.warn(`[RSS Parser] Error fetching ${url}:`, err?.message);
        }
      })
    );

    allItems.sort((a, b) => b.timestamp - a.timestamp);
    res.json({ success: true, items: allItems });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Validate Custom Feed URL
app.post('/api/rss/validate', async (req: Request, res: ExpressResponse) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ success: false, error: 'URL is required' });

    const validation = validateOutboundUrl(url);
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error });
    }

    // Same validated, size-capped path as /api/rss (no direct parseURL)
    const response = await safeFetchText(url, {
      headers: {
        'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*;q=0.8',
      },
      maxBytes: MAX_RSS_BYTES,
      timeoutMs: RSS_FETCH_TIMEOUT_MS,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const feed: any = await rssParser.parseString(response.text.trim().replace(/^﻿/, ''));
    res.json({
      success: true,
      title: feed.title || new URL(url).hostname,
      description: feed.description || '',
      itemCount: feed.items ? feed.items.length : 0,
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: `Failed to load RSS feed: ${err.message}` });
  }
});

// 3. Extract Full Article (Reader Mode)
app.get('/api/article/extract', async (req: Request, res: ExpressResponse) => {
  try {
    const targetUrl = req.query.url as string;
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return res.status(400).json({ success: false, error: 'Valid URL required' });
    }

    const validation = validateOutboundUrl(targetUrl);
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error });
    }

    // Check cache
    const cached = articleExtractCache.get(targetUrl);
    if (cached && Date.now() - cached.timestamp < ARTICLE_CACHE_TTL_MS) {
      return res.json({ success: true, article: cached.data });
    }

    // Fetch with safeFetch (SSRF protected)
    const response = await safeFetchText(targetUrl, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      maxBytes: MAX_ARTICLE_BYTES,
      timeoutMs: ARTICLE_FETCH_TIMEOUT_MS,
    });

    if (!response.ok) {
      return res.status(422).json({ success: false, error: `Remote server responded with status ${response.status}` });
    }

    const html = response.text;
    if (!html || html.length < 100) {
      return res.status(422).json({ success: false, error: 'Page too short for extraction' });
    }

    const { document, window } = parseHTML(html);

    // Lead image from metadata
    let leadImageUrl: string | undefined;
    const ogImg = document.querySelector('meta[property="og:image"], meta[name="twitter:image"], meta[name="image"]');
    if (ogImg) {
      const src = ogImg.getAttribute('content');
      if (src && (src.startsWith('http') || src.startsWith('//'))) {
        leadImageUrl = src.startsWith('//') ? `https:${src}` : src;
      }
    }

    // Readability extraction
    const reader = new Readability(document as any, { charThreshold: 80 });
    const parsed = reader.parse();

    if (!parsed || !parsed.textContent || parsed.textContent.trim().length < 80) {
      return res.status(422).json({ success: false, error: 'Could not extract article content' });
    }

    // Sanitize HTML
    const purify = DOMPurify(window);
    const sanitizedHtml = purify.sanitize(parsed.content, {
      ALLOWED_TAGS: ['div','p','span','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','strong','b','em','i','u','a','img','figure','figcaption','code','pre','hr','table','thead','tbody','tr','th','td','time'],
      ALLOWED_ATTR: ['src','href','alt','title','target','rel','class','id','loading','datetime'],
    });

    // Fix relative URLs
    const { document: cleanDoc } = parseHTML(`<div>${sanitizedHtml}</div>`);
    for (const img of cleanDoc.querySelectorAll('img')) {
      const src = img.getAttribute('src');
      if (src && !src.startsWith('data:') && !src.startsWith('http://') && !src.startsWith('https://')) {
        try { img.setAttribute('src', new URL(src, targetUrl).toString()); } catch {}
      }
      img.setAttribute('loading', 'lazy');
    }
    for (const a of cleanDoc.querySelectorAll('a')) {
      const href = a.getAttribute('href');
      if (href && !href.startsWith('http') && !href.startsWith('#')) {
        try { a.setAttribute('href', new URL(href, targetUrl).toString()); } catch {}
      }
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }

    const finalHtml = cleanDoc.querySelector('div')?.innerHTML || sanitizedHtml;
    const textContent = parsed.textContent.trim();
    const wordCount = textContent ? textContent.split(/\s+/).length : 0;
    const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

    const extractedArticle = {
      title: parsed.title || document.querySelector('title')?.textContent || 'Article',
      byline: parsed.byline || undefined,
      siteName: parsed.siteName || new URL(targetUrl).hostname.replace('www.', ''),
      excerpt: parsed.excerpt || textContent.slice(0, 200) + '...',
      contentHtml: finalHtml,
      textContent,
      length: textContent.length,
      wordCount,
      readingTimeMinutes,
      leadImageUrl: leadImageUrl || undefined,
      url: targetUrl,
      extractedAt: Date.now(),
      contentHash: contentHash(textContent),
    };

    articleExtractCache.set(targetUrl, { timestamp: Date.now(), data: extractedArticle });
    res.json({ success: true, article: extractedArticle });
  } catch (err: any) {
    console.warn('[Article Extractor Error]:', err?.message);
    res.status(500).json({ success: false, error: err?.message || 'Failed to extract article' });
  }
});

// AI availability only. Never returns the key itself.
app.get('/api/gemini/status', (_req: Request, res: ExpressResponse) => {
  const key = process.env.GEMINI_API_KEY;
  res.json({ success: true, configured: Boolean(key && key !== 'MY_GEMINI_API_KEY') });
});

// 4. AI Summarize
app.post('/api/gemini/summarize', async (req: Request, res: ExpressResponse) => {
  try {
    const { items, topic, isMultiSourceStory } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Invalid news items' });
    }

    const ai = getGeminiClient();
    const limitedItems = items.slice(0, 10);

    const sourcesText = limitedItems.map((it: any, idx: number) =>
      `Source ${idx + 1}: [${it.sourceName}] "${it.title}"\nExcerpt: ${it.contentSnippet || ''}`
    ).join('\n\n');

    const prompt = isMultiSourceStory && items.length > 1
      ? `You are a senior investigative and executive editor.
${items.length} sources cover the SAME EVENT ("${topic || 'Consolidated Story'}"):

${sourcesText}

Generate a consolidated journalistic briefing in English containing:
1. **Consolidated Summary**: Direct, objective synthesis of central facts confirmed by sources (2-3 sentences).
2. **Shared Facts**: Common points agreed across coverages.
3. **Source-Specific Nuances**: Highlights, data, or statements from specific sources (name the outlets).
4. **CyberKiwi Verdict**: Neutral, conclusive assessment of impact.

IMPORTANT: Limit yourself to facts cited above. Do not invent information.`
      : `You are a senior executive journalism editor.
Analyze headlines for topic "${topic || 'General'}" and generate a briefing in English containing:
1. Executive summary (2-3 sentences) highlighting key points.
2. 3-5 bullet points with most relevant trends/events.
3. Final "CyberKiwi Verdict" line.

Headlines:
${sourcesText}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt,
    });

    res.json({ success: true, summary: response.text });
  } catch (err: any) {
    console.error('[Gemini Summarize Error]:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to generate AI summary' });
  }
});

// 5. AI Curate Block
app.post('/api/gemini/curate', async (req: Request, res: ExpressResponse) => {
  try {
    const { userPrompt } = req.body;
    if (!userPrompt) return res.status(400).json({ success: false, error: 'Prompt required' });

    const ai = getGeminiClient();

    const prompt = `Create a Dynamic News Block configuration for: "${userPrompt}".
Return ONLY valid JSON:
{
  "title": "Creative title with emoji",
  "filterKeyword": "keywords separated by |",
  "categoryFilter": "vulnerabilities|vendor-advisories|threat-intel|exploits|malware|news|cloud|iot|appsec|devsecops|privacy|crypto|cert|bugbounty|podcasts|custom",
  "layout": "hero|grid|compact|list|media-wall|ticker",
  "itemCount": 6,
  "explanation": "Brief reason for this structure"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ success: true, blockConfig: parsed });
  } catch (err: any) {
    console.error('[Gemini Curate Error]:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to curate block' });
  }
});

// 6. AI Translate
app.post('/api/gemini/translate', async (req: Request, res: ExpressResponse) => {
  try {
    const { title, content } = req.body;
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: `Translate the following title and content to Brazilian Portuguese naturally:\nTitle: ${title}\nContent: ${content}`,
    });

    res.json({ success: true, translation: response.text });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// JSON error handler: no stack traces or HTML to clients (e.g. oversize bodies).
app.use((err: any, _req: Request, res: ExpressResponse, _next: NextFunction) => {
  const status = Number(err?.status || err?.statusCode) || 500;
  if (status >= 500) console.error('[CyberKiwi API] Unhandled error:', err);
  const message =
    status === 413 ? 'Payload too large' :
    status === 400 ? 'Malformed request' :
    status >= 500 ? 'Internal server error' : 'Request failed';
  if (res.headersSent) return;
  res.status(status).json({ success: false, error: message });
});

// ============================================================================
// VITE / STATIC FILE SERVING
// ============================================================================

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidatePaths = [
      process.env.DIST_PATH,
      __dirname,
      path.join(process.cwd(), 'dist'),
      path.join(__dirname, '..', 'dist'),
    ].filter(Boolean) as string[];

    const distPath = candidatePaths.find((p) => {
      try { return require('fs').existsSync(path.join(p, 'index.html')); } catch { return false; }
    }) || candidatePaths[0] || path.join(process.cwd(), 'dist');

    console.log(`[CyberKiwi API] Serving static files from: ${distPath}`);
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[CyberKiwi API] Server running on http://${HOST}:${PORT} (${IS_PRODUCTION ? 'production' : 'development'})`);
  });
}

startServer();