// Asks a few pages the way a visitor would and writes down how long each answer took.
import fs from 'node:fs';
const base = 'http://127.0.0.1:3000', until = Date.now() + Number(process.argv[2] || 600) * 1000, out = {};
const ask = async (path) => { const t = performance.now(); let ok = 0; try { const r = await fetch(base + path, { signal: AbortSignal.timeout(60_000) }); await r.arrayBuffer(); ok = r.status; } catch { /* counts as 60 s */ } (out[path] ??= []).push([Math.round(performance.now() - t), ok]); };
const slow = ['/api/news', '/api/calendar/upcoming?limit=60', '/api/gex?symbol=GOLD', '/api/fundamentals/snapshot', '/api/tv/bars?symbol=OANDA%3AXAUUSD&tf=60&count=300', '/'];
let i = 0; while (Date.now() < until) { await ask('/api/health'); if (i++ % 4 === 0) await ask(slow[(i >> 2) % slow.length]); await new Promise((r) => setTimeout(r, 1500)); }
const q = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))]; const report = Object.fromEntries(Object.entries(out).map(([k, v]) => { const l = v.map((x) => x[0]).sort((a, b) => a - b); return [k, { n: l.length, half: q(l, 0.5), p90: q(l, 0.9), p99: q(l, 0.99), max: l.at(-1), status: [...new Set(v.map((x) => x[1]))] }]; }));
fs.writeFileSync(process.argv[3] || 'out/probe.json', JSON.stringify(report)); console.log(JSON.stringify(report));
