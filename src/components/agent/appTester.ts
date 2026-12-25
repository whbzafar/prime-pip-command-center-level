import { useEffect } from 'react';

/**
 * Tries out an app that Prime has just written: it is loaded in a closed frame (no access to this site, no network, no storage), once at desktop and
 * once at phone size, used through its checks, and the result goes back to the server. That spares the small server its own browser.
 */
interface Job { id: string; html: string; checks: { name: string; js: string }[] }
function look(html: string, w: number, h: number, ask: { checks: Job['checks']; press: boolean }, ms: number): Promise<Record<string, unknown>> {
  return new Promise((done) => {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.title = 'App test'; const key = Math.random().toString(36).slice(2);
    // it has to lie inside the window, or the browser slows its animation down; it is invisible and takes no clicks
    f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;opacity:.001;pointer-events:none;z-index:-1`;
    const end = (r: Record<string, unknown>) => { clearTimeout(late); clearTimeout(go); window.removeEventListener('message', on); f.remove(); done(r); }; const lost = { errors: ['page error: the page did not answer in time (an endless loop?)'], title: '', sw: 0, iw: w, text: 0, drawn: 0, checks: [] };
    const on = (e: MessageEvent) => { if (e.source === f.contentWindow && e.data?.prime === 'report' && e.data.key === key) end(e.data); }; window.addEventListener('message', on); const late = setTimeout(() => end(lost), ms); let go = 0 as unknown as ReturnType<typeof setTimeout>;
    f.onload = () => { clearTimeout(go); go = setTimeout(() => f.contentWindow?.postMessage({ prime: 'test', key, ...ask }, '*'), 900); }; f.srcdoc = html; document.body.appendChild(f);
  });
}
export async function runAppTest(job: Job) { const desktop = await look(job.html, 1280, 800, { checks: job.checks, press: false }, 12_000 + job.checks.length * 6_200); const phone = await look(job.html, 390, 844, { checks: [], press: true }, 14_000); return { desktop, phone }; }

let asking = false;
/** While something is being built, this page offers its browser for the test. */
export function useAppTester(active: boolean) {
  useEffect(() => {
    if (!active) return; let off = false;
    const t = setInterval(async () => { if (asking || off) return; asking = true; try { const r = await fetch('/api/agent/core/apptest', { credentials: 'include', signal: AbortSignal.timeout(10_000) }).then((x) => x.json()); if (r?.job) { const report = await runAppTest(r.job); await fetch(`/api/agent/core/apptest/${r.job.id}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) }); } } catch { /* the server tests it itself */ } finally { asking = false; } }, 2000);
    return () => { off = true; clearInterval(t); };
  }, [active]);
}
