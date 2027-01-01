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
import { applyTerminalTheme, chosenTheme, settleLook } from './utils/terminalThemes';
import { getStoredUser } from './utils/authClient';
import { forgetOldStudentList } from './utils/localAuthStore';
import './utils/installApp';
import { CHUNK_ERROR, hardRefresh } from './utils/hardRefresh';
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

forgetOldStudentList();
try { const pc = new URLSearchParams(location.search).get('partner'); if (pc && /^P[A-Z0-9]{7}$/i.test(pc) && !localStorage.getItem('ppfx_partner_ref')) localStorage.setItem('ppfx_partner_ref', pc.toUpperCase()); } catch { /* storage blocked */ }
import { sharedReads } from './utils/sharedReads';
// Speed: identical GET /api/* requests fired at the same moment (the app asks for the same news / rankings / announcements from several
// places while it opens) share ONE network request. Only simple same-origin GETs without an abort signal are shared, and every caller
// receives its own copy of the response, so nothing else changes.
try {
  if (typeof window !== 'undefined' && !(window as any).__ppfxCoalesce) {
    (window as any).__ppfxCoalesce = true;
    window.fetch = sharedReads(window.fetch.bind(window));
  }
} catch { /* never block start-up */ }
startGovernor();
import('./services/liveFundamentalHydration').then((m) => m.startLiveHydration()).catch(() => undefined);
import('./utils/cursorLight').then((m) => m.applyCursorLight()).catch(() => undefined);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startNetBar); else startNetBar();

try {
  const member = getStoredUser(); if (member) settleLook(member.id);
  // One-time move to the new flagship look; afterwards the visitor's own choice (Themes) always wins.
  let savedTheme = localStorage.getItem('primepipfx_theme') || 'aurora';
  if (localStorage.getItem('primepipfx_theme_gen') !== 'aurora-5') { savedTheme = 'aurora'; localStorage.setItem('primepipfx_theme_gen', 'aurora-5'); }
  const rawBrightness = localStorage.getItem('primepipfx_brightness');
  // Brightness controls intentionally support the full 60%-160% range.
  // The previous 90%-110% clamp made the +/- buttons appear to respond while
  // silently snapping the application back into the narrow range.
  const num = rawBrightness ? Number(rawBrightness) : NaN;
  const savedBrightness = !isNaN(num) && num >= 60 && num <= 160 ? num : 104;
  applyInterfaceTemplate(savedTheme, savedBrightness);
  // Signed-in members see their look from the first frame, before the app itself has loaded.
  if (member) applyTerminalTheme(chosenTheme(member.id), undefined, savedBrightness);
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
  window.addEventListener('vite:preloadError', () => { void reloadOnce(); });
  window.addEventListener('unhandledrejection', (e) => {
    const msg = String((e as PromiseRejectionEvent).reason?.message || (e as PromiseRejectionEvent).reason || '');
    if (CHUNK_ERROR.test(msg)) void reloadOnce();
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

// New deployment detection: compare this tab's build with /version.json every minute and on focus.
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'production') {
  const mine = typeof __PPFX_BUILD__ === 'string' ? __PPFX_BUILD__ : '';
  let shown = false, checking = false, lastCheck = 0;
  const check = async () => {
    if (shown || checking || document.hidden || !navigator.onLine || Date.now()-lastCheck<5000) return;
    checking=true;
    lastCheck=Date.now();
    try {
      const j = await fetch('/version.json', { cache: 'no-store', signal:AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null));
      if (j?.build && mine && j.build !== mine) {
        shown = true;
        // The new version is stored on this device before it is offered (an older helper in the browser does not answer; then go on after a while).
        await new Promise<void>((ok) => {
          const helper = navigator.serviceWorker?.controller; if (!helper) return ok();
          const line = new MessageChannel(); line.port1.onmessage = () => ok(); setTimeout(ok, 15_000); helper.postMessage({ type: 'ppfx-prepare' }, [line.port2]);
        });
        const bar = document.createElement('div');
        bar.setAttribute('role', 'status');
        bar.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:12px;align-items:center;padding:10px 14px 10px 16px;border-radius:14px;background:linear-gradient(135deg,#0b1220,#0f1b33);border:1px solid rgba(34,211,238,.45);box-shadow:0 12px 40px rgba(0,0,0,.55);font:600 13px system-ui,sans-serif;color:#e2e8f0';
        bar.innerHTML = '<span>✨ A new version of PrimePipsFX is available.</span>';
        const btn = document.createElement('button');
        btn.textContent = 'Update now';
        btn.style.cssText = 'cursor:pointer;border:0;border-radius:10px;padding:7px 12px;background:#22d3ee;color:#04111d;font:700 12.5px system-ui,sans-serif';
        btn.onclick = () => {
          // Navigation is network-first. Registration already checks on load.
          // Waiting for all worker installs here can hang on slow connections.
          btn.disabled=true;
          btn.textContent='Updating…';
          window.location.reload();
        };
        bar.appendChild(btn);
        document.body.appendChild(bar);
      }
    } catch { /* offline */ } finally { checking=false; }
  };
  setTimeout(check, 3000);
  setInterval(check, 60_000);
  window.addEventListener('focus',check);
  window.addEventListener('online',check);
  window.addEventListener('pageshow',check);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
