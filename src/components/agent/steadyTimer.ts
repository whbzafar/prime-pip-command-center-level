/**
 * Clocks that keep going while the person looks at another tab. A browser lets the timers of a hidden page run once a second and later only once a
 * minute; the timers of a worker go on. Each call here is started by the page's own timer or by the worker's, whichever comes first.
 */
const SOURCE = 'var t={};onmessage=function(e){var d=e.data;if(d.off){clearInterval(t[d.i]);clearTimeout(t[d.i]);delete t[d.i]}else t[d.i]=(d.again?setInterval:setTimeout)(function(){postMessage(d.i)},d.ms)}';
let worker: Worker | null | undefined; const calls = new Map<number, () => void>(); let last = 0;
function clock(): Worker | null {
  if (worker === undefined) try { worker = new Worker(URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }))); worker.onmessage = (e) => calls.get(e.data)?.(); worker.onerror = () => { worker = null; }; } catch { worker = null; }
  return worker ?? null;
}
/** Calls once after `ms`. Returns a function that stops it. */
export function after(ms: number, fn: () => void): () => void {
  const i = ++last; let over = false; const stop = () => { if (over) return; over = true; clearTimeout(own); calls.delete(i); worker?.postMessage({ i, off: true }); }; const run = () => { if (over) return; stop(); fn(); };
  const own = setTimeout(run, ms); calls.set(i, run); clock()?.postMessage({ i, ms }); return stop;
}
/** Calls again and again. While the page is visible its own timer does it, while it is hidden the worker's. */
export function every(ms: number, fn: () => void): () => void {
  const i = ++last; const own = setInterval(() => { if (!document.hidden) fn(); }, ms); calls.set(i, () => { if (document.hidden) fn(); }); const w = clock(); w?.postMessage({ i, ms, again: true });
  const spare = w ? undefined : setInterval(() => { if (document.hidden) fn(); }, ms); return () => { clearInterval(own); clearInterval(spare); calls.delete(i); worker?.postMessage({ i, off: true }); };
}
