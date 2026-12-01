/**
 * Feed URLs can carry subscription tokens in the query string or in the userinfo part. Logs must never
 * record them. This keeps only the scheme, host, port, and path.
 */
export function redactUrlForLog(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length === 0) return '[empty url]';
  try {
    const url = new URL(raw);
    const host = url.port ? `${url.hostname}:${url.port}` : url.hostname;
    return `${url.protocol}//${host}${url.pathname}`;
  } catch {
    // Unparseable input may still hold a token, so nothing from it is logged.
    return '[unparseable url]';
  }
}
