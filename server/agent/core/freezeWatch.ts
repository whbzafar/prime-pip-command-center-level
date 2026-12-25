import { Worker } from 'node:worker_threads';

/**
 * FREEZE WATCH — when the server stops answering, find out which part of the program was running at that moment.
 * The main program counts a beat five times a second. A tiny helper thread watches the beat; when it stands still for too long, it halts the
 * main thread for an instant (the same way a debugger does), reads the names of the running functions, and lets it go on at once.
 * It costs nothing while the server is healthy. Only function names are kept, never data.
 */
export interface Freeze { at: number; ms: number; /** Function names, the innermost first. */ where: string[] }
const HELPER = `
const { workerData, parentPort } = require('worker_threads'); const { Session } = require('inspector');
const beat = new Int32Array(workerData.beat); let last = Atomics.load(beat, 0), since = Date.now(), asked = false;
const look = () => { try {
  const s = new Session(); s.connectToMainThread();
  s.on('Debugger.paused', (m) => { try { s.post('Debugger.resume'); } catch {} const where = m.params.callFrames.slice(0, 40).map((f) => f.functionName).filter(Boolean); parentPort.postMessage({ where }); try { s.post('Debugger.disable'); s.disconnect(); } catch {} });
  s.post('Debugger.enable'); s.post('Debugger.pause'); setTimeout(() => { try { s.disconnect(); } catch {} }, 60000).unref();
} catch {} };
setInterval(() => {
  const now = Atomics.load(beat, 0); if (now !== last) { if (asked) parentPort.postMessage({ ended: Date.now() - since, at: since }); last = now; since = Date.now(); asked = false; return; }
  if (!asked && Date.now() - since > workerData.limit) { asked = true; look(); }
}, 250);
`;
/** Names that say nothing about the cause. */
const DULL = /^(process\w*|run\w*|next|emit\w*|on\w+|listOnTimeout|processTimers|Module\.\w+|__\w+|callback\w*|anonymous|then|get|set|forEach|map|filter|reduce)$/;
export const nameFreeze = (where: string[]) => { const seen: string[] = []; for (const n of where) { const x = n.split('.').pop()!; if (!DULL.test(x) && !seen.includes(x)) seen.push(x); } return (seen.length ? seen : where).slice(0, 6); };

export function watchFreezes(found: (f: Freeze) => void, limitMs = 3000): () => void {
  const beat = new SharedArrayBuffer(4); const n = new Int32Array(beat); const pulse = setInterval(() => { Atomics.add(n, 0, 1); }, 200); pulse.unref(); let where: string[] = [];
  let w: Worker; try { w = new Worker(HELPER, { eval: true, env: {}, workerData: { beat, limit: limitMs }, resourceLimits: { maxOldGenerationSizeMb: 24, maxYoungGenerationSizeMb: 4 } }); } catch { clearInterval(pulse); return () => {}; }
  w.unref(); w.on('error', () => clearInterval(pulse));
  w.on('message', (m: { where?: string[]; ended?: number; at?: number }) => { if (m.where) where = nameFreeze(m.where); else if (m.ended) { found({ at: m.at!, ms: m.ended, where }); where = []; } });
  return () => { clearInterval(pulse); void w.terminate(); };
}
