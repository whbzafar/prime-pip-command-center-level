import type { TvEvent } from './sources/tvCalendar.js';

/**
 * ECONOMIC SURPRISE INDEX — are a country's releases better or worse than forecast?
 * Every release that had a forecast counts as (result − forecast), measured against how far this very release usually misses. The last 90
 * days are averaged; newer and more important releases weigh more (half the weight after 30 days). 0 = as expected, +100 = on average one
 * full normal surprise above the forecasts. Growth and inflation are kept apart, because for a currency they are different stories.
 * Only results and forecasts of the live calendar are used; a release without a forecast is left out, never guessed.
 */
export type Theme = 'growth' | 'inflation';
export interface SurpriseItem { title: string; at: number; actual: number; forecast: number; unit: string; z: number; theme: Theme; weight: number }
export interface SurpriseRow { currency: string; growth: number | null; inflation: number | null; growth30: number | null; count: number; beat: number; miss: number; line: { t: number; growth: number | null; inflation: number | null }[]; recent: SurpriseItem[] }

export const COUNTRIES: Record<string, string[]> = { USD: ['US'], EUR: ['EU', 'DE', 'FR', 'IT', 'ES'], GBP: ['GB'], JPY: ['JP'], CAD: ['CA'], AUD: ['AU'], NZD: ['NZ'], CHF: ['CH'], CNY: ['CN'] };
const DAY = 86_400_000, WINDOW = 90 * DAY, HALF = 30 * DAY;
const SKIP = /\b(eia|api|baker hughes|wasde|cattle|nopa|cftc|auction|speech|rig count|stocks? change|stocks\b|crude|gasoline|distillate|natural gas|budget|debt|money supply|reserves|interest rate|rate decision|loan prime|mortgage rate|milk|gdt|dairy)\b/;
const INFLATION = /\b(inflation|cpi|ppi|rpi|hicp|pce prices?|price index|import prices|export prices|producer prices|input prices|manufacturing prices|hourly earnings|wages?|earnings (ex|incl)|labou?r costs?|gdp price|house price)\b/;
const GROWTH = /\b(gdp|pmi|ism|retail sales|industrial|manufacturing|employment|payrolls|jolts|job openings|factory orders|durable goods|goods orders|machinery orders|machine tool|housing starts|building permits|home sales|home loans|construction|confidence|sentiment|zew|ifo|gfk|tankan|balance of trade|trade balance|exports|personal (spending|income)|household spending|consumer spending|services|business (conditions|climate|inventories)|leading (index|indicator)|capacity utili[sz]ation|empire state|philadelphia fed|productivity|car registrations|credit change|fixed asset|output|jobs|claims|claimant|unemployment|unemployed|participation)\b/;
const INVERSE = /\b(unemployment|unemployed|jobless claims|claimant|continuing claims)\b/;

export function themeOf(key: string): { theme: Theme; sign: 1 | -1 } | null {
  if (SKIP.test(key)) return null; if (INFLATION.test(key)) return { theme: 'inflation', sign: 1 };
  return GROWTH.test(key) ? { theme: 'growth', sign: INVERSE.test(key) ? -1 : 1 } : null;
}
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** All usable releases of a currency, oldest first. A series needs five results with a forecast before its usual miss is known. */
export function surprises(events: TvEvent[], currency: string, now: number): SurpriseItem[] {
  const where = new Set(COUNTRIES[currency] ?? []); const series = new Map<string, { e: TvEvent; d: number }[]>();
  for (const e of events) if (where.has(e.country) && e.actual !== null && e.forecast !== null && e.timestamp <= now && themeOf(e.key)) { const k = `${e.country}|${e.key}`; const l = series.get(k); const x = { e, d: e.actual - e.forecast }; if (l) l.push(x); else series.set(k, [x]); }
  const out: SurpriseItem[] = [];
  for (const list of series.values()) {
    if (list.length < 5) continue; const rms = Math.sqrt(list.reduce((s, x) => s + x.d * x.d, 0) / list.length), usual = median(list.map((x) => Math.abs(x.d))) * 1.4826;
    const scale = usual > 0 ? Math.min(rms, usual * 2) : rms; if (!(scale > 0)) continue; // one freak result must not make every other one look small
    for (const { e, d } of list) { const t = themeOf(e.key)!; out.push({ title: `${COUNTRIES[currency].length > 1 && e.country !== 'EU' ? `${e.country} ` : ''}${e.title}`, at: e.timestamp, actual: e.actual!, forecast: e.forecast!, unit: `${e.scale || ''}${e.unit || ''}`, z: Math.max(-3, Math.min(3, (d / scale) * t.sign)), theme: t.theme, weight: e.importance >= 1 ? 3 : e.importance === 0 ? 2 : 1 }); }
  }
  return out.sort((a, b) => a.at - b.at);
}
export function indexAt(items: SurpriseItem[], theme: Theme, at: number, least = 5): number | null {
  let sum = 0, all = 0, n = 0; for (const x of items) { const age = at - x.at; if (x.theme !== theme || age < 0 || age > WINDOW) continue; const w = x.weight * 0.5 ** (age / HALF); sum += w * x.z; all += w; n++; }
  return n >= least ? Math.round((sum / all) * 100) : null;
}
export function surpriseRow(events: TvEvent[], currency: string, now: number): SurpriseRow {
  const items = surprises(events, currency, now); const recent = items.filter((x) => now - x.at <= WINDOW); const line: SurpriseRow['line'] = [];
  for (let i = 60; i >= 0; i--) { const t = now - i * 3 * DAY; line.push({ t, growth: indexAt(items, 'growth', t), inflation: indexAt(items, 'inflation', t, 3) }); }
  const g = recent.filter((x) => x.theme === 'growth');
  return { currency, growth: indexAt(items, 'growth', now), inflation: indexAt(items, 'inflation', now, 3), growth30: indexAt(items, 'growth', now - 30 * DAY), count: recent.length, beat: g.filter((x) => x.z > 0.05).length, miss: g.filter((x) => x.z < -0.05).length, line,
    recent: recent.slice().reverse().slice(0, 14).map((x) => ({ ...x, z: Math.round(x.z * 100) / 100 })) };
}
let last: { events: TvEvent[]; at: number; rows: SurpriseRow[] } | null = null;
/** Calculated again only when the calendar has changed, or after an hour. */
export function surpriseBoard(events: TvEvent[], now = Date.now()): { calculatedAt: number; rows: SurpriseRow[] } {
  if (!last || last.events !== events || now - last.at > 3_600_000) last = { events, at: now, rows: Object.keys(COUNTRIES).map((c) => surpriseRow(events, c, now)) };
  return { calculatedAt: last.at, rows: last.rows };
}
