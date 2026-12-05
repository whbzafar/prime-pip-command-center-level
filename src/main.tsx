import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import React from 'react';
const SharedChartViewer = React.lazy(() => import('./components/SharedChartViewer'));
const sharedChartId = (() => { try { return new URLSearchParams(location.search).get('chart') || ''; } catch { return ''; } })();
import './index.css';
import './community-layout-fix.css';
import './styles/liquid-glass-ui-kit.css';
import './styles/aurora-theme.css';
import { startGovernor } from './utils/perfGovernor';
import { startNetBar } from './utils/netBar';
import { applyInterfaceTemplate } from './data/interfaceTemplates';
import './utils/installApp';
import { CHUNK_ERROR, hardRefresh, recoverFromChunkError } from './utils/hardRefresh';
import { TabErrorBoundary } from './components/common/TabErrorBoundary';

if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (event) => {
      const msg = String(event?.message || event?.error?.message || '');
      if (
        msg.includes('contentWindow is not available') ||
        msg.includes('Cannot listen to the event from the provided iframe')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return false;
      }
    },
    true
  );
}

try { const pc = new URLSearchParams(location.search).get('partner'); if (pc && /^P[A-Z0-9]{7}$/i.test(pc) && !localStorage.getItem('ppfx_partner_ref')) localStorage.setItem('ppfx_partner_ref', pc.toUpperCase()); } catch { /* storage blocked */ }
// Speed: identical GET /api/* requests fired at the same moment (the app asks for the same news / rankings / announcements from several
// places while it opens) share ONE network request. Only simple same-origin GETs without an abort signal are shared, and every caller
// receives its own copy of the response, so nothing else changes.
try {
  if (typeof window !== 'undefined' && !(window as any).__ppfxCoalesce) {
    (window as any).__ppfxCoalesce = true;
    const orig = window.fetch.bind(window);
    const inflight = new Map<string, Promise<Response>>();
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      try {
        if (typeof input === 'string' && input.startsWith('/api/') && (!init || ((!init.method || init.method.toUpperCase() === 'GET') && !init.signal && !init.body))) {
          const key = input + '|' + JSON.stringify(init?.headers || null) + '|' + (init?.cache || '');
          let p = inflight.get(key);
          if (!p) { p = orig(input, init); inflight.set(key, p); const done = () => { if (inflight.get(key) === p) inflight.delete(key); }; p.then(done, done); }
          return p.then((r) => r.clone());
        }
      } catch { /* fall through to a normal request */ }
      return orig(input as any, init);
    }) as typeof window.fetch;
  }
} catch { /* never block start-up */ }
startGovernor();
import('./services/liveFundamentalHydration').then((m) => m.startLiveHydration()).catch(() => undefined);
import('./utils/cursorLight').then((m) => m.applyCursorLight()).catch(() => undefined);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startNetBar); else startNetBar();

try {
  // One-time move to the new flagship look; afterwards the visitor's own choice (Themes) always wins.
  let savedTheme = localStorage.getItem('primepipfx_theme') || 'liquid-glass-neon';
  if (localStorage.getItem('primepipfx_theme_gen') !== 'aurora-5') { savedTheme = 'aurora'; localStorage.setItem('primepipfx_theme_gen', 'aurora-5'); }
  const rawBrightness = localStorage.getItem('primepipfx_brightness');
  // Brightness controls intentionally support the full 60%-160% range.
  // The previous 90%-110% clamp made the +/- buttons appear to respond while
  // silently snapping the application back into the narrow range.
  const num = rawBrightness ? Number(rawBrightness) : NaN;
  const savedBrightness = !isNaN(num) && num >= 60 && num <= 160 ? num : 104;
  applyInterfaceTemplate(savedTheme, savedBrightness);
} catch {}

// After a new deployment, a page that was already open still references the previous build's
// code files, which no longer exist — sections then hang on "loading". Detect that and reload
// once onto the new build (guarded so it can never loop).
if (typeof window !== 'undefined') {
  const reloadOnce = async () => {
    try {
      const response = await fetch('/version.json', { cache: 'no-store', signal: AbortSignal.timeout(3500) });
      if (!response.ok) return;
      const { build } = await response.json();
      // Keep the current page and its caches during a temporary origin outage.
      if (!build || build === __PPFX_BUILD__) return;
      const last = Number(sessionStorage.getItem('ppfx_chunk_reload') || 0);
      if (Date.now() - last < 20_000) return;
      sessionStorage.setItem('ppfx_chunk_reload', String(Date.now()));
      window.location.reload();
    } catch { /* Stay on this page when the current deployment cannot be verified. */ }
  };
  window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); if (!recoverFromChunkError('Failed to fetch dynamically imported module')) void reloadOnce(); });
  window.addEventListener('unhandledrejection', (e) => {
    const msg = String((e as PromiseRejectionEvent).reason?.message || (e as PromiseRejectionEvent).reason || '');
    if (CHUNK_ERROR.test(msg) && !recoverFromChunkError(msg)) void reloadOnce();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TabErrorBoundary tabName="PrimePipFX" onReset={() => { void hardRefresh(); }}>
      {sharedChartId ? <React.Suspense fallback={null}><SharedChartViewer id={sharedChartId} /></React.Suspense> : <App />}
    </TabErrorBoundary>
  </StrictMode>,
);

// Service worker recovery and detection of new deployments.
declare const __PPFX_BUILD__: string;
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
  });

}

// New deployment detection: compare this tab's build with /version.json every 2 minutes and on focus.
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
  const mine = typeof __PPFX_BUILD__ === 'string' ? __PPFX_BUILD__ : '';
  let shown = false;
  const check = async () => {
    if (shown || !navigator.onLine) return;
    try {
      const j = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null));
      if (j?.build && mine && j.build !== mine) {
        shown = true;
        const bar = document.createElement('div');
        bar.setAttribute('role', 'status');
        bar.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:12px;align-items:center;padding:10px 14px 10px 16px;border-radius:14px;background:linear-gradient(135deg,#0b1220,#0f1b33);border:1px solid rgba(34,211,238,.45);box-shadow:0 12px 40px rgba(0,0,0,.55);font:600 13px system-ui,sans-serif;color:#e2e8f0';
        bar.innerHTML = '<span>✨ A new version of PrimePipsFX is available.</span>';
        const btn = document.createElement('button');
        btn.textContent = 'Update now';
        btn.style.cssText = 'cursor:pointer;border:0;border-radius:10px;padding:7px 12px;background:#22d3ee;color:#04111d;font:700 12.5px system-ui,sans-serif';
        btn.onclick = async () => {
          try { const regs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((regs || []).map((r) => r.update())); } catch { /* ignore */ }
          window.location.reload();
        };
        bar.appendChild(btn);
        document.body.appendChild(bar);
      }
    } catch { /* offline */ }
  };
  setTimeout(check, 15_000);
  setInterval(check, 10 * 60_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
