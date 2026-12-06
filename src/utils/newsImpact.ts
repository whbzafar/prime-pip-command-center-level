/**
 * Expected market impact of an economic-calendar event.
 *
 * Pure rules, no network: the event's currency, its type (inflation, jobs, rates, growth, ...), and the actual-vs-forecast
 * result decide how that currency is likely to move, and from that how the pairs, gold, oil and indices linked to it tend to react.
 * These are the usual first reactions desks look for, not predictions: price can reverse within minutes.
 */
export type ImpactCategory = 'RATES' | 'INFLATION' | 'JOBS' | 'GROWTH' | 'HOUSING' | 'SENTIMENT' | 'TRADE' | 'SPEECH' | 'OIL' | 'OTHER';
export type Dir = 'UP' | 'DOWN' | 'MIXED';
export type AssetGroup = 'FOREX' | 'METAL' | 'COMMODITY' | 'INDEX';
export interface AssetImpact { symbol: string; label: string; group: AssetGroup; dir: Dir; strength: 1 | 2 | 3; why: string }
export interface ImpactEvent {
  currency: string; eventName: string; importance?: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  actual?: string; forecast?: string; previous?: string;
  actualRaw?: number | null; forecastRaw?: number | null; previousRaw?: number | null; isInverseIndicator?: boolean;
}
export interface NewsImpact {
  category: ImpactCategory; categoryLabel: string;
  state: 'RELEASED' | 'PENDING';
  result: 'BETTER' | 'WORSE' | 'INLINE' | 'NONE';
  currencyView: 'STRONGER' | 'WEAKER' | 'NEUTRAL' | 'UNKNOWN';
  headline: string;
  assets: AssetImpact[];
  /** Pending events (or ones with no forecast): what each outcome would usually do. */
  scenarios: null | { better: { title: string; assets: AssetImpact[] }; worse: { title: string; assets: AssetImpact[] } };
  note: string;
}

const NOTE = 'Typical first reaction based on the event type and the surprise vs forecast. Not a prediction: price can reverse quickly, so confirm on the chart.';

const CAT_LABEL: Record<ImpactCategory, string> = { RATES: 'Interest rates', INFLATION: 'Inflation', JOBS: 'Jobs & wages', GROWTH: 'Growth & activity', HOUSING: 'Housing', SENTIMENT: 'Confidence & sentiment', TRADE: 'Trade balance', SPEECH: 'Central bank speech', OIL: 'Oil & energy stocks', OTHER: 'Economic data' };

export function classifyEvent(name: string): ImpactCategory {
  const n = String(name || '').toLowerCase();
  if (/(crude|oil inventor|eia|opec|rig count|natural gas|gasoline|distillate|cushing)/.test(n)) return 'OIL';
  if (/(speaks|speech|testif|press conference|minutes|monetary policy (report|statement)|rate statement|economic projections|beige book)/.test(n)) return 'SPEECH';
  if (/(interest rate|rate decision|fomc|cash rate|bank rate|refinancing|policy rate|official bank rate|overnight rate|funds rate|deposit facility|\bmpc\b)/.test(n)) return 'RATES';
  if (/(cpi|inflation|\bppi\b|\bpce\b|price index|hicp|deflator|import prices|export prices)/.test(n)) return 'INFLATION';
  if (/(non.?farm|\bnfp\b|payroll|employment|unemployment|jobless|claims|\badp\b|job openings|jolts|vacanc|wage|average earnings|labou?r)/.test(n)) return 'JOBS';
  if (/(housing|home sales|building permits|construction|mortgage|house price|home price)/.test(n)) return 'HOUSING';
  if (/(confidence|sentiment|\bifo\b|\bzew\b|michigan|tankan|sentix)/.test(n)) return 'SENTIMENT';
  if (/(trade balance|current account|exports|imports|balance of trade)/.test(n)) return 'TRADE';
  if (/(gdp|\bpmi\b|\bism\b|retail sales|industrial production|manufacturing|factory|services|consumer spending|durable|business activity|output|production)/.test(n)) return 'GROWTH';
  return 'OTHER';
}

function parseNum(val?: string, raw?: number | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (!val || val === '—' || val === '-') return null;
  const s = val.replace(/[^0-9.-]/g, '');
  if (!s || s === '-' || s === '.') return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
}

/** How the release came out for the currency: BETTER (supportive), WORSE, INLINE, or NONE when there is nothing to compare. */
export function evaluate(e: ImpactEvent): { result: NewsImpact['result']; surprise: number; rawDiff: number | null } {
  const actual = parseNum(e.actual, e.actualRaw);
  const base = parseNum(e.forecast, e.forecastRaw) ?? parseNum(e.previous, e.previousRaw);
  if (actual === null || base === null) return { result: 'NONE', surprise: 0, rawDiff: null };
  const diff = actual - base;
  const scale = Math.max(Math.abs(base), Math.abs(actual), 1e-9);
  const surprise = Math.abs(diff) / scale;
  if (Math.abs(diff) < 1e-9) return { result: 'INLINE', surprise: 0, rawDiff: 0 };
  const higherBetter = !e.isInverseIndicator;
  const better = diff > 0 ? higherBetter : !higherBetter;
  return { result: better ? 'BETTER' : 'WORSE', surprise, rawDiff: diff };
}

const PAIR_LIST: [string, string][] = [['EUR', 'USD'], ['GBP', 'USD'], ['USD', 'JPY'], ['USD', 'CHF'], ['USD', 'CAD'], ['AUD', 'USD'], ['NZD', 'USD'], ['EUR', 'GBP'], ['EUR', 'JPY'], ['GBP', 'JPY'], ['AUD', 'JPY'], ['EUR', 'CHF'], ['EUR', 'AUD'], ['GBP', 'CHF']];
const LOCAL_INDEX: Record<string, { symbol: string; label: string }[]> = {
  USD: [{ symbol: 'US500', label: 'S&P 500' }, { symbol: 'NAS100', label: 'Nasdaq 100' }, { symbol: 'US30', label: 'Dow Jones' }],
  EUR: [{ symbol: 'GER40', label: 'DAX 40' }],
  GBP: [{ symbol: 'UK100', label: 'FTSE 100' }],
  JPY: [{ symbol: 'JP225', label: 'Nikkei 225' }],
  AUD: [{ symbol: 'AUS200', label: 'ASX 200' }],
};

const cap = (n: number): 1 | 2 | 3 => (n <= 1 ? 1 : n >= 3 ? 3 : 2);
const arrow = (d: Dir) => (d === 'UP' ? 'rise' : d === 'DOWN' ? 'fall' : 'move both ways');

/** Assets for a currency that is bias>0 (stronger / supported) or bias<0 (weaker) after this kind of event. */
export function assetsFor(cur: string, category: ImpactCategory, bias: 1 | -1, base: 1 | 2 | 3): AssetImpact[] {
  const c = cur.toUpperCase();
  const out: AssetImpact[] = [];
  const word = bias > 0 ? 'stronger' : 'weaker';
  // 1) Forex pairs containing the currency
  const pairs = PAIR_LIST.filter(([a, b]) => a === c || b === c).slice(0, c === 'USD' ? 7 : 6);
  for (const [a, b] of pairs) {
    const isBase = a === c;
    const dir: Dir = (bias > 0) === isBase ? 'UP' : 'DOWN';
    out.push({ symbol: a + b, label: `${a}/${b}`, group: 'FOREX', dir, strength: cap(base), why: `${c} ${word}: ${a}/${b} tends to ${arrow(dir)} as ${isBase ? c + ' is the base' : c + ' is the quote'} currency.` });
  }
  // 2) Gold, silver, dollar index, oil
  if (c === 'USD') {
    const gDir: Dir = bias > 0 ? 'DOWN' : 'UP';
    out.push({ symbol: 'XAUUSD', label: 'Gold (XAU/USD)', group: 'METAL', dir: gDir, strength: cap(base), why: `Gold is priced in dollars: a ${word} USD (and ${bias > 0 ? 'higher' : 'lower'} yields) usually pushes gold to ${arrow(gDir)}.` });
    out.push({ symbol: 'XAGUSD', label: 'Silver (XAG/USD)', group: 'METAL', dir: gDir, strength: cap(base - 1), why: 'Silver usually follows gold, with larger swings.' });
    out.push({ symbol: 'DXY', label: 'US Dollar Index', group: 'FOREX', dir: bias > 0 ? 'UP' : 'DOWN', strength: cap(base), why: `The dollar index measures USD itself, so it ${bias > 0 ? 'rises' : 'falls'} with a ${word} USD.` });
    if (category === 'GROWTH' || category === 'JOBS' || category === 'TRADE') out.push({ symbol: 'USOIL', label: 'Crude oil (WTI)', group: 'COMMODITY', dir: 'MIXED', strength: 1, why: 'Stronger demand supports oil, but a stronger dollar weighs on it, so the reaction is often small and mixed.' });
  } else {
    const safe = c === 'JPY' || c === 'CHF';
    const gDir: Dir = bias > 0 ? 'UP' : 'DOWN';
    out.push({ symbol: 'XAUUSD', label: 'Gold (XAU/USD)', group: 'METAL', dir: gDir, strength: 1, why: safe ? `${c} is a safe-haven currency, so gold often moves the same way.` : `A ${word} ${c} mostly shows up through the dollar, so gold only moves a little (${arrow(gDir)}).` });
    if (c === 'CAD') out.push({ symbol: 'USOIL', label: 'Crude oil (WTI)', group: 'COMMODITY', dir: bias > 0 ? 'UP' : 'DOWN', strength: 1, why: 'CAD is an oil-linked currency; the two often move together.' });
  }
  // 3) Stock indices
  const idx = LOCAL_INDEX[c] || [];
  for (const [i, x] of idx.entries()) {
    let dir: Dir; let why: string; let st = cap(base - (i > 0 ? 0 : 0));
    if (c === 'JPY') { dir = bias > 0 ? 'DOWN' : 'UP'; why = 'A stronger yen hurts Japan\'s exporters, so the Nikkei usually moves the opposite way to the yen.'; }
    else if (category === 'RATES' || category === 'INFLATION' || category === 'SPEECH') {
      dir = bias > 0 ? 'DOWN' : 'UP';
      why = bias > 0 ? 'Hotter inflation or a tougher central bank means higher rates for longer, which tends to pressure stocks, tech most.' : 'Cooler inflation or a softer central bank eases rate fears, which tends to lift stocks.';
      if (x.symbol === 'NAS100') st = cap(st + 1);
      if (x.symbol === 'US30') st = cap(st - 1);
    } else if (category === 'JOBS' && c === 'USD') {
      dir = 'MIXED'; why = bias > 0 ? 'Strong jobs support earnings but also keep rate-cut hopes away, so stocks often swing both ways.' : 'Weak jobs raise growth worries but also raise rate-cut hopes, so stocks often swing both ways.'; st = cap(st - 1);
    } else {
      dir = bias > 0 ? 'UP' : 'DOWN'; why = bias > 0 ? 'Stronger activity or confidence supports company earnings and risk appetite.' : 'Weaker activity or confidence adds to growth worries and weighs on risk appetite.'; st = cap(st - 1);
    }
    out.push({ symbol: x.symbol, label: x.label, group: 'INDEX', dir, strength: st, why });
  }
  return out;
}

function oilAssets(rawDiff: number, base: 1 | 2 | 3, sym: string): AssetImpact[] {
  const build = rawDiff > 0; // inventories above forecast = more supply
  const dir: Dir = build ? 'DOWN' : 'UP';
  const out: AssetImpact[] = [{ symbol: sym, label: /gas/i.test(sym) ? 'Natural gas' : 'Crude oil (WTI)', group: 'COMMODITY', dir, strength: cap(base), why: build ? 'Stocks rose more than expected: more supply, which usually weighs on the price.' : 'Stocks fell more than expected: tighter supply, which usually supports the price.' }];
  out.push({ symbol: 'USDCAD', label: 'USD/CAD', group: 'FOREX', dir: build ? 'UP' : 'DOWN', strength: 1, why: 'CAD follows oil: lower oil usually lifts USD/CAD, higher oil lowers it.' });
  return out;
}

const scenarioTitle = (cat: ImpactCategory, cur: string, better: boolean) => {
  if (cat === 'RATES' || cat === 'SPEECH') return better ? `More hawkish than expected (${cur} supportive)` : `More dovish than expected (${cur} negative)`;
  if (cat === 'INFLATION') return better ? `Inflation hotter than forecast (${cur} supportive)` : `Inflation cooler than forecast (${cur} negative)`;
  return better ? `Better than forecast (${cur} supportive)` : `Worse than forecast (${cur} negative)`;
};

export function newsImpact(e: ImpactEvent): NewsImpact {
  const cur = String(e.currency || '').toUpperCase();
  const category = classifyEvent(e.eventName);
  const baseStrength: 1 | 2 | 3 = e.importance === 'HIGH' ? 3 : e.importance === 'MEDIUM' ? 2 : 1;
  const ev = evaluate(e);
  const hasActual = ev.result !== 'NONE';
  const base: NewsImpact = { category, categoryLabel: CAT_LABEL[category], state: hasActual ? 'RELEASED' : 'PENDING', result: ev.result, currencyView: 'UNKNOWN', headline: '', assets: [], scenarios: null, note: NOTE };

  if (category === 'OIL') {
    const sym = /gas/i.test(e.eventName) ? 'NATGAS' : 'USOIL';
    if (ev.rawDiff !== null && ev.rawDiff !== 0) {
      const st = cap(baseStrength + (ev.surprise > 0.1 ? 1 : 0) - (ev.surprise < 0.01 ? 1 : 0)) as 1 | 2 | 3;
      const assets = oilAssets(ev.rawDiff, st, sym);
      return { ...base, state: 'RELEASED', currencyView: 'NEUTRAL', headline: `${assets[0].label} likely to ${arrow(assets[0].dir)} on the inventory surprise`, assets };
    }
    if (ev.result === 'INLINE') return { ...base, state: 'RELEASED', currencyView: 'NEUTRAL', headline: 'In line with forecast: usually a muted reaction' };
    return { ...base, currencyView: 'NEUTRAL', headline: 'Waiting for the release. A build above forecast usually pushes oil down; a draw pushes it up.',
      scenarios: { better: { title: 'Stocks fall more than forecast (draw)', assets: oilAssets(-1, baseStrength, sym) }, worse: { title: 'Stocks rise more than forecast (build)', assets: oilAssets(1, baseStrength, sym) } } };
  }

  if (!cur) return { ...base, headline: 'No currency is attached to this event, so no pair impact can be shown.' };

  if (hasActual) {
    if (ev.result === 'INLINE') return { ...base, currencyView: 'NEUTRAL', headline: `In line with forecast: ${cur} usually sees a muted reaction`, assets: [] };
    const bias: 1 | -1 = ev.result === 'BETTER' ? 1 : -1;
    const st = cap(baseStrength + (ev.surprise > 0.1 ? 1 : 0) - (ev.surprise < 0.01 ? 1 : 0)) as 1 | 2 | 3;
    const assets = assetsFor(cur, category, bias, st);
    return { ...base, currencyView: bias > 0 ? 'STRONGER' : 'WEAKER', headline: `${cur} likely ${bias > 0 ? 'stronger' : 'weaker'}: ${CAT_LABEL[category].toLowerCase()} data came out ${bias > 0 ? 'better' : 'worse'} than forecast`, assets };
  }

  // Not released yet (or nothing to compare against): show both outcomes.
  return {
    ...base, currencyView: 'NEUTRAL',
    headline: `Waiting for the release. Expected impact depends on how it compares with forecast.`,
    scenarios: {
      better: { title: scenarioTitle(category, cur, true), assets: assetsFor(cur, category, 1, baseStrength) },
      worse: { title: scenarioTitle(category, cur, false), assets: assetsFor(cur, category, -1, baseStrength) },
    },
  };
}

/** The few assets worth showing as small chips on the calendar row. */
export function topAssets(i: NewsImpact, n = 3): AssetImpact[] {
  const order: Record<AssetGroup, number> = { FOREX: 0, METAL: 1, INDEX: 2, COMMODITY: 3 };
  const sorted = [...i.assets].sort((a, b) => b.strength - a.strength || order[a.group] - order[b.group]);
  const picked: AssetImpact[] = [];
  for (const g of ['FOREX', 'METAL', 'INDEX', 'COMMODITY'] as AssetGroup[]) { const hit = sorted.find((a) => a.group === g && a.symbol !== 'DXY'); if (hit && picked.length < n) picked.push(hit); }
  return picked;
}
