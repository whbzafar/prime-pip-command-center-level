import { useEffect } from 'react';
import { after, every } from './steadyTimer';

/**
 * Tries out an app that Prime has just written: it is loaded in a closed frame (no access to this site, no network), once at desktop and
 * once at phone size, used through its checks, and the result goes back to the server. That spares the small server its own browser.
 */
interface Job { id: string; html: string; checks: { name: string; js: string }[] }
function look(html: string, w: number, h: number, ask: { checks: Job['checks']; press: boolean }, ms: number): Promise<Record<string, unknown>> {
  return new Promise((done) => {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts allow-forms'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.title = 'App test'; const key = Math.random().toString(36).slice(2);
    // it has to lie inside the window, or the browser slows its animation down; it is invisible and takes no clicks
    f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;opacity:.001;pointer-events:none;z-index:-1`;
    type One = { name: string; ok: boolean; detail: string }; const kept: One[] = []; let at = -1, now: One[] = [], errors: string[] = [], loads = 0; let go = () => {};
    const end = (r: Record<string, unknown>) => { late(); go(); window.removeEventListener('message', on); f.remove(); done({ ...r, checks: [...kept, ...((r.checks as One[]) ?? [])] }); };
    /** Out of time: what was already found out still counts. */
    const lost = () => end({ errors: at < 0 ? ['page error: the page did not answer in time (an endless loop?)'] : errors, title: at < 0 ? '' : 'app', sw: 0, iw: w, text: at < 0 ? 0 : 5, drawn: 0, checks: [...now, ...ask.checks.slice(Math.max(0, at)).map((c, i) => ({ name: c.name, ok: false, detail: i ? 'did not run: the time was over' : 'did not finish in time' }))] });
    const on = (e: MessageEvent) => { const d = e.data; if (e.source !== f.contentWindow || d?.key !== key) return; if (d.prime === 'at') { at = d.i; now = d.checks; errors = d.errors; } else if (d.prime === 'report') end(d); }; window.addEventListener('message', on); const late = after(ms, lost);
    f.onload = () => {
      go(); let from = 0;
      if (loads++ && at >= 0) { // a check has loaded the page again: go on behind it, with what the app has saved
        kept.push(...now, { name: ask.checks[at].name, ok: false, detail: 'the check loaded the page again, which ends it; look into localStorage instead to see that something was saved' }); from = at + 1; now = [];
      }
      if (loads > 6) return lost(); go = after(900, () => f.contentWindow?.postMessage({ prime: 'test', key, ...ask, press: ask.press && loads === 1, from }, '*'));
    }; f.srcdoc = html; document.body.appendChild(f);
  });
}
export async function runAppTest(job: Job) { const desktop = await look(job.html, 1280, 800, { checks: job.checks, press: false }, Math.min(75_000, 12_000 + job.checks.length * 6_200)); const phone = await look(job.html, 390, 844, { checks: [], press: true }, 14_000); return { desktop, phone }; }

let asking = false;
/** While something is being built, this page offers its browser for the test. */
export function useAppTester(active: boolean) {
  useEffect(() => {
    if (!active) return; let off = false;
    const stop = every(2000, async () => { if (asking || off) return; asking = true; try { const r = await fetch('/api/agent/core/apptest', { credentials: 'include', signal: AbortSignal.timeout(10_000) }).then((x) => x.json()); if (r?.job) { const report = await runAppTest(r.job); await fetch(`/api/agent/core/apptest/${r.job.id}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) }); } } catch { /* the server tests it itself */ } finally { asking = false; } });
    return () => { off = true; stop(); };
  }, [active]);
}
