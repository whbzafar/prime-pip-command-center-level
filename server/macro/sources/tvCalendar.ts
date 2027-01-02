/**
 * TradingView public economic-calendar JSON (no key, no login).
 * This is the live engine for every currency's macro data: each release
 * (NFP, CPI, PMI, rate decisions...) arrives with actual / forecast / previous
 * as soon as TradingView publishes it.
 */
import fs from 'fs';
import path from 'path';
import { fetchJson, fetchText, markFailure, markSuccess, registerSource, toNum } from './http.js';

export const TV_SOURCE_ID = 'tradingview_calendar';
registerSource(
  TV_SOURCE_ID,
  'TradingView Economic Calendar',
  'https://www.tradingview.com/economic-calendar/',
  'Actual / forecast / previous for every scheduled release. Refreshed every 60s around releases.'
);

/** Countries pulled from the calendar. DE adds Ifo/ZEW for EUR; CN drives metals/AUD/NZD. */
export const TV_COUNTRY_CODES = ['US', 'EU', 'DE', 'GB', 'JP', 'CA', 'AU', 'NZ', 'CH', 'CN'];

export interface TvEvent {
  id: string;
  title: string;
  indicator: string;
  /** Normalized TITLE key used for matching (lowercase, release-stage suffixes removed). TradingView
   *  titles follow Trading Economics naming ("Non Farm Payrolls", "Inflation Rate YoY"). */
  key: string;
  /** Normalized `indicator` field (Reuters-style codes such as "CPI YY, NSA") — secondary match key. */
  indicatorKey: string;
  country: string;
  currency: string;
  timestamp: number;
  iso: string;
  period: string | null;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  unit: string;
  scale: string;
  importance: number;
  source: string;
  sourceUrl: string;
  ticker: string | null;
}

const STAGE_SUFFIX =
  /\s+(prel(im(inary)?)?|flash|final|adv(ance)?|2nd est(imate)?|3rd est(imate)?|second estimate|third estimate|rev(ised)?|s\.a\.?|n\.s\.a\.?)$/i;

export function normalizeKey(s: string): string {
  let k = String(s || '').replace(/\*/g, '').trim().replace(/\s+/g, ' ');
  // strip release stage suffixes repeatedly ("GDP Growth Rate QoQ 2nd Est" -> "GDP Growth Rate QoQ")
  for (let i = 0; i < 3; i++) k = k.replace(STAGE_SUFFIX, '');
  return k.toLowerCase();
}

/** The public feed carries no unit field; percentages are recognisable from the title. */
export function inferUnit(title: string): string {
  const t = title.toLowerCase();
  if (/\b(index|pmi|confidence|sentiment|climate|count|stocks|change|payrolls|claims|openings|balance|starts|permits|sales|reserves)\b/.test(t) && !/\b(yoy|mom|qoq)\b/.test(t)) return '';
  if (/\b(yoy|mom|qoq|rate|inflation|growth|earnings|wages|annualized)\b/.test(t)) return '%';
  return '';
}

export function parseTvEvent(raw: any): TvEvent | null {
  const ts = raw?.date ? new Date(raw.date).getTime() : NaN;
  if (!Number.isFinite(ts)) return null;
  const title = String(raw?.title ?? '').trim();
  if (!title) return null;
  const indicator = String(raw?.indicator ?? title).trim();
  const country = String(raw?.country ?? '').toUpperCase().trim();
  return {
    id: String(raw?.id ?? `${country}-${title}-${ts}`),
    title,
    indicator,
    key: normalizeKey(title),
    indicatorKey: normalizeKey(indicator),
    country,
    currency: String(raw?.currency ?? '').toUpperCase().trim(),
    timestamp: ts,
    iso: new Date(ts).toISOString(),
    period: raw?.period ? String(raw.period) : null,
    actual: toNum(raw?.actual),
    forecast: toNum(raw?.forecast ?? raw?.estimate),
    previous: toNum(raw?.previous),
    unit: raw?.unit ? String(raw.unit).trim() : inferUnit(title),
    scale: raw?.scale ? String(raw.scale).trim() : '',
    importance: Number.isFinite(Number(raw?.importance)) ? Number(raw.importance) : 0,
    source: raw?.source ? String(raw.source) : 'TradingView',
    sourceUrl: raw?.source_url ? String(raw.source_url) : 'https://www.tradingview.com/economic-calendar/',
    ticker: raw?.ticker ? String(raw.ticker) : null,
  };
}

async function fetchRangeOnce(from: Date, to: Date): Promise<TvEvent[]> {
  const url =
    `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(from.toISOString())}` +
    `&to=${encodeURIComponent(to.toISOString())}&countries=${TV_COUNTRY_CODES.join(',')}`;
  const payload = await fetchJson<any>(url, {
    timeoutMs: 15_000,
    headers: { Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
  });
  const rows: any[] = Array.isArray(payload?.result) ? payload.result : Array.isArray(payload) ? payload : [];
  return rows.map(parseTvEvent).filter((e): e is TvEvent => e !== null);
}

/**
 * The TradingView endpoint returns AT MOST ~2000 rows per call, oldest first, and silently drops the rest.
 * With 10 countries that is only ~55 days, so a long window loses its NEWEST releases (this once hid the latest
 * NZ CPI / labour prints and many others). Any response near the cap is therefore split in half and re-fetched.
 */
const ROW_CAP = 1800;
export async function fetchRange(from: Date, to: Date, depth = 0): Promise<TvEvent[]> {
  const rows = await fetchRangeOnce(from, to);
  const span = to.getTime() - from.getTime();
  if (rows.length < ROW_CAP || depth >= 5 || span < 2 * 86_400_000) return rows;
  const mid = new Date(from.getTime() + span / 2);
  const [a, b] = await Promise.all([fetchRange(from, mid, depth + 1), fetchRange(new Date(mid.getTime() - 1), to, depth + 1)]);
  return [...a, ...b];
}

/** In-memory event store keyed by id: history window + live updates merge into it. */
const store = new Map<string, TvEvent>();
let lastHistoryLoad = 0;
let lastLiveLoad = 0;
// Checking an unchanged snapshot does not confirm recent releases.
export const calendarLiveAt = () => lastLiveLoad;

const SERVERLESS = !!(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
// Long-running servers keep >1 year; serverless keeps ~8 months (still ≥2 prints of every quarterly
// release and every central-bank meeting) so a cold start finishes within the request budget.
const HISTORY_DAYS = SERVERLESS ? 240 : 400;
const HISTORY_TTL = 6 * 60 * 60 * 1000;

/** Counts real changes. A refresh that brings the same numbers again must not make the scoring search everything anew. */
let version = 0;
const same = (a: TvEvent, b: TvEvent) => { const x = a as any, y = b as any; for (const k in y) if (x[k] !== y[k]) return false; for (const k in x) if (!(k in y)) return false; return true; };
function merge(events: TvEvent[]): void {
  for (const e of events) { const old = store.get(e.id); if (old && same(old, e)) continue; store.set(e.id, e); version++; }
}

/**
 * Load / refresh calendar data.
 * - full history (400 days, chunked) every 6 hours
 * - "live" window (−3d … +10d) on every call that is allowed by `minLiveIntervalMs`
 */
/** Never let one stuck download hold the calendar job (and with it every fundamentals score) forever. */
function withDeadline<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${what} timed out after ${Math.round(ms / 1000)}s`)), ms))]);
}

const CAL_SNAPSHOT_URL = process.env.PPFX_CAL_SNAPSHOT_URL
  || 'https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/calendar-data/calendar.json';
let lastSnapshotLoad = 0;
let lastTopUpTry = 0;

/**
 * One small download of the release history that a scheduled GitHub Action collected (see
 * .github/workflows/calendar-data.yml). It makes a restart on a small free server instant instead of
 * re-downloading ~17 big windows from TradingView.
 */

/**
 * Pull the objects out of a `{"events":[{...},...]}` document in slices of ~120k characters, handing the event loop a
 * turn between slices. The release history is ~7 MB; parsing it in one go blocked the throttled free host (~0.15 CPU)
 * for 10+ s, longer than Render's 5 s health-check timeout, which restarted the server in a loop.
 */
async function parseEventsChunked(text: string): Promise<any[]> {
  const key = text.indexOf('"events"');
  const open = key < 0 ? -1 : text.indexOf('[', key);
  if (open < 0) { const j = JSON.parse(text); return Array.isArray(j?.events) ? j.events : []; }
  const out: any[] = [];
  let depth = 0, inStr = false, esc = false, start = -1, sliceEnd = open + 120_000;
  for (let i = open + 1; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inStr) { if (esc) esc = false; else if (c === 92) esc = true; else if (c === 34) inStr = false; }
    else if (c === 34) inStr = true;
    else if (c === 123) { if (depth++ === 0) start = i; }
    else if (c === 125) { if (--depth === 0 && start >= 0) { try { out.push(JSON.parse(text.slice(start, i + 1))); } catch { /* skip a damaged row */ } start = -1; } }
    else if (c === 93 && depth === 0) break;
    if (i >= sliceEnd) { await new Promise<void>((r) => setImmediate(r)); sliceEnd = i + 120_000; }
  }
  return out;
}

/** The newest snapshot is also baked into every deploy (data/calendar_seed.json), so a slow download never leaves a restart empty. */
export function loadCalendarSeed(): number {
  for (const p of [path.join(process.cwd(), 'data', 'calendar_seed.json'), path.join(process.cwd(), 'dist', 'calendar_seed.json')]) {
    try {
      if (!fs.existsSync(p)) continue;
      const j = JSON.parse(fs.readFileSync(p, 'utf8'));
      const evs = (Array.isArray(j?.events) ? j.events : []).filter((e: any) => e && typeof e.id === 'string' && Number.isFinite(e.timestamp) && typeof e.key === 'string') as TvEvent[];
      if (evs.length < 500) continue;
      merge(evs);
      return evs.length;
    } catch { /* try next */ }
  }
  return 0;
}


export async function loadCalendarSeedAsync(): Promise<number> {
  for (const p of [path.join(process.cwd(), 'data', 'calendar_seed.json'), path.join(process.cwd(), 'dist', 'calendar_seed.json')]) {
    try {
      const text = await fs.promises.readFile(p, 'utf8').catch(() => '');
      if (!text) continue;
      const rows = await parseEventsChunked(text);
      const evs = rows.filter((e: any) => e && typeof e.id === 'string' && Number.isFinite(e.timestamp) && typeof e.key === 'string') as TvEvent[];
      if (evs.length < 500) continue;
      for (let i = 0; i < evs.length; i += 2000) { merge(evs.slice(i, i + 2000)); await new Promise<void>((r) => setImmediate(r)); }
      return evs.length;
    } catch { /* try next */ }
  }
  return 0;
}

/** What the last snapshot was. It is 7 MB and changes every few hours: ask first, and only download a new one. */
let snapshotTag = '';
async function newestTag(): Promise<string> {
  try { const r = await fetch(CAL_SNAPSHOT_URL, { method: 'HEAD', signal: AbortSignal.timeout(12_000) }); return r.ok ? r.headers.get('etag') || '' : ''; } catch { return ''; }
}
export async function loadCalendarSnapshot(): Promise<number> {
  const tag = await newestTag();
  if (tag && tag === snapshotTag && store.size > 0) { lastSnapshotLoad = Date.now(); return store.size; }
  const text = await withDeadline(fetchText(CAL_SNAPSHOT_URL, { timeoutMs: 40_000, retries: 1 }), 75_000, 'calendar snapshot');
  const rows: any[] = await parseEventsChunked(text);
  const evs = rows.filter((e) => e && typeof e.id === 'string' && Number.isFinite(e.timestamp) && typeof e.key === 'string') as TvEvent[];
  if (evs.length < 500) throw new Error('Calendar snapshot is empty or malformed');
  for (let i = 0; i < evs.length; i += 2000) { merge(evs.slice(i, i + 2000)); await new Promise<void>((r) => setImmediate(r)); }
  lastSnapshotLoad = Date.now(); snapshotTag = tag;
  return evs.length;
}

export async function refreshCalendar(opts: { force?: boolean; minLiveIntervalMs?: number } = {}): Promise<void> {
  const now = Date.now();
  const tasks: Promise<void>[] = [];

  if (opts.force || now - lastHistoryLoad > HISTORY_TTL || store.size === 0) {
    tasks.push(
      withDeadline((async () => {
        // 1) the pre-collected history (fast, one request). Refreshed hourly so new prints land quickly.
        if (store.size === 0 || now - lastSnapshotLoad > 60 * 60_000) {
          try { await loadCalendarSnapshot(); lastHistoryLoad = Date.now(); if (store.size > 0 && !opts.force) return; }
          catch (e: any) { console.warn('[Calendar] snapshot unavailable:', e?.message || e); if (store.size === 0) { const n = await loadCalendarSeedAsync(); if (n) { console.warn(`[Calendar] using the ${n}-event seed shipped with this deploy`); lastHistoryLoad = Date.now(); return; } } }
        }
        if (store.size > 0 && !opts.force && now - lastHistoryLoad <= HISTORY_TTL) return;
        // 2) otherwise download the history window by window from TradingView.
        const chunkDays = 24; // ≈ 840 rows for 10 countries — safely below the API's 2000-row cap
        const ranges: Array<[Date, Date]> = [];
        for (let back = HISTORY_DAYS; back > 0; back -= chunkDays) {
          ranges.push([new Date(now - back * 86_400_000), new Date(Math.min(now - (back - chunkDays) * 86_400_000, now))]);
        }
        const results = await Promise.allSettled(ranges.map(([f, t]) => withDeadline(fetchRange(f, t), 60_000, 'calendar window')));
        let okChunks = 0;
        for (const r of results) if (r.status === 'fulfilled') { merge(r.value); okChunks++; }
        if (okChunks === 0) throw (results[0] as PromiseRejectedResult).reason;
        lastHistoryLoad = Date.now();
      })(), 170_000, 'calendar history')
    );
  }

  // Self-healing top-up: if the start-up snapshot download failed (it times out now and then on the small host) the
  // history can have a hole between its partial TradingView fill and the live window. Retry the snapshot every
  // 20 minutes, independently of the 6-hour history cycle; merging is idempotent. If the snapshot stays unreachable,
  // fill the most recent 75 days straight from TradingView (auto-split by fetchRange) so no release goes missing.
  if (!tasks.length && now - lastSnapshotLoad > 20 * 60_000 && now - lastTopUpTry > 20 * 60_000) {
    lastTopUpTry = now;
    tasks.push((async () => {
      try { await loadCalendarSnapshot(); return; }
      catch (e: any) { console.warn('[Calendar] snapshot top-up failed, filling recent window from TradingView:', e?.message || e); }
      merge(await withDeadline(fetchRange(new Date(now - 75 * 86_400_000), new Date(now + 10 * 86_400_000)), 90_000, 'calendar recent window'));
      lastSnapshotLoad = Date.now() - 10 * 60_000; // try the snapshot again in ~10 minutes
    })());
  }

  const minLive = opts.minLiveIntervalMs ?? 55_000;
  if (opts.force || now - lastLiveLoad > minLive) {
    tasks.push(
      (async () => {
        const recent = await withDeadline(fetchRange(new Date(now - 3 * 86_400_000), new Date(now + 10 * 86_400_000)), 60_000, 'live calendar');
        if (!recent.length) throw Error('Empty live calendar');
        merge(recent);
        lastLiveLoad = Date.now();
      })()
    );
  }

  if (tasks.length === 0) return;
  // Each part reports on its own, so a failing live window cannot hide a good history (and vice versa).
  const settled = await Promise.allSettled(tasks);
  const failed = settled.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
  if (failed) markFailure(TV_SOURCE_ID, failed.reason);
  if (store.size > 0) markSuccess(TV_SOURCE_ID, store.size);
  else if (failed) throw failed.reason;
}

let supplemental: () => TvEvent[] = () => [];
export function setSupplementalProvider(fn: () => TvEvent[]): void { supplemental = fn; }

let listed: { version: number; extra: TvEvent[]; list: TvEvent[] } | null = null;
/** The same list object as long as nothing changed: everything found in it (see scoring.ts) can then be used again. */
export function getAllEvents(): TvEvent[] {
  const more = supplemental();
  if (listed && listed.version === version && listed.extra.length === more.length && listed.extra.every((e, i) => e === more[i])) return listed.list;
  const base = Array.from(store.values());
  // Supplemental (OECD) core-inflation prints only where the calendar carries none for that country.
  const have = new Set(base.filter((e) => /^core inflation rate yoy$|^core cpi yoy$/.test(e.key) && e.actual != null).map((e) => e.country));
  const list = base.concat(more.filter((e) => !have.has(e.country))).sort((a, b) => a.timestamp - b.timestamp);
  listed = { version, extra: more.slice(), list }; return list;
}

export function calendarLoaded(): boolean {
  return store.size > 0;
}

/** Is a tracked release scheduled within ±windowMin minutes? Used to tighten polling. */
export function isHotWindow(windowMin = 12): boolean {
  const now = Date.now();
  const w = windowMin * 60_000;
  for (const e of store.values()) {
    if (e.importance >= 0 && Math.abs(e.timestamp - now) <= w) return true;
  }
  return false;
}

/** Test hook. */
export function __setEventsForTest(events: TvEvent[]): void {
  store.clear(); version++;
  merge(events);
}
export const __mergeForTest = merge;

export const calendarLastFetch=()=>Math.max(lastLiveLoad,lastSnapshotLoad)
