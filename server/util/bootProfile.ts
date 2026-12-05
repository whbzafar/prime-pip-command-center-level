import inspector from 'node:inspector';
import { fetchStats } from './fetchGate.js';

/**
 * Temporary diagnostic: samples the first ~50 s after boot and prints the heaviest functions to the log, so
 * stalls that only happen on the throttled free host (event loop blocked > 5 s => failed health check) can be traced.
 * Disable with PPFX_BOOT_PROFILE=0.
 */
export function startBootProfile(afterMs = 50_000): void {
  if (process.env.PPFX_BOOT_PROFILE === '0') return;
  try {
    const session = new inspector.Session();
    session.connect();
    session.post('Profiler.enable');
    session.post('Profiler.setSamplingInterval', { interval: 4000 });
    session.post('Profiler.start');
    const t = setTimeout(() => {
      session.post('Profiler.stop', (err: any, res: any) => {
        try {
          if (err || !res?.profile) { console.log('[BootProfile] no profile', String(err?.message || err)); return; }
          const { nodes, samples, timeDeltas } = res.profile as { nodes: any[]; samples: number[]; timeDeltas: number[] };
          const byId = new Map<number, any>(nodes.map((n) => [n.id, n]));
          const parent = new Map<number, number>();
          for (const n of nodes) for (const c of n.children || []) parent.set(c, n.id);
          const label = (n: any) => `${n.callFrame.functionName || '(anon)'}@${String(n.callFrame.url).split('/').pop()}:${n.callFrame.lineNumber + 1}`;
          const self = new Map<string, number>();
          const incl = new Map<string, number>();
          let total = 0;
          samples.forEach((id, i) => {
            const dt = timeDeltas[i] || 0;
            total += dt;
            const n = byId.get(id);
            if (!n) return;
            const l = label(n);
            self.set(l, (self.get(l) || 0) + dt);
            const seen = new Set<string>();
            for (let cur: number | undefined = id; cur !== undefined; cur = parent.get(cur)) {
              const ln = label(byId.get(cur));
              if (seen.has(ln)) continue;
              seen.add(ln);
              incl.set(ln, (incl.get(ln) || 0) + dt);
            }
          });
          const top = (m: Map<string, number>, k: number) => Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, k).map(([l, v]) => `${Math.round(v / 1000)}ms ${l}`);
          console.log(`[BootProfile] sampled ${Math.round(total / 1000)} ms of CPU in ${Math.round(afterMs / 1000)} s`);
          console.log(`[BootProfile] fetches in first 60 s: ${Array.from(fetchStats.entries()).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([h, n]) => `${h}=${n}`).join(' ')}`);
          top(self, 14).forEach((x) => console.log(`[BootProfile] self ${x}`));
          top(incl, 24).forEach((x) => console.log(`[BootProfile] incl ${x}`));
        } catch (e: any) { console.log('[BootProfile] failed', e?.message || e); }
      });
    }, afterMs);
    t.unref?.();
  } catch (e: any) { console.log('[BootProfile] unavailable', e?.message || e); }
}
