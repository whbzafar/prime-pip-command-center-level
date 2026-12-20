/**
 * Market fundamentals feed — real, dated, automatic data for commodities, indices, crypto and stocks.
 * Sources (all free, no key): FRED, Nasdaq.com, Yahoo chart, CoinGecko, DefiLlama, alternative.me, OKX.
 * Rules: nothing is invented. A metric that cannot be fetched is null and the page shows "—".
 * Every score below is a transparent weighted blend of real inputs (see `method`).
 */
import { calm } from './util/calm.js';
import { defineJob, trackJob } from './jobsRegistry.js';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';
import { fredSeries, fetchText, type Point } from './fundamentalLiveFeed.js';
import { getCachedFred, FRED_SERIES, type FredId } from './macro/sources/fred.js';

const STORE = 'market_fundamentals.json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const NH = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', Origin: 'https://www.nasdaq.com', Referer: 'https://www.nasdaq.com/' };

const clamp = (n: number, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, n));
const r2 = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? null : Number(n.toFixed(2)));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

async function getJson(url: string, headers: Record<string, string> = { 'User-Agent': UA, Accept: 'application/json' }, ms = 20000): Promise<any | null> {
  for (let k = 0; k < 2; k++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms + k * 8000) });
      if (res.ok) return await res.json();
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return null;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 800));
  }
  return null;
}

/* ---------------------------------------------------------------- statistics helpers */
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** Simple moving average of the newest n closes (points are newest-first). */
export function sma(p: Point[], n: number): number | null {
  if (p.length < n) return null;
  return mean(p.slice(0, n).map((x) => x.value));
}
/** % change between the newest point and the point n observations earlier. */
export function pctChange(p: Point[], n: number): number | null {
  if (p.length <= n || !p[n].value) return null;
  return ((p[0].value - p[n].value) / p[n].value) * 100;
}
export function absChange(p: Point[], n: number): number | null {
  if (p.length <= n) return null;
  return p[0].value - p[n].value;
}
/** Annualised realised volatility (%) from the newest n daily closes. */
export function realizedVol(p: Point[], n = 20): number | null {
  if (p.length < n + 1) return null;
  const rets: number[] = [];
  for (let i = 0; i < n; i++) rets.push(Math.log(p[i].value / p[i + 1].value));
  const m = mean(rets);
  const v = rets.reduce((a, r) => a + (r - m) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(v) * Math.sqrt(252) * 100;
}
/** Pearson correlation of the daily returns of two newest-first series, matched by date. */
export function returnCorrelation(a: Point[], b: Point[], n = 60, mode: 'pct' | 'diff' = 'pct'): number | null {
  const mb = new Map(b.map((x) => [x.date, x.value]));
  const pairs = a.filter((x) => mb.has(x.date)).map((x) => ({ x: x.value, y: mb.get(x.date)! }));
  if (pairs.length < 20) return null;
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < Math.min(n, pairs.length - 1); i++) {
    const d = (cur: number, prev: number) => (mode === 'pct' ? (prev ? cur / prev - 1 : NaN) : cur - prev);
    const rx = d(pairs[i].x, pairs[i + 1].x), ry = pairs[i].y - pairs[i + 1].y;
    if (Number.isFinite(rx) && Number.isFinite(ry)) { xs.push(rx); ys.push(ry); }
  }
  if (xs.length < 15) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
/** Average of the same-season values in the previous `years` years (weekly series), e.g. 5-year average crude stocks. */
export function seasonalAverage(p: Point[], years = 5): number | null {
  if (!p.length) return null;
  const t0 = new Date(p[0].date + 'T00:00:00Z').getTime();
  const vals: number[] = [];
  for (let k = 1; k <= years; k++) {
    const target = t0 - k * 365.25 * 86_400_000;
    let best: Point | null = null, bd = Infinity;
    for (const x of p) { const d = Math.abs(new Date(x.date + 'T00:00:00Z').getTime() - target); if (d < bd) { bd = d; best = x; } }
    if (best && bd <= 5 * 86_400_000) vals.push(best.value);
  }
  return vals.length >= 3 ? mean(vals) : null;
}
/** Percentile (0-100) of the newest value inside the newest n values. */
export function percentileRank(p: Point[], n = 250): number | null {
  const w = p.slice(0, n).map((x) => x.value);
  if (w.length < 30) return null;
  return (w.filter((v) => v <= w[0]).length / w.length) * 100;
}
const last = (p: Point[] | null | undefined) => (p && p.length ? p[0] : null);

/* ---------------------------------------------------------------- price history */
async function yahooChart(sym: string, range = '1y'): Promise<Point[] | null> {
  const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`, { 'User-Agent': UA, Accept: 'application/json' }, 15000);
  const r = j?.chart?.result?.[0];
  const ts: number[] = r?.timestamp || [];
  const cl: (number | null)[] = r?.indicators?.quote?.[0]?.close || [];
  const out: Point[] = [];
  for (let i = ts.length - 1; i >= 0; i--) if (isNum(cl[i])) out.push({ date: new Date(ts[i] * 1000).toISOString().slice(0, 10), value: cl[i] as number });
  return out.length > 20 ? out : null;
}
const numStr = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  let s = String(v).replace(/[$,%\s]/g, '');
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, '');
  if (!s || s === 'N/A' || s === '--') return null;
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
};
async function nasdaqHistory(sym: string, cls: 'etf' | 'stocks', days = 420): Promise<Point[] | null> {
  const to = new Date(), from = new Date(Date.now() - days * 86_400_000);
  const d = (x: Date) => x.toISOString().slice(0, 10);
  const j = await getJson(`https://api.nasdaq.com/api/quote/${sym}/historical?assetclass=${cls}&fromdate=${d(from)}&todate=${d(to)}&limit=9999`, NH, 25000);
  const rows: any[] = j?.data?.tradesTable?.rows || [];
  const out: Point[] = [];
  for (const r of rows) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(r.date || ''));
    const c = numStr(r.close);
    if (m && c !== null) out.push({ date: `${m[3]}-${m[1]}-${m[2]}`, value: c });
  }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  return out.length > 20 ? out : null;
}
/** Try Yahoo first, then the Nasdaq history of a tracking ETF/stock. */
async function priceHistory(yahooSym: string | null, nasdaqSym: string | null, cls: 'etf' | 'stocks'): Promise<{ pts: Point[]; via: string } | null> {
  if (yahooSym) { const y = await yahooChart(yahooSym); if (y) return { pts: y, via: `Yahoo Finance (${yahooSym})` }; }
  if (nasdaqSym) { const n = await nasdaqHistory(nasdaqSym, cls); if (n) return { pts: n, via: `Nasdaq.com history (${nasdaqSym})` }; }
  return null;
}

/* ---------------------------------------------------------------- scoring */
interface Part { name: string; weight: number; score: number | null; detail: string }
/** Weighted average over the parts that have data; weights renormalise, coverage is reported. */
export function blend(parts: Part[]): { score: number | null; coverage: number; parts: Part[] } {
  const have = parts.filter((p) => p.score !== null && Number.isFinite(p.score as number));
  const totalW = parts.reduce((a, p) => a + p.weight, 0);
  const haveW = have.reduce((a, p) => a + p.weight, 0);
  if (!have.length || haveW / totalW < 0.4) return { score: null, coverage: Math.round((haveW / totalW) * 100), parts };
  const score = have.reduce((a, p) => a + (p.score as number) * p.weight, 0) / haveW;
  return { score: Math.round(clamp(score)), coverage: Math.round((haveW / totalW) * 100), parts };
}
const biasOf = (s: number | null) => (s === null ? 'DATA_UNAVAILABLE' : s >= 40 ? 'STRONGLY_BULLISH' : s >= 12 ? 'BULLISH' : s <= -40 ? 'STRONGLY_BEARISH' : s <= -12 ? 'BEARISH' : 'NEUTRAL');
const impactOf = (s: number | null) => (s === null ? 'NEUTRAL' : s >= 12 ? 'BULLISH' : s <= -12 ? 'BEARISH' : 'NEUTRAL');
const driversFrom = (parts: Part[]) =>
  parts.filter((p) => p.score !== null).sort((a, b) => Math.abs(b.score as number) * b.weight - Math.abs(a.score as number) * a.weight).slice(0, 4)
    .map((p) => ({ label: p.name, impact: impactOf(p.score), note: p.detail }));

/* ---------------------------------------------------------------- macro drivers (FRED) */
const FRED_IDS = ['DFII10', 'DGS10', 'DGS2', 'T5YIE', 'T10YIE', 'DTWEXBGS', 'VIXCLS', 'BAMLH0A0HYM2', 'T10Y2Y', 'NFCI', 'DFF', 'GVZCLS', 'OVXCLS',
  'DCOILWTICO', 'DCOILBRENTEU', 'DHHNGSP', 'PCOPPUSDM', 'INDPRO'];
const EIA_WEEKLY = ['WCESTUS1', 'WPULEUS3', 'WCRFPUS2', 'WGTSTUS1', 'WCSSTUS1'];
const FRED_M2 = 'WM2NS';

export interface FredLoadDeps {
  fetchSeries: (id: string, years: number) => Promise<Point[] | null>;
  eia: (id: string) => Promise<Point[] | null>;
  /** Fresh points the macro engine already holds for the same official FRED id (newest first not required). */
  cached: (id: string) => Point[];
  pause: (ms: number) => Promise<void>;
  now: () => number;
  /** Last good raw series saved by an earlier run (id -> points). */
  readCache: () => Record<string, Point[]>;
  writeCache: (c: Record<string, Point[]>) => void;
}
export interface FredLoad { series: Record<string, Point[]>; fetched: number; retried: number; fromCache: string[]; fromMacro: string[]; missing: string[] }

/** Newest point must be recent enough for the series' own release rhythm, or it is not "current" and is not used. */
const MAX_AGE_DAYS: Record<string, number> = { PCOPPUSDM: 75, INDPRO: 75, WM2NS: 21, NCBEILQ027S: 200, GDP: 200, NFCI: 16, DHHNGSP: 9 };
function currentEnough(id: string, pts: Point[] | null | undefined, now: number): boolean {
  if (!Array.isArray(pts) || !pts.length || pts.some(p => !p || !Number.isFinite(p.value)
    || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !Number.isFinite(Date.parse(p.date))
    || new Date(p.date).toISOString().slice(0,10) !== p.date)) return false;
  const newest = pts.reduce((m, p) => (p.date > m ? p.date : m), '');
  const age = (now - Date.parse(newest)) / 86_400_000;
  return age >= 0 && age <= (MAX_AGE_DAYS[id] ?? (EIA_WEEKLY.includes(id) ? 16 : 10));
}

const FRED_CACHE = 'market_fred_cache.json';
/** Same plain user-agent the macro engine uses: FRED's keyless CSV export refuses some custom agents from cloud hosts. */
async function fredCsv(id: string, years: number): Promise<Point[] | null> {
  const since = new Date(Date.now() - years * 365.25 * 86_400_000).toISOString().slice(0, 10);
  for (const ms of [15_000, 25_000]) {
    try {
      const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${since}`, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
      if (!res.ok) { if (res.status >= 400 && res.status < 500 && res.status !== 429) break; continue; }
      const text = await res.text();
      const lines = text.trim().split('\n');
      if (lines[0]?.split(',')[1]?.trim() !== id) break; // wrong series or an error page
      const rows: Point[] = [];
      for (const line of lines.slice(1)) { const [d, v] = line.split(','); const val = Number(v); if (d && v?.trim() && Number.isFinite(val)) rows.push({ date: d.trim(), value: val }); }
      rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      return rows.length ? rows : null;
    } catch { /* retry once with a longer timeout */ }
  }
  return null;
}

const defaultFredDeps: FredLoadDeps = {
  readCache: () => safeReadJsonFile<Record<string, Point[]>>(FRED_CACHE, {}),
  writeCache: (c) => { try { safeWriteJsonFile(FRED_CACHE, c); } catch { /* disk is optional */ } },
  fetchSeries: async (id, years) => (await fredCsv(id, years)) || (await fredSeries(id, years)),
  eia: (id) => eiaWeekly(id),
  cached: (id) => (id in FRED_SERIES ? getCachedFred(id as FredId) : []),
  pause: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};

/**
 * Fetch every FRED/EIA input. FRED's CSV endpoint is slow or drops requests from shared hosts, so a series that fails is
 * retried once after a pause; if it is still missing and the macro engine already holds a CURRENT copy of the same official
 * series, that copy is used. Nothing is invented: a series with no current data stays absent and its score shows "—".
 */
export async function loadFred(deps: FredLoadDeps = defaultFredDeps): Promise<FredLoad> {
  const out: Record<string, Point[]> = {};
  const jobs: { id: string; years: number }[] = [
    ...FRED_IDS.map((id) => ({ id, years: id === 'PCOPPUSDM' || id === 'INDPRO' ? 3 : 2 })),
    { id: FRED_M2, years: 3 },
  ];
  const now = deps.now();
  const saved = deps.readCache();
  const fromCache: string[] = [], fromMacro: string[] = [];
  const ordered = (rows: Point[]) => [...rows].sort((a,b) => b.date.localeCompare(a.date));
  const accept = async (id: string, request: () => Promise<Point[] | null>) => {
    try {
      const rows = await request();
      if (rows && currentEnough(id, rows, now)) out[id] = ordered(rows);
    } catch { /* isolate individual source failures */ }
  };
  const batch = async (queue: typeof jobs) => {
    const worker = async () => {
      for (let j = queue.shift(); j; j = queue.shift()) {
        await calm();
        const { id, years } = j;
        await accept(id, () => deps.fetchSeries(id, years));
      }
    };
    await Promise.all([worker(), worker()]);
  };
  await Promise.all([batch([...jobs]), ...EIA_WEEKLY.map(id => accept(id, () => deps.eia(id)))]);
  const fetched = Object.keys(out).length;
  const retry = jobs.filter(j => !out[j.id]);
  if (retry.length) { await deps.pause(1500); await batch(retry); }
  const retried = Object.keys(out).length - fetched;
  const next: Record<string, Point[]> = {};
  for (const id of [...jobs.map(j => j.id), ...EIA_WEEKLY]) {
    // A successful export can lag an earlier release. Prefer newer dates, and
    // accept a fresh revision when dates tie. Never rewrite the source dates.
    let origin = 'direct';
    const prefer = (rows: Point[], via: string) => {
      if (!currentEnough(id, rows, now)) return;
      const sorted = ordered(rows);
      if (!out[id] || sorted[0].date > out[id][0].date) {
        out[id] = sorted;
        origin = via;
      }
    };
    prefer(saved[id], 'cache');
    if (!EIA_WEEKLY.includes(id)) prefer(deps.cached(id), 'macro');
    if (origin === 'cache') fromCache.push(id);
    if (origin === 'macro') fromMacro.push(id);
    if (out[id] && origin !== 'macro') next[id] = out[id].slice(0, 900);
    else if (currentEnough(id, saved[id], now)) next[id] = saved[id];
  }
  if (fetched + retried) deps.writeCache(next);
  const missing = [...jobs.map((j) => j.id), ...EIA_WEEKLY].filter((id) => !out[id]);
  return { series: out, fetched, retried, fromCache, fromMacro, missing };
}

export function fredStatusText(l: FredLoad): string {
  const n = Object.keys(l.series).length;
  const parts = [`${n} series`];
  if (l.retried) parts.push(`${l.retried} recovered on retry`);
  if (l.fromCache.length) parts.push(`${l.fromCache.length} from the last good copy`);
  if (l.fromMacro.length) parts.push(`${l.fromMacro.length} from the macro engine`);
  if (l.missing.length) parts.push(`missing: ${l.missing.join(', ')}`);
  return parts.join(' · ');
}

const MON: Record<string, string> = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
/** EIA weekly petroleum series from the public history table (rows: "2026 Nov-" then pairs of day + value). Newest first. */
export function parseEiaTable(html: string): Point[] {
  const pts: Point[] = [];
  const clean = (x: string) => x.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    const cells = (tr.match(/<td[\s\S]*?<\/td>/gi) || []).map(clean);
    const m = /^(\d{4})-?\s*([A-Za-z]{3})$/.exec(cells[0] || '');
    if (!m || !MON[m[2]]) continue;
    for (let i = 1; i + 1 < cells.length; i += 2) {
      const dm = /^(\d{2})\/(\d{2})$/.exec(cells[i]);
      const v = parseFloat(cells[i + 1].replace(/,/g, ''));
      if (dm && Number.isFinite(v)) pts.push({ date: `${m[1]}-${dm[1]}-${dm[2]}`, value: v });
    }
  }
  pts.sort((a, b) => (a.date < b.date ? 1 : -1));
  return pts;
}
async function eiaWeekly(id: string): Promise<Point[] | null> {
  const html = await fetchText(`https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=${id}&f=W`, 30000);
  if (!html) return null;
  const pts = parseEiaTable(html).slice(0, 400);
  return pts.length > 20 ? pts : null;
}

/* ---------------------------------------------------------------- commodities */
async function buildCommodities(F: Record<string, Point[]>) {
  const futs: Record<string, [string | null, string | null, 'etf' | 'stocks']> = {
    GOLD: ['GC=F', 'GLD', 'etf'], SILVER: ['SI=F', 'SLV', 'etf'], CRUDE_OIL: ['CL=F', 'USO', 'etf'], BRENT: ['BZ=F', null, 'etf'],
    NATGAS: ['NG=F', 'UNG', 'etf'], COPPER: ['HG=F', 'CPER', 'etf'], PLATINUM: ['PL=F', 'PPLT', 'etf'],
  };
  const hist: Record<string, { pts: Point[]; via: string } | null> = {};
  await Promise.all(Object.entries(futs).map(async ([k, [y, n, c]]) => { hist[k] = await priceHistory(y, n, c); }));

  const ry = F.DFII10, usd = F.DTWEXBGS, vix = F.VIXCLS;
  const px = (k: string) => hist[k]?.pts || null;
  const trend = (k: string) => { const p = px(k); const m200 = p ? sma(p, 200) : null; return p && m200 ? ((p[0].value / m200) - 1) * 100 : null; };
  const common = (k: string) => {
    const p = px(k);
    return { price: p ? r2(p[0].value) : null, priceDate: p ? p[0].date : null, priceSource: hist[k]?.via || null,
      change1mPct: p ? r2(pctChange(p, 21)) : null, change3mPct: p ? r2(pctChange(p, 63)) : null, vsSma200Pct: r2(trend(k)), realizedVol20d: p ? r2(realizedVol(p, 20)) : null };
  };
  const out: Record<string, any> = {};

  // ---- GOLD
  {
    const g = px('GOLD');
    const ryNow = last(ry)?.value ?? null;
    const ry3m = ry ? absChange(ry, 63) : null;
    const usd3m = usd ? pctChange(usd, 63) : null;
    const be5 = F.T5YIE, be3m = be5 ? absChange(be5, 63) : null;
    const corr = g && ry ? returnCorrelation(g, ry, 60, 'diff') : null;
    const parts: Part[] = [
      { name: 'Real-yield momentum (10Y TIPS, 3M)', weight: 30, score: ry3m === null ? null : clamp(-ry3m * 60), detail: ry3m === null ? '' : `10Y real yield ${ry3m >= 0 ? 'up' : 'down'} ${Math.abs(ry3m * 100).toFixed(0)} bp over 3 months; falling real yields lift gold.` },
      { name: 'Real-yield level', weight: 20, score: ryNow === null ? null : clamp((2.0 - ryNow) * 40), detail: ryNow === null ? '' : `10Y real yield ${ryNow.toFixed(2)}% vs 2.0% neutral; the lower the real yield, the cheaper it is to hold gold.` },
      { name: 'US dollar trend (broad index, 3M)', weight: 15, score: usd3m === null ? null : clamp(-usd3m * 15), detail: usd3m === null ? '' : `Broad dollar ${usd3m >= 0 ? 'up' : 'down'} ${Math.abs(usd3m).toFixed(1)}% over 3 months; a weaker dollar supports gold.` },
      { name: 'Inflation expectations (5Y breakeven, 3M)', weight: 10, score: be3m === null ? null : clamp(be3m * 50), detail: be3m === null ? '' : `5Y breakeven ${be3m >= 0 ? 'rose' : 'fell'} ${Math.abs(be3m * 100).toFixed(0)} bp.` },
      { name: 'Risk / safe-haven demand (VIX)', weight: 10, score: vix && vix.length ? clamp((vix[0].value - 18) * 5) : null, detail: vix && vix.length ? `VIX ${vix[0].value.toFixed(1)}; stress above ~18 adds safe-haven demand.` : '' },
      { name: 'Price trend (vs 200-day average)', weight: 15, score: trend('GOLD') === null ? null : clamp((trend('GOLD') as number) * 8), detail: trend('GOLD') === null ? '' : `Price ${(trend('GOLD') as number).toFixed(1)}% ${((trend('GOLD') as number) >= 0) ? 'above' : 'below'} its 200-day average.` },
    ];
    const b = blend(parts);
    out.GOLD = { ...common('GOLD'), usRealYield10Y: r2(ryNow), realYield3mChangePp: r2(ry3m), us10YYield: r2(last(F.DGS10)?.value), us2YYield: r2(last(F.DGS2)?.value),
      inflationBreakeven5Y: r2(last(be5)?.value), inflationBreakeven10Y: r2(last(F.T10YIE)?.value), dollarIndexBroad: r2(last(usd)?.value), dollar3mChangePct: r2(usd3m),
      goldVolatilityGVZ: r2(last(F.GVZCLS)?.value), vix: r2(last(vix)?.value), fedFundsRate: r2(last(F.DFF)?.value), goldRealYieldCorrelation60d: r2(corr),
      macroAsOf: last(ry)?.date || null, score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts),
      method: 'Weights: real-yield momentum 30, real-yield level 20, dollar trend 15, breakevens 10, VIX 10, trend 15. Inputs are live FRED and market data.' };
  }
  // ---- SILVER
  {
    const g = px('GOLD'), s = px('SILVER');
    const ratio = g && s ? g[0].value / s[0].value : null;
    const ratioMed = g && s ? (() => { const m = new Map(s.map((x) => [x.date, x.value])); const arr = g.filter((x) => m.has(x.date)).map((x) => x.value / (m.get(x.date) as number)).slice(0, 250).sort((a, b) => a - b); return arr.length ? arr[Math.floor(arr.length / 2)] : null; })() : null;
    const ind = F.INDPRO ? pctChange(F.INDPRO, 12) : null;
    const ry3m = F.DFII10 ? absChange(F.DFII10, 63) : null; const usd3m = usd ? pctChange(usd, 63) : null;
    const parts: Part[] = [
      { name: 'Real-yield momentum (3M)', weight: 20, score: ry3m === null ? null : clamp(-ry3m * 60), detail: ry3m === null ? '' : `10Y real yield ${ry3m >= 0 ? 'up' : 'down'} ${Math.abs(ry3m * 100).toFixed(0)} bp.` },
      { name: 'US dollar trend (3M)', weight: 15, score: usd3m === null ? null : clamp(-usd3m * 15), detail: usd3m === null ? '' : `Broad dollar ${usd3m >= 0 ? 'up' : 'down'} ${Math.abs(usd3m).toFixed(1)}%.` },
      { name: 'Industrial demand (US industrial production YoY)', weight: 25, score: ind === null ? null : clamp(ind * 25), detail: ind === null ? '' : `US industrial output ${ind.toFixed(1)}% YoY; silver is roughly half industrial demand.` },
      { name: 'Gold/silver ratio vs 1-year median', weight: 20, score: ratio === null || ratioMed === null ? null : clamp((ratioMed - ratio) / ratioMed * 300), detail: ratio === null || ratioMed === null ? '' : `Ratio ${ratio.toFixed(1)} vs median ${ratioMed.toFixed(1)}; a falling ratio means silver is outperforming.` },
      { name: 'Price trend (vs 200-day average)', weight: 20, score: trend('SILVER') === null ? null : clamp((trend('SILVER') as number) * 6), detail: trend('SILVER') === null ? '' : `Price ${(trend('SILVER') as number).toFixed(1)}% vs 200-day average.` },
    ];
    const b = blend(parts);
    out.SILVER = { ...common('SILVER'), goldSilverRatio: r2(ratio), goldSilverRatioMedian1y: r2(ratioMed), usIndustrialProductionYoYPct: r2(ind), usRealYield10Y: r2(last(F.DFII10)?.value), score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts),
      method: 'Weights: real-yield momentum 20, dollar 15, industrial demand 25, gold/silver ratio 20, trend 20.' };
  }
  // ---- CRUDE OIL (WTI) and BRENT
  {
    const stocks = F.WCESTUS1, util = F.WPULEUS3, prod = F.WCRFPUS2, gas = F.WGTSTUS1, spr = F.WCSSTUS1;
    const avg5 = stocks ? seasonalAverage(stocks, 5) : null;
    const vsAvgPct = stocks && avg5 ? ((stocks[0].value - avg5) / avg5) * 100 : null;
    const wkChange = stocks && stocks.length > 1 ? (stocks[0].value - stocks[1].value) / 1000 : null; // million barrels
    const prior4 = stocks && stocks.length > 5 ? [1, 2, 3, 4].map((i) => (stocks[i].value - stocks[i + 1].value) / 1000) : null;
    const surprise = wkChange !== null && prior4 ? wkChange - mean(prior4) : null;
    const wti = F.DCOILWTICO, brent = F.DCOILBRENTEU;
    const usd3m = usd ? pctChange(usd, 63) : null;
    const ovx = last(F.OVXCLS)?.value ?? null;
    const parts: Part[] = [
      { name: 'US crude stocks vs 5-year seasonal average', weight: 30, score: vsAvgPct === null ? null : clamp(-vsAvgPct * 12), detail: vsAvgPct === null ? '' : `Commercial crude stocks ${vsAvgPct >= 0 ? '+' : ''}${vsAvgPct.toFixed(1)}% vs the 5-year average for this week.` },
      { name: 'Weekly inventory change vs 4-week norm', weight: 20, score: surprise === null ? null : clamp(-surprise * 20), detail: surprise === null ? '' : `Last week ${wkChange! >= 0 ? 'build' : 'draw'} of ${Math.abs(wkChange!).toFixed(1)} Mb; ${surprise >= 0 ? 'more bearish' : 'more bullish'} than the 4-week norm by ${Math.abs(surprise).toFixed(1)} Mb.` },
      { name: 'Refinery utilisation', weight: 10, score: util && util.length ? clamp((util[0].value - 90) * 12) : null, detail: util && util.length ? `Refineries running at ${util[0].value.toFixed(1)}%; high utilisation pulls crude demand.` : '' },
      { name: 'US dollar trend (3M)', weight: 10, score: usd3m === null ? null : clamp(-usd3m * 10), detail: usd3m === null ? '' : `Broad dollar ${usd3m >= 0 ? 'up' : 'down'} ${Math.abs(usd3m).toFixed(1)}%.` },
      { name: 'Price trend (vs 200-day average)', weight: 20, score: trend('CRUDE_OIL') === null ? null : clamp((trend('CRUDE_OIL') as number) * 5), detail: trend('CRUDE_OIL') === null ? '' : `WTI ${(trend('CRUDE_OIL') as number).toFixed(1)}% vs 200-day average.` },
      { name: 'Oil volatility (OVX)', weight: 10, score: ovx === null ? null : clamp(-(ovx - 35) * 2), detail: ovx === null ? '' : `OVX ${ovx.toFixed(1)}; spikes signal supply or demand stress and tend to hit price.` },
    ];
    const b = blend(parts);
    const spread = wti && brent ? brent[0].value - wti[0].value : null;
    out.CRUDE_OIL = { ...common('CRUDE_OIL'), wtiSpot: r2(last(wti)?.value), brentSpot: r2(last(brent)?.value), brentWtiSpread: r2(spread),
      crudeStocksMb: stocks ? r2(stocks[0].value / 1000) : null, crudeStocksVs5yAvgPct: r2(vsAvgPct), inventoriesWeeklyChangeMb: r2(wkChange), inventoriesWeeklySurpriseMb: r2(surprise),
      refineryUtilizationPct: r2(last(util)?.value), usCrudeProductionKbd: r2(last(prod)?.value), gasolineStocksMb: gas ? r2(gas[0].value / 1000) : null, sprMb: spr ? r2(spr[0].value / 1000) : null, ovx: r2(ovx),
      supplyDemandBalance: vsAvgPct === null ? null : vsAvgPct > 3 ? 'SURPLUS' : vsAvgPct < -3 ? 'DEFICIT' : 'BALANCED', inventoryAsOf: stocks ? stocks[0].date : null,
      score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts),
      method: 'Weights: stocks vs seasonal average 30, weekly change 20, utilisation 10, dollar 10, trend 20, OVX 10. Inventories are EIA weekly data via FRED.' };
    out.BRENT = { ...common('BRENT'), brentSpot: r2(last(brent)?.value), brentWtiSpread: r2(spread), score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts), method: 'Brent follows the US crude model (global benchmark).' };
  }
  // ---- NATURAL GAS, COPPER, PLATINUM (price/trend/macro proxies)
  {
    const ng = F.DHHNGSP; const ngTrend = trend('NATGAS');
    const ngp: Part[] = [
      { name: 'Price trend (vs 200-day average)', weight: 50, score: ngTrend === null ? null : clamp(ngTrend * 3), detail: ngTrend === null ? '' : `Futures ${ngTrend.toFixed(1)}% vs 200-day average.` },
      { name: 'Henry Hub 3-month change', weight: 50, score: ng ? (() => { const c = pctChange(ng, 63); return c === null ? null : clamp(c * 1.5); })() : null, detail: ng ? `Henry Hub spot ${r2(pctChange(ng, 63))}% over 3 months.` : '' },
    ];
    const nb = blend(ngp);
    out.NATGAS = { ...common('NATGAS'), henryHubSpot: r2(last(ng)?.value), score: nb.score, bias: biasOf(nb.score), coverage: nb.coverage, parts: nb.parts, drivers: driversFrom(ngp), method: 'Price momentum model only: free weekly storage data is not published through an open API.' };
    const cu = F.PCOPPUSDM; const ind = F.INDPRO ? pctChange(F.INDPRO, 12) : null; const cuT = trend('COPPER');
    const cp: Part[] = [
      { name: 'Price trend (vs 200-day average)', weight: 40, score: cuT === null ? null : clamp(cuT * 6), detail: cuT === null ? '' : `Futures ${cuT.toFixed(1)}% vs 200-day average.` },
      { name: 'Global copper price, 3-month change (IMF)', weight: 30, score: cu ? (() => { const c = pctChange(cu, 3); return c === null ? null : clamp(c * 4); })() : null, detail: cu ? `IMF copper price ${r2(pctChange(cu, 3))}% over 3 months.` : '' },
      { name: 'US industrial production YoY', weight: 30, score: ind === null ? null : clamp(ind * 25), detail: ind === null ? '' : `US industrial output ${ind.toFixed(1)}% YoY.` },
    ];
    const cb = blend(cp);
    out.COPPER = { ...common('COPPER'), imfCopperUsdPerTonne: r2(last(cu)?.value), score: cb.score, bias: biasOf(cb.score), coverage: cb.coverage, parts: cb.parts, drivers: driversFrom(cp), method: 'Weights: trend 40, IMF price momentum 30, US industrial production 30.' };
    const plT = trend('PLATINUM');
    const pp: Part[] = [{ name: 'Price trend (vs 200-day average)', weight: 100, score: plT === null ? null : clamp(plT * 6), detail: plT === null ? '' : `Futures ${plT.toFixed(1)}% vs 200-day average.` }];
    const pb = blend(pp);
    out.PLATINUM = { ...common('PLATINUM'), score: pb.score, bias: biasOf(pb.score), coverage: pb.coverage, parts: pb.parts, drivers: driversFrom(pp), method: 'Trend model only.' };
  }
  return { commodities: out, history: hist };
}

/* ---------------------------------------------------------------- indices */
const FRED_LONG_CACHE = 'market_fred_long_cache.json';
/** Long FRED history: browser-style fetch, one retry after a pause, then the last good copy saved by an earlier run (only while still current). Never estimated. */
async function fredLong(id: string, years: number): Promise<Point[] | null> {
  const saved = safeReadJsonFile<Record<string, Point[]>>(FRED_LONG_CACHE, {})[id];
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
    const pts = (await fredCsv(id, years)) || (await fredSeries(id, years));
    if (pts?.length && currentEnough(id, pts, Date.now())) {
      if (currentEnough(id, saved, Date.now()) && saved[0].date > pts[0].date) return saved;
      try { const c = safeReadJsonFile<Record<string, Point[]>>(FRED_LONG_CACHE, {}); c[id] = pts; safeWriteJsonFile(FRED_LONG_CACHE, c); } catch { /* disk is optional */ }
      return pts;
    }
  }
  return currentEnough(id, saved, Date.now()) ? saved : null;
}

/** US nonfinancial-corporate equity market value / GDP (FRED), latest value and its percentile since 1980. */
async function equityToGdp(): Promise<{ ratio: number; pct: number; date: string } | null> {
  const [eq, gdp] = await Promise.all([fredLong('NCBEILQ027S', 46), fredLong('GDP', 46)]);
  if (!eq || !gdp) return null;
  const g = new Map(gdp.map((x) => [x.date, x.value]));
  const ratios: Point[] = [];
  for (const e of eq) { const d = g.get(e.date); if (d) ratios.push({ date: e.date, value: (e.value / 1000 / d) * 100 }); }
  if (ratios.length < 40) return null;
  const v = ratios[0].value;
  return { ratio: v, pct: (ratios.filter((x) => x.value <= v).length / ratios.length) * 100, date: ratios[0].date };
}
let yh: { cookie: string; crumb: string; at: number } | null = null;
async function yahooCrumb(): Promise<{ cookie: string; crumb: string } | null> {
  if (yh && Date.now() - yh.at < 20 * 60_000) return yh;
  try {
    const r = await fetch('https://fc.yahoo.com', { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(12000) });
    const raw = (r.headers as any).getSetCookie?.() as string[] | undefined;
    const cookie = (raw && raw.length ? raw : [r.headers.get('set-cookie') || '']).map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    if (!cookie) return null;
    const c = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', { headers: { 'User-Agent': UA, Cookie: cookie }, signal: AbortSignal.timeout(12000) });
    const crumb = (await c.text()).trim();
    if (!c.ok || !crumb || crumb.length > 40 || /</.test(crumb)) return null;
    yh = { cookie, crumb, at: Date.now() };
    return yh;
  } catch { return null; }
}
/** Trailing P/E and dividend yield (%) of an ETF from Yahoo's summaryDetail; null when unavailable. */
async function yahooEtfValuation(sym: string): Promise<{ pe: number | null; yld: number | null }> {
  const a = await yahooCrumb();
  if (!a) return { pe: null, yld: null };
  const j = await getJson(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${sym}?modules=summaryDetail&crumb=${encodeURIComponent(a.crumb)}`, { 'User-Agent': UA, Accept: 'application/json', Cookie: a.cookie }, 15000);
  const sd = j?.quoteSummary?.result?.[0]?.summaryDetail;
  const pe = sd?.trailingPE?.raw, y = sd?.yield?.raw ?? sd?.trailingAnnualDividendYield?.raw;
  return { pe: isNum(pe) && pe > 0 && pe < 200 ? pe : null, yld: isNum(y) ? y * 100 : null };
}
async function buildIndices(F: Record<string, Point[]>) {
  const defs: Record<string, { name: string; yahoo: string; etf: string }> = {
    SPX500: { name: 'S&P 500 Index', yahoo: '^GSPC', etf: 'SPY' },
    NAS100: { name: 'Nasdaq 100 Index', yahoo: '^NDX', etf: 'QQQ' },
    US30: { name: 'Dow Jones Industrial Average', yahoo: '^DJI', etf: 'DIA' },
  };
  const out: Record<string, any> = {};
  const hists: Record<string, Point[]> = {};
  const eg = await equityToGdp();
  await Promise.all(Object.entries(defs).map(async ([k, d]) => {
    const h = await priceHistory(d.yahoo, d.etf, 'etf');
    const val = await yahooEtfValuation(d.etf);
    const pe = val.pe;
    const yld = val.yld;
    if (h) hists[k] = h.pts;
    const p = h?.pts || null;
    const ry = F.DFII10, oas = F.BAMLH0A0HYM2, vix = F.VIXCLS;
    const ry3 = ry ? absChange(ry, 63) : null;
    const oasNow = last(oas)?.value ?? null;
    const oasPct = oas ? percentileRank(oas, 250) : null;
    const t200 = p ? sma(p, 200) : null; const trend200 = p && t200 ? (p[0].value / t200 - 1) * 100 : null;
    const nfci = last(F.NFCI)?.value ?? null;
    const curve = last(F.T10Y2Y)?.value ?? null;
    const earningsYield = pe && pe > 0 ? 100 / pe : null;
    const erp = earningsYield !== null && last(ry) ? earningsYield - (last(ry) as Point).value : null;
    const parts: Part[] = [
      { name: 'Real-yield pressure (10Y TIPS, 3M)', weight: k === 'NAS100' ? 25 : 15, score: ry3 === null ? null : clamp(-ry3 * 70), detail: ry3 === null ? '' : `10Y real yield ${ry3 >= 0 ? 'up' : 'down'} ${Math.abs(ry3 * 100).toFixed(0)} bp over 3 months; higher discount rates hit long-duration equity cash flows${k === 'NAS100' ? ' (largest effect on the Nasdaq)' : ''}.` },
      { name: 'Credit stress (high-yield OAS)', weight: 20, score: oasNow === null ? null : clamp((4.5 - oasNow) * 40 - ((oasPct ?? 50) - 50) * 0.4), detail: oasNow === null ? '' : `High-yield spread ${(oasNow * 100).toFixed(0)} bp, ${oasPct === null ? '' : `${oasPct.toFixed(0)}th percentile of the last year; `}wide spreads warn of stress.` },
      { name: 'Volatility regime (VIX)', weight: 15, score: vix && vix.length ? clamp((20 - vix[0].value) * 5) : null, detail: vix && vix.length ? `VIX ${vix[0].value.toFixed(1)}.` : '' },
      { name: 'Financial conditions (Chicago Fed NFCI)', weight: 10, score: nfci === null ? null : clamp(-nfci * 80), detail: nfci === null ? '' : `NFCI ${nfci.toFixed(2)} (negative = looser than average).` },
      { name: 'Yield curve (10Y minus 2Y)', weight: 5, score: curve === null ? null : clamp(curve * 40), detail: curve === null ? '' : `Curve ${(curve * 100).toFixed(0)} bp.` },
      { name: 'Price trend (vs 200-day average)', weight: 20, score: trend200 === null ? null : clamp(trend200 * 6), detail: trend200 === null ? '' : `Index ${trend200.toFixed(1)}% vs 200-day average.` },
      { name: 'Equity risk premium (earnings yield − real yield)', weight: 15, score: erp === null ? null : clamp((erp - 2) * 30), detail: erp === null ? '' : `ERP ${erp.toFixed(2)}% (ETF-based earnings yield minus 10Y real yield).` },
      { name: 'Valuation vs history (equity value / GDP percentile)', weight: 15, score: eg ? clamp((50 - eg.pct) * 1.6) : null, detail: eg ? `US corporate equity value is ${eg.ratio.toFixed(0)}% of GDP, the ${eg.pct.toFixed(0)}th percentile since 1980 (as of ${eg.date}).` : '' },
    ];
    const b = blend(parts);
    out[k] = { symbol: k, name: d.name, price: p ? r2(p[0].value) : null, priceDate: p ? p[0].date : null, priceSource: h?.via || null,
      change1mPct: p ? r2(pctChange(p, 21)) : null, change3mPct: p ? r2(pctChange(p, 63)) : null, change12mPct: p ? r2(pctChange(p, 250)) : null, vsSma200Pct: r2(trend200), realizedVol20d: p ? r2(realizedVol(p, 20)) : null,
      drawdownFrom52wHighPct: p ? r2(((p[0].value / Math.max(...p.slice(0, 250).map((x) => x.value))) - 1) * 100) : null,
      etfProxy: d.etf, trailingPe: r2(pe), dividendYieldPct: r2(yld !== null && yld < 20 ? yld : null), peSource: val.pe !== null ? 'Yahoo Finance (ETF)' : null, equityToGdpPct: eg ? r2(eg.ratio) : null, equityToGdpPercentile: eg ? r2(eg.pct) : null, equityToGdpAsOf: eg ? eg.date : null, earningsYieldPct: r2(earningsYield), equityRiskPremiumPct: r2(erp),
      realYield10Y: r2(last(ry)?.value), highYieldOasBps: oasNow === null ? null : Math.round(oasNow * 100), vix: r2(last(vix)?.value), yieldCurve10s2sBps: curve === null ? null : Math.round(curve * 100), nfci: r2(nfci),
      valuationStatus: erp !== null ? (erp < 0.5 ? 'OVERVALUED' : erp > 3.5 ? 'UNDERVALUED' : 'FAIR_VALUE') : eg ? (eg.pct >= 85 ? 'OVERVALUED' : eg.pct <= 35 ? 'UNDERVALUED' : 'FAIR_VALUE') : 'DATA_UNAVAILABLE',
      score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts), macroAsOf: last(ry)?.date || null,
      method: 'Weights: real yields 15 (25 for Nasdaq), credit 20, VIX 15, NFCI 10, curve 5, trend 20, ERP 15, valuation percentile 15. Weights renormalise over the inputs available.' };
  }));
  // Nasdaq's 90-day correlation to real-yield changes (a measured, not assumed, rate sensitivity)
  if (hists.NAS100 && F.DFII10) out.NAS100.realYieldCorrelation60d = r2(returnCorrelation(hists.NAS100, F.DFII10, 60, 'diff'));
  if (hists.SPX500 && F.DFII10) out.SPX500.realYieldCorrelation60d = r2(returnCorrelation(hists.SPX500, F.DFII10, 60, 'diff'));
  if (hists.US30 && F.DFII10) out.US30.realYieldCorrelation60d = r2(returnCorrelation(hists.US30, F.DFII10, 60, 'diff'));
  return { indices: out, hists };
}

/* ---------------------------------------------------------------- crypto */
/** Daily closes, newest first, from OKX public candles (about 300 days). */
async function okxCandles(inst: string): Promise<Point[] | null> {
  const j = await getJson(`https://www.okx.com/api/v5/market/history-candles?instId=${inst}&bar=1D&limit=300`);
  const rows: string[][] = j?.data || [];
  const out: Point[] = rows.map((r) => ({ date: new Date(Number(r[0])).toISOString().slice(0, 10), value: Number(r[4]) })).filter((p) => Number.isFinite(p.value));
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  return out.length > 30 ? out : null;
}
async function buildCrypto(F: Record<string, Point[]>, ndx: Point[] | undefined) {
  const ids: Record<string, { id: string; okx: string; name: string }> = {
    BTCUSDT: { id: 'bitcoin', okx: 'BTC-USDT-SWAP', name: 'Bitcoin' }, ETHUSDT: { id: 'ethereum', okx: 'ETH-USDT-SWAP', name: 'Ethereum' },
    BNBUSDT: { id: 'binancecoin', okx: 'BNB-USDT-SWAP', name: 'BNB' }, SOLUSDT: { id: 'solana', okx: 'SOL-USDT-SWAP', name: 'Solana' }, XRPUSDT: { id: 'ripple', okx: 'XRP-USDT-SWAP', name: 'XRP' },
  };
  const [mk, glob, fng, stable, btcChart] = await Promise.all([
    getJson(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${Object.values(ids).map((x) => x.id).join(',')}`),
    getJson('https://api.coingecko.com/api/v3/global'),
    getJson('https://api.alternative.me/fng/?limit=30'),
    getJson('https://stablecoins.llama.fi/stablecoincharts/all', { 'User-Agent': UA, Accept: 'application/json' }, 45000),
    okxCandles('BTC-USDT'),
  ]);
  const byId = new Map<string, any>((Array.isArray(mk) ? mk : []).map((c: any) => [c.id, c]));
  const fngNow = fng?.data?.[0] ? Number(fng.data[0].value) : null;
  const fng30 = fng?.data?.length ? mean(fng.data.map((x: any) => Number(x.value))) : null;
  let stable30: number | null = null, stableTotalB: number | null = null, stableDate: string | null = null;
  if (Array.isArray(stable) && stable.length > 35) {
    const v = (x: any) => Number(x?.totalCirculatingUSD?.peggedUSD ?? x?.totalCirculating?.peggedUSD);
    const a = stable[stable.length - 1], b = stable[stable.length - 31];
    if (Number.isFinite(v(a)) && Number.isFinite(v(b)) && v(b)) { stable30 = ((v(a) - v(b)) / v(b)) * 100; stableTotalB = v(a) / 1e9; stableDate = new Date(Number(a.date) * 1000).toISOString().slice(0, 10); }
  }
  const m2 = F[FRED_M2]; const m2Yoy = m2 ? pctChange(m2, 52) : null;
  const usd1m = F.DTWEXBGS ? pctChange(F.DTWEXBGS, 21) : null;
  const btcDom = glob?.data?.market_cap_percentage?.btc ?? null;
  let btcNdxCorr: number | null = null;
  if (btcChart && ndx) btcNdxCorr = returnCorrelation(btcChart, ndx, 60, 'pct');
  const out: Record<string, any> = {};
  await Promise.all(Object.entries(ids).map(async ([sym, d]) => {
    const c = byId.get(d.id);
    const cd = await okxCandles(d.okx.replace('-SWAP', ''));
    const fr = await getJson(`https://www.okx.com/api/v5/public/funding-rate?instId=${d.okx}`);
    const oi = await getJson(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${d.okx}`);
    const funding = fr?.data?.[0]?.fundingRate !== undefined ? Number(fr.data[0].fundingRate) * 100 : null; // % per 8h
    const oiUsd = oi?.data?.[0]?.oiUsd !== undefined ? Number(oi.data[0].oiUsd) : null;
    const ch30 = cd ? pctChange(cd, 30) : null; const ch200 = cd ? pctChange(cd, 200) : null; const ch24 = cd ? pctChange(cd, 1) : null; const ch7 = cd ? pctChange(cd, 7) : null;
    const hi = cd ? Math.max(...cd.slice(0, 365).map((x) => x.value)) : null;
    const athDraw = cd && hi ? (cd[0].value / hi - 1) * 100 : null;
    const parts: Part[] = [
      { name: '30-day momentum', weight: 20, score: isNum(ch30) ? clamp(ch30 * 2.5) : null, detail: isNum(ch30) ? `${ch30.toFixed(1)}% over 30 days.` : '' },
      { name: '200-day trend', weight: 15, score: isNum(ch200) ? clamp(ch200 * 0.8) : null, detail: isNum(ch200) ? `${ch200.toFixed(1)}% over 200 days.` : '' },
      { name: 'Stablecoin liquidity (30-day supply change)', weight: 15, score: stable30 === null ? null : clamp(stable30 * 25), detail: stable30 === null ? '' : `Stablecoin supply ${stable30 >= 0 ? 'expanded' : 'contracted'} ${Math.abs(stable30).toFixed(2)}% in 30 days (total ${stableTotalB?.toFixed(0)}B).` },
      { name: 'Global liquidity (US M2 YoY)', weight: 10, score: m2Yoy === null ? null : clamp((m2Yoy - 3) * 12), detail: m2Yoy === null ? '' : `US M2 ${m2Yoy.toFixed(1)}% YoY.` },
      { name: 'US dollar (1M)', weight: 10, score: usd1m === null ? null : clamp(-usd1m * 20), detail: usd1m === null ? '' : `Broad dollar ${usd1m >= 0 ? 'up' : 'down'} ${Math.abs(usd1m).toFixed(1)}% in 1 month.` },
      { name: 'Positioning (perp funding rate)', weight: 15, score: funding === null ? null : clamp(-(funding - 0.01) * 1500), detail: funding === null ? '' : `Funding ${funding.toFixed(4)}% per 8h; crowded longs (high funding) raise squeeze risk.` },
      { name: 'Sentiment (Fear & Greed, contrarian at extremes)', weight: 15, score: fngNow === null ? null : clamp(fngNow < 25 ? (25 - fngNow) * 3 : fngNow > 75 ? -(fngNow - 75) * 3 : (fngNow - 50) * 0.6), detail: fngNow === null ? '' : `Fear & Greed ${fngNow} (30-day avg ${fng30?.toFixed(0)}).` },
    ];
    const b = blend(parts);
    out[sym] = { symbol: sym, name: d.name, price: cd ? r2(cd[0].value) : r2(c?.current_price), priceDate: cd ? cd[0].date : null, priceSource: cd ? 'OKX spot daily candles' : 'CoinGecko', marketCapB: isNum(c?.market_cap) ? r2(c.market_cap / 1e9) : null, volume24hB: isNum(c?.total_volume) ? r2(c.total_volume / 1e9) : null,
      change24hPct: r2(ch24), change7dPct: r2(ch7), change30dPct: r2(ch30), change200dPct: r2(ch200), fromHigh12mPct: r2(athDraw),
      fundingRatePct8h: r2(funding === null ? null : Number(funding.toFixed(4))), openInterestUsdB: oiUsd === null ? null : r2(oiUsd / 1e9),
      btcDominancePct: sym === 'BTCUSDT' ? r2(btcDom) : undefined, stablecoinSupplyB: r2(stableTotalB), stablecoinSupply30dChangePct: r2(stable30), stablecoinLiquidityStatus: stable30 === null ? 'DATA_UNAVAILABLE' : stable30 > 0.5 ? 'EXPANDING' : stable30 < -0.5 ? 'CONTRACTING' : 'STABLE',
      fearGreed: fngNow, usM2YoYPct: r2(m2Yoy), btcNasdaq60dCorrelation: sym === 'BTCUSDT' ? r2(btcNdxCorr) : undefined,
      score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts), asOf: new Date().toISOString(),
      method: 'Weights: 30d momentum 20, 200d trend 15, stablecoin liquidity 15, M2 10, dollar 10, funding 15, Fear & Greed 15. Spot ETF flows and staking yield have no free open API and are not shown.' };
  }));
  return out;
}

/** Beta = covariance(stock, market) / variance(market) of daily returns on the dates both traded. Needs real prices for both; null when there are too few matching days. */
export function betaVs(stock: Point[] | null | undefined, market: Point[] | null | undefined, minObs = 120): number | null {
  if (!stock?.length || !market?.length) return null;
  const m = new Map(market.map((p) => [p.date, p.value]));
  const rows = stock.filter((p) => m.has(p.date) && p.value > 0 && (m.get(p.date) as number) > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const rs: number[] = [], rm: number[] = [];
  for (let i = 1; i < rows.length; i++) { rs.push(rows[i].value / rows[i - 1].value - 1); rm.push((m.get(rows[i].date) as number) / (m.get(rows[i - 1].date) as number) - 1); }
  if (rs.length < minObs) return null;
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const ms = mean(rs), mm = mean(rm); let cov = 0, vr = 0;
  for (let i = 0; i < rs.length; i++) { cov += (rs[i] - ms) * (rm[i] - mm); vr += (rm[i] - mm) ** 2; }
  return vr > 0 ? cov / vr : null;
}

/* ---------------------------------------------------------------- stocks */
const STOCKS: Record<string, string> = { NVDA: 'NVIDIA Corporation', AAPL: 'Apple Inc.', MSFT: 'Microsoft Corporation', AMZN: 'Amazon.com, Inc.', GOOGL: 'Alphabet Inc.', META: 'Meta Platforms, Inc.', TSLA: 'Tesla, Inc.' };
function rowsOf(t: any): any[] { return Array.isArray(t?.rows) ? t.rows : []; }
function statementValue(table: any, labelRe: RegExp, col = 'value2'): number | null {
  for (const r of rowsOf(table)) if (labelRe.test(String(r.value1 || ''))) return numStr(r[col]);
  return null;
}
async function buildStocks(F: Record<string, Point[]>) {
  const out: Record<string, any> = {};
  const spy = await priceHistory('SPY', 'SPY', 'etf'); // market series for the beta calculation
  for (const sym of Object.keys(STOCKS)) {
    const [sum, est, fin, tgt, hist, sur] = await Promise.all([
      getJson(`https://api.nasdaq.com/api/quote/${sym}/summary?assetclass=stocks`, NH, 15000),
      getJson(`https://api.nasdaq.com/api/analyst/${sym}/earnings-forecast`, NH, 15000),
      getJson(`https://api.nasdaq.com/api/company/${sym}/financials?frequency=1`, NH, 20000),
      getJson(`https://api.nasdaq.com/api/analyst/${sym}/targetprice`, NH, 15000),
      priceHistory(sym, sym, 'stocks'),
      getJson(`https://api.nasdaq.com/api/company/${sym}/earnings-surprise`, NH, 15000),
    ]);
    const sd = sum?.data?.summaryData || {};
    const price = hist?.pts?.[0]?.value ?? null;
    const mcap = numStr(sd?.MarketCap?.value);
    const q4 = rowsOf(sur?.data?.earningsSurpriseTable).slice(0, 4).map((r: any) => numStr(r.eps)).filter(isNum);
    const eps = q4.length === 4 ? q4.reduce((a, b) => a + b, 0) : null; // trailing twelve months, four reported quarters
    const pe = eps && eps > 0 && price ? price / eps : null;
    const target = numStr(sd?.OneYrTarget?.value) ?? numStr(tgt?.data?.consensusOverview?.priceTarget);
    const div = numStr(sd?.Yield?.value);
    const published = numStr(sd?.Beta?.value);
    const beta = published ?? betaVs(hist?.pts, spy?.pts);
    const betaBasis = published !== null ? 'Nasdaq.com' : beta !== null ? '1-year daily returns vs SPY (computed from prices)' : null;
    // EPS growth from the two nearest fiscal-year consensus forecasts
    const yr = rowsOf(est?.data?.yearlyForecast);
    const e = yr.map((r: any) => numStr(r.consensusEPSForecast)).filter(isNum);
    const fwdEps = e.length ? e[0] : null;
    const epsGrowth = e.length >= 2 && e[0] > 0 ? ((e[1] - e[0]) / e[0]) * 100 : null;
    const fpe = fwdEps && fwdEps > 0 && price ? price / fwdEps : null;
    const peg = fpe && epsGrowth && epsGrowth > 0 ? fpe / epsGrowth : null;
    const inc = fin?.data?.incomeStatementTable, cf = fin?.data?.cashFlowTable;
    const rev = statementValue(inc, /^total revenue/i), rev0 = statementValue(inc, /^total revenue/i, 'value3');
    const opInc = statementValue(inc, /^operating income/i);
    const ocf = statementValue(cf, /net cash flow.?operating/i), capex = statementValue(cf, /capital expenditure/i);
    const opMargin = rev && opInc !== null ? (opInc / rev) * 100 : null;
    const revGrowth = rev && rev0 ? ((rev - rev0) / rev0) * 100 : null;
    const fcf = ocf !== null && capex !== null ? ocf - Math.abs(capex) : null;
    const mcapAbs = mcap; // Nasdaq reports whole dollars; statements are in thousands
    const fcfYield = fcf !== null && mcapAbs ? ((fcf * 1000) / mcapAbs) * 100 : null;
    const p = hist?.pts || null; const t200 = p ? sma(p, 200) : null; const trend200 = p && t200 ? (p[0].value / t200 - 1) * 100 : null;
    const upside = target && price ? (target / price - 1) * 100 : null;
    const parts: Part[] = [
      { name: 'Valuation (forward P/E vs growth, PEG)', weight: 30, score: peg === null ? (fpe === null ? null : clamp((30 - fpe) * 3)) : clamp((1.6 - peg) * 60), detail: peg !== null ? `Forward P/E ${fpe!.toFixed(1)} on ${epsGrowth!.toFixed(0)}% EPS growth gives PEG ${peg.toFixed(2)} (1.0 is cheap, above 2 is expensive).` : fpe !== null ? `Forward P/E ${fpe.toFixed(1)}.` : '' },
      { name: 'Profitability (operating margin)', weight: 20, score: opMargin === null ? null : clamp((opMargin - 20) * 3), detail: opMargin === null ? '' : `Operating margin ${opMargin.toFixed(1)}% in the latest fiscal year.` },
      { name: 'Growth (revenue YoY)', weight: 15, score: revGrowth === null ? null : clamp((revGrowth - 8) * 4), detail: revGrowth === null ? '' : `Revenue ${revGrowth.toFixed(1)}% YoY.` },
      { name: 'Cash generation (free-cash-flow yield)', weight: 10, score: fcfYield === null ? null : clamp((fcfYield - 2.5) * 25), detail: fcfYield === null ? '' : `FCF yield ${fcfYield.toFixed(2)}% of market cap.` },
      { name: 'Price trend (vs 200-day average)', weight: 15, score: trend200 === null ? null : clamp(trend200 * 5), detail: trend200 === null ? '' : `${trend200.toFixed(1)}% vs 200-day average.` },
      { name: 'Analyst 1-year target upside', weight: 10, score: upside === null ? null : clamp(upside * 3), detail: upside === null ? '' : `Consensus target implies ${upside.toFixed(1)}% upside.` },
    ];
    const b = blend(parts);
    out[sym] = { symbol: sym, name: STOCKS[sym], price: r2(price), priceDate: p ? p[0].date : null, priceSource: hist?.via || null, marketCapB: mcap ? r2(mcap / 1e9) : null,
      trailingPe: r2(pe), forwardPe: r2(fpe), forwardEpsConsensus: r2(fwdEps), pegRatio: r2(peg), epsGrowthPct: r2(epsGrowth), eps: r2(eps), operatingMarginPct: r2(opMargin), revenueGrowthPct: r2(revGrowth), fcfYieldPct: r2(fcfYield),
      dividendYieldPct: r2(div), beta: r2(beta), betaBasis, analystTarget: r2(target), targetUpsidePct: r2(upside), vsSma200Pct: r2(trend200), change3mPct: p ? r2(pctChange(p, 63)) : null,
      valuationStatus: peg === null && fpe === null ? 'DATA_UNAVAILABLE' : (peg !== null ? peg < 1.1 : (fpe as number) < 18) ? 'UNDERVALUED' : (peg !== null ? peg > 2.2 : (fpe as number) > 35) ? 'OVERVALUED' : 'FAIR_VALUE',
      score: b.score, bias: biasOf(b.score), coverage: b.coverage, parts: b.parts, drivers: driversFrom(parts),
      method: 'Weights: valuation 30, margin 20, growth 15, FCF yield 10, trend 15, analyst target 10. Statements: latest fiscal year (Nasdaq.com / SEC filings); estimates: consensus.' };
  }
  return out;
}

/* ---------------------------------------------------------------- orchestration */
export interface MarketFundamentals { updatedAt: string; commodities: any; indices: any; crypto: any; stocks: any; status: Record<string, string>; durationMs: number }
let running = false;

export function getMarketFundamentals(): MarketFundamentals | null {
  return safeReadJsonFile<MarketFundamentals | null>(STORE, null);
}

/** Build every section. A section that fails keeps its previous real data (marked stale), never fake numbers. */
export async function refreshMarketFundamentals(): Promise<MarketFundamentals | null> {
  if (running) return getMarketFundamentals();
  running = true;
  const t0 = Date.now();
  const prev = getMarketFundamentals();
  const status: Record<string, string> = {};
  try {
    const fl = await loadFred();
    const F = fl.series;
    status.fred = fredStatusText(fl);
    // Nothing at all came back from FRED: do not overwrite earlier real values with a run that has no macro inputs.
    if (!Object.keys(F).length && prev) {
      console.warn('[MARKET-FUNDAMENTALS] FRED returned no series; keeping the previous snapshot');
      return { ...prev, status: { ...prev.status, fred: `${status.fred} — kept previous snapshot (${prev.updatedAt})` } };
    }
    let commodities = prev?.commodities, indices = prev?.indices, crypto = prev?.crypto, stocks = prev?.stocks;
    let ndxHist: Point[] | undefined;
    await calm();
    try { const c = await buildCommodities(F); commodities = c.commodities; status.commodities = 'ok'; } catch (e: any) { status.commodities = `kept previous: ${String(e?.message || e).slice(0, 80)}`; }
    await calm();
    try { const i = await buildIndices(F); indices = i.indices; ndxHist = i.hists.NAS100; status.indices = 'ok'; } catch (e: any) { status.indices = `kept previous: ${String(e?.message || e).slice(0, 80)}`; }
    await calm();
    try { crypto = await buildCrypto(F, ndxHist); status.crypto = 'ok'; } catch (e: any) { status.crypto = `kept previous: ${String(e?.message || e).slice(0, 80)}`; }
    await calm();
    try { stocks = await buildStocks(F); status.stocks = 'ok'; } catch (e: any) { status.stocks = `kept previous: ${String(e?.message || e).slice(0, 80)}`; }
    const result: MarketFundamentals = { updatedAt: new Date().toISOString(), commodities, indices, crypto, stocks, status, durationMs: Date.now() - t0 };
    safeWriteJsonFile(STORE, result);
    return result;
  } catch (e: any) {
    console.error('[MARKET-FUNDAMENTALS] refresh failed:', e?.message || e);
    return prev;
  } finally {
    running = false;
  }
}

export function startMarketFundamentalsRefresh(everyHours = 4): void {
  const exec = () => refreshMarketFundamentals().then((r) => { console.log(`[MARKET-FUNDAMENTALS] ${r ? JSON.stringify(r.status) : 'no data'}`); return r; });
  defineJob('market-fundamentals', 'Fundamentals · commodities, indices, crypto, US stocks', 'Real-yield, dollar, inventories, VIX, crypto metrics, stock valuation and scores', 'FRED, Nasdaq.com, Yahoo, CoinGecko, DefiLlama, OKX', `every ${everyHours} hours`, exec);
  const run = () => void trackJob('market-fundamentals', exec, (r) => (r ? 'Updated' : 'No data'));
  setTimeout(run, 2 * 60_000).unref?.();
  setInterval(run, everyHours * 3_600_000).unref?.();
}

/** Diagnostic: raw peek at an allowed data host (truncated). */
export async function debugMarketUrl(url: string): Promise<any> {
  let h = '';
  try { h = new URL(url).hostname; } catch { return 'bad url'; }
  if (!/(^|\.)(nasdaq\.com|stlouisfed\.org|okx\.com|coingecko\.com|llama\.fi|alternative\.me|yahoo\.com|cboe\.com|ecb\.europa\.eu|multpl\.com|sec\.gov|eia\.gov)$/.test(h)) return 'host not allowed';
  const headers = /nasdaq/.test(h) ? NH : { 'User-Agent': UA, Accept: 'application/json,text/csv,*/*' };
  try {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
    const t = await r.text();
    const hint = decodeURIComponent(new URL(url).hash.slice(1));
    const at = hint ? t.indexOf(hint) : -1;
    return { status: r.status, length: t.length, head: t.slice(0, 1800), ctx: at >= 0 ? t.slice(Math.max(0, at - 200), at + 1400) : undefined };
  } catch (e: any) { return { error: String(e?.message || e) }; }
}
export { fetchText };
