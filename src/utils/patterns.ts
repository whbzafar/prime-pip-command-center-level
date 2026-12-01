/**
 * Candlestick pattern detector (pure, deterministic). Classic definitions as used by TA-Lib / Bulkowski:
 * every hit is computed from the real OHLC of the candles passed in, so the agent can show a student
 * exactly where each pattern formed instead of describing it from memory.
 */
export type Candle = { time: number; open: number; high: number; low: number; close: number };
export type PatternHit = { index: number; time: number; key: PatternKey; name: string; bias: 'bull' | 'bear' | 'neutral'; price: number };
export type PatternKey =
  | 'doji' | 'hammer' | 'inverted_hammer' | 'hanging_man' | 'shooting_star' | 'bull_engulfing' | 'bear_engulfing'
  | 'morning_star' | 'evening_star' | 'bull_harami' | 'bear_harami' | 'inside_bar' | 'three_white_soldiers'
  | 'three_black_crows' | 'tweezer_top' | 'tweezer_bottom' | 'piercing_line' | 'dark_cloud_cover' | 'marubozu_bull' | 'marubozu_bear';

export const PATTERNS: Record<PatternKey, { name: string; bias: PatternHit['bias']; info: string }> = {
  doji: { name: 'Doji', bias: 'neutral', info: 'Open and close almost equal: indecision. Meaningful at a key level or after a strong move.' },
  hammer: { name: 'Hammer', bias: 'bull', info: 'Small body at the top, lower wick at least twice the body, after a decline: sellers were rejected.' },
  inverted_hammer: { name: 'Inverted Hammer', bias: 'bull', info: 'Small body at the bottom, long upper wick, after a decline: buyers tested higher. Needs confirmation.' },
  hanging_man: { name: 'Hanging Man', bias: 'bear', info: 'Hammer shape after a rise: warning that buyers are tiring. Needs a bearish close next.' },
  shooting_star: { name: 'Shooting Star', bias: 'bear', info: 'Small body at the bottom, long upper wick, after a rise: buyers were rejected at the highs.' },
  bull_engulfing: { name: 'Bullish Engulfing', bias: 'bull', info: 'A bullish body fully covers the previous bearish body: buyers took control.' },
  bear_engulfing: { name: 'Bearish Engulfing', bias: 'bear', info: 'A bearish body fully covers the previous bullish body: sellers took control.' },
  morning_star: { name: 'Morning Star', bias: 'bull', info: 'Big bearish candle, small indecision candle, then a bullish candle closing past the middle of the first: 3-candle bottom.' },
  evening_star: { name: 'Evening Star', bias: 'bear', info: 'Big bullish candle, small indecision candle, then a bearish candle closing past the middle of the first: 3-candle top.' },
  bull_harami: { name: 'Bullish Harami', bias: 'bull', info: 'A small bullish body inside the previous big bearish body: selling pressure is fading.' },
  bear_harami: { name: 'Bearish Harami', bias: 'bear', info: 'A small bearish body inside the previous big bullish body: buying pressure is fading.' },
  inside_bar: { name: 'Inside Bar', bias: 'neutral', info: 'The whole range sits inside the previous candle: compression before a breakout.' },
  three_white_soldiers: { name: 'Three White Soldiers', bias: 'bull', info: 'Three strong bullish candles in a row, each closing higher near its high: steady buying.' },
  three_black_crows: { name: 'Three Black Crows', bias: 'bear', info: 'Three strong bearish candles in a row, each closing lower near its low: steady selling.' },
  tweezer_top: { name: 'Tweezer Top', bias: 'bear', info: 'Two candles with matching highs, bullish then bearish: a double rejection of the same price.' },
  tweezer_bottom: { name: 'Tweezer Bottom', bias: 'bull', info: 'Two candles with matching lows, bearish then bullish: a double rejection of the same price.' },
  piercing_line: { name: 'Piercing Line', bias: 'bull', info: 'After a bearish candle, a bullish candle opens lower and closes above its midpoint.' },
  dark_cloud_cover: { name: 'Dark Cloud Cover', bias: 'bear', info: 'After a bullish candle, a bearish candle opens higher and closes below its midpoint.' },
  marubozu_bull: { name: 'Bullish Marubozu', bias: 'bull', info: 'A full bullish body with almost no wicks: buyers in control from open to close.' },
  marubozu_bear: { name: 'Bearish Marubozu', bias: 'bear', info: 'A full bearish body with almost no wicks: sellers in control from open to close.' },
};

/** Free-text → pattern key (English, Roman Urdu-ish shorthand and common spellings). */
export function patternKey(text: string): PatternKey | null {
  const t = String(text || '').toLowerCase().replace(/[^a-z ]/g, ' ');
  const pairs: [RegExp, PatternKey][] = [
    [/morning\s*star/, 'morning_star'], [/evening\s*star/, 'evening_star'], [/shooting/, 'shooting_star'], [/inverted/, 'inverted_hammer'],
    [/hanging/, 'hanging_man'], [/hammer/, 'hammer'], [/bear\w*\s*engulf/, 'bear_engulfing'], [/engulf/, 'bull_engulfing'],
    [/bear\w*\s*harami/, 'bear_harami'], [/harami/, 'bull_harami'], [/inside/, 'inside_bar'], [/soldier/, 'three_white_soldiers'],
    [/crow/, 'three_black_crows'], [/tweezer\s*top/, 'tweezer_top'], [/tweezer/, 'tweezer_bottom'], [/piercing/, 'piercing_line'],
    [/dark\s*cloud/, 'dark_cloud_cover'], [/bear\w*\s*marubozu/, 'marubozu_bear'], [/marubozu/, 'marubozu_bull'], [/doji/, 'doji'],
  ];
  for (const [re, k] of pairs) if (re.test(t)) return k;
  return null;
}

const body = (c: Candle) => Math.abs(c.close - c.open);
const range = (c: Candle) => Math.max(1e-12, c.high - c.low);
const up = (c: Candle) => c.close > c.open;
const dn = (c: Candle) => c.close < c.open;
const upper = (c: Candle) => c.high - Math.max(c.open, c.close);
const lower = (c: Candle) => Math.min(c.open, c.close) - c.low;

/** Detect patterns. Trend context = close vs the close `lookback` bars earlier. */
export function detectPatterns(cs: Candle[], only?: PatternKey[] | null, lookback = 5): PatternHit[] {
  const want = (k: PatternKey) => !only || only.length === 0 || only.includes(k);
  const out: PatternHit[] = [];
  const avgBody = (i: number) => { let s = 0, n = 0; for (let k = Math.max(0, i - 14); k < i; k++) { s += body(cs[k]); n++; } return n ? s / n : body(cs[i]); };
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], p = cs[i - 1], q = cs[i - 2];
    const ab = avgBody(i) || 1e-12;
    const downBefore = i >= lookback && cs[i - 1].close < cs[i - lookback].close;
    const upBefore = i >= lookback && cs[i - 1].close > cs[i - lookback].close;
    const hit = (key: PatternKey, price = c.close) => { if (want(key)) out.push({ index: i, time: c.time, key, name: PATTERNS[key].name, bias: PATTERNS[key].bias, price }); };
    const b = body(c), r = range(c);
    if (b <= 0.08 * r && r > 0.5 * ab) hit('doji');
    const smallBody = b <= 0.35 * r && b > 0;
    if (smallBody && lower(c) >= 2 * b && upper(c) <= 0.6 * b + 0.1 * r) { if (downBefore) hit('hammer', c.low); else if (upBefore) hit('hanging_man', c.high); }
    if (smallBody && upper(c) >= 2 * b && lower(c) <= 0.6 * b + 0.1 * r) { if (upBefore) hit('shooting_star', c.high); else if (downBefore) hit('inverted_hammer', c.low); }
    if (b >= 0.9 * r && b >= 1.3 * ab) hit(up(c) ? 'marubozu_bull' : 'marubozu_bear');
    if (p) {
      const pb = body(p);
      if (downBefore && dn(p) && pb >= 0.3 * ab && up(c) && b >= 0.8 * ab && c.close > p.open && c.open <= p.close && b > 1.05 * pb) hit('bull_engulfing', c.low);
      if (upBefore && up(p) && pb >= 0.3 * ab && dn(c) && b >= 0.8 * ab && c.open >= p.close && c.close < p.open && b > 1.05 * pb) hit('bear_engulfing', c.high);
      if (downBefore && dn(p) && pb >= 1.2 * ab && up(c) && c.open > p.close && c.close < p.open && b < 0.5 * pb) hit('bull_harami', c.low);
      if (upBefore && up(p) && pb >= 1.2 * ab && dn(c) && c.open < p.close && c.close > p.open && b < 0.5 * pb) hit('bear_harami', c.high);
      if (c.high < p.high && c.low > p.low && range(p) >= 1.2 * ab) hit('inside_bar');
      const tol = 0.05 * Math.max(range(p), r);
      if (up(p) && dn(c) && Math.abs(c.high - p.high) <= tol && upBefore) hit('tweezer_top', c.high);
      if (dn(p) && up(c) && Math.abs(c.low - p.low) <= tol && downBefore) hit('tweezer_bottom', c.low);
      const mid = (p.open + p.close) / 2;
      if (downBefore && dn(p) && pb >= ab && up(c) && c.open < p.close && c.close > mid && c.close < p.open) hit('piercing_line', c.low);
      if (upBefore && up(p) && pb >= ab && dn(c) && c.open > p.close && c.close < mid && c.close > p.open) hit('dark_cloud_cover', c.high);
    }
    if (p && q) {
      const qb = body(q), qmid = (q.open + q.close) / 2;
      const downQ = i >= lookback + 2 && q.close < cs[i - lookback - 2].close, upQ = i >= lookback + 2 && q.close > cs[i - lookback - 2].close;
      if (downQ && dn(q) && qb >= ab && body(p) <= 0.4 * qb && up(c) && c.close > qmid) hit('morning_star', Math.min(p.low, c.low));
      if (upQ && up(q) && qb >= ab && body(p) <= 0.4 * qb && dn(c) && c.close < qmid) hit('evening_star', Math.max(p.high, c.high));
      const strong = (x: Candle) => body(x) >= 0.6 * range(x) && body(x) >= 0.7 * ab;
      if ([q, p, c].every(up) && [q, p, c].every(strong) && p.close > q.close && c.close > p.close && p.open > q.open && c.open > p.open) hit('three_white_soldiers', c.low);
      if ([q, p, c].every(dn) && [q, p, c].every(strong) && p.close < q.close && c.close < p.close && p.open < q.open && c.open < p.open) hit('three_black_crows', c.high);
    }
  }
  return out;
}
