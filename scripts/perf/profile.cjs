// Loaded before the server on a test machine: records which functions use the processor, in windows of a few minutes.
const { Session } = require('node:inspector'); const fs = require('node:fs'); const { monitorEventLoopDelay } = require('node:perf_hooks'); const { isMainThread } = require('node:worker_threads');
if (isMainThread && process.env.PERF_OUT) {
  const out = process.env.PERF_OUT, step = Number(process.env.PERF_WINDOW_S || 300) * 1000; const s = new Session(); s.connect(); s.post('Profiler.enable'); s.post('Profiler.setSamplingInterval', { interval: 3000 });
  const lag = monitorEventLoopDelay({ resolution: 20 }); lag.enable(); let cpu = process.cpuUsage(), at = Date.now(), n = 0; const report = [];
  const file = (u) => String(u || '').replace(/^.*\/(node_modules\/[^/]+(?:\/[^/]+)?).*$/, '$1').replace(/^.*\/dist\//, 'dist/').slice(-60);
  const begin = () => s.post('Profiler.start');
  const end = (cb) => s.post('Profiler.stop', (e, r) => {
    if (!e) {
      const p = r.profile, by = new Map(p.nodes.map((x) => [x.id, x])), up = new Map(); for (const x of p.nodes) for (const c of x.children || []) up.set(c, x.id);
      const self = {}, incl = {}, tasks = {}; let total = 0, idle = 0, gc = 0; const chain = new Map();
      const stack = (id) => { let v = chain.get(id); if (!v) { v = []; for (let i = id; i !== undefined; i = up.get(i)) { const f = by.get(i).callFrame; if (f.functionName !== '(root)') v.push([f.functionName || `anon@${file(f.url)}:${f.lineNumber + 1}`, f.url || '']); } chain.set(id, v); } return v; };
      p.samples.forEach((id, i) => {
        const ms = Math.max(0, p.timeDeltas[i] || 0) / 1000; const v = stack(id); const top = v[0]?.[0]; if (top === '(idle)') { idle += ms; return; } total += ms; if (top === '(garbage collector)') { gc += ms; return; }
        self[`${top} [${file(v[0]?.[1])}]`] = (self[`${top} [${file(v[0]?.[1])}]`] || 0) + ms;
        const mine = v.filter(([, u]) => /dist\/server\.cjs/.test(u)); for (const f of new Set(mine.map(([f]) => f))) incl[f] = (incl[f] || 0) + ms; const root = mine.slice(-3).map(([f]) => f).join('<') || (v.at(-1)?.[0] || '?'); tasks[root] = (tasks[root] || 0) + ms;
      });
      const best = (o, k) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, ms]) => [f, Math.round(ms)]);
      const c = process.cpuUsage(cpu), wall = Date.now() - at; const m = process.memoryUsage();
      report.push({ window: n++, wallS: Math.round(wall / 1000), cpuPercentAllThreads: +(((c.user + c.system) / 10) / wall).toFixed(1), mainBusyMs: Math.round(total), gcMs: Math.round(gc), lagMaxMs: Math.round(lag.max / 1e6), rssMb: Math.round(m.rss / 2 ** 20), heapMb: Math.round(m.heapUsed / 2 ** 20), self: best(self, 45), inclusive: best(incl, 140), tasks: best(tasks, 60) });
      fs.writeFileSync(out, JSON.stringify(report)); lag.reset(); cpu = process.cpuUsage(); at = Date.now();
    }
    cb && cb();
  });
  begin(); setInterval(() => end(begin), step).unref();
}
