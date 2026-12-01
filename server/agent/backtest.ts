import type { Condition, Rule } from './rule.js';
import * as smc from './smc.js';

export interface Bar { timestamp: number; open: number; high: number; low: number; close: number; volume?: number }
export interface TradeResult { entryTime: number; exitTime: number; direction: 'long' | 'short'; entry: number; exit: number; r: number; reason: 'target' | 'stop' | 'time' }
export interface Stats {
  trades: number; winRate: number | null; avgR: number | null; profitFactor: number | null;
  totalR: number; maxDrawdownR: number; bestR: number | null; worstR: number | null;
}
export interface BacktestReport {
  bars: number; from: number | null; to: number | null; costPerTradeR: number;
  all: Stats; inSample: Stats; outOfSample: Stats; buyHoldPct: number | null;
  verdict: { level: 'insufficient' | 'weak' | 'unproven' | 'promising'; text: string };
  trades: TradeResult[];
}

// ── indicators (all causal: value at i uses bars ≤ i only) ──
export function ema(v: number[], p: number): number[] {
  const out = new Array(v.length).fill(NaN); const k = 2 / (p + 1);
  let prev = NaN;
  for (let i = 0; i < v.length; i++) {
    if (i === p - 1) { let s = 0; for (let j = 0; j < p; j++) s += v[j]; prev = s / p; out[i] = prev; }
    else if (i >= p) { prev = v[i] * k + prev * (1 - k); out[i] = prev; }
  }
  return out;
}
export function rsi(c: number[], p: number): number[] {
  const out = new Array(c.length).fill(NaN); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= p) { g += up; l += dn; if (i === p) { g /= p; l /= p; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } }
    else { g = (g * (p - 1) + up) / p; l = (l * (p - 1) + dn) / p; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return out;
}
export function atr(b: Bar[], p: number): number[] {
  const out = new Array(b.length).fill(NaN); let prev = NaN;
  for (let i = 1; i < b.length; i++) {
    const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close));
    if (i < p) continue;
    if (i === p) { let s = 0; for (let j = 1; j <= p; j++) s += Math.max(b[j].high - b[j].low, Math.abs(b[j].high - b[j - 1].close), Math.abs(b[j].low - b[j - 1].close)); prev = s / p; }
    else prev = (prev * (p - 1) + tr) / p;
    out[i] = prev;
  }
  return out;
}
export function sma(v: number[], p: number): number[] {
  const out = new Array(v.length).fill(NaN); let s = 0, n = 0;
  for (let i = 0; i < v.length; i++) {
    if (Number.isFinite(v[i])) { s += v[i]; n++; } 
    if (i >= p && Number.isFinite(v[i - p])) { s -= v[i - p]; n--; }
    if (n === p) out[i] = s / p;
  }
  return out;
}


/** Series for the smart-money and extra-indicator conditions (null for the classic ones). */
export function series(c: Condition, bars: Bar[]): smc.Series | null {
  switch (c.type) {
    case 'liquidity_sweep_low': return smc.sweep(bars, c.swing, c.lookback, 'low');
    case 'liquidity_sweep_high': return smc.sweep(bars, c.swing, c.lookback, 'high');
    case 'bos_up': return smc.bos(bars, c.swing, 1, false);
    case 'bos_down': return smc.bos(bars, c.swing, -1, false);
    case 'choch_up': return smc.bos(bars, c.swing, 1, true);
    case 'choch_down': return smc.bos(bars, c.swing, -1, true);
    case 'fvg_retest_bull': return smc.fvgRetest(bars, c.maxAge, 'bull');
    case 'fvg_retest_bear': return smc.fvgRetest(bars, c.maxAge, 'bear');
    case 'ob_retest_bull': return smc.obRetest(bars, c.swing, c.maxAge, 'bull');
    case 'ob_retest_bear': return smc.obRetest(bars, c.swing, c.maxAge, 'bear');
    case 'macd_cross_up': return smc.macdCross(bars, c.fast, c.slow, c.signal, 1);
    case 'macd_cross_down': return smc.macdCross(bars, c.fast, c.slow, c.signal, -1);
    case 'bb_below_lower': return smc.bollinger(bars, c.period, c.mult, 'below_lower');
    case 'bb_above_upper': return smc.bollinger(bars, c.period, c.mult, 'above_upper');
    case 'adx_above': return smc.adx(bars, c.period, c.level);
    case 'stoch_below': return smc.stoch(bars, c.period, c.level, 'below');
    case 'stoch_above': return smc.stoch(bars, c.period, c.level, 'above');
    case 'engulfing_bull': return smc.engulfing(bars, 'bull');
    case 'engulfing_bear': return smc.engulfing(bars, 'bear');
    case 'pinbar_bull': return smc.pinbar(bars, c.ratio, 'bull');
    case 'pinbar_bear': return smc.pinbar(bars, c.ratio, 'bear');
    default: return null;
  }
}

export function compile(c: Condition, bars: Bar[]): (i: number) => boolean {
  const sr = series(c, bars); if (sr) return (i) => !!sr.ok[i];
  const close = bars.map((b) => b.close);
  switch (c.type) {
    case 'price_above_ema': { const e = ema(close, c.period); return (i) => Number.isFinite(e[i]) && close[i] > e[i]; }
    case 'price_below_ema': { const e = ema(close, c.period); return (i) => Number.isFinite(e[i]) && close[i] < e[i]; }
    case 'ema_cross_up': { const f = ema(close, c.fast), s = ema(close, c.slow); return (i) => i > 0 && Number.isFinite(s[i - 1]) && f[i - 1] <= s[i - 1] && f[i] > s[i]; }
    case 'ema_cross_down': { const f = ema(close, c.fast), s = ema(close, c.slow); return (i) => i > 0 && Number.isFinite(s[i - 1]) && f[i - 1] >= s[i - 1] && f[i] < s[i]; }
    case 'rsi_below': { const r = rsi(close, c.period); return (i) => Number.isFinite(r[i]) && r[i] < c.level; }
    case 'rsi_above': { const r = rsi(close, c.period); return (i) => Number.isFinite(r[i]) && r[i] > c.level; }
    case 'breakout_high': return (i) => { if (i < c.lookback) return false; let h = -Infinity; for (let j = i - c.lookback; j < i; j++) h = Math.max(h, bars[j].high); return close[i] > h; };
    case 'breakout_low': return (i) => { if (i < c.lookback) return false; let l = Infinity; for (let j = i - c.lookback; j < i; j++) l = Math.min(l, bars[j].low); return close[i] < l; };
    case 'atr_above_avg': { const a = atr(bars, c.period); const m = sma(a, c.period * 3); return (i) => Number.isFinite(m[i]) && a[i] > m[i] * c.mult; }
    case 'hours_utc': return (i) => { const h = new Date(bars[i].timestamp).getUTCHours(); return c.from <= c.to ? h >= c.from && h <= c.to : h >= c.from || h <= c.to; };
    default: return () => false;
  }
}

function stats(t: TradeResult[]): Stats {
  if (!t.length) return { trades: 0, winRate: null, avgR: null, profitFactor: null, totalR: 0, maxDrawdownR: 0, bestR: null, worstR: null };
  const wins = t.filter((x) => x.r > 0), gp = wins.reduce((s, x) => s + x.r, 0), gl = -t.filter((x) => x.r <= 0).reduce((s, x) => s + x.r, 0);
  let eq = 0, peak = 0, dd = 0;
  for (const x of t) { eq += x.r; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); }
  const total = t.reduce((s, x) => s + x.r, 0), rs = t.map((x) => x.r);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    trades: t.length, winRate: r2((wins.length / t.length) * 100), avgR: r2(total / t.length),
    profitFactor: gl === 0 ? (gp > 0 ? null : null) : r2(gp / gl), totalR: r2(total), maxDrawdownR: r2(dd),
    bestR: r2(Math.max(...rs)), worstR: r2(Math.min(...rs)),
  };
}

/**
 * Backtest rule on bars. Honest by construction:
 *  - signals use only the closed bar; the trade enters at the NEXT bar's open (no lookahead)
 *  - if stop and target are both inside one bar, the STOP is assumed hit first (pessimistic)
 *  - one trade at a time; costPerTradeR is subtracted from every trade (spread/commission/slippage in R)
 */
export function backtest(rule: Rule, bars: Bar[], opts: { costPerTradeR?: number } = {}): BacktestReport {
  const cost = Math.max(0, Math.min(1, opts.costPerTradeR ?? 0.05));
  const n = bars.length;
  const conds = rule.entry.map((c) => compile(c, bars));
  const a = atr(bars, rule.stop.atrPeriod);
  const long = rule.direction === 'long';
  const trades: TradeResult[] = [];
  let i = 1;
  while (i < n - 1) {
    if (!Number.isFinite(a[i]) || !conds.every((f) => f(i))) { i++; continue; }
    const entry = bars[i + 1].open, risk = a[i] * rule.stop.atrMult;
    if (!(risk > 0)) { i++; continue; }
    const stop = long ? entry - risk : entry + risk, target = long ? entry + risk * rule.targetR : entry - risk * rule.targetR;
    let exit = NaN, reason: TradeResult['reason'] = 'time', j = i + 1;
    for (; j < n && j <= i + rule.maxBars; j++) {
      const b = bars[j];
      const hitStop = long ? b.low <= stop : b.high >= stop, hitTarget = long ? b.high >= target : b.low <= target;
      if (hitStop) { exit = stop; reason = 'stop'; break; }
      if (hitTarget) { exit = target; reason = 'target'; break; }
    }
    if (reason === 'time') { j = Math.min(j, n - 1); exit = bars[j].close; }
    const r = ((long ? exit - entry : entry - exit) / risk) - cost;
    trades.push({ entryTime: bars[i + 1].timestamp, exitTime: bars[j].timestamp, direction: rule.direction, entry, exit, r: Math.round(r * 1000) / 1000, reason });
    i = j + 1;
  }
  const splitAt = n ? bars[Math.floor(n * 0.7)].timestamp : 0;
  const ins = trades.filter((t) => t.entryTime < splitAt), oos = trades.filter((t) => t.entryTime >= splitAt);
  const all = stats(trades), inS = stats(ins), outS = stats(oos);
  const bh = n > 1 ? Math.round(((bars[n - 1].close / bars[0].open - 1) * 100) * 100) / 100 : null;

  let verdict: BacktestReport['verdict'];
  if (all.trades < 30) verdict = { level: 'insufficient', text: `Only ${all.trades} trades — too few to judge. Use more history or a lower timeframe before trusting any number here.` };
  else if ((all.avgR ?? 0) <= 0) verdict = { level: 'weak', text: 'After costs this rule loses money on this data. Do not trade it as taught — refine the rule or drop it.' };
  else if (outS.trades < 10 || (outS.avgR ?? 0) <= 0) verdict = { level: 'unproven', text: 'It looks profitable overall but not on the unseen last 30% of data. That is the classic sign of a rule fitted to the past — treat it as unproven.' };
  else verdict = { level: 'promising', text: 'Profitable after costs on both the earlier data and the unseen last 30%. Promising, not proven: paper-trade it before risking money.' };

  return { bars: n, from: n ? bars[0].timestamp : null, to: n ? bars[n - 1].timestamp : null, costPerTradeR: cost, all, inSample: inS, outOfSample: outS, buyHoldPct: bh, verdict, trades: trades.slice(-200) };
}
