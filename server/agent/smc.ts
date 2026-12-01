import type { Bar } from './backtest.js';

/**
 * Smart-money / SBT building blocks and extra indicators, all CAUSAL: the value at bar i uses bars ≤ i only,
 * and a swing point only counts once it is confirmed (L candles later). The same definitions are mirrored
 * in the MQL5 robot and the Pine script, so the backtest, the live watch and the robot agree.
 *
 *  swing high at j: high[j] > the L highs before it and ≥ the L highs after it (confirmed at j+L). Lows mirrored.
 *  liquidity sweep low: the candle trades below the most recent confirmed swing low (within `lookback`) and CLOSES back above it.
 *  BOS up: first close above the most recent confirmed swing high (searched up to 300 candles back).
 *  CHoCH up: a BOS up when the previous break of structure was down.
 *  FVG retest (bull): an unfilled bullish gap (low[k] > high[k-2]) formed in the last `maxAge` candles; this candle trades into it and closes inside/above it.
 *  Order block retest (bull): the last bearish candle (within 10) before a BOS up in the last `maxAge` candles, not closed below since; this candle trades into it and closes above its low.
 */
export const SWING_MAX_BACK = 300;

export function pivots(bars: Bar[], L: number) {
  const n = bars.length, ph = new Array<boolean>(n).fill(false), pl = new Array<boolean>(n).fill(false);
  for (let j = L; j < n - L; j++) {
    let isH = true, isL = true;
    for (let k = 1; k <= L && (isH || isL); k++) {
      if (!(bars[j].high > bars[j - k].high) || !(bars[j].high >= bars[j + k].high)) isH = false;
      if (!(bars[j].low < bars[j - k].low) || !(bars[j].low <= bars[j + k].low)) isL = false;
    }
    ph[j] = isH; pl[j] = isL;
  }
  return { ph, pl };
}

/** Most recent swing (index) confirmed by bar `by` (j + L ≤ by), no older than `maxBack` from `from`. -1 if none. */
function lastSwing(flags: boolean[], L: number, by: number, from: number, maxBack: number): number {
  for (let j = by - L; j >= 0 && from - j <= maxBack; j--) if (flags[j]) return j;
  return -1;
}

export type Dir = 1 | -1 | 0;
/** Break of structure at every bar: +1 first close above the last swing high, -1 first close below the last swing low. */
export function structureBreaks(bars: Bar[], L: number): { brk: Dir[]; level: number[] } {
  const { ph, pl } = pivots(bars, L), n = bars.length;
  const brk = new Array<Dir>(n).fill(0), level = new Array<number>(n).fill(NaN);
  for (let i = 1; i < n; i++) {
    const h = lastSwing(ph, L, i - 1, i, SWING_MAX_BACK), l = lastSwing(pl, L, i - 1, i, SWING_MAX_BACK);
    if (h >= 0 && bars[i].close > bars[h].high && bars[i - 1].close <= bars[h].high) { brk[i] = 1; level[i] = bars[h].high; }
    else if (l >= 0 && bars[i].close < bars[l].low && bars[i - 1].close >= bars[l].low) { brk[i] = -1; level[i] = bars[l].low; }
  }
  return { brk, level };
}

export interface Series { ok: boolean[]; info: (i: number) => string }
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');

export function sweep(bars: Bar[], L: number, lookback: number, side: 'low' | 'high'): Series {
  const { ph, pl } = pivots(bars, L), n = bars.length, ok = new Array<boolean>(n).fill(false), lvl = new Array<number>(n).fill(NaN);
  for (let i = 1; i < n; i++) {
    const j = lastSwing(side === 'low' ? pl : ph, L, i - 1, i, lookback);
    if (j < 0) continue;
    const p = side === 'low' ? bars[j].low : bars[j].high; lvl[i] = p;
    ok[i] = side === 'low' ? bars[i].low < p && bars[i].close > p : bars[i].high > p && bars[i].close < p;
  }
  return { ok, info: (i) => Number.isFinite(lvl[i]) ? `Swing ${side} ${f2(lvl[i])}: candle ${side === 'low' ? 'low' : 'high'} ${f2(side === 'low' ? bars[i].low : bars[i].high)}, close ${f2(bars[i].close)} (needs a wick ${side === 'low' ? 'below' : 'above'} and a close back ${side === 'low' ? 'above' : 'below'})` : `No confirmed swing ${side} in the last ${lookback} candles` };
}

export function bos(bars: Bar[], L: number, dir: 1 | -1, choch: boolean): Series {
  const { brk, level } = structureBreaks(bars, L), n = bars.length, ok = new Array<boolean>(n).fill(false);
  let prev: Dir = 0;
  for (let i = 0; i < n; i++) {
    if (brk[i] === dir) ok[i] = !choch || prev === -dir;
    if (brk[i] !== 0) prev = brk[i];
  }
  const name = `${choch ? 'CHoCH' : 'BOS'} ${dir === 1 ? 'up' : 'down'}`;
  return { ok, info: (i) => (brk[i] === dir ? `${name} through ${f2(level[i])}${choch && !ok[i] ? ' (but the previous break was the same way, so not a change of character)' : ''}` : `No ${name} on this candle (close ${f2(bars[i].close)})`) };
}

export function fvgRetest(bars: Bar[], maxAge: number, side: 'bull' | 'bear'): Series {
  const n = bars.length, ok = new Array<boolean>(n).fill(false), zone: ([number, number] | null)[] = new Array(n).fill(null);
  for (let i = 3; i < n; i++) {
    for (let k = i - 1; k >= Math.max(2, i - maxAge); k--) {
      const bottom = side === 'bull' ? bars[k - 2].high : bars[k].high, top = side === 'bull' ? bars[k].low : bars[k - 2].low;
      if (!(top > bottom)) continue;
      let filled = false;
      for (let m = k + 1; m < i && !filled; m++) filled = side === 'bull' ? bars[m].low <= bottom : bars[m].high >= top;
      if (filled) continue;
      const hit = side === 'bull' ? bars[i].low <= top && bars[i].close >= bottom : bars[i].high >= bottom && bars[i].close <= top;
      if (hit) { ok[i] = true; zone[i] = [bottom, top]; break; }
      if (!zone[i]) zone[i] = [bottom, top];
    }
  }
  return { ok, info: (i) => (zone[i] ? `${side === 'bull' ? 'Bullish' : 'Bearish'} FVG ${f2(zone[i]![0])}–${f2(zone[i]![1])}: ${ok[i] ? 'price tapped into it and held' : 'not tapped on this candle'}` : `No unfilled ${side === 'bull' ? 'bullish' : 'bearish'} FVG in the last ${maxAge} candles`) };
}

export function obRetest(bars: Bar[], L: number, maxAge: number, side: 'bull' | 'bear'): Series {
  const { brk } = structureBreaks(bars, L), n = bars.length, ok = new Array<boolean>(n).fill(false), zone: ([number, number] | null)[] = new Array(n).fill(null);
  const want = side === 'bull' ? 1 : -1;
  for (let i = 2; i < n; i++) {
    for (let b = i - 1; b >= Math.max(1, i - maxAge); b--) {
      if (brk[b] !== want) continue;
      let t = -1;
      for (let s = b - 1; s >= Math.max(0, b - 10); s--) if (side === 'bull' ? bars[s].close < bars[s].open : bars[s].close > bars[s].open) { t = s; break; }
      if (t < 0) continue;
      const lo = bars[t].low, hi = bars[t].high;
      let broken = false;
      for (let m = b + 1; m < i && !broken; m++) broken = side === 'bull' ? bars[m].close < lo : bars[m].close > hi;
      if (broken) continue;
      const hit = side === 'bull' ? bars[i].low <= hi && bars[i].close >= lo : bars[i].high >= lo && bars[i].close <= hi;
      if (hit) { ok[i] = true; zone[i] = [lo, hi]; break; }
      if (!zone[i]) zone[i] = [lo, hi];
    }
  }
  return { ok, info: (i) => (zone[i] ? `${side === 'bull' ? 'Bullish' : 'Bearish'} order block ${f2(zone[i]![0])}–${f2(zone[i]![1])}: ${ok[i] ? 'price retested it and held' : 'not retested on this candle'}` : `No valid ${side === 'bull' ? 'bullish' : 'bearish'} order block from a break of structure in the last ${maxAge} candles`) };
}

// ── extra indicators ──
const ema = (v: number[], p: number) => { const out = new Array(v.length).fill(NaN); let prev = NaN, cnt = 0, sum = 0; const k = 2 / (p + 1); for (let i = 0; i < v.length; i++) { if (!Number.isFinite(v[i])) continue; if (cnt < p) { sum += v[i]; cnt++; if (cnt === p) { prev = sum / p; out[i] = prev; } } else { prev = v[i] * k + prev * (1 - k); out[i] = prev; } } return out; };
const sma = (v: number[], p: number) => { const out = new Array(v.length).fill(NaN); const buf: number[] = []; let s = 0; for (let i = 0; i < v.length; i++) { if (!Number.isFinite(v[i])) continue; buf.push(v[i]); s += v[i]; if (buf.length > p) s -= buf.shift()!; if (buf.length === p) out[i] = s / p; } return out; };

export function macdCross(bars: Bar[], fast: number, slow: number, signal: number, dir: 1 | -1): Series {
  const c = bars.map((b) => b.close), f = ema(c, fast), s = ema(c, slow), m = f.map((x, i) => x - s[i]), sig = sma(m, signal), n = bars.length;
  const ok = new Array<boolean>(n).fill(false);
  for (let i = 1; i < n; i++) if ([m[i], m[i - 1], sig[i], sig[i - 1]].every(Number.isFinite)) ok[i] = dir === 1 ? m[i - 1] <= sig[i - 1] && m[i] > sig[i] : m[i - 1] >= sig[i - 1] && m[i] < sig[i];
  return { ok, info: (i) => `MACD ${f2(m[i])} vs signal ${f2(sig[i])} (needs a fresh cross ${dir === 1 ? 'up' : 'down'})` };
}
export function bollinger(bars: Bar[], period: number, mult: number, side: 'below_lower' | 'above_upper'): Series {
  const c = bars.map((b) => b.close), n = bars.length, ok = new Array<boolean>(n).fill(false), band = new Array<number>(n).fill(NaN);
  for (let i = period - 1; i < n; i++) {
    let s = 0; for (let k = i - period + 1; k <= i; k++) s += c[k]; const mean = s / period;
    let v = 0; for (let k = i - period + 1; k <= i; k++) v += (c[k] - mean) ** 2; const sd = Math.sqrt(v / period);
    band[i] = side === 'below_lower' ? mean - mult * sd : mean + mult * sd; ok[i] = side === 'below_lower' ? c[i] < band[i] : c[i] > band[i];
  }
  return { ok, info: (i) => `Close ${f2(c[i])} vs ${side === 'below_lower' ? 'lower' : 'upper'} Bollinger ${f2(band[i])} (${period}, ${mult})` };
}
export function adx(bars: Bar[], period: number, level: number): Series {
  const n = bars.length, out = new Array<number>(n).fill(NaN); let tr = 0, pdm = 0, ndm = 0, adxv = NaN; const dxs: number[] = [];
  for (let i = 1; i < n; i++) {
    const up = bars[i].high - bars[i - 1].high, dn = bars[i - 1].low - bars[i].low;
    const t = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
    const p = up > dn && up > 0 ? up : 0, q = dn > up && dn > 0 ? dn : 0;
    if (i <= period) { tr += t; pdm += p; ndm += q; if (i < period) continue; } else { tr = tr - tr / period + t; pdm = pdm - pdm / period + p; ndm = ndm - ndm / period + q; }
    const pdi = tr ? (100 * pdm) / tr : 0, ndi = tr ? (100 * ndm) / tr : 0, dx = pdi + ndi ? (100 * Math.abs(pdi - ndi)) / (pdi + ndi) : 0;
    if (!Number.isFinite(adxv)) { dxs.push(dx); if (dxs.length === period) adxv = dxs.reduce((a, b) => a + b, 0) / period; } else adxv = (adxv * (period - 1) + dx) / period;
    out[i] = adxv;
  }
  return { ok: out.map((x) => Number.isFinite(x) && x > level), info: (i) => `ADX(${period}) ${f2(out[i])} (needs above ${level})` };
}
export function stoch(bars: Bar[], period: number, level: number, side: 'below' | 'above'): Series {
  const n = bars.length, k = new Array<number>(n).fill(NaN);
  for (let i = period - 1; i < n; i++) { let hh = -Infinity, ll = Infinity; for (let j = i - period + 1; j <= i; j++) { hh = Math.max(hh, bars[j].high); ll = Math.min(ll, bars[j].low); } k[i] = hh > ll ? ((bars[i].close - ll) / (hh - ll)) * 100 : 50; }
  return { ok: k.map((x) => Number.isFinite(x) && (side === 'below' ? x < level : x > level)), info: (i) => `Stochastic %K(${period}) ${f2(k[i])} (needs ${side} ${level})` };
}
export function engulfing(bars: Bar[], side: 'bull' | 'bear'): Series {
  const n = bars.length, ok = new Array<boolean>(n).fill(false);
  for (let i = 1; i < n; i++) { const a = bars[i - 1], b = bars[i]; ok[i] = side === 'bull' ? a.close < a.open && b.close > b.open && b.close >= a.open && b.open <= a.close : a.close > a.open && b.close < b.open && b.close <= a.open && b.open >= a.close; }
  return { ok, info: (i) => `${ok[i] ? '' : 'No '}${side === 'bull' ? 'bullish' : 'bearish'} engulfing candle` };
}
export function pinbar(bars: Bar[], ratio: number, side: 'bull' | 'bear'): Series {
  const n = bars.length, ok = new Array<boolean>(n).fill(false);
  for (let i = 0; i < n; i++) {
    const b = bars[i], range = b.high - b.low; if (!(range > 0)) continue;
    const body = Math.max(Math.abs(b.close - b.open), range * 0.05), lower = Math.min(b.open, b.close) - b.low, upper = b.high - Math.max(b.open, b.close);
    ok[i] = side === 'bull' ? lower >= ratio * body && b.close >= b.low + range * (2 / 3) : upper >= ratio * body && b.close <= b.low + range / 3;
  }
  return { ok, info: (i) => `${ok[i] ? '' : 'No '}${side === 'bull' ? 'bullish (long lower wick)' : 'bearish (long upper wick)'} pin bar (wick ≥ ${ratio}× body)` };
}
