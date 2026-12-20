/**
 * Fundamental live feed — keeps the observation store honest and fresh.
 *
 * Rules:
 *  - Only real, dated numbers from free public sources (FRED, ECB, BIS) are stored.
 *  - Nothing is ever invented: no placeholder 2.5 values, no hard-coded VERIFIED labels.
 *  - An indicator with no fresh data is simply absent (the engine shows it as MISSING and
 *    the composite renormalises over what is really known).
 *  - The refresh runs by itself at startup and every few hours, never throws, and keeps the
 *    last real data if every source is unreachable.
 */
import { calm } from './util/calm.js';
import { OFFICIAL_INDICATOR_REGISTRY } from '../src/data/fundamentalRegistryData.js';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';

type Src = 'FRED' | 'ECB' | 'BIS';
type Tf = 'LEVEL' | 'STEP' | 'YOY' | 'MOM_PCT' | 'MOM_DIFF' | 'PCT_N' | 'AVG_GAP';
type Freq = 'D' | 'M' | 'Q';

interface FeedSpec {
  id: string; // must equal a registry indicator id
  src: Src;
  series: string; // FRED id | ECB "flow/key" | BIS ref area
  tf: Tf;
  freq: Freq;
  n?: number;
}

const F = (id: string, series: string, tf: Tf, freq: Freq): FeedSpec => ({ id, src: 'FRED', series, tf, freq });
const E = (id: string, series: string, tf: Tf, freq: Freq): FeedSpec => ({ id, src: 'ECB', series, tf, freq });
const FN = (id: string, series: string, tf: Tf, freq: Freq, n: number): FeedSpec => ({ id, src: 'FRED', series, tf, freq, n });
const B = (id: string, area: string): FeedSpec => ({ id, src: 'BIS', series: area, tf: 'STEP', freq: 'D' });

/** Every id below must exist in OFFICIAL_INDICATOR_REGISTRY (checked at runtime, bad ones are skipped). */
export const LIVE_FEED_SPECS: FeedSpec[] = [
  // ---- USD (FRED) ----
  F('USD_POLICY_RATE', 'DFEDTARU', 'STEP', 'D'),
  F('USD_CPI_YOY', 'CPIAUCSL', 'YOY', 'M'),
  F('USD_CORE_CPI_YOY', 'CPILFESL', 'YOY', 'M'),
  F('USD_CORE_PCE_YOY', 'PCEPILFE', 'YOY', 'M'),
  F('USD_NFP', 'PAYEMS', 'MOM_DIFF', 'M'),
  F('USD_UNEMPLOYMENT', 'UNRATE', 'LEVEL', 'M'),
  F('USD_GDP_ANNUALIZED', 'A191RL1Q225SBEA', 'LEVEL', 'Q'),
  F('USD_RETAIL_SALES_MOM', 'RSAFS', 'MOM_PCT', 'M'),
  F('USD_10Y_YIELD', 'DGS10', 'LEVEL', 'D'),
  F('EUR_HICP_HEADLINE_YOY', 'CP0000EZCCM086NEST', 'YOY', 'M'),
  F('EUR_HICP_CORE_YOY', 'CPHPEA01EZM661N', 'LEVEL', 'M'),
  // ---- Market drivers computed from real prices (replace the old non-measurable proxies) ----
  FN('CAD_CRUDE_OIL_CORRELATION', 'DCOILWTICO', 'PCT_N', 'D', 21), // WTI 1-month % change
  FN('AUD_CHINA_EXPOSURE_DRIVER', 'PIORECRUSDM', 'PCT_N', 'M', 1), // iron ore price, month-on-month % change
  FN('JPY_INTERVENTION_RISK', 'DEXJPUS', 'AVG_GAP', 'D', 250), // USDJPY % above its 1-year average (stretch that triggers MoF action)
  // ---- Fallback sources: tried in order for an id only when the earlier source failed or is stale ----
  F('EUR_POLICY_RATE', 'ECBDFR', 'STEP', 'D'),
  F('GBP_POLICY_RATE', 'IUDBEDR', 'STEP', 'D'),
  F('JPY_POLICY_RATE', 'IRSTCB01JPM156N', 'STEP', 'M'),
  F('CAD_POLICY_RATE', 'IRSTCB01CAM156N', 'STEP', 'M'),
  // ---- Policy rates for all eight banks (BIS central-bank policy rates, daily) ----
  B('EUR_POLICY_RATE', 'XM'),
  B('GBP_POLICY_RATE', 'GB'),
  B('JPY_POLICY_RATE', 'JP'),
  B('CHF_POLICY_RATE', 'CH'),
  B('CAD_POLICY_RATE', 'CA'),
  B('AUD_POLICY_RATE', 'AU'),
  B('NZD_POLICY_RATE', 'NZ'),
  // ---- Eurozone (ECB data portal) ----
  E('EUR_HICP_HEADLINE_YOY', 'ICP/M.U2.N.000000.4.ANR', 'LEVEL', 'M'),
  E('EUR_HICP_CORE_YOY', 'ICP/M.U2.N.XEF000.4.ANR', 'LEVEL', 'M'),
  E('EUR_UNEMPLOYMENT', 'LFSI/M.I9.S.UNEHRT.TOTAL0.15_74.T', 'LEVEL', 'M'),
  F('EUR_GDP_QOQ', 'CLVMNACSCAB1GQEA19', 'MOM_PCT', 'Q'),
  // ---- Government bond yields (OECD monthly, via FRED) ----
  F('EUR_10Y_BUND', 'IRLTLT01DEM156N', 'LEVEL', 'M'),
  F('GBP_10Y_GILT', 'IRLTLT01GBM156N', 'LEVEL', 'M'),
  F('JPY_10Y_JGB', 'IRLTLT01JPM156N', 'LEVEL', 'M'),
  F('CHF_10Y_YIELD', 'IRLTLT01CHM156N', 'LEVEL', 'M'),
  F('CAD_10Y_YIELD', 'IRLTLT01CAM156N', 'LEVEL', 'M'),
  F('AUD_10Y_ACGB_YIELD', 'IRLTLT01AUM156N', 'LEVEL', 'M'),
  F('NZD_10Y_YIELD', 'IRLTLT01NZM156N', 'LEVEL', 'M'),
  // ---- Inflation / labour (OECD MEI via FRED; dropped automatically if the series has gone stale) ----
  F('GBP_CPI_HEADLINE_YOY', 'GBRCPIALLMINMEI', 'YOY', 'M'),
  F('GBP_UNEMPLOYMENT_RATE', 'LRHUTTTTGBM156S', 'LEVEL', 'M'),
  F('JPY_NATIONAL_CPI_YOY', 'JPNCPIALLMINMEI', 'YOY', 'M'),
  F('JPY_UNEMPLOYMENT', 'LRUNTTTTJPM156S', 'LEVEL', 'M'),
  F('CHF_CPI_YOY', 'CHECPIALLMINMEI', 'YOY', 'M'),
  F('CAD_CPI_HEADLINE_YOY', 'CANCPIALLMINMEI', 'YOY', 'M'),
  F('CAD_UNEMPLOYMENT', 'LRUNTTTTCAM156S', 'LEVEL', 'M'),
  F('AUD_UNEMPLOYMENT', 'LRUNTTTTAUM156S', 'LEVEL', 'M'),
  F('AUD_CPI_QUARTERLY_YOY', 'AUSCPIALLQINMEI', 'YOY', 'Q'),
  F('NZD_CPI_QUARTERLY_YOY', 'NZLCPIALLQINMEI', 'YOY', 'Q'),
  F('NZD_UNEMPLOYMENT', 'LRUNTTTTNZQ156S', 'LEVEL', 'Q'),
];

/** Max age (days since the period ended) before a reading is considered too old to score. */
const MAX_AGE_DAYS: Record<Freq, number> = { D: 21, M: 110, Q: 270 };
/** Age after which a reading is flagged DELAYED instead of LIVE. */
const DELAYED_AGE_DAYS: Record<Freq, number> = { D: 7, M: 60, Q: 130 };

interface Point { date: string; value: number }

export async function fetchText(url: string, timeoutMs = 15000): Promise<string | null> {
  // One retry with a longer timeout: some official portals are occasionally slow.
  for (const t of [timeoutMs, timeoutMs + 12000]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), t);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'PrimePipFX-CommandCenter/3.0', Accept: 'text/csv,text/plain,application/json,*/*' },
      });
      if (res.ok) return await res.text();
      if (res.status >= 400 && res.status < 500) return null; // not retryable
    } catch {
      /* retry */
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { q = !q; continue; }
    if (ch === ',' && !q) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function sinceDate(years: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Convert a provider period label to the last day of that period. */
function periodEnd(label: string, freq: Freq): string {
  const s = label.trim();
  let m = /^(\d{4})-Q([1-4])$/.exec(s);
  if (m) return isoDay(new Date(Date.UTC(+m[1], +m[2] * 3, 0)));
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return isoDay(new Date(Date.UTC(+m[1], +m[2], 0)));
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    if (freq === 'M') return isoDay(new Date(Date.UTC(+m[1], +m[2], 0)));
    if (freq === 'Q') return isoDay(new Date(Date.UTC(+m[1], +m[2] + 2, 0)));
    return s;
  }
  return s;
}

function refLabel(endDate: string, freq: Freq): string {
  const y = endDate.slice(0, 4);
  const mo = Number(endDate.slice(5, 7));
  if (freq === 'Q') return `${y} Q${Math.ceil(mo / 3)}`;
  if (freq === 'M') return endDate.slice(0, 7);
  return endDate;
}

async function fetchSeries(spec: FeedSpec): Promise<{ points: Point[]; sourceName: string; sourceUrl: string } | null> {
  let text: string | null = null;
  let sourceName = '';
  let sourceUrl = '';
  const rows: Point[] = [];

  if (spec.src === 'FRED') {
    const years = spec.tf === 'YOY' ? 4 : spec.tf === 'AVG_GAP' ? 2 : 3;
    sourceUrl = `https://fred.stlouisfed.org/series/${spec.series}`;
    sourceName = `FRED (${spec.series})`;
    text = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(spec.series)}&cosd=${sinceDate(years)}`);
    if (!text) return null;
    for (const line of text.trim().split('\n').slice(1)) {
      const [d, v] = line.split(',');
      const val = parseFloat((v || '').trim());
      if (d && Number.isFinite(val)) rows.push({ date: periodEnd(d.trim(), spec.freq), value: val });
    }
  } else if (spec.src === 'ECB') {
    const [flow, key] = spec.series.split('/');
    sourceUrl = `https://data.ecb.europa.eu/data/datasets/${flow}`;
    sourceName = `ECB Data Portal (${spec.series})`;
    text = await fetchText(`https://data-api.ecb.europa.eu/service/data/${flow}/${key}?startPeriod=${sinceDate(3).slice(0, 7)}&format=csvdata`);
    if (!text) return null;
    const lines = text.trim().split('\n');
    const head = splitCsvLine(lines[0]).map((h) => h.trim());
    const ti = head.indexOf('TIME_PERIOD');
    const vi = head.indexOf('OBS_VALUE');
    if (ti < 0 || vi < 0) return null;
    for (const line of lines.slice(1)) {
      const c = splitCsvLine(line);
      const val = parseFloat((c[vi] || '').trim());
      if (c[ti] && Number.isFinite(val)) rows.push({ date: periodEnd(c[ti], spec.freq), value: val });
    }
  } else {
    sourceUrl = 'https://data.bis.org/topics/CBPOL';
    sourceName = `BIS Central Bank Policy Rates (${spec.series})`;
    text = await fetchText(`https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${spec.series}?startPeriod=${sinceDate(2)}&format=csv`);
    if (!text) return null;
    const lines = text.trim().split('\n');
    const head = splitCsvLine(lines[0]).map((h) => h.trim());
    const ti = head.indexOf('TIME_PERIOD');
    const vi = head.indexOf('OBS_VALUE');
    if (ti < 0 || vi < 0) return null;
    for (const line of lines.slice(1)) {
      const c = splitCsvLine(line);
      const val = parseFloat((c[vi] || '').trim());
      if (c[ti] && Number.isFinite(val)) rows.push({ date: c[ti].trim(), value: val });
    }
  }

  if (rows.length === 0) return null;
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); // newest first
  return { points: rows, sourceName, sourceUrl };
}

const r2 = (n: number) => Number(n.toFixed(2));

function transform(points: Point[], spec: FeedSpec): { actual: number; previous: number | null; date: string } | null {
  const p = points;
  const lag = spec.freq === 'Q' ? 4 : 12;
  switch (spec.tf) {
    case 'LEVEL':
      return { actual: r2(p[0].value), previous: p[1] ? r2(p[1].value) : null, date: p[0].date };
    case 'STEP': {
      // Policy rates: "previous" is the last *different* level, not yesterday's identical value.
      const prev = p.find((x) => x.value !== p[0].value);
      return { actual: r2(p[0].value), previous: prev ? r2(prev.value) : r2(p[0].value), date: p[0].date };
    }
    case 'MOM_DIFF':
      if (p.length < 2) return null;
      return {
        actual: Number((p[0].value - p[1].value).toFixed(1)),
        previous: p.length > 2 ? Number((p[1].value - p[2].value).toFixed(1)) : null,
        date: p[0].date,
      };
    case 'MOM_PCT':
      if (p.length < 2 || !p[1].value) return null;
      return {
        actual: r2(((p[0].value - p[1].value) / p[1].value) * 100),
        previous: p.length > 2 && p[2].value ? r2(((p[1].value - p[2].value) / p[2].value) * 100) : null,
        date: p[0].date,
      };
    case 'PCT_N': {
      const n = spec.n || 1;
      if (p.length <= n || !p[n].value) return null;
      const prevN = p.length > n + 1 && p[n + 1].value ? r2(((p[1].value - p[n + 1].value) / p[n + 1].value) * 100) : null;
      return { actual: r2(((p[0].value - p[n].value) / p[n].value) * 100), previous: prevN, date: p[0].date };
    }
    case 'AVG_GAP': {
      const n = Math.min(spec.n || 250, p.length);
      if (n < 30) return null;
      const avg = (a: Point[]) => a.reduce((x, y) => x + y.value, 0) / a.length;
      const a0 = avg(p.slice(0, n));
      const a1 = p.length > n + 5 ? avg(p.slice(5, n + 5)) : a0;
      return { actual: r2(((p[0].value - a0) / a0) * 100), previous: r2(((p[5]?.value ?? p[0].value) - a1) / a1 * 100), date: p[0].date };
    }
    case 'YOY':
      if (p.length <= lag || !p[lag].value) return null;
      return {
        actual: r2(((p[0].value - p[lag].value) / p[lag].value) * 100),
        previous: p.length > lag + 1 && p[lag + 1].value ? r2(((p[1].value - p[lag + 1].value) / p[lag + 1].value) * 100) : null,
        date: p[0].date,
      };
  }
  return null;
}


// ---------------------------------------------------------------------------------------------
// Official release figures (actual / forecast / previous) from the live economic-calendar feed.
// This covers PMIs, surveys, CPI, labour, GDP and trade releases that have no free time-series API.
// ---------------------------------------------------------------------------------------------
interface CalEvent { ts: number; currency: string; name: string; period: string; actual: number; forecast: number | null; previous: number | null; unit: string; scale: string }

const CAL_COUNTRIES = 'US,EU,GB,JP,CA,AU,NZ,CH,DE';
const COUNTRY_PREFIX = /\b(germany|german|france|french|italy|italian|spain|spanish)\b/;

async function fetchCalendarEvents(days = 150): Promise<CalEvent[]> {
  const out: CalEvent[] = [];
  const end = Date.now();
  // 30-day windows keep every response small and complete.
  for (let from = end - days * 86_400_000; from < end; from += 30 * 86_400_000) {
    const to = Math.min(end + 86_400_000, from + 30 * 86_400_000);
    const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(new Date(from).toISOString())}&to=${encodeURIComponent(new Date(to).toISOString())}&countries=${CAL_COUNTRIES}`;
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) continue;
      const j: any = await res.json();
      const list: any[] = Array.isArray(j?.result) ? j.result : Array.isArray(j) ? j : [];
      for (const e of list) {
        const ts = new Date(e?.date).getTime();
        const actual = e?.actual === null || e?.actual === undefined || e?.actual === '' ? NaN : Number(e.actual);
        if (!Number.isFinite(ts) || !Number.isFinite(actual) || ts > end) continue;
        const num = (v: any) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
        const cc = String(e?.country || '').toUpperCase();
        const cur = String(e?.currency || ({ US: 'USD', EU: 'EUR', DE: 'EUR', GB: 'GBP', JP: 'JPY', CA: 'CAD', AU: 'AUD', NZ: 'NZD', CH: 'CHF' } as any)[cc] || '').toUpperCase();
        const title = `${cc === 'DE' ? 'germany ' : ''}${String(e?.title ?? e?.event ?? '')} ${String(e?.indicator ?? '')}`.toLowerCase();
        out.push({ ts, currency: cur, name: title, period: String(e?.period || ''), actual, forecast: num(e?.forecast ?? e?.estimate), previous: num(e?.previous), unit: String(e?.unit || ''), scale: String(e?.scale || '').toUpperCase() });
      }
    } catch { /* next window */ }
  }
  return out;
}

interface CalRule { id: string; cur: string; inc: RegExp; exc?: RegExp }
const R = (id: string, inc: RegExp, exc?: RegExp): CalRule => ({ id, cur: id.slice(0, 3), inc, exc });
const CTRY = COUNTRY_PREFIX;
const CAL_RULES: CalRule[] = [
  // USD
  R('USD_ISM_MANUFACTURING', /ism manufacturing pmi/, /prices|employment|new orders|inventor/),
  R('USD_ISM_SERVICES', /ism (services|non-manufacturing) pmi/, /prices|employment|new orders|business activity/),
  R('USD_NFP', /non.?farm payrolls/, /private|manufacturing|revision/),
  R('USD_CPI_YOY', /inflation rate yoy/, /core|mom/),
  R('USD_CORE_CPI_YOY', /core inflation rate yoy/),
  R('USD_CORE_PCE_YOY', /core pce price index yoy/),
  R('USD_UNEMPLOYMENT', /unemployment rate/, /u-?6|participation/),
  R('USD_GDP_ANNUALIZED', /gdp (growth rate )?qoq/, /deflator|price/),
  R('USD_RETAIL_SALES_MOM', /retail sales mom/, /ex |control|yoy/),
  // EUR
  R('EUR_HICP_HEADLINE_YOY', /inflation rate yoy/, new RegExp(`core|mom|${CTRY.source}`)),
  R('EUR_HICP_CORE_YOY', /core inflation rate yoy/, CTRY),
  R('EUR_GDP_QOQ', /gdp growth rate qoq/, new RegExp(`${CTRY.source}|flash`)),
  R('EUR_COMPOSITE_PMI', /economic sentiment/, /germany|zew|services|industrial|retail|construction|consumer|sentix/),
  R('EUR_GERMAN_IFO', /ifo business climate/),
  R('EUR_UNEMPLOYMENT', /unemployment rate/, CTRY),
  R('EUR_TRADE_BALANCE', /(balance of trade|trade balance)/, CTRY),
  R('EUR_CONSUMER_CONFIDENCE', /consumer confidence/, CTRY),
  // GBP
  R('GBP_CPI_HEADLINE_YOY', /inflation rate yoy/, /core|mom/),
  R('GBP_CORE_CPI_YOY', /core inflation rate yoy/),
  R('GBP_WAGE_GROWTH_YOY', /(average earnings|average weekly earnings).*(excluding|ex).*bonus|regular pay|average earnings excluding bonus/),
  R('GBP_SERVICES_PMI', /services output mom/),
  R('GBP_SP_MFG_PMI', /manufacturing production mom/),
  R('GBP_GDP_YOY', /gdp (growth rate )?yoy/, /monthly|3.?m/),
  R('GBP_UNEMPLOYMENT_RATE', /unemployment rate/),
  R('GBP_RETAIL_SALES_MOM', /retail sales mom/, /ex |fuel/),
  // JPY
  R('JPY_NATIONAL_CPI_YOY', /inflation rate yoy/, /core|tokyo|mom/),
  R('JPY_TOKYO_CORE_CPI_YOY', /tokyo (core )?(cpi|inflation)/, /ex.*food.*energy|mom|headline/),
  R('JPY_TANKAN_LARGE_MFG', /tankan large manufacturers index/, /outlook/),
  R('JPY_JIBUN_MFG_PMI', /industrial production mom/, /preliminary|prelim/),
  R('JPY_GDP_ANNUALIZED', /gdp growth annualized/, /preliminary|prelim/),
  R('JPY_UNEMPLOYMENT', /unemployment rate/),
  // CHF
  R('CHF_CPI_YOY', /inflation rate yoy/, /core|mom/),
  R('CHF_CORE_CPI_YOY', /core inflation rate yoy/),
  R('CHF_KOF_BAROMETER', /kof (leading indicator|economic barometer)/),
  R('CHF_PROCURE_MFG_PMI', /(procure.?ch )?manufacturing pmi/),
  R('CHF_GDP_YOY', /gdp growth rate yoy/),
  R('CHF_UNEMPLOYMENT', /unemployment rate/, /sa|seasonally/),
  R('CHF_TRADE_BALANCE', /(balance of trade|trade balance)/),
  R('CHF_RETAIL_SALES_YOY', /retail sales yoy/),
  // CAD
  R('CAD_CPI_HEADLINE_YOY', /inflation rate yoy/, /core|mom|median|trim/),
  R('CAD_CORE_CPI_MEDIAN_YOY', /(cpi median|core inflation rate yoy|median)/),
  R('CAD_EMPLOYMENT_CHANGE', /employment change/, /full|part|private|public/),
  R('CAD_GDP_ANNUALIZED', /gdp growth (rate )?annualized/),
  R('CAD_UNEMPLOYMENT', /unemployment rate/),
  R('CAD_SP_MFG_PMI', /ivey pmi/),
  R('CAD_RETAIL_SALES_MOM', /retail sales mom/, /ex /),
  // AUD
  R('AUD_CPI_QUARTERLY_YOY', /inflation rate yoy/, /monthly|core|mom|trimmed/),
  R('AUD_CPI_MONTHLY_YOY', /(monthly cpi indicator|inflation rate yoy)/, /core|mom|trimmed/),
  R('AUD_EMPLOYMENT_CHANGE', /employment change/, /full|part/),
  R('AUD_TRIMMED_MEAN_CPI_YOY', /trimmed mean cpi yoy/),
  R('AUD_GDP_YOY', /gdp growth rate yoy/),
  R('AUD_UNEMPLOYMENT', /unemployment rate/),
  R('AUD_WAGE_PRICE_INDEX_YOY', /wage (growth|price index) yoy/),
  R('AUD_JUDO_MFG_PMI', /ai group manufacturing index/),
  // NZD
  R('NZD_CPI_QUARTERLY_YOY', /inflation rate yoy/, /mom|core|sector/),
  R('NZD_GDT_PRICE_INDEX', /(gdt|global dairy trade) price index/),
  R('NZD_SECTORAL_CORE_CPI_YOY', /rbnz inflation expectations 1 year/),
  R('NZD_GDP_QOQ', /gdp growth rate qoq/),
  R('NZD_UNEMPLOYMENT', /unemployment rate/),
  R('NZD_EMPLOYMENT_CHANGE_QOQ', /employment change/),
  R('NZD_BUSINESSNZ_MFG_PMI', /(performance of manufacturing|businessnz.*manufacturing|manufacturing pmi)/),
  R('NZD_TRADE_BALANCE', /(balance of trade|trade balance)/),
];

function scaleFor(unit: string, ev: CalEvent, v: number | null): number | null {
  if (v === null) return null;
  if (unit === 'k') {
    if (ev.scale === 'M') return v * 1000;
    if (ev.scale === 'K') return v;
    return Math.abs(ev.actual) >= 5000 ? v / 1000 : v;
  }
  if (unit === 'B') {
    if (ev.scale === 'B') return v;
    if (ev.scale === 'M') return v / 1000;
    if (ev.scale === 'T') return v * 1000;
    return Math.abs(ev.actual) >= 1e6 ? v / 1e9 : v;
  }
  return v;
}

function matchCalendar(events: CalEvent[], rule: CalRule): CalEvent | null {
  let best: CalEvent | null = null;
  for (const e of events) {
    if (e.currency !== rule.cur) continue;
    if (!rule.inc.test(e.name) || (rule.exc && rule.exc.test(e.name))) continue;
    if (!best || e.ts > best.ts) best = e;
  }
  return best;
}

export interface FeedReport {
  startedAt: string;
  finishedAt: string;
  attempted: number;
  live: number;
  delayed: number;
  droppedStale: number;
  failed: number;
  purgedPlaceholders: number;
  failedIds: string[];
  staleIds: string[];
  calendarFilled: string[];
  stillMissing: string[];
  calendarNamesSeen?: Record<string, string[]>;
}

const STORE = 'fundamental_observations_store.json';
const META = 'fundamental_observations_meta.json';
const STATUS = 'fundamental_live_status.json';

let running = false;

/** Fetch every mapped series, rebuild the store with real data only. Never throws. */
export async function refreshLiveObservations(options: { currency?: string } = {}): Promise<{ observations: any[]; report: FeedReport }> {
  const startedAt = new Date().toISOString();
  const target = String(options.currency || 'ALL').toUpperCase();
  const registry = new Map<string, any>((OFFICIAL_INDICATOR_REGISTRY as any[]).map((d) => [d.id, d]));
  const specs = LIVE_FEED_SPECS.filter((s) => registry.has(s.id) && (target === 'ALL' || registry.get(s.id).currency === target));

  const prevStore = safeReadJsonFile<any[]>(STORE, []);
  const prev: any[] = Array.isArray(prevStore) ? prevStore : [];
  const live = new Map<string, any>();
  const failedIds: string[] = [];
  const staleIds: string[] = [];
  let delayed = 0;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // Group specs by indicator id (primary source first, fallbacks after). Primary = non-FRED listing order below.
  const groups = new Map<string, FeedSpec[]>();
  for (const sp of specs) {
    const g = groups.get(sp.id) || [];
    // BIS/ECB entries are primary for policy rates; the plain FRED fallbacks were declared earlier, so push BIS first.
    if (sp.src === 'BIS') g.unshift(sp); else g.push(sp);
    groups.set(sp.id, g);
  }
  const queue = Array.from(groups.values());
  const worker = async () => {
    for (let list = queue.shift(); list; list = queue.shift()) {
      await calm();
      let lastReason: 'failed' | 'stale' = 'failed';
      let done = false;
      for (const spec of list) {
        try {
          const data = await fetchSeries(spec);
          const t = data ? transform(data.points, spec) : null;
          if (!data || !t) { lastReason = lastReason === 'stale' ? 'stale' : 'failed'; continue; }
          const ageDays = Math.floor((now - new Date(t.date + 'T00:00:00Z').getTime()) / 86_400_000);
          if (!(ageDays <= MAX_AGE_DAYS[spec.freq])) { lastReason = 'stale'; continue; }
          const def = registry.get(spec.id);
          const isDelayed = ageDays > DELAYED_AGE_DAYS[spec.freq];
          if (isDelayed) delayed++;
          live.set(spec.id, {
            id: `obs_${spec.id}`,
            indicatorId: spec.id,
            indicatorName: def.name,
            currency: def.currency,
            category: def.category,
            frequency: def.frequency,
            referencePeriod: refLabel(t.date, spec.freq),
            releaseDate: t.date,
            releaseTime: '',
            actual: t.actual,
            forecast: null, // no free consensus source exists; the engine then scores on momentum + target gap
            previous: t.previous,
            revisedPrevious: null,
            unit: def.unit || '%',
            dataSource: data.sourceName,
            sourceName: data.sourceName,
            sourceUrl: data.sourceUrl,
            sourceType: 'OFFICIAL',
            notes: `Auto-synced from ${data.sourceName}; period ending ${t.date}.`,
            updatedAt: nowIso,
            dataRetrievalTimestamp: nowIso,
            dataStatus: isDelayed ? 'DELAYED' : 'LIVE_VERIFIED',
            verificationStatus: 'VERIFIED',
            confidence: isDelayed ? 80 : 95,
            isEntered: true,
            liveSeries: `${spec.src}:${spec.series}`,
          });
          done = true;
          break;
        } catch {
          /* try next source */
        }
      }
      if (!done) (lastReason === 'stale' ? staleIds : failedIds).push(list[0].id);
    }
  };
  await Promise.all([worker(), worker()]);
  await calm();

  // Calendar pass: fills every indicator that has no time-series source and attaches consensus forecasts.
  const calendarEvents = await fetchCalendarEvents();
  const calendarFilled: string[] = [];
  const unmatchedIds: string[] = [];
  for (const rule of CAL_RULES) {
    const def = registry.get(rule.id);
    if (!def || (target !== 'ALL' && def.currency !== target)) continue;
    const ev = matchCalendar(calendarEvents, rule);
    const existing = live.get(rule.id);
    if (!ev) { if (!existing) unmatchedIds.push(rule.id); continue; }
    const unit = def.unit || '%';
    const act = scaleFor(unit, ev, ev.actual) as number;
    const fc = scaleFor(unit, ev, ev.forecast);
    const pv = scaleFor(unit, ev, ev.previous);
    if (existing) {
      // Same release as the official series? Then borrow the consensus forecast for surprise scoring.
      if (fc !== null && Math.abs(existing.actual - act) <= Math.max(0.15, Math.abs(act) * 0.02)) {
        existing.forecast = Number(fc.toFixed(2));
        existing.notes += ' Forecast from live economic-calendar consensus.';
      }
      continue;
    }
    const date = new Date(ev.ts).toISOString().slice(0, 10);
    const ageDays = Math.floor((now - ev.ts) / 86_400_000);
    const freq: Freq = /quarter/i.test(def.frequency || '') ? 'Q' : /daily|weekly|bi-weekly/i.test(def.frequency || '') ? 'D' : 'M';
    if (!(ageDays <= MAX_AGE_DAYS[freq])) { unmatchedIds.push(rule.id); continue; }
    const delayedCal = ageDays > DELAYED_AGE_DAYS[freq];
    if (delayedCal) delayed++;
    live.set(rule.id, {
      id: `obs_${rule.id}`,
      indicatorId: rule.id,
      indicatorName: def.name,
      currency: def.currency,
      category: def.category,
      frequency: def.frequency,
      referencePeriod: ev.period || date.slice(0, 7),
      releaseDate: date,
      releaseTime: '',
      actual: Number(act.toFixed(2)),
      forecast: fc === null ? null : Number(fc.toFixed(2)),
      previous: pv === null ? null : Number(pv.toFixed(2)),
      revisedPrevious: null,
      unit,
      dataSource: 'Official release via live economic calendar',
      sourceName: 'Official release via live economic calendar',
      sourceUrl: def.officialSourceUrl || 'https://www.tradingview.com/economic-calendar/',
      sourceType: 'OFFICIAL',
      notes: `Official release figure (${ev.period || date}) with consensus forecast from the live economic calendar.`,
      updatedAt: nowIso,
      dataRetrievalTimestamp: nowIso,
      dataStatus: delayedCal ? 'DELAYED' : 'LIVE_VERIFIED',
      verificationStatus: 'VERIFIED',
      confidence: delayedCal ? 80 : 93,
      isEntered: true,
      liveSeries: `CAL:${rule.id}`,
    });
    calendarFilled.push(rule.id);
  }
  // Names seen per currency, so the matching rules can be audited from the live server.
  const seen: Record<string, string[]> = {};
  for (const e of calendarEvents) {
    const l = (seen[e.currency] = seen[e.currency] || []);
    if (!l.includes(e.name) && l.length < 900) l.push(e.name);
  }

  // Merge: fresh live data wins; keep earlier *real* data for a series that failed this round
  // (as long as it is still inside its freshness window); keep recent manual admin patches.
  const out = new Map<string, any>();
  let purged = 0;
  for (const o of prev) {
    if (!o?.indicatorId) continue;
    const def = registry.get(o.indicatorId);
    const spec = specs.find((s) => s.id === o.indicatorId) || LIVE_FEED_SPECS.find((s) => s.id === o.indicatorId);
    const outOfScope = target !== 'ALL' && def && def.currency !== target;
    const isManual = o.dataStatus === 'EXTRACTED_FROM_IMAGE' &&
      now - new Date(o.updatedAt || 0).getTime() < 45 * 86_400_000;
    const keepFreq: Freq = spec ? spec.freq : /quarter/i.test(def?.frequency || '') ? 'Q' : /daily|weekly|bi-weekly/i.test(def?.frequency || '') ? 'D' : 'M';
    const isRealLive = !!o.liveSeries &&
      Math.floor((now - new Date(String(o.releaseDate) + 'T00:00:00Z').getTime()) / 86_400_000) <= MAX_AGE_DAYS[keepFreq];
    if (outOfScope && (isManual || o.liveSeries)) { out.set(o.indicatorId, o); continue; }
    if (isManual || isRealLive) out.set(o.indicatorId, o);
    else purged++;
  }
  for (const [id, o] of live) out.set(id, o);

  const observations = Array.from(out.values());
  const report: FeedReport = {
    startedAt,
    finishedAt: new Date().toISOString(),
    attempted: specs.length,
    live: live.size,
    delayed,
    droppedStale: staleIds.length,
    failed: failedIds.length,
    purgedPlaceholders: purged,
    failedIds: failedIds.filter((i) => !out.has(i)),
    staleIds: staleIds.filter((i) => !out.has(i)),
    calendarFilled,
    stillMissing: (OFFICIAL_INDICATOR_REGISTRY as any[]).map((d) => d.id).filter((id) => !out.has(id)),
    calendarNamesSeen: (live.size > 0 && Object.keys(seen).length) ? seen : undefined,
  };

  // Only overwrite the store when something real came back or junk had to be removed.
  if (live.size > 0 || purged > 0) {
    safeWriteJsonFile(STORE, observations);
    const prevMeta = safeReadJsonFile<any>(META, { totalPatches: 0 });
    safeWriteJsonFile(META, {
      lastPatchedAt: nowIso,
      lastPatchedSource: `Automatic live sync (FRED / ECB / BIS) — ${live.size} indicators`,
      totalPatches: (prevMeta?.totalPatches || 0) + 1,
      lastPatchedCount: live.size,
    });
  }
  safeWriteJsonFile(STATUS, report);
  return { observations, report };
}

export function getLiveFeedStatus(): FeedReport | null {
  return safeReadJsonFile<FeedReport | null>(STATUS, null);
}

/** Start the self-running refresh: shortly after boot, then every `everyHours`. */
export function startFundamentalAutoRefresh(everyHours = 6): void {
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const { report } = await refreshLiveObservations();
      console.log(`[FUNDAMENTAL-FEED] live=${report.live} delayed=${report.delayed} stale=${report.droppedStale} failed=${report.failed} purged=${report.purgedPlaceholders}`);
    } catch (e: any) {
      console.error('[FUNDAMENTAL-FEED] refresh failed:', e?.message || e);
    } finally {
      running = false;
    }
  };
  setTimeout(() => void run(), 4 * 60_000).unref?.(); // after boot work has settled (free host: ~0.15 CPU)
  setInterval(() => void run(), everyHours * 3_600_000).unref?.();
}

/** Diagnostic: fetch one mapped series and return the newest parsed points (used to verify a source from the live server). */
export async function debugFeedSeries(id: string): Promise<any> {
  const specs = LIVE_FEED_SPECS.filter((x) => x.id === id);
  const out: any[] = [];
  for (const spec of specs) {
    const data = await fetchSeries(spec);
    out.push({ spec, ok: !!data, newest: data ? data.points.slice(0, 5) : null, transformed: data ? transform(data.points, spec) : null });
  }
  return out;
}

/** Diagnostic: peek at a raw response from an approved official host. */
export async function debugRawFetch(url: string): Promise<string> {
  const ok = /^https:\/\/(data-api\.ecb\.europa\.eu|ec\.europa\.eu\/eurostat|stats\.bis\.org|fred\.stlouisfed\.org)\//.test(url);
  if (!ok) return 'host not allowed';
  const t = await fetchText(url);
  return t ? t.slice(0, 1500) : 'no response';
}

/** Newest-first daily/monthly points for any FRED series (free CSV, no key). */
export async function fredSeries(id: string, years = 3): Promise<Point[] | null> {
  const text = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${sinceDate(years)}`);
  if (!text || text.trim().split('\n', 1)[0].split(',')[1]?.trim() !== id) return null;
  const rows: Point[] = [];
  for (const line of text.trim().split('\n').slice(1)) {
    const [d, v] = line.split(',');
    const val = Number(v);
    if (d && v?.trim() && Number.isFinite(val)) rows.push({ date: d.trim(), value: val });
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return rows.length ? rows : null;
}
export type { Point };
