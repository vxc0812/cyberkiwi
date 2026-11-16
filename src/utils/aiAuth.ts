/**
 * Authorization header for the server's AI routes.
 *
 * The desktop app receives a per-launch token from its main process. Plain browser and mobile clients
 * have no token, so they send no header, and the server answers the AI routes with 503 or 401. The
 * token is never placed in the web bundle, in storage or in a URL.
 */
export async function aiAuthHeaders(): Promise<Record<string, string>> {
  try {
    const token = await window.electronAPI?.getAiAccessToken?.();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
