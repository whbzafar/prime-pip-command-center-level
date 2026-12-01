/**
 * Prime Agent — trading rule schema.
 * A "lesson" taught by the user is stored as a Rule: plain data, validated strictly, so the backtester
 * never executes anything it does not understand and the agent can ask about whatever is missing.
 */
export type Direction = 'long' | 'short';

export type Condition =
  | { type: 'price_above_ema'; period: number }
  | { type: 'price_below_ema'; period: number }
  | { type: 'ema_cross_up'; fast: number; slow: number }
  | { type: 'ema_cross_down'; fast: number; slow: number }
  | { type: 'rsi_below'; period: number; level: number }
  | { type: 'rsi_above'; period: number; level: number }
  | { type: 'breakout_high'; lookback: number }
  | { type: 'breakout_low'; lookback: number }
  | { type: 'atr_above_avg'; period: number; mult: number }
  | { type: 'hours_utc'; from: number; to: number }
  | { type: 'liquidity_sweep_low' | 'liquidity_sweep_high'; swing: number; lookback: number }
  | { type: 'bos_up' | 'bos_down' | 'choch_up' | 'choch_down'; swing: number }
  | { type: 'fvg_retest_bull' | 'fvg_retest_bear'; maxAge: number }
  | { type: 'ob_retest_bull' | 'ob_retest_bear'; swing: number; maxAge: number }
  | { type: 'macd_cross_up' | 'macd_cross_down'; fast: number; slow: number; signal: number }
  | { type: 'bb_below_lower' | 'bb_above_upper'; period: number; mult: number }
  | { type: 'adx_above'; period: number; level: number }
  | { type: 'stoch_below' | 'stoch_above'; period: number; level: number }
  | { type: 'engulfing_bull' | 'engulfing_bear' }
  | { type: 'pinbar_bull' | 'pinbar_bear'; ratio: number };

export interface Rule {
  name: string;
  direction: Direction;
  entry: Condition[];                       // ALL must be true on the closed bar; entry is at the NEXT bar open
  stop: { atrPeriod: number; atrMult: number };
  targetR: number;                          // take-profit as a multiple of the stop distance
  maxBars: number;                          // time stop
}

export interface Question { field: string; ask: string }

const intIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const numIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

function checkCondition(c: any): string | null {
  if (!c || typeof c !== 'object') return 'condition must be an object';
  switch (c.type) {
    case 'price_above_ema': case 'price_below_ema': return intIn(c.period, 2, 500) ? null : 'EMA period must be a whole number 2–500';
    case 'ema_cross_up': case 'ema_cross_down':
      if (!intIn(c.fast, 2, 500) || !intIn(c.slow, 2, 500)) return 'EMA periods must be whole numbers 2–500';
      return c.fast < c.slow ? null : 'fast EMA must be shorter than slow EMA';
    case 'rsi_below': case 'rsi_above': return intIn(c.period, 2, 100) && numIn(c.level, 1, 99) ? null : 'RSI needs period 2–100 and level 1–99';
    case 'breakout_high': case 'breakout_low': return intIn(c.lookback, 2, 500) ? null : 'lookback must be a whole number 2–500';
    case 'atr_above_avg': return intIn(c.period, 2, 100) && numIn(c.mult, 0.1, 10) ? null : 'ATR filter needs period 2–100 and multiple 0.1–10';
    case 'hours_utc': return intIn(c.from, 0, 23) && intIn(c.to, 0, 23) ? null : 'hours must be whole numbers 0–23 (UTC)';
    case 'liquidity_sweep_low': case 'liquidity_sweep_high': return intIn(c.swing, 1, 10) && intIn(c.lookback, 5, 300) ? null : 'sweep needs swing strength 1–10 and lookback 5–300 candles';
    case 'bos_up': case 'bos_down': case 'choch_up': case 'choch_down': return intIn(c.swing, 1, 10) ? null : 'structure needs swing strength 1–10';
    case 'fvg_retest_bull': case 'fvg_retest_bear': return intIn(c.maxAge, 2, 100) ? null : 'FVG age must be 2–100 candles';
    case 'ob_retest_bull': case 'ob_retest_bear': return intIn(c.swing, 1, 10) && intIn(c.maxAge, 2, 100) ? null : 'order block needs swing strength 1–10 and age 2–100 candles';
    case 'macd_cross_up': case 'macd_cross_down': return intIn(c.fast, 2, 100) && intIn(c.slow, 3, 200) && intIn(c.signal, 2, 50) && c.fast < c.slow ? null : 'MACD needs fast < slow (2–200) and signal 2–50';
    case 'bb_below_lower': case 'bb_above_upper': return intIn(c.period, 5, 200) && numIn(c.mult, 0.5, 5) ? null : 'Bollinger needs period 5–200 and width 0.5–5';
    case 'adx_above': return intIn(c.period, 5, 100) && numIn(c.level, 5, 80) ? null : 'ADX needs period 5–100 and level 5–80';
    case 'stoch_below': case 'stoch_above': return intIn(c.period, 3, 100) && numIn(c.level, 1, 99) ? null : 'Stochastic needs period 3–100 and level 1–99';
    case 'engulfing_bull': case 'engulfing_bear': return null;
    case 'pinbar_bull': case 'pinbar_bear': return numIn(c.ratio, 1, 10) ? null : 'pin bar wick ratio must be 1–10';
    default: return `unknown condition type "${String(c.type)}"`;
  }
}

/** Validate untrusted input. Returns the clean rule, or the questions the agent still needs answered. */
export function validateRule(input: any): { ok: true; rule: Rule } | { ok: false; questions: Question[] } {
  const q: Question[] = [];
  const r = input && typeof input === 'object' ? input : {};
  if (typeof r.name !== 'string' || !r.name.trim()) q.push({ field: 'name', ask: 'What do you call this setup?' });
  if (r.direction !== 'long' && r.direction !== 'short') q.push({ field: 'direction', ask: 'Does this setup buy (long) or sell (short)?' });
  if (!Array.isArray(r.entry) || r.entry.length === 0) q.push({ field: 'entry', ask: 'What exactly must be true on the chart before you enter?' });
  else if (r.entry.length > 8) q.push({ field: 'entry', ask: 'That is more than 8 conditions — which ones really matter?' });
  else r.entry.forEach((c: any, i: number) => { const e = checkCondition(c); if (e) q.push({ field: `entry[${i}]`, ask: `Condition ${i + 1}: ${e}.` }); });
  if (!r.stop || !intIn(r.stop.atrPeriod, 2, 100) || !numIn(r.stop.atrMult, 0.2, 20)) q.push({ field: 'stop', ask: 'Where does your stop go? (as a multiple of ATR, e.g. 1.5 × ATR(14))' });
  if (!numIn(r.targetR, 0.2, 20)) q.push({ field: 'targetR', ask: 'What reward-to-risk do you aim for? (e.g. 2 means target is 2× the stop)' });
  if (!intIn(r.maxBars, 1, 2000)) q.push({ field: 'maxBars', ask: 'If neither stop nor target is hit, after how many candles do you close the trade?' });
  if (q.length) return { ok: false, questions: q };
  return {
    ok: true,
    rule: {
      name: r.name.trim().slice(0, 80), direction: r.direction,
      entry: r.entry.map((c: any) => ({ ...c })), stop: { atrPeriod: r.stop.atrPeriod, atrMult: r.stop.atrMult },
      targetR: r.targetR, maxBars: r.maxBars,
    },
  };
}
