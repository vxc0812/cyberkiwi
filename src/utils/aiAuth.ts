/**
 * Headers for the server's AI routes.
 *
 * - Authorization: the desktop app's per-launch token, when running inside Electron. Plain browsers and
 *   mobile apps have none. The token is never placed in the web bundle, in storage or in a URL.
 */
export async function aiAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  try {
    const desktopToken = await window.electronAPI?.getAiAccessToken?.();
    if (desktopToken) headers.Authorization = `Bearer ${desktopToken}`;
  } catch {
    // No desktop bridge: the request goes without a desktop token.
  }
  return headers;
}
