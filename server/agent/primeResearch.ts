import { backtest, type Bar } from './backtest.js';
import type { Rule } from './rule.js';
import type { PairState, Sig } from '../sbt/levelEvents.js';
import type { TvBar } from '../tvFeed.js';

const HOUR = 3600000;
type Outcome = 'targets' | 'stops' | 'ambiguous' | 'unresolved';
type Counts = Record<Outcome, number> & { name: string; occurrences: number };

/** Only post-signal, closed bars. Intrabar ordering is unknowable when both prices are hit. */
function outcome(s: Sig, bars: TvBar[], locations: Map<number, number>): Outcome {
  const at = locations.get(s.time);
  if (at === undefined || ![s.price, s.stop, s.target].every(Number.isFinite)
    || !(s.dir * (s.price - s.stop) > 0 && s.dir * (s.target - s.price) > 0)) return 'unresolved';
  for (let i = at + 1; i < bars.length; i++) {
    const b = bars[i];
    const target = s.dir === 1 ? b.high >= s.target : b.low <= s.target;
    const stop = s.dir === 1 ? b.low <= s.stop : b.high >= s.stop;
    if (stop && target) return 'ambiguous';
    if (stop) return 'stops';
    if (target) return 'targets';
  }
  return 'unresolved';
}

export function modelReport(pairs: PairState[], closed: TvBar[] = []) {
  const rows = new Map<string, Counts>();
  const seen = new Set<string>();
  const locations = new Map(closed.map((b, i) => [b.time, i]));
  let first = Infinity, last = -Infinity;
  for (const pair of pairs) {
    if (!pair.ok) continue;
    for (const s of pair.signals || []) {
      const key = [pair.symbol, s.time, s.level, s.dir].join('/');
      if (seen.has(key) || !Number.isFinite(s.time)) continue;
      seen.add(key);
      first = Math.min(first, s.time); last = Math.max(last, s.time);
      const result = pairs.length === 1 ? outcome(s, closed, locations) : 'unresolved';
      for (const name of new Set(s.models?.length ? s.models : ['Unlabelled'])) {
        const row = rows.get(name) || { name, occurrences: 0, targets: 0, stops: 0, ambiguous: 0, unresolved: 0 };
        row.occurrences++; row[result]++;
        rows.set(name, row);
      }
    }
  }
  return {
    signals: seen.size, first: seen.size ? first : null, last: seen.size ? last : null,
    models: [...rows.values()].sort((a, b) => b.occurrences - a.occurrences || a.name.localeCompare(b.name)),
    method: 'Recent retained H1 signals only. A signal can contain several models. Single-market outcomes compare subsequent completed bars with the recorded levels. Same-bar ties and missing data are inconclusive. No actual fills or profit ranking.',
  };
}

export function closedHistory(rows: TvBar[], now: number) {
  const unique = new Map<number, TvBar>();
  for (const b of rows) {
    if (b.time + HOUR <= now && [b.time,b.open,b.high,b.low,b.close].every(Number.isFinite)
      && b.high >= Math.max(b.open,b.close) && b.low <= Math.min(b.open,b.close)) unique.set(b.time,b);
  }
  return [...unique.values()].sort((a,b) => a.time - b.time);
}

/** Compare a small, stated set of hypotheses. Pick on training only, then evaluate on untouched bars. */
export function compareRules(rows: TvBar[]) {
  if (rows.length < 400) throw new Error('At least 400 completed H1 candles are needed.');
  const bars: Bar[] = rows.map(b => ({ ...b, timestamp: b.time }));
  const cut = Math.floor(bars.length * 7 / 10);
  const rules: Rule[] = [];
  for (const direction of ['long','short'] as const) {
    const long = direction === 'long';
    const base = { direction, stop: {atrPeriod: 14, atrMult: 1.5}, targetR: 2, maxBars: 24 };
    rules.push(
      { ...base, name: 'EMA 12/26 ' + direction, entry: [{ type: long ? 'ema_cross_up' : 'ema_cross_down', fast: 12, slow: 26 }] },
      { ...base, name: '20-bar breakout ' + direction, entry: [{ type: long ? 'breakout_high' : 'breakout_low', lookback: 20 }] },
      { ...base, name: 'RSI reversal ' + direction, entry: [long ? { type:'rsi_below', period:14, level:30 } : {type:'rsi_above',period:14,level:70}] }
    );
  }
  const train = bars.slice(0, cut);
  const candidates = rules.map(rule => ({rule, stats: backtest(rule, train).all}))
    .sort((a,b) => (b.stats.avgR ?? -Infinity) - (a.stats.avgR ?? -Infinity));
  const best = candidates.find(c => c.stats.trades >= 20);
  const check = best ? backtest(best.rule, bars.slice(cut)).all : null;
  return { count: bars.length, from: bars[0].timestamp, to: bars.at(-1)!.timestamp, split: bars[cut].timestamp,
    candidates, selected: best?.rule || null, holdout: check,
    method: 'Six rules, first 70% ranked by average R with at least 20 trades. Last 30% tested separately. Next open, 1.5 × ATR(14) stop, 2R target, 24-bar limit, 0.05R assumed costs. Simulated results only.' };
}


/** Frozen rules, next-bar execution, no bars shared between evaluation periods. */
export function evaluateHypothesis(rule:Rule, rows:TvBar[], cost:number){
  if(rows.length<800 || !Number.isFinite(cost) || cost<0 || cost>1) throw Error('Insufficient history or invalid cost');
  const bars=rows.map(b=>({...b,timestamp:b.time}));
  const part=(slice:Bar[])=>{
    const report=backtest(rule,slice,{costPerTradeR:cost});
    const stress=backtest(rule,slice,{costPerTradeR:cost*2});
    return {from:slice[0].timestamp,to:slice.at(-1)!.timestamp,stats:report.all,stressR:stress.all.avgR};
  };
  const cut=Math.floor(bars.length*7/10);
  return {rule, cost, bars:bars.length, train:part(bars.slice(0,cut)), holdout:part(bars.slice(cut)),
    periods:[0,1,2,3].map(i=>part(bars.slice(Math.floor(i*bars.length/4),Math.floor((i+1)*bars.length/4))))};
}
