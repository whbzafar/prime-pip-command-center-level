import type { Condition, Rule } from './rule.js';
import { atr, backtest, compile, ema, rsi, series, sma, type Bar } from './backtest.js';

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
  const sr = series(c, bars); if (sr) return { type: c.type, ok: !!sr.ok[i], text: sr.info(i) };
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
    default: return { type: (c as any).type, ok, text: String((c as any).type) };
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

/** Audit real trades against a rule: for each trade, the rule's conditions on the last candle that closed BEFORE the entry. */
export interface AuditTrade { openTime: number; direction: 'long' | 'short'; entry: number; sl?: number; exit?: number; profit: number; symbol?: string }
export function auditTrades(rule: Rule, bars: Bar[], tfMs: number, trades: AuditTrade[]) {
  const rows = trades.map((t) => {
    let lo = 0, hi = bars.length - 1, i = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].timestamp + tfMs <= t.openTime) { i = mid; lo = mid + 1; } else hi = mid - 1; }
    const r = t.sl && t.exit && Math.abs(t.entry - t.sl) > 0 ? Math.round((((t.exit - t.entry) * (t.direction === 'long' ? 1 : -1)) / Math.abs(t.entry - t.sl)) * 100) / 100 : null;
    if (i < 60) return { ...t, r, covered: false, met: 0, total: rule.entry.length, followed: false, directionMatch: t.direction === rule.direction, failed: ['No candle history for this date'] };
    const s = scanRule(rule, bars, i);
    const directionMatch = t.direction === rule.direction;
    return { ...t, r, covered: true, met: s.met, total: s.total, followed: s.ready && directionMatch, directionMatch, failed: [...(directionMatch ? [] : [`Traded ${t.direction}, the rule is ${rule.direction}`]), ...s.checks.filter((c) => !c.ok).map((c) => c.text)] };
  });
  const grp = (xs: typeof rows) => ({ trades: xs.length, wins: xs.filter((x) => x.profit > 0).length, winRate: xs.length ? Math.round((xs.filter((x) => x.profit > 0).length / xs.length) * 1000) / 10 : null, profit: Math.round(xs.reduce((s, x) => s + x.profit, 0) * 100) / 100, avgR: xs.some((x) => x.r !== null) ? Math.round((xs.filter((x) => x.r !== null).reduce((s, x) => s + (x.r as number), 0) / Math.max(1, xs.filter((x) => x.r !== null).length)) * 100) / 100 : null });
  const cov = rows.filter((x) => x.covered);
  const reasons = new Map<string, number>();
  for (const x of cov.filter((x) => x.profit <= 0 && !x.followed)) for (const f of x.failed) { const k = f.replace(/[\d.]+/g, '#').slice(0, 80); reasons.set(k, (reasons.get(k) || 0) + 1); }
  return { rows, summary: { all: grp(cov), followed: grp(cov.filter((x) => x.followed)), broke: grp(cov.filter((x) => !x.followed)), notCovered: rows.length - cov.length, lossReasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([reason, count]) => ({ reason, count })) } };
}
