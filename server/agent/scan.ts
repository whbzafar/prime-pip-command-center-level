import type { Condition, Rule } from './rule.js';
import { atr, backtest, compile, ema, rsi, sma, type Bar } from './backtest.js';

/**
 * Live market watch: checks each taught rule on the LAST CLOSED candle of real data.
 * Every condition reports its real value so the agent can explain exactly why a setup is (not) there.
 * A signal is only "ready" when ALL conditions are true on a closed candle; entry is the next candle's open, like the backtest.
 */
export interface CondCheck { type: string; ok: boolean; text: string }
export interface RuleScan {
  name: string; direction: 'long' | 'short'; met: number; total: number; ready: boolean; barTime: number;
  checks: CondCheck[];
  plan: { entry: number; stop: number; target: number; riskPts: number } | null;
  history: { trades: number; winRate: number | null; avgR: number | null } | null;
}
const f = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : 'n/a');

export function explain(c: Condition, bars: Bar[], i: number): CondCheck {
  const close = bars.map((b) => b.close); const ok = compile(c, bars)(i); const px = close[i];
  switch (c.type) {
    case 'price_above_ema': case 'price_below_ema': { const e = ema(close, c.period)[i]; return { type: c.type, ok, text: `Close ${f(px)} vs EMA${c.period} ${f(e)} (${c.type === 'price_above_ema' ? 'needs above' : 'needs below'}, ${f(Math.abs(px - e))} away)` }; }
    case 'ema_cross_up': case 'ema_cross_down': { const a = ema(close, c.fast)[i], b = ema(close, c.slow)[i]; return { type: c.type, ok, text: `EMA${c.fast} ${f(a)} vs EMA${c.slow} ${f(b)} — needs a fresh cross ${c.type === 'ema_cross_up' ? 'up' : 'down'} on this candle` }; }
    case 'rsi_below': case 'rsi_above': { const r = rsi(close, c.period)[i]; return { type: c.type, ok, text: `RSI(${c.period}) ${f(r, 1)} (needs ${c.type === 'rsi_below' ? 'below' : 'above'} ${c.level})` }; }
    case 'breakout_high': case 'breakout_low': {
      let lvl = c.type === 'breakout_high' ? -Infinity : Infinity;
      for (let j = Math.max(0, i - c.lookback); j < i; j++) lvl = c.type === 'breakout_high' ? Math.max(lvl, bars[j].high) : Math.min(lvl, bars[j].low);
      return { type: c.type, ok, text: `Close ${f(px)} vs ${c.lookback}-candle ${c.type === 'breakout_high' ? 'high' : 'low'} ${f(lvl)} (${f(Math.abs(px - lvl))} away)` };
    }
    case 'atr_above_avg': { const a = atr(bars, c.period); const m = sma(a, c.period * 3)[i]; return { type: c.type, ok, text: `ATR(${c.period}) ${f(a[i])} vs average ${f(m)} × ${c.mult}` }; }
    case 'hours_utc': return { type: c.type, ok, text: `Candle hour ${new Date(bars[i].timestamp).getUTCHours()}:00 UTC (window ${c.from}–${c.to} UTC)` };
  }
}

export function scanRule(rule: Rule, bars: Bar[], closedIndex = bars.length - 1): RuleScan {
  const i = closedIndex;
  const checks = rule.entry.map((c) => explain(c, bars, i));
  const met = checks.filter((x) => x.ok).length, ready = met === checks.length && checks.length > 0;
  const a = atr(bars, rule.stop.atrPeriod)[i];
  let plan: RuleScan['plan'] = null;
  if (Number.isFinite(a)) {
    const entry = bars[i].close, risk = a * rule.stop.atrMult, s = rule.direction === 'long' ? 1 : -1;
    plan = { entry: +entry.toFixed(2), stop: +(entry - s * risk).toFixed(2), target: +(entry + s * risk * rule.targetR).toFixed(2), riskPts: +risk.toFixed(2) };
  }
  let history: RuleScan['history'] = null;
  try { const r = backtest(rule, bars.slice(0, i + 1)); history = { trades: r.all.trades, winRate: r.all.winRate, avgR: r.all.avgR }; } catch { /* not enough data */ }
  return { name: rule.name, direction: rule.direction, met, total: checks.length, ready, barTime: bars[i].timestamp, checks, plan, history };
}

/** Index of the last candle that is fully closed at time `now` for candles of length `tfMs`. */
export function lastClosedIndex(bars: Bar[], tfMs: number, now = Date.now()): number {
  let i = bars.length - 1;
  while (i > 0 && bars[i].timestamp + tfMs > now) i--;
  return i;
}
