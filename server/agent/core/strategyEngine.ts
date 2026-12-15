import type { StrategySpec, Indicator, Operand, Condition, PriceName } from './strategySpec.js';

/**
 * STRATEGY ENGINE — indicator maths that follows Pine's definitions (SMA-seeded EMA/RMA, population stdev) and a bar-by-bar
 * backtester for a StrategySpec. It is a sanity check on the idea, NOT a copy of TradingView's broker emulator: the person's own
 * data, spreads and fills will differ. Fill rules are deliberately conservative (stop wins when both levels sit in one bar).
 */
export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number }
const NAN = Number.NaN;

export function sma(src: number[], n: number): number[] {
  const out = new Array(src.length).fill(NAN); let sum = 0, bad = 0;
  for (let i = 0; i < src.length; i++) {
    const v = src[i]; if (Number.isNaN(v)) bad++; else sum += v;
    if (i >= n) { const o = src[i - n]; if (Number.isNaN(o)) bad--; else sum -= o; }
    if (i >= n - 1 && bad === 0) out[i] = sum / n;
  }
  return out;
}
export function rma(src: number[], n: number): number[] {
  const out = new Array(src.length).fill(NAN); let sum = 0, cnt = 0, prev = NAN;
  for (let i = 0; i < src.length; i++) {
    const v = src[i]; if (Number.isNaN(v)) continue;
    if (Number.isNaN(prev)) { sum += v; cnt++; if (cnt === n) { prev = sum / n; out[i] = prev; } }
    else { prev = (v + (n - 1) * prev) / n; out[i] = prev; }
  }
  return out;
}
export function ema(src: number[], n: number): number[] {
  const out = new Array(src.length).fill(NAN), a = 2 / (n + 1); let sum = 0, cnt = 0, prev = NAN;
  for (let i = 0; i < src.length; i++) {
    const v = src[i]; if (Number.isNaN(v)) continue;
    if (Number.isNaN(prev)) { sum += v; cnt++; if (cnt === n) { prev = sum / n; out[i] = prev; } }
    else { prev = a * v + (1 - a) * prev; out[i] = prev; }
  }
  return out;
}
export function stdev(src: number[], n: number): number[] {
  const m = sma(src, n); const out = new Array(src.length).fill(NAN);
  for (let i = n - 1; i < src.length; i++) { if (Number.isNaN(m[i])) continue; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (src[j] - m[i]) ** 2; out[i] = Math.sqrt(s / n); }
  return out;
}
export function highest(src: number[], n: number): number[] { return roll(src, n, Math.max); }
export function lowest(src: number[], n: number): number[] { return roll(src, n, Math.min); }
function roll(src: number[], n: number, f: (...a: number[]) => number): number[] {
  const out = new Array(src.length).fill(NAN);
  for (let i = n - 1; i < src.length; i++) { let r = src[i], bad = false; for (let j = i - n + 1; j <= i; j++) { if (Number.isNaN(src[j])) { bad = true; break; } r = f(r, src[j]); } if (!bad) out[i] = r; }
  return out;
}
export function rsi(src: number[], n: number): number[] {
  const up = src.map((v, i) => (i && !Number.isNaN(v) && !Number.isNaN(src[i - 1]) ? Math.max(v - src[i - 1], 0) : NAN));
  const dn = src.map((v, i) => (i && !Number.isNaN(v) && !Number.isNaN(src[i - 1]) ? Math.max(src[i - 1] - v, 0) : NAN));
  const u = rma(up, n), d = rma(dn, n);
  return u.map((x, i) => (Number.isNaN(x) || Number.isNaN(d[i]) ? NAN : d[i] === 0 ? 100 : x === 0 ? 0 : 100 - 100 / (1 + x / d[i])));
}
const trueRange = (b: Bar[]) => b.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c))));
export const atr = (b: Bar[], n: number) => rma(trueRange(b), n);

export function priceSeries(b: Bar[], p: PriceName): number[] {
  switch (p) {
    case 'open': return b.map((x) => x.o); case 'high': return b.map((x) => x.h); case 'low': return b.map((x) => x.l); case 'close': return b.map((x) => x.c);
    case 'volume': return b.map((x) => x.v); case 'hl2': return b.map((x) => (x.h + x.l) / 2); case 'hlc3': return b.map((x) => (x.h + x.l + x.c) / 3);
    case 'ohlc4': return b.map((x) => (x.o + x.h + x.l + x.c) / 4);
  }
}

export function computeIndicator(ind: Indicator, b: Bar[]): number[] {
  const src = priceSeries(b, ind.source || 'close'); const n = ind.length || 14;
  switch (ind.kind) {
    case 'sma': return sma(src, n); case 'ema': return ema(src, n); case 'rsi': return rsi(src, n); case 'atr': return atr(b, n);
    case 'highest': return highest(src, n); case 'lowest': return lowest(src, n); case 'volsma': return sma(b.map((x) => x.v), n);
    case 'macd': { const f = ema(src, ind.fast || 12), s = ema(src, ind.slow || 26); const line = f.map((x, i) => x - s[i]); if (ind.output === 'line') return line; const sig = ema(line, ind.signal || 9); return ind.output === 'signal' ? sig : line.map((x, i) => x - sig[i]); }
    case 'bb': { const m = sma(src, n), sd = stdev(src, n); const k = ind.mult || 2; return ind.output === 'upper' ? m.map((x, i) => x + k * sd[i]) : ind.output === 'lower' ? m.map((x, i) => x - k * sd[i]) : m; }
    case 'stoch': {
      const hh = highest(b.map((x) => x.h), n), ll = lowest(b.map((x) => x.l), n);
      const raw = b.map((x, i) => (hh[i] === ll[i] ? NAN : (100 * (x.c - ll[i])) / (hh[i] - ll[i]))); const k = sma(raw, ind.smooth || 3);
      return ind.output === 'd' ? sma(k, ind.dSmooth || 3) : k;
    }
    case 'adx': {
      const tr = rma(trueRange(b), n);
      const up = b.map((x, i) => (i ? x.h - b[i - 1].h : NAN)), dn = b.map((x, i) => (i ? b[i - 1].l - x.l : NAN));
      const pdm = up.map((u, i) => (Number.isNaN(u) ? NAN : u > dn[i] && u > 0 ? u : 0)), mdm = dn.map((d, i) => (Number.isNaN(d) ? NAN : d > up[i] && d > 0 ? d : 0));
      const rp = rma(pdm, n), rm = rma(mdm, n); const plus = rp.map((x, i) => (100 * x) / tr[i]), minus = rm.map((x, i) => (100 * x) / tr[i]);
      if (ind.output === 'plus') return plus; if (ind.output === 'minus') return minus;
      return rma(plus.map((p, i) => { const s = p + minus[i]; return Number.isNaN(s) ? NAN : (100 * Math.abs(p - minus[i])) / (s === 0 ? 1 : s); }), n);
    }
  }
}

export interface Series { get: (i: number) => number }
function operandAt(o: Operand, b: Bar[], ind: Map<string, number[]>): (i: number) => number {
  if ('value' in o) return () => o.value;
  const ago = o.ago || 0;
  const arr = 'ind' in o ? ind.get(o.ind)! : priceSeries(b, o.price);
  return (i) => (i - ago >= 0 ? arr[i - ago] : NAN);
}
export function compileConditions(cs: Condition[], b: Bar[], ind: Map<string, number[]>): (i: number) => boolean {
  const fs = cs.map((c) => {
    const l = operandAt(c.left, b, ind), r = operandAt(c.right, b, ind);
    return (i: number) => {
      const a = l(i), z = r(i); if (Number.isNaN(a) || Number.isNaN(z)) return false;
      switch (c.op) {
        case '>': return a > z; case '<': return a < z; case '>=': return a >= z; case '<=': return a <= z;
        case 'crosses_above': { if (i < 1) return false; const a0 = l(i - 1), z0 = r(i - 1); return !Number.isNaN(a0) && !Number.isNaN(z0) && a > z && a0 <= z0; }
        case 'crosses_below': { if (i < 1) return false; const a0 = l(i - 1), z0 = r(i - 1); return !Number.isNaN(a0) && !Number.isNaN(z0) && a < z && a0 >= z0; }
      }
    };
  });
  return (i) => fs.length > 0 && fs.every((f) => f(i));
}

export interface Trade { dir: 'long' | 'short'; entryI: number; exitI: number; entry: number; exit: number; r: number; bars: number; reason: 'stop' | 'target' | 'signal' | 'reverse' | 'end' }
export interface Stats { trades: number; winRate: number | null; avgR: number | null; profitFactor: number | null; totalR: number; maxDrawdownR: number; longestLosingStreak: number }
export interface BacktestReport { bars: number; from: number; to: number; all: Stats; inSample: Stats; outOfSample: Stats; trades: Trade[]; notes: string[]; equityR: number[] }

const inSession = (t: number, s?: { startHour: number; endHour: number }) => {
  if (!s) return true; const h = new Date(t).getUTCHours();
  return s.startHour < s.endHour ? h >= s.startHour && h < s.endHour : h >= s.startHour || h < s.endHour;
};

export function backtest(spec: StrategySpec, bars: Bar[], opt: { costPoints?: number; oosFraction?: number } = {}): BacktestReport {
  if (bars.length < 200) throw new Error('Need at least 200 bars to test an idea (a few hundred trades-worth of history is better).');
  const cost = Math.max(0, opt.costPoints || 0); const oos = Math.min(0.5, Math.max(0.1, opt.oosFraction ?? 0.3));
  const ind = new Map<string, number[]>(); for (const i of spec.indicators) ind.set(i.id, computeIndicator(i, bars));
  const sig = { le: compileConditions(spec.longEntry, bars, ind), se: compileConditions(spec.shortEntry, bars, ind), lx: compileConditions(spec.longExit, bars, ind), sx: compileConditions(spec.shortExit, bars, ind) };
  const canLong = spec.direction !== 'short', canShort = spec.direction !== 'long';
  const distAt = (i: number): { stop: number; tp: number } | null => {
    const st = spec.stop; if (!st) return null; const c = bars[i].c;
    const one = (rule: { type: string; value: number; atr?: string }): number => rule.type === 'atr' ? rule.value * (ind.get(rule.atr!)?.[i] ?? NAN) : rule.type === 'percent' ? (c * rule.value) / 100 : rule.value;
    const stop = one(st); if (!(stop > 0)) return null;
    const tp = spec.target ? (spec.target.type === 'rr' ? stop * spec.target.value : one(spec.target)) : NAN;
    return { stop, tp };
  };
  const trades: Trade[] = [];
  let pos: { dir: 'long' | 'short'; entryI: number; entry: number; stop: number; target: number; dist: number } | null = null;
  let pend: { dir: 'long' | 'short'; dist: number; tp: number } | null = null; let exitNext: Trade['reason'] | null = null;
  const close = (px: number, i: number, reason: Trade['reason']) => {
    if (!pos) return; const sign = pos.dir === 'long' ? 1 : -1;
    trades.push({ dir: pos.dir, entryI: pos.entryI, exitI: i, entry: pos.entry, exit: px, r: ((px - pos.entry) * sign - cost) / pos.dist, bars: i - pos.entryI, reason }); pos = null;
  };
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    // 1) orders queued on the previous close fill at this open
    if (exitNext && pos) { close(b.o, i, exitNext); } exitNext = null;
    if (pend && !pos) { const d = pend; pos = { dir: d.dir, entryI: i, entry: b.o, dist: d.dist, stop: d.dir === 'long' ? b.o - d.dist : b.o + d.dist, target: Number.isNaN(d.tp) ? NAN : d.dir === 'long' ? b.o + d.tp : b.o - d.tp }; }
    pend = null;
    // 2) stop / target inside this bar (stop first if both are reachable)
    if (pos) {
      const p = pos as NonNullable<typeof pos>;
      if (p.dir === 'long') { if (b.l <= p.stop) close(Math.min(p.stop, b.o), i, 'stop'); else if (!Number.isNaN(p.target) && b.h >= p.target) close(Math.max(p.target, b.o), i, 'target'); }
      else { if (b.h >= p.stop) close(Math.max(p.stop, b.o), i, 'stop'); else if (!Number.isNaN(p.target) && b.l <= p.target) close(Math.min(p.target, b.o), i, 'target'); }
    }
    // 3) signals at this close queue orders for the next open
    if (i === bars.length - 1) break;
    const ok = inSession(b.t, spec.session);
    const wantLong = canLong && ok && sig.le(i), wantShort = canShort && ok && sig.se(i);
    if (pos) {
      const p = pos as NonNullable<typeof pos>;
      if (p.dir === 'long') { if (spec.longExit.length && sig.lx(i)) exitNext = 'signal'; if (wantShort && !wantLong) { const d = distAt(i); if (d) { pend = { dir: 'short', dist: d.stop, tp: d.tp }; exitNext = 'reverse'; } } }
      else { if (spec.shortExit.length && sig.sx(i)) exitNext = 'signal'; if (wantLong && !wantShort) { const d = distAt(i); if (d) { pend = { dir: 'long', dist: d.stop, tp: d.tp }; exitNext = 'reverse'; } } }
    } else if (wantLong !== wantShort) {
      const d = distAt(i); if (d) pend = { dir: wantLong ? 'long' : 'short', dist: d.stop, tp: d.tp };
    }
  }
  if (pos) close(bars[bars.length - 1].c, bars.length - 1, 'end');
  const split = Math.floor(bars.length * (1 - oos));
  const isT = trades.filter((t) => t.entryI < split), osT = trades.filter((t) => t.entryI >= split);
  const equityR: number[] = []; let run = 0; for (const t of trades) { run += t.r; equityR.push(Number(run.toFixed(3))); }
  const notes: string[] = [];
  if (cost === 0) notes.push('No trading costs were assumed. Real spreads and commission lower every number here.');
  if (trades.length < 30) notes.push(`Only ${trades.length} trades: too few to say anything reliable. Test on more history.`);
  const a = stats(isT), z = stats(osT);
  if (a.trades >= 10 && z.trades >= 5 && a.avgR !== null && z.avgR !== null) {
    if (a.avgR > 0 && z.avgR <= 0) notes.push('Possible overfit: it made money on the first part of the data and lost on the last part, which it was not tuned on.');
    else if (a.avgR > 0 && z.avgR < a.avgR * 0.4) notes.push('The edge shrinks a lot on the last part of the data (out-of-sample). Treat the first-part result as optimistic.');
    else if (a.avgR > 0 && z.avgR >= a.avgR * 0.4) notes.push('The result held up on the last part of the data, which is a good sign but not proof.');
  } else notes.push('Not enough trades in each part of the data to compare in-sample and out-of-sample.');
  notes.push('A backtest is evidence about the past, not a forecast. Forward-test on a demo account before risking money.');
  return { bars: bars.length, from: bars[0].t, to: bars[bars.length - 1].t, all: stats(trades), inSample: a, outOfSample: z, trades: trades.slice(0, 500), notes, equityR: equityR.length > 400 ? equityR.filter((_, i) => i % Math.ceil(equityR.length / 400) === 0) : equityR };
}

export function stats(t: Trade[]): Stats {
  if (!t.length) return { trades: 0, winRate: null, avgR: null, profitFactor: null, totalR: 0, maxDrawdownR: 0, longestLosingStreak: 0 };
  const w = t.filter((x) => x.r > 0), l = t.filter((x) => x.r <= 0); const gw = w.reduce((s, x) => s + x.r, 0), gl = Math.abs(l.reduce((s, x) => s + x.r, 0));
  let peak = 0, run = 0, dd = 0, streak = 0, best = 0; for (const x of t) { run += x.r; peak = Math.max(peak, run); dd = Math.max(dd, peak - run); if (x.r <= 0) { streak++; best = Math.max(best, streak); } else streak = 0; }
  const r3 = (n: number) => Number(n.toFixed(3));
  return { trades: t.length, winRate: r3(w.length / t.length), avgR: r3(run / t.length), profitFactor: gl === 0 ? null : r3(gw / gl), totalR: r3(run), maxDrawdownR: r3(dd), longestLosingStreak: best };
}

/** Reads TradingView ("time,open,high,low,close,Volume") and MetaTrader ("<DATE>\t<TIME>\t<OPEN>…") exports. */
export function parseBars(text: string, maxRows = 100_000): { bars: Bar[]; skipped: number } {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim()); if (lines.length < 2) throw new Error('The file has no rows.');
  const delim = ['\t', ';', ','].find((d) => lines[0].includes(d)) || ','; const head = lines[0].split(delim).map((h) => h.replace(/[<>"']/g, '').trim().toLowerCase());
  const find = (...n: string[]) => head.findIndex((h) => n.includes(h));
  const iT = find('time', 'datetime', 'timestamp', 'date'), iD = find('date'), iTm = find('time'), o = find('open'), h = find('high'), l = find('low'), c = find('close'), v = find('volume', 'vol', 'tickvol', 'tick_volume', 'real volume');
  if ([o, h, l, c].some((x) => x < 0) || (iT < 0 && iD < 0)) throw new Error('Could not find the columns. Expected time, open, high, low, close (and optionally volume).');
  const bars: Bar[] = []; let skipped = 0;
  for (const line of lines.slice(1)) {
    const p = line.split(delim).map((x) => x.trim().replace(/^"|"$/g, ''));
    const raw = iD >= 0 && iTm >= 0 && iD !== iTm ? `${p[iD].replace(/\./g, '-')}T${p[iTm]}Z` : p[iT];
    let t = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(raw) ? raw : raw.replace(' ', 'T').replace(/\./g, '-') + 'Z');
    if (Number.isFinite(t) && t < 1e11) t *= 1000;
    const bar = { t, o: Number(p[o]), h: Number(p[h]), l: Number(p[l]), c: Number(p[c]), v: v >= 0 ? Number(p[v]) || 0 : 0 };
    if (!Number.isFinite(t) || [bar.o, bar.h, bar.l, bar.c].some((x) => !Number.isFinite(x)) || bar.h < bar.l) { skipped++; continue; }
    bars.push(bar);
  }
  bars.sort((a, b) => a.t - b.t);
  return { bars: bars.slice(-maxRows), skipped };
}
