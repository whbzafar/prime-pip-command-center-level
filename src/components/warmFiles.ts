/**
 * Fetches the files of the other categories while nothing else is going on, the ones this person opens most first. After an update every
 * category used to download its code at the first click (the chart alone is 1.7 MB), which felt like a slow terminal; now it is on the
 * device already. Saves nothing and opens nothing. Respects data saver, slow connections and a hidden tab.
 */
declare const __PPFX_BUILD__: string;
const USE = 'ppfx:category-use';
type Use = Record<string, number>;
const readUse = (): Use => { try { const u = JSON.parse(localStorage.getItem(USE) || '{}'); return u && typeof u === 'object' ? u : {}; } catch { return {}; } };
/** One more visit. Older habits fade, so the order follows what somebody does now. */
export function noteCategory(tab: string) {
  try {
    const u = readUse(); for (const k of Object.keys(u)) { u[k] = Math.round(u[k] * 97) / 100; if (!(u[k] > 0.05)) delete u[k]; }
    u[tab] = (u[tab] || 0) + 1; localStorage.setItem(USE, JSON.stringify(u));
  } catch { /* private window */ }
}
export function warmOrder(tabs: string[], use: Use, limit = Infinity) {
  return [...tabs].sort((a, b) => (use[b] || 0) - (use[a] || 0) || tabs.indexOf(a) - tabs.indexOf(b)).slice(0, limit);
}
/** 0 = not now, otherwise how many categories this connection should fetch ahead. */
export function warmBudget(c: { saveData?: boolean; effectiveType?: string; type?: string; downlink?: number } | undefined) {
  if (c?.saveData || /2g|3g/.test(c?.effectiveType || '')) return 0;
  return c?.type === 'cellular' || (c?.downlink !== undefined && c.downlink < 2) ? 4 : Infinity;
}
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const quiet = () => new Promise<void>(r => (window.requestIdleCallback ? window.requestIdleCallback(() => r(), { timeout: 3000 }) : setTimeout(r, 300)));
const fetchFile = (href: string) => new Promise<void>(done => {
  const link = document.createElement('link'); const js = href.endsWith('.js');
  link.rel = js ? 'modulepreload' : 'prefetch'; if (!js) link.as = 'style'; else link.crossOrigin = 'anonymous';
  (link as any).fetchPriority = 'low'; link.onload = link.onerror = () => done(); setTimeout(done, 30_000);
  link.href = href; document.head.append(link);
});
let running = false;
export async function warmCategoryFiles(allowed: (tab: string) => boolean = () => true) {
  if (running) return; running = true;
  try {
    let left = warmBudget((navigator as any).connection); if (!left) return;
    const res = await fetch(`/assets/categories-${__PPFX_BUILD__}.json`); if (!res.ok) return;
    const files = await res.json() as Record<string, string[]>; const seen = new Set<string>([...document.querySelectorAll('link[rel=modulepreload],link[rel=stylesheet]')].map(l => new URL((l as HTMLLinkElement).href).pathname));
    for (const tab of warmOrder(Object.keys(files).filter(allowed), readUse())) {
      if (left-- <= 0) return;
      const todo = files[tab].filter(f => !seen.has(f)); todo.forEach(f => seen.add(f));
      for (let i = 0; i < todo.length; i += 2) {
        while (document.hidden || !navigator.onLine) await pause(2000);
        await quiet(); await Promise.all(todo.slice(i, i + 2).map(fetchFile));
      }
    }
  } catch { /* the click loads what is missing, as always */ } finally { running = false; }
}
