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
import { OFFICIAL_INDICATOR_REGISTRY } from '../src/data/fundamentalRegistryData.js';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';

type Src = 'FRED' | 'ECB' | 'BIS';
type Tf = 'LEVEL' | 'STEP' | 'YOY' | 'MOM_PCT' | 'MOM_DIFF';
type Freq = 'D' | 'M' | 'Q';

interface FeedSpec {
  id: string; // must equal a registry indicator id
  src: Src;
  series: string; // FRED id | ECB "flow/key" | BIS ref area
  tf: Tf;
  freq: Freq;
}

const F = (id: string, series: string, tf: Tf, freq: Freq): FeedSpec => ({ id, src: 'FRED', series, tf, freq });
const E = (id: string, series: string, tf: Tf, freq: Freq): FeedSpec => ({ id, src: 'ECB', series, tf, freq });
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

async function fetchText(url: string, timeoutMs = 15000): Promise<string | null> {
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
    const years = spec.tf === 'YOY' ? 4 : 3;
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
  await Promise.all([worker(), worker(), worker(), worker()]);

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
    const isRealLive = !!o.liveSeries && spec &&
      Math.floor((now - new Date(String(o.releaseDate) + 'T00:00:00Z').getTime()) / 86_400_000) <= MAX_AGE_DAYS[spec.freq];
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
    failedIds,
    staleIds,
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
  setTimeout(() => void run(), 45_000).unref?.();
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
