/**
 * How fast the terminal feels on real screens, measured with Google's web-vitals (github.com/GoogleChrome/web-vitals, Apache-2.0).
 * One small message per visit goes to our own server: two times and the section name. No page address, no account, nothing about the person.
 */
let started = false; let screen = 'DASHBOARD';
export const speedScreen = (id: string) => { screen = id || screen; };

export function startVisitorSpeed() {
  if (started || typeof window === 'undefined') return; started = true;
  const data: { load?: number; tap?: number; screen?: string } = {}; let sent = '';
  const send = () => {
    if (data.load === undefined && data.tap === undefined) return;
    const body = JSON.stringify(data); if (body === sent) return; sent = body;
    try { navigator.sendBeacon?.('/api/insights/speed', new Blob([body], { type: 'application/json' })); } catch { /* measuring must never disturb the page */ }
  };
  const begin = () => void import('../vendor/web-vitals/web-vitals.js').then(({ onLCP, onINP }) => {
    onLCP(m => { data.load = Math.round(m.value); });
    // Reports every new slowest reaction, so the section it happened in is known.
    onINP(m => { data.tap = Math.round(m.value); data.screen = screen; }, { reportAllChanges: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') setTimeout(send, 0); });
    window.addEventListener('pagehide', send);
  }).catch(() => undefined);
  if (window.requestIdleCallback) window.requestIdleCallback(begin, { timeout: 5000 }); else setTimeout(begin, 1500);
}
