/** Matches the error browsers raise when a page still points at a previous deployment's code files. */
export const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Unable to preload CSS/i;

/**
 * Full recovery after a new deployment: drop the service worker and every cache, then reload the
 * page from the network with a cache-busting query so the new build's files are used.
 */
export async function hardRefresh(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch { /* ignore */ }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.set('v', String(Date.now()));
  window.location.replace(url.toString());
}

/** Auto-recover from a stale-build error, at most once every 20 seconds so it can never loop. */
export function recoverFromChunkError(message: string): boolean {
  if (!CHUNK_ERROR.test(message || '')) return false;
  try {
    const last = Number(sessionStorage.getItem('ppfx_hard_refresh') || 0);
    if (Date.now() - last < 20_000) return false;
    sessionStorage.setItem('ppfx_hard_refresh', String(Date.now()));
  } catch { /* storage unavailable: still try once */ }
  void hardRefresh();
  return true;
}
