var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server/history/historyService.ts
var historyService_exports = {};
__export(historyService_exports, {
  TF_LIST: () => TF_LIST,
  aggregate: () => aggregate2,
  clearHistoryCache: () => clearHistoryCache,
  dukaBefore: () => dukaBefore,
  dukaInception: () => dukaInception,
  dukaInstrumentExists: () => dukaInstrumentExists,
  dukaIsBlocked: () => dukaIsBlocked,
  dukaRange: () => dukaRange,
  fillGoldGaps: () => fillGoldGaps,
  listDukaInstruments: () => listDukaInstruments,
  yahooAny: () => yahooAny,
  yahooBefore: () => yahooBefore
});
function dukaInstrumentExists(id) {
  return !!meta[id];
}
function dukaInception(id, tf) {
  const m = meta[id];
  if (!m) return Date.now();
  const iso = tf === "m1" || tf === "m5" || tf === "m15" || tf === "m30" ? m.startDayForMinuteCandles : tf === "h1" || tf === "h4" ? m.startMonthForHourlyCandles : m.startYearForDailyCandles;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : Date.now();
}
function listDukaInstruments() {
  return Object.entries(meta).map(([id, m]) => ({
    id,
    name: m.name,
    description: m.description,
    minuteFrom: m.startDayForMinuteCandles?.slice(0, 10),
    dailyFrom: m.startYearForDailyCandles?.slice(0, 10)
  }));
}
function cacheGet(k, ttl) {
  const v = cache5.get(k);
  if (!v || Date.now() - v.at > ttl) return null;
  cache5.delete(k);
  cache5.set(k, v);
  return v.data;
}
function cacheSet(k, data2) {
  cache5.set(k, { at: Date.now(), data: data2 });
  while (cache5.size > 120) cache5.delete(cache5.keys().next().value);
}
function clean(rows) {
  const out = [];
  for (const r of rows || []) {
    const c = { timestamp: Number(r.timestamp), open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume ?? 0) };
    if (![c.timestamp, c.open, c.high, c.low, c.close].every(Number.isFinite)) continue;
    if (c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || c.high < c.low) continue;
    out.push(c);
  }
  out.sort((a, b) => a.timestamp - b.timestamp);
  return out.filter((c, i) => i === 0 || c.timestamp !== out[i - 1].timestamp);
}
function bucketStart(ts, tf) {
  const d = new Date(ts);
  if (tf === "mn1") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const day3 = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day3);
}
function aggregate2(daily, tf) {
  const out = [];
  for (const c of daily) {
    const b = bucketStart(c.timestamp, tf);
    const last2 = out[out.length - 1];
    if (last2 && last2.timestamp === b) {
      last2.high = Math.max(last2.high, c.high);
      last2.low = Math.min(last2.low, c.low);
      last2.close = c.close;
      last2.volume += c.volume;
    } else out.push({ timestamp: b, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume });
  }
  return out;
}
async function dukaRange(id, tf, from, to) {
  const native = tf === "w1" || tf === "mn1" ? "d1" : tf;
  const historic = to < Date.now() - 2 * DAY4;
  const key = `duka|${id}|${native}|${from}|${to}`;
  const hit = cacheGet(key, historic ? 24 * 36e5 : 2e4);
  if (hit) return hit;
  const rows = await (0, import_dukascopy_node.getHistoricalRates)({
    instrument: id,
    dates: { from: new Date(from), to: new Date(to) },
    timeframe: native,
    format: "json",
    priceType: "bid",
    volumes: true,
    ignoreFlats: true,
    batchSize: 12,
    pauseBetweenBatchesMs: 20,
    retryCount: 2,
    useCache: false,
    // Serverless-safe: never launch a headless browser for WAF recovery and never write a token
    // cache to disk (Vercel's filesystem is read-only). If Dukascopy challenges the server's IP,
    // the request fails fast and the Yahoo fallback answers instead.
    wafMode: "off",
    wafTokenCache: false
  });
  const data2 = clean(rows);
  cacheSet(key, data2);
  return data2;
}
async function dukaBefore(id, tf, before, count, budgetMs = 7e3) {
  if (dukaIsBlocked()) throw new Error("Dukascopy is refusing access right now (retrying in a few minutes)");
  try {
    return await dukaBeforeRaw(id, tf, before, count, budgetMs);
  } catch (e) {
    if (/\b(403|429|503)\b/.test(String(e?.message || e))) dukaBlockedUntil = Date.now() + 10 * 6e4;
    throw e;
  }
}
async function dukaBeforeRaw(id, tf, before, count, budgetMs) {
  if (!meta[id]) throw new Error(`Unknown Dukascopy instrument ${id}`);
  const native = tf === "w1" || tf === "mn1" ? "d1" : tf;
  const inception = dukaInception(id, native);
  const chunk = DUKA_CHUNK[tf];
  const started = Date.now();
  let to = Math.min(before - 1, Date.now());
  let acc = [];
  let reachedStart = false;
  let emptyStreak = 0;
  for (let i = 0; i < 40; i++) {
    const from = Math.max(inception, to - chunk);
    if (from >= to) {
      reachedStart = true;
      break;
    }
    const part = await dukaRange(id, native, from, to);
    acc = part.concat(acc);
    const have = tf === "w1" || tf === "mn1" ? aggregate2(acc, tf).length : acc.length;
    if (have >= count) break;
    if (from <= inception) {
      reachedStart = true;
      break;
    }
    emptyStreak = part.length ? 0 : emptyStreak + 1;
    if (emptyStreak >= (native === "d1" ? 4 : 12)) {
      reachedStart = true;
      break;
    }
    if (Date.now() - started > budgetMs) break;
    to = from - 1;
  }
  let candles = clean(acc).filter((c) => c.timestamp < before);
  if (tf === "w1" || tf === "mn1") candles = aggregate2(candles, tf);
  return { candles: candles.slice(-count), reachedStart };
}
async function yahooBefore(symbol, tf, before, count) {
  const interval = YAHOO_INTERVAL[tf];
  if (!interval) throw new Error("Yahoo history is used for daily, weekly and monthly bars only");
  const to = Math.min(before, Date.now() + DAY4);
  const from = Math.max(to - YAHOO_SPAN[tf], Date.UTC(1920, 0, 1));
  const historic = to < Date.now() - 2 * DAY4;
  const key = `yahoo|${symbol}|${tf}|${Math.floor(from / DAY4)}|${Math.floor(to / DAY4)}`;
  let data2 = cacheGet(key, historic ? 24 * 36e5 : 6e4);
  let firstTrade = null;
  if (!data2) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${Math.floor(from / 1e3)}&period2=${Math.floor(to / 1e3)}&interval=${interval}&includeAdjustedClose=false&events=`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, signal: AbortSignal.timeout(12e3) });
    if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
    const j = await res.json();
    const r = j?.chart?.result?.[0];
    if (!r) throw new Error(j?.chart?.error?.description || "No data");
    firstTrade = Number.isFinite(r?.meta?.firstTradeDate) ? r.meta.firstTradeDate * 1e3 : null;
    const ts = r.timestamp || [];
    const q = r.indicators?.quote?.[0] || {};
    data2 = clean(ts.map((t, i) => ({ timestamp: t * 1e3, open: q.open?.[i], high: q.high?.[i], low: q.low?.[i], close: q.close?.[i], volume: q.volume?.[i] ?? 0 })));
    cacheSet(key, data2);
  }
  const candles = data2.filter((c) => c.timestamp < before);
  const reachedStart = candles.length === 0 || firstTrade !== null && candles[0].timestamp <= firstTrade + 7 * DAY4 || candles.length < 3;
  return { candles: candles.slice(-Math.max(count, 1)), reachedStart, firstTrade };
}
async function yahooAny(symbol, tf, before, count) {
  if (YAHOO_INTERVAL[tf]) return yahooBefore(symbol, tf, before, count);
  const spec = YAHOO_INTRADAY[tf];
  if (!spec) return { candles: [], reachedStart: true };
  const earliest = Date.now() - spec.lookback;
  const to = Math.min(before, Date.now() + 6e4);
  const from = Math.max(earliest, to - spec.window);
  if (from >= to) return { candles: [], reachedStart: true };
  const key = `yahooi|${symbol}|${tf}|${Math.floor(from / 6e4)}|${Math.floor(to / 6e4)}`;
  let data2 = cacheGet(key, 3e4);
  if (!data2) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${Math.floor(from / 1e3)}&period2=${Math.floor(to / 1e3)}&interval=${spec.interval}&includePrePost=false&events=`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, signal: AbortSignal.timeout(12e3) });
    if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
    const j = await res.json();
    const r = j?.chart?.result?.[0];
    if (!r) throw new Error(j?.chart?.error?.description || "No data");
    const ts = r.timestamp || [];
    const q = r.indicators?.quote?.[0] || {};
    data2 = clean(ts.map((t, i) => ({ timestamp: t * 1e3, open: q.open?.[i], high: q.high?.[i], low: q.low?.[i], close: q.close?.[i], volume: q.volume?.[i] ?? 0 })));
    if (tf === "h4") {
      const out = [];
      for (const c of data2) {
        const b = Math.floor(c.timestamp / (4 * 36e5)) * 4 * 36e5;
        const last2 = out[out.length - 1];
        if (last2 && last2.timestamp === b) {
          last2.high = Math.max(last2.high, c.high);
          last2.low = Math.min(last2.low, c.low);
          last2.close = c.close;
          last2.volume += c.volume;
        } else out.push({ ...c, timestamp: b });
      }
      data2 = out;
    }
    cacheSet(key, data2);
  }
  const candles = data2.filter((c) => c.timestamp < before).slice(-count);
  return { candles, reachedStart: from <= earliest };
}
async function paxgKlines(tf, from, to) {
  const s = PAXG_INTERVAL[tf];
  if (!s) return [];
  const key = `paxg|${tf}|${Math.floor(from / s.ms)}|${Math.floor(to / s.ms)}`;
  const hit = cacheGet(key, 6e4);
  if (hit) return hit;
  const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=${s.i}&startTime=${Math.floor(from)}&endTime=${Math.floor(to)}&limit=1000`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8e3) });
  if (!res.ok) throw new Error(`PAXG HTTP ${res.status}`);
  const rows = await res.json();
  const out = clean(rows.map((k) => ({ timestamp: Number(k[0]), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]), volume: 0 })));
  cacheSet(key, out);
  return out;
}
async function fillGoldGaps(candles, tf) {
  const s = PAXG_INTERVAL[tf];
  if (!s || candles.length < 3) return candles;
  const added = [];
  let used = 0;
  for (let k = candles.length - 1; k > 0 && used < 4; k--) {
    const a = candles[k - 1], b = candles[k];
    const gap = b.timestamp - a.timestamp;
    if (gap <= s.ms * 2.5 || gap / s.ms > 900 || spansWeekend(a.timestamp, b.timestamp)) continue;
    used++;
    try {
      const ks = await paxgKlines(tf, a.timestamp, b.timestamp);
      const pa = ks.find((x) => x.timestamp === a.timestamp), pb = ks.find((x) => x.timestamp === b.timestamp);
      if (!pa || !pb) continue;
      const o0 = a.close - pa.close, o1 = b.open - pb.open;
      const span = b.timestamp - a.timestamp;
      for (const x of ks) {
        if (x.timestamp <= a.timestamp || x.timestamp >= b.timestamp) continue;
        const o = o0 + (o1 - o0) * ((x.timestamp - a.timestamp) / span);
        added.push({ ...x, open: x.open + o, high: x.high + o, low: x.low + o, close: x.close + o });
      }
    } catch {
    }
  }
  return added.length ? candles.concat(added).sort((p, q) => p.timestamp - q.timestamp) : candles;
}
var import_dukascopy_node, DAY4, TF_MS, DUKA_CHUNK, meta, cache5, clearHistoryCache, dukaBlockedUntil, dukaIsBlocked, YAHOO_INTERVAL, YAHOO_SPAN, TF_LIST, YAHOO_INTRADAY, PAXG_INTERVAL, spansWeekend;
var init_historyService = __esm({
  "server/history/historyService.ts"() {
    import_dukascopy_node = require("dukascopy-node");
    DAY4 = 864e5;
    TF_MS = { m1: 6e4, m5: 3e5, m15: 9e5, m30: 18e5, h1: 36e5, h4: 144e5, d1: DAY4, w1: 7 * DAY4, mn1: 30 * DAY4 };
    DUKA_CHUNK = { m1: 1 * DAY4, m5: 4 * DAY4, m15: 10 * DAY4, m30: 20 * DAY4, h1: 30 * DAY4, h4: 120 * DAY4, d1: 730 * DAY4, w1: 3650 * DAY4, mn1: 3650 * DAY4 };
    meta = import_dukascopy_node.instrumentMetaData;
    cache5 = /* @__PURE__ */ new Map();
    clearHistoryCache = () => cache5.clear();
    dukaBlockedUntil = 0;
    dukaIsBlocked = () => Date.now() < dukaBlockedUntil;
    YAHOO_INTERVAL = { d1: "1d", w1: "1wk", mn1: "1mo" };
    YAHOO_SPAN = { d1: 12 * 365 * DAY4, w1: 60 * 365 * DAY4, mn1: 150 * 365 * DAY4 };
    TF_LIST = Object.keys(TF_MS);
    YAHOO_INTRADAY = {
      m1: { interval: "1m", lookback: 29 * DAY4, window: 7 * DAY4 },
      m5: { interval: "5m", lookback: 59 * DAY4, window: 59 * DAY4 },
      m15: { interval: "15m", lookback: 59 * DAY4, window: 59 * DAY4 },
      m30: { interval: "30m", lookback: 59 * DAY4, window: 59 * DAY4 },
      h1: { interval: "60m", lookback: 729 * DAY4, window: 729 * DAY4 },
      h4: { interval: "60m", lookback: 729 * DAY4, window: 729 * DAY4 }
    };
    PAXG_INTERVAL = { m1: { i: "1m", ms: 6e4 }, m5: { i: "5m", ms: 3e5 }, m15: { i: "15m", ms: 9e5 }, m30: { i: "30m", ms: 18e5 }, h1: { i: "1h", ms: 36e5 } };
    spansWeekend = (from, to) => {
      for (let t = Math.ceil(from / 864e5) * 864e5; t < to + 864e5; t += 864e5) {
        const sat = t + 12 * 36e5;
        if (new Date(sat).getUTCDay() === 6 && sat > from && sat < to) return true;
      }
      return false;
    };
  }
});

// server/macro/standalone.ts
var standalone_exports = {};
__export(standalone_exports, {
  historyRouter: () => historyRouter,
  macroApp: () => macroApp,
  macroRouter: () => macroRouter
});
module.exports = __toCommonJS(standalone_exports);
var import_express3 = __toESM(require("express"), 1);

// server/macro/sources/http.ts
var health = /* @__PURE__ */ new Map();
function registerSource(id, name, url, note) {
  if (!health.has(id)) {
    health.set(id, {
      id,
      name,
      url,
      status: "degraded",
      lastSuccess: null,
      lastAttempt: null,
      lastError: null,
      itemCount: 0,
      note
    });
  }
}
function setSourceNote(id, note) {
  const h = health.get(id);
  if (h) h.note = note;
}
function markSuccess(id, itemCount) {
  const h = health.get(id);
  if (!h) return;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  h.status = itemCount > 0 ? "ok" : "degraded";
  if (itemCount > 0) h.lastSuccess = now;
  h.lastAttempt = now;
  h.lastError = itemCount > 0 ? null : "Source responded but returned no usable rows";
  h.itemCount = itemCount;
}
function markFailure(id, error) {
  const h = health.get(id);
  if (!h) return;
  h.lastAttempt = (/* @__PURE__ */ new Date()).toISOString();
  h.lastError = error instanceof Error ? error.message : String(error);
  h.status = h.lastSuccess ? "degraded" : "down";
}
function getSourceHealth() {
  return Array.from(health.values()).map((h) => ({ ...h }));
}
var DEFAULT_UA = "Mozilla/5.0";
async function fetchWithRetry(url, opts = {}) {
  const { timeoutMs = 12e3, retries = 2, headers = {} } = opts;
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": DEFAULT_UA, Accept: "*/*", ...headers },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (res.ok) return res;
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
      } else {
        throw Object.assign(new Error(`HTTP ${res.status} from ${new URL(url).host}`), { noRetry: true });
      }
    } catch (err) {
      if (err?.noRetry) throw err;
      lastErr = err;
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
async function fetchJson(url, opts = {}) {
  const res = await fetchWithRetry(url, { ...opts, headers: { Accept: "application/json", ...opts.headers || {} } });
  return await res.json();
}
async function fetchText(url, opts = {}) {
  const res = await fetchWithRetry(url, opts);
  return await res.text();
}
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}
function toNum(v) {
  if (v === null || v === void 0 || typeof v !== "string" && typeof v !== "number" || !String(v).trim() || v === ".") return null;
  if (typeof v === "string" && v.includes(",") && !/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v.trim())) return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

// server/macro/sources/seriesBackup.ts
var monitored = ["NFCI", "WALCL", "DTWEXBGS", "DHHNGSP"];
var day = 864e5;
function verifiedRows(id, rows, now = Date.now()) {
  if (!Array.isArray(rows) || rows.length < 32 || rows.length > 800) return [];
  let previous = 0;
  for (const point of rows) {
    const ts = Date.parse(point?.date);
    if (!Number.isFinite(ts) || ts > now || ts <= previous || new Date(ts).toISOString().slice(0, 10) !== point.date || !Number.isFinite(point.value)) return [];
    previous = ts;
  }
  return now - previous > (id === "DHHNGSP" ? 9 : 16) * day ? [] : rows;
}
function readBatch(batch, id, now = Date.now()) {
  const age = now - Date.parse(batch?.generatedAt);
  return age >= 0 && age <= 24 * 36e5 ? verifiedRows(id, batch?.fred?.[id], now) : [];
}
var pending;
var until = 0;
async function backupSeries(id) {
  if (!monitored.some((x) => x === id)) return [];
  if (!pending || Date.now() > until) {
    until = Date.now() + 6e4;
    pending = fetchJson(
      "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json",
      { timeoutMs: 1e4, retries: 0 }
    ).catch(() => null);
  }
  const batch = await pending;
  return batch ? readBatch(batch, id) : [];
}

// server/macro/sources/fred.ts
var FRED_SOURCE_ID = "fred";
registerSource(
  FRED_SOURCE_ID,
  "FRED \u2014 Federal Reserve Bank of St. Louis",
  "https://fred.stlouisfed.org/",
  "US yields, real yields, breakevens, credit spreads, Fed balance sheet, financial conditions, daily FX & index closes."
);
var FRED_SERIES = {
  DGS2: "2-Year Treasury Constant Maturity (%)",
  DGS10: "10-Year Treasury Constant Maturity (%)",
  T10Y2Y: "10Y minus 2Y Treasury spread (pp)",
  DFII10: "10-Year TIPS real yield (%)",
  T10YIE: "10-Year breakeven inflation (%)",
  T5YIFR: "5Y5Y forward inflation expectation (%)",
  VIXCLS: "CBOE VIX close",
  BAMLH0A0HYM2: "ICE BofA US High Yield OAS (pp)",
  DTWEXBGS: "Nominal Broad US Dollar Index",
  GVZCLS: "CBOE Gold ETF Volatility Index (GVZ)",
  WALCL: "Fed total assets (USD mn, weekly)",
  NFCI: "Chicago Fed National Financial Conditions Index",
  DCOILWTICO: "WTI crude spot (USD/bbl)",
  DHHNGSP: "Henry Hub natural gas spot (USD/MMBtu)",
  SP500: "S&P 500 close",
  NASDAQ100: "Nasdaq-100 close",
  DJIA: "Dow Jones Industrial Average close",
  DEXUSEU: "USD per EUR (daily noon NY)",
  DEXUSUK: "USD per GBP",
  DEXJPUS: "JPY per USD",
  DEXCAUS: "CAD per USD",
  DEXSZUS: "CHF per USD",
  DEXUSAL: "USD per AUD",
  DEXUSNZ: "USD per NZD",
  CBBTCUSD: "Coinbase Bitcoin (USD)",
  CBETHUSD: "Coinbase Ether (USD)"
};
var cache = /* @__PURE__ */ new Map();
var TTL = 2 * 60 * 60 * 1e3;
function parseFredCsv(csv) {
  const lines = csv.trim().split(/\r?\n/);
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    const [d, v] = lines[i].split(",");
    const value = toNum(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d || "") && value !== null) out.push({ date: d, value });
  }
  return out;
}
async function fetchSeries(id, startIso) {
  const key = process.env.FRED_API_KEY;
  if (key) {
    const url2 = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${key}&file_type=json&observation_start=${startIso}`;
    const json = await fetchJson(url2, { timeoutMs: 12e3, retries: 1 });
    return (json?.observations || []).map((o) => ({ date: String(o.date), value: toNum(o.value) })).filter((p) => p.value !== null);
  }
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${startIso}`;
  const csv = await fetchText(url, { timeoutMs: 12e3, retries: 1 });
  if (csv.split(/\r?\n/, 1)[0].split(",")[1]?.trim() !== id) throw Error("FRED export series mismatch");
  return parseFredCsv(csv);
}
var YAHOO_TWIN = {
  VIXCLS: { sym: "^VIX" },
  GVZCLS: { sym: "^GVZ" },
  SP500: { sym: "^GSPC" },
  NASDAQ100: { sym: "^NDX" },
  DJIA: { sym: "^DJI" },
  DEXUSEU: { sym: "EURUSD=X" },
  DEXUSUK: { sym: "GBPUSD=X" },
  DEXJPUS: { sym: "JPY=X" },
  DEXCAUS: { sym: "CAD=X" },
  DEXSZUS: { sym: "CHF=X" },
  DEXUSAL: { sym: "AUDUSD=X" },
  DEXUSNZ: { sym: "NZDUSD=X" },
  CBBTCUSD: { sym: "BTC-USD" },
  CBETHUSD: { sym: "ETH-USD" }
};
var relayed = /* @__PURE__ */ new Set();
var fredFallbackUsed = /* @__PURE__ */ new Set();
function fredSourceOf(id) {
  if (relayed.has(id)) return { title: "FRED " + id, name: "Federal Reserve Bank of St. Louis \xB7 scheduled collection", url: "https://fred.stlouisfed.org/series/" + id };
  if (!fredFallbackUsed.has(id)) return { title: `FRED ${id}`, name: "FRED \u2014 Federal Reserve Bank of St. Louis", url: `https://fred.stlouisfed.org/series/${id}` };
  if (id === "DCOILWTICO") return { title: "Cushing, OK WTI spot price FOB", name: "U.S. Energy Information Administration", url: "https://www.eia.gov/dnav/pet/hist/RWTCd.htm" };
  if (id === "DGS2" || id === "DGS10") return { title: "Treasury par yield " + (id === "DGS2" ? "2Y" : "10Y"), name: "U.S. Department of the Treasury", url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates" };
  if (id === "DFII10" || id === "T10YIE" || id === "T5YIFR") return { title: id === "DFII10" ? "US Treasury 10Y real (TIPS) par yield" : id === "T10YIE" ? "US Treasury 10Y nominal \u2212 10Y real yield" : "US Treasury 5Y5Y forward breakeven (from 5Y/10Y nominal & real par yields)", name: "U.S. Department of the Treasury", url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates" };
  if (id === "NFCI") return { title: "Chicago Fed NFCI", name: "Federal Reserve Bank of Chicago", url: "https://www.chicagofed.org/research/data/nfci/current-data" };
  if (id === "T10Y2Y") return { title: "10Y \u2212 2Y Treasury yield (market)", name: "Derived from " + fredSourceOf("DGS10").name + " and " + fredSourceOf("DGS2").name, url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates" };
  const sym = YAHOO_TWIN[id]?.sym || "";
  return { title: `${sym} daily close`, name: "Yahoo Finance", url: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}/` };
}
var curveCache = /* @__PURE__ */ new Map();
function parseTreasuryCsv(csv) {
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0].split(",").map((h) => h.replace(/"/g, "").trim().toUpperCase());
  const out = /* @__PURE__ */ new Map();
  for (const line of lines.slice(1)) {
    const cells2 = line.split(",").map((c) => c.replace(/"/g, "").trim());
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells2[0] || "");
    if (!m) continue;
    const row = {};
    head.forEach((h, i) => {
      const v = toNum(cells2[i]);
      if (i && v !== null) row[h.replace(/\s+/g, "")] = v;
    });
    out.set(`${m[3]}-${m[1]}-${m[2]}`, row);
  }
  return out;
}
function curveReading(rows, now = Date.now()) {
  for (const date of [...rows.keys()].sort().reverse()) {
    const stamp = Date.parse(date);
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date || stamp > now || now - stamp > 7 * 864e5) continue;
    const { "3MO": three, "2YR": two, "10YR": ten } = rows.get(date);
    if ([three, two, ten].every(Number.isFinite))
      return { date, three, two, ten, short: Math.round((ten - three) * 100), long: Math.round((ten - two) * 100) };
  }
  return null;
}
var nominal = "daily_treasury_yield_curve";
var latestCurve = () => curveReading(curveCache.get(nominal)?.c ?? /* @__PURE__ */ new Map());
var pendingCurves = /* @__PURE__ */ new Map();
function treasuryCurve(kind) {
  const pending2 = pendingCurves.get(kind);
  if (pending2) return pending2;
  const task = loadCurve(kind).finally(() => pendingCurves.delete(kind));
  pendingCurves.set(kind, task);
  return task;
}
async function loadCurve(kind) {
  const hit = curveCache.get(kind);
  if (hit && Date.now() - hit.at < TTL) return hit.c;
  const y = (/* @__PURE__ */ new Date()).getUTCFullYear();
  const merged = /* @__PURE__ */ new Map();
  for (const year of [y - 1, y]) {
    const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=${kind}&field_tdr_date_value=${year}&page&_format=csv`;
    try {
      for (const [d, r] of parseTreasuryCsv(await fetchText(url, { timeoutMs: 12e3, retries: 1 }))) merged.set(d, r);
    } catch {
    }
  }
  if (hit && (!merged.size || kind === nominal && (curveReading(hit.c)?.date || "") > (curveReading(merged)?.date || ""))) return hit.c;
  if (merged.size) curveCache.set(kind, { at: Date.now(), c: merged });
  return merged;
}
var sortPts = (m) => [...m].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
async function treasuryFallback(id) {
  if (!["DFII10", "T10YIE", "T5YIFR"].includes(id)) return [];
  const [nom, real] = await Promise.all([treasuryCurve("daily_treasury_yield_curve"), treasuryCurve("daily_treasury_real_yield_curve")]);
  const out = /* @__PURE__ */ new Map();
  for (const [d, r] of real) {
    const n = nom.get(d);
    const r10 = r["10YR"], r5 = r["5YR"];
    if (id === "DFII10" && r10 !== void 0) out.set(d, r10);
    if (!n) continue;
    const n10 = n["10YR"], n5 = n["5YR"];
    if (id === "T10YIE" && n10 !== void 0 && r10 !== void 0) out.set(d, +(n10 - r10).toFixed(2));
    if (id === "T5YIFR" && [n10, n5, r10, r5].every((v) => v !== void 0)) {
      const be10 = (n10 - r10) / 100, be5 = (n5 - r5) / 100;
      out.set(d, +((Math.pow(Math.pow(1 + be10, 10) / Math.pow(1 + be5, 5), 1 / 5) - 1) * 100).toFixed(2));
    }
  }
  return sortPts(out);
}
async function nfciFallback() {
  const csv = await fetchText("https://www.chicagofed.org/-/media/publications/nfci/nfci-data-series-csv.csv", { timeoutMs: 12e3, retries: 1 });
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0].split(",").map((h) => h.trim().toUpperCase());
  const iN = head.indexOf("NFCI");
  const out = /* @__PURE__ */ new Map();
  for (const line of lines.slice(1)) {
    const c = line.split(",");
    const v = toNum(c[iN]);
    const raw = (c[0] || "").trim();
    let d = "";
    const us2 = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
    if (us2) d = `${us2[3]}-${us2[1].padStart(2, "0")}-${us2[2].padStart(2, "0")}`;
    else if (/^\d{4}-\d{2}-\d{2}/.test(raw)) d = raw.slice(0, 10);
    if (d && v !== null) out.set(d, v);
  }
  const cutoff = new Date(Date.now() - 2 * 365 * 864e5).toISOString().slice(0, 10);
  return sortPts(out).filter((p) => p.date >= cutoff);
}
async function fetchYahooDaily(sym, years) {
  const range = years > 1.2 ? "2y" : "1y";
  const json = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=1d`, { timeoutMs: 12e3, retries: 1 });
  const r = json?.chart?.result?.[0];
  const ts = r?.timestamp || [];
  const closes2 = r?.indicators?.quote?.[0]?.close || [];
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const v = closes2[i];
    if (typeof v === "number" && Number.isFinite(v)) out.push({ date: new Date(ts[i] * 1e3).toISOString().slice(0, 10), value: v });
  }
  return out;
}
function h10Current(stamp, now) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23"
  }).formatToParts(now);
  const field = (kind) => Number(parts.find((p) => p.type === kind)?.value);
  const day3 = 864e5;
  const today = Date.UTC(field("year"), field("month") - 1, field("day"));
  const weekday = (new Date(today).getUTCDay() + 6) % 7;
  const beforeRelease = weekday === 0 && field("hour") * 60 + field("minute") < 975;
  const week = today - (weekday + (beforeRelease ? 14 : 7)) * day3;
  return stamp >= week + 3 * day3;
}
function currentFred(id, rows, now = Date.now()) {
  const last2 = rows.at(-1);
  if (!last2 || !Number.isFinite(last2.value)) return false;
  const stamp = Date.parse(last2.date);
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== last2.date || stamp > now) return false;
  if (id.startsWith("DEX") || id === "DTWEXBGS") return h10Current(stamp, now);
  return now - stamp <= (["NFCI", "WALCL"].includes(id) ? 16 : 9) * 864e5;
}
async function getFredSeries(id, years = 1.6) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL && currentFred(id, hit.points)) return hit.points;
  const start = new Date(Date.now() - years * 365.25 * 864e5).toISOString().slice(0, 10);
  let points = [];
  let err = null;
  try {
    points = await fetchSeries(id, start);
  } catch (e) {
    err = e;
  }
  const current = (rows) => currentFred(id, rows);
  if (!current(points) && (id.startsWith("DEX") || ["NFCI", "WALCL", "DTWEXBGS", "DCOILWTICO", "DHHNGSP", "BAMLH0A0HYM2"].includes(id))) {
    try {
      const csv = await fetchText("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id + (id === "DTWEXBGS" || id === "DHHNGSP" ? "&cosd=" + start.slice(0, 4) + "-01-01" : ""), { timeoutMs: 1e4, retries: 0 });
      if (csv.split(/\r?\n/, 1)[0].split(",")[1]?.trim() !== id) throw Error("FRED export series mismatch");
      const rows = parseFredCsv(csv).filter((p) => p.date >= start);
      if (current(rows)) points = rows;
    } catch {
    }
  }
  if (!current(points)) {
    points = await backupSeries(id);
    if (current(points)) relayed.add(id);
    else {
      points = [];
      relayed.delete(id);
    }
  } else relayed.delete(id);
  if (points.length) fredFallbackUsed.delete(id);
  if (!points.length && id === "DCOILWTICO") {
    const res = await fetchWithRetry("https://www.eia.gov/dnav/pet/hist_xls/RWTCd.xls", { timeoutMs: 15e3, retries: 0 });
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 2e6 || bytes.readUInt32BE(0) !== 3503231456) throw Error("Invalid EIA workbook");
    const xlsx = await import("xlsx");
    const workbook = xlsx.read(bytes, { type: "buffer", sheets: ["Data 1"] });
    const rows = xlsx.utils.sheet_to_json(workbook.Sheets["Data 1"], { header: 1 });
    if (rows[1]?.[1] !== "RWTC") throw Error("Unexpected EIA series");
    for (const [serial, price] of rows.slice(3)) {
      if (typeof serial !== "number" || !Number.isInteger(serial) || typeof price !== "number" || !Number.isFinite(price)) continue;
      const date = new Date((serial - 25569) * 864e5).toISOString().slice(0, 10);
      if (date >= start) points.push({ date, value: price });
    }
    if (points.length) fredFallbackUsed.add(id);
  }
  if (!points.length && (id === "DGS2" || id === "DGS10")) {
    const curve = await treasuryCurve("daily_treasury_yield_curve");
    const key = id === "DGS2" ? "2YR" : "10YR";
    points = sortPts(new Map([...curve].filter(([, row]) => Number.isFinite(row[key])).map(([date, row]) => [date, row[key]])));
    if (points.length) fredFallbackUsed.add(id);
  }
  if (!points.length && id === "T10Y2Y") {
    const [a, b] = await Promise.all([getFredSeries("DGS10", years), getFredSeries("DGS2", years)]);
    const two = new Map(b.map((p) => [p.date, p.value]));
    points = a.filter((p) => two.has(p.date)).map((p) => ({ date: p.date, value: +(p.value - two.get(p.date)).toFixed(3) }));
    if (points.length) fredFallbackUsed.add(id);
  }
  if (!points.length && (id === "DFII10" || id === "T10YIE" || id === "T5YIFR")) {
    try {
      points = await treasuryFallback(id);
      if (points.length) fredFallbackUsed.add(id);
    } catch {
    }
  }
  if (!points.length && id === "NFCI") {
    try {
      points = await nfciFallback();
      if (points.length) fredFallbackUsed.add(id);
    } catch {
    }
  }
  const twin = YAHOO_TWIN[id];
  if (!points.length && twin) {
    points = await fetchYahooDaily(twin.sym, years);
    if (points.length) fredFallbackUsed.add(id);
  }
  if (!current(points)) throw err || Error("Missing or dated series " + id);
  if (hit && current(hit.points) && hit.points.at(-1).date > points.at(-1).date) {
    throw Error("Earlier release rejected for " + id);
  }
  cache.set(id, { at: Date.now(), points });
  return points;
}
async function refreshFred(force = false) {
  if (force) for (const value of cache.values()) value.at = 0;
  for (const id of Object.keys(FRED_SERIES)) {
    if (!cache.get(id)?.points.length) cache.delete(id);
  }
  const treasury = treasuryCurve(nominal).catch(() => null);
  const ids = Object.keys(FRED_SERIES);
  const out = {};
  let ok = 0;
  let lastErr = null;
  await mapLimit(ids, 6, async (id) => {
    try {
      out[id] = await getFredSeries(id);
      if (out[id].length) ok++;
    } catch (err) {
      lastErr = err;
      out[id] = getCachedFred(id);
    }
  });
  await treasury;
  if (ok > 0) {
    markSuccess(FRED_SOURCE_ID, ok);
    const missing = ids.filter((id) => !(out[id] || []).length);
    const fb = [...fredFallbackUsed];
    if (ok < ids.length) markFailure(FRED_SOURCE_ID, new Error(ids.length - ok + " series could not refresh. Check individual observation dates."));
    setSourceNote(
      FRED_SOURCE_ID,
      `US yields, VIX, oil, indices & FX closes. ${relayed.size ? "Scheduled FRED collection: " + [...relayed].join(", ") + "." : ""}${fb.length ? ` Fallback sources: ${fb.length} series served from the original publisher or the same instrument (Treasury curves, EIA spot prices, Chicago Fed NFCI, Yahoo closes).` : ""}${missing.length ? ` Unavailable: ${missing.join(", ")}.` : ""}`
    );
  } else markFailure(FRED_SOURCE_ID, lastErr || new Error("No FRED series loaded"));
  return out;
}
function getCachedFred(id) {
  const rows = cache.get(id)?.points || [];
  return currentFred(id, rows) ? rows : [];
}
function latest(points) {
  return points.length ? points[points.length - 1] : null;
}
function valueDaysAgo(points, days) {
  const last2 = latest(points);
  if (!last2) return null;
  const target = new Date(last2.date).getTime() - days * 864e5;
  for (let i = points.length - 1; i >= 0; i--) {
    if (new Date(points[i].date).getTime() <= target) return points[i];
  }
  return null;
}
function zScore(points, window = 252) {
  if (points.length < 30) return null;
  const slice = points.slice(-window);
  const vals = slice.map((p) => p.value);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
  if (!sd) return null;
  return (vals[vals.length - 1] - mean) / sd;
}

// server/macro/sources/issuerReports.ts
var end = "2026-09-30";
var prior = "2025-09-30";
var filings = {
  ENGROH: {
    issuer: "Engro Holdings",
    url: "https://www.engro.com/app/media/2026/10/EHL-Third-Quarterly-Report-2026.pdf#page=29",
    approved: "2026-10-28",
    // The comparative column was restated by the issuer.
    sales: [188091332, 146640327],
    operating: [41404098, 34954535],
    net: [17983545, 13707129]
  },
  HUBC: {
    issuer: "The Hub Power Company",
    url: "https://hubpower.com/wp-content/uploads/2026/10/PSX-8373-Financial-Results-September-30-2026.pdf#page=9",
    approved: "2026-10-28",
    sales: [22108608, 17397174],
    operating: [8877515, 8162739],
    net: [14623490, 13278817]
  },
  AVN: {
    issuer: "Avanceon",
    url: "https://www.avanceon.ae/wp-content/uploads/2026/11/Third-Quaterly-Report.pdf#page=21",
    approved: "2026-10-29",
    sales: [4835177, 2166212],
    operating: [-582264, -211773],
    net: [-825381, -317140]
  },
  TRG: {
    issuer: "TRG Pakistan",
    url: "https://trg.com.pk/app/media/2026/10/TRG-First-Quarterly-Report-September-2026.pdf#page=12",
    approved: "2026-10-29",
    operating: [-94969, -191032],
    net: [2754629, 6867756]
  }
};
var day2 = 864e5;
var asPkr = ([latest2, previous]) => [[prior, previous * 1e3], [end, latest2 * 1e3]];
function latestIncomePeriod(r) {
  if (!r) return;
  return Object.entries(r.ts).filter(([key]) => /^(annual|quarterly|trailing)(NetIncome|OperatingIncome|TotalRevenue)$/.test(key)).map(([, values]) => values.at(-1)?.[0]).filter((date) => !!date).sort().at(-1);
}
function issuerQuarter(symbol, r, now) {
  const f = Object.hasOwn(filings, symbol) ? filings[symbol] : void 0;
  if (!f || !Number.isFinite(now) || now < Date.parse(f.approved) + day2 || now > Date.parse(end) + 150 * day2 || (latestIncomePeriod(r) ?? "") > end) return null;
  const ts = {
    quarterlyNetIncome: asPkr(f.net),
    quarterlyOperatingIncome: asPkr(f.operating)
  };
  if (f.sales) ts.quarterlyTotalRevenue = asPkr(f.sales);
  const record = {
    y: symbol + ".KA",
    price: null,
    currency: "PKR",
    change1y: null,
    mcap: null,
    fd: {},
    sd: {},
    ks: {},
    ts
  };
  return { record, end, approved: f.approved, issuer: f.issuer, url: f.url, basis: f.sales ? "Consolidated" : "Company" };
}
var reports = {
  KEL: "https://ke.com.pk/financial-data/",
  UNITY: "https://unityfoods.pk/investor-relations.html"
};
var monitoredReports = Object.keys(reports);
function issuerLink(symbol) {
  return Object.hasOwn(reports, symbol) ? reports[symbol] : void 0;
}

// src/utils/fundamentalSymbol.ts
function fundamentalSymbol(input) {
  const key = input.trim().toUpperCase().replace("/", "");
  if (key === "NAS100" || key === "NASDAQ100") return "US100";
  if (key === "SP500" || key === "S&P500") return "US500";
  if (key === "ICI" || key === "ICI.KA" || key === "LCI.KA") return "LCI";
  if (key === "ROG.SW") return "ROP.SW";
  return key;
}

// server/macro/brief.ts
var BIAS_EN = { STRONG_BULLISH: "Strongly Bullish", BULLISH: "Bullish", MILD_BULLISH: "Slightly Bullish", NEUTRAL: "Neutral", MILD_BEARISH: "Slightly Bearish", BEARISH: "Bearish", STRONG_BEARISH: "Strongly Bearish" };
var BIAS_UR = { STRONG_BULLISH: "\u0645\u0636\u0628\u0648\u0637 \u062A\u06CC\u0632\u06CC", BULLISH: "\u062A\u06CC\u0632\u06CC", MILD_BULLISH: "\u06C1\u0644\u06A9\u06CC \u062A\u06CC\u0632\u06CC", NEUTRAL: "\u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631", MILD_BEARISH: "\u06C1\u0644\u06A9\u06CC \u0645\u0646\u062F\u06CC", BEARISH: "\u0645\u0646\u062F\u06CC", STRONG_BEARISH: "\u0645\u0636\u0628\u0648\u0637 \u0645\u0646\u062F\u06CC" };
var MEAN_EN = { STRONG_BULLISH: "the data points firmly up", BULLISH: "buyers have the edge", MILD_BULLISH: "a small lean up", NEUTRAL: "no clear direction", MILD_BEARISH: "a small lean down", BEARISH: "sellers have the edge", STRONG_BEARISH: "the data points firmly down" };
var MEAN_UR = { STRONG_BULLISH: "\u0688\u06CC\u0679\u0627 \u0648\u0627\u0636\u062D \u0637\u0648\u0631 \u067E\u0631 \u0627\u0648\u067E\u0631 \u06A9\u06CC \u0637\u0631\u0641 \u06C1\u06D2", BULLISH: "\u062E\u0631\u06CC\u062F\u0627\u0631\u0648\u06BA \u06A9\u0627 \u067E\u0644\u0691\u0627 \u0628\u06BE\u0627\u0631\u06CC \u06C1\u06D2", MILD_BULLISH: "\u0645\u0639\u0645\u0648\u0644\u06CC \u062C\u06BE\u06A9\u0627\u0624 \u0627\u0648\u067E\u0631 \u06A9\u06CC \u0637\u0631\u0641", NEUTRAL: "\u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u0633\u0645\u062A \u0646\u06C1\u06CC\u06BA", MILD_BEARISH: "\u0645\u0639\u0645\u0648\u0644\u06CC \u062C\u06BE\u06A9\u0627\u0624 \u0646\u06CC\u0686\u06D2 \u06A9\u06CC \u0637\u0631\u0641", BEARISH: "\u0641\u0631\u0648\u062E\u062A \u06A9\u0646\u0646\u062F\u06AF\u0627\u0646 \u06A9\u0627 \u067E\u0644\u0691\u0627 \u0628\u06BE\u0627\u0631\u06CC \u06C1\u06D2", STRONG_BEARISH: "\u0688\u06CC\u0679\u0627 \u0648\u0627\u0636\u062D \u0637\u0648\u0631 \u067E\u0631 \u0646\u06CC\u0686\u06D2 \u06A9\u06CC \u0637\u0631\u0641 \u06C1\u06D2" };
var biasLabelL = (b) => ({ en: BIAS_EN[b], ur: BIAS_UR[b] });
var sideOfBias = (b) => b.endsWith("BULLISH") ? "bull" : b.endsWith("BEARISH") ? "bear" : "neutral";
var sgn = (n) => n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`;
var num = (v) => Math.abs(v) >= 100 ? String(Math.round(v * 10) / 10) : String(Math.round(v * 100) / 100);
var withUnit = (v, unit) => {
  const u = (unit || "").trim();
  return /^[%]|^(K|M|B|T)$/i.test(u) ? `${num(v)}${u}` : u ? `${num(v)} ${u}` : num(v);
};
var stripStage = (s) => s.toLowerCase().replace(/\s*\((prel|final|flash|adv|advance|revised)[^)]*\)\s*$/i, "").replace(/\s+/g, " ").trim();
var GLOSS = [
  [/non.?farm|nfp/i, { en: "US jobs report", ur: "\u0627\u0645\u0631\u06CC\u06A9\u06CC \u0631\u0648\u0632\u06AF\u0627\u0631 \u0631\u067E\u0648\u0631\u0679" }],
  [/core.*(cpi|inflation)|core pce/i, { en: "inflation without food & fuel", ur: "\u062E\u0648\u0631\u0627\u06A9 \u0627\u0648\u0631 \u0627\u06CC\u0646\u062F\u06BE\u0646 \u06A9\u06D2 \u0628\u063A\u06CC\u0631 \u0645\u06C1\u0646\u06AF\u0627\u0626\u06CC" }],
  [/\bcpi\b|inflation rate|consumer price/i, { en: "inflation", ur: "\u0645\u06C1\u0646\u06AF\u0627\u0626\u06CC" }],
  [/\bppi\b|producer price/i, { en: "wholesale prices", ur: "\u062A\u06BE\u0648\u06A9 \u0642\u06CC\u0645\u062A\u06CC\u06BA" }],
  [/retail sales/i, { en: "shopping spending", ur: "\u062E\u0631\u06CC\u062F\u0627\u0631\u06CC \u06A9\u0627 \u062E\u0631\u0686" }],
  [/pmi/i, { en: "business activity survey", ur: "\u06A9\u0627\u0631\u0648\u0628\u0627\u0631\u06CC \u0633\u0631\u06AF\u0631\u0645\u06CC \u06A9\u0627 \u0633\u0631\u0648\u06D2" }],
  [/\bgdp\b/i, { en: "economic growth", ur: "\u0645\u0639\u0627\u0634\u06CC \u0646\u0645\u0648" }],
  [/unemployment rate/i, { en: "share of people without jobs", ur: "\u0628\u06D2 \u0631\u0648\u0632\u06AF\u0627\u0631\u06CC \u06A9\u06CC \u0634\u0631\u062D" }],
  [/employment change|jobs change/i, { en: "job growth", ur: "\u0631\u0648\u0632\u06AF\u0627\u0631 \u0645\u06CC\u06BA \u0627\u0636\u0627\u0641\u06C1" }],
  [/interest rate|policy rate|rate decision/i, { en: "central bank interest rate", ur: "\u0645\u0631\u06A9\u0632\u06CC \u0628\u06CC\u0646\u06A9 \u06A9\u06CC \u0634\u0631\u062D\u0650 \u0633\u0648\u062F" }],
  [/real yield|tips/i, { en: "bond return after inflation", ur: "\u0645\u06C1\u0646\u06AF\u0627\u0626\u06CC \u06A9\u06D2 \u0628\u0639\u062F \u0628\u0627\u0646\u0688 \u06A9\u0627 \u0645\u0646\u0627\u0641\u0639" }],
  [/consumer (confidence|sentiment)/i, { en: "how upbeat shoppers feel", ur: "\u062E\u0631\u06CC\u062F\u0627\u0631\u0648\u06BA \u06A9\u0627 \u0627\u0639\u062A\u0645\u0627\u062F" }],
  [/trade balance/i, { en: "exports minus imports", ur: "\u0628\u0631\u0622\u0645\u062F\u0627\u062A \u0645\u0646\u0641\u06CC \u062F\u0631\u0622\u0645\u062F\u0627\u062A" }],
  [/industrial production/i, { en: "factory output", ur: "\u0641\u06CC\u06A9\u0679\u0631\u06CC \u06A9\u06CC \u067E\u06CC\u062F\u0627\u0648\u0627\u0631" }],
  [/dollar index/i, { en: "strength of the US dollar", ur: "\u0627\u0645\u0631\u06CC\u06A9\u06CC \u0688\u0627\u0644\u0631 \u06A9\u06CC \u0645\u0636\u0628\u0648\u0637\u06CC" }]
];
var glossOf = (name) => {
  for (const [re, g] of GLOSS) if (re.test(name)) return g;
  return null;
};
var nameL = (name, period) => {
  const g = glossOf(name);
  const per = period ? ` [${period}]` : "";
  return g ? { en: `${name}${per} (${g.en})`, ur: `${name}${per} (${g.ur})` } : { en: `${name}${per}`, ur: `${name}${per}` };
};
var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var pkt = (at) => {
  const d = new Date(at + 5 * 36e5);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
var inL = (at, now) => {
  const m = Math.max(1, Math.round((at - now) / 6e4));
  if (m < 60) return { en: `in ${m} min`, ur: `${m} \u0645\u0646\u0679 \u0645\u06CC\u06BA` };
  if (m < 48 * 60) {
    const h = Math.round(m / 60);
    return { en: `in ${h} hour${h === 1 ? "" : "s"}`, ur: `${h} \u06AF\u06BE\u0646\u0679\u06D2 \u0645\u06CC\u06BA` };
  }
  const d = Math.round(m / 1440);
  return { en: `in ${d} days`, ur: `${d} \u062F\u0646 \u0645\u06CC\u06BA` };
};
var THRESHOLDS = [60, 30, 10, -10, -30, -60];
var nameAt = (t) => t >= 60 ? "STRONG_BULLISH" : t >= 30 ? "BULLISH" : t >= 10 ? "MILD_BULLISH" : t > -10 ? "NEUTRAL" : t > -30 ? "MILD_BEARISH" : t > -60 ? "BEARISH" : "STRONG_BEARISH";
function distance(score, label) {
  const up = THRESHOLDS.filter((t) => t > score).pop();
  const down = THRESHOLDS.filter((t) => t <= score).shift();
  const parts = [];
  const head = { en: `Score now: ${sgn(score)} (scale: -100 very bearish \u2026 +100 very bullish).`, ur: `\u0627\u0633 \u0648\u0642\u062A \u0627\u0633\u06A9\u0648\u0631: ${sgn(score)} (\u067E\u06CC\u0645\u0627\u0646\u06C1: -100 \u0628\u06C1\u062A \u0645\u0646\u062F\u06CC \u2026 +100 \u0628\u06C1\u062A \u062A\u06CC\u0632\u06CC)\u06D4` };
  if (up !== void 0) {
    const to = nameAt(up + 0.01), n = Math.round(up - score);
    parts.push({ en: `About ${n} points higher (${sgn(up)}) it becomes ${BIAS_EN[to]}.`, ur: `\u062A\u0642\u0631\u06CC\u0628\u0627\u064B ${n} \u067E\u0648\u0627\u0626\u0646\u0679 \u0628\u0691\u06BE\u0646\u06D2 \u067E\u0631 (${sgn(up)}) \u06CC\u06C1 "${BIAS_UR[to]}" \u0628\u0646 \u062C\u0627\u0626\u06D2 \u06AF\u0627\u06D4` });
  }
  if (down !== void 0) {
    const to = nameAt(down - 0.1), n = Math.round(score - down);
    parts.push({ en: `About ${n} points lower (below ${sgn(down)}) it becomes ${BIAS_EN[to]}.`, ur: `\u062A\u0642\u0631\u06CC\u0628\u0627\u064B ${n} \u067E\u0648\u0627\u0626\u0646\u0679 \u06AF\u0631\u0646\u06D2 \u067E\u0631 (${sgn(down)} \u0633\u06D2 \u0646\u06CC\u0686\u06D2) \u06CC\u06C1 "${BIAS_UR[to]}" \u0628\u0646 \u062C\u0627\u0626\u06D2 \u06AF\u0627\u06D4` });
  }
  return [{ tone: "info", en: `${label}: ${head.en} ${parts.map((p) => p.en).join(" ")}`, ur: `${label}: ${head.ur} ${parts.map((p) => p.ur).join(" ")}` }];
}
var allInds = (a) => a.pillars.flatMap((p) => p.indicators.map((i) => ({ ...i, pillar: p.name })));
var polarityOf = (i) => {
  const m = i?.polarityNote?.match(/higher\s*=\s*(bullish|bearish)/i);
  return m ? m[1].toLowerCase() === "bullish" ? 1 : -1 : 0;
};
function cmpL(actual, ref) {
  const diff = actual - ref;
  const rel = Math.abs(diff) / Math.max(Math.abs(ref), Math.abs(actual), 1e-9);
  if (Math.abs(diff) < 1e-9) return { en: "exactly as expected", ur: "\u062A\u0648\u0642\u0639 \u06A9\u06D2 \u0639\u06CC\u0646 \u0645\u0637\u0627\u0628\u0642" };
  const big = rel >= 0.5;
  return diff > 0 ? { en: big ? "well above" : "above", ur: big ? "\u062A\u0648\u0642\u0639 \u0633\u06D2 \u06A9\u0627\u0641\u06CC \u0632\u06CC\u0627\u062F\u06C1" : "\u062A\u0648\u0642\u0639 \u0633\u06D2 \u0632\u06CC\u0627\u062F\u06C1" } : { en: big ? "well below" : "below", ur: big ? "\u062A\u0648\u0642\u0639 \u0633\u06D2 \u06A9\u0627\u0641\u06CC \u06A9\u0645" : "\u062A\u0648\u0642\u0639 \u0633\u06D2 \u06A9\u0645" };
}
var moveL = (up, c) => c.pair ? { en: `pushes ${c.pair} ${up ? "up" : "down"}`, ur: `${c.pair} \u06A9\u0648 ${up ? "\u0627\u0648\u067E\u0631" : "\u0646\u06CC\u0686\u06D2"} \u062F\u06BE\u06A9\u06CC\u0644\u062A\u0627 \u06C1\u06D2` } : c.fxAsset ? { en: `makes ${c.label} ${up ? "stronger" : "weaker"}`, ur: `${c.label} ${up ? "\u0645\u0636\u0628\u0648\u0637" : "\u06A9\u0645\u0632\u0648\u0631"} \u06C1\u0648\u062A\u0627 \u06C1\u06D2` } : { en: `pushes ${c.label} ${up ? "higher" : "lower"}`, ur: `${c.label} \u06A9\u0648 ${up ? "\u0627\u0648\u067E\u0631" : "\u0646\u06CC\u0686\u06D2"} \u062F\u06BE\u06A9\u06CC\u0644\u062A\u0627 \u06C1\u06D2` };
function driverLine(i, c, sign = 1) {
  const o = i.observation;
  if (!o || i.score === null) return null;
  const nm = nameL(i.name, o.period);
  const act = withUnit(o.actual, o.unit);
  let en, ur;
  if (o.forecast !== null) {
    const cm = cmpL(o.actual, o.forecast);
    const f = withUnit(o.forecast, o.unit);
    en = `${nm.en}: came in at ${act}, ${cm.en}${/exactly/.test(cm.en) ? "" : ` the ${f} expected`}.`;
    ur = `${nm.ur}: ${act} \u0631\u06C1\u06CC \u062C\u0628\u06A9\u06C1 \u062A\u0648\u0642\u0639 ${f} \u06A9\u06CC \u062A\u06BE\u06CC (${cm.ur})\u06D4`;
  } else if (o.previous !== null) {
    const p = withUnit(o.previous, o.unit);
    const upv = o.actual > o.previous;
    en = o.actual === o.previous ? `${nm.en}: ${act}, unchanged from the previous reading.` : `${nm.en}: ${act}, ${upv ? "up" : "down"} from ${p} last time.`;
    ur = o.actual === o.previous ? `${nm.ur}: ${act}\u060C \u067E\u0686\u06BE\u0644\u06CC \u0631\u06CC\u0688\u0646\u06AF \u062C\u062A\u0646\u06CC \u06C1\u06CC\u06D4` : `${nm.ur}: ${act}\u060C \u067E\u0686\u06BE\u0644\u06CC \u0628\u0627\u0631 ${p} \u062A\u06BE\u06CC (${upv ? "\u0628\u0691\u06BE\u06CC" : "\u06A9\u0645 \u06C1\u0648\u0626\u06CC"})\u06D4`;
  } else {
    en = `${nm.en}: ${act}.`;
    ur = `${nm.ur}: ${act}\u06D4`;
  }
  const good = i.score > 0;
  const up = sign * i.score > 0;
  const mv = moveL(up, c);
  const mag = Math.abs(i.score);
  const size = mag >= 70 ? { en: "big", ur: "\u0628\u0691\u0627" } : mag >= 40 ? { en: "clear", ur: "\u0648\u0627\u0636\u062D" } : { en: "small", ur: "\u0645\u0639\u0645\u0648\u0644\u06CC" };
  const old = i.status === "stale";
  en += ` That is ${good ? "good" : "bad"} for ${c.label}, so it ${mv.en} (${size.en} impact)${old ? " \u2014 an older reading" : ""}.`;
  ur += ` \u06CC\u06C1 ${c.label} \u06A9\u06D2 \u0644\u06CC\u06D2 ${good ? "\u0627\u0686\u06BE\u0627" : "\u0628\u0631\u0627"} \u06C1\u06D2\u060C \u0627\u0633 \u0644\u06CC\u06D2 ${mv.ur} (\u0627\u062B\u0631: ${size.ur})${old ? " \u2014 \u067E\u0631\u0627\u0646\u06CC \u0631\u06CC\u0688\u0646\u06AF" : ""}\u06D4`;
  return { tone: up ? "bull" : "bear", en, ur };
}
function topDrivers(a, n) {
  return allInds(a).filter((i) => i.score !== null && i.status !== "missing" && i.observation).sort((x, y) => Math.abs(y.score * y.effectiveWeight) - Math.abs(x.score * x.effectiveWeight)).slice(0, n);
}
function tally(a) {
  const s = allInds(a).filter((i) => i.score !== null && i.status !== "missing" && i.score !== 0);
  return { up: s.filter((i) => i.score > 0).length, down: s.filter((i) => i.score < 0).length };
}
function counterLines(a, label) {
  if (a.score === null || Math.abs(a.score) < 10) return [];
  const bull = a.score > 0;
  const against = a.pillars.filter((p) => p.score !== null && p.coverage >= 0.3 && Math.sign(p.score) === -Math.sign(a.score) && Math.abs(p.score) >= 8).sort((x, y) => Math.abs(y.score) - Math.abs(x.score)).slice(0, 2);
  return against.map((p) => ({
    tone: "neutral",
    en: `Not everything agrees: the "${p.name}" group leans ${bull ? "down" : "up"} for ${label} (${sgn(p.score)}). If it strengthens, the ${bull ? "bullish" : "bearish"} view weakens.`,
    ur: `\u06C1\u0631 \u0686\u06CC\u0632 \u0627\u06CC\u06A9 \u0633\u0645\u062A \u0645\u06CC\u06BA \u0646\u06C1\u06CC\u06BA: "${p.name}" \u06A9\u0627 \u06AF\u0631\u0648\u067E ${label} \u06A9\u06D2 \u0644\u06CC\u06D2 ${bull ? "\u0646\u06CC\u0686\u06D2" : "\u0627\u0648\u067E\u0631"} \u06A9\u06CC \u0637\u0631\u0641 \u06C1\u06D2 (${sgn(p.score)})\u06D4 \u0627\u06AF\u0631 \u06CC\u06C1 \u0645\u0636\u0628\u0648\u0637 \u06C1\u0648\u0627 \u062A\u0648 ${bull ? "\u062A\u06CC\u0632\u06CC" : "\u0645\u0646\u062F\u06CC"} \u06A9\u0627 \u0631\u062C\u062D\u0627\u0646 \u06A9\u0645\u0632\u0648\u0631 \u067E\u0691\u06D2 \u06AF\u0627\u06D4`
  }));
}
function eventLine(u, a, pairSign, now, target) {
  const at = Date.parse(u.scheduledAt);
  const when = inL(at, now);
  const ind2 = a ? allInds(a).find((i) => i.observation?.sourceTitle && stripStage(i.observation.sourceTitle) === stripStage(u.title)) : void 0;
  const pol = polarityOf(ind2) * pairSign;
  const unit = ind2?.observation?.unit;
  const nm = nameL(u.title);
  const exp = u.forecast !== null ? { en: `Expected: ${withUnit(u.forecast, unit)}${u.previous !== null ? ` (last time ${withUnit(u.previous, unit)})` : ""}.`, ur: `\u0645\u062A\u0648\u0642\u0639: ${withUnit(u.forecast, unit)}${u.previous !== null ? ` (\u067E\u0686\u06BE\u0644\u06CC \u0628\u0627\u0631 ${withUnit(u.previous, unit)})` : ""}\u06D4` } : u.previous !== null ? { en: `Last time: ${withUnit(u.previous, unit)}.`, ur: `\u067E\u0686\u06BE\u0644\u06CC \u0628\u0627\u0631: ${withUnit(u.previous, unit)}\u06D4` } : { en: "", ur: "" };
  const dir = pol !== 0 ? { en: `If the result is higher than expected, ${target} usually ${pol > 0 ? "rises" : "falls"}; if it is lower, it usually ${pol > 0 ? "falls" : "rises"}.`, ur: `\u0627\u06AF\u0631 \u0646\u062A\u06CC\u062C\u06C1 \u062A\u0648\u0642\u0639 \u0633\u06D2 \u0632\u06CC\u0627\u062F\u06C1 \u0622\u06CC\u0627 \u062A\u0648 ${target} \u0639\u0645\u0648\u0645\u0627\u064B ${pol > 0 ? "\u0627\u0648\u067E\u0631" : "\u0646\u06CC\u0686\u06D2"} \u062C\u0627\u062A\u0627 \u06C1\u06D2\u061B \u0627\u06AF\u0631 \u06A9\u0645 \u0622\u06CC\u0627 \u062A\u0648 \u0639\u0645\u0648\u0645\u0627\u064B ${pol > 0 ? "\u0646\u06CC\u0686\u06D2" : "\u0627\u0648\u067E\u0631"}\u06D4` } : { en: "A result far from the forecast can move it either way.", ur: "\u062A\u0648\u0642\u0639 \u0633\u06D2 \u0628\u06C1\u062A \u0645\u062E\u062A\u0644\u0641 \u0646\u062A\u06CC\u062C\u06C1 \u06A9\u0633\u06CC \u0628\u06BE\u06CC \u0633\u0645\u062A \u0645\u06CC\u06BA \u062D\u0631\u06A9\u062A \u062F\u06D2 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4" };
  return {
    tone: "info",
    at,
    en: `${u.asset} \xB7 ${nm.en} \u2014 ${pkt(at)} Pakistan time (${when.en}). ${exp.en} ${dir.en}`.replace(/\s+/g, " ").trim(),
    ur: `${u.asset} \xB7 ${nm.ur} \u2014 ${pkt(at)} \u067E\u0627\u06A9\u0633\u062A\u0627\u0646\u06CC \u0648\u0642\u062A (${when.ur})\u06D4 ${exp.ur} ${dir.ur}`.replace(/\s+/g, " ").trim()
  };
}
var DISCLAIMER = {
  en: "Made automatically from live economic data and scheduled releases. It explains the fundamental lean \u2014 it is not a price target or a trade signal.",
  ur: "\u06CC\u06C1 \u062E\u0644\u0627\u0635\u06C1 \u0628\u0631\u0627\u06C1\u0650 \u0631\u0627\u0633\u062A \u0645\u0639\u0627\u0634\u06CC \u0688\u06CC\u0679\u0627 \u0627\u0648\u0631 \u0637\u06D2 \u0634\u062F\u06C1 \u0631\u06CC\u0644\u06CC\u0632\u0632 \u0633\u06D2 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0637\u0648\u0631 \u067E\u0631 \u0628\u0646\u062A\u0627 \u06C1\u06D2\u06D4 \u06CC\u06C1 \u0628\u0646\u06CC\u0627\u062F\u06CC \u0631\u062C\u062D\u0627\u0646 \u0633\u0645\u062C\u06BE\u0627\u062A\u0627 \u06C1\u06D2 \u2014 \u0642\u06CC\u0645\u062A \u06A9\u0627 \u06C1\u062F\u0641 \u06CC\u0627 \u0679\u0631\u06CC\u0688 \u0633\u06AF\u0646\u0644 \u0646\u06C1\u06CC\u06BA\u06D4"
};
function trustL(conf) {
  return conf >= 80 ? { en: `High data confidence (${Math.round(conf)}%) \u2014 most inputs are live and recent.`, ur: `\u0688\u06CC\u0679\u0627 \u067E\u0631 \u0627\u0639\u062A\u0645\u0627\u062F \u0632\u06CC\u0627\u062F\u06C1 (${Math.round(conf)}%) \u2014 \u0632\u06CC\u0627\u062F\u06C1 \u062A\u0631 \u0627\u0646 \u067E\u0679\u0633 \u0644\u0627\u0626\u06CC\u0648 \u0627\u0648\u0631 \u062A\u0627\u0632\u06C1 \u06C1\u06CC\u06BA\u06D4` } : conf >= 60 ? { en: `Medium data confidence (${Math.round(conf)}%) \u2014 some inputs are missing or older.`, ur: `\u0688\u06CC\u0679\u0627 \u067E\u0631 \u0627\u0639\u062A\u0645\u0627\u062F \u062F\u0631\u0645\u06CC\u0627\u0646\u06C1 (${Math.round(conf)}%) \u2014 \u06A9\u0686\u06BE \u0627\u0646 \u067E\u0679\u0633 \u063A\u0627\u0626\u0628 \u06CC\u0627 \u067E\u0631\u0627\u0646\u06D2 \u06C1\u06CC\u06BA\u06D4` } : { en: `Low data confidence (${Math.round(conf)}%) \u2014 treat this view with care until more data arrives.`, ur: `\u0688\u06CC\u0679\u0627 \u067E\u0631 \u0627\u0639\u062A\u0645\u0627\u062F \u06A9\u0645 (${Math.round(conf)}%) \u2014 \u0645\u0632\u06CC\u062F \u0688\u06CC\u0679\u0627 \u0622\u0646\u06D2 \u062A\u06A9 \u0627\u0633 \u0631\u062C\u062D\u0627\u0646 \u067E\u0631 \u0627\u062D\u062A\u06CC\u0627\u0637 \u06A9\u0631\u06CC\u06BA\u06D4` };
}
var headlineOf = (display, b) => ({ en: `${display} is ${BIAS_EN[b]} \u2014 ${MEAN_EN[b]}.`, ur: `${display} ${BIAS_UR[b]} \u0645\u06CC\u06BA \u06C1\u06D2 \u2014 ${MEAN_UR[b]}\u06D4` });
var NO_DATA = (d) => ({ head: { en: `${d}: not enough data to call a direction yet.`, ur: `${d}: \u0633\u0645\u062A \u0637\u06D2 \u06A9\u0631\u0646\u06D2 \u06A9\u06D2 \u0644\u06CC\u06D2 \u0627\u0628\u06BE\u06CC \u06A9\u0627\u0641\u06CC \u0688\u06CC\u0679\u0627 \u0646\u06C1\u06CC\u06BA\u06D4` }, sum: { en: "We never guess \u2014 the view appears as soon as enough live data arrives.", ur: "\u06C1\u0645 \u0627\u0646\u062F\u0627\u0632\u06C1 \u0646\u06C1\u06CC\u06BA \u0644\u06AF\u0627\u062A\u06D2 \u2014 \u06A9\u0627\u0641\u06CC \u0644\u0627\u0626\u06CC\u0648 \u0688\u06CC\u0679\u0627 \u0622\u062A\u06D2 \u06C1\u06CC \u0631\u062C\u062D\u0627\u0646 \u0638\u0627\u06C1\u0631 \u06C1\u0648 \u062C\u0627\u0626\u06D2 \u06AF\u0627\u06D4" } });
function assetBrief(a, s, now = Date.now()) {
  const label = a.symbol;
  const sc = a.score;
  const c = { label, fxAsset: a.assetClass === "FOREX" };
  const why = [];
  if (sc !== null) for (const d of topDrivers(a, 4)) {
    const l = driverLine(d, c);
    if (l) why.push(l);
  }
  const watch = [];
  const ups = s.upcoming.filter((u) => u.asset === a.symbol && Date.parse(u.scheduledAt) > now).sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
  const hi = ups.filter((u) => /high|3/i.test(u.importance));
  const pick = (hi.length ? hi : ups).slice(0, 3);
  for (const u of pick) watch.push(eventLine(u, a, 1, now, label));
  if (!pick.length) watch.push({ tone: "info", en: `No release for ${label} is scheduled in the data window. It will mostly move with new readings and market-based inputs.`, ur: `${label} \u06A9\u06CC \u06A9\u0648\u0626\u06CC \u0631\u06CC\u0644\u06CC\u0632 \u0688\u06CC\u0679\u0627 \u06A9\u06CC \u0645\u062F\u062A \u0645\u06CC\u06BA \u0637\u06D2 \u0646\u06C1\u06CC\u06BA\u06D4 \u06CC\u06C1 \u0632\u06CC\u0627\u062F\u06C1 \u062A\u0631 \u0646\u0626\u06CC \u0631\u06CC\u0688\u0646\u06AF\u0632 \u0627\u0648\u0631 \u0645\u0627\u0631\u06A9\u06CC\u0679 \u067E\u0631 \u0645\u0628\u0646\u06CC \u0627\u0646 \u067E\u0679\u0633 \u06A9\u06D2 \u0633\u0627\u062A\u06BE \u0628\u062F\u0644\u06D2 \u06AF\u0627\u06D4` });
  const heading = [];
  if (sc !== null) {
    const bull = sc >= 10, bear = sc <= -10;
    heading.push({
      tone: bull ? "bull" : bear ? "bear" : "neutral",
      en: bull ? `If the next releases keep beating expectations for ${label}, the bullish view can grow stronger. Weak surprises would pull it back toward neutral.` : bear ? `If the next readings keep disappointing for ${label}, the bearish view can grow stronger. Good surprises would pull it back toward neutral.` : `${label} has no clear lean now. The next strong or weak readings will decide which way it tilts.`,
      ur: bull ? `\u0627\u06AF\u0631 \u0622\u0646\u06D2 \u0648\u0627\u0644\u06CC \u0631\u06CC\u0644\u06CC\u0632\u0632 ${label} \u06A9\u06D2 \u0644\u06CC\u06D2 \u062A\u0648\u0642\u0639 \u0633\u06D2 \u0628\u06C1\u062A\u0631 \u0631\u06C1\u06CC\u06BA \u062A\u0648 \u062A\u06CC\u0632\u06CC \u06A9\u0627 \u0631\u062C\u062D\u0627\u0646 \u0645\u0632\u06CC\u062F \u0645\u0636\u0628\u0648\u0637 \u06C1\u0648 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4 \u06A9\u0645\u0632\u0648\u0631 \u0646\u062A\u0627\u0626\u062C \u0627\u0633\u06D2 \u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631 \u06A9\u06CC \u0637\u0631\u0641 \u0648\u0627\u067E\u0633 \u0644\u0627\u0626\u06CC\u06BA \u06AF\u06D2\u06D4` : bear ? `\u0627\u06AF\u0631 \u0622\u0646\u06D2 \u0648\u0627\u0644\u06CC \u0631\u06CC\u0688\u0646\u06AF\u0632 ${label} \u06A9\u06D2 \u0644\u06CC\u06D2 \u0645\u0627\u06CC\u0648\u0633 \u06A9\u0646 \u0631\u06C1\u06CC\u06BA \u062A\u0648 \u0645\u0646\u062F\u06CC \u06A9\u0627 \u0631\u062C\u062D\u0627\u0646 \u0645\u0632\u06CC\u062F \u0645\u0636\u0628\u0648\u0637 \u06C1\u0648 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4 \u0627\u0686\u06BE\u06D2 \u0646\u062A\u0627\u0626\u062C \u0627\u0633\u06D2 \u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631 \u06A9\u06CC \u0637\u0631\u0641 \u0648\u0627\u067E\u0633 \u0644\u0627\u0626\u06CC\u06BA \u06AF\u06D2\u06D4` : `${label} \u06A9\u0627 \u0627\u0628\u06BE\u06CC \u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u062C\u06BE\u06A9\u0627\u0624 \u0646\u06C1\u06CC\u06BA\u06D4 \u0622\u0646\u06D2 \u0648\u0627\u0644\u06CC \u0645\u0636\u0628\u0648\u0637 \u06CC\u0627 \u06A9\u0645\u0632\u0648\u0631 \u0631\u06CC\u0688\u0646\u06AF\u0632 \u0637\u06D2 \u06A9\u0631\u06CC\u06BA \u06AF\u06CC \u06A9\u06C1 \u06CC\u06C1 \u06A9\u0633 \u0637\u0631\u0641 \u062C\u06BE\u06A9\u062A\u0627 \u06C1\u06D2\u06D4`
    });
    heading.push(...distance(sc, label));
  }
  const t = sc === null ? null : tally(a);
  const summary = sc === null ? NO_DATA(label).sum : t && t.up + t.down > 0 ? { en: `Of the ${t.up + t.down} readings we track for ${label}, ${t.up} push it up and ${t.down} push it down.`, ur: `${label} \u06A9\u06D2 \u0644\u06CC\u06D2 \u06C1\u0645 \u062C\u0646 ${t.up + t.down} \u0631\u06CC\u0688\u0646\u06AF\u0632 \u06A9\u0648 \u062F\u06CC\u06A9\u06BE\u062A\u06D2 \u06C1\u06CC\u06BA \u0627\u0646 \u0645\u06CC\u06BA \u0633\u06D2 ${t.up} \u0627\u0633\u06D2 \u0627\u0648\u067E\u0631 \u0627\u0648\u0631 ${t.down} \u0646\u06CC\u0686\u06D2 \u062F\u06BE\u06A9\u06CC\u0644 \u0631\u06C1\u06CC \u06C1\u06CC\u06BA\u06D4` } : { en: `${label} is scored from its live readings.`, ur: `${label} \u06A9\u0627 \u0627\u0633\u06A9\u0648\u0631 \u0627\u0633 \u06A9\u06CC \u0644\u0627\u0626\u06CC\u0648 \u0631\u06CC\u0688\u0646\u06AF\u0632 \u0633\u06D2 \u0628\u0646\u062A\u0627 \u06C1\u06D2\u06D4` };
  const head = sc === null ? NO_DATA(`${label} (${a.name})`).head : headlineOf(`${label} (${a.name})`, a.bias);
  return {
    symbol: a.symbol,
    display: a.symbol,
    kind: "asset",
    assetClass: a.assetClass,
    bias: a.bias,
    biasLabel: biasLabelL(a.bias),
    side: sideOfBias(a.bias),
    score: sc,
    bullishPct: a.bullishPct,
    bearishPct: a.bearishPct,
    confidence: a.confidence,
    updatedAt: a.updatedAt,
    asOf: s.generatedAt,
    headline: head,
    summary,
    trust: trustL(a.confidence),
    why,
    watch,
    heading,
    counter: sc === null ? [] : counterLines(a, label),
    disclaimer: DISCLAIMER
  };
}
function pairBrief(p, base, quote, s, now = Date.now()) {
  const sc = p.score;
  const why = [];
  let summary = NO_DATA(p.display).sum;
  if (sc !== null && p.baseScore !== null && p.quoteScore !== null) {
    const baseStrong = p.baseScore >= p.quoteScore;
    const strong = baseStrong ? p.base : p.quote, weak = baseStrong ? p.quote : p.base;
    const lean = sc >= 10 ? { en: "up", ur: "\u0627\u0648\u067E\u0631" } : sc <= -10 ? { en: "down", ur: "\u0646\u06CC\u0686\u06D2" } : null;
    summary = lean ? { en: `${strong} looks stronger than ${weak}, so ${p.display} leans ${lean.en}.`, ur: `${strong} ${weak} \u06A9\u06D2 \u0645\u0642\u0627\u0628\u0644\u06D2 \u0645\u06CC\u06BA \u0645\u0636\u0628\u0648\u0637 \u0646\u0638\u0631 \u0622\u062A\u0627 \u06C1\u06D2\u060C \u0627\u0633 \u0644\u06CC\u06D2 ${p.display} ${lean.ur} \u06A9\u06CC \u0637\u0631\u0641 \u062C\u06BE\u06A9\u0627 \u06C1\u0648\u0627 \u06C1\u06D2\u06D4` } : { en: `${p.base} and ${p.quote} look about equally strong, so ${p.display} has no clear direction.`, ur: `${p.base} \u0627\u0648\u0631 ${p.quote} \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0631\u0627\u0628\u0631 \u0645\u0636\u0628\u0648\u0637 \u06C1\u06CC\u06BA\u060C \u0627\u0633 \u0644\u06CC\u06D2 ${p.display} \u06A9\u06CC \u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u0633\u0645\u062A \u0646\u06C1\u06CC\u06BA\u06D4` };
    why.push({ tone: sc >= 0 ? "bull" : "bear", en: `Strength scores: ${p.base} ${sgn(p.baseScore)} vs ${p.quote} ${sgn(p.quoteScore)}. A pair rises when its first currency is stronger than its second, and falls when it is weaker.`, ur: `\u0637\u0627\u0642\u062A \u06A9\u06D2 \u0627\u0633\u06A9\u0648\u0631: ${p.base} ${sgn(p.baseScore)} \u0628\u0645\u0642\u0627\u0628\u0644\u06C1 ${p.quote} ${sgn(p.quoteScore)}\u06D4 \u062C\u0648\u0691\u06CC \u062A\u0628 \u0627\u0648\u067E\u0631 \u062C\u0627\u062A\u06CC \u06C1\u06D2 \u062C\u0628 \u067E\u06C1\u0644\u06CC \u06A9\u0631\u0646\u0633\u06CC \u062F\u0648\u0633\u0631\u06CC \u0633\u06D2 \u0645\u0636\u0628\u0648\u0637 \u06C1\u0648\u060C \u0627\u0648\u0631 \u062A\u0628 \u0646\u06CC\u0686\u06D2 \u062C\u0628 \u06A9\u0645\u0632\u0648\u0631 \u06C1\u0648\u06D4` });
  }
  const ctx = (lab) => ({ label: lab, pair: p.display, fxAsset: false });
  const side2 = (a, sign, lab, n) => a ? topDrivers(a, n).map((d) => driverLine(d, ctx(lab), sign)).filter(Boolean) : [];
  why.push(...side2(base, 1, p.base, 2), ...side2(quote, -1, p.quote, 2));
  if (p.retailSentiment && p.retailSentiment.contrarianScore !== 0) {
    const r = p.retailSentiment;
    const crowd = r.longPct >= 50 ? "buying" : "selling";
    const up = r.contrarianScore > 0;
    why.push({
      tone: "info",
      en: `Crowd check: ${Math.round(r.longPct)}% of retail traders are long and ${Math.round(r.shortPct)}% short (${r.source}). Most are ${crowd}, and crowds are often wrong at extremes \u2014 a small push ${up ? "up" : "down"} for ${p.display}.`,
      ur: `\u0628\u06BE\u06CC\u0691 \u06A9\u0627 \u062C\u0627\u0626\u0632\u06C1: ${Math.round(r.longPct)}% \u0631\u06CC\u0679\u06CC\u0644 \u0679\u0631\u06CC\u0688\u0631\u0632 \u0644\u0627\u0646\u06AF \u0627\u0648\u0631 ${Math.round(r.shortPct)}% \u0634\u0627\u0631\u0679 \u06C1\u06CC\u06BA (${r.source})\u06D4 \u0632\u06CC\u0627\u062F\u06C1 \u062A\u0631 ${crowd === "buying" ? "\u062E\u0631\u06CC\u062F" : "\u0641\u0631\u0648\u062E\u062A"} \u06A9\u0631 \u0631\u06C1\u06D2 \u06C1\u06CC\u06BA\u060C \u0627\u0648\u0631 \u0628\u06BE\u06CC\u0691 \u0627\u06A9\u062B\u0631 \u0627\u0646\u062A\u06C1\u0627 \u067E\u0631 \u063A\u0644\u0637 \u06C1\u0648\u062A\u06CC \u06C1\u06D2 \u2014 ${p.display} \u06A9\u06D2 \u0644\u06CC\u06D2 ${up ? "\u0627\u0648\u067E\u0631" : "\u0646\u06CC\u0686\u06D2"} \u06A9\u06CC \u06C1\u0644\u06A9\u06CC \u0633\u06CC \u062D\u0645\u0627\u06CC\u062A\u06D4`
    });
  }
  const mk = (asset, sym, sign) => s.upcoming.filter((u) => u.asset === sym && Date.parse(u.scheduledAt) > now).map((u) => eventLine(u, asset, sign, now, p.display));
  const watch = [...mk(base, p.base, 1), ...mk(quote, p.quote, -1)].sort((x, y) => x.at - y.at).slice(0, 4);
  if (!watch.length) watch.push({ tone: "info", en: `No release for ${p.base} or ${p.quote} is scheduled in the data window.`, ur: `${p.base} \u06CC\u0627 ${p.quote} \u06A9\u06CC \u06A9\u0648\u0626\u06CC \u0631\u06CC\u0644\u06CC\u0632 \u0688\u06CC\u0679\u0627 \u06A9\u06CC \u0645\u062F\u062A \u0645\u06CC\u06BA \u0637\u06D2 \u0646\u06C1\u06CC\u06BA\u06D4` });
  const heading = [];
  const counter = [];
  if (sc !== null) {
    const bull = sc >= 10, bear = sc <= -10;
    heading.push({
      tone: bull ? "bull" : bear ? "bear" : "neutral",
      en: bull ? `If ${p.base} data keeps beating expectations or ${p.quote} data disappoints, ${p.display} can climb further. The reverse would pull it back toward neutral.` : bear ? `If ${p.quote} data keeps beating expectations or ${p.base} data disappoints, ${p.display} can fall further. The reverse would pull it back toward neutral.` : `${p.display} has no clear lean now. Whichever currency delivers the stronger data next will tilt it that way.`,
      ur: bull ? `\u0627\u06AF\u0631 ${p.base} \u06A9\u0627 \u0688\u06CC\u0679\u0627 \u062A\u0648\u0642\u0639 \u0633\u06D2 \u0628\u06C1\u062A\u0631 \u0622\u062A\u0627 \u0631\u06C1\u0627 \u06CC\u0627 ${p.quote} \u06A9\u0627 \u0688\u06CC\u0679\u0627 \u0645\u0627\u06CC\u0648\u0633 \u06A9\u0646 \u0631\u06C1\u0627 \u062A\u0648 ${p.display} \u0645\u0632\u06CC\u062F \u0627\u0648\u067E\u0631 \u062C\u0627 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4 \u0627\u0633 \u06A9\u06D2 \u0628\u0631\u0639\u06A9\u0633 \u06C1\u0648\u0627 \u062A\u0648 \u06CC\u06C1 \u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631 \u06A9\u06CC \u0637\u0631\u0641 \u0644\u0648\u0679\u06D2 \u06AF\u0627\u06D4` : bear ? `\u0627\u06AF\u0631 ${p.quote} \u06A9\u0627 \u0688\u06CC\u0679\u0627 \u062A\u0648\u0642\u0639 \u0633\u06D2 \u0628\u06C1\u062A\u0631 \u0622\u062A\u0627 \u0631\u06C1\u0627 \u06CC\u0627 ${p.base} \u06A9\u0627 \u0688\u06CC\u0679\u0627 \u0645\u0627\u06CC\u0648\u0633 \u06A9\u0646 \u0631\u06C1\u0627 \u062A\u0648 ${p.display} \u0645\u0632\u06CC\u062F \u0646\u06CC\u0686\u06D2 \u062C\u0627 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4 \u0627\u0633 \u06A9\u06D2 \u0628\u0631\u0639\u06A9\u0633 \u06C1\u0648\u0627 \u062A\u0648 \u06CC\u06C1 \u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631 \u06A9\u06CC \u0637\u0631\u0641 \u0644\u0648\u0679\u06D2 \u06AF\u0627\u06D4` : `${p.display} \u06A9\u0627 \u0627\u0628\u06BE\u06CC \u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u062C\u06BE\u06A9\u0627\u0624 \u0646\u06C1\u06CC\u06BA\u06D4 \u062C\u0633 \u06A9\u0631\u0646\u0633\u06CC \u06A9\u0627 \u0688\u06CC\u0679\u0627 \u0622\u06AF\u06D2 \u0632\u06CC\u0627\u062F\u06C1 \u0645\u0636\u0628\u0648\u0637 \u0622\u0626\u06D2 \u06AF\u0627\u060C \u062C\u0648\u0691\u06CC \u0627\u0633\u06CC \u0637\u0631\u0641 \u062C\u06BE\u06A9\u06D2 \u06AF\u06CC\u06D4`
    });
    heading.push(...distance(sc, p.display));
    if (bull || bear) counter.push({
      tone: "neutral",
      en: `This view changes if ${bull ? p.quote : p.base} gets stronger or ${bull ? p.base : p.quote} gets weaker. Watch the releases listed above for both currencies.`,
      ur: `\u0627\u06AF\u0631 ${bull ? p.quote : p.base} \u0645\u0636\u0628\u0648\u0637 \u06C1\u0648 \u06CC\u0627 ${bull ? p.base : p.quote} \u06A9\u0645\u0632\u0648\u0631 \u067E\u0691\u06D2 \u062A\u0648 \u06CC\u06C1 \u0631\u062C\u062D\u0627\u0646 \u0628\u062F\u0644 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4 \u0627\u0648\u067E\u0631 \u062F\u06CC \u06AF\u0626\u06CC \u062F\u0648\u0646\u0648\u06BA \u06A9\u0631\u0646\u0633\u06CC\u0648\u06BA \u06A9\u06CC \u0631\u06CC\u0644\u06CC\u0632\u0632 \u067E\u0631 \u0646\u0638\u0631 \u0631\u06A9\u06BE\u06CC\u06BA\u06D4`
    });
  }
  const head = sc === null ? NO_DATA(p.display).head : headlineOf(p.display, p.bias);
  return {
    symbol: p.symbol,
    display: p.display,
    kind: "pair",
    assetClass: p.assetClass,
    bias: p.bias,
    biasLabel: biasLabelL(p.bias),
    side: sideOfBias(p.bias),
    score: sc,
    bullishPct: p.bullishPct,
    bearishPct: p.bullishPct === null ? null : Math.round((100 - p.bullishPct) * 10) / 10,
    confidence: p.confidence,
    updatedAt: s.generatedAt,
    asOf: s.generatedAt,
    headline: head,
    summary,
    trust: trustL(p.confidence),
    why,
    watch,
    heading,
    counter,
    disclaimer: DISCLAIMER
  };
}

// server/macro/concepts.ts
var RATE_EXCLUDE = /speech|minutes|statement|press|projection|vote|report|summary|testimony|hearing|accounts|outlook|meeting|lending|swap|reserve/i;
var PMI_EXCLUDE = /composite|services|prices|employment|new orders|output|input|non-manufacturing|chicago|richmond|kansas|dallas|philadelphia|empire|ny |ivey/i;
var SVC_EXCLUDE = /composite|manufacturing|prices|employment|new orders|business activity|input/i;
var CONCEPTS = {
  // ─────────────────────────── MONETARY POLICY
  policy_rate: {
    name: "Policy Rate Decision",
    desc: "The central bank\u2019s benchmark rate. A hike (or a more hawkish decision than expected) raises the currency\u2019s yield appeal.",
    freq: "Per meeting",
    patterns: [{ re: /^(fed|ecb|boe|boj|boc|rba|rbnz|snb|pboc)? ?interest rate decision$/ }, { re: /^interest rate$/ }, { re: /^deposit facility rate$/ }, { re: /^official cash rate$/ }, { re: /^cash rate$/ }, { re: /^bank rate$/ }],
    exclude: RATE_EXCLUDE,
    scale: 0.25,
    mode: "rate",
    range: [-2, 40]
  },
  // ─────────────────────────── INFLATION
  cpi_yoy: {
    name: "Headline CPI (YoY)",
    desc: "Consumer prices vs. one year ago \u2014 the central bank\u2019s primary target variable.",
    freq: "Monthly",
    patterns: [{ re: /^inflation rate yoy$/ }, { re: /^cpi yoy$/ }, { re: /^monthly cpi indicator$/ }, { re: /^consumer price index yoy$/ }],
    exclude: /core|trimmed|weighted|median|services|goods|tokyo|harmonised|harmonized|hicp|food|energy/i,
    scale: 0.15,
    range: [-15, 60]
  },
  core_cpi_yoy: {
    name: "Core CPI (YoY)",
    desc: "Inflation excluding volatile food & energy \u2014 the best gauge of underlying price pressure that drives policy.",
    freq: "Monthly",
    patterns: [{ re: /^core inflation rate yoy$/ }, { re: /^core cpi yoy$/ }, { re: /^rba trimmed mean cpi yoy$/ }, { re: /^quarterly rba trimmed mean cpi yoy$/ }, { re: /^cpi trimmed[- ]mean yoy$/ }, { re: /^trimmed mean cpi yoy$/ }, { re: /^rba trimmed mean cpi yoy$/ }, { re: /^inflation rate ex all food and energy yoy$/ }, { re: /^inflation rate ex-food and energy yoy$/ }],
    exclude: /tokyo|boc|median|common|weighted/i,
    scale: 0.15,
    range: [-15, 60]
  },
  cpi_mom: {
    name: "Headline CPI (MoM)",
    desc: "Month-on-month price change \u2014 the freshest read on inflation momentum.",
    freq: "Monthly",
    patterns: [{ re: /^inflation rate mom$/ }, { re: /^cpi mom$/ }, { re: /^inflation rate qoq$/, scale: 0.25 }, { re: /^quarterly inflation rate qoq$/, scale: 0.25 }],
    exclude: /core|tokyo|harmonised|hicp/i,
    scale: 0.1,
    range: [-5, 15]
  },
  core_cpi_mom: {
    name: "Core CPI (MoM)",
    desc: "Monthly core inflation momentum. Central banks watch 3- and 6-month annualized trends of this print.",
    freq: "Monthly",
    patterns: [{ re: /^core inflation rate mom$/ }, { re: /^core cpi mom$/ }, { re: /^inflation rate ex all food and energy mom$/ }, { re: /^rba trimmed mean cpi mom$/ }],
    exclude: /tokyo/i,
    scale: 0.1,
    range: [-5, 15]
  },
  ppi: {
    name: "Producer Prices",
    desc: "Pipeline inflation at the factory gate \u2014 leads consumer inflation by 1\u20133 months.",
    freq: "Monthly",
    patterns: [{ re: /^ppi mom$/, scale: 0.2 }, { re: /^ppi yoy$/, scale: 0.4 }, { re: /^ppi output yoy$/, scale: 0.4 }, { re: /^producer prices yoy$/, scale: 0.4 }, { re: /^producer & import prices yoy$/, scale: 0.4 }, { re: /^ppi qoq$/, scale: 0.4 }, { re: /^ppi output qoq$/, scale: 0.4 }],
    exclude: /core|input|ex /i,
    scale: 0.3,
    range: [-40, 80]
  },
  pce_core_yoy: {
    name: "Core PCE Price Index (YoY)",
    desc: "The Federal Reserve\u2019s preferred inflation measure (target 2%).",
    freq: "Monthly",
    patterns: [{ re: /^core pce price index yoy$/ }],
    scale: 0.1,
    range: [-5, 20]
  },
  pce_core_mom: {
    name: "Core PCE Price Index (MoM)",
    desc: "Monthly momentum of the Fed\u2019s preferred inflation gauge.",
    freq: "Monthly",
    patterns: [{ re: /^core pce price index mom$/ }],
    scale: 0.1,
    range: [-3, 5]
  },
  wages: {
    name: "Wage Growth",
    desc: "Pay growth feeds services inflation; hot wages keep central banks hawkish.",
    freq: "Monthly",
    patterns: [
      { re: /^average hourly earnings mom$/, scale: 0.1 },
      { re: /^average earnings incl\.? bonus.*$/, scale: 0.3 },
      { re: /^average hourly wages yoy$/, scale: 0.4 },
      { re: /^average cash earnings yoy$/, scale: 0.5 },
      { re: /^wage price index qoq$/, scale: 0.1 },
      { re: /^wage price index yoy$/, scale: 0.2 },
      { re: /^labour costs? index qoq$/, scale: 0.1 },
      { re: /^labour costs? index yoy$/, scale: 0.3 },
      { re: /^average hourly earnings yoy$/, scale: 0.2 },
      { re: /^wage growth yoy$/, scale: 0.3 }
    ],
    exclude: /real|excl/i,
    scale: 0.2,
    range: [-10, 30]
  },
  // ─────────────────────────── LABOUR
  unemployment: {
    name: "Unemployment Rate",
    desc: "Share of the labour force without work. Rising unemployment pushes central banks toward cuts.",
    freq: "Monthly",
    patterns: [{ re: /^unemployment rate$/ }],
    exclude: /harmonised|youth|claimant|u-?6/i,
    scale: 0.1,
    range: [0, 40]
  },
  nfp: {
    name: "Non-Farm Payrolls",
    desc: "Monthly change in US jobs outside agriculture \u2014 the most market-moving release in the world.",
    freq: "Monthly",
    patterns: [{ re: /^non farm payrolls$/ }, { re: /^nonfarm payrolls$/ }],
    exclude: /private|manufacturing|government|adp/i,
    scale: 60,
    scaleMode: "auto_k",
    range: [-25e3, 25e3]
  },
  adp: {
    name: "ADP Employment Change",
    desc: "Private payroll estimate from ADP \u2014 an early read ahead of NFP.",
    freq: "Monthly",
    patterns: [{ re: /^adp employment change$/ }],
    exclude: /weekly/i,
    scale: 40,
    scaleMode: "auto_k",
    range: [-25e3, 25e3]
  },
  claims: {
    name: "Initial Jobless Claims",
    desc: "Weekly new unemployment filings \u2014 the highest-frequency labour market signal.",
    freq: "Weekly",
    patterns: [{ re: /^initial jobless claims$/ }],
    exclude: /4-week|average/i,
    scale: 15,
    scaleMode: "auto_k",
    range: [50, 7e6]
  },
  jolts: {
    name: "JOLTS Job Openings",
    desc: "Unfilled job vacancies \u2014 labour demand and wage-pressure indicator.",
    freq: "Monthly",
    patterns: [{ re: /^jolts job openings$/ }],
    scale: 0.04,
    scaleMode: "relative"
  },
  employment_change: {
    name: "Employment Change",
    desc: "Net change in the number of employed people.",
    freq: "Monthly",
    patterns: [{ re: /^employment change$/ }, { re: /^employment change qoq$/, scale: 0.3 }],
    exclude: /adp|claimant/i,
    scale: 20,
    scaleMode: "auto_k"
  },
  claimant_count: {
    name: "Claimant Count Change",
    desc: "Monthly change in people claiming unemployment benefits (UK).",
    freq: "Monthly",
    patterns: [{ re: /^claimant count change$/ }],
    scale: 15,
    scaleMode: "auto_k"
  },
  // ─────────────────────────── GROWTH
  gdp: {
    name: "GDP Growth (QoQ)",
    desc: "Quarterly change in total economic output \u2014 the broadest measure of growth.",
    freq: "Quarterly",
    patterns: [{ re: /^gdp growth rate qoq$/ }, { re: /^gdp growth annualized$/ }],
    exclude: /price|deflator|index|capital|private|consumption|yoy/i,
    scale: 0.2,
    range: [-40, 40]
  },
  gdp_mom: {
    name: "Monthly GDP (MoM)",
    desc: "Monthly output estimate \u2014 a timelier growth signal between quarterly releases.",
    freq: "Monthly",
    patterns: [{ re: /^gdp mom$/ }, { re: /^monthly gdp mom$/ }, { re: /^gdp growth rate mom$/ }],
    scale: 0.2,
    range: [-20, 20]
  },
  mfg_pmi: {
    name: "Manufacturing PMI",
    desc: "Survey of purchasing managers; above 50 = expansion. Leads industrial output by months.",
    freq: "Monthly",
    patterns: [{ re: /manufacturing pmi$/ }, { re: /^business nz pmi$/ }, { re: /^ai group manufacturing index$/ }],
    exclude: PMI_EXCLUDE,
    scale: 1,
    level: { neutral: 50, scale: 4, label: "50 = expansion/contraction line" },
    range: [10, 90]
  },
  services_pmi: {
    name: "Services PMI",
    desc: "Services-sector activity survey \u2014 services are 70\u201380% of developed economies.",
    freq: "Monthly",
    patterns: [{ re: /^ism services pmi$/ }, { re: /^ism non-manufacturing pmi$/ }, { re: /services pmi$/ }, { re: /^business nz services index$/ }, { re: /^performance of services index$/ }, { re: /^services nz psi$/ }],
    exclude: SVC_EXCLUDE,
    scale: 1,
    level: { neutral: 50, scale: 4, label: "50 = expansion/contraction line" },
    range: [10, 90]
  },
  retail_sales: {
    name: "Retail Sales",
    desc: "Consumer spending at retailers \u2014 the engine of household demand.",
    freq: "Monthly",
    patterns: [{ re: /^retail sales mom$/, scale: 0.5 }, { re: /^retail sales qoq$/, scale: 0.6 }, { re: /^retail sales yoy$/, scale: 1.2 }, { re: /^household spending mom$/, scale: 0.6 }],
    exclude: /ex |excl|control|core|autos|fuel|volume|bbc|brc|redbook|value/i,
    scale: 0.5,
    range: [-40, 60]
  },
  industrial_production: {
    name: "Industrial Production",
    desc: "Output of factories, mines and utilities.",
    freq: "Monthly",
    patterns: [{ re: /^industrial production mom$/, scale: 0.6 }, { re: /^industrial production yoy$/, scale: 1.2 }],
    exclude: /capacity|^manufacturing (production|output)/i,
    scale: 0.6,
    range: [-50, 80]
  },
  housing: {
    name: "Housing Activity",
    desc: "Building permits / housing starts \u2014 the most rate-sensitive part of the economy.",
    freq: "Monthly",
    patterns: [{ re: /^building permits$/ }, { re: /^housing starts$/ }],
    exclude: /mom|yoy/i,
    scale: 0.04,
    scaleMode: "relative"
  },
  // ─────────────────────────── CONFIDENCE & EXTERNAL
  consumer_conf: {
    name: "Consumer Confidence",
    desc: "Household sentiment \u2014 leads spending decisions.",
    freq: "Monthly",
    patterns: [
      { re: /^michigan consumer sentiment$/ },
      { re: /^cb consumer confidence$/ },
      { re: /^gfk consumer confidence$/ },
      { re: /^westpac consumer confidence index$/ },
      { re: /^anz.?roy morgan consumer confidence$/ },
      { re: /^westpac consumer confidence$/, scale: 3 },
      { re: /^consumer confidence$/ },
      { re: /^consumer confidence index$/ },
      { re: /^consumer confidence mom$/, scale: 3 }
    ],
    exclude: /expectations|current conditions|inflation|lseg|ipsos/i,
    scale: 2
  },
  business_conf: {
    name: "Business Confidence",
    desc: "Corporate sentiment surveys (Ifo, ZEW, Tankan, NAB, NFIB\u2026) \u2014 signal hiring and investment intentions.",
    freq: "Monthly",
    patterns: [
      { re: /^ifo business climate$/ },
      { re: /^zew economic sentiment index$/, scale: 6 },
      { re: /^tankan large manufacturers index$/, scale: 3 },
      { re: /^nab business confidence$/, scale: 3 },
      { re: /^anz business confidence$/, scale: 5 },
      { re: /^nfib business optimism index$/ },
      { re: /^kof leading indicators$/ },
      { re: /^ivey pmi( s\.?a)?$/, scale: 3 },
      { re: /^cbi industrial trends orders$/, scale: 6 },
      { re: /^economic sentiment$/ },
      { re: /^business confidence$/ }
    ],
    exclude: /expectations|current assessment|outlook/i,
    scale: 1.5
  },
  trade_balance: {
    name: "Trade Balance",
    desc: "Exports minus imports. Improving balances add structural demand for the currency.",
    freq: "Monthly",
    patterns: [{ re: /^balance of trade$/ }],
    scale: 0.15,
    scaleMode: "relative"
  },
  tokyo_cpi: {
    name: "Tokyo CPI (leading)",
    desc: "Consumer prices in Tokyo, published about three weeks before the national figure \u2014 the BoJ\u2019s earliest inflation read.",
    freq: "Monthly",
    patterns: [{ re: /^tokyo core cpi yoy$/ }, { re: /^tokyo cpi ex fresh food yoy$/ }, { re: /^tokyo cpi yoy$/ }],
    exclude: /energy/i,
    scale: 0.2,
    range: [-5, 15]
  },
  dairy_auction: {
    name: "Global Dairy Trade Price Index",
    desc: "Fortnightly auction result for whole-milk powder and other dairy \u2014 New Zealand\u2019s biggest export earner.",
    freq: "Weekly",
    patterns: [{ re: /^global dairy trade price index$/ }, { re: /^gdt price index$/ }, { re: /global dairy trade/ }],
    scale: 2,
    range: [-25, 25]
  },
  activity_survey: {
    name: "Business Activity Survey",
    desc: "Domestic business-condition surveys (ESI, Tankan, NAB, CBI, KOF\u2026) \u2014 the free, always-published read on activity that stands in for the licensed S&P Global / HCOB PMIs.",
    freq: "Monthly",
    patterns: [],
    scale: 1.5,
    range: [-200, 400]
  },
  job_ratio: {
    name: "Jobs-to-Applicants Ratio",
    desc: "Job openings per applicant (Japan) \u2014 labour-market tightness that feeds wage growth and BoJ policy.",
    freq: "Monthly",
    patterns: [{ re: /^jobs\/applications ratio$/ }],
    scale: 0.03,
    level: { neutral: 1.2, scale: 0.15, label: "1.2 openings per applicant \u2248 balanced" },
    range: [0, 3]
  },
  infl_expect: {
    name: "Consumer Inflation Expectations",
    desc: "University of Michigan 5-year consumer inflation expectations \u2014 the Fed watches this for de-anchoring.",
    freq: "Monthly",
    patterns: [{ re: /^michigan 5 year inflation expectations$/ }],
    scale: 0.1,
    level: { neutral: 2.5, scale: 0.8, label: "~2.5% = anchored" },
    range: [0, 15]
  },
  durable_goods: {
    name: "Durable Goods Orders",
    desc: "New orders for long-lasting manufactured goods ex-transport \u2014 a capex and demand lead.",
    freq: "Monthly",
    patterns: [{ re: /^durable goods orders ex transp mom$/ }, { re: /^durable goods orders mom$/ }],
    scale: 0.6,
    range: [-30, 30]
  },
  regional_mfg: {
    name: "Regional Fed Manufacturing (Empire / Philly)",
    desc: "NY Empire State and Philadelphia Fed manufacturing surveys \u2014 the earliest read on the ISM each month.",
    freq: "Monthly",
    patterns: [{ re: /^philadelphia fed manufacturing index$/, scale: 8 }, { re: /^ny empire state manufacturing index$/, scale: 8 }],
    scale: 8,
    range: [-100, 100]
  },
  // ─────────────────────────── COMMODITY-SPECIFIC (US EIA / Baker Hughes)
  eia_crude: {
    name: "EIA Crude Oil Inventories",
    desc: "Weekly change in US commercial crude stocks. A draw (negative) signals tight supply.",
    freq: "Weekly",
    patterns: [{ re: /^eia crude oil stocks change$/ }, { re: /^crude oil inventories$/ }],
    exclude: /cushing|imports|refinery|distillate|gasoline|heating/i,
    scale: 2.5,
    scaleMode: "auto_k"
  },
  api_crude: {
    name: "API Crude Oil Stocks",
    desc: "American Petroleum Institute\u2019s weekly inventory estimate (released the evening before EIA).",
    freq: "Weekly",
    patterns: [{ re: /^api crude oil stock change$/ }],
    scale: 3,
    scaleMode: "auto_k"
  },
  eia_gasoline: {
    name: "EIA Gasoline Inventories",
    desc: "Weekly change in US gasoline stocks \u2014 demand proxy for refined products.",
    freq: "Weekly",
    patterns: [{ re: /^eia gasoline stocks change$/ }],
    scale: 2,
    scaleMode: "auto_k"
  },
  rig_count: {
    name: "Baker Hughes Oil Rig Count",
    desc: "Active US oil rigs \u2014 a rising count means more future supply.",
    freq: "Weekly",
    patterns: [{ re: /^baker hughes oil rig count$/ }],
    scale: 0.02,
    scaleMode: "relative"
  },
  eia_natgas: {
    name: "EIA Natural Gas Storage",
    desc: "Weekly change in US working gas in storage (Bcf). Smaller injections / bigger draws are bullish.",
    freq: "Weekly",
    patterns: [{ re: /^eia natural gas stocks change$/ }, { re: /^natural gas storage$/ }],
    scale: 12
  },
  // ─────────────────────────── ADDED FROM THE LIVE FEED (titles verified in the calendar; each has a published actual)
  cpi_median: {
    name: "Median / Weighted-Median CPI (YoY)",
    desc: 'A central-bank "underlying inflation" gauge that strips out outliers (Bank of Canada CPI-median, RBA weighted median) \u2014 what policymakers actually react to.',
    freq: "Monthly",
    patterns: [],
    scale: 0.15,
    range: [-15, 60]
  },
  cpi_common: {
    name: "Common CPI (YoY)",
    desc: "Bank of Canada\u2019s CPI-common: the component of price changes shared across the whole basket \u2014 the cleanest read on broad inflation pressure.",
    freq: "Monthly",
    patterns: [],
    scale: 0.15,
    range: [-15, 60]
  },
  services_infl: {
    name: "Services Inflation (YoY)",
    desc: "Services prices are wage-driven and sticky; the Bank of England has named this as a key gauge of persistent inflation.",
    freq: "Monthly",
    patterns: [],
    scale: 0.2,
    range: [-5, 30]
  },
  infl_expect_ctry: {
    name: "Inflation Expectations",
    desc: "Surveyed inflation expectations \u2014 central banks fear de-anchoring, so rising expectations keep policy hawkish.",
    freq: "Quarterly",
    patterns: [],
    scale: 0.15,
    range: [-5, 40]
  },
  productivity: {
    name: "Labour Productivity",
    desc: "Output per worker: weak productivity raises unit labour costs and inflation pressure; strong productivity supports growth without inflation.",
    freq: "Quarterly",
    patterns: [],
    scale: 0.5,
    range: [-20, 20]
  },
  capacity_util: {
    name: "Capacity Utilization",
    desc: "Share of industrial capacity in use \u2014 high utilization signals tight supply and inflation pressure, low signals slack.",
    freq: "Monthly",
    patterns: [],
    scale: 0.5,
    range: [30, 100]
  },
  house_prices: {
    name: "House Prices (MoM)",
    desc: "Housing is the most rate-sensitive asset and drives household wealth and spending.",
    freq: "Monthly",
    patterns: [],
    scale: 0.3,
    range: [-10, 10]
  },
  permits_chg: {
    name: "Building Permits / Approvals (change)",
    desc: "Approvals lead construction by 6\u201312 months and respond fast to interest rates.",
    freq: "Monthly",
    patterns: [],
    scale: 4,
    range: [-60, 100]
  },
  credit_growth: {
    name: "Private Sector Credit (YoY)",
    desc: "Credit growth fuels spending and asset prices; central banks watch it for overheating.",
    freq: "Monthly",
    patterns: [],
    scale: 0.3,
    range: [-15, 40]
  },
  current_account: {
    name: "Current Account",
    desc: "The broadest measure of a country\u2019s external balance; surpluses create structural demand for the currency, deficits must be financed by inflows.",
    freq: "Quarterly",
    patterns: [{ re: /^current account$/ }, { re: /^current account s\.?a$/ }],
    exclude: /annual|goods|to gdp|ytd/i,
    scale: 0.25,
    scaleMode: "relative"
  },
  investor_conf: {
    name: "Investor Confidence (Sentix)",
    desc: "Monthly survey of euro-area investors \u2014 an early, market-based read on growth expectations.",
    freq: "Monthly",
    patterns: [],
    scale: 4,
    range: [-100, 100]
  },
  ec_industry: {
    name: "Industry Sentiment (EC survey)",
    desc: "European Commission survey of manufacturers \u2014 the free official counterpart to the licensed manufacturing PMI.",
    freq: "Monthly",
    patterns: [],
    scale: 1.5,
    range: [-100, 100]
  },
  ec_services: {
    name: "Services Sentiment (EC survey)",
    desc: "European Commission survey of service firms \u2014 the free official counterpart to the licensed services PMI.",
    freq: "Monthly",
    patterns: [],
    scale: 1.5,
    range: [-100, 100]
  }
};
var COUNTRY_PATTERNS = {
  US: {
    mfg_pmi: [{ re: /^ism manufacturing pmi$/ }, { re: /^s&p global manufacturing pmi$/ }],
    services_pmi: [{ re: /^ism services pmi$/ }, { re: /^ism non-manufacturing pmi$/ }, { re: /^s&p global services pmi$/ }],
    policy_rate: [{ re: /^interest rate$/ }, { re: /^fed interest rate decision$/ }, { re: /^interest rate decision$/ }],
    consumer_conf: [{ re: /^michigan consumer sentiment$/ }, { re: /^cb consumer confidence$/ }],
    business_conf: [{ re: /^nfib business optimism index$/ }],
    productivity: [{ re: /^nonfarm productivity qoq$/ }],
    capacity_util: [{ re: /^capacity utilization$/ }],
    house_prices: [{ re: /^house price index mom$/ }]
  },
  EU: {
    investor_conf: [{ re: /^sentix investor confidence$/ }],
    ec_industry: [{ re: /^industrial sentiment$/ }],
    ec_services: [{ re: /^services sentiment$/ }],
    infl_expect_ctry: [{ re: /^consumer inflation expectations$/, scale: 1.5 }],
    activity_survey: [{ re: /^economic sentiment$/, scale: 1.2 }],
    policy_rate: [{ re: /^deposit facility rate$/ }, { re: /^ecb interest rate decision$/ }, { re: /^interest rate decision$/ }],
    mfg_pmi: [{ re: /^hcob manufacturing pmi$/ }, { re: /manufacturing pmi$/ }],
    services_pmi: [{ re: /^hcob services pmi$/ }, { re: /services pmi$/ }]
  },
  DE: {
    business_conf: [{ re: /^ifo business climate$/ }, { re: /^zew economic sentiment index$/, scale: 6 }]
  },
  GB: {
    services_infl: [{ re: /^services inflation yoy$/ }],
    productivity: [{ re: /^labour productivity qoq$/ }],
    house_prices: [{ re: /^nationwide housing prices mom$/ }],
    activity_survey: [{ re: /^cbi distributive trades$/, scale: 8 }, { re: /^cbi business optimism index$/, scale: 6 }],
    mfg_pmi: [{ re: /^s&p global manufacturing pmi$/ }, { re: /manufacturing pmi$/ }],
    services_pmi: [{ re: /^s&p global services pmi$/ }, { re: /services pmi$/ }],
    consumer_conf: [{ re: /^consumer confidence index$/ }, { re: /^gfk consumer confidence$/ }],
    business_conf: [{ re: /^cbi industrial trends orders$/, scale: 6 }],
    employment_change: [{ re: /^employment change$/, scale: 60 }]
  },
  AU: {
    cpi_median: [{ re: /^rba weighted median cpi yoy$/ }],
    credit_growth: [{ re: /^private sector credit yoy$/ }],
    permits_chg: [{ re: /^building approvals yoy$/, scale: 6 }],
    activity_survey: [{ re: /^nab business conditions$/, scale: 3 }],
    consumer_conf: [{ re: /^consumer confidence mom$/, scale: 3 }, { re: /^westpac consumer confidence index$/, scale: 3 }]
  },
  CA: {
    cpi_median: [{ re: /^cpi median yoy$/ }],
    cpi_common: [{ re: /^cpi common yoy$/ }],
    productivity: [{ re: /^labou?r productivity qoq$/ }],
    capacity_util: [{ re: /^capacity utilization$/ }],
    house_prices: [{ re: /^new housing price index mom$/ }],
    permits_chg: [{ re: /^building permits mom$/ }],
    consumer_conf: [{ re: /^consumer confidence index$/, scale: 1.5 }],
    industrial_production: [{ re: /^manufacturing sales mom$/, scale: 0.8 }],
    business_conf: [{ re: /^ivey pmi( s\.?a)?$/, scale: 3 }]
  },
  JP: {
    activity_survey: [{ re: /^tankan large non-manufacturing index$/, scale: 3 }, { re: /^reuters tankan index$/, scale: 4 }],
    business_conf: [{ re: /^tankan large manufacturers index$/, scale: 3 }]
  },
  NZ: {
    infl_expect_ctry: [{ re: /^rbnz inflation expectations 1 year$/ }],
    permits_chg: [{ re: /^building permits mom$/, scale: 6 }],
    activity_survey: [{ re: /^nzier business confidence$/, scale: 10 }],
    mfg_pmi: [{ re: /^business nz pmi$/ }, { re: /manufacturing pmi$/ }],
    services_pmi: [{ re: /^services nz psi$/ }, { re: /^business nz services index$/ }, { re: /^performance of services index$/ }, { re: /services pmi$/ }],
    retail_sales: [{ re: /^electronic retail card spending mom$/, scale: 0.7 }, { re: /^retail sales qoq$/, scale: 0.6 }],
    industrial_production: [{ re: /^manufacturing sales qoq$/, scale: 1.2 }]
  },
  CH: {
    activity_survey: [{ re: /^economic sentiment index$/, scale: 8 }]
  },
  CN: {
    mfg_pmi: [{ re: /^nbs manufacturing pmi$/ }, { re: /manufacturing pmi$/ }]
  }
};
var INFLATION_TARGET = {
  US: 2,
  EU: 2,
  GB: 2,
  JP: 2,
  CA: 2,
  AU: 2.5,
  NZ: 2,
  CH: 1,
  CN: 2,
  DE: 2
};
var GDP_ANCHOR = {
  US: { neutral: 2, scale: 1.5, surprise: 0.5 },
  JP: { neutral: 0.1, scale: 0.4, surprise: 0.3 },
  EU: { neutral: 0.3, scale: 0.3, surprise: 0.15 },
  GB: { neutral: 0.3, scale: 0.3, surprise: 0.15 },
  CA: { neutral: 0.4, scale: 0.4, surprise: 0.2 },
  AU: { neutral: 0.5, scale: 0.4, surprise: 0.2 },
  NZ: { neutral: 0.5, scale: 0.5, surprise: 0.25 },
  CH: { neutral: 0.3, scale: 0.4, surprise: 0.2 },
  CN: { neutral: 1.2, scale: 0.4, surprise: 0.2 }
};
var EMPLOYMENT_SCALE = { CA: 20, AU: 20, GB: 60, NZ: 0.3, EU: 0.15 };
var CENTRAL_BANK = {
  USD: "Federal Reserve",
  EUR: "ECB",
  GBP: "Bank of England",
  JPY: "Bank of Japan",
  CHF: "Swiss National Bank",
  CAD: "Bank of Canada",
  AUD: "Reserve Bank of Australia",
  NZD: "Reserve Bank of New Zealand"
};
var CURRENCY_COUNTRY = {
  USD: "US",
  EUR: "EU",
  GBP: "GB",
  JPY: "JP",
  CHF: "CH",
  CAD: "CA",
  AUD: "AU",
  NZD: "NZ"
};
var FREQ_DAYS = { Weekly: 7, Monthly: 31, Quarterly: 92, "Per meeting": 60 };

// server/macro/scoring.ts
var METHODOLOGY_VERSION = "PPFA-1.0";
var squash = (z) => Math.tanh(0.8 * z);
var clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v));
var round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
function biasFromScore(score) {
  if (score === null) return "NEUTRAL";
  if (score >= 60) return "STRONG_BULLISH";
  if (score >= 30) return "BULLISH";
  if (score >= 10) return "MILD_BULLISH";
  if (score > -10) return "NEUTRAL";
  if (score > -30) return "MILD_BEARISH";
  if (score > -60) return "BEARISH";
  return "STRONG_BEARISH";
}
function biasLabel(b) {
  return b.replace("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
function freshnessFactor(ageDays, intervalDays) {
  const full = 1.5 * intervalDays;
  if (ageDays <= full) return 1;
  const end2 = 4.5 * intervalDays;
  if (ageDays >= end2) return 0.25;
  return 1 - 0.75 * ((ageDays - full) / (end2 - full));
}
function fmt(v, unit = "") {
  if (v === null || v === void 0 || !Number.isFinite(v)) return "\u2014";
  const abs = Math.abs(v);
  const s = abs >= 1e3 ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : String(round(v, abs < 1 ? 3 : 2));
  return unit === "%" ? `${s}%` : unit ? `${s}${unit.length <= 2 ? unit : " " + unit}` : s;
}
function patternsFor(concept, country) {
  return COUNTRY_PATTERNS[country]?.[concept] || CONCEPTS[concept]?.patterns || [];
}
function eventMatches(e, pattern, def) {
  const ok = (k) => !!k && pattern.re.test(k) && !(def.exclude && def.exclude.test(k));
  return ok(e.key) || ok(e.indicatorKey || "");
}
var releasedIndex = /* @__PURE__ */ new WeakMap();
function releasedByCountry(events, country) {
  let idx = releasedIndex.get(events);
  if (!idx) {
    idx = /* @__PURE__ */ new Map();
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.actual === null) continue;
      let titles = idx.get(e.country);
      if (!titles) idx.set(e.country, titles = /* @__PURE__ */ new Map());
      const id = `${e.key}
${e.indicatorKey || ""}`;
      const g = titles.get(id);
      if (g) {
        g.events.push(e);
        g.at.push(i);
      } else titles.set(id, { sample: e, events: [e], at: [i] });
    }
    releasedIndex.set(events, idx);
  }
  return idx.get(country)?.values() ?? [];
}
var matchCache = /* @__PURE__ */ new WeakMap();
function matchesNewestFirst(events, concept, country, pi, pattern, def) {
  let m = matchCache.get(events);
  if (!m) matchCache.set(events, m = /* @__PURE__ */ new Map());
  const key = `${concept}|${country}|${pi}`;
  let list = m.get(key);
  if (!list) {
    const found = [];
    for (const g of releasedByCountry(events, country)) if (eventMatches(g.sample, pattern, def)) g.events.forEach((e, k) => found.push({ e, i: g.at[k] }));
    list = found.sort((a, b) => b.e.timestamp - a.e.timestamp || a.i - b.i).map((x) => x.e);
    m.set(key, list);
  }
  return list;
}
function findLatest(events, concept, country, now) {
  const def = CONCEPTS[concept];
  if (!def) return null;
  const patterns = patternsFor(concept, country);
  for (let pi = 0; pi < patterns.length; pi++) {
    const pattern = patterns[pi];
    const best = matchesNewestFirst(events, concept, country, pi, pattern, def).find((e) => e.timestamp <= now);
    if (best) return { event: best, pattern };
  }
  return null;
}
function effectiveScale(def, spec, m) {
  let s = spec.scale ?? m.pattern.scale ?? def.scale;
  const e = m.event;
  if (def.scaleMode === "relative") {
    const ref = Math.abs(e.previous ?? e.actual ?? 0);
    return Math.max(ref * s, 1e-6);
  }
  if (def.scaleMode === "auto_k") {
    const mags = [e.actual, e.forecast, e.previous].filter((v) => v !== null).map(Math.abs).sort((a, b) => a - b);
    const med = mags.length ? mags[Math.floor(mags.length / 2)] : 0;
    if (med > 5e3 && s < 1e3) s *= 1e3;
    if (med > 5e6 && s < 1e6) s *= 1e3;
  }
  return s;
}
function scoreCalendar(spec, ctx) {
  const def = CONCEPTS[spec.concept];
  const name = spec.name || def.name;
  const desc = spec.desc || def.desc;
  const base = {
    id: spec.id,
    name,
    description: desc,
    frequency: def.freq,
    weight: spec.weight,
    effectiveWeight: 0,
    score: null,
    status: "missing",
    observation: null,
    components: [],
    reasoning: `No released ${name} print found for ${spec.country} in the last 400 days of the TradingView calendar. Excluded from the score.`,
    polarityNote: spec.polarityNote
  };
  const m = findLatest(ctx.events, spec.concept, spec.country, ctx.now);
  if (!m) return base;
  const e = m.event;
  const A = e.actual;
  const rangeFactor = def.scaleMode === "auto_k" && effectiveScale(def, spec, m) >= 1e3 * (spec.scale ?? m.pattern.scale ?? def.scale) ? 1e3 : 1;
  if (def.range && (A / rangeFactor < def.range[0] || A / rangeFactor > def.range[1])) {
    return { ...base, reasoning: `Rejected implausible print ${A} for ${name} (outside ${def.range.join("\u2026")}). Excluded until a valid value arrives.` };
  }
  const scale = effectiveScale(def, spec, m);
  const comps = [];
  const use = spec.use || ["surprise", "momentum", "level"];
  const isRate = def.mode === "rate";
  if (use.includes("surprise") && e.forecast !== null) {
    const z = (A - e.forecast) / (isRate ? 0.1 : scale);
    comps.push({
      key: "surprise",
      label: "Surprise vs forecast",
      value: squash(z),
      weight: isRate ? 0.35 : 0.45,
      detail: `${fmt(A, e.unit)} vs forecast ${fmt(e.forecast, e.unit)} (${A - e.forecast >= 0 ? "+" : ""}${fmt(A - e.forecast)})`
    });
  }
  if (use.includes("momentum") && e.previous !== null) {
    const z = (A - e.previous) / (isRate ? 0.25 : scale);
    comps.push({
      key: "momentum",
      label: isRate ? "Rate change" : "Change vs previous",
      value: squash(z),
      weight: isRate ? 0.65 : 0.3,
      detail: `${fmt(A, e.unit)} vs previous ${fmt(e.previous, e.unit)} (${A - e.previous >= 0 ? "+" : ""}${fmt(A - e.previous)})`
    });
  }
  const level = spec.level === null ? void 0 : spec.level || def.level;
  if (use.includes("level") && level && !isRate) {
    const z = (A - level.neutral) / level.scale;
    comps.push({
      key: "level",
      label: "Level vs anchor",
      value: squash(z),
      weight: 0.25,
      detail: `${fmt(A, e.unit)} vs ${fmt(level.neutral, e.unit)} (${level.label})`
    });
  }
  if (!comps.length) {
    return { ...base, observation: obsFromEvent(e), reasoning: `${name} released (${fmt(A, e.unit)}) but no forecast/previous was published to compare against.` };
  }
  const wsum = comps.reduce((s, c) => s + c.weight, 0);
  const raw = comps.reduce((s, c) => s + c.value * c.weight, 0) / wsum;
  const score = round(clamp(raw * spec.polarity) * 100, 1);
  const quarterly = /^Q[1-4]\b/i.test(e.period || "");
  const interval = quarterly ? 92 : FREQ_DAYS[def.freq] ?? 31;
  const ageDays = (ctx.now - e.timestamp) / 864e5;
  const fresh = isRate ? freshnessFactor(ageDays, 75) : freshnessFactor(ageDays, interval);
  if (!Number.isFinite(score) || !Number.isFinite(ageDays) || ageDays < 0) return base;
  const status = ageDays <= (isRate ? 150 : interval * 2.2) ? "live" : "stale";
  if (status === "stale") return { ...base, status, observation: obsFromEvent(e), reasoning: name + " is out of date and excluded from the score." };
  return {
    ...base,
    effectiveWeight: spec.weight * fresh,
    score,
    status,
    observation: obsFromEvent(e),
    components: comps,
    reasoning: explainCalendar(name, spec, comps, score, e, ageDays, fresh)
  };
}
function obsFromEvent(e) {
  return {
    actual: e.actual,
    forecast: e.forecast,
    previous: e.previous,
    releasedAt: e.iso,
    period: e.period || void 0,
    unit: [e.scale, e.unit].filter(Boolean).join(""),
    sourceTitle: e.title,
    sourceName: e.source && e.source !== "TradingView" ? `${e.source} via TradingView` : "TradingView Economic Calendar",
    sourceUrl: e.sourceUrl
  };
}
function explainCalendar(name, spec, comps, score, e, ageDays, fresh) {
  const parts = [];
  const s = comps.find((c) => c.key === "surprise");
  const m = comps.find((c) => c.key === "momentum");
  const l = comps.find((c) => c.key === "level");
  parts.push(`${e.title}${e.period ? ` (${e.period})` : ""} printed ${fmt(e.actual, e.unit)}.`);
  if (s) parts.push(`${e.actual > e.forecast ? "Above" : e.actual < e.forecast ? "Below" : "In line with"} forecast ${fmt(e.forecast, e.unit)}.`);
  if (m) parts.push(`${e.actual > e.previous ? "Up" : e.actual < e.previous ? "Down" : "Unchanged"} from ${fmt(e.previous, e.unit)}.`);
  if (l) parts.push(`Level check: ${l.detail}.`);
  parts.push(`${spec.polarityNote} \u2192 sub-score ${score > 0 ? "+" : ""}${score}.`);
  if (fresh < 1) parts.push(`Released ${Math.round(ageDays)} days ago, so its weight is reduced to ${Math.round(fresh * 100)}%.`);
  return parts.join(" ");
}
function scoreCustom(spec, ctx) {
  const base = {
    id: spec.id,
    name: spec.name,
    description: spec.desc,
    frequency: spec.freq,
    weight: spec.weight,
    effectiveWeight: 0,
    score: null,
    status: "missing",
    observation: null,
    components: [],
    reasoning: `${spec.name}: source data not available right now. Excluded from the score.`,
    polarityNote: spec.polarityNote
  };
  let out = null;
  try {
    out = spec.compute(ctx);
  } catch {
    out = null;
  }
  if (!out || !out.components.length) return base;
  const wsum = out.components.reduce((s, c) => s + c.weight, 0);
  const raw = out.components.reduce((s, c) => s + clamp(c.value) * c.weight, 0) / wsum;
  const score = round(clamp(raw * spec.polarity) * 100, 1);
  const released = Date.parse(out.observation.releasedAt);
  if (!Number.isFinite(score) || !Number.isFinite(released) || released > ctx.now || !Number.isFinite(out.observation.actual) || !Number.isFinite(out.ageDays) || !Number.isFinite(out.intervalDays) || out.intervalDays <= 0 || wsum <= 0) return base;
  if (out.ageDays > out.intervalDays * 2.2) return {
    ...base,
    status: "stale",
    observation: out.observation,
    reasoning: spec.name + " is out of date and excluded from the score."
  };
  const fresh = freshnessFactor(out.ageDays, out.intervalDays);
  return {
    ...base,
    effectiveWeight: spec.weight * fresh,
    score,
    status: "live",
    observation: out.observation,
    components: out.components,
    reasoning: `${out.reasoning} ${spec.polarityNote} \u2192 sub-score ${score > 0 ? "+" : ""}${score}.`
  };
}
function aggregatePillar(spec, ctx) {
  if (spec.mirror) {
    const ref = ctx.results.get(spec.mirror.asset);
    const score2 = ref?.score ?? null;
    const signed = score2 === null ? null : round(score2 * spec.mirror.sign, 1);
    return {
      id: spec.id,
      name: spec.name,
      description: spec.desc,
      weight: spec.weight,
      score: signed,
      bullishPct: signed === null ? null : round((signed + 100) / 2, 1),
      coverage: ref ? ref.confidence / 100 : 0,
      indicators: [],
      reasoning: ref && score2 !== null ? `${ref.name} fundamental score is ${ref.score > 0 ? "+" : ""}${ref.score} (${biasLabel(ref.bias)}). ${spec.mirror.sign < 0 ? "A stronger dollar is a headwind for this USD-priced asset, so the sign is inverted" : "Applied as-is"} \u2192 ${signed > 0 ? "+" : ""}${signed}.` : `${spec.mirror.asset} score unavailable.`
    };
  }
  const indicators = spec.indicators.map((i) => i.kind === "cal" ? scoreCalendar(i, ctx) : scoreCustom(i, ctx));
  const totalW = indicators.reduce((s, i) => s + i.weight, 0) || 1;
  const live = indicators.filter((i) => i.score !== null && i.effectiveWeight > 0);
  const effW = live.reduce((s, i) => s + i.effectiveWeight, 0);
  const score = effW > 0 ? round(live.reduce((s, i) => s + i.score * i.effectiveWeight, 0) / effW, 1) : null;
  const coverage = round(effW / totalW, 3);
  const sorted2 = [...live].sort((a, b) => Math.abs(b.score * b.effectiveWeight) - Math.abs(a.score * a.effectiveWeight));
  const lead = sorted2.slice(0, 2).map((i) => `${i.name} (${i.score > 0 ? "+" : ""}${i.score})`).join(" and ");
  const reasoning = score === null ? `No live data for this pillar yet.` : `${spec.name} scores ${score > 0 ? "+" : ""}${score} from ${live.length}/${indicators.length} indicators with data${lead ? `, led by ${lead}` : ""}.`;
  return {
    id: spec.id,
    name: spec.name,
    description: spec.desc,
    weight: spec.weight,
    score,
    bullishPct: score === null ? null : round((score + 100) / 2, 1),
    coverage,
    indicators,
    reasoning
  };
}
function scoreAsset(spec, ctx) {
  const pillars = spec.pillars.map((p) => aggregatePillar(p, ctx));
  const scored = pillars.filter((p) => p.score !== null && p.coverage > 0);
  const effW = (p) => p.weight * (0.5 + 0.5 * Math.min(1, p.coverage));
  const W = scored.reduce((s, p) => s + effW(p), 0);
  const totalPW = pillars.reduce((s, p) => s + p.weight, 0) || 1;
  const confidence = Math.round(pillars.reduce((s, p) => s + p.weight * Math.min(1, p.coverage), 0) / totalPW * 100);
  const MIN_CONFIDENCE = 25;
  const score = W > 0 && confidence >= MIN_CONFIDENCE ? round(scored.reduce((s, p) => s + p.score * effW(p), 0) / W, 1) : null;
  const drivers = [];
  for (const p of pillars) {
    if (p.indicators.length === 0 && p.score !== null) {
      drivers.push({ name: p.name, pillar: p.name, impact: round(p.score * effW(p) / (W || 1), 1) });
    }
    const pw = p.indicators.reduce((s, i) => s + i.effectiveWeight, 0) || 1;
    for (const i of p.indicators) {
      if (i.score === null) continue;
      const pillarShare = p.score !== null && W ? effW(p) / W : 0;
      drivers.push({ name: i.name, pillar: p.name, impact: round(i.score * (i.effectiveWeight / pw) * pillarShare, 1) });
    }
  }
  drivers.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  const bias = biasFromScore(score);
  const top = drivers.slice(0, 3);
  const pos = top.filter((d) => d.impact > 0).map((d) => d.name);
  const neg = top.filter((d) => d.impact < 0).map((d) => d.name);
  const summary = score === null ? `Not enough live data to score ${spec.name} yet${spec.assetClass === "STOCKS" ? " \u2014 insufficient current company reports or market data" : ""}.` : `${spec.name} is ${biasLabel(bias)} at ${score > 0 ? "+" : ""}${score} (${round((score + 100) / 2, 0)}% bullish / ${100 - round((score + 100) / 2, 0)}% bearish), confidence ${confidence}%.` + (pos.length ? ` Supported by ${pos.join(", ")}.` : "") + (neg.length ? ` Weighed down by ${neg.join(", ")}.` : "");
  return {
    symbol: spec.symbol,
    name: spec.name,
    assetClass: spec.assetClass,
    score,
    bullishPct: score === null ? null : round((score + 100) / 2, 1),
    bearishPct: score === null ? null : round(100 - round((score + 100) / 2, 1), 1),
    bias,
    confidence,
    pillars,
    summary,
    topDrivers: drivers.slice(0, 8),
    updatedAt: new Date(ctx.now).toISOString(),
    meta: spec.meta
  };
}

// server/macro/outlook.ts
var clamp2 = (n, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, n));
var r1 = (n) => Math.round(n * 10) / 10;
var biasOf = (t) => biasFromScore(t);
var LEAN = {
  STRONG_BULLISH: { en: "Strongly bullish", ur: "\u0645\u0636\u0628\u0648\u0637 \u062A\u06CC\u0632\u06CC" },
  BULLISH: { en: "Bullish", ur: "\u062A\u06CC\u0632\u06CC" },
  MILD_BULLISH: { en: "Slightly bullish", ur: "\u06C1\u0644\u06A9\u06CC \u062A\u06CC\u0632\u06CC" },
  NEUTRAL: { en: "Neutral / no edge", ur: "\u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631" },
  MILD_BEARISH: { en: "Slightly bearish", ur: "\u06C1\u0644\u06A9\u06CC \u0645\u0646\u062F\u06CC" },
  BEARISH: { en: "Bearish", ur: "\u0645\u0646\u062F\u06CC" },
  STRONG_BEARISH: { en: "Strongly bearish", ur: "\u0645\u0636\u0628\u0648\u0637 \u0645\u0646\u062F\u06CC" }
};
var sg = (n) => n > 0 ? `+${n.toFixed(1)}` : `${n.toFixed(1)}`;
var DAYS2 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var pkt2 = (at) => {
  const d = new Date(at + 5 * 36e5);
  const h = d.getUTCHours();
  return `${DAYS2[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
var SHORT_TERM_PILLARS = /* @__PURE__ */ new Set(["risk", "sentiment", "derivatives", "external"]);
var FAST = /* @__PURE__ */ new Set(["risk", "sentiment", "derivatives", "external", "dollar"]);
var dayFactor = (id) => FAST.has(id) ? 2 : id === "positioning" ? 0.5 : 1;
function pillarsUsed(a, h) {
  const out = [];
  for (const p of a.pillars) {
    if (p.score === null || p.weight <= 0 || p.coverage <= 0) continue;
    if (h === "long" && SHORT_TERM_PILLARS.has(p.id)) continue;
    out.push({ id: p.id, name: p.name, score: p.score, w: p.weight * (h === "short" ? 0.5 + 0.5 * Math.min(1, p.coverage) : 1) * (h === "daily" ? dayFactor(p.id) : 1) });
  }
  return out;
}
var blend = (u) => {
  const tw = u.reduce((s, x) => s + x.w, 0);
  return tw ? r1(clamp2(u.reduce((s, x) => s + x.score * x.w, 0) / tw)) : null;
};
function assetHorizon(a, h) {
  if (a.score === null || a.confidence < 25) return { score: null, used: [] };
  const used = pillarsUsed(a, h);
  if (h === "short") return { score: a.score, used };
  return { score: blend(used), used };
}
function conviction(score, parts, conf) {
  if (score === null) return "none";
  if (Math.abs(score) < 10) return "low";
  const tw = parts.reduce((s, u) => s + u.w, 0) || 1;
  const agree = parts.filter((u) => Math.sign(u.score) === Math.sign(score) && Math.abs(u.score) >= 5).reduce((s, u) => s + u.w, 0) / tw;
  if (conf >= 70 && agree >= 0.7 && Math.abs(score) >= 30) return "high";
  if (conf >= 50 && agree >= 0.55) return "medium";
  return "low";
}
var CONV = {
  high: { en: "High conviction \u2014 most drivers agree and data is fresh.", ur: "\u0627\u0639\u062A\u0645\u0627\u062F \u0632\u06CC\u0627\u062F\u06C1 \u2014 \u0632\u06CC\u0627\u062F\u06C1 \u062A\u0631 \u0639\u0648\u0627\u0645\u0644 \u0627\u06CC\u06A9 \u0633\u0645\u062A \u0645\u06CC\u06BA \u06C1\u06CC\u06BA \u0627\u0648\u0631 \u0688\u06CC\u0679\u0627 \u062A\u0627\u0632\u06C1 \u06C1\u06D2\u06D4" },
  medium: { en: "Medium conviction \u2014 the lean is real but some drivers disagree or data is partly missing.", ur: "\u0627\u0639\u062A\u0645\u0627\u062F \u062F\u0631\u0645\u06CC\u0627\u0646\u06C1 \u2014 \u0631\u062C\u062D\u0627\u0646 \u0645\u0648\u062C\u0648\u062F \u06C1\u06D2 \u0645\u06AF\u0631 \u06A9\u0686\u06BE \u0639\u0648\u0627\u0645\u0644 \u0645\u062E\u062A\u0644\u0641 \u06C1\u06CC\u06BA \u06CC\u0627 \u0688\u06CC\u0679\u0627 \u0627\u062F\u06BE\u0648\u0631\u0627 \u06C1\u06D2\u06D4" },
  low: { en: "Low conviction \u2014 weak or mixed evidence. Treat it as no strong edge.", ur: "\u0627\u0639\u062A\u0645\u0627\u062F \u06A9\u0645 \u2014 \u0634\u0648\u0627\u06C1\u062F \u06A9\u0645\u0632\u0648\u0631 \u06CC\u0627 \u0645\u0644\u06D2 \u062C\u0644\u06D2 \u06C1\u06CC\u06BA\u06D4 \u0627\u0633\u06D2 \u06A9\u0633\u06CC \u0645\u0636\u0628\u0648\u0637 \u0628\u0631\u062A\u0631\u06CC \u06A9\u06D2 \u0637\u0648\u0631 \u067E\u0631 \u0646\u06C1 \u0644\u06CC\u06BA\u06D4" },
  none: { en: "Not enough live data to call a direction.", ur: "\u0633\u0645\u062A \u0637\u06D2 \u06A9\u0631\u0646\u06D2 \u06A9\u06D2 \u0644\u06CC\u06D2 \u06A9\u0627\u0641\u06CC \u0644\u0627\u0626\u06CC\u0648 \u0688\u06CC\u0679\u0627 \u0646\u06C1\u06CC\u06BA\u06D4" }
};
function driverLines(a, used, sign, who, pair, n) {
  const tw = used.reduce((s, u) => s + u.w, 0) || 1;
  return used.slice().sort((x, y) => Math.abs(y.score * y.w) - Math.abs(x.score * x.w)).slice(0, n).map((u) => {
    const eff = u.score * sign;
    const flat = Math.abs(u.score) < 5;
    const share = Math.round(u.w / tw * 100);
    const best = a.pillars.find((p) => p.id === u.id)?.indicators?.filter((i) => i.score !== null && i.observation).sort((x, y) => Math.abs(y.score * y.effectiveWeight) - Math.abs(x.score * x.effectiveWeight))[0];
    const obs = best?.observation ? ` ${best.name}: ${Math.round(best.observation.actual * 100) / 100}${best.observation.unit || ""}.` : "";
    const tgt = pair || who;
    return {
      tone: flat ? "neutral" : eff > 0 ? "bull" : "bear",
      en: `${who} \xB7 ${u.name} (${share}% of this view): ${sg(u.score)} \u2014 ${flat ? `neutral for ${tgt}` : eff > 0 ? `supports ${tgt}` : `weighs on ${tgt}`}.${obs}`,
      ur: `${who} \xB7 ${u.name} (\u0627\u0633 \u0631\u0627\u0626\u06D2 \u06A9\u0627 ${share}%): ${sg(u.score)} \u2014 ${flat ? `${tgt} \u06A9\u06D2 \u0644\u06CC\u06D2 \u063A\u06CC\u0631 \u062C\u0627\u0646\u0628\u062F\u0627\u0631` : eff > 0 ? `${tgt} \u06A9\u0648 \u0633\u06C1\u0627\u0631\u0627` : `${tgt} \u067E\u0631 \u062F\u0628\u0627\u0624`}\u06D4${obs}`
    };
  });
}
function eventLines(s, assets, now, toMs, max, target) {
  const rel = s.upcoming.filter((u) => assets.includes(u.asset) && Date.parse(u.scheduledAt) > now && Date.parse(u.scheduledAt) <= now + toMs).sort((x, y) => (/high|3/i.test(y.importance) ? 1 : 0) - (/high|3/i.test(x.importance) ? 1 : 0) || Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt)).slice(0, max).sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
  return rel.map((u) => {
    const at = Date.parse(u.scheduledAt);
    const fe = u.forecast !== null ? ` Expected ${u.forecast}${u.previous !== null ? `, last ${u.previous}` : ""}.` : u.previous !== null ? ` Last ${u.previous}.` : "";
    const fu = u.forecast !== null ? ` \u0645\u062A\u0648\u0642\u0639 ${u.forecast}${u.previous !== null ? `\u060C \u067E\u0686\u06BE\u0644\u06CC ${u.previous}` : ""}\u06D4` : u.previous !== null ? ` \u067E\u0686\u06BE\u0644\u06CC ${u.previous}\u06D4` : "";
    return { tone: "info", at, en: `${u.title} (${u.asset}) \u2014 ${pkt2(at)} Pakistan time.${fe} A surprise can move ${target} within minutes.`, ur: `${u.title} (${u.asset}) \u2014 ${pkt2(at)} \u067E\u0627\u06A9\u0633\u062A\u0627\u0646\u06CC \u0648\u0642\u062A\u06D4${fu} \u063A\u06CC\u0631 \u0645\u062A\u0648\u0642\u0639 \u0646\u062A\u06CC\u062C\u06C1 ${target} \u06A9\u0648 \u0645\u0646\u0679\u0648\u06BA \u0645\u06CC\u06BA \u06C1\u0644\u0627 \u0633\u06A9\u062A\u0627 \u06C1\u06D2\u06D4` };
  });
}
function recentLines(s, assets, now) {
  return s.releases.filter((r) => (assets.includes(r.asset) || r.impacts.some((i) => assets.includes(i.asset))) && Date.parse(r.detectedAt) <= now && now - Date.parse(r.detectedAt) <= outlookWindows(now).elapsed).slice(0, 3).map((r) => ({
    tone: (r.indicatorScore ?? 0) > 0 ? "bull" : (r.indicatorScore ?? 0) < 0 ? "bear" : "neutral",
    en: `Just released: ${r.indicatorName} came in at ${r.actual}${r.forecast !== null ? ` vs ${r.forecast} expected` : ""}. ${r.verdict}`,
    ur: `\u0627\u0628\u06BE\u06CC \u062C\u0627\u0631\u06CC \u06C1\u0648\u0627: ${r.indicatorName} ${r.actual}${r.forecast !== null ? ` \u0631\u06C1\u0627\u060C \u062A\u0648\u0642\u0639 ${r.forecast}` : ""}\u06D4 ${r.verdict}`
  }));
}
function riskLines(score, parts) {
  if (score === null || Math.abs(score) < 10) return [{ tone: "neutral", en: "No clear lean: the next strong data surprise decides the direction.", ur: "\u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u062C\u06BE\u06A9\u0627\u0624 \u0646\u06C1\u06CC\u06BA: \u0627\u06AF\u0644\u0627 \u0645\u0636\u0628\u0648\u0637 \u0688\u06CC\u0679\u0627 \u0633\u0645\u062A \u0637\u06D2 \u06A9\u0631\u06D2 \u06AF\u0627\u06D4" }];
  const opp = parts.filter((u) => Math.sign(u.score) === -Math.sign(score) && Math.abs(u.score) >= 8).sort((x, y) => Math.abs(y.score * y.w) - Math.abs(x.score * x.w)).slice(0, 2);
  const out = opp.map((u) => ({ tone: "neutral", en: `Against this view: ${u.name} leans the other way (${sg(u.score)}).`, ur: `\u0627\u0633 \u0631\u0627\u0626\u06D2 \u06A9\u06D2 \u062E\u0644\u0627\u0641: ${u.name} \u0627\u0644\u0679\u06CC \u0633\u0645\u062A \u0645\u06CC\u06BA \u06C1\u06D2 (${sg(u.score)})\u06D4` }));
  out.push({ tone: "neutral", en: "Fundamentals set the lean, not the timing: technical levels, liquidity and surprise headlines can override them for hours or days.", ur: "\u0628\u0646\u06CC\u0627\u062F\u06CC \u0639\u0648\u0627\u0645\u0644 \u0631\u062C\u062D\u0627\u0646 \u0628\u062A\u0627\u062A\u06D2 \u06C1\u06CC\u06BA\u060C \u0648\u0642\u062A \u0646\u06C1\u06CC\u06BA: \u0679\u06CC\u06A9\u0646\u06CC\u06A9\u0644 \u0644\u06CC\u0648\u0644\u0632\u060C \u0644\u06CC\u06A9\u0648\u06CC\u0688\u06CC\u0679\u06CC \u0627\u0648\u0631 \u0627\u0686\u0627\u0646\u06A9 \u062E\u0628\u0631\u06CC\u06BA \u06AF\u06BE\u0646\u0679\u0648\u06BA \u06CC\u0627 \u062F\u0646\u0648\u06BA \u062A\u06A9 \u0627\u0646\u06C1\u06CC\u06BA \u0627\u0644\u0679 \u0633\u06A9\u062A\u06CC \u06C1\u06CC\u06BA\u06D4" });
  return out;
}
function outlookWindows(now) {
  const day3 = 864e5, local = now + 5 * 36e5, elapsed = local % day3;
  const weekday = (new Date(local).getUTCDay() + 6) % 7;
  return { elapsed, daily: day3 - elapsed - 1, short: (7 - weekday) * day3 - elapsed - 1, long: 30 * day3 };
}
var WINDOWS = {
  daily: {
    title: { en: "Today", ur: "\u0622\u062C" },
    window: { en: "Until midnight PKT", ur: "\u0622\u062F\u06BE\u06CC \u0631\u0627\u062A \u062A\u06A9 (\u067E\u0627\u06A9\u0633\u062A\u0627\u0646)" },
    ms: 24 * 36e5,
    max: 4,
    method: { en: "Same pillars and weights as the live score, but fast drivers (fear, dollar momentum, crowd, derivatives) count double and weekly positioning counts half.", ur: "\u0648\u06C1\u06CC \u0639\u0648\u0627\u0645\u0644 \u0627\u0648\u0631 \u0648\u0632\u0646 \u062C\u0648 \u0644\u0627\u0626\u06CC\u0648 \u0627\u0633\u06A9\u0648\u0631 \u0645\u06CC\u06BA \u06C1\u06CC\u06BA\u060C \u0645\u06AF\u0631 \u062A\u06CC\u0632 \u0639\u0648\u0627\u0645\u0644 (\u062E\u0648\u0641\u060C \u0688\u0627\u0644\u0631 \u06A9\u0627 \u0631\u062C\u062D\u0627\u0646\u060C \u0628\u06BE\u06CC\u0691\u060C \u0688\u06CC\u0631\u06CC\u0648\u06CC\u0679\u0648\u0632) \u062F\u06AF\u0646\u06D2 \u0627\u0648\u0631 \u06C1\u0641\u062A\u06C1 \u0648\u0627\u0631 \u067E\u0648\u0632\u06CC\u0634\u0646\u0646\u06AF \u0622\u062F\u06BE\u06CC \u06AF\u0646\u06CC \u062C\u0627\u062A\u06CC \u06C1\u06D2\u06D4" }
  },
  short: {
    title: { en: "This week", ur: "\u0627\u0633 \u06C1\u0641\u062A\u06D2" },
    window: { en: "Through Sunday PKT", ur: "\u0627\u062A\u0648\u0627\u0631 \u062A\u06A9 (\u067E\u0627\u06A9\u0633\u062A\u0627\u0646)" },
    ms: 7 * 24 * 36e5,
    max: 8,
    method: { en: "The full live fundamental score \u2014 identical to the number shown in the pair lists.", ur: "\u0645\u06A9\u0645\u0644 \u0644\u0627\u0626\u06CC\u0648 \u0628\u0646\u06CC\u0627\u062F\u06CC \u0627\u0633\u06A9\u0648\u0631 \u2014 \u0628\u0627\u0644\u06A9\u0644 \u0648\u06C1\u06CC \u0646\u0645\u0628\u0631 \u062C\u0648 \u067E\u06CC\u0626\u0631 \u0644\u0633\u0679 \u0645\u06CC\u06BA \u062F\u06A9\u06BE\u0627\u06CC\u0627 \u062C\u0627\u062A\u0627 \u06C1\u06D2\u06D4" }
  },
  long: {
    title: { en: "Long-term", ur: "\u0637\u0648\u06CC\u0644 \u0645\u062F\u062A\u06CC" },
    window: { en: "Weeks to months", ur: "\u06C1\u0641\u062A\u06D2 \u0633\u06D2 \u0645\u06C1\u06CC\u0646\u06D2" },
    ms: 30 * 24 * 36e5,
    max: 5,
    method: { en: "Structural pillars only (monetary policy, inflation, labour, growth, real rates, supply/demand, institutional positioning). Fear, crowd and derivatives are excluded \u2014 identical to the rankings long-term score.", ur: "\u0635\u0631\u0641 \u0633\u0627\u062E\u062A\u06CC \u0639\u0648\u0627\u0645\u0644 (\u0645\u0627\u0646\u06CC\u0679\u0631\u06CC \u067E\u0627\u0644\u06CC\u0633\u06CC\u060C \u0645\u06C1\u0646\u06AF\u0627\u0626\u06CC\u060C \u0631\u0648\u0632\u06AF\u0627\u0631\u060C \u0646\u0645\u0648\u060C \u062D\u0642\u06CC\u0642\u06CC \u0631\u06CC\u0679\u0633\u060C \u0633\u067E\u0644\u0627\u0626\u06CC/\u0688\u06CC\u0645\u0627\u0646\u0688\u060C \u0627\u062F\u0627\u0631\u06C1 \u062C\u0627\u062A\u06CC \u067E\u0648\u0632\u06CC\u0634\u0646\u0646\u06AF)\u06D4 \u062E\u0648\u0641\u060C \u0628\u06BE\u06CC\u0691 \u0627\u0648\u0631 \u0688\u06CC\u0631\u06CC\u0648\u06CC\u0679\u0648\u0632 \u0634\u0627\u0645\u0644 \u0646\u06C1\u06CC\u06BA \u2014 \u0631\u06CC\u064E\u0646\u06A9\u0646\u06AF \u06A9\u06D2 \u0637\u0648\u06CC\u0644 \u0645\u062F\u062A\u06CC \u0627\u0633\u06A9\u0648\u0631 \u06A9\u06D2 \u0639\u06CC\u0646 \u0645\u0637\u0627\u0628\u0642\u06D4" }
  }
};
var DISCLAIMER2 = {
  en: "Built automatically from live public data (FRED yields, dollar index, volatility, COT, economic calendar, options gamma). It states the fundamental lean and how strong the evidence is. No method can guarantee a market outcome \u2014 it is not a price target or trade signal.",
  ur: "\u06CC\u06C1 \u0639\u0648\u0627\u0645\u06CC \u0644\u0627\u0626\u06CC\u0648 \u0688\u06CC\u0679\u0627 (FRED \u06CC\u06CC\u0644\u0688\u0632\u060C \u0688\u0627\u0644\u0631 \u0627\u0646\u0688\u06CC\u06A9\u0633\u060C \u0627\u062A\u0627\u0631 \u0686\u0691\u06BE\u0627\u0624\u060C COT\u060C \u0645\u0639\u0627\u0634\u06CC \u06A9\u06CC\u0644\u0646\u0688\u0631\u060C \u0622\u067E\u0634\u0646\u0632 \u06AF\u06CC\u0645\u0627) \u0633\u06D2 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0637\u0648\u0631 \u067E\u0631 \u0628\u0646\u062A\u0627 \u06C1\u06D2\u06D4 \u06CC\u06C1 \u0628\u0646\u06CC\u0627\u062F\u06CC \u0631\u062C\u062D\u0627\u0646 \u0627\u0648\u0631 \u0634\u0648\u0627\u06C1\u062F \u06A9\u06CC \u0645\u0636\u0628\u0648\u0637\u06CC \u0628\u062A\u0627\u062A\u0627 \u06C1\u06D2\u06D4 \u06A9\u0648\u0626\u06CC \u0637\u0631\u06CC\u0642\u06C1 \u0645\u0627\u0631\u06A9\u06CC\u0679 \u06A9\u06D2 \u0646\u062A\u06CC\u062C\u06D2 \u06A9\u06CC \u0636\u0645\u0627\u0646\u062A \u0646\u06C1\u06CC\u06BA \u062F\u06D2 \u0633\u06A9\u062A\u0627 \u2014 \u06CC\u06C1 \u0642\u06CC\u0645\u062A \u06A9\u0627 \u06C1\u062F\u0641 \u06CC\u0627 \u0633\u06AF\u0646\u0644 \u0646\u06C1\u06CC\u06BA\u06D4"
};
function buildOutlook(s, symRaw, now = Date.now()) {
  const sym = symRaw.toUpperCase().replace("/", "");
  const pair = s.pairs.find((p) => p.symbol === sym);
  const bySym = new Map(s.assets.map((a) => [a.symbol, a]));
  let base, quote, display, conf;
  if (pair) {
    base = bySym.get(pair.base);
    quote = pair.assetClass === "FOREX" ? bySym.get(pair.quote) : void 0;
    display = pair.display;
    conf = pair.confidence;
    if (!base) return null;
  } else {
    base = bySym.get(sym);
    if (!base) return null;
    display = base.symbol;
    conf = base.confidence;
  }
  const involved = [base.symbol, ...quote ? [quote.symbol] : [], ...base.assetClass !== "FOREX" ? ["USD"] : []];
  const horizons = ["daily", "short", "long"].map((h) => {
    const B2 = assetHorizon(base, h);
    const Q = quote ? assetHorizon(quote, h) : null;
    let score;
    let parts;
    if (quote) {
      score = B2.score !== null && Q?.score != null ? r1((B2.score - Q.score) / 2) : null;
      if (h === "short" && pair) score = pair.score;
      parts = [...B2.used, ...(Q?.used || []).map((u) => ({ ...u, score: -u.score }))];
    } else {
      score = h === "short" && pair ? pair.score : B2.score;
      parts = B2.used;
    }
    if (conf < 25 || pair && pair.score === null || base.score === null || quote?.score === null) {
      score = null;
      parts = [];
    }
    const cv = conviction(score, parts, conf);
    const bias = score === null ? null : biasOf(score);
    const lean = bias ? LEAN[bias] : { en: "No call", ur: "\u06A9\u0648\u0626\u06CC \u0631\u0627\u0626\u06D2 \u0646\u06C1\u06CC\u06BA" };
    const W = WINDOWS[h];
    const headline = score === null ? CONV.none : { en: `${display} ${W.title.en}: ${lean.en} (${sg(score)} on a -100\u2026+100 scale). ${CONV[cv].en}`, ur: `${display} ${W.title.ur}: ${lean.ur} (${sg(score)}\u060C \u067E\u06CC\u0645\u0627\u0646\u06C1 -100\u2026+100)\u06D4 ${CONV[cv].ur}` };
    const drivers = quote ? [...driverLines(base, B2.used, 1, base.symbol, display, 3), ...driverLines(quote, Q.used, -1, quote.symbol, display, 3)] : driverLines(base, B2.used, 1, base.symbol, null, h === "long" ? 4 : 5);
    const events = eventLines(s, involved, now, outlookWindows(now)[h], W.max, display);
    if (h === "daily") events.unshift(...recentLines(s, involved, now));
    return { horizon: h, title: W.title, window: W.window, score, bias, lean, conviction: cv, headline, drivers, events, risks: riskLines(score, parts), method: W.method };
  });
  return { symbol: sym, display, generatedAt: s.generatedAt, dataConfidence: conf, horizons, overlay: [], disclaimer: DISCLAIMER2 };
}
function gexSymbolFor(feed, pairSymbol) {
  return feed.find((x) => x.feed === pairSymbol)?.sym ?? null;
}
function gexOverlay(g, display) {
  const r = g.result;
  const age = Math.max(0, Math.round((Date.now() - g.fetchedAt) / 6e4));
  const reg = r.regime === "negative" ? { tone: "info", en: `Gamma (GEX): NEGATIVE regime on ${display} \u2014 dealer hedging tends to amplify moves, so breakouts can run further and ranges are less reliable.`, ur: `\u06AF\u06CC\u0645\u0627 (GEX): ${display} \u067E\u0631 \u0645\u0646\u0641\u06CC \u0631\u06CC\u062C\u06CC\u0645 \u2014 \u0688\u06CC\u0644\u0631\u0632 \u06A9\u06CC \u06C1\u06CC\u062C\u0646\u06AF \u062D\u0631\u06A9\u062A \u06A9\u0648 \u0628\u0691\u06BE\u0627\u062A\u06CC \u06C1\u06D2\u060C \u0627\u0633 \u0644\u06CC\u06D2 \u0628\u0631\u06CC\u06A9 \u0622\u0624\u0679 \u0622\u06AF\u06D2 \u062A\u06A9 \u062C\u0627 \u0633\u06A9\u062A\u06D2 \u06C1\u06CC\u06BA \u0627\u0648\u0631 \u0631\u06CC\u0646\u062C \u06A9\u0645 \u0642\u0627\u0628\u0644\u0650 \u0627\u0639\u062A\u0645\u0627\u062F \u06C1\u0648\u062A\u06CC \u06C1\u06D2\u06D4` } : r.regime === "positive" ? { tone: "info", en: `Gamma (GEX): POSITIVE regime on ${display} \u2014 dealer hedging tends to dampen moves, so price often stays in a range and spikes get faded.`, ur: `\u06AF\u06CC\u0645\u0627 (GEX): ${display} \u067E\u0631 \u0645\u062B\u0628\u062A \u0631\u06CC\u062C\u06CC\u0645 \u2014 \u0688\u06CC\u0644\u0631\u0632 \u06A9\u06CC \u06C1\u06CC\u062C\u0646\u06AF \u062D\u0631\u06A9\u062A \u06A9\u0648 \u062F\u0628\u0627\u062A\u06CC \u06C1\u06D2\u060C \u0627\u0633 \u0644\u06CC\u06D2 \u0642\u06CC\u0645\u062A \u0627\u06A9\u062B\u0631 \u0631\u06CC\u0646\u062C \u0645\u06CC\u06BA \u0631\u06C1\u062A\u06CC \u06C1\u06D2 \u0627\u0648\u0631 \u062A\u06CC\u0632 \u0627\u0686\u06BE\u0627\u0644 \u0648\u0627\u067E\u0633 \u0622\u062A\u06D2 \u06C1\u06CC\u06BA\u06D4` } : { tone: "info", en: `Gamma (GEX): mixed regime on ${display} \u2014 no strong dealer-hedging edge.`, ur: `\u06AF\u06CC\u0645\u0627 (GEX): ${display} \u067E\u0631 \u0645\u0644\u0627 \u062C\u0644\u0627 \u0631\u06CC\u062C\u06CC\u0645 \u2014 \u0688\u06CC\u0644\u0631\u0632 \u06A9\u06CC \u06C1\u06CC\u062C\u0646\u06AF \u06A9\u0627 \u06A9\u0648\u0626\u06CC \u0648\u0627\u0636\u062D \u0627\u062B\u0631 \u0646\u06C1\u06CC\u06BA\u06D4` };
  const pct2 = (lvl) => lvl === null || !g.spot ? null : (lvl / g.spot - 1) * 100;
  const fmt2 = (v) => v === null ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
  const em = r.expectedMove ? { en: ` Options imply about \xB1${(r.expectedMove.pct * 100).toFixed(2)}% by the next expiry (${r.expectedMove.dte} d).`, ur: ` \u0622\u067E\u0634\u0646\u0632 \u0627\u06AF\u0644\u06CC \u0627\u06CC\u06A9\u0633\u067E\u0627\u0626\u0631\u06CC (${r.expectedMove.dte} \u062F\u0646) \u062A\u06A9 \u062A\u0642\u0631\u06CC\u0628\u0627\u064B \xB1${(r.expectedMove.pct * 100).toFixed(2)}% \u06A9\u06CC \u062D\u0631\u06A9\u062A \u0638\u0627\u06C1\u0631 \u06A9\u0631\u062A\u06D2 \u06C1\u06CC\u06BA\u06D4` } : { en: "", ur: "" };
  const fresh = { en: `Data is ~15 min delayed${g.stale ? " and the last refresh failed, so it may be old" : ` (refreshed ${age} min ago)`}. Levels are places to watch, not entries.`, ur: `\u0688\u06CC\u0679\u0627 \u062A\u0642\u0631\u06CC\u0628\u0627\u064B 15 \u0645\u0646\u0679 \u062A\u0627\u062E\u06CC\u0631 \u0633\u06D2 \u06C1\u06D2${g.stale ? " \u0627\u0648\u0631 \u0622\u062E\u0631\u06CC \u0627\u067E\u0688\u06CC\u0679 \u0646\u0627\u06A9\u0627\u0645 \u0631\u06C1\u06CC\u060C \u0627\u0633 \u0644\u06CC\u06D2 \u067E\u0631\u0627\u0646\u0627 \u06C1\u0648 \u0633\u06A9\u062A\u0627 \u06C1\u06D2" : ` (${age} \u0645\u0646\u0679 \u067E\u06C1\u0644\u06D2 \u0627\u067E\u0688\u06CC\u0679)`}\u06D4 \u0644\u06CC\u0648\u0644\u0632 \u062F\u06CC\u06A9\u06BE\u0646\u06D2 \u06A9\u06CC \u062C\u06AF\u06C1\u06CC\u06BA \u06C1\u06CC\u06BA\u060C \u0627\u0646\u0679\u0631\u06CC \u0646\u06C1\u06CC\u06BA\u06D4` };
  const lv = g.convert?.inverse ? { tone: "info", en: `Levels are not shown for ${display}: its options market is a mirrored ETF.${em.en} ${fresh.en}`, ur: `${display} \u06A9\u06D2 \u0644\u06CC\u06D2 \u0644\u06CC\u0648\u0644\u0632 \u0646\u06C1\u06CC\u06BA \u062F\u06A9\u06BE\u0627\u0626\u06D2 \u062C\u0627\u062A\u06D2: \u0627\u0633 \u06A9\u06CC \u0622\u067E\u0634\u0646\u0632 \u0645\u0627\u0631\u06A9\u06CC\u0679 \u0627\u0644\u0679\u06CC \u0686\u0644\u0646\u06D2 \u0648\u0627\u0644\u0627 ETF \u06C1\u06D2\u06D4${em.ur} ${fresh.ur}` } : { tone: "info", en: `Gamma levels vs current price: flip ${fmt2(pct2(r.flip))}, call wall ${fmt2(pct2(r.callWall))}, put wall ${fmt2(pct2(r.putWall))}.${em.en} ${fresh.en}`, ur: `\u0645\u0648\u062C\u0648\u062F\u06C1 \u0642\u06CC\u0645\u062A \u06A9\u06D2 \u0645\u0642\u0627\u0628\u0644\u06D2 \u0645\u06CC\u06BA \u06AF\u06CC\u0645\u0627 \u0644\u06CC\u0648\u0644\u0632: \u0641\u0644\u067E ${fmt2(pct2(r.flip))}\u060C \u06A9\u0627\u0644 \u0648\u0627\u0644 ${fmt2(pct2(r.callWall))}\u060C \u067E\u0679 \u0648\u0627\u0644 ${fmt2(pct2(r.putWall))}\u06D4${em.ur} ${fresh.ur}` };
  return [reg, lv];
}

// server/gexEngine.ts
var RATE = 0.04;
var rateNow = RATE;
var getRate = () => rateNow;
var YEAR_MS = 365 * 24 * 36e5;
var SQRT2PI = Math.sqrt(2 * Math.PI);
var pdf = (x) => Math.exp(-0.5 * x * x) / SQRT2PI;
function cdf(x) {
  const s = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + s * y);
}
function quotePrice(c) {
  const { bid, ask, last: last2 } = c;
  if (bid && ask && bid > 0 && ask >= bid && ask - bid <= Math.max(0.35 * ask, 0.05)) return (bid + ask) / 2;
  return last2 && last2 > 0 ? last2 : null;
}
var timeTo = (exp, now) => Math.max((exp - now) / YEAR_MS, 1 / (365 * 24));
var dd = (S, K, T2, v, b) => {
  const sd = v * Math.sqrt(T2);
  const d1 = (Math.log(S / K) + (b + 0.5 * v * v) * T2) / sd;
  return { d1, d2: d1 - sd, sd };
};
function gbsDelta(S, K, T2, v, type, r, b) {
  const { d1 } = dd(S, K, T2, v, b);
  const cf = Math.exp((b - r) * T2);
  return type === "C" ? cf * cdf(d1) : cf * (cdf(d1) - 1);
}
function gbsGamma(S, K, T2, v, r, b) {
  if (!(S > 0 && K > 0 && T2 > 0 && v > 0)) return 0;
  const { d1, sd } = dd(S, K, T2, v, b);
  return Math.exp((b - r) * T2) * pdf(d1) / (S * sd);
}
function gbsVega(S, K, T2, v, r, b) {
  if (!(S > 0 && K > 0 && T2 > 0 && v > 0)) return 0;
  const { d1 } = dd(S, K, T2, v, b);
  return S * Math.exp((b - r) * T2) * pdf(d1) * Math.sqrt(T2);
}
function gbsVanna(S, K, T2, v, r, b) {
  if (!(S > 0 && K > 0 && T2 > 0 && v > 0)) return 0;
  const { d1, d2 } = dd(S, K, T2, v, b);
  return -Math.exp((b - r) * T2) * pdf(d1) * d2 / v;
}
function gbsCharmDay(S, K, T2, v, type, r, b) {
  if (!(S > 0 && K > 0 && T2 > 0 && v > 0)) return 0;
  const { d1 } = dd(S, K, T2, v, b);
  const cf = Math.exp((b - r) * T2);
  const dd1dT = (b + 0.5 * v * v) / (v * Math.sqrt(T2)) - d1 / (2 * T2);
  const delta = type === "C" ? cf * cdf(d1) : cf * (cdf(d1) - 1);
  return -((b - r) * delta + cf * pdf(d1) * dd1dT) / 365;
}
function impliedVolG(price, S, K, T2, type, r, b) {
  const df = Math.exp(-r * T2), cf = Math.exp((b - r) * T2);
  const intrinsic = Math.max(0, type === "C" ? S * cf - K * df : K * df - S * cf);
  if (!(price > intrinsic + 1e-6) || price < 5e-3) return null;
  const root = Math.sqrt(T2), ln = Math.log(S / K);
  const at = (v2) => {
    const sd = v2 * root;
    const d1 = (ln + (b + 0.5 * v2 * v2) * T2) / sd;
    const d2 = d1 - sd;
    return type === "C" ? S * cf * cdf(d1) - K * df * cdf(d2) : K * df * cdf(-d2) - S * cf * cdf(-d1);
  };
  let lo = 0.01, hi = 4;
  if (at(hi) < price) return null;
  for (let i = 0; i < 52; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) > price) hi = mid;
    else lo = mid;
  }
  const v = (lo + hi) / 2;
  return v > 0.015 && v < 3.9 ? v : null;
}
function impliedForward(pairs, S, T2, r) {
  const near = pairs.filter((x) => Math.abs(x.K / S - 1) <= 0.06).sort((a, b) => Math.abs(a.K - S) - Math.abs(b.K - S)).slice(0, 7);
  if (near.length < 2) return null;
  const f = near.map((x) => x.K + Math.exp(r * T2) * (x.c - x.p)).sort((a, b) => a - b);
  const m = f[Math.floor(f.length / 2)];
  return m > 0 && Math.abs(m / S - 1) < 0.1 ? m : null;
}
var dollar = (gamma, oi, S, mult = 100) => gamma * oi * mult * S * S * 0.01;
var MULT = 100;
var MIN_HOURS = 1;
async function computeGexGently(all, spot, now, opts = {}) {
  const g = gexSteps(all, spot, now, opts);
  for (; ; ) {
    const x = g.next();
    if (x.done) return x.value;
    await new Promise((next) => setImmediate(next));
  }
}
function* gexSteps(all, spot, now, opts) {
  const maxDays = opts.maxDays ?? 45;
  const band = opts.band ?? 0.18;
  const r = rateNow;
  const seen = /* @__PURE__ */ new Set();
  const ex = { expired: 0, beyondWindow: 0, outsideBand: 0, duplicates: 0 };
  const cs = [];
  for (const c of all) {
    if (!(c.oi > 0 && c.strike > 0)) continue;
    const dk = `${c.exp}:${c.strike}:${c.type}`;
    if (seen.has(dk)) {
      ex.duplicates++;
      continue;
    }
    seen.add(dk);
    if (c.exp <= now - 36e5) {
      ex.expired++;
      continue;
    }
    if (c.exp - now > maxDays * 864e5) {
      ex.beyondWindow++;
      continue;
    }
    if (Math.abs(c.strike / spot - 1) > band) {
      ex.outsideBand++;
      continue;
    }
    cs.push(c);
  }
  yield;
  const pairsBy = /* @__PURE__ */ new Map();
  for (const c of all) {
    if (c.exp <= now || c.exp - now > maxDays * 864e5) continue;
    const q = quotePrice(c);
    if (q === null) continue;
    const m = pairsBy.get(c.exp) || pairsBy.set(c.exp, /* @__PURE__ */ new Map()).get(c.exp);
    const e = m.get(c.strike) || {};
    if (c.type === "C") e.c = q;
    else e.p = q;
    m.set(c.strike, e);
  }
  const bBy = /* @__PURE__ */ new Map();
  let fromParity = 0, assumed = 0;
  const expSet = [...new Set(cs.map((c) => c.exp))];
  for (const e of expSet) {
    const T2 = timeTo(e, now);
    const m = pairsBy.get(e);
    const pairs = [];
    if (m) {
      for (const [K, v] of m) if (v.c !== void 0 && v.p !== void 0) pairs.push({ K, c: v.c, p: v.p });
    }
    const F2 = impliedForward(pairs, spot, T2, r);
    const b = F2 ? Math.log(F2 / spot) / T2 : r;
    if (F2 && Math.abs(b - r) <= 1) {
      bBy.set(e, { b, F: F2 });
      fromParity++;
    } else {
      bBy.set(e, { b: r, F: null });
      assumed++;
    }
  }
  const bOf = (e) => bBy.get(e).b;
  const key = (c) => `${c.exp}:${c.strike}`;
  const ivBy = /* @__PURE__ */ new Map();
  const groups = /* @__PURE__ */ new Map();
  for (const c of cs) {
    const k = key(c);
    (groups.get(k) || groups.set(k, []).get(k)).push(c);
  }
  let turn = 0;
  for (const [k, g] of groups) {
    if (++turn % 250 === 0) yield;
    const first = g[0];
    const T2 = timeTo(first.exp, now);
    const b = bOf(first.exp);
    const want = first.strike >= spot ? "C" : "P";
    const ordered = [...g].sort((a, b2) => (a.type === want ? -1 : 1) - (b2.type === want ? -1 : 1));
    for (const c of ordered) {
      const p = quotePrice(c);
      if (p === null) continue;
      const v = impliedVolG(p, spot, c.strike, T2, c.type, r, b);
      if (v !== null) {
        ivBy.set(k, v);
        break;
      }
    }
  }
  const used = cs.filter((c) => ivBy.has(key(c)));
  const mult = (c) => c.mult ?? MULT;
  const gammaOf = (c, S) => dollar(gbsGamma(S, c.strike, timeTo(c.exp, now), ivBy.get(key(c)), r, bOf(c.exp)), c.oi, S, mult(c));
  const byStrike = /* @__PURE__ */ new Map();
  const byExp = /* @__PURE__ */ new Map();
  yield;
  let callOi = 0, putOi = 0, callGex = 0, putGex = 0, vannaNet = 0, charmNet = 0, deltaNet = 0, vegaNet = 0;
  for (const c of used) {
    const v = ivBy.get(key(c));
    const T2 = timeTo(c.exp, now);
    const b = bOf(c.exp);
    const m = mult(c);
    const g = gammaOf(c, spot);
    const sgn2 = c.type === "C" ? 1 : -1;
    vannaNet += sgn2 * gbsVanna(spot, c.strike, T2, v, r, b) * 0.01 * c.oi * m * spot;
    charmNet += sgn2 * gbsCharmDay(spot, c.strike, T2, v, c.type, r, b) * c.oi * m * spot;
    deltaNet += sgn2 * gbsDelta(spot, c.strike, T2, v, c.type, r, b) * c.oi * m * spot;
    vegaNet += sgn2 * gbsVega(spot, c.strike, T2, v, r, b) * 0.01 * c.oi * m;
    const row = byStrike.get(c.strike) || { strike: c.strike, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    if (c.type === "C") {
      row.call += g;
      row.callOi += c.oi;
      callOi += c.oi;
      callGex += g;
    } else {
      row.put -= g;
      row.putOi += c.oi;
      putOi += c.oi;
      putGex -= g;
    }
    row.net = row.call + row.put;
    row.abs = row.call - row.put;
    byStrike.set(c.strike, row);
    const e = byExp.get(c.exp) || { net: 0, abs: 0, oi: 0, n: 0 };
    e.net += c.type === "C" ? g : -g;
    e.abs += g;
    e.oi += c.oi;
    e.n++;
    byExp.set(c.exp, e);
  }
  for (const c of cs) if (!ivBy.has(key(c))) {
    if (c.type === "C") callOi += c.oi;
    else putOi += c.oi;
  }
  yield;
  const rows = [...byStrike.values()].sort((a, b) => a.strike - b.strike);
  const totalNet = callGex + putGex;
  const totalAbs = callGex - putGex;
  const book = used.map((c) => {
    const v = ivBy.get(key(c)), T2 = timeTo(c.exp, now), b = bOf(c.exp);
    return { K: c.strike, sd: v * Math.sqrt(T2), drift: (b + 0.5 * v * v) * T2, cf: Math.exp((b - r) * T2), oi: c.oi, m: mult(c), call: c.type === "C" };
  });
  const netAt = (S) => {
    let n = 0;
    for (const c of book) {
      const g = S > 0 && c.sd > 0 ? dollar(c.cf * pdf((Math.log(S / c.K) + c.drift) / c.sd) / (S * c.sd), c.oi, S, c.m) : 0;
      n += c.call ? g : -g;
    }
    return n;
  };
  const scan = [];
  for (let i = -60; i <= 60; i++) {
    const S = spot * (1 + i * 25e-4);
    scan.push({ spot: S, net: netAt(S) });
    if (i % 4 === 0) yield;
  }
  const profile = scan.slice(20, 101);
  const flips = [];
  for (let i = 1; i < scan.length; i++) {
    const a = scan[i - 1], c = scan[i];
    if (!(a.net < 0 && c.net > 0 || a.net > 0 && c.net < 0)) continue;
    let lo = a.spot, hi = c.spot, nLo = a.net;
    for (let k = 0; k < 40; k++) {
      if (k % 4 === 0) yield;
      const mid = (lo + hi) / 2;
      const nm = netAt(mid);
      if (nm > 0 === nLo > 0) {
        lo = mid;
        nLo = nm;
      } else hi = mid;
    }
    flips.push((lo + hi) / 2);
  }
  const flip = flips.length ? flips.reduce((m2, x) => Math.abs(x - spot) < Math.abs(m2 - spot) ? x : m2) : null;
  const flipStatus = flips.length === 0 ? "none" : flips.length === 1 ? "found" : "multiple";
  const near = rows.filter((x) => Math.abs(x.strike / spot - 1) <= 0.1);
  const up = near.filter((x) => x.strike >= spot * 0.9995), dn = near.filter((x) => x.strike <= spot * 1.0005);
  const callWall = up.length ? up.reduce((m2, x) => x.call > m2.call ? x : m2).strike : null;
  const putWall = dn.length ? dn.reduce((m2, x) => x.put < m2.put ? x : m2).strike : null;
  const magnet = near.length ? near.reduce((m2, x) => x.abs > m2.abs ? x : m2).strike : null;
  const painOf = (list) => {
    const ks = [...new Set(list.map((c) => c.strike))].sort((a, b2) => a - b2);
    let best = null, lowest = Infinity;
    for (const K of ks) {
      let t = 0;
      for (const c of list) t += c.oi * mult(c) * (c.type === "C" ? Math.max(0, K - c.strike) : Math.max(0, c.strike - K));
      if (t < lowest) {
        lowest = t;
        best = K;
      }
    }
    return best;
  };
  yield;
  const maxPain = painOf(cs);
  yield;
  const ivOfExp = (e, c0) => {
    const a = used.filter((c) => c.exp === e).sort((x, y) => Math.abs(x.strike - spot) - Math.abs(y.strike - spot))[0];
    return a ? ivBy.get(key(a)) ?? null : c0 ? null : null;
  };
  const expiries = [...byExp.entries()].sort((a, b2) => a[0] - b2[0]).map(([exp, e]) => ({ exp, dte: Math.max(0, Math.round((exp - now) / 864e5 * 10) / 10), net: e.net, abs: e.abs, oi: e.oi, maxPain: painOf(cs.filter((c) => c.exp === exp)), forward: bBy.get(exp)?.F ?? null, carryFromParity: !!bBy.get(exp)?.F, iv: ivOfExp(exp), contracts: e.n }));
  let expectedMove = null;
  let ivAtm = null;
  const firstExp = expiries.find((e) => e.dte >= 0.5) || expiries[0];
  if (firstExp) {
    const atm = used.filter((c) => c.exp === firstExp.exp).sort((a, b2) => Math.abs(a.strike - spot) - Math.abs(b2.strike - spot))[0];
    if (atm) {
      const k = atm.strike;
      const c = used.find((x) => x.exp === firstExp.exp && x.strike === k && x.type === "C");
      const p = used.find((x) => x.exp === firstExp.exp && x.strike === k && x.type === "P");
      const pc = c && quotePrice(c);
      const pp = p && quotePrice(p);
      ivAtm = ivBy.get(key(atm)) ?? null;
      if (pc && pp) {
        const abs = pc + pp;
        expectedMove = { pct: abs / spot, abs, dte: firstExp.dte };
      }
    }
  }
  const nearAbs = expiries.filter((e) => e.dte <= 2).reduce((a, e) => a + e.abs, 0);
  const atSpot = profile[40]?.net ?? totalNet;
  const regime = Math.abs(atSpot) < 0.04 * totalAbs ? "neutral" : atSpot > 0 ? "positive" : "negative";
  yield;
  const lo1 = netAt(spot * 0.99), hi1 = netAt(spot * 1.01);
  const uncertain = lo1 > 0 !== hi1 > 0 && lo1 !== 0 && hi1 !== 0;
  const scenarios = { classic: totalNet, customersLong: -totalAbs, customersShort: totalAbs, agree: false };
  scenarios.agree = Math.sign(scenarios.customersLong) === Math.sign(scenarios.customersShort);
  const withOi = cs.length;
  const oiAll = cs.reduce((a, c) => a + c.oi, 0);
  const oiIv = used.reduce((a, c) => a + c.oi, 0);
  const flags = [];
  if (assumed > 0) flags.push(`${assumed} of ${expSet.length} expiries had no usable put-call parity pair, so zero carry was assumed for them`);
  if (cs.length - used.length > 0) flags.push(`${cs.length - used.length} contracts had no usable price or volatility and are excluded from gamma (still counted for open interest and Max Pain)`);
  if (ex.duplicates) flags.push(`${ex.duplicates} duplicate contracts were removed`);
  if (used.length < 40) flags.push("few priced contracts: treat levels with extra care");
  const quality = {
    received: all.filter((c) => c.oi > 0 && c.strike > 0).length,
    eligible: cs.length,
    excluded: ex,
    noIv: cs.length - used.length,
    oiCoverage: all.length ? cs.length / Math.max(1, all.filter((c) => c.oi > 0 && c.strike > 0).length - ex.duplicates) : 0,
    ivCoverage: withOi ? used.length / withOi : 0,
    ivCoverageByOi: oiAll ? oiIv / oiAll : 0,
    carry: { expiries: expSet.length, fromParity, assumedZero: assumed },
    params: { maxDays, band, rate: r, contractMultiplier: MULT, minHours: MIN_HOURS },
    flags
  };
  const eList = expiries.slice(0, 10);
  const heat = eList.map((e) => {
    const m = /* @__PURE__ */ new Map();
    for (const c of used) if (c.exp === e.exp && Math.abs(c.strike / spot - 1) <= 0.08) m.set(c.strike, (m.get(c.strike) || 0) + (c.type === "C" ? 1 : -1) * gammaOf(c, spot));
    return { exp: e.exp, dte: e.dte, cells: [...m.entries()].sort((a, b2) => a[0] - b2[0]).map(([strike, net]) => ({ strike, net })) };
  });
  const skew = eList.slice(0, 2).map((e) => {
    const pts = [...new Set(used.filter((c) => c.exp === e.exp && Math.abs(c.strike / spot - 1) <= 0.12).map((c) => c.strike))].sort((a, b2) => a - b2).map((k) => ({ strike: k, iv: ivBy.get(`${e.exp}:${k}`) }));
    return { exp: e.exp, dte: e.dte, pts };
  });
  return { heat, skew, spot, asOf: now, contracts: cs.length, used: used.length, expiries, totalNet, totalAbs, callGex, putGex, rows, profile, callWall, putWall, flip, magnet, maxPain, pcrOi: callOi ? putOi / callOi : 0, callOi, putOi, expectedMove, nearTermShare: totalAbs ? nearAbs / totalAbs : 0, regime, ivAtm, vannaNet, charmNet, deltaNet, vegaNet, flips, flipStatus, uncertain, scenarios, quality };
}
function readout(g) {
  const f = (n) => n === null ? "n/a" : n >= 1e3 ? n.toFixed(0) : n.toFixed(2);
  const lines = [];
  let headline = "Mixed gamma: no strong dealer-hedging edge right now.";
  let bias = "Neutral";
  if (g.regime === "positive") {
    headline = "Positive gamma: dealer hedging tends to dampen moves, so price often stays in a range and spikes get faded.";
    bias = "Range / mean-reversion";
  }
  if (g.regime === "negative") {
    headline = "Negative gamma: dealer hedging tends to amplify moves, so breakouts and sell-offs can travel further.";
    bias = "Momentum / wider swings";
  }
  if (g.flip !== null) {
    const above = g.spot >= g.flip;
    lines.push(`Gamma flip ${f(g.flip)}: price is ${above ? "above" : "below"} it by ${Math.abs((g.spot / g.flip - 1) * 100).toFixed(2)}%. ${above ? "Losing this level would move the market toward the negative-gamma side." : "Reclaiming this level would move the market toward the positive-gamma side."}`);
  }
  if (g.callWall !== null) lines.push(`Call wall ${f(g.callWall)}: the strike with the most call gamma. Price often slows or reverses here in positive gamma; a clean break can speed up.`);
  if (g.putWall !== null) lines.push(`Put wall ${f(g.putWall)}: the strike with the most put gamma. Watch for a bounce or, if it breaks, a faster drop.`);
  if (g.magnet !== null) lines.push(`Biggest gamma strike ${f(g.magnet)}: price tends to gravitate to it into expiry.`);
  if (g.expectedMove) lines.push(`Options imply about \xB1${(g.expectedMove.pct * 100).toFixed(2)}% (\xB1${f(g.expectedMove.abs)}) by the next expiry (${g.expectedMove.dte} days).`);
  if (Number.isFinite(g.vannaNet) && g.vannaNet !== 0) lines.push(g.vannaNet > 0 ? "Vanna is positive: if implied volatility keeps falling, dealer hedging tends to add buying (a tailwind); a volatility spike would reverse that." : "Vanna is negative: if implied volatility falls, dealer hedging tends to add selling; a volatility spike would add buying pressure.");
  if (Number.isFinite(g.charmNet) && g.charmNet !== 0) lines.push(g.charmNet > 0 ? "Charm is positive: as time passes into expiry, dealer hedging tends to add buying (often felt into weekends and expiry days)." : "Charm is negative: as time passes into expiry, dealer hedging tends to add selling.");
  if (g.nearTermShare > 0.4) lines.push(`${Math.round(g.nearTermShare * 100)}% of the gamma expires within 2 days, so these levels can change fast and reset after expiry.`);
  lines.push("A level is a place to watch, not an entry. Wait for your own confirmation (structure break, rejection, retest) before acting.");
  return { headline, bias, lines };
}
function mergeGex(parts, base) {
  const grid = /* @__PURE__ */ new Map();
  const f = (r) => base / r.spot;
  for (const r of parts) for (const row of r.rows) {
    const k = Math.round(row.strike * f(r) * 2) / 2;
    const a = grid.get(k) || { strike: k, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    a.call += row.call;
    a.put += row.put;
    a.callOi += row.callOi;
    a.putOi += row.putOi;
    a.net = a.call + a.put;
    a.abs = a.call - a.put;
    grid.set(k, a);
  }
  const rows = [...grid.values()].sort((a, b) => a.strike - b.strike);
  const n = Math.min(...parts.map((p) => p.profile.length));
  const profile = Array.from({ length: n }, (_, i) => ({ spot: base * (1 + (i - 40) * 25e-4), net: parts.reduce((a, p) => a + p.profile[i].net, 0) }));
  let flip = null;
  let best = Infinity;
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1], b = profile[i];
    if (a.net <= 0 && b.net > 0 || a.net >= 0 && b.net < 0) {
      const x = a.spot + (b.spot - a.spot) * (0 - a.net) / (b.net - a.net);
      if (Math.abs(x - base) < best) {
        best = Math.abs(x - base);
        flip = x;
      }
    }
  }
  const near = rows.filter((r) => Math.abs(r.strike / base - 1) <= 0.1);
  const up = near.filter((r) => r.strike >= base * 0.9995), dn = near.filter((r) => r.strike <= base * 1.0005);
  const callWall = up.length ? up.reduce((m, r) => r.call > m.call ? r : m).strike : null;
  const putWall = dn.length ? dn.reduce((m, r) => r.put < m.put ? r : m).strike : null;
  const magnet = near.length ? near.reduce((m, r) => r.abs > m.abs ? r : m).strike : null;
  let maxPain = null;
  let pain = Infinity;
  for (const r of rows) {
    let t = 0;
    for (const o of rows) t += o.callOi * Math.max(0, r.strike - o.strike) + o.putOi * Math.max(0, o.strike - r.strike);
    if (t < pain) {
      pain = t;
      maxPain = r.strike;
    }
  }
  const exp = /* @__PURE__ */ new Map();
  for (const r of parts) for (const e of r.expiries) {
    const a = exp.get(e.exp) || { exp: e.exp, dte: e.dte, net: 0, abs: 0, oi: 0, maxPain: null, forward: null, carryFromParity: false, iv: null, contracts: 0 };
    a.net += e.net;
    a.abs += e.abs;
    a.oi += e.oi;
    a.contracts += e.contracts;
    a.iv = a.iv ?? e.iv;
    exp.set(e.exp, a);
  }
  const expiries = [...exp.values()].sort((a, b) => a.exp - b.exp);
  const totalNet = parts.reduce((a, p) => a + p.totalNet, 0), totalAbs = parts.reduce((a, p) => a + p.totalAbs, 0);
  const lead = [...parts].sort((a, b) => b.callOi + b.putOi - (a.callOi + a.putOi))[0];
  const em = lead.expectedMove ? { pct: lead.expectedMove.pct, abs: lead.expectedMove.pct * base, dte: lead.expectedMove.dte } : null;
  const callOi = parts.reduce((a, p) => a + p.callOi, 0), putOi = parts.reduce((a, p) => a + p.putOi, 0);
  const nearAbs = expiries.filter((e) => e.dte <= 2).reduce((a, e) => a + e.abs, 0);
  const atSpot = profile[40]?.net ?? totalNet;
  return {
    spot: base,
    asOf: Math.max(...parts.map((p) => p.asOf)),
    contracts: parts.reduce((a, p) => a + p.contracts, 0),
    used: parts.reduce((a, p) => a + p.used, 0),
    expiries,
    totalNet,
    totalAbs,
    callGex: parts.reduce((a, p) => a + p.callGex, 0),
    putGex: parts.reduce((a, p) => a + p.putGex, 0),
    rows,
    profile,
    callWall,
    putWall,
    flip,
    magnet,
    maxPain,
    pcrOi: callOi ? putOi / callOi : 0,
    callOi,
    putOi,
    expectedMove: em,
    nearTermShare: totalAbs ? nearAbs / totalAbs : 0,
    regime: Math.abs(atSpot) < 0.04 * totalAbs ? "neutral" : atSpot > 0 ? "positive" : "negative",
    ivAtm: lead.ivAtm,
    vannaNet: parts.reduce((a, p) => a + (p.vannaNet || 0), 0),
    charmNet: parts.reduce((a, p) => a + (p.charmNet || 0), 0),
    deltaNet: parts.reduce((a, p) => a + (p.deltaNet || 0), 0),
    vegaNet: parts.reduce((a, p) => a + (p.vegaNet || 0), 0),
    scenarios: { classic: totalNet, customersLong: -totalAbs, customersShort: totalAbs, agree: false },
    uncertain: parts.some((p) => p.uncertain) || void 0,
    flipStatus: flip === null ? "none" : "found",
    quality: lead.quality ? { ...lead.quality, eligible: parts.reduce((a, p) => a + (p.quality?.eligible || 0), 0), received: parts.reduce((a, p) => a + (p.quality?.received || 0), 0), noIv: parts.reduce((a, p) => a + (p.quality?.noIv || 0), 0), flags: [...new Set(parts.flatMap((p) => p.quality?.flags || []))].concat("combined from several chains: strikes rescaled by spot ratio (an approximation of the ETF-to-spot link)") } : void 0
  };
}

// server/dataPath.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var import_os = __toESM(require("os"), 1);
var import_node_crypto = require("node:crypto");
var resolvedDataDir = null;
function getDataDir() {
  if (resolvedDataDir) return resolvedDataDir;
  const cwdData = import_path.default.join(process.cwd(), "data");
  let isCwdWritable = false;
  try {
    if (!import_fs.default.existsSync(cwdData)) {
      import_fs.default.mkdirSync(cwdData, { recursive: true });
    }
    const testFile = import_path.default.join(cwdData, `.test_write_${Date.now()}`);
    import_fs.default.writeFileSync(testFile, "1");
    import_fs.default.unlinkSync(testFile);
    isCwdWritable = true;
  } catch {
    isCwdWritable = false;
  }
  if (isCwdWritable && !process.env.VERCEL) {
    resolvedDataDir = cwdData;
    return resolvedDataDir;
  }
  const tmpData = import_path.default.join(import_os.default.tmpdir(), "primepipfx_data");
  try {
    if (!import_fs.default.existsSync(tmpData)) {
      import_fs.default.mkdirSync(tmpData, { recursive: true });
    }
  } catch (e) {
    console.warn("[DATA] Error creating tmpData dir:", e);
  }
  try {
    if (import_fs.default.existsSync(cwdData)) {
      const files2 = import_fs.default.readdirSync(cwdData);
      for (const file of files2) {
        const src = import_path.default.join(cwdData, file);
        const dest = import_path.default.join(tmpData, file);
        if (!import_fs.default.existsSync(dest)) {
          try {
            const stat = import_fs.default.statSync(src);
            if (stat.isFile()) {
              import_fs.default.copyFileSync(src, dest);
            }
          } catch {
          }
        }
      }
    }
  } catch (e) {
    console.warn("[DATA] Error copying seed data to tmp directory:", e);
  }
  resolvedDataDir = tmpData;
  return resolvedDataDir;
}
function ensureDataDir() {
  const dir = getDataDir();
  try {
    if (!import_fs.default.existsSync(dir)) {
      import_fs.default.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.warn("[DATA] ensureDataDir warning:", err);
  }
  return dir;
}
function getDataFilePath(filename) {
  return import_path.default.join(getDataDir(), filename);
}
var memoryFileCache = /* @__PURE__ */ new Map();
function safeReadJsonFile(filename, fallback) {
  const filePath = getDataFilePath(filename);
  try {
    if (import_fs.default.existsSync(filePath)) {
      const raw = import_fs.default.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (filename === "users.json" && !Array.isArray(parsed)) throw Error("Invalid account list");
      memoryFileCache.set(filename, raw);
      return parsed;
    }
  } catch (err) {
    if (filename === "users.json" || filename === "sessions.json") throw Error("Unable to read protected account file");
    console.warn(`[DATA] Error reading ${filename} from disk:`, err);
  }
  if (memoryFileCache.has(filename)) {
    try {
      return JSON.parse(memoryFileCache.get(filename));
    } catch {
    }
  }
  try {
    const seedPath = import_path.default.join(process.cwd(), "data", filename);
    if (import_fs.default.existsSync(seedPath)) {
      const raw = import_fs.default.readFileSync(seedPath, "utf8");
      memoryFileCache.set(filename, raw);
      return JSON.parse(raw);
    }
  } catch {
  }
  return fallback;
}
function safeWriteJsonFile(filename, data2) {
  const raw = JSON.stringify(data2, null, 2);
  if (filename === "users.json" || filename === "sessions.json") {
    const file = getDataFilePath(filename);
    const temp = file + "." + (0, import_node_crypto.randomUUID)() + ".tmp";
    import_fs.default.writeFileSync(temp, raw, { encoding: "utf8", mode: 384, flag: "wx" });
    import_fs.default.renameSync(temp, file);
    memoryFileCache.set(filename, raw);
    return;
  }
  memoryFileCache.set(filename, raw);
  try {
    ensureDataDir();
    const filePath = getDataFilePath(filename);
    import_fs.default.writeFileSync(filePath, raw, "utf8");
  } catch (err) {
    console.warn(`[DATA] Failed writing ${filename} to disk (kept in memory cache):`, err);
  }
}

// server/fundamentalLiveFeed.ts
var F = (id, series, tf, freq) => ({ id, src: "FRED", series, tf, freq });
var E = (id, series, tf, freq) => ({ id, src: "ECB", series, tf, freq });
var FN = (id, series, tf, freq, n) => ({ id, src: "FRED", series, tf, freq, n });
var B = (id, area) => ({ id, src: "BIS", series: area, tf: "STEP", freq: "D" });
var LIVE_FEED_SPECS = [
  // ---- USD (FRED) ----
  F("USD_POLICY_RATE", "DFEDTARU", "STEP", "D"),
  F("USD_CPI_YOY", "CPIAUCSL", "YOY", "M"),
  F("USD_CORE_CPI_YOY", "CPILFESL", "YOY", "M"),
  F("USD_CORE_PCE_YOY", "PCEPILFE", "YOY", "M"),
  F("USD_NFP", "PAYEMS", "MOM_DIFF", "M"),
  F("USD_UNEMPLOYMENT", "UNRATE", "LEVEL", "M"),
  F("USD_GDP_ANNUALIZED", "A191RL1Q225SBEA", "LEVEL", "Q"),
  F("USD_RETAIL_SALES_MOM", "RSAFS", "MOM_PCT", "M"),
  F("USD_10Y_YIELD", "DGS10", "LEVEL", "D"),
  F("EUR_HICP_HEADLINE_YOY", "CP0000EZCCM086NEST", "YOY", "M"),
  F("EUR_HICP_CORE_YOY", "CPHPEA01EZM661N", "LEVEL", "M"),
  // ---- Market drivers computed from real prices (replace the old non-measurable proxies) ----
  FN("CAD_CRUDE_OIL_CORRELATION", "DCOILWTICO", "PCT_N", "D", 21),
  // WTI 1-month % change
  FN("AUD_CHINA_EXPOSURE_DRIVER", "PIORECRUSDM", "PCT_N", "M", 1),
  // iron ore price, month-on-month % change
  FN("JPY_INTERVENTION_RISK", "DEXJPUS", "AVG_GAP", "D", 250),
  // USDJPY % above its 1-year average (stretch that triggers MoF action)
  // ---- Fallback sources: tried in order for an id only when the earlier source failed or is stale ----
  F("EUR_POLICY_RATE", "ECBDFR", "STEP", "D"),
  F("GBP_POLICY_RATE", "IUDBEDR", "STEP", "D"),
  F("JPY_POLICY_RATE", "IRSTCB01JPM156N", "STEP", "M"),
  F("CAD_POLICY_RATE", "IRSTCB01CAM156N", "STEP", "M"),
  // ---- Policy rates for all eight banks (BIS central-bank policy rates, daily) ----
  B("EUR_POLICY_RATE", "XM"),
  B("GBP_POLICY_RATE", "GB"),
  B("JPY_POLICY_RATE", "JP"),
  B("CHF_POLICY_RATE", "CH"),
  B("CAD_POLICY_RATE", "CA"),
  B("AUD_POLICY_RATE", "AU"),
  B("NZD_POLICY_RATE", "NZ"),
  // ---- Eurozone (ECB data portal) ----
  E("EUR_HICP_HEADLINE_YOY", "ICP/M.U2.N.000000.4.ANR", "LEVEL", "M"),
  E("EUR_HICP_CORE_YOY", "ICP/M.U2.N.XEF000.4.ANR", "LEVEL", "M"),
  E("EUR_UNEMPLOYMENT", "LFSI/M.I9.S.UNEHRT.TOTAL0.15_74.T", "LEVEL", "M"),
  F("EUR_GDP_QOQ", "CLVMNACSCAB1GQEA19", "MOM_PCT", "Q"),
  // ---- Government bond yields (OECD monthly, via FRED) ----
  F("EUR_10Y_BUND", "IRLTLT01DEM156N", "LEVEL", "M"),
  F("GBP_10Y_GILT", "IRLTLT01GBM156N", "LEVEL", "M"),
  F("JPY_10Y_JGB", "IRLTLT01JPM156N", "LEVEL", "M"),
  F("CHF_10Y_YIELD", "IRLTLT01CHM156N", "LEVEL", "M"),
  F("CAD_10Y_YIELD", "IRLTLT01CAM156N", "LEVEL", "M"),
  F("AUD_10Y_ACGB_YIELD", "IRLTLT01AUM156N", "LEVEL", "M"),
  F("NZD_10Y_YIELD", "IRLTLT01NZM156N", "LEVEL", "M"),
  // ---- Inflation / labour (OECD MEI via FRED; dropped automatically if the series has gone stale) ----
  F("GBP_CPI_HEADLINE_YOY", "GBRCPIALLMINMEI", "YOY", "M"),
  F("GBP_UNEMPLOYMENT_RATE", "LRHUTTTTGBM156S", "LEVEL", "M"),
  F("JPY_NATIONAL_CPI_YOY", "JPNCPIALLMINMEI", "YOY", "M"),
  F("JPY_UNEMPLOYMENT", "LRUNTTTTJPM156S", "LEVEL", "M"),
  F("CHF_CPI_YOY", "CHECPIALLMINMEI", "YOY", "M"),
  F("CAD_CPI_HEADLINE_YOY", "CANCPIALLMINMEI", "YOY", "M"),
  F("CAD_UNEMPLOYMENT", "LRUNTTTTCAM156S", "LEVEL", "M"),
  F("AUD_UNEMPLOYMENT", "LRUNTTTTAUM156S", "LEVEL", "M"),
  F("AUD_CPI_QUARTERLY_YOY", "AUSCPIALLQINMEI", "YOY", "Q"),
  F("NZD_CPI_QUARTERLY_YOY", "NZLCPIALLQINMEI", "YOY", "Q"),
  F("NZD_UNEMPLOYMENT", "LRUNTTTTNZQ156S", "LEVEL", "Q")
];
var COUNTRY_PREFIX = /\b(germany|german|france|french|italy|italian|spain|spanish)\b/;
var R = (id, inc, exc) => ({ id, cur: id.slice(0, 3), inc, exc });
var CTRY = COUNTRY_PREFIX;
var CAL_RULES = [
  // USD
  R("USD_ISM_MANUFACTURING", /ism manufacturing pmi/, /prices|employment|new orders|inventor/),
  R("USD_ISM_SERVICES", /ism (services|non-manufacturing) pmi/, /prices|employment|new orders|business activity/),
  R("USD_NFP", /non.?farm payrolls/, /private|manufacturing|revision/),
  R("USD_CPI_YOY", /inflation rate yoy/, /core|mom/),
  R("USD_CORE_CPI_YOY", /core inflation rate yoy/),
  R("USD_CORE_PCE_YOY", /core pce price index yoy/),
  R("USD_UNEMPLOYMENT", /unemployment rate/, /u-?6|participation/),
  R("USD_GDP_ANNUALIZED", /gdp (growth rate )?qoq/, /deflator|price/),
  R("USD_RETAIL_SALES_MOM", /retail sales mom/, /ex |control|yoy/),
  // EUR
  R("EUR_HICP_HEADLINE_YOY", /inflation rate yoy/, new RegExp(`core|mom|${CTRY.source}`)),
  R("EUR_HICP_CORE_YOY", /core inflation rate yoy/, CTRY),
  R("EUR_GDP_QOQ", /gdp growth rate qoq/, new RegExp(`${CTRY.source}|flash`)),
  R("EUR_COMPOSITE_PMI", /economic sentiment/, /germany|zew|services|industrial|retail|construction|consumer|sentix/),
  R("EUR_GERMAN_IFO", /ifo business climate/),
  R("EUR_UNEMPLOYMENT", /unemployment rate/, CTRY),
  R("EUR_TRADE_BALANCE", /(balance of trade|trade balance)/, CTRY),
  R("EUR_CONSUMER_CONFIDENCE", /consumer confidence/, CTRY),
  // GBP
  R("GBP_CPI_HEADLINE_YOY", /inflation rate yoy/, /core|mom/),
  R("GBP_CORE_CPI_YOY", /core inflation rate yoy/),
  R("GBP_WAGE_GROWTH_YOY", /(average earnings|average weekly earnings).*(excluding|ex).*bonus|regular pay|average earnings excluding bonus/),
  R("GBP_SERVICES_PMI", /services output mom/),
  R("GBP_SP_MFG_PMI", /manufacturing production mom/),
  R("GBP_GDP_YOY", /gdp (growth rate )?yoy/, /monthly|3.?m/),
  R("GBP_UNEMPLOYMENT_RATE", /unemployment rate/),
  R("GBP_RETAIL_SALES_MOM", /retail sales mom/, /ex |fuel/),
  // JPY
  R("JPY_NATIONAL_CPI_YOY", /inflation rate yoy/, /core|tokyo|mom/),
  R("JPY_TOKYO_CORE_CPI_YOY", /tokyo (core )?(cpi|inflation)/, /ex.*food.*energy|mom|headline/),
  R("JPY_TANKAN_LARGE_MFG", /tankan large manufacturers index/, /outlook/),
  R("JPY_JIBUN_MFG_PMI", /industrial production mom/, /preliminary|prelim/),
  R("JPY_GDP_ANNUALIZED", /gdp growth annualized/, /preliminary|prelim/),
  R("JPY_UNEMPLOYMENT", /unemployment rate/),
  // CHF
  R("CHF_CPI_YOY", /inflation rate yoy/, /core|mom/),
  R("CHF_CORE_CPI_YOY", /core inflation rate yoy/),
  R("CHF_KOF_BAROMETER", /kof (leading indicator|economic barometer)/),
  R("CHF_PROCURE_MFG_PMI", /(procure.?ch )?manufacturing pmi/),
  R("CHF_GDP_YOY", /gdp growth rate yoy/),
  R("CHF_UNEMPLOYMENT", /unemployment rate/, /sa|seasonally/),
  R("CHF_TRADE_BALANCE", /(balance of trade|trade balance)/),
  R("CHF_RETAIL_SALES_YOY", /retail sales yoy/),
  // CAD
  R("CAD_CPI_HEADLINE_YOY", /inflation rate yoy/, /core|mom|median|trim/),
  R("CAD_CORE_CPI_MEDIAN_YOY", /(cpi median|core inflation rate yoy|median)/),
  R("CAD_EMPLOYMENT_CHANGE", /employment change/, /full|part|private|public/),
  R("CAD_GDP_ANNUALIZED", /gdp growth (rate )?annualized/),
  R("CAD_UNEMPLOYMENT", /unemployment rate/),
  R("CAD_SP_MFG_PMI", /ivey pmi/),
  R("CAD_RETAIL_SALES_MOM", /retail sales mom/, /ex /),
  // AUD
  R("AUD_CPI_QUARTERLY_YOY", /inflation rate yoy/, /monthly|core|mom|trimmed/),
  R("AUD_CPI_MONTHLY_YOY", /(monthly cpi indicator|inflation rate yoy)/, /core|mom|trimmed/),
  R("AUD_EMPLOYMENT_CHANGE", /employment change/, /full|part/),
  R("AUD_TRIMMED_MEAN_CPI_YOY", /trimmed mean cpi yoy/),
  R("AUD_GDP_YOY", /gdp growth rate yoy/),
  R("AUD_UNEMPLOYMENT", /unemployment rate/),
  R("AUD_WAGE_PRICE_INDEX_YOY", /wage (growth|price index) yoy/),
  R("AUD_JUDO_MFG_PMI", /ai group manufacturing index/),
  // NZD
  R("NZD_CPI_QUARTERLY_YOY", /inflation rate yoy/, /mom|core|sector/),
  R("NZD_GDT_PRICE_INDEX", /(gdt|global dairy trade) price index/),
  R("NZD_SECTORAL_CORE_CPI_YOY", /rbnz inflation expectations 1 year/),
  R("NZD_GDP_QOQ", /gdp growth rate qoq/),
  R("NZD_UNEMPLOYMENT", /unemployment rate/),
  R("NZD_EMPLOYMENT_CHANGE_QOQ", /employment change/),
  R("NZD_BUSINESSNZ_MFG_PMI", /(performance of manufacturing|businessnz.*manufacturing|manufacturing pmi)/),
  R("NZD_TRADE_BALANCE", /(balance of trade|trade balance)/)
];

// server/gexSnapshots.ts
var FILE = "gex_snapshots.json";
var snapOf = (g, now) => ({ d: new Date(now).toISOString().slice(0, 10), spot: g.spot, flip: g.flip, callWall: g.callWall, putWall: g.putWall, magnet: g.magnet, maxPain: g.maxPain, net: g.totalNet, regime: g.regime, uncertain: !!g.uncertain, expMovePct: g.expectedMove ? g.expectedMove.pct : null });
function recordSnapshot(sym, g, now = Date.now()) {
  try {
    const all = safeReadJsonFile(FILE, {});
    const arr = all[sym] || [];
    const s = snapOf(g, now);
    const last2 = arr[arr.length - 1];
    if (last2 && last2.d === s.d) arr[arr.length - 1] = s;
    else arr.push(s);
    all[sym] = arr.slice(-1500);
    safeWriteJsonFile(FILE, all);
  } catch {
  }
}

// server/gexService.ts
var import_node_events = require("node:events");
var SYMBOLS = [
  { sym: "SPX", name: "S&P 500 (SPX)", group: "Indices", src: "yahoo", q: "^SPX", cboe: "_SPX", fallback: "SPY", feed: "SPX", native: true, note: "The real SPX index options, the benchmark market. Levels are in index points." },
  { sym: "NDX", name: "Nasdaq-100 (NDX)", group: "Indices", src: "yahoo", q: "^NDX", cboe: "_NDX", fallback: "QQQ", feed: "NDX", native: true, note: "The real NDX index options. Levels are in index points (NAS100 / US100 on most brokers)." },
  { sym: "RUT", name: "Russell 2000 (RUT)", group: "Indices", src: "yahoo", q: "^RUT", cboe: "_RUT", fallback: "IWM", feed: "RUT", native: true, note: "Small caps, real index options." },
  { sym: "GOLD", name: "Gold XAUUSD \xB7 all gold ETFs", group: "Gold & Silver", src: "nasdaq", q: "GLD", cls: "etf", parts: ["GLD", "IAU"], feed: "XAUUSD", note: "GLD and IAU options combined, converted to XAUUSD with the live gold price. The broadest free view of gold options positioning." },
  { sym: "GCF", name: "Gold XAUUSD \xB7 COMEX GC futures options (view A)", group: "Gold & Silver", src: "yahoo", q: "GC=F", feed: "XAUUSD", note: "Options on COMEX gold futures (100 oz per contract), the source gold desks watch. Levels are in futures terms and are converted to XAUUSD by the live basis (futures minus spot); the conversion is an approximation, not exact spot-dealer positioning. Free delayed Yahoo data: coverage can be thin." },
  { sym: "GLD", name: "Gold XAUUSD \xB7 GLD", group: "Gold & Silver", src: "nasdaq", q: "GLD", cls: "etf", feed: "XAUUSD", note: "The largest gold ETF options market, converted to XAUUSD." },
  { sym: "IAU", name: "Gold XAUUSD \xB7 IAU", group: "Gold & Silver", src: "nasdaq", q: "IAU", cls: "etf", feed: "XAUUSD", note: "Second gold ETF, converted to XAUUSD." },
  { sym: "SLV", name: "Silver XAGUSD \xB7 SLV", group: "Gold & Silver", src: "nasdaq", q: "SLV", cls: "etf", feed: "XAGUSD", note: "Silver ETF options, converted to XAGUSD." },
  { sym: "SPY", name: "S&P 500 \xB7 SPY", group: "ETFs", src: "nasdaq", q: "SPY", cls: "etf", feed: "SPX", note: "Most liquid ETF options; converted to S&P 500 index points." },
  { sym: "QQQ", name: "NASDAQ-100 \xB7 QQQ", group: "ETFs", src: "nasdaq", q: "QQQ", cls: "etf", feed: "NDX", note: "Converted to NASDAQ-100 index points." },
  { sym: "IWM", name: "Russell 2000 \xB7 IWM", group: "ETFs", src: "nasdaq", q: "IWM", cls: "etf", feed: "RUT", note: "Small caps, converted to Russell 2000 index points." },
  { sym: "TLT", name: "20Y Treasury bonds \xB7 TLT", group: "Bonds & Rates", src: "nasdaq", q: "TLT", cls: "etf", note: "Rates / bond-market positioning." },
  { sym: "FXE", name: "EUR/USD \xB7 via FXE", group: "Forex", src: "nasdaq", q: "FXE", cls: "etf", feed: "EURUSD", note: "Euro currency ETF options, converted to EURUSD. Thinner than index options: check the contract count." },
  { sym: "FXB", name: "GBP/USD \xB7 via FXB", group: "Forex", src: "nasdaq", q: "FXB", cls: "etf", feed: "GBPUSD", note: "British pound ETF options, converted to GBPUSD. Thin market." },
  { sym: "FXA", name: "AUD/USD \xB7 via FXA", group: "Forex", src: "nasdaq", q: "FXA", cls: "etf", feed: "AUDUSD", note: "Australian dollar ETF options, converted to AUDUSD. Thin market." },
  { sym: "FXY", name: "USD/JPY \xB7 via FXY", group: "Forex", src: "nasdaq", q: "FXY", cls: "etf", feed: "USDJPY", inverse: true, note: "Japanese yen ETF options. The yen ETF rises when USDJPY falls, so levels are converted and mirrored: a call wall above the ETF price sits BELOW USDJPY." },
  { sym: "FXC", name: "USD/CAD \xB7 via FXC", group: "Forex", src: "nasdaq", q: "FXC", cls: "etf", feed: "USDCAD", inverse: true, note: "Canadian dollar ETF options, converted and mirrored to USDCAD (the ETF moves opposite to the pair). Thin market." },
  { sym: "FXF", name: "USD/CHF \xB7 via FXF", group: "Forex", src: "nasdaq", q: "FXF", cls: "etf", feed: "USDCHF", inverse: true, note: "Swiss franc ETF options, converted and mirrored to USDCHF. Very thin market." },
  { sym: "UUP", name: "Dollar Index DXY \xB7 via UUP", group: "Forex", src: "nasdaq", q: "UUP", cls: "etf", feed: "DXY", note: "Dollar-index ETF options converted to DXY; thin, treat with care." },
  { sym: "USO", name: "WTI Oil \xB7 via USO", group: "Commodities", src: "nasdaq", q: "USO", cls: "etf", feed: "USOIL", note: "Oil ETF options, converted to WTI crude (USOIL)." },
  { sym: "UNG", name: "Natural Gas \xB7 via UNG", group: "Commodities", src: "nasdaq", q: "UNG", cls: "etf", feed: "NATGAS", note: "Natural-gas ETF options, converted to NATGAS." },
  { sym: "CPER", name: "Copper \xB7 via CPER", group: "Commodities", src: "nasdaq", q: "CPER", cls: "etf", feed: "COPPER", note: "Copper ETF options (thin), converted to COPPER." },
  { sym: "GDX", name: "Gold miners \xB7 GDX", group: "Gold & Silver", src: "nasdaq", q: "GDX", cls: "etf", note: "Gold-mining stocks: shows how options traders are positioned on the gold trade's leverage." },
  { sym: "IBIT", name: "Bitcoin BTC \xB7 via IBIT", group: "Crypto", src: "nasdaq", q: "IBIT", cls: "etf", feed: "BTCUSD", note: "The largest spot-Bitcoin ETF options, converted to BTCUSD." },
  { sym: "ETHA", name: "Ethereum ETH \xB7 via ETHA", group: "Crypto", src: "nasdaq", q: "ETHA", cls: "etf", feed: "ETHUSD", note: "Spot-Ether ETF options, converted to ETHUSD." },
  { sym: "MSTR", name: "Strategy (MSTR)", group: "Crypto", src: "nasdaq", q: "MSTR", cls: "stocks", note: "The listed Bitcoin proxy; options positioning often leads bitcoin swings." },
  { sym: "COIN", name: "Coinbase", group: "Crypto", src: "nasdaq", q: "COIN", cls: "stocks", note: "Crypto-exchange stock options." },
  { sym: "XLF", name: "Financials \xB7 XLF", group: "Sectors", src: "nasdaq", q: "XLF", cls: "etf", note: "US banks and insurers." },
  { sym: "XLK", name: "Technology \xB7 XLK", group: "Sectors", src: "nasdaq", q: "XLK", cls: "etf", note: "US technology sector." },
  { sym: "XLE", name: "Energy \xB7 XLE", group: "Sectors", src: "nasdaq", q: "XLE", cls: "etf", note: "US energy producers; moves with oil." },
  { sym: "SMH", name: "Semiconductors \xB7 SMH", group: "Sectors", src: "nasdaq", q: "SMH", cls: "etf", note: "Chip stocks, the engine of the Nasdaq." },
  { sym: "DIA", name: "Dow 30 (US30) \xB7 DIA", group: "Indices", src: "nasdaq", q: "DIA", cls: "etf", feed: "US30", note: "Dow Jones options, converted to US30 index points." },
  { sym: "IEF", name: "7-10Y Treasuries \xB7 IEF", group: "Bonds & Rates", src: "nasdaq", q: "IEF", cls: "etf", note: "Medium-term US bonds: how options traders position on interest rates." },
  { sym: "SHY", name: "1-3Y Treasuries \xB7 SHY", group: "Bonds & Rates", src: "nasdaq", q: "SHY", cls: "etf", note: "Short-term US bonds: reacts to Fed rate expectations." },
  { sym: "HYG", name: "High-yield credit \xB7 HYG", group: "Bonds & Rates", src: "nasdaq", q: "HYG", cls: "etf", note: "Risky corporate bonds: a stress gauge for the whole market." },
  { sym: "BITO", name: "Bitcoin futures \xB7 BITO", group: "Crypto", src: "nasdaq", q: "BITO", cls: "etf", feed: "BTCUSD", note: "Bitcoin futures ETF options, converted to BTCUSD." },
  { sym: "FBTC", name: "Bitcoin \xB7 via FBTC", group: "Crypto", src: "nasdaq", q: "FBTC", cls: "etf", feed: "BTCUSD", note: "Fidelity spot-Bitcoin ETF options, converted to BTCUSD." },
  { sym: "SIL", name: "Silver miners \xB7 SIL", group: "Gold & Silver", src: "nasdaq", q: "SIL", cls: "etf", note: "Silver-mining stocks: shows how options traders are positioned on the silver trade." },
  { sym: "GDXJ", name: "Junior gold miners \xB7 GDXJ", group: "Gold & Silver", src: "nasdaq", q: "GDXJ", cls: "etf", note: "Smaller gold miners: the high-risk end of the gold trade." },
  { sym: "PPLT", name: "Platinum \xB7 PPLT", group: "Commodities", src: "nasdaq", q: "PPLT", cls: "etf", note: "Platinum ETF options (thin). Levels are in ETF dollars." },
  { sym: "BNO", name: "Brent oil \xB7 BNO", group: "Commodities", src: "nasdaq", q: "BNO", cls: "etf", note: "Brent crude ETF options (thin). Levels are in ETF dollars." },
  { sym: "XOP", name: "Oil producers \xB7 XOP", group: "Commodities", src: "nasdaq", q: "XOP", cls: "etf", note: "Oil & gas producer stocks: positioning on the energy trade." },
  { sym: "CORN", name: "Corn \xB7 CORN", group: "Commodities", src: "nasdaq", q: "CORN", cls: "etf", note: "Corn futures ETF options (thin)." },
  { sym: "WEAT", name: "Wheat \xB7 WEAT", group: "Commodities", src: "nasdaq", q: "WEAT", cls: "etf", note: "Wheat futures ETF options (thin)." },
  { sym: "INDA", name: "India \xB7 INDA", group: "Global & India", src: "nasdaq", q: "INDA", cls: "etf", note: "iShares MSCI India: how US options traders are positioned on Indian stocks (Nifty-style exposure, in US dollars)." },
  { sym: "EEM", name: "Emerging markets \xB7 EEM", group: "Global & India", src: "nasdaq", q: "EEM", cls: "etf", note: "Emerging markets (China, India, Taiwan, Brazil...)." },
  { sym: "FXI", name: "China large caps \xB7 FXI", group: "Global & India", src: "nasdaq", q: "FXI", cls: "etf", note: "Chinese large-cap stocks." },
  { sym: "EFA", name: "Europe, Japan, Australia \xB7 EFA", group: "Global & India", src: "nasdaq", q: "EFA", cls: "etf", note: "Developed markets outside the US." },
  { sym: "EWJ", name: "Japan \xB7 EWJ", group: "Global & India", src: "nasdaq", q: "EWJ", cls: "etf", note: "Japanese stocks (Nikkei-style exposure)." },
  { sym: "EWZ", name: "Brazil \xB7 EWZ", group: "Global & India", src: "nasdaq", q: "EWZ", cls: "etf", note: "Brazilian stocks." },
  { sym: "XLV", name: "Health care \xB7 XLV", group: "Sectors", src: "nasdaq", q: "XLV", cls: "etf", note: "US health-care sector." },
  { sym: "XLY", name: "Consumer discretionary \xB7 XLY", group: "Sectors", src: "nasdaq", q: "XLY", cls: "etf", note: "Amazon, Tesla and other consumer-spending stocks." },
  { sym: "XLI", name: "Industrials \xB7 XLI", group: "Sectors", src: "nasdaq", q: "XLI", cls: "etf", note: "US industrial companies." },
  { sym: "KRE", name: "Regional banks \xB7 KRE", group: "Sectors", src: "nasdaq", q: "KRE", cls: "etf", note: "Smaller US banks: sensitive to rates and credit stress." },
  { sym: "XBI", name: "Biotech \xB7 XBI", group: "Sectors", src: "nasdaq", q: "XBI", cls: "etf", note: "US biotechnology stocks." },
  { sym: "ARKK", name: "Innovation \xB7 ARKK", group: "Sectors", src: "nasdaq", q: "ARKK", cls: "etf", note: "High-growth technology stocks." },
  { sym: "AVGO", name: "Broadcom", group: "Stocks", src: "nasdaq", q: "AVGO", cls: "stocks", note: "Mega-cap chip company." },
  { sym: "NFLX", name: "Netflix", group: "Stocks", src: "nasdaq", q: "NFLX", cls: "stocks", note: "Large-cap with heavy options flow." },
  { sym: "JPM", name: "JPMorgan", group: "Stocks", src: "nasdaq", q: "JPM", cls: "stocks", note: "Largest US bank." },
  { sym: "GS", name: "Goldman Sachs", group: "Stocks", src: "nasdaq", q: "GS", cls: "stocks", note: "Investment bank." },
  { sym: "XOM", name: "Exxon Mobil", group: "Stocks", src: "nasdaq", q: "XOM", cls: "stocks", note: "Largest US oil company." },
  { sym: "BA", name: "Boeing", group: "Stocks", src: "nasdaq", q: "BA", cls: "stocks", note: "Large industrial with active options." },
  { sym: "BABA", name: "Alibaba", group: "Stocks", src: "nasdaq", q: "BABA", cls: "stocks", note: "China's largest e-commerce company, US-listed." },
  { sym: "SMCI", name: "Super Micro", group: "Stocks", src: "nasdaq", q: "SMCI", cls: "stocks", note: "AI-server stock with big options swings." },
  { sym: "MSFT", name: "Microsoft", group: "Stocks", src: "nasdaq", q: "MSFT", cls: "stocks", note: "Mega-cap." },
  { sym: "AMZN", name: "Amazon", group: "Stocks", src: "nasdaq", q: "AMZN", cls: "stocks", note: "Mega-cap." },
  { sym: "META", name: "Meta", group: "Stocks", src: "nasdaq", q: "META", cls: "stocks", note: "Mega-cap." },
  { sym: "GOOGL", name: "Alphabet", group: "Stocks", src: "nasdaq", q: "GOOGL", cls: "stocks", note: "Mega-cap." },
  { sym: "AMD", name: "AMD", group: "Stocks", src: "nasdaq", q: "AMD", cls: "stocks", note: "Chip leader with heavy options flow." },
  { sym: "PLTR", name: "Palantir", group: "Stocks", src: "nasdaq", q: "PLTR", cls: "stocks", note: "Retail-heavy options flow." },
  { sym: "NVDA", name: "NVIDIA", group: "Stocks", src: "nasdaq", q: "NVDA", cls: "stocks", note: "Largest single-stock options market." },
  { sym: "TSLA", name: "Tesla", group: "Stocks", src: "nasdaq", q: "TSLA", cls: "stocks", note: "Retail-heavy options flow." },
  { sym: "AAPL", name: "Apple", group: "Stocks", src: "nasdaq", q: "AAPL", cls: "stocks", note: "Mega-cap." }
];
var ETF_SET = /* @__PURE__ */ new Set(["SPY", "QQQ", "IWM", "DIA", "TLT", "UUP", "USO", "UNG", "CPER", "GLD", "IAU", "SLV", "GDX", "GDXJ", "XLF", "XLE", "XLK", "XLV", "XLY", "XLP", "XLU", "SMH", "TQQQ", "SQQQ", "FXE", "FXB", "FXA", "FXY", "FXC", "FXF", "IBIT", "ETHA", "BITO", "ARKK", "EEM", "EFA", "HYG", "VXX", "SOXL"]);
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
var NASDAQ_HEAD = { "User-Agent": UA, Accept: "application/json, text/plain, */*", Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" };
var MONTHS2 = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
var DAY = 864e5;
var WINDOW_DAYS = 45;
var num2 = (v) => {
  if (v === null || v === void 0) return void 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : void 0;
  const s = String(v).replace(/[$,\s]/g, "");
  if (!s || s === "--" || s === "N/A") return void 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : void 0;
};
function closeOf(y, m, d) {
  const guess = Date.UTC(y, m, d, 21, 0, 0);
  const known = closes.get(guess);
  if (known !== void 0) return known;
  const tz = NY_ZONE.formatToParts(new Date(guess)).find((p) => p.type === "timeZoneName")?.value || "EST";
  const at = tz === "EDT" ? Date.UTC(y, m, d, 20, 0, 0) : guess;
  if (closes.size > 2e3) closes.clear();
  closes.set(guess, at);
  return at;
}
var closes = /* @__PURE__ */ new Map();
var NY_ZONE = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false, timeZoneName: "short" });
var NY_CLOCK = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false });
function usMarketOpen(now = Date.now()) {
  const p = NY_CLOCK.formatToParts(new Date(now));
  const g = (t) => p.find((x) => x.type === t)?.value || "";
  const wd = g("weekday");
  const mins = Number(g("hour")) % 24 * 60 + Number(g("minute"));
  return !["Sat", "Sun"].includes(wd) && mins >= 9 * 60 + 30 && mins < 16 * 60;
}
function parseChain(rows) {
  const out = [];
  let exp = 0;
  for (const r of rows || []) {
    const g = typeof r?.expirygroup === "string" ? r.expirygroup.trim() : "";
    if (g) {
      const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(g);
      if (m && MONTHS2[m[1].toLowerCase()] !== void 0) exp = closeOf(Number(m[3]), MONTHS2[m[1].toLowerCase()], Number(m[2]));
      continue;
    }
    const strike = num2(r?.strike);
    if (!exp || !strike) continue;
    const co = num2(r.c_Openinterest), po = num2(r.p_Openinterest);
    if (co) out.push({ exp, strike, type: "C", oi: co, bid: num2(r.c_Bid), ask: num2(r.c_Ask), last: num2(r.c_Last), volume: num2(r.c_Volume) });
    if (po) out.push({ exp, strike, type: "P", oi: po, bid: num2(r.p_Bid), ask: num2(r.p_Ask), last: num2(r.p_Last), volume: num2(r.p_Volume) });
  }
  return out;
}
function parseYahoo(list, type) {
  const out = [];
  for (const o of list || []) {
    const strike = num2(o?.strike), oi = num2(o?.openInterest), e = num2(o?.expiration);
    if (!strike || !oi || !e) continue;
    const d = new Date(e * 1e3);
    out.push({ exp: closeOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), strike, type, oi, bid: num2(o.bid), ask: num2(o.ask), last: num2(o.lastPrice), volume: num2(o.volume) });
  }
  return out;
}
function parseCboe(list) {
  const out = [];
  for (const o of list || []) {
    const m = /^[A-Z]+W?\d?(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/.exec(String(o?.option || ""));
    if (!m) continue;
    const oi = num2(o.open_interest), strike = Number(m[5]) / 1e3;
    if (!oi || !strike) continue;
    out.push({ exp: closeOf(2e3 + Number(m[1]), Number(m[2]) - 1, Number(m[3])), strike, type: m[4], oi, bid: num2(o.bid), ask: num2(o.ask), last: num2(o.last_trade_price), volume: num2(o.volume) });
  }
  return out;
}
async function getJson(url, headers, ms = 25e3) {
  let last2;
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms) });
      if (!r.ok) {
        if (r.status >= 500 && k === 0) {
          await new Promise((x) => setTimeout(x, 700));
          continue;
        }
        throw new Error(`${new URL(url).hostname} answered ${r.status}`);
      }
      return await r.json();
    } catch (e) {
      last2 = e;
      if (k === 1 || /answered 4\d\d/.test(String(e?.message))) break;
      await new Promise((x) => setTimeout(x, 700));
    }
  }
  throw last2 instanceof Error ? last2 : new Error("request failed");
}
var isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
async function nasdaqQuote(sym, cls) {
  try {
    const j = await getJson(`https://api.nasdaq.com/api/quote/${sym}/info?assetclass=${cls}`, NASDAQ_HEAD, 15e3);
    const p = j?.data?.primaryData;
    const price = num2(p?.lastSalePrice);
    if (!price) return null;
    const st = String(j?.data?.marketStatus || "");
    return { price, at: String(p?.lastTradeTimestamp || ""), open: /open/i.test(st) && !/closed/i.test(st) };
  } catch {
    return null;
  }
}
async function nasdaqChain(sym, cls, now) {
  let q = await nasdaqQuote(sym, cls);
  if (!q) {
    const alt = cls === "etf" ? "stocks" : "etf";
    const q2 = await nasdaqQuote(sym, alt);
    if (q2) {
      q = q2;
      cls = alt;
    }
  }
  if (!q) throw new Error("Could not read the latest price from the options source");
  const from = isoDay(now - DAY), to = isoDay(now + WINDOW_DAYS * DAY);
  const rows = [];
  const url = (off) => `https://api.nasdaq.com/api/quote/${sym}/option-chain?assetclass=${cls}&limit=1500&offset=${off}&fromdate=${from}&todate=${to}&callput=callput&money=all&type=all`;
  const first = await getJson(url(0), NASDAQ_HEAD);
  rows.push(...first?.data?.table?.rows || []);
  const total = Number(first?.data?.totalRecord) || 0;
  const offs = [];
  for (let o = 1500; o < Math.min(total, 6e3); o += 1500) offs.push(o);
  const rest = await Promise.all(offs.map((o) => getJson(url(o), NASDAQ_HEAD).catch(() => null)));
  for (const j of rest) rows.push(...j?.data?.table?.rows || []);
  return { spot: q.price, at: q.at, open: q.open, contracts: parseChain(rows) };
}
var yahoo = null;
async function yahooAuth(force = false) {
  if (yahoo && !force && Date.now() - yahoo.at < 25 * 6e4) return yahoo;
  const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(12e3) });
  const raw = r.headers.getSetCookie?.();
  const cookie = (raw && raw.length ? raw : [r.headers.get("set-cookie") || ""]).map((c2) => c2.split(";")[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error("Yahoo did not hand out a session");
  const c = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, signal: AbortSignal.timeout(12e3) });
  const crumb = (await c.text()).trim();
  if (!c.ok || !crumb || crumb.length > 40 || /</.test(crumb)) throw new Error(`Yahoo crumb refused (${c.status})`);
  yahoo = { cookie, crumb, at: Date.now() };
  return yahoo;
}
async function yahooJson(sym, date, retry = true) {
  const a = await yahooAuth();
  const r = await fetch(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(sym)}?crumb=${encodeURIComponent(a.crumb)}${date ? `&date=${date}` : ""}`, { headers: { "User-Agent": UA, Accept: "application/json", Cookie: a.cookie }, signal: AbortSignal.timeout(2e4) });
  if ((r.status === 401 || r.status === 403 || r.status === 429) && retry) {
    await yahooAuth(true);
    return yahooJson(sym, date, false);
  }
  if (!r.ok) throw new Error(`Yahoo answered ${r.status}`);
  const res = (await r.json())?.optionChain?.result?.[0];
  if (!res) throw new Error("Yahoo returned no chain");
  return res;
}
async function yahooChain(sym, now) {
  const first = await yahooJson(sym);
  const spot = num2(first?.quote?.regularMarketPrice);
  if (!spot) throw new Error("Yahoo has no price for this symbol");
  const stamps = (first.expirationDates || []).filter((e) => e * 1e3 >= now - DAY && e * 1e3 <= now + WINDOW_DAYS * DAY).slice(0, 22);
  const contracts = [];
  const take = (res) => {
    const o = res?.options?.[0];
    if (o) contracts.push(...parseYahoo(o.calls, "C"), ...parseYahoo(o.puts, "P"));
  };
  take(first);
  const firstStamp = first.options?.[0]?.expirationDate;
  const todo = stamps.filter((s) => s !== firstStamp);
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < todo.length) {
      const s = todo[i++];
      try {
        take(await yahooJson(sym, s));
      } catch {
      }
    }
  }));
  const t = num2(first?.quote?.regularMarketTime);
  const state = String(first?.quote?.marketState || "");
  return { spot, at: t ? new Date(t * 1e3).toISOString() : "", open: state === "REGULAR", contracts };
}
async function cboeChain(sym, now) {
  const j = await getJson(`https://cdn.cboe.com/api/global/delayed_quotes/options/${sym}.json`, { "User-Agent": UA, Accept: "application/json", Origin: "https://www.cboe.com", Referer: "https://www.cboe.com/" }, 5e4);
  const spot = num2(j?.data?.current_price);
  if (!spot) throw new Error("Cboe has no price for this index");
  const horizon = now + WINDOW_DAYS * DAY;
  const contracts = parseCboe(j?.data?.options).filter((c) => c.exp >= now - DAY && c.exp <= horizon);
  return { spot, at: String(j?.data?.last_trade_time || j?.timestamp || ""), open: usMarketOpen(now), contracts };
}
var HIST_FILE = "gex_history.json";
function recordHistory(sym, net, spot, now) {
  const all = safeReadJsonFile(HIST_FILE, {});
  const arr = all[sym] || [];
  const d = new Date(now).toISOString().slice(0, 10);
  const last2 = arr[arr.length - 1];
  if (last2 && last2.d === d) {
    last2.net = net;
    last2.spot = spot;
  } else arr.push({ d, net, spot });
  all[sym] = arr.slice(-400);
  try {
    safeWriteJsonFile(HIST_FILE, all);
  } catch {
  }
  const nets = all[sym].map((x) => x.net);
  const percentile = nets.length >= 5 ? nets.filter((x) => x <= net).length / nets.length * 100 : null;
  return { days: nets.length, percentile, netMin: Math.min(...nets), netMax: Math.max(...nets), series: all[sym].slice(-60) };
}
var lastHistWrite = /* @__PURE__ */ new Map();
async function chainFor(src, q, cls, now) {
  return src === "yahoo" ? yahooChain(q, now) : src === "cboe" ? cboeChain(q, now) : nasdaqChain(q, cls, now);
}
var clsOf = (s) => ETF_SET.has(s) ? "etf" : "stocks";
async function one(src, q, cls, now) {
  const c = await chainFor(src, q, cls, now);
  if (c.contracts.length < 20) throw new Error("The options source returned too few contracts");
  await new Promise((next) => setImmediate(next));
  const res = await computeGexGently(c.contracts, c.spot, now);
  if (res.used < 10) throw new Error("Not enough priced contracts to compute gamma");
  return { res, spot: c.spot, at: c.at, open: c.open };
}
var blocked = /* @__PURE__ */ new Map();
var healthMap = /* @__PURE__ */ new Map();
function health2(p, ok, err) {
  const h = healthMap.get(p) || { ok: 0, fail: 0, lastOk: null, lastFail: null, lastError: null, streak: 0 };
  if (ok) {
    h.ok++;
    h.lastOk = Date.now();
    h.streak = 0;
  } else {
    h.fail++;
    h.lastFail = Date.now();
    h.lastError = String(err || "").slice(0, 120);
    h.streak++;
    if (h.streak >= 3) blocked.set(p, Date.now() + Math.min(30, 2 ** h.streak) * 6e4);
  }
  healthMap.set(p, h);
}
var gexEvents = new import_node_events.EventEmitter();
gexEvents.setMaxListeners(200);
async function build(def) {
  const now = Date.now();
  let usedFallback;
  const label = (s) => s === "yahoo" ? "Yahoo Finance option chain" : s === "cboe" ? "Cboe delayed option chain" : "Nasdaq.com option chain (all US option exchanges)";
  const model = `Generalized Black-Scholes-Merton (carry read from each expiry's put-call parity), volatility solved from quoted prices, r=${(getRate() * 100).toFixed(2)}% (3-month T-bill), contract multiplier 100, next ${WINDOW_DAYS} days, strikes within \xB118% (every exclusion is counted in the data-quality panel)`;
  if (def.parts) {
    const got = await Promise.allSettled(def.parts.map((p) => one("nasdaq", p, "etf", now)));
    const ok = got.map((g, i) => g.status === "fulfilled" ? { sym: def.parts[i], ...g.value } : null).filter(Boolean);
    if (!ok.length) throw new Error(got[0].reason?.message || "Options source unavailable");
    const base = ok[0];
    const merged = ok.length > 1 ? mergeGex(ok.map((o) => o.res), base.spot) : base.res;
    return { ok: true, symbol: def.sym, name: def.name, note: def.note, group: def.group, spot: base.spot, spotAt: base.at, marketOpen: base.open, source: `${label("nasdaq")}: ${ok.map((o) => o.sym).join(" + ")}`, model, fetchedAt: now, convert: def.feed ? { to: def.feed, ...def.inverse ? { inverse: true } : {} } : null, parts: ok.map((o) => ({ sym: o.sym, spot: o.spot })), result: merged, read: readout(merged) };
  }
  let r;
  let src = def.src;
  const notes = [];
  const attempts = [];
  if (def.cboe) attempts.push({ src: "cboe", q: def.cboe, cls: "etf" });
  attempts.push({ src: def.src, q: def.q, cls: def.cls || clsOf(def.q) });
  if (def.cboe && def.cboe.startsWith("_")) attempts.push({ src: "nasdaq", q: def.cboe.slice(1), cls: "index" });
  if (def.fallback && def.fallback !== def.q) attempts.push({ src: "nasdaq", q: def.fallback, cls: clsOf(def.fallback), fb: true });
  const live = attempts.filter((a) => (blocked.get(a.src) || 0) < Date.now());
  const order = live.length ? live : attempts;
  for (const a of order) {
    try {
      r = await one(a.src, a.q, a.cls, now);
      src = a.src;
      health2(a.src, true);
      if (a.fb) usedFallback = a.q;
      break;
    } catch (e) {
      health2(a.src, false, String(e?.message || e));
      if (/answered (403|429)|refused|no session/i.test(String(e?.message))) blocked.set(a.src, Date.now() + 25 * 6e4);
      notes.push(`${a.src}: ${String(e?.message || e).slice(0, 90)}`);
    }
  }
  if (!r) throw new Error(notes.join(" | ") || "Options source unavailable");
  const native = !!def.native && !usedFallback;
  return { ok: true, symbol: def.sym, name: usedFallback ? `${def.name} (via ${usedFallback})` : def.name, note: usedFallback ? `${def.note} The index options source did not answer, so this uses ${usedFallback}, which tracks it.` : def.note, group: def.group, spot: r.spot, spotAt: r.at, marketOpen: r.open, source: label(src), model, fetchedAt: now, usedFallback, sourceNote: usedFallback ? notes.join(" | ") : void 0, convert: def.feed && !native ? { to: def.feed, ...def.inverse ? { inverse: true } : {} } : null, result: r.res, read: readout(r.res) };
}
var freshMs = () => usMarketOpen() ? 2 * 6e4 : 20 * 6e4;
var STALE_OK_MS = 12 * 36e5;
var cache2 = /* @__PURE__ */ new Map();
var inflight = /* @__PURE__ */ new Map();
var defOf = (sym) => SYMBOLS.find((s) => s.sym === sym) || { sym, name: sym, group: "Stocks", src: "nasdaq", q: sym, cls: clsOf(sym), note: "Options chain for this US-listed symbol." };
function withStatus(d, now = Date.now()) {
  const age = now - d.fetchedAt;
  const status = d.stale || age > (d.marketOpen ? 6 : 40) * 36e5 / 60 ? "STALE" : d.usedFallback ? "PROXY DATA" : d.marketOpen ? "DELAYED" : "MARKET CLOSED";
  return { ...d, dataStatus: status, stamps: { underlying: d.spotAt, chain: d.fetchedAt, openInterest: "previous settlement (open interest is published once a day by the OCC)", calculated: d.result.asOf } };
}
async function gexFor(symRaw, force = false) {
  const sym = symRaw.toUpperCase();
  if (!/^[A-Z]{1,5}$/.test(sym)) throw new Error("Unknown symbol");
  const hit = cache2.get(sym);
  if (hit && !force && Date.now() - hit.at < freshMs()) return withStatus(hit.data);
  if (hit && force && Date.now() - hit.at < 3e4) return withStatus(hit.data);
  let p = inflight.get(sym);
  if (!p) {
    p = build(defOf(sym)).then((d0) => {
      const d = withStatus(d0);
      if (Date.now() - (lastHistWrite.get(sym) || 0) > 30 * 6e4) {
        lastHistWrite.set(sym, Date.now());
        try {
          d.history = recordHistory(sym, d.result.totalNet, d.spot, Date.now());
        } catch {
        }
      } else {
        const h = cache2.get(sym)?.data.history;
        if (h) d.history = h;
      }
      cache2.set(sym, { at: Date.now(), data: d });
      recordSnapshot(sym, d.result);
      gexEvents.emit(sym, d);
      if (cache2.size > 40) cache2.delete(cache2.keys().next().value);
      return d;
    }).finally(() => inflight.delete(sym));
    inflight.set(sym, p);
  }
  try {
    return await p;
  } catch (e) {
    if (hit && Date.now() - hit.at < STALE_OK_MS) return withStatus({ ...hit.data, stale: true });
    throw e;
  }
}

// server/routes/macroRoutes.ts
var import_express = require("express");

// server/macro/sources/prices.ts
var PRICE_SOURCE_ID = "prices";
registerSource(
  PRICE_SOURCE_ID,
  "Daily closes (Yahoo Finance \u2192 FRED fallback)",
  "https://finance.yahoo.com/",
  "Used only for correlation matrices, never for fundamental scores."
);
var PRICE_UNIVERSE = [
  { symbol: "DXY", label: "US Dollar Index", yahoo: "DX-Y.NYB", fred: void 0 },
  { symbol: "EURUSD", label: "EUR/USD", yahoo: "EURUSD=X", fred: "DEXUSEU" },
  { symbol: "GBPUSD", label: "GBP/USD", yahoo: "GBPUSD=X", fred: "DEXUSUK" },
  { symbol: "USDJPY", label: "USD/JPY", yahoo: "JPY=X", fred: "DEXJPUS" },
  { symbol: "USDCHF", label: "USD/CHF", yahoo: "CHF=X", fred: "DEXSZUS" },
  { symbol: "USDCAD", label: "USD/CAD", yahoo: "CAD=X", fred: "DEXCAUS" },
  { symbol: "AUDUSD", label: "AUD/USD", yahoo: "AUDUSD=X", fred: "DEXUSAL" },
  { symbol: "NZDUSD", label: "NZD/USD", yahoo: "NZDUSD=X", fred: "DEXUSNZ" },
  { symbol: "XAUUSD", label: "Gold", yahoo: "GC=F" },
  { symbol: "XAGUSD", label: "Silver", yahoo: "SI=F" },
  { symbol: "XPTUSD", label: "Platinum", yahoo: "PL=F" },
  { symbol: "XCUUSD", label: "Copper", yahoo: "HG=F" },
  { symbol: "IRONORE", label: "Iron Ore", yahoo: "TIO=F" },
  { symbol: "USOIL", label: "WTI Crude", yahoo: "CL=F", fred: "DCOILWTICO" },
  { symbol: "NATGAS", label: "Natural Gas", yahoo: "NG=F", fred: "DHHNGSP" },
  { symbol: "US500", label: "S&P 500", yahoo: "^GSPC", fred: "SP500" },
  { symbol: "US100", label: "Nasdaq 100", yahoo: "^NDX", fred: "NASDAQ100" },
  { symbol: "US30", label: "Dow Jones", yahoo: "^DJI", fred: "DJIA" },
  { symbol: "GER40", label: "DAX 40", yahoo: "^GDAXI" },
  { symbol: "UK100", label: "FTSE 100", yahoo: "^FTSE" },
  { symbol: "JP225", label: "Nikkei 225", yahoo: "^N225" },
  { symbol: "AUS200", label: "ASX 200", yahoo: "^AXJO" },
  { symbol: "BTCUSD", label: "Bitcoin", yahoo: "BTC-USD", fred: "CBBTCUSD" },
  { symbol: "ETHUSD", label: "Ether", yahoo: "ETH-USD", fred: "CBETHUSD" },
  { symbol: "XRPUSD", label: "XRP", yahoo: "XRP-USD" },
  { symbol: "SOLUSD", label: "Solana", yahoo: "SOL-USD" }
];
var cache3 = /* @__PURE__ */ new Map();
var TTL2 = 30 * 60 * 1e3;
function parseYahooChart(json) {
  const r = json?.chart?.result?.[0];
  const ts = r?.timestamp || [];
  const closes2 = r?.indicators?.adjclose?.[0]?.adjclose || r?.indicators?.quote?.[0]?.close || [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < ts.length; i++) {
    const c = closes2[i];
    if (typeof c !== "number" || !Number.isFinite(c) || c <= 0) continue;
    const date = new Date(ts[i] * 1e3).toISOString().slice(0, 10);
    if (seen.has(date)) {
      out[out.length - 1] = { date, value: c };
      continue;
    }
    seen.add(date);
    out.push({ date, value: c });
  }
  return out;
}
async function loadOne(spec) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(spec.yahoo)}?range=1y&interval=1d`;
    const points = parseYahooChart(await fetchJson(url, { timeoutMs: 12e3, retries: 1 }));
    if (points.length > 60) return { points, via: "Yahoo Finance" };
  } catch {
  }
  if (spec.fred) {
    const points = (await getFredSeries(spec.fred, 1.2)).filter((p) => p.value > 0);
    if (points.length > 60) return { points, via: "FRED" };
  }
  return { points: [], via: "unavailable" };
}
async function refreshPrices(force = false) {
  let ok = 0;
  await mapLimit(PRICE_UNIVERSE, 4, async (spec) => {
    const hit = cache3.get(spec.symbol);
    if (!force && hit && Date.now() - hit.at < TTL2) {
      if (hit.points.length) ok++;
      return;
    }
    try {
      const r = await loadOne(spec);
      if (r.points.length) {
        cache3.set(spec.symbol, { at: Date.now(), ...r });
        ok++;
      }
    } catch {
    }
  });
  if (ok > 0) markSuccess(PRICE_SOURCE_ID, ok);
  else markFailure(PRICE_SOURCE_ID, new Error("No price series could be loaded"));
}
function getPrices(symbol) {
  return cache3.get(symbol)?.points || [];
}
function getPriceVia(symbol) {
  return cache3.get(symbol)?.via || "unavailable";
}

// server/macro/sources/yields.ts
var YIELDS_SOURCE_ID = "gov_yields";
registerSource(
  YIELDS_SOURCE_ID,
  "Government bond yields (central banks / treasuries)",
  "https://www.bankofcanada.ca/valet/",
  "Daily 2Y / 10Y yields: Bank of Canada, ECB, Japan MoF, Bank of England, RBA (AUD) and TradingView daily closes (CHF, NZD)."
);
var jpyInfo = "";
var store = /* @__PURE__ */ new Map();
var origin = /* @__PURE__ */ new Map();
var lastRun = 0;
var TTL3 = 3 * 60 * 60 * 1e3;
var DAYS3 = 200;
var yieldSourceOf = (ccy) => origin.get(ccy) || "";
function getYield(ccy, tenor) {
  return store.get(`${ccy}_${tenor}`) || [];
}
var MONTHS3 = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
var sinceIso = () => new Date(Date.now() - DAYS3 * 864e5).toISOString().slice(0, 10);
var plausible = (v) => v !== null && v > -2 && v < 30;
var sorted = (m) => [...m].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
function put(ccy, tenor, m, from) {
  const pts = sorted(m);
  if (pts.length >= 10) {
    store.set(`${ccy}_${tenor}`, pts);
    origin.set(ccy, from);
  }
}
function cells(line, sep = ",") {
  const out = [];
  let cur = "";
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}
function parseBoc(json) {
  const two = /* @__PURE__ */ new Map();
  const ten = /* @__PURE__ */ new Map();
  for (const o of json?.observations || []) {
    const d = String(o.d || "");
    const a = toNum(o["BD.CDN.2YR.DQ.YLD"]?.v);
    const b = toNum(o["BD.CDN.10YR.DQ.YLD"]?.v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      if (plausible(a)) two.set(d, a);
      if (plausible(b)) ten.set(d, b);
    }
  }
  return { two, ten };
}
async function loadCad() {
  const j = await fetchJson(`https://www.bankofcanada.ca/valet/observations/BD.CDN.2YR.DQ.YLD,BD.CDN.10YR.DQ.YLD/json?start_date=${sinceIso()}`, { timeoutMs: 15e3, retries: 1 });
  const { two, ten } = parseBoc(j);
  put("CAD", "2Y", two, "Bank of Canada Valet API");
  put("CAD", "10Y", ten, "Bank of Canada Valet API");
}
function parseEcb(csv) {
  const lines = csv.trim().split(/\r?\n/);
  const head = cells(lines[0]);
  const iD = head.indexOf("TIME_PERIOD");
  const iV = head.indexOf("OBS_VALUE");
  const out = /* @__PURE__ */ new Map();
  if (iD < 0 || iV < 0) return out;
  for (const l of lines.slice(1)) {
    const c = cells(l);
    const v = toNum(c[iV]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(c[iD] || "") && plausible(v)) out.set(c[iD], v);
  }
  return out;
}
async function loadEur() {
  for (const t of ["2Y", "10Y"]) {
    const csv = await fetchText(`https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_${t}?startPeriod=${sinceIso()}&format=csvdata`, { timeoutMs: 15e3, retries: 1 });
    put("EUR", t, parseEcb(csv), "ECB euro-area AAA government yield curve");
  }
}
function parseMof(csv) {
  const lines = csv.split(/\r?\n/);
  const hi = lines.findIndex((l) => /^"?(date|基準日)"?\s*,/i.test(l.trim()));
  const two = /* @__PURE__ */ new Map();
  const ten = /* @__PURE__ */ new Map();
  if (hi < 0) return { two, ten };
  const head = cells(lines[hi]).map((h) => h.toUpperCase().replace("\u5E74", "Y"));
  const i2 = head.indexOf("2Y");
  const i10 = head.indexOf("10Y");
  for (const l of lines.slice(hi + 1)) {
    const c = cells(l);
    let d = "";
    const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(c[0] || "");
    const r = /^R(\d{1,2})\.(\d{1,2})\.(\d{1,2})$/i.exec(c[0] || "");
    if (m) d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    else if (r) d = `${2018 + Number(r[1])}-${r[2].padStart(2, "0")}-${r[3].padStart(2, "0")}`;
    if (!d) continue;
    const a = toNum(c[i2]);
    const b = toNum(c[i10]);
    if (i2 >= 0 && plausible(a)) two.set(d, a);
    if (i10 >= 0 && plausible(b)) ten.set(d, b);
  }
  return { two, ten };
}
async function bytesText(url, headers) {
  const res = await fetchWithRetry(url, { timeoutMs: 25e3, retries: 1, headers });
  const buf = await res.arrayBuffer();
  try {
    return new TextDecoder("shift_jis").decode(buf);
  } catch {
    return new TextDecoder().decode(buf);
  }
}
var BROWSER_HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", Accept: "text/csv,text/plain,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9" };
async function loadJpy() {
  const urls = [
    "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcm_all.csv",
    "https://www.mof.go.jp/jgbs/reference/interest_rate/historical/jgbcm_all.csv",
    "https://www.mof.go.jp/english/jgbs/reference/interest_rate/historical/jgbcm_all.csv",
    "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/jgbcm.csv",
    "https://www.mof.go.jp/jgbs/reference/interest_rate/jgbcm.csv",
    "https://www.mof.go.jp/english/jgbs/reference/interest_rate/jgbcm.csv"
  ];
  const two = /* @__PURE__ */ new Map();
  const ten = /* @__PURE__ */ new Map();
  const errs = [];
  let got = 0;
  for (const page of ["https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/index.htm", "https://www.mof.go.jp/english/jgbs/reference/interest_rate/index.htm"]) {
    try {
      const html = await bytesText(page, BROWSER_HEADERS);
      const found = [...html.matchAll(/href="([^"]*jgbcm[^"]*\.csv)"/gi)].map((m) => new URL(m[1], page).toString());
      for (const f of found) if (!urls.includes(f)) urls.unshift(f);
      if (found.length) break;
    } catch (e) {
      errs.push(`page: ${String(e?.message || e).slice(0, 30)}`);
    }
  }
  for (const u of urls) {
    try {
      const r = parseMof(await bytesText(u, BROWSER_HEADERS));
      if (r.two.size || r.ten.size) {
        got++;
        r.two.forEach((v, k) => two.set(k, v));
        r.ten.forEach((v, k) => ten.set(k, v));
      } else errs.push(`${u.slice(-34)}: 0 rows`);
    } catch (e) {
      errs.push(`${u.slice(-28)}: ${String(e?.message || e).slice(0, 30)}`);
    }
  }
  const cut = sinceIso();
  const trim = (m) => new Map([...m].filter(([d]) => d >= cut));
  jpyInfo = `JPY: ${got} files, ${ten.size} daily rows, ${errs.length} issues (${errs.join("; ").slice(0, 160)})`;
  put("JPY", "2Y", trim(two), "Japan Ministry of Finance JGB curve");
  put("JPY", "10Y", trim(ten), "Japan Ministry of Finance JGB curve");
  if (!store.has("JPY_10Y") && !store.has("JPY_2Y")) throw new Error(`MoF: ${got} files parsed, ${two.size}/${ten.size} rows; ${errs.join("; ")}`);
}
function parseRba(csv) {
  const lines = csv.split(/\r?\n/);
  const two = /* @__PURE__ */ new Map();
  const ten = /* @__PURE__ */ new Map();
  const titleRow = lines.map((l) => cells(l)).find((c) => /^title$/i.test(c[0] || "")) || [];
  const idRow = lines.map((l) => cells(l)).find((c) => /^series id$/i.test(c[0] || "")) || [];
  const find = (re, id) => {
    for (let i = 1; i < Math.max(titleRow.length, idRow.length); i++) if (re.test(titleRow[i] || "") || id.test(idRow[i] || "")) return i;
    return -1;
  };
  const i2 = find(/\b2[- ]year\b.*government|government.*\b2[- ]year\b/i, /FCMYGBAG2(?!\d)/i);
  const i10 = find(/\b10[- ]year\b.*government|government.*\b10[- ]year\b/i, /FCMYGBAG10(?!\d)/i);
  for (const l of lines) {
    const c = cells(l);
    let d = "";
    const a = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(c[0] || "");
    const b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(c[0] || "");
    if (a) d = `${a[3]}-${MONTHS3[a[2].toLowerCase()]}-${a[1].padStart(2, "0")}`;
    else if (b) d = `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}`;
    if (!d) continue;
    const v2 = i2 > 0 ? toNum(c[i2]) : null;
    const v10 = i10 > 0 ? toNum(c[i10]) : null;
    if (plausible(v2)) two.set(d, v2);
    if (plausible(v10)) ten.set(d, v10);
  }
  return { two, ten };
}
var YIELDS_SNAPSHOT_URL = process.env.PPFX_YIELDS_SNAPSHOT_URL || "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json";
async function loadFromSnapshot(ccy, label) {
  const j = await fetchJson(YIELDS_SNAPSHOT_URL, { timeoutMs: 2e4, retries: 1, headers: { Accept: "application/json" } });
  const age = (Date.now() - Date.parse(j?.generatedAt || "")) / 864e5;
  if (!(age < 4)) throw new Error(`${ccy} yield snapshot is older than 4 days; not used`);
  const cut = sinceIso();
  const m = (a) => new Map((a || []).filter(([d, v]) => d >= cut && plausible(v)));
  const from = j?.sources?.[ccy] || label;
  const two = m(j?.series?.[`${ccy}_2Y`]);
  const ten = m(j?.series?.[`${ccy}_10Y`]);
  const fresh = (mm) => {
    const last2 = [...mm.keys()].sort().at(-1);
    return !!last2 && (Date.now() - Date.parse(last2)) / 864e5 < 8;
  };
  if (fresh(two)) put(ccy, "2Y", two, `${from} (via GitHub snapshot)`);
  if (fresh(ten)) put(ccy, "10Y", ten, `${from} (via GitHub snapshot)`);
  if (!store.has(`${ccy}_10Y`) && !store.has(`${ccy}_2Y`)) throw new Error(`${ccy} yield snapshot had no fresh series`);
}
var loadAudFromSnapshot = () => loadFromSnapshot("AUD", "Reserve Bank of Australia table F2");
var loadChfFromSnapshot = () => loadFromSnapshot("CHF", "TradingView daily Swiss Confederation bond yield");
var loadNzdFromSnapshot = () => loadFromSnapshot("NZD", "TradingView daily New Zealand government bond yield");
async function loadAud() {
  try {
    const csv = await fetchText("https://www.rba.gov.au/statistics/tables/csv/f2-data.csv", { timeoutMs: 12e3, retries: 0, headers: BROWSER_HEADERS });
    const { two, ten } = parseRba(csv);
    const cut = sinceIso();
    const trim = (m) => new Map([...m].filter(([d]) => d >= cut));
    if (!two.size && !ten.size) throw new Error(`RBA CSV parsed 0 rows (len ${csv.length})`);
    put("AUD", "2Y", trim(two), "Reserve Bank of Australia table F2");
    put("AUD", "10Y", trim(ten), "Reserve Bank of Australia table F2");
  } catch {
    await loadAudFromSnapshot();
  }
}
function parseSnb(csv) {
  const two = /* @__PURE__ */ new Map();
  const ten = /* @__PURE__ */ new Map();
  for (const l of csv.split(/\r?\n/)) {
    const c = cells(l, ";");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0] || "")) continue;
    const v = toNum(c[c.length - 1]);
    if (!plausible(v)) continue;
    const k = (c[1] || "").toUpperCase();
    if (k === "2J" || k === "2Y") two.set(c[0], v);
    if (k === "10J" || k === "10Y") ten.set(c[0], v);
  }
  return { two, ten };
}
async function loadChf() {
  const csv = await fetchText(`https://data.snb.ch/api/cube/rendoblid/data/csv/en?fromDate=${sinceIso().slice(0, 7)}`, { timeoutMs: 2e4, retries: 1 });
  const { two, ten } = parseSnb(csv);
  if (!two.size && !ten.size) throw new Error(`SNB CSV parsed 0 rows (len ${csv.length}, head: ${JSON.stringify(csv.slice(0, 120))})`);
  put("CHF", "2Y", two, "Swiss National Bank data portal");
  put("CHF", "10Y", ten, "Swiss National Bank data portal");
  if (!store.has("CHF_10Y") && !store.has("CHF_2Y")) throw new Error(`SNB returned too few daily points (2Y ${two.size}, 10Y ${ten.size}; sample ${JSON.stringify(csv.split(/\r?\n/).filter((l) => /^"?\d{4}-/.test(l)).slice(0, 2))})`);
}
function parseBoe(csv) {
  const out = /* @__PURE__ */ new Map();
  for (const l of csv.split(/\r?\n/)) {
    const c = cells(l);
    const m = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/.exec(c[0] || "");
    if (!m) continue;
    const v = toNum(c[1]);
    if (plausible(v)) out.set(`${m[3]}-${MONTHS3[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`, v);
  }
  return out;
}
async function loadGbp() {
  const from = new Date(Date.now() - DAYS3 * 864e5);
  const f = `${String(from.getUTCDate()).padStart(2, "0")}/${Object.keys(MONTHS3)[from.getUTCMonth()].replace(/^./, (x) => x.toUpperCase())}/${from.getUTCFullYear()}`;
  const csv = await fetchText(`https://www.bankofengland.co.uk/boeapps/iadb/fromshowcolumns.asp?csv.x=yes&Datefrom=${f}&Dateto=now&SeriesCodes=IUDMNPY&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`, { timeoutMs: 2e4, retries: 1 });
  put("GBP", "10Y", parseBoe(csv), "Bank of England nominal par yield (10Y)");
}
function parseStooq(csv) {
  const out = /* @__PURE__ */ new Map();
  for (const l of csv.split(/\r?\n/)) {
    const c = l.split(",");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0] || "")) continue;
    const v = toNum(c[4]);
    if (plausible(v) && c[0] >= sinceIso()) out.set(c[0], v);
  }
  return out;
}
async function stooqSeries(codes) {
  for (const code of codes) {
    try {
      const csv = await fetchText(`https://stooq.com/q/d/l/?s=${code}&i=d`, { timeoutMs: 15e3, retries: 1, headers: BROWSER_HEADERS });
      const m = parseStooq(csv);
      if (m.size >= 10) return m;
    } catch {
    }
  }
  return /* @__PURE__ */ new Map();
}
var STOOQ = {
  AUD: { two: ["2yaud.b", "2yauy.b"], ten: ["10yaud.b", "10yauy.b"] },
  CHF: { two: ["2ychf.b", "2ychy.b"], ten: ["10ychf.b", "10ychy.b"] },
  NZD: { two: ["2ynzd.b", "2ynzy.b"], ten: ["10ynzd.b", "10ynzy.b"] }
};
function stooqLoader(ccy, official) {
  return async () => {
    if (official) {
      try {
        await official();
        if (store.has(`${ccy}_10Y`) || store.has(`${ccy}_2Y`)) return;
      } catch {
      }
    }
    const [two, ten] = await Promise.all([stooqSeries(STOOQ[ccy].two), stooqSeries(STOOQ[ccy].ten)]);
    if (!two.size && !ten.size) throw new Error("no Stooq series reachable");
    put(ccy, "2Y", two, `Stooq daily ${ccy} 2Y government bond close`);
    put(ccy, "10Y", ten, `Stooq daily ${ccy} 10Y government bond close`);
  };
}
var LOADERS = [["CAD", loadCad], ["EUR", loadEur], ["JPY", loadJpy], ["GBP", loadGbp], ["AUD", loadAud], ["CHF", loadChfFromSnapshot], ["NZD", loadNzdFromSnapshot]];
var OPTIONAL_LOADERS = { AUD: stooqLoader("AUD", loadAud), CHF: stooqLoader("CHF", loadChf), NZD: stooqLoader("NZD") };
async function refreshYields(force = false) {
  if (!force && Date.now() - lastRun < TTL3 && store.size) return;
  lastRun = Date.now();
  const failed = [];
  await Promise.all(LOADERS.map(async ([ccy, fn]) => {
    try {
      await fn();
    } catch (e) {
      failed.push(`${ccy}: ${e?.message || e}`);
    }
  }));
  const have = new Set([...store.keys()].map((k) => k.split("_")[0]));
  const missing = LOADERS.map(([c]) => c).filter((c) => !have.has(c));
  setSourceNote(YIELDS_SOURCE_ID, `Live for ${[...have].sort().join(", ") || "none"}${missing.length ? `; unavailable right now: ${missing.join(", ")}` : ""}${failed.length ? ` [${failed.map((f) => f.slice(0, 90)).join(" | ")}]` : ""}. AUD, CHF and NZD arrive through a GitHub collector (RBA table F2 and TradingView daily closes) because those publishers block the small production host. ${jpyInfo}`);
  if (have.size) markSuccess(YIELDS_SOURCE_ID, store.size);
  else markFailure(YIELDS_SOURCE_ID, failed.join(" | ") || "no data");
}

// src/config/cotConfig.ts
var CFTC_API_CONFIG = {
  baseUrl: "https://publicreporting.cftc.gov/resource",
  datasetId: "6dca-aqww",
  // Socrata app token can be passed via environment variable (optional, increases rate limit)
  appToken: typeof process !== "undefined" && (process.env?.CFTC_APP_TOKEN || process.env?.SOCRATA_APP_TOKEN) || "",
  timeoutMs: 1e4,
  pageSize: 5e3
};
var COT_COLUMN_MAPPINGS = {
  marketAndExchangeNames: "market_and_exchange_names",
  contractMarketCode: "cftc_contract_market_code",
  contractMarketName: "contract_market_name",
  commodityName: "commodity_name",
  reportDate: "report_date_as_yyyy_mm_dd",
  openInterest: "open_interest_all",
  nonCommLong: "noncomm_positions_long_all",
  nonCommShort: "noncomm_positions_short_all",
  nonCommSpread: "noncomm_postions_spread_all",
  commLong: "comm_positions_long_all",
  commShort: "comm_positions_short_all",
  changeNonCommLong: "change_in_noncomm_long_all",
  changeNonCommShort: "change_in_noncomm_short_all",
  changeCommLong: "change_in_comm_long_all",
  changeCommShort: "change_in_comm_short_all",
  changeOpenInterest: "change_in_open_interest_all"
};

// src/utils/cotCalculations.ts
function parseIntegerSafe(val) {
  if (val === null || val === void 0) return null;
  if (typeof val === "number") {
    return Number.isFinite(val) ? Math.round(val) : null;
  }
  const str = String(val).trim();
  if (str === "" || str === "\u2014" || str === "-") return null;
  const cleaned = str.replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const num3 = parseInt(cleaned, 10);
  return Number.isFinite(num3) ? num3 : null;
}
function extractDateString(dateVal) {
  if (!dateVal) return null;
  const str = String(dateVal).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}
function parseAndValidateCotRow(row) {
  const code = String(row[COT_COLUMN_MAPPINGS.contractMarketCode] || row.cftc_contract_market_code || "").trim();
  const rawDate = row[COT_COLUMN_MAPPINGS.reportDate] || row.report_date_as_yyyy_mm_dd;
  const reportDate = extractDateString(rawDate);
  if (!code || !reportDate) {
    return { record: null, warning: "Missing market code or report date" };
  }
  const ncLong = parseIntegerSafe(row[COT_COLUMN_MAPPINGS.nonCommLong] ?? row.noncomm_positions_long_all);
  const ncShort = parseIntegerSafe(row[COT_COLUMN_MAPPINGS.nonCommShort] ?? row.noncomm_positions_short_all);
  const cLong = parseIntegerSafe(row[COT_COLUMN_MAPPINGS.commLong] ?? row.comm_positions_long_all);
  const cShort = parseIntegerSafe(row[COT_COLUMN_MAPPINGS.commShort] ?? row.comm_positions_short_all);
  const oi = parseIntegerSafe(row[COT_COLUMN_MAPPINGS.openInterest] ?? row.open_interest_all) ?? 0;
  if (ncLong === null || ncShort === null) {
    return { record: null, warning: `Null/invalid non-commercial positions for market ${code} on ${reportDate}` };
  }
  const warnings = [];
  if (ncLong < 0) warnings.push("Non-commercial long < 0");
  if (ncShort < 0) warnings.push("Non-commercial short < 0");
  if (cLong !== null && cLong < 0) warnings.push("Commercial long < 0");
  if (cShort !== null && cShort < 0) warnings.push("Commercial short < 0");
  if (oi > 0 && (ncLong > oi || ncShort > oi)) {
    warnings.push("Position exceeds total open interest");
  }
  const marketName = String(
    row[COT_COLUMN_MAPPINGS.marketAndExchangeNames] || row.market_and_exchange_names || row[COT_COLUMN_MAPPINGS.contractMarketName] || code
  ).trim();
  const timestamp = (/* @__PURE__ */ new Date(reportDate + "T12:00:00Z")).getTime();
  return {
    record: {
      marketCode: code,
      marketName,
      reportDate,
      timestamp,
      openInterest: oi,
      nonCommLong: Math.max(0, ncLong),
      nonCommShort: Math.max(0, ncShort),
      nonCommNet: ncLong - ncShort,
      commLong: Math.max(0, cLong ?? 0),
      commShort: Math.max(0, cShort ?? 0),
      commNet: (cLong ?? 0) - (cShort ?? 0),
      dataWarning: warnings.length > 0 ? warnings.join("; ") : void 0
    },
    warning: warnings.length > 0 ? warnings.join("; ") : void 0
  };
}
function processCotHistory(rawRows) {
  const seenDates = /* @__PURE__ */ new Set();
  const parsedRows = [];
  for (const raw of rawRows) {
    const { record, warning } = parseAndValidateCotRow(raw);
    if (!record) continue;
    if (seenDates.has(record.reportDate)) {
      continue;
    }
    seenDates.add(record.reportDate);
    parsedRows.push({ ...record, rawRow: raw });
  }
  parsedRows.sort((a, b) => a.timestamp - b.timestamp);
  const results = [];
  for (let i = 0; i < parsedRows.length; i++) {
    const curr = parsedRows[i];
    const prev = i > 0 ? parsedRows[i - 1] : null;
    let hasGap = false;
    if (prev) {
      const daysDiff = (curr.timestamp - prev.timestamp) / (1e3 * 60 * 60 * 24);
      if (daysDiff > 10) {
        hasGap = true;
      }
    }
    const computedChangeNcLong = prev ? curr.nonCommLong - prev.nonCommLong : 0;
    const computedChangeNcShort = prev ? curr.nonCommShort - prev.nonCommShort : 0;
    const computedChangeNcNet = prev ? curr.nonCommNet - prev.nonCommNet : 0;
    const computedChangeCommLong = prev ? curr.commLong - prev.commLong : 0;
    const computedChangeCommShort = prev ? curr.commShort - prev.commShort : 0;
    const computedChangeCommNet = prev ? curr.commNet - prev.commNet : 0;
    const computedChangeOi = prev ? curr.openInterest - prev.openInterest : 0;
    const reportedChangeNcLong = parseIntegerSafe(curr.rawRow[COT_COLUMN_MAPPINGS.changeNonCommLong]);
    const reportedChangeNcShort = parseIntegerSafe(curr.rawRow[COT_COLUMN_MAPPINGS.changeNonCommShort]);
    let hasDiscrepancy = false;
    let discrepancyDetails;
    if (prev && reportedChangeNcLong !== null && reportedChangeNcLong !== computedChangeNcLong) {
      hasDiscrepancy = true;
      discrepancyDetails = `CFTC reported \u0394Long ${reportedChangeNcLong} vs computed ${computedChangeNcLong}. Using verified consecutive computed value.`;
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[COT Discrepancy] ${curr.marketCode} on ${curr.reportDate}: ${discrepancyDetails}`);
      }
    }
    results.push({
      marketCode: curr.marketCode,
      marketName: curr.marketName,
      reportDate: curr.reportDate,
      timestamp: curr.timestamp,
      openInterest: curr.openInterest,
      nonCommLong: curr.nonCommLong,
      nonCommShort: curr.nonCommShort,
      nonCommNet: curr.nonCommNet,
      commLong: curr.commLong,
      commShort: curr.commShort,
      commNet: curr.commNet,
      changeNonCommLong: computedChangeNcLong,
      changeNonCommShort: computedChangeNcShort,
      changeNonCommNet: computedChangeNcNet,
      changeCommLong: computedChangeCommLong,
      changeCommShort: computedChangeCommShort,
      changeCommNet: computedChangeCommNet,
      changeOpenInterest: computedChangeOi,
      hasDiscrepancy,
      discrepancyDetails,
      hasGap,
      dataWarning: curr.dataWarning
    });
  }
  return results;
}

// server/macro/sources/cot.ts
var COT_SOURCE_ID = "cftc_cot";
registerSource(
  COT_SOURCE_ID,
  "CFTC Commitments of Traders",
  "https://publicreporting.cftc.gov/",
  "Institutional positioning (speculators, hedgers, small traders). As of Tuesday, released Friday 15:30 ET."
);
var COT_CODES = {
  EUR: { code: "099741", name: "Euro FX (CME)" },
  GBP: { code: "096742", name: "British Pound (CME)" },
  JPY: { code: "097741", name: "Japanese Yen (CME)" },
  CHF: { code: "092741", name: "Swiss Franc (CME)" },
  CAD: { code: "090741", name: "Canadian Dollar (CME)" },
  AUD: { code: "232741", name: "Australian Dollar (CME)" },
  NZD: { code: "112741", name: "New Zealand Dollar (CME)" },
  USD: { code: "098662", name: "U.S. Dollar Index (ICE)" },
  XAU: { code: "088691", name: "Gold (COMEX)" },
  XAG: { code: "084691", name: "Silver (COMEX)" },
  XCU: { code: "085692", name: "Copper (COMEX)" },
  XPT: { code: "076651", name: "Platinum (NYMEX)" },
  XPD: { code: "075651", name: "Palladium (NYMEX)" },
  WTI: { code: "067651", name: "Crude Oil WTI (NYMEX)" },
  NATGAS: { code: "023651", name: "Natural Gas (NYMEX)" },
  US500: { code: "13874A", name: "E-mini S&P 500 (CME)" },
  US100: { code: "209742", name: "Nasdaq-100 Mini (CME)" },
  US30: { code: "124603", name: "Dow Jones $5 Mini (CBOT)" },
  JP225: { code: "240743", name: "Nikkei Stock Average Yen (CME)" },
  BTC: { code: "133741", name: "Bitcoin (CME)" },
  ETH: { code: "146021", name: "Ether Cash Settled (CME)" },
  XRP: { code: "176740", name: "XRP (CME)" }
};
var signals = /* @__PURE__ */ new Map();
var positions = /* @__PURE__ */ new Map();
var lastLoad = 0;
var TTL4 = 3 * 60 * 60 * 1e3;
var round2 = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
function cotIndex(values, window) {
  const w = values.slice(-window);
  if (w.length < Math.min(window, 8)) return null;
  const min = Math.min(...w), max = Math.max(...w);
  return max > min ? round2((w[w.length - 1] - min) / (max - min) * 100) : null;
}
function zScore2(values, window) {
  const w = values.slice(-window);
  if (w.length < 12) return null;
  const mean = w.reduce((a, b) => a + b, 0) / w.length;
  const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / w.length);
  return sd ? round2((w[w.length - 1] - mean) / sd, 2) : null;
}
function group(records, key) {
  const latest2 = records[records.length - 1];
  const long = key === "nonComm" ? latest2.nonCommLong : latest2.commLong;
  const short = key === "nonComm" ? latest2.nonCommShort : latest2.commShort;
  const nets = records.map((r) => key === "nonComm" ? r.nonCommNet : r.commNet);
  const net = nets[nets.length - 1];
  const fourAgo = nets.length > 4 ? nets[nets.length - 5] : null;
  return {
    long,
    short,
    net,
    netChange: key === "nonComm" ? latest2.changeNonCommNet : latest2.changeCommNet,
    longChange: key === "nonComm" ? latest2.changeNonCommLong : latest2.changeCommLong,
    shortChange: key === "nonComm" ? latest2.changeNonCommShort : latest2.changeCommShort,
    longPct: long + short > 0 ? round2(long / (long + short) * 100) : 0,
    netPctOi: latest2.openInterest ? round2(net / latest2.openInterest * 100) : 0,
    cotIndex26w: cotIndex(nets, 26),
    cotIndex52w: cotIndex(nets, 52),
    cotIndex3y: cotIndex(nets, 156),
    netChange4w: fourAgo === null ? null : net - fourAgo,
    zScore52w: zScore2(nets, 52)
  };
}
function releaseAfter(reportDate) {
  const d = /* @__PURE__ */ new Date(reportDate + "T00:00:00Z");
  const fri = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7 || 7)));
  const y = fri.getUTCFullYear();
  const dstStart = Date.UTC(y, 2, 8 + (7 - new Date(Date.UTC(y, 2, 8)).getUTCDay()) % 7, 7);
  const dstEnd = Date.UTC(y, 10, 1 + (7 - new Date(Date.UTC(y, 10, 1)).getUTCDay()) % 7, 6);
  const edt = fri.getTime() >= dstStart && fri.getTime() < dstEnd;
  return new Date(fri.getTime() + (edt ? 19.5 : 20.5) * 36e5);
}
function computeCotSignal(asset, market, records) {
  if (records.length < 2) return null;
  const latest2 = records[records.length - 1];
  const idx = cotIndex(records.map((r) => r.nonCommNet), 52);
  const oi = latest2.openInterest || 1;
  const chgPctOi = latest2.changeNonCommNet / oi;
  const idxPart = idx === null ? 0 : (idx - 50) / 50;
  const value = Math.max(-1, Math.min(1, 0.6 * idxPart + 0.4 * Math.tanh(chgPctOi / 0.02)));
  return {
    asset,
    market,
    reportDate: latest2.reportDate,
    net: latest2.nonCommNet,
    netChange: latest2.changeNonCommNet,
    openInterest: latest2.openInterest,
    cotIndex52w: idx,
    value,
    history: records.length
  };
}
function computeInstitutional(asset, def, records, raw) {
  if (records.length < 2) return null;
  const latest2 = records[records.length - 1];
  const spec = group(records, "nonComm");
  const comm = group(records, "comm");
  const latestRaw = raw.find((r) => String(r.report_date_as_yyyy_mm_dd || "").slice(0, 10) === latest2.reportDate) || null;
  const sl = Number(latestRaw?.nonrept_positions_long_all), ss = Number(latestRaw?.nonrept_positions_short_all);
  const smallTraders = Number.isFinite(sl) && Number.isFinite(ss) ? { long: sl, short: ss, net: sl - ss, longPct: sl + ss > 0 ? round2(sl / (sl + ss) * 100) : 0 } : null;
  const released = releaseAfter(latest2.reportDate);
  let next = releaseAfter(new Date((/* @__PURE__ */ new Date(latest2.reportDate + "T00:00:00Z")).getTime() + 7 * 864e5).toISOString().slice(0, 10));
  if (next.getTime() < Date.now()) next = releaseAfter(new Date(Date.now()).toISOString().slice(0, 10));
  const extremes = [];
  if (spec.cotIndex52w !== null && spec.cotIndex52w >= 90) extremes.push("Speculators near a 52-week net-long extreme (crowded long)");
  if (spec.cotIndex52w !== null && spec.cotIndex52w <= 10) extremes.push("Speculators near a 52-week net-short extreme (crowded short)");
  if (comm.cotIndex52w !== null && comm.cotIndex52w >= 90) extremes.push("Commercial hedgers at a 52-week net-long extreme (historically supportive)");
  if (comm.cotIndex52w !== null && comm.cotIndex52w <= 10) extremes.push("Commercial hedgers at a 52-week net-short extreme");
  if (spec.zScore52w !== null && Math.abs(spec.zScore52w) >= 2) extremes.push(`Speculative net position ${spec.zScore52w > 0 ? "+" : ""}${spec.zScore52w}\u03C3 from its 1-year mean`);
  const dir = spec.net >= 0 ? "net long" : "net short";
  const flow = spec.netChange > 0 ? "added to longs / cut shorts" : spec.netChange < 0 ? "cut longs / added shorts" : "were unchanged";
  const oiChange = latest2.changeOpenInterest;
  const oiPrev = latest2.openInterest - oiChange;
  const interpretation = `Large speculators are ${dir} ${Math.abs(spec.net).toLocaleString()} contracts (${spec.longPct}% of their positions long, ${spec.netPctOi}% of open interest) and ${flow} by ${Math.abs(spec.netChange).toLocaleString()} this week. COT Index ${spec.cotIndex52w ?? "\u2014"}/100 over 52 weeks${spec.cotIndex3y !== null ? `, ${spec.cotIndex3y}/100 over 3 years` : ""}. Commercial hedgers are ${comm.net >= 0 ? "net long" : "net short"} ${Math.abs(comm.net).toLocaleString()} \u2014 they usually take the other side of speculators. Open interest ${oiChange >= 0 ? "rose" : "fell"} ${Math.abs(oiChange).toLocaleString()} (${oiPrev ? round2(oiChange / oiPrev * 100) : 0}%)` + (oiChange > 0 && spec.netChange > 0 ? ": new money is entering on the long side." : oiChange > 0 && spec.netChange < 0 ? ": new money is entering on the short side." : oiChange < 0 ? ": positions are being closed (trend may be losing participation)." : ".");
  return {
    asset,
    market: def.name,
    code: def.code,
    reportDate: latest2.reportDate,
    releasedAt: released.toISOString(),
    nextReleaseAt: next.toISOString(),
    openInterest: latest2.openInterest,
    openInterestChange: oiChange,
    openInterestChangePct: oiPrev ? round2(oiChange / oiPrev * 100, 2) : 0,
    speculators: spec,
    commercials: comm,
    smallTraders,
    extremes,
    interpretation,
    history: records.slice(-52).map((r) => ({ date: r.reportDate, specNet: r.nonCommNet, commNet: r.commNet, oi: r.openInterest })),
    weeks: records.length,
    sourceUrl: `https://publicreporting.cftc.gov/resource/${CFTC_API_CONFIG.datasetId}.json?cftc_contract_market_code=${def.code}`
  };
}
var SELECT = [.../* @__PURE__ */ new Set([...Object.values(COT_COLUMN_MAPPINGS), "nonrept_positions_long_all", "nonrept_positions_short_all"])].join(",");
async function refreshCot(force = false) {
  if (!force && signals.size && Date.now() - lastLoad < TTL4) return;
  try {
    const since = new Date(Date.now() - 3.3 * 365 * 864e5).toISOString().slice(0, 10);
    const token = process.env.CFTC_APP_TOKEN || process.env.SOCRATA_APP_TOKEN;
    const all = [...new Set(Object.values(COT_CODES).map((c) => c.code))];
    const groups = [];
    for (let i = 0; i < all.length; i += 4) groups.push(all.slice(i, i + 4));
    const parts = await Promise.allSettled(groups.map((g) => {
      const where = `${COT_COLUMN_MAPPINGS.contractMarketCode} in (${g.map((c) => `'${c}'`).join(",")}) AND ${COT_COLUMN_MAPPINGS.reportDate} >= '${since}'`;
      const url = `${CFTC_API_CONFIG.baseUrl}/${CFTC_API_CONFIG.datasetId}.json?$select=${encodeURIComponent(SELECT)}&$where=${encodeURIComponent(where)}&$order=${COT_COLUMN_MAPPINGS.reportDate}%20DESC&$limit=2000`;
      return fetchJson(url, { timeoutMs: 15e3, retries: 1, headers: token ? { "X-App-Token": token } : {} });
    }));
    const rows = parts.flatMap((p) => p.status === "fulfilled" && Array.isArray(p.value) ? p.value : []);
    if (!rows.length) throw parts.find((p) => p.status === "rejected")?.reason || new Error("CFTC returned no rows");
    const byCode = /* @__PURE__ */ new Map();
    for (const r of rows) {
      const c = String(r.cftc_contract_market_code || "").trim();
      if (!byCode.has(c)) byCode.set(c, []);
      byCode.get(c).push(r);
    }
    const nextSig = /* @__PURE__ */ new Map();
    const nextPos = /* @__PURE__ */ new Map();
    for (const [asset, def] of Object.entries(COT_CODES)) {
      const raw = byCode.get(def.code) || [];
      const recs = processCotHistory(raw);
      const sig = computeCotSignal(asset, def.name, recs);
      if (sig) nextSig.set(asset, sig);
      const pos = computeInstitutional(asset, def, recs, raw);
      if (pos) nextPos.set(asset, pos);
    }
    if (nextSig.size) {
      signals = nextSig;
      positions = nextPos;
      lastLoad = Date.now();
    }
    markSuccess(COT_SOURCE_ID, nextSig.size);
  } catch (err) {
    markFailure(COT_SOURCE_ID, err);
  }
}
function getCotSignal(asset) {
  return signals.get(asset) || null;
}
function getInstitutional(asset) {
  return positions.get(asset) || null;
}

// server/macro/sources/crypto.ts
var CRYPTO_DERIV_ID = "crypto_derivatives";
var FNG_ID = "crypto_fng";
var STABLE_ID = "stablecoins";
var HASH_ID = "btc_hashrate";
registerSource(CRYPTO_DERIV_ID, "Perp funding & open interest (Binance \u2192 Bybit \u2192 Hyperliquid)", "https://www.binance.com/en/futures/funding-history");
registerSource(FNG_ID, "Crypto Fear & Greed Index (alternative.me)", "https://alternative.me/crypto/fear-and-greed-index/");
registerSource(STABLE_ID, "Total stablecoin supply (DefiLlama)", "https://defillama.com/stablecoins");
registerSource(HASH_ID, "Bitcoin hash rate (mempool.space)", "https://mempool.space/graphs/mining/hashrate-difficulty");
var CRYPTO_ASSETS = ["BTC", "ETH", "XRP", "SOL", "BNB", "DOGE", "ADA", "LINK"];
var deriv = /* @__PURE__ */ new Map();
var fng = [];
var stables = [];
var hashrate = [];
var lastLoad2 = 0;
var TTL5 = 5 * 60 * 1e3;
async function binanceDeriv(sym) {
  const prem = await fetchJson(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${sym}`, { retries: 0, timeoutMs: 8e3 });
  const hist = await fetchJson(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${sym}&period=1d&limit=31`, { retries: 0, timeoutMs: 8e3 });
  const vals = (hist || []).map((h) => toNum(h.sumOpenInterestValue)).filter((v) => v !== null);
  return {
    fundingRate: toNum(prem?.lastFundingRate),
    oiNow: vals.length ? vals[vals.length - 1] : null,
    oi7dAgo: vals.length > 7 ? vals[vals.length - 8] : null,
    oi30dAgo: vals.length > 30 ? vals[0] : null,
    via: "Binance Futures"
  };
}
async function bybitDeriv(sym) {
  const t = await fetchJson(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`, { retries: 0, timeoutMs: 8e3 });
  const oi = await fetchJson(`https://api.bybit.com/v5/market/open-interest?category=linear&symbol=${sym}&intervalTime=1d&limit=31`, { retries: 0, timeoutMs: 8e3 });
  const list = oi?.result?.list || [];
  const vals = list.map((r) => toNum(r.openInterest)).filter((v) => v !== null);
  return {
    fundingRate: toNum(t?.result?.list?.[0]?.fundingRate),
    oiNow: vals[0] ?? null,
    oi7dAgo: vals[7] ?? null,
    oi30dAgo: vals[30] ?? null,
    via: "Bybit"
  };
}
var hlCache = null;
async function hyperliquidAll() {
  if (hlCache && Date.now() - hlCache.at < 6e4) return hlCache.map;
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    signal: AbortSignal.timeout(8e3)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from api.hyperliquid.xyz`);
  const [meta2, ctxs] = await res.json();
  const map = /* @__PURE__ */ new Map();
  (meta2?.universe || []).forEach((u, i) => {
    const c = ctxs?.[i];
    const f = toNum(c?.funding);
    map.set(String(u?.name), { funding: f === null ? null : f * 8, oi: toNum(c?.openInterest) });
  });
  hlCache = { at: Date.now(), map };
  return map;
}
async function hyperliquidDeriv(sym) {
  const m = await hyperliquidAll();
  const x = m.get(sym.replace(/USDT$/, ""));
  if (!x) throw new Error(`${sym} not listed on Hyperliquid`);
  return { fundingRate: x.funding, oiNow: x.oi, oi7dAgo: null, oi30dAgo: null, via: "Hyperliquid" };
}
function dailyHashrate(payload, now = Date.now()) {
  const rows = payload?.hashrates;
  if (!Array.isArray(rows)) throw Error("Invalid network history");
  const days = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const t = row?.timestamp * 1e3, rate = row?.avgHashrate;
    if (!Number.isSafeInteger(t) || t <= 0 || t % 864e5 !== 0 || t >= Math.floor(now / 864e5) * 864e5 || !Number.isFinite(rate) || rate <= 0) continue;
    if (days.has(t) && days.get(t) !== rate) throw Error("Conflicting network observations");
    days.set(t, rate);
  }
  const ordered = [...days.keys()].sort((a, b) => a - b);
  const last2 = ordered.at(-1);
  if (!last2 || now - last2 > 3 * 864e5) throw Error("Bitcoin network history is out of date");
  for (let i = 0; i < 37; i++) if (!days.has(last2 - i * 864e5)) throw Error("Incomplete Bitcoin network history");
  return ordered.map((t) => ({ date: new Date(t).toISOString().slice(0, 10), value: days.get(t) / 1e12 }));
}
async function refreshCrypto(force = false) {
  if (!force && Date.now() - lastLoad2 < TTL5) return;
  lastLoad2 = Date.now();
  let derivOk = 0;
  let derivErr = null;
  await mapLimit([...CRYPTO_ASSETS], 3, async (asset) => {
    const sym = `${asset}USDT`;
    for (const fn of [binanceDeriv, bybitDeriv, hyperliquidDeriv]) {
      try {
        const r = await fn(sym);
        if (r.fundingRate !== null || r.oiNow !== null) {
          deriv.set(asset, { asset, ...r, at: (/* @__PURE__ */ new Date()).toISOString() });
          derivOk++;
          return;
        }
      } catch (err) {
        derivErr = err;
      }
    }
  });
  derivOk ? markSuccess(CRYPTO_DERIV_ID, derivOk) : markFailure(CRYPTO_DERIV_ID, derivErr || new Error("No derivatives data"));
  try {
    const j = await fetchJson("https://api.alternative.me/fng/?limit=60");
    const rows = j?.data || [];
    fng = rows.map((r) => ({ date: new Date(Number(r.timestamp) * 1e3).toISOString().slice(0, 10), value: toNum(r.value) })).filter((r) => r.value !== null).filter((p) => p.value >= 0 && p.value <= 100 && Date.parse(p.date) <= Date.now()).sort((a, b) => a.date.localeCompare(b.date));
    markSuccess(FNG_ID, fng.length);
  } catch (err) {
    markFailure(FNG_ID, err);
  }
  try {
    const j = await fetchJson("https://stablecoins.llama.fi/stablecoincharts/all", { timeoutMs: 2e4 });
    stables = (j || []).slice(-120).map((r) => ({ date: new Date(Number(r.date) * 1e3).toISOString().slice(0, 10), value: toNum(r?.totalCirculatingUSD?.peggedUSD) })).filter((r) => r.value !== null);
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    stables = stables.filter((p) => p.date < today && p.value > 0).sort((a, b) => a.date.localeCompare(b.date));
    markSuccess(STABLE_ID, stables.length);
  } catch (err) {
    markFailure(STABLE_ID, err);
  }
  try {
    hashrate = dailyHashrate(await fetchJson("https://mempool.space/api/v1/mining/hashrate/3m"));
    markSuccess(HASH_ID, hashrate.length);
  } catch (err) {
    hashrate = [];
    markFailure(HASH_ID, err);
  }
}
var getDeriv = (asset) => deriv.get(asset) || null;
var getFng = () => fng;
var getStables = () => stables;
var getHashrate = () => hashrate;

// server/macro/sources/sentiment.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
registerSource("fxssi", "FXSSI current ratios (9 retail brokers)", "https://fxssi.com/tools/current-ratio");
registerSource("okx-lsr", "OKX long/short account ratio", "https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio-contract");
registerSource("gate-lsr", "Gate.io contract stats (account L/S)", "https://api.gateio.ws/api/v4/futures/usdt/contract_stats");
registerSource("bitget-lsr", "Bitget account long/short", "https://api.bitget.com/api/v2/mix/market/account-long-short");
var FXSSI_MAP = {
  XAUUSD: { symbol: "XAUUSD", asset: "COMMODITIES", display: "XAU/USD" },
  XAGUSD: { symbol: "XAGUSD", asset: "COMMODITIES", display: "XAG/USD" },
  XTIUSD: { symbol: "USOIL", asset: "COMMODITIES", display: "WTI Crude / USD" },
  XBRUSD: { symbol: "UKOIL", asset: "COMMODITIES", display: "Brent Crude / USD" },
  SP500: { symbol: "US500", asset: "INDICES", display: "S&P 500" },
  NAS100: { symbol: "US100", asset: "INDICES", display: "Nasdaq 100" },
  US30: { symbol: "US30", asset: "INDICES", display: "Dow Jones 30" },
  GER40: { symbol: "GER40", asset: "INDICES", display: "DAX 40" },
  USDX: { symbol: "DXY", asset: "INDICES", display: "US Dollar Index" },
  BTCUSD: { symbol: "BTCUSD", asset: "CRYPTO", display: "BTC/USD (CFD brokers)" },
  ETHUSD: { symbol: "ETHUSD", asset: "CRYPTO", display: "ETH/USD (CFD brokers)" }
};
var BROKER_NAMES = {
  myfxbook: "MyFxBook",
  ftroanda: "OANDA",
  dukscopy: "Dukascopy",
  fxcm: "IG",
  fxblue: "FXBlue",
  xm: "XM",
  instfor: "InstaForex",
  fiboforx: "FiboGroup",
  amarkets: "AMarkets",
  fxssi: "FXSSI"
};
var G8 = ["USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD"];
var ORDER = ["EUR", "GBP", "AUD", "NZD", "USD", "CAD", "CHF", "JPY"];
var CRYPTO_COINS = ["BTC", "ETH", "SOL", "XRP", "BNB", "DOGE", "ADA", "AVAX", "LINK", "LTC", "DOT", "TRX", "TON", "SUI", "BCH", "NEAR", "APT", "ARB", "OP", "PEPE"];
var r12 = (x) => Math.round(x * 10) / 10;
function finish(row) {
  const L = Math.min(100, Math.max(0, row.longPct));
  const strength = Math.round(Math.abs(L - 50) * 2);
  return {
    ...row,
    longPct: r12(L),
    shortPct: r12(100 - L),
    crowd: L >= 55 ? "LONG" : L <= 45 ? "SHORT" : "BALANCED",
    contrarian: L >= 60 ? "BEARISH" : L <= 40 ? "BULLISH" : "NEUTRAL",
    strength
  };
}
async function loadFxssi(now) {
  const j = await fetchJson(`https://c.fxssi.com/api/current-ratios?filter=EURUSD&user_id=0&rand=${Math.random()}`, {
    timeoutMs: 9e3,
    retries: 1,
    headers: { Referer: "https://fxssi.com/tools/current-ratio", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36" }
  });
  const pairs = j?.pairs || {};
  const weights = j?.pair_weights || {};
  const at = j?.formed ? new Date(j.formed * 1e3).toISOString() : now;
  const rows = [];
  for (const [sym, vals] of Object.entries(pairs)) {
    const avg = Number(vals.average);
    if (!Number.isFinite(avg)) continue;
    const sources = Object.entries(vals).filter(([k]) => k !== "average" && BROKER_NAMES[k]).map(([k, v]) => ({ name: BROKER_NAMES[k] || k, longPct: r12(Number(v)) })).filter((s) => Number.isFinite(s.longPct));
    const m = FXSSI_MAP[sym];
    const isFx = !m && /^[A-Z]{6}$/.test(sym) && G8.includes(sym.slice(0, 3)) && G8.includes(sym.slice(3));
    if (!m && !isFx) continue;
    rows.push(finish({
      symbol: m?.symbol || sym,
      display: m?.display || `${sym.slice(0, 3)}/${sym.slice(3)}`,
      asset: m?.asset || "FOREX",
      longPct: avg,
      method: "measured",
      sources,
      weight: weights[sym],
      updatedAt: at
    }));
  }
  return rows;
}
async function okx(coin) {
  const j = await fetchJson(`https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio-contract?instId=${coin}-USDT-SWAP&period=5m&limit=1`, { timeoutMs: 7e3, retries: 0 });
  const ratio = Number(j?.data?.[0]?.[1]);
  return Number.isFinite(ratio) && ratio > 0 ? ratio / (1 + ratio) * 100 : null;
}
async function gate(coin) {
  const j = await fetchJson(`https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract=${coin}_USDT&limit=1`, { timeoutMs: 7e3, retries: 0 });
  const ratio = Number(j?.[j.length - 1]?.lsr_account);
  return Number.isFinite(ratio) && ratio > 0 ? ratio / (1 + ratio) * 100 : null;
}
async function bitget(coin) {
  const j = await fetchJson(`https://api.bitget.com/api/v2/mix/market/account-long-short?symbol=${coin}USDT&period=5m`, { timeoutMs: 7e3, retries: 0 });
  const rows = j?.data || [];
  const last2 = rows.reduce((a, b) => Number(b.ts) > Number(a?.ts || 0) ? b : a, null);
  const v = Number(last2?.longAccountRatio);
  return Number.isFinite(v) && v > 0 && v < 1 ? v * 100 : null;
}
async function loadCrypto(now) {
  const stats = { okx: 0, gate: 0, bitget: 0, errors: [] };
  const rows = await mapLimit(CRYPTO_COINS, 6, async (coin) => {
    const got = await Promise.allSettled([okx(coin), gate(coin), bitget(coin)]);
    const sources = [];
    ["OKX", "Gate.io", "Bitget"].forEach((name, i) => {
      const g = got[i];
      if (g.status === "fulfilled" && g.value !== null) {
        sources.push({ name, longPct: r12(g.value) });
        stats[name === "Gate.io" ? "gate" : name.toLowerCase()]++;
      } else if (g.status === "rejected") stats.errors.push(`${name} ${coin}: ${g.reason?.message || g.reason}`);
    });
    if (!sources.length) return null;
    const avg = sources.reduce((s, x) => s + x.longPct, 0) / sources.length;
    return finish({ symbol: `${coin}USDT`, display: `${coin}/USDT`, asset: "CRYPTO", longPct: avg, method: "measured", sources, updatedAt: now });
  });
  return { rows: rows.filter((r) => !!r), stats };
}
function deriveCurrencies(fx) {
  const acc = {};
  for (const r of fx) {
    const b = r.symbol.slice(0, 3), q = r.symbol.slice(3);
    const net = (r.longPct - 50) / 50;
    const w = Math.sqrt(Math.max(1, r.weight || 1));
    for (const [c, sgn2] of [[b, 1], [q, -1]]) {
      acc[c] ||= { sum: 0, w: 0, n: 0 };
      acc[c].sum += sgn2 * net * w;
      acc[c].w += w;
      acc[c].n++;
    }
  }
  const currencies = G8.filter((c) => acc[c]).map((c) => {
    const net = acc[c].sum / acc[c].w;
    return { currency: c, net: Math.round(net * 1e3) / 1e3, longPct: r12(50 + 50 * net), pairs: acc[c].n };
  });
  return currencies;
}
function derivedCrosses(measured, currencies, now) {
  const net = Object.fromEntries(currencies.map((c) => [c.currency, c.net]));
  const out = [];
  for (let i = 0; i < ORDER.length; i++) for (let k = i + 1; k < ORDER.length; k++) {
    const b = ORDER[i], q = ORDER[k], sym = b + q;
    if (measured.has(sym) || net[b] === void 0 || net[q] === void 0) continue;
    const d = (net[b] - net[q]) / 2;
    out.push(finish({
      symbol: sym,
      display: `${b}/${q}`,
      asset: "FOREX",
      longPct: 50 + 50 * d,
      method: "derived",
      sources: [{ name: `${b} crowd`, longPct: r12(50 + 50 * net[b]) }, { name: `${q} crowd`, longPct: r12(50 + 50 * net[q]) }],
      updatedAt: now
    }));
  }
  return out;
}
var cache4 = null;
var getCachedSentiment = () => cache4 && Date.now() - Date.parse(cache4.data.updatedAt) < 15 * 6e4 ? cache4.data : null;
var inflight2 = null;
var persist = process.env.NODE_ENV !== "test" && !process.env.VITEST;
var DISK = import_node_path.default.join(process.cwd(), "data", "sentiment-live-v2.json");
if (persist) try {
  const j = JSON.parse(import_node_fs.default.readFileSync(DISK, "utf8"));
  const age = Date.now() - Date.parse(j?.data?.updatedAt);
  if (j?.data?.rows?.length && age >= 0 && age < 9e5) cache4 = { at: 0, data: j.data };
} catch {
}
var withTimeout = (p, ms, fallback) => new Promise((res) => {
  const t = setTimeout(() => res(fallback), ms);
  p.then((v) => {
    clearTimeout(t);
    res(v);
  }, () => {
    clearTimeout(t);
    res(fallback);
  });
});
async function build2() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const sources = [];
  const [fxssiRows, c] = await Promise.all([
    withTimeout(loadFxssi(now).then((r) => {
      markSuccess("fxssi", r.length);
      sources.push({ id: "fxssi", name: "FXSSI \xB7 9 retail brokers", ok: r.length > 0, count: r.length, at: now });
      return r;
    }).catch((e) => {
      markFailure("fxssi", e);
      sources.push({ id: "fxssi", name: "FXSSI \xB7 9 retail brokers", ok: false, count: 0, error: e?.message, at: now });
      return [];
    }), 12e3, []),
    // Exchanges are bounded individually. Wait for all batches to preserve successful readings.
    loadCrypto(now).catch(() => null)
  ]);
  let cryptoRows = [];
  if (c) {
    cryptoRows = c.rows;
    for (const [id, name, n] of [["okx-lsr", "OKX", c.stats.okx], ["gate-lsr", "Gate.io", c.stats.gate], ["bitget-lsr", "Bitget", c.stats.bitget]]) {
      if (n > 0) markSuccess(id, n);
      else markFailure(id, c.stats.errors.find((x) => x.startsWith(name)) || "no data");
      sources.push({ id, name, ok: n > 0, count: n, error: n ? void 0 : c.stats.errors.find((x) => x.startsWith(name)), at: now });
    }
  } else {
    for (const [id, name] of [["okx-lsr", "OKX"], ["gate-lsr", "Gate.io"], ["bitget-lsr", "Bitget"]]) {
      markFailure(id, "Exchange data unavailable");
      sources.push({ id, name, count: 0, ok: false, at: now, error: "Exchange data unavailable" });
    }
  }
  if (!sources.some((s) => s.id === "fxssi")) {
    markFailure("fxssi", "Request timed out");
    sources.push({ id: "fxssi", name: "FXSSI", count: 0, ok: false, at: now, error: "Request timed out" });
  }
  const fx = fxssiRows.filter((r) => r.asset === "FOREX");
  const currencies = deriveCurrencies(fx);
  const rows = [...fxssiRows, ...derivedCrosses(new Set(fx.map((r) => r.symbol)), currencies, now), ...cryptoRows];
  if (!rows.length) throw Error("No current sentiment sources");
  return { updatedAt: now, rows, currencies, sources };
}
function refresh() {
  if (inflight2) return inflight2;
  inflight2 = build2().then((data2) => {
    cache4 = { at: Date.now(), data: data2 };
    if (persist) try {
      import_node_fs.default.mkdirSync(import_node_path.default.dirname(DISK), { recursive: true });
      import_node_fs.default.writeFileSync(DISK, JSON.stringify(cache4));
    } catch {
    }
    return data2;
  }).finally(() => {
    inflight2 = null;
  });
  return inflight2;
}
async function getSentiment(maxAgeMs = 6e4) {
  if (cache4 && Date.now() - Date.parse(cache4.data.updatedAt) < 15 * 6e4) {
    if (Date.now() - cache4.at >= maxAgeMs) void refresh().catch(() => {
    });
    return cache4.data;
  }
  return refresh();
}
function sentimentFor(snapshot2, ticker) {
  const t = ticker.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const alias = { BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SPX500: "US500", NAS100: "US100", WTI: "USOIL", BRENT: "UKOIL", DXY: "DXY", USDX: "DXY" };
  return snapshot2.rows.find((r) => r.symbol === t) || snapshot2.rows.find((r) => r.symbol === alias[t]) || null;
}

// server/macro/sources/snapshot.ts
var import_fs2 = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var SNAPSHOT_ID = "fund_snapshot";
var DEFAULT_URL = "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/fundamentals-data/fundamentals.json";
registerSource(
  SNAPSHOT_ID,
  "Company fundamentals (Yahoo Finance statements + SEC EDGAR, refreshed every 6h)",
  "https://finance.yahoo.com/",
  "Reported revenue, earnings, margins, cash flow, debt and analyst outlook for Pakistani, Asian and global companies."
);
var snap = null;
var loadedAt = 0;
var inflight3 = null;
var TTL6 = 30 * 6e4;
function currentBundle(date, now = Date.now()) {
  const age = now - Date.parse(date);
  return Number.isFinite(age) && age >= 0 && age < 864e5;
}
function active() {
  return snap && currentBundle(snap.generatedAt) ? snap : null;
}
function valid(j) {
  return j && currentBundle(j.generatedAt) && typeof j === "object" && j.stocks && typeof j.stocks === "object" && Object.keys(j.stocks).length >= 10;
}
function loadSeed() {
  if (snap) return;
  for (const p of [import_path2.default.join(process.cwd(), "data", "fundamentals_seed.json"), import_path2.default.join(process.cwd(), "dist", "fundamentals_seed.json")]) {
    try {
      if (!import_fs2.default.existsSync(p)) continue;
      const j = JSON.parse(import_fs2.default.readFileSync(p, "utf8"));
      if (valid(j)) {
        snap = j;
        return;
      }
    } catch {
    }
  }
}
function refreshSnapshot(force = false) {
  loadSeed();
  if (!force && snap && Date.now() - loadedAt < TTL6) return Promise.resolve();
  if (inflight3) return inflight3;
  const url = process.env.PPFX_FUND_SNAPSHOT_URL || DEFAULT_URL;
  inflight3 = (async () => {
    try {
      const j = await fetchJson(url, { timeoutMs: 15e3, retries: 1, headers: { Accept: "application/json" } });
      if (!valid(j)) throw new Error("Company snapshot invalid or older than 24 hours");
      if (snap && Date.parse(j.generatedAt) < Date.parse(snap.generatedAt)) throw Error("Older company snapshot rejected");
      setSourceNote(SNAPSHOT_ID, "Collection time " + j.generatedAt + ". Company reports have individual reporting dates.");
      snap = j;
      loadedAt = Date.now();
      markSuccess(SNAPSHOT_ID, Object.keys(j.stocks).length);
    } catch (err) {
      loadedAt = Date.now() - TTL6 + 6e4;
      markFailure(SNAPSHOT_ID, err);
    } finally {
      inflight3 = null;
    }
  })();
  return inflight3;
}
var getYahoo = (symbol) => active()?.stocks[symbol] || null;
var getSnapshotEdgar = (ticker) => active()?.edgar?.[ticker] || null;
var snapshotMeta = () => snap && active() ? { generatedAt: snap.generatedAt, count: snap.count, unavailable: snap.unavailable || [] } : null;

// server/macro/sources/edgar.ts
var EDGAR_ID = "sec_edgar";
registerSource(
  EDGAR_ID,
  "SEC EDGAR company filings (XBRL)",
  "https://www.sec.gov/edgar/search/",
  "Quarterly revenue, EPS, margins, cash flow and leverage from official 10-Q/10-K filings."
);
var STOCKS = [
  { ticker: "AAPL", name: "Apple", cik: 320193, sector: "Technology" },
  { ticker: "MSFT", name: "Microsoft", cik: 789019, sector: "Technology" },
  { ticker: "NVDA", name: "NVIDIA", cik: 1045810, sector: "Semiconductors" },
  { ticker: "AMZN", name: "Amazon", cik: 1018724, sector: "Consumer / Cloud" },
  { ticker: "GOOGL", name: "Alphabet", cik: 1652044, sector: "Communication" },
  { ticker: "META", name: "Meta Platforms", cik: 1326801, sector: "Communication" },
  { ticker: "TSLA", name: "Tesla", cik: 1318605, sector: "Autos / Energy" },
  { ticker: "AMD", name: "Advanced Micro Devices", cik: 2488, sector: "Semiconductors" },
  { ticker: "NFLX", name: "Netflix", cik: 1065280, sector: "Communication" },
  { ticker: "JPM", name: "JPMorgan Chase", cik: 19617, sector: "Financials" },
  { ticker: "V", name: "Visa", cik: 1403161, sector: "Financials" },
  { ticker: "XOM", name: "Exxon Mobil", cik: 34088, sector: "Energy" },
  { ticker: "WMT", name: "Walmart", cik: 104169, sector: "Consumer Staples" },
  { ticker: "LLY", name: "Eli Lilly", cik: 59478, sector: "Healthcare" }
];
var data = /* @__PURE__ */ new Map();
var lastLoad3 = 0;
var TTL7 = 12 * 60 * 60 * 1e3;
var REVENUE_CONCEPTS = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues",
  "SalesRevenueNet",
  "RevenuesNetOfInterestExpense"
];
function units(facts, concept, unit = "USD") {
  return facts?.facts?.["us-gaap"]?.[concept]?.units?.[unit] || [];
}
var QFRAME = /^CY(\d{4})Q([1-4])$/;
var AFRAME = /^CY(\d{4})$/;
var IFRAME = /^CY(\d{4})Q([1-4])I$/;
function toPoint(u) {
  return { frame: u.frame, end: u.end, val: Number(u.val), filed: u.filed, form: u.form };
}
function quarterPair(rows) {
  const q = rows.filter((u) => QFRAME.test(u.frame || "") && Number.isFinite(Number(u.val)));
  if (!q.length) return null;
  q.sort((a, b) => String(a.frame).localeCompare(String(b.frame)));
  const latest2 = q[q.length - 1];
  const [, y, n] = String(latest2.frame).match(QFRAME);
  const prevFrame = `CY${Number(y) - 1}Q${n}`;
  const yearAgo = q.find((u) => u.frame === prevFrame) || null;
  return { latest: toPoint(latest2), yearAgo: yearAgo ? toPoint(yearAgo) : null };
}
function latestFrame(rows, re) {
  const f = rows.filter((u) => re.test(u.frame || "") && Number.isFinite(Number(u.val)));
  if (!f.length) return null;
  f.sort((a, b) => String(a.frame).localeCompare(String(b.frame)));
  return toPoint(f[f.length - 1]);
}
function extractFundamentals(ticker, facts) {
  let revenue = null;
  for (const c of REVENUE_CONCEPTS) {
    const p = quarterPair(units(facts, c));
    if (p && (!revenue || p.latest.frame > revenue.latest.frame)) revenue = { concept: c, ...p };
  }
  const epsRows = units(facts, "EarningsPerShareDiluted", "USD/shares");
  let revenueAnnual = null;
  if (revenue) revenueAnnual = latestFrame(units(facts, revenue.concept), AFRAME);
  return {
    ticker,
    revenue,
    eps: quarterPair(epsRows),
    opIncome: quarterPair(units(facts, "OperatingIncomeLoss")),
    netIncome: quarterPair(units(facts, "NetIncomeLoss")),
    ocfAnnual: latestFrame(units(facts, "NetCashProvidedByUsedInOperatingActivities"), AFRAME),
    capexAnnual: latestFrame(units(facts, "PaymentsToAcquirePropertyPlantAndEquipment"), AFRAME),
    revenueAnnual,
    longTermDebt: latestFrame(units(facts, "LongTermDebtNoncurrent"), IFRAME) || latestFrame(units(facts, "LongTermDebt"), IFRAME),
    equity: latestFrame(units(facts, "StockholdersEquity"), IFRAME),
    fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function refreshEdgar(force = false) {
  if (!force && data.size && Date.now() - lastLoad3 < TTL7) return;
  const ua = process.env.SEC_USER_AGENT;
  if (!ua) setSourceNote(EDGAR_ID, 'Reading SEC filings with a generic agent. Optional: set SEC_USER_AGENT="AppName contact@email" (SEC fair-access policy).');
  const headers = { "User-Agent": ua || "PrimePipFX-CommandCenter/1.0 fundamentals-module", Accept: "application/json" };
  let ok = 0;
  let lastErr = null;
  await mapLimit(STOCKS, 2, async (s) => {
    try {
      const cik = String(s.cik).padStart(10, "0");
      const facts = await fetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers, timeoutMs: 25e3 });
      data.set(s.ticker, extractFundamentals(s.ticker, facts));
      ok++;
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 150));
  });
  if (ok) {
    lastLoad3 = Date.now();
    markSuccess(EDGAR_ID, ok);
  } else markFailure(EDGAR_ID, lastErr || new Error("No filings loaded"));
}
var inflight4 = /* @__PURE__ */ new Map();
var perTickerAt = /* @__PURE__ */ new Map();
function loadEdgarTicker(ticker) {
  const s = STOCKS.find((x) => x.ticker === ticker);
  if (!s) return Promise.resolve();
  if (data.has(ticker) && Date.now() - (perTickerAt.get(ticker) || 0) < TTL7) return Promise.resolve();
  if (inflight4.has(ticker)) return inflight4.get(ticker);
  const ua = process.env.SEC_USER_AGENT;
  if (!ua && data.size === 0) setSourceNote(EDGAR_ID, 'Reading SEC filings with a generic agent. Optional: set SEC_USER_AGENT="AppName contact@email" (SEC fair-access policy).');
  const headers = { "User-Agent": ua || "PrimePipFX-CommandCenter/1.0 fundamentals-module", Accept: "application/json" };
  const p = (async () => {
    try {
      const cik = String(s.cik).padStart(10, "0");
      const facts = await fetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, { headers, timeoutMs: 15e3, retries: 1 });
      data.set(ticker, extractFundamentals(ticker, facts));
      perTickerAt.set(ticker, Date.now());
      markSuccess(EDGAR_ID, data.size);
    } catch (err) {
      markFailure(EDGAR_ID, err);
    } finally {
      inflight4.delete(ticker);
    }
  })();
  inflight4.set(ticker, p);
  return p;
}
function missingTickers(n) {
  return STOCKS.filter((s) => !data.has(s.ticker) && !inflight4.has(s.ticker)).slice(0, n).map((s) => s.ticker);
}
var getStockFundamentals = (ticker) => data.get(ticker) || getSnapshotEdgar(ticker) || null;

// server/macro/universe.ts
var pk = (s, name, sector) => ({ s, y: `${s}.KA`, name, region: "PK", c: "PK", sector });
var as = (y, name, c, sector) => ({ s: y, y, name, region: "ASIA", c, sector });
var us = (y, name, sector) => ({ s: y, y, name, region: "US", c: "US", sector });
var eu = (y, name, c, sector) => ({ s: y, y, name, region: "EU", c, sector });
var gl = (y, name, c, sector) => ({ s: y, y, name, region: "GLOBAL", c, sector });
var UNIVERSE = [
  // ── Pakistan (PSX) ─────────────────────────────────────────────
  pk("OGDC", "Oil & Gas Development Co", "Oil & Gas E&P"),
  pk("PPL", "Pakistan Petroleum", "Oil & Gas E&P"),
  pk("MARI", "Mari Energies", "Oil & Gas E&P"),
  pk("POL", "Pakistan Oilfields", "Oil & Gas E&P"),
  pk("PSO", "Pakistan State Oil", "Oil Marketing"),
  pk("APL", "Attock Petroleum", "Oil Marketing"),
  pk("SNGP", "Sui Northern Gas Pipelines", "Gas Utilities"),
  pk("SSGC", "Sui Southern Gas", "Gas Utilities"),
  pk("ATRL", "Attock Refinery", "Refinery"),
  pk("NRL", "National Refinery", "Refinery"),
  pk("PRL", "Pakistan Refinery", "Refinery"),
  pk("HBL", "Habib Bank", "Banks"),
  pk("UBL", "United Bank", "Banks"),
  pk("MCB", "MCB Bank", "Banks"),
  pk("MEBL", "Meezan Bank", "Banks"),
  pk("BAFL", "Bank Alfalah", "Banks"),
  pk("BAHL", "Bank AL Habib", "Banks"),
  pk("ABL", "Allied Bank", "Banks"),
  pk("NBP", "National Bank of Pakistan", "Banks"),
  pk("FABL", "Faysal Bank", "Banks"),
  pk("AKBL", "Askari Bank", "Banks"),
  pk("ENGROH", "Engro Holdings", "Conglomerate / Fertilizer"),
  pk("EFERT", "Engro Fertilizers", "Fertilizer"),
  pk("FFC", "Fauji Fertilizer", "Fertilizer"),
  pk("FATIMA", "Fatima Fertilizer", "Fertilizer"),
  pk("LUCK", "Lucky Cement", "Cement"),
  pk("DGKC", "D.G. Khan Cement", "Cement"),
  pk("MLCF", "Maple Leaf Cement", "Cement"),
  pk("FCCL", "Fauji Cement", "Cement"),
  pk("CHCC", "Cherat Cement", "Cement"),
  pk("KOHC", "Kohat Cement", "Cement"),
  pk("PIOC", "Pioneer Cement", "Cement"),
  pk("HUBC", "Hub Power", "Power"),
  pk("KAPCO", "Kot Addu Power", "Power"),
  pk("NCPL", "Nishat Chunian Power", "Power"),
  pk("KEL", "K-Electric", "Power"),
  pk("SYS", "Systems Limited", "Technology"),
  pk("TRG", "TRG Pakistan", "Technology"),
  pk("AVN", "Avanceon", "Technology"),
  pk("NESTLE", "Nestle Pakistan", "Consumer"),
  pk("UNITY", "Unity Foods", "Consumer"),
  pk("COLG", "Colgate-Palmolive Pakistan", "Consumer"),
  pk("MTL", "Millat Tractors", "Autos"),
  pk("INDU", "Indus Motor", "Autos"),
  pk("HCAR", "Honda Atlas Cars", "Autos"),
  // PSMC delisted in 2024.
  pk("EPCL", "Engro Polymer & Chemicals", "Chemicals"),
  pk("LOTCHEM", "Lotte Chemical Pakistan", "Chemicals"),
  pk("LCI", "Lucky Core Industries (formerly ICI Pakistan)", "Chemicals"),
  pk("ISL", "International Steels", "Steel"),
  pk("ASTL", "Amreli Steels", "Steel"),
  pk("NML", "Nishat Mills", "Textile"),
  pk("ILP", "Interloop", "Textile"),
  pk("GATM", "Gul Ahmed Textile", "Textile"),
  pk("SEARL", "The Searle Company", "Pharma"),
  pk("GLAXO", "GlaxoSmithKline Pakistan", "Pharma"),
  pk("ABOT", "Abbott Laboratories Pakistan", "Pharma"),
  pk("PAEL", "Pak Elektron", "Industrial"),
  pk("PTC", "Pakistan Telecommunication Co", "Telecom"),
  // ── Asia-Pacific & Middle East ─────────────────────────────────
  as("7203.T", "Toyota Motor", "JP", "Autos"),
  as("6758.T", "Sony Group", "JP", "Technology"),
  as("9984.T", "SoftBank Group", "JP", "Investment / Tech"),
  as("8306.T", "Mitsubishi UFJ Financial", "JP", "Banks"),
  as("6861.T", "Keyence", "JP", "Industrial Tech"),
  as("9432.T", "NTT", "JP", "Telecom"),
  as("7974.T", "Nintendo", "JP", "Gaming"),
  as("8035.T", "Tokyo Electron", "JP", "Semiconductors"),
  as("9983.T", "Fast Retailing", "JP", "Retail"),
  as("0700.HK", "Tencent", "HK", "Internet"),
  as("9988.HK", "Alibaba", "HK", "E-commerce"),
  as("0005.HK", "HSBC Holdings", "HK", "Banks"),
  as("1299.HK", "AIA Group", "HK", "Insurance"),
  as("3690.HK", "Meituan", "HK", "Internet"),
  as("0939.HK", "China Construction Bank", "HK", "Banks"),
  as("1810.HK", "Xiaomi", "HK", "Technology"),
  as("1398.HK", "ICBC", "HK", "Banks"),
  as("2318.HK", "Ping An Insurance", "HK", "Insurance"),
  as("0941.HK", "China Mobile", "HK", "Telecom"),
  as("RELIANCE.NS", "Reliance Industries", "IN", "Conglomerate"),
  as("TCS.NS", "Tata Consultancy Services", "IN", "IT Services"),
  as("HDFCBANK.NS", "HDFC Bank", "IN", "Banks"),
  as("INFY.NS", "Infosys", "IN", "IT Services"),
  as("ICICIBANK.NS", "ICICI Bank", "IN", "Banks"),
  as("BHARTIARTL.NS", "Bharti Airtel", "IN", "Telecom"),
  as("SBIN.NS", "State Bank of India", "IN", "Banks"),
  as("ITC.NS", "ITC", "IN", "Consumer"),
  as("LT.NS", "Larsen & Toubro", "IN", "Industrial"),
  as("HINDUNILVR.NS", "Hindustan Unilever", "IN", "Consumer"),
  as("005930.KS", "Samsung Electronics", "KR", "Semiconductors"),
  as("000660.KS", "SK Hynix", "KR", "Semiconductors"),
  as("373220.KS", "LG Energy Solution", "KR", "Batteries"),
  as("005380.KS", "Hyundai Motor", "KR", "Autos"),
  as("2330.TW", "TSMC", "TW", "Semiconductors"),
  as("2317.TW", "Hon Hai (Foxconn)", "TW", "Electronics"),
  as("2454.TW", "MediaTek", "TW", "Semiconductors"),
  as("PDD", "PDD Holdings", "CN", "E-commerce"),
  as("BIDU", "Baidu", "CN", "Internet"),
  as("D05.SI", "DBS Group", "SG", "Banks"),
  as("1155.KL", "Maybank", "MY", "Banks"),
  as("BBCA.JK", "Bank Central Asia", "ID", "Banks"),
  as("CBA.AX", "Commonwealth Bank", "AU", "Banks"),
  as("BHP.AX", "BHP Group", "AU", "Mining"),
  as("CSL.AX", "CSL", "AU", "Healthcare"),
  as("2222.SR", "Saudi Aramco", "SA", "Oil & Gas"),
  as("1120.SR", "Al Rajhi Bank", "SA", "Banks"),
  // ── United States (beyond the 14 SEC-filing names) ─────────────
  us("BRK-B", "Berkshire Hathaway", "Financials"),
  us("AVGO", "Broadcom", "Semiconductors"),
  us("ORCL", "Oracle", "Software"),
  us("CRM", "Salesforce", "Software"),
  us("ADBE", "Adobe", "Software"),
  us("COST", "Costco", "Consumer Staples"),
  us("PG", "Procter & Gamble", "Consumer Staples"),
  us("JNJ", "Johnson & Johnson", "Healthcare"),
  us("UNH", "UnitedHealth", "Healthcare"),
  us("HD", "Home Depot", "Retail"),
  us("BAC", "Bank of America", "Financials"),
  us("MA", "Mastercard", "Financials"),
  us("KO", "Coca-Cola", "Consumer Staples"),
  us("PEP", "PepsiCo", "Consumer Staples"),
  us("MRK", "Merck", "Healthcare"),
  us("ABBV", "AbbVie", "Healthcare"),
  us("CVX", "Chevron", "Energy"),
  us("DIS", "Walt Disney", "Communication"),
  us("INTC", "Intel", "Semiconductors"),
  us("QCOM", "Qualcomm", "Semiconductors"),
  us("PLTR", "Palantir", "Software"),
  us("UBER", "Uber", "Technology"),
  us("NKE", "Nike", "Consumer"),
  us("MCD", "McDonald's", "Consumer"),
  us("WFC", "Wells Fargo", "Financials"),
  us("GS", "Goldman Sachs", "Financials"),
  us("CAT", "Caterpillar", "Industrials"),
  us("BA", "Boeing", "Industrials"),
  us("PFE", "Pfizer", "Healthcare"),
  us("CSCO", "Cisco", "Technology"),
  us("IBM", "IBM", "Technology"),
  us("NOW", "ServiceNow", "Software"),
  us("COIN", "Coinbase", "Financials"),
  // ── Europe ─────────────────────────────────────────────────────
  eu("ASML", "ASML", "NL", "Semiconductor equipment"),
  eu("SAP", "SAP", "DE", "Software"),
  eu("NVO", "Novo Nordisk", "DK", "Healthcare"),
  eu("SHEL", "Shell", "GB", "Energy"),
  eu("AZN", "AstraZeneca", "GB", "Healthcare"),
  eu("TTE", "TotalEnergies", "FR", "Energy"),
  eu("SNY", "Sanofi", "FR", "Healthcare"),
  eu("MC.PA", "LVMH", "FR", "Luxury"),
  eu("SIE.DE", "Siemens", "DE", "Industrials"),
  eu("NESN.SW", "Nestle", "CH", "Consumer Staples"),
  eu("ROP.SW", "Roche participation certificate", "CH", "Healthcare"),
  eu("OR.PA", "L'Oreal", "FR", "Consumer"),
  eu("AIR.PA", "Airbus", "FR", "Aerospace"),
  // ── Other global ───────────────────────────────────────────────
  gl("SHOP", "Shopify", "CA", "Software"),
  gl("RY", "Royal Bank of Canada", "CA", "Banks"),
  gl("ENB", "Enbridge", "CA", "Energy"),
  gl("MELI", "MercadoLibre", "AR", "E-commerce")
];
var COUNTRY_MACRO = {
  US: { asset: "US500", label: "US Macro Backdrop (S&P 500 fundamentals)" },
  JP: { asset: "JP225", label: "Japan Macro Backdrop (Nikkei fundamentals)" },
  GB: { asset: "UK100", label: "UK Macro Backdrop (FTSE fundamentals)" },
  DE: { asset: "GER40", label: "Germany/Euro Macro Backdrop (DAX fundamentals)" },
  AU: { asset: "AUS200", label: "Australia Macro Backdrop (ASX fundamentals)" }
};
var pkSector = (re) => (s) => s.region === "PK" && re.test(s.sector);
var BASKETS = [
  { symbol: "KSE100", name: "KSE-100 \xB7 Pakistan blue-chip basket", region: "PK", desc: "Average fundamental score of every tracked PSX blue chip that has live data (the heavyweights that drive the KSE-100). Not the official index weights.", pick: (s) => s.region === "PK" },
  { symbol: "PK-BANKS", name: "PSX Banks", region: "PK", desc: "Pakistani listed banks.", pick: pkSector(/^Banks$/) },
  { symbol: "PK-ENERGY", name: "PSX Oil, Gas & Refining", region: "PK", desc: "E&P, OMCs, gas utilities and refineries.", pick: pkSector(/Oil|Gas|Refinery/) },
  { symbol: "PK-FERT", name: "PSX Fertilizer", region: "PK", desc: "Fertilizer producers.", pick: pkSector(/Fertilizer/) },
  { symbol: "PK-CEMENT", name: "PSX Cement", region: "PK", desc: "Cement producers.", pick: pkSector(/^Cement$/) },
  { symbol: "PK-POWER", name: "PSX Power", region: "PK", desc: "Independent power producers and utilities.", pick: pkSector(/^Power$/) },
  { symbol: "PK-TECH", name: "PSX Technology", region: "PK", desc: "Software and technology exporters.", pick: pkSector(/^Technology$/) },
  { symbol: "PK-AUTO", name: "PSX Autos", region: "PK", desc: "Car and tractor makers.", pick: pkSector(/^Autos$/) },
  { symbol: "HK-TOP", name: "Hong Kong / China leaders", region: "ASIA", desc: "Largest Hong Kong-listed names (Hang Seng heavyweights).", pick: (s) => s.c === "HK" || s.c === "CN" },
  { symbol: "IN-TOP", name: "India leaders (Nifty heavyweights)", region: "ASIA", desc: "Largest Indian companies.", pick: (s) => s.c === "IN" },
  { symbol: "JP-TOP", name: "Japan leaders", region: "ASIA", desc: "Largest Japanese companies.", pick: (s) => s.c === "JP" },
  { symbol: "ASIA-TOP", name: "Asia-Pacific leaders", region: "ASIA", desc: "All tracked Asia-Pacific and Middle-East blue chips.", pick: (s) => s.region === "ASIA" },
  { symbol: "EU-TOP", name: "Europe leaders", region: "EU", desc: "Largest European companies.", pick: (s) => s.region === "EU" },
  { symbol: "US-MEGA", name: "US mega-cap basket", region: "US", desc: "Largest US companies tracked (SEC filings + Yahoo).", pick: (s) => s.region === "US", withSecUs: true },
  { symbol: "WORLD-TOP", name: "World leaders (all tracked)", region: "WORLD", desc: "Every tracked non-Pakistani company.", pick: (s) => s.region !== "PK", withSecUs: true }
];

// server/macro/globalStocks.ts
var DAY2 = 864e5;
var r2 = (v) => Math.round(v * 100) / 100;
var T = (d) => (/* @__PURE__ */ new Date(`${d}T00:00:00Z`)).getTime();
var ageOf = (d, now) => Math.max(0, (now - T(d)) / DAY2);
var NO_BALANCE_SECTOR = /bank|insurance|financial/i;
function pct(a, b) {
  return b !== 0 ? (a - b) / Math.abs(b) * 100 : null;
}
function yoy(q, a) {
  for (const [ser, kind] of [[q, "quarter"], [a, "year"]]) {
    if (!ser || ser.length < 2) continue;
    const [ld, lv] = ser[ser.length - 1];
    for (let i = ser.length - 2; i >= 0; i--) {
      const diff = (T(ld) - T(ser[i][0])) / DAY2;
      if (diff >= 345 && diff <= 385) return { latest: lv, prior: ser[i][1], latestDate: ld, priorDate: ser[i][0], kind };
      if (diff > 385) break;
    }
  }
  return null;
}
var last = (s) => s && s.length ? s[s.length - 1] : null;
var sameDate = (a, d) => a?.find((p) => p[0] === d)?.[1] ?? null;
function ind(sym, rec, id, name, desc, weight, note, fn) {
  return {
    kind: "custom",
    id: `${sym}_${id}`,
    name,
    desc,
    freq: "Quarterly",
    polarity: 1,
    weight,
    polarityNote: note,
    compute: (ctx) => {
      const r = rec();
      if (sym === "TRG" && ["rev", "nm", "om", "fcf"].includes(id)) return null;
      const snapDate = snapshotMeta()?.generatedAt;
      const primary = r && snapDate ? fn(r, snapDate) : null;
      const quarter = ["rev", "ni", "op", "om"].includes(id) ? issuerQuarter(sym, r, ctx.now) : null;
      if (quarter && (!primary || primary.asOf < quarter.end || primary.previous === null)) {
        const result = fn(quarter.record, quarter.end);
        if (result) return {
          observation: {
            actual: result.actual,
            previous: result.previous,
            forecast: null,
            unit: result.unit,
            releasedAt: new Date(quarter.approved).toISOString(),
            sourceTitle: sym + " " + name,
            sourceName: quarter.issuer + " \xB7 quarterly statement",
            sourceUrl: quarter.url
          },
          components: [{ key: "trend", label: name, value: result.value, weight: 1, detail: result.detail }],
          reasoning: result.reasoning + " " + quarter.basis + " report for the three months ended " + quarter.end + ".",
          ageDays: ageOf(quarter.end, ctx.now),
          intervalDays: 110
        };
      }
      if (!r) return null;
      const o = primary;
      if (!o) return null;
      if (ageOf(o.asOf.slice(0, 10), ctx.now) > 548) return null;
      const basis = o.revenuePeriod && r.revenueBases?.[o.revenuePeriod];
      const note2 = basis ? " Revenue basis: " + basis + "." : o.revenuePeriod && !r.revenueBases && r.revenueBasis ? " This report includes a revenue fallback (" + r.revenueBasis + ")." : "";
      return {
        observation: {
          actual: o.actual,
          forecast: null,
          previous: o.previous,
          releasedAt: new Date(o.asOf).toISOString(),
          unit: o.unit,
          sourceTitle: `${sym} ${name}`,
          sourceName: "Yahoo Finance (reported company statements)",
          sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(r.y)}/financials/`
        },
        components: [{ key: "trend", label: name, value: o.value, weight: 1, detail: o.detail }],
        reasoning: o.reasoning + note2,
        ageDays: ageOf(o.asOf.slice(0, 10), ctx.now),
        intervalDays: o.interval ?? 110
      };
    }
  };
}
var money = (v, cur) => {
  const a = Math.abs(v);
  const s = a >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : a >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : String(r2(v));
  return `${cur || ""} ${s}`.trim();
};
function growthInd(sym, rec, o) {
  return ind(sym, rec, o.id, o.name, o.desc, o.weight, "Faster growth = bullish", (r, snap2) => {
    const p = yoy(r.ts[o.q], r.ts[o.a]);
    if (p) {
      const g = pct(p.latest, p.prior);
      if (g === null) return null;
      const cap = Math.max(-150, Math.min(150, g));
      return {
        value: squash((cap - o.centre) / o.scale),
        detail: `${g >= 0 ? "+" : ""}${r2(g)}% YoY (${p.latestDate})`,
        reasoning: `${o.name}: ${o.money ? money(p.latest, r.currency) : r2(p.latest)} (${p.latestDate}) vs ${o.money ? money(p.prior, r.currency) : r2(p.prior)} (${p.priorDate}) \u2192 ${g >= 0 ? "+" : ""}${r2(g)}% ${p.kind === "year" ? "annual" : "quarterly"} YoY.`,
        revenuePeriod: o.id === "rev" ? p.kind === "year" ? "annual" : "quarterly" : void 0,
        actual: p.latest,
        previous: p.prior,
        unit: o.money ? r.currency || "" : "",
        asOf: p.latestDate,
        interval: p.kind === "year" ? 380 : 110
      };
    }
    const fdv = o.fdKey ? r.fd[o.fdKey] : null;
    if (fdv !== null && fdv !== void 0) {
      const g = fdv * 100;
      return {
        value: squash((Math.max(-150, Math.min(150, g)) - o.centre) / o.scale),
        detail: `${g >= 0 ? "+" : ""}${r2(g)}% YoY (latest quarter)`,
        reasoning: `${o.name}: ${g >= 0 ? "+" : ""}${r2(g)}% year-over-year in the latest reported quarter.`,
        actual: r2(g),
        previous: null,
        unit: "%",
        asOf: snap2,
        interval: 110
      };
    }
    return null;
  });
}
function buildPillars(sym, sector, rec) {
  const growth = { id: "growth", name: "Revenue & Earnings Growth", desc: "Year-over-year growth in the latest reported period.", weight: 35, indicators: [
    growthInd(sym, rec, { id: "rev", name: "Revenue Growth (YoY)", desc: "Latest revenue vs the same period a year earlier.", weight: 3, q: "quarterlyTotalRevenue", a: "annualTotalRevenue", fdKey: "revenueGrowth", centre: 6, scale: 10, money: true }),
    growthInd(sym, rec, { id: "ni", name: "Net Income Growth (YoY)", desc: "Profit after tax vs the same period a year earlier.", weight: 3, q: "quarterlyNetIncome", a: "annualNetIncome", fdKey: "earningsGrowth", centre: 8, scale: 18, money: true }),
    growthInd(sym, rec, { id: "op", name: "Operating Income Growth (YoY)", desc: "Core profit before interest and tax.", weight: 1.5, q: "quarterlyOperatingIncome", a: "annualOperatingIncome", centre: 8, scale: 18, money: true })
  ] };
  const profitability = { id: "profitability", name: "Profitability & Returns", desc: "Margins, their direction and return on shareholders\u2019 capital.", weight: 25, indicators: [
    ind(sym, rec, "nm", "Net Margin", "Net income as a share of revenue (trailing twelve months where reported).", 2, "Higher margin = higher quality = bullish", (r, snap2) => {
      const tr = last(r.ts.trailingTotalRevenue), tn = last(r.ts.trailingNetIncome);
      let m = null, asOf = snap2, label = "trailing 12 months";
      if (tr && tn && tr[0] === tn[0] && tr[1] > 0) {
        m = tn[1] / tr[1] * 100;
        asOf = tr[0];
      } else {
        const ar = last(r.ts.annualTotalRevenue), an = last(r.ts.annualNetIncome);
        if (ar && an && ar[0] === an[0] && ar[1] > 0) {
          m = an[1] / ar[1] * 100;
          asOf = ar[0];
          label = "latest fiscal year";
        } else if (r.fd.profitMargins !== null && r.fd.profitMargins !== void 0) {
          m = r.fd.profitMargins * 100;
          label = "trailing";
        }
      }
      if (m === null) return null;
      return { value: squash((m - 8) / 10), detail: `${r2(m)}%`, reasoning: `Net margin ${r2(m)}% (${label}).`, revenuePeriod: label === "latest fiscal year" ? "annual" : label === "trailing 12 months" ? "trailing" : void 0, actual: r2(m), previous: null, unit: "%", asOf, interval: label === "latest fiscal year" ? 380 : 200 };
    }),
    ind(sym, rec, "om", "Operating Margin Trend", "Change in operating margin vs a year ago (percentage points).", 2, "Expanding margins = bullish", (r) => {
      const o = yoy(r.ts.quarterlyOperatingIncome, r.ts.annualOperatingIncome);
      if (!o) return null;
      const rv = o.kind === "quarter" ? yoy(r.ts.quarterlyTotalRevenue, void 0) : yoy(void 0, r.ts.annualTotalRevenue);
      if (!rv || rv.latestDate !== o.latestDate || rv.priorDate !== o.priorDate || rv.latest <= 0 || rv.prior <= 0) return null;
      const now = o.latest / rv.latest * 100, then = o.prior / rv.prior * 100;
      return {
        value: squash((now - then) / 3),
        detail: `${r2(then)}% \u2192 ${r2(now)}%`,
        reasoning: `Operating margin ${r2(then)}% \u2192 ${r2(now)}% (${now - then >= 0 ? "+" : ""}${r2(now - then)}pp).`,
        revenuePeriod: o.kind === "year" ? "annual" : "quarterly",
        actual: r2(now),
        previous: r2(then),
        unit: "%",
        asOf: o.latestDate,
        interval: o.kind === "year" ? 380 : 110
      };
    }),
    ind(sym, rec, "roe", "Return on Equity", "Profit earned per unit of shareholders\u2019 equity.", 2, "Higher ROE = bullish", (r, snap2) => {
      let roe = null, asOf = snap2, basis = "trailing";
      if (r.fd.returnOnEquity !== null && r.fd.returnOnEquity !== void 0) roe = r.fd.returnOnEquity * 100;
      else {
        const an = last(r.ts.annualNetIncome), eq = last(r.ts.annualStockholdersEquity);
        if (an && eq && an[0] === eq[0] && eq[1] > 0) {
          roe = an[1] / eq[1] * 100;
          asOf = an[0];
          basis = "latest fiscal year";
        }
      }
      if (roe === null) return null;
      return { value: squash((roe - 12) / 10), detail: `${r2(roe)}%`, reasoning: `Return on equity ${r2(roe)}% (${basis}).`, actual: r2(roe), previous: null, unit: "%", asOf, interval: 200 };
    })
  ] };
  const noBal = NO_BALANCE_SECTOR.test(sector);
  const balance = { id: "balance", name: "Cash Flow & Balance Sheet", desc: "Free cash flow and leverage (not applicable to banks and insurers).", weight: 20, indicators: [
    ind(sym, rec, "fcf", "Free Cash Flow Margin", "Operating cash flow minus capex as % of revenue (latest fiscal year).", 2, "Higher FCF margin = bullish", (r, snap2) => {
      const ocf = last(r.ts.annualOperatingCashFlow), rev = last(r.ts.annualTotalRevenue);
      const cx = ocf && sameDate(r.ts.annualCapitalExpenditure, ocf[0]);
      if (ocf && rev && ocf[0] === rev[0] && rev[1] > 0 && cx !== null) {
        const m = (ocf[1] - Math.abs(cx)) / rev[1] * 100;
        return { value: squash((m - 8) / 10), detail: `${r2(m)}% (${ocf[0]})`, reasoning: `Free cash flow margin ${r2(m)}% in fiscal year ending ${ocf[0]}.`, actual: r2(m), previous: null, unit: "%", asOf: ocf[0], revenuePeriod: "annual", interval: 380 };
      }
      if (r.fd.freeCashflow !== null && r.fd.freeCashflow !== void 0 && r.fd.totalRevenue) {
        const m = r.fd.freeCashflow / r.fd.totalRevenue * 100;
        return { value: squash((m - 8) / 10), detail: `${r2(m)}% (trailing)`, reasoning: `Free cash flow margin ${r2(m)}% (trailing twelve months).`, actual: r2(m), previous: null, unit: "%", asOf: snap2, interval: 200 };
      }
      return null;
    }),
    ind(sym, rec, "de", "Debt to Equity", "Total debt divided by shareholders\u2019 equity.", 1.5, "Lower leverage = bullish", (r, snap2) => {
      let de = null, asOf = snap2;
      const d = last(r.ts.annualTotalDebt), e = last(r.ts.annualStockholdersEquity);
      if (d && e && d[0] === e[0] && e[1] > 0) {
        de = d[1] / e[1];
        asOf = e[0];
      } else if (r.fd.debtToEquity !== null && r.fd.debtToEquity !== void 0) de = r.fd.debtToEquity / 100;
      if (de === null) return null;
      return { value: -squash((de - 0.8) / 0.8), detail: `${r2(de)}\xD7`, reasoning: `Debt / equity = ${r2(de)}\xD7.`, actual: r2(de), previous: null, unit: "\xD7", asOf, interval: 380 };
    })
  ] };
  const valuation = { id: "valuation", name: "Valuation & Analyst Outlook", desc: "What the market and analysts expect from here (where published).", weight: 20, indicators: [
    ind(sym, rec, "rec", "Analyst Consensus", "Mean analyst rating (1 = strong buy \u2026 5 = sell).", 2, "Stronger buy consensus = bullish", (r, snap2) => {
      const m = r.fd.recommendationMean, n = r.fd.analysts ?? 0;
      if (m === null || m === void 0 || n < 3) return null;
      return { value: Math.max(-1, Math.min(1, (3 - m) / 1.5)), detail: `${r2(m)} / 5 (${n} analysts)`, reasoning: `Analyst consensus ${r2(m)} on a 1 (strong buy)\u20135 (sell) scale from ${n} analysts.`, actual: r2(m), previous: null, unit: "/5", asOf: snap2, interval: 40 };
    }),
    ind(sym, rec, "tgt", "Upside to Analyst Target", "Mean analyst price target vs the current price.", 2, "More upside = bullish", (r, snap2) => {
      const t = r.fd.targetMeanPrice, p = r.fd.currentPrice ?? r.price, n = r.fd.analysts ?? 0;
      if (!t || !p || n < 3) return null;
      const up = (t / p - 1) * 100;
      return { value: squash((up - 8) / 15), detail: `${up >= 0 ? "+" : ""}${r2(up)}%`, reasoning: `Mean analyst target ${r2(t)} vs price ${r2(p)} \u2192 ${up >= 0 ? "+" : ""}${r2(up)}% implied.`, actual: r2(up), previous: null, unit: "%", asOf: snap2, interval: 40 };
    }),
    ind(sym, rec, "fwd", "Earnings Outlook (forward vs trailing P/E)", "Implied next-year EPS growth from forward vs trailing P/E.", 1.5, "Higher expected earnings growth = bullish", (r, snap2) => {
      const tp = r.sd.trailingPE, fp = r.sd.forwardPE;
      if (!tp || !fp || tp <= 0 || fp <= 0) return null;
      const g = (tp / fp - 1) * 100;
      return { value: squash((Math.max(-80, Math.min(80, g)) - 8) / 15), detail: `P/E ${r2(tp)} \u2192 ${r2(fp)}`, reasoning: `Trailing P/E ${r2(tp)} vs forward ${r2(fp)} \u2192 analysts expect ${g >= 0 ? "+" : ""}${r2(g)}% EPS growth.`, actual: r2(fp), previous: r2(tp), unit: "\xD7 P/E", asOf: snap2, interval: 40 };
    }),
    ind(sym, rec, "peg", "Growth-Adjusted Valuation (PEG)", "P/E relative to expected earnings growth; ~1 is fair, higher is expensive.", 1, "Lower PEG = cheaper for its growth = bullish", (r, snap2) => {
      const p = r.ks.pegRatio;
      if (!p || p <= 0 || p > 20) return null;
      return { value: -squash((p - 1.5) / 1), detail: `PEG ${r2(p)}`, reasoning: `PEG ratio ${r2(p)} (\u22481 fair; above 2 expensive for its growth).`, actual: r2(p), previous: null, unit: "\xD7", asOf: snap2, interval: 40 };
    })
  ] };
  return noBal ? [growth, profitability, valuation] : [growth, profitability, balance, valuation];
}
function metaFor(u, rec) {
  return {
    get region() {
      return u.region;
    },
    get country() {
      return u.c;
    },
    get sector() {
      return u.sector;
    },
    get macroAsset() {
      return COUNTRY_MACRO[u.c]?.asset ?? null;
    },
    get price() {
      return rec()?.price ?? null;
    },
    get currency() {
      return rec()?.currency ?? null;
    },
    get change1y() {
      return rec()?.change1y ?? null;
    },
    get pe() {
      const v = rec()?.sd.trailingPE;
      return v ? r2(v) : null;
    },
    get fwdPe() {
      const v = rec()?.sd.forwardPE;
      return v ? r2(v) : null;
    },
    get divYield() {
      const v = rec()?.sd.dividendYield;
      return v ? r2(v * 100) : null;
    },
    get yahoo() {
      return rec()?.y ?? u.y ?? null;
    }
  };
}
function globalSpec(u) {
  const rec = () => getYahoo(u.s);
  const pillars = buildPillars(u.s, u.sector, rec);
  const macro = COUNTRY_MACRO[u.c];
  if (macro) pillars.push({ id: "macro", name: macro.label.split(" (")[0], desc: `The ${macro.asset} fundamental score (growth, policy, inflation, risk).`, weight: 15, indicators: [], mirror: { asset: macro.asset, sign: 1 } });
  return { symbol: u.s, name: u.name, assetClass: "STOCKS", pillars, meta: metaFor(u, rec) };
}
var GLOBAL_STOCK_SPECS = UNIVERSE.map(globalSpec);
function valuationPillarFor(ticker, sector) {
  const v = buildPillars(ticker, sector, () => getYahoo(ticker)).find((p) => p.id === "valuation");
  return { ...v, weight: 15 };
}
var coreStockMeta = (t) => metaFor({ s: t.ticker, name: t.name, region: "US", c: "US", sector: t.sector }, () => getYahoo(t.ticker));
function members(b) {
  const list = UNIVERSE.filter(b.pick).map((s) => s.s);
  if (b.withSecUs) list.push(...STOCKS.map((s) => s.ticker));
  return list;
}
function basketSpec(b) {
  const mem = members(b);
  const scored = (ctx) => mem.map((s) => ({ s, r: ctx.results.get(s) })).filter((x) => x.r && x.r.score !== null && x.r.confidence >= 40);
  const need = Math.max(2, Math.ceil(mem.length * 0.4));
  const mk = (id, name, desc, weight, note, fn) => ({
    kind: "custom",
    id: `${b.symbol}_${id}`,
    name,
    desc,
    freq: "Quarterly",
    polarity: 1,
    weight,
    polarityNote: note,
    compute: (ctx) => {
      const rows = scored(ctx);
      if (rows.length < need) return null;
      const o = fn(rows, ctx);
      if (!o) return null;
      const asOf = snapshotMeta()?.generatedAt;
      if (!asOf) return null;
      return {
        observation: { actual: o.actual, forecast: null, previous: null, releasedAt: asOf, unit: "", sourceTitle: `${b.symbol} ${name}`, sourceName: "Constituent fundamentals (issuer reports, Yahoo Finance and SEC EDGAR)", sourceUrl: "https://finance.yahoo.com/" },
        components: [{ key: "trend", label: name, value: o.value, weight: 1, detail: o.detail }],
        reasoning: o.reasoning,
        ageDays: (ctx.now - Date.parse(asOf)) / 864e5,
        intervalDays: 30
      };
    }
  });
  const spec = { id: "constituents", name: "Constituent Fundamentals", desc: "Aggregated from the fundamental scores of the companies inside the basket.", weight: 100, indicators: [
    mk("avg", "Average constituent score", "Equal-weighted average fundamental score of constituents with enough data.", 3, "Healthier constituents = bullish", (rows) => {
      const avg = rows.reduce((a, x) => a + x.r.score, 0) / rows.length;
      const top = [...rows].sort((a, b2) => b2.r.score - a.r.score);
      return {
        value: avg / 100,
        detail: `${avg >= 0 ? "+" : ""}${r2(avg)} avg of ${rows.length}/${mem.length}`,
        actual: r2(avg),
        reasoning: `Equal-weighted average of ${rows.length} of ${mem.length} constituents is ${avg >= 0 ? "+" : ""}${r2(avg)}. Strongest: ${top.slice(0, 3).map((x) => x.s).join(", ")}; weakest: ${top.slice(-3).reverse().map((x) => x.s).join(", ")}.`
      };
    }),
    mk("breadth", "Breadth (bullish minus bearish share)", "Share of constituents with a bullish score minus the share with a bearish score.", 2, "More bullish companies than bearish = bullish", (rows) => {
      const bull = rows.filter((x) => x.r.score >= 10).length, bear = rows.filter((x) => x.r.score <= -10).length;
      const net = (bull - bear) / rows.length * 100;
      return {
        value: net / 100,
        detail: `${bull} bullish \xB7 ${bear} bearish \xB7 ${rows.length - bull - bear} neutral`,
        actual: r2(net),
        reasoning: `${bull} of ${rows.length} constituents are bullish and ${bear} bearish \u2192 net breadth ${net >= 0 ? "+" : ""}${r2(net)}%.`
      };
    })
  ] };
  return { symbol: b.symbol, name: b.name, assetClass: "INDICES", pillars: [spec], meta: { region: b.region, kind: "basket", desc: b.desc, members: mem.length, sector: "Basket index" } };
}
var BASKET_SPECS = BASKETS.map(basketSpec);
function applyBasketConfidence(results) {
  for (const b of BASKETS) {
    const r = results.get(b.symbol);
    if (!r) continue;
    const mem = members(b);
    const rows = mem.map((m) => results.get(m)).filter((x) => x && x.score !== null && x.confidence >= 40);
    const cov = mem.length ? rows.length / mem.length : 0;
    const avg = rows.length ? rows.reduce((a, x) => a + x.confidence, 0) / rows.length : 0;
    r.confidence = Math.round(cov * avg);
    const need = Math.max(2, Math.ceil(mem.length * 0.4));
    r.summary = r.score === null ? b.name + " needs " + need + " sufficiently covered companies. " + rows.length + " of " + mem.length + " currently qualify." : r.summary.replace(/confidence \d+%/, "confidence " + r.confidence + "%");
    if (r.meta) r.meta.covered = rows.length;
  }
}
function explainStockCoverage(results, now) {
  for (const symbol of monitoredReports) {
    const asset = results.get(symbol);
    if (!asset || asset.score !== null) continue;
    const period = latestIncomePeriod(getYahoo(symbol));
    if (!period || Date.parse(period) > now) continue;
    asset.summary = "Latest income statement in this feed ends " + period + ". Too little current evidence for a score. New reports are checked automatically.";
  }
}

// server/sentiment/storage.ts
var STORAGE_FILE = "retail_sentiment_store.json";
var THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1e3;
var ONE_HOUR_MS = 60 * 60 * 1e3;
var SNAPSHOT_MIN_INTERVAL_MS = 5 * 60 * 1e3;
var DEFAULT_STORE = {
  cache: {},
  snapshots: [],
  lastUpdated: 0
};
var SentimentStorage = class {
  constructor() {
    this.data = safeReadJsonFile(STORAGE_FILE, DEFAULT_STORE);
    if (!this.data.cache) this.data.cache = {};
    if (!Array.isArray(this.data.snapshots)) this.data.snapshots = [];
    this.purgeBinanceCommodities();
  }
  /**
   * Remove ALL Binance/Bybit gold, silver, and natural gas rows from storage
   * Commodities must come EXCLUSIVELY from Myfxbook API
   */
  purgeBinanceCommodities() {
    const purgeSymbols = /* @__PURE__ */ new Set(["XAUUSD", "XAGUSD", "NATGAS", "XAUUSDT", "XAGUSDT", "NATGASUSDT"]);
    let modified = false;
    for (const sym of Object.keys(this.data.cache)) {
      const item = this.data.cache[sym];
      const isBinanceCommodity = purgeSymbols.has(sym) && (item?.source?.includes("Binance") || item?.source?.includes("Bybit"));
      const isUnverifiedAggregate = item?.source === "Myfxbook Community Outlook & Broker Aggregate" || item?.source === "Broker Aggregate & Community Outlook";
      if (isBinanceCommodity || isUnverifiedAggregate) {
        delete this.data.cache[sym];
        modified = true;
      }
    }
    const prevSnapCount = this.data.snapshots.length;
    this.data.snapshots = this.data.snapshots.filter((s) => {
      const isBinanceCommodity = purgeSymbols.has(s.symbol) && (s.source?.includes("Binance") || s.source?.includes("Bybit"));
      const isUnverified = s.source === "Myfxbook Community Outlook & Broker Aggregate" || s.source === "Broker Aggregate & Community Outlook";
      return !isBinanceCommodity && !isUnverified;
    });
    if (this.data.snapshots.length !== prevSnapCount) {
      modified = true;
    }
    if (modified) {
      this.save();
      console.log("[SentimentStorage] Cleaned storage: removed Binance/Bybit commodities and unverified items.");
    }
  }
  /**
   * Persist in-memory store to disk safely
   */
  save() {
    safeWriteJsonFile(STORAGE_FILE, this.data);
  }
  /**
   * Merge newly fetched valid items into cache and append snapshots
   * Rejects invalid/empty data and never replaces good data with bad data
   */
  saveBatch(items) {
    if (!items || items.length === 0) return;
    const now = Date.now();
    this.data.lastUpdated = now;
    const cutoff = now - THIRTY_DAYS_MS;
    this.data.snapshots = this.data.snapshots.filter((s) => s.timestamp >= cutoff);
    for (const item of items) {
      if (!item || !item.symbol || Number.isNaN(item.longPct) || Number.isNaN(item.shortPct)) {
        continue;
      }
      const sum = item.longPct + item.shortPct;
      if (sum < 99 || sum > 101) {
        continue;
      }
      this.data.cache[item.symbol] = {
        ...item,
        fetchedAt: item.fetchedAt || now
      };
      const lastSnap = [...this.data.snapshots].reverse().find((s) => s.symbol === item.symbol);
      if (!lastSnap || now - lastSnap.timestamp >= SNAPSHOT_MIN_INTERVAL_MS) {
        this.data.snapshots.push({
          symbol: item.symbol,
          assetClass: item.assetClass,
          longPct: item.longPct,
          shortPct: item.shortPct,
          source: item.source,
          traderGroup: item.traderGroup,
          timestamp: item.timestamp || now
        });
      }
    }
    this.save();
  }
  /**
   * Compute difference in long percentage versus about 1 hour ago (40 - 90 min window)
   */
  get1HourChange(symbol, currentLongPct) {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1e3;
    const symbolSnaps = this.data.snapshots.filter(
      (s) => s.symbol === symbol && s.timestamp <= now - 20 * 60 * 1e3
    );
    if (symbolSnaps.length === 0) return void 0;
    let closest = symbolSnaps[0];
    let minDiff = Math.abs(closest.timestamp - oneHourAgo);
    for (let i = 1; i < symbolSnaps.length; i++) {
      const diff = Math.abs(symbolSnaps[i].timestamp - oneHourAgo);
      if (diff < minDiff) {
        minDiff = diff;
        closest = symbolSnaps[i];
      }
    }
    if (minDiff > 60 * 60 * 1e3) return void 0;
    const delta = Number((currentLongPct - closest.longPct).toFixed(1));
    return delta;
  }
  /**
   * Get all items currently in cache enriched with 1h delta and staleness
   * If data is older than 1 hour, sets isUnavailable = true
   */
  getAllItems() {
    const now = Date.now();
    const list = Object.values(this.data.cache).map((raw) => {
      const item = { ...raw };
      item.change1hPct = this.get1HourChange(item.symbol, item.longPct);
      const refreshThreshold = item.assetClass === "CRYPTO" ? 2 * 60 * 1e3 : 2 * 20 * 60 * 1e3;
      const age = now - (item.fetchedAt || item.timestamp || 0);
      item.isStale = age > refreshThreshold;
      item.isUnavailable = age > ONE_HOUR_MS;
      return item;
    });
    return {
      items: list,
      lastUpdated: this.data.lastUpdated
    };
  }
  /**
   * Retrieve snapshot history for a symbol
   */
  getSymbolHistory(symbol, timeframe = "24h") {
    const norm = symbol.trim().toUpperCase();
    const current = this.data.cache[norm] || null;
    const now = Date.now();
    let windowMs = 24 * 60 * 60 * 1e3;
    if (timeframe === "7d") windowMs = 7 * 24 * 60 * 60 * 1e3;
    if (timeframe === "30d") windowMs = 30 * 24 * 60 * 60 * 1e3;
    const history = this.data.snapshots.filter((s) => s.symbol === norm && s.timestamp >= now - windowMs).sort((a, b) => a.timestamp - b.timestamp);
    return {
      symbol: norm,
      current,
      history
    };
  }
};
var sentimentStorage = new SentimentStorage();

// server/macro/assets.ts
var DAY3 = 864e5;
var r22 = (v) => Math.round(v * 100) / 100;
var seq = 0;
function cal(concept, country, polarity, weight, polarityNote, extra = {}) {
  return { kind: "cal", id: `${country}_${concept}_${++seq}`, concept, country, polarity, weight, polarityNote, ...extra };
}
function ageOf2(dateIso, now) {
  return Math.max(0, (now - new Date(dateIso).getTime()) / DAY3);
}
function fredInd(o) {
  return {
    kind: "custom",
    id: o.id,
    name: o.name,
    desc: o.desc,
    freq: o.interval && o.interval >= 7 ? "Weekly" : "Daily",
    polarity: o.polarity,
    weight: o.weight,
    polarityNote: o.polarityNote,
    compute: (ctx) => {
      const pts = getCachedFred(o.series);
      const last2 = latest(pts);
      const prev = valueDaysAgo(pts, o.days);
      if (!last2 || !prev) return null;
      const chg = o.pct ? (last2.value - prev.value) / prev.value * 100 : last2.value - prev.value;
      const comps = [{
        key: "trend",
        label: `${o.days}-day change`,
        value: squash(chg / o.changeScale),
        weight: 1,
        detail: `${r22(prev.value)} \u2192 ${r22(last2.value)} (${chg >= 0 ? "+" : ""}${r22(chg)}${o.pct ? "%" : o.unit === "%" ? "pp" : ""})`
      }];
      const z = o.zWeight ? zScore(pts) : null;
      if (o.zWeight && z !== null) comps.push({ key: "level", label: "1-year z-score", value: squash(z / 1.2), weight: o.zWeight, detail: `z = ${r22(z)} vs trailing year` });
      return {
        observation: {
          actual: last2.value,
          forecast: null,
          previous: prev.value,
          releasedAt: new Date(last2.date).toISOString(),
          period: last2.date,
          unit: o.unit,
          sourceTitle: fredSourceOf(o.series).title,
          sourceName: fredSourceOf(o.series).name,
          sourceUrl: fredSourceOf(o.series).url,
          extra: { change: r22(chg), zScore: z === null ? null : r22(z) }
        },
        components: comps,
        reasoning: `${o.name} moved from ${r22(prev.value)} to ${r22(last2.value)} over ~${o.days} days (${chg >= 0 ? "+" : ""}${r22(chg)}${o.pct ? "%" : ""})${z !== null && o.zWeight ? `; 1-year z-score ${r22(z)}` : ""}.`,
        ageDays: ageOf2(last2.date, ctx.now) - 1,
        intervalDays: o.interval ?? 4
      };
    }
  };
}
function priceInd(o) {
  return {
    kind: "custom",
    id: o.id,
    name: o.name,
    desc: o.desc,
    freq: "Daily",
    polarity: o.polarity,
    weight: o.weight,
    polarityNote: o.polarityNote,
    compute: (ctx) => {
      const pts = getPrices(o.symbol);
      const last2 = latest(pts);
      const prev = valueDaysAgo(pts, o.days);
      if (!last2 || !prev || !prev.value) return null;
      const chg = (last2.value - prev.value) / prev.value * 100;
      return {
        observation: {
          actual: last2.value,
          forecast: null,
          previous: prev.value,
          releasedAt: new Date(last2.date).toISOString(),
          period: last2.date,
          sourceTitle: o.name,
          sourceName: `Daily closes (${getPriceVia(o.symbol) || "Yahoo Finance"})`,
          sourceUrl: "https://finance.yahoo.com/",
          extra: { changePct: r22(chg) }
        },
        components: [{ key: "trend", label: `${o.days}-day change`, value: squash(chg / o.changeScale), weight: 1, detail: `${r22(prev.value)} \u2192 ${r22(last2.value)} (${chg >= 0 ? "+" : ""}${r22(chg)}%)` }],
        reasoning: `${o.name} moved ${chg >= 0 ? "+" : ""}${r22(chg)}% over ~${o.days} days (${r22(prev.value)} \u2192 ${r22(last2.value)}).`,
        ageDays: ageOf2(last2.date, ctx.now) - 1,
        intervalDays: 4
      };
    }
  };
}
var us10y = (pol, w, note, id) => fredInd({
  id,
  name: "US 10-Year Treasury Yield",
  desc: "The world\u2019s benchmark long-term interest rate.",
  series: "DGS10",
  days: 21,
  changeScale: 0.2,
  polarity: pol,
  weight: w,
  unit: "%",
  polarityNote: note
});
var copperPx = (w, note, id) => priceInd({ id, name: "Copper Price Trend", desc: "COMEX copper \u2014 the bellwether of global industrial demand.", symbol: "XCUUSD", days: 21, changeScale: 6, polarity: 1, weight: w, polarityNote: note });
var ironOrePx = (w, note, id) => priceInd({ id, name: "Iron Ore Price Trend", desc: "SGX 62% Fe iron ore futures \u2014 Australia\u2019s largest export.", symbol: "IRONORE", days: 21, changeScale: 7, polarity: 1, weight: w, polarityNote: note });
function cotInd(asset, weight, label) {
  return {
    kind: "custom",
    id: `cot_${asset}`,
    name: `CFTC COT \u2014 ${label}`,
    freq: "Weekly",
    weight,
    polarity: 1,
    desc: "Large speculators\u2019 (non-commercial) net futures position: where it sits in its 52-week range (COT Index) and this week\u2019s change as % of open interest.",
    polarityNote: "Speculators adding longs / near top of range = bullish (trend-following read; \u226590 or \u226410 flags crowding risk)",
    compute: (ctx) => {
      const s = getCotSignal(asset);
      if (!s) return null;
      const idxPart = s.cotIndex52w === null ? 0 : (s.cotIndex52w - 50) / 50;
      const chgPart = Math.tanh(s.netChange / (s.openInterest || 1) / 0.02);
      const crowd = s.cotIndex52w !== null && (s.cotIndex52w >= 90 || s.cotIndex52w <= 10);
      return {
        observation: {
          actual: s.net,
          forecast: null,
          previous: s.net - s.netChange,
          releasedAt: (/* @__PURE__ */ new Date(s.reportDate + "T00:00:00Z")).toISOString(),
          period: `Week of ${s.reportDate}`,
          unit: "contracts",
          sourceTitle: s.market,
          sourceName: "CFTC Commitments of Traders (Legacy)",
          sourceUrl: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
          extra: { cotIndex52w: s.cotIndex52w, netChange: s.netChange, openInterest: s.openInterest }
        },
        components: [
          { key: "positioning", label: "COT Index (52w)", value: idxPart, weight: 0.6, detail: `COT Index ${s.cotIndex52w ?? "\u2014"} / 100` },
          { key: "momentum", label: "Weekly net change", value: chgPart, weight: 0.4, detail: `${s.netChange >= 0 ? "+" : ""}${s.netChange.toLocaleString()} contracts (${r22(s.netChange / (s.openInterest || 1) * 100)}% of OI)` }
        ],
        reasoning: `Net speculative position ${s.net.toLocaleString()} contracts (${s.netChange >= 0 ? "+" : ""}${s.netChange.toLocaleString()} w/w), COT Index ${s.cotIndex52w ?? "\u2014"}.${crowd ? " Positioning is at a 52-week extreme \u2014 crowded trades are prone to sharp reversals." : ""}`,
        ageDays: ageOf2(s.reportDate, ctx.now) - 3,
        intervalDays: 7
      };
    }
  };
}
function vixInd(polarity, weight, note, id = "vix") {
  return fredInd({
    id: `${id}_${polarity}_${++seq}`,
    name: "Risk Sentiment (VIX)",
    desc: "CBOE Volatility Index \u2014 the market\u2019s fear gauge. Spikes drive safe-haven flows.",
    series: "VIXCLS",
    days: 21,
    changeScale: 4,
    zWeight: 1,
    polarity,
    weight,
    polarityNote: note
  });
}
function policyDiffInd(country, ccy, real) {
  return {
    kind: "custom",
    id: `${real ? "real" : "nominal"}_diff_${country}`,
    freq: "Per meeting",
    polarity: 1,
    weight: real ? 2.5 : 3,
    name: real ? "Real Rate Differential" : "Rate Differential vs G8",
    desc: real ? "Policy rate minus headline CPI, compared with the G8 average. Capital flows to the highest real yield." : "This central bank\u2019s policy rate minus the average of the other G8 central banks \u2014 the carry a currency offers.",
    polarityNote: "Higher (real) rate than peers = bullish carry",
    compute: (ctx) => {
      const me = ctx.policy.get(country);
      const current = (event, days) => !!event && event.timestamp <= ctx.now && ctx.now - event.timestamp <= days * DAY3;
      const eligible = (v) => v.rate !== null && current(v.rateEvent, 150) && (!real || v.cpi !== null && current(v.cpiEvent, /^Q[1-4]/i.test(v.cpiEvent?.period || "") ? 203 : 68));
      if (!me || !eligible(me)) return null;
      const peers = Array.from(ctx.policy.entries()).filter(([c, v]) => c !== country && eligible(v));
      if (peers.length < 4) return null;
      const val = (v) => real ? v.rate - v.cpi : v.rate;
      const mine = val(me);
      const avg = peers.reduce((s, [, v]) => s + val(v), 0) / peers.length;
      const diff = mine - avg;
      const when = (real ? [me.rateEvent, me.cpiEvent] : [me.rateEvent]).filter(Boolean).map((e) => e.timestamp);
      return {
        observation: {
          actual: r22(mine),
          forecast: null,
          previous: null,
          releasedAt: new Date(Math.max(...when)).toISOString(),
          unit: "%",
          sourceTitle: real ? `${ccy} policy rate \u2212 CPI YoY` : `${ccy} policy rate`,
          sourceName: "Derived from TradingView calendar prints",
          sourceUrl: "https://www.tradingview.com/economic-calendar/",
          extra: { peerAverage: r22(avg), differential: r22(diff), peers: peers.length }
        },
        components: [{
          key: "differential",
          label: "Spread vs peers",
          value: squash(diff / 1.5),
          weight: 1,
          detail: `${r22(mine)}% vs G8 avg ${r22(avg)}% (${diff >= 0 ? "+" : ""}${r22(diff)}pp)`
        }],
        reasoning: real ? `${ccy} real policy rate is ${r22(mine)}% (rate ${me.rate}% \u2212 CPI ${me.cpi}%) vs a peer average of ${r22(avg)}% \u2192 ${diff >= 0 ? "+" : ""}${r22(diff)}pp.` : `${CENTRAL_BANK[ccy]} rate ${me.rate}% vs peer average ${r22(avg)}% \u2192 ${diff >= 0 ? "+" : ""}${r22(diff)}pp carry.`,
        ageDays: (ctx.now - Math.max(...when)) / DAY3,
        intervalDays: 75
      };
    }
  };
}
function yieldSpreadInd(ccy, tenor, weight) {
  const usId = tenor === "2Y" ? "DGS2" : "DGS10";
  return {
    kind: "custom",
    id: `${ccy.toLowerCase()}_spread_${tenor.toLowerCase()}`,
    name: `${tenor} Yield Spread vs US`,
    freq: "Daily",
    weight,
    polarity: 1,
    desc: `${ccy} ${tenor} government bond yield minus the US Treasury ${tenor} yield. A widening spread in ${ccy}'s favour pulls in carry and capital flows.`,
    polarityNote: `Spread moving in ${ccy}'s favour (local yield rising vs US) = bullish ${ccy}`,
    compute: (ctx) => {
      const local = getYield(ccy, tenor);
      const us2 = getCachedFred(usId);
      if (local.length < 10 || us2.length < 10) return null;
      const usAt = (d) => {
        for (let i = us2.length - 1; i >= 0; i--) if (us2[i].date <= d) return Date.parse(d) - Date.parse(us2[i].date) <= 4 * DAY3 ? us2[i].value : null;
        return null;
      };
      const spreads = local.map((p) => {
        const u = usAt(p.date);
        return u === null ? null : { date: p.date, local: p.value, us: u, v: p.value - u };
      }).filter((x) => x !== null);
      if (spreads.length < 10) return null;
      const last2 = spreads[spreads.length - 1];
      const target = new Date(last2.date).getTime() - 21 * DAY3;
      const prev = [...spreads].reverse().find((x) => new Date(x.date).getTime() <= target);
      if (!prev) return null;
      const recent = spreads.slice(-125);
      const avg = recent.reduce((a, x) => a + x.v, 0) / recent.length;
      const chg = last2.v - prev.v;
      const lvl = last2.v - avg;
      return {
        observation: {
          actual: r22(last2.v),
          forecast: null,
          previous: r22(prev.v),
          releasedAt: new Date(last2.date).toISOString(),
          period: last2.date,
          unit: "pp",
          sourceTitle: `${ccy} ${tenor} ${r22(last2.local)}% \u2212 US ${tenor} ${r22(last2.us)}%`,
          sourceName: yieldSourceOf(ccy) || "Official government bond yields",
          sourceUrl: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates",
          extra: { change21d: r22(chg), vs6mAverage: r22(lvl), local: r22(last2.local), us: r22(last2.us) }
        },
        components: [
          { key: "trend", label: "21-day change in spread", value: squash(chg / 0.25), weight: 1, detail: `${r22(prev.v)} \u2192 ${r22(last2.v)}pp (${chg >= 0 ? "+" : ""}${r22(chg)}pp)` },
          { key: "level", label: "Spread vs 6-month average", value: squash(lvl / 0.35), weight: 0.5, detail: `${r22(last2.v)}pp vs ${r22(avg)}pp average` }
        ],
        reasoning: `${ccy} ${tenor} yield ${r22(last2.local)}% vs US ${r22(last2.us)}% \u2192 spread ${r22(last2.v)}pp, ${chg >= 0 ? "widening" : "narrowing"} ${r22(Math.abs(chg))}pp over ~21 days.`,
        ageDays: ageOf2(last2.date, ctx.now) - 1,
        intervalDays: 4
      };
    }
  };
}
var HAWK = (ccy) => `Higher reading pushes the ${CENTRAL_BANK[ccy]} hawkish = bullish ${ccy}`;
var GROW = (ccy) => `Stronger growth supports higher rates = bullish ${ccy}`;
var JOBS_INV = (ccy) => `Higher reading = weaker labour market = bearish ${ccy}`;
function currencySpec(ccy) {
  const c = CURRENCY_COUNTRY[ccy];
  const tgt = INFLATION_TARGET[c];
  const gdp = GDP_ANCHOR[c];
  const inflLevel = { neutral: tgt, scale: 1.2, label: `${tgt}% ${CENTRAL_BANK[ccy]} target` };
  const monetary = [
    cal("policy_rate", c, 1, 3, `A hike / hawkish surprise by the ${CENTRAL_BANK[ccy]} = bullish ${ccy}`, { name: `${CENTRAL_BANK[ccy]} Rate Decision` }),
    policyDiffInd(c, ccy, false),
    policyDiffInd(c, ccy, true)
  ];
  {
    if (["EUR", "CAD", "JPY", "AUD", "CHF", "NZD"].includes(ccy)) monetary.push(yieldSpreadInd(ccy, "2Y", 2.5));
    if (["EUR", "CAD", "JPY", "GBP", "AUD", "CHF", "NZD"].includes(ccy)) monetary.push(yieldSpreadInd(ccy, "10Y", ccy === "JPY" ? 1 : 1.5));
  }
  if (ccy === "USD") {
    monetary.push(fredInd({
      id: "us2y",
      name: "2-Year Treasury Yield",
      desc: "The market\u2019s pricing of the Fed path over the next two years.",
      series: "DGS2",
      days: 21,
      changeScale: 0.2,
      polarity: 1,
      weight: 2.5,
      unit: "%",
      polarityNote: "Rising 2Y yield (fewer cuts priced) = bullish USD"
    }));
    monetary.push(us10y(1, 1.5, "Rising US long-term yields attract foreign capital = bullish USD", "usd_us10y"));
  }
  if (ccy === "JPY") monetary.push(us10y(-1, 2.5, "Rising US yields widen the gap with Japan = bearish JPY; falling US yields = bullish JPY", "jpy_us10y"));
  if (ccy === "CHF") monetary.push(us10y(-1, 1, "Rising US yields pull capital out of the low-yielding franc = bearish CHF", "chf_us10y"));
  const inflation = [
    cal("cpi_yoy", c, 1, 3, HAWK(ccy), { level: inflLevel }),
    cal("core_cpi_yoy", c, 1, 3, HAWK(ccy), { level: inflLevel }),
    cal("cpi_mom", c, 1, 1.5, HAWK(ccy)),
    cal("core_cpi_mom", c, 1, 1.5, HAWK(ccy)),
    cal("ppi", c, 1, 1, HAWK(ccy)),
    cal("wages", c, 1, 2, HAWK(ccy))
  ];
  if (ccy === "JPY") inflation.push(cal("tokyo_cpi", c, 1, 2, "Tokyo CPI leads the national figure by three weeks \u2014 a hotter print pushes the BoJ toward hikes = bullish JPY", { level: inflLevel }));
  if (ccy === "USD") {
    inflation.push(cal("pce_core_yoy", c, 1, 2.5, HAWK(ccy), { level: { neutral: 2, scale: 1, label: "2% Fed target" } }));
    inflation.push(cal("pce_core_mom", c, 1, 1.5, HAWK(ccy)));
    inflation.push(cal("infl_expect", c, 1, 1.5, "Rising consumer inflation expectations keep the Fed hawkish = bullish USD"));
  }
  const labour = [cal("unemployment", c, -1, 3, JOBS_INV(ccy))];
  if (ccy === "JPY") labour.push(cal("job_ratio", c, 1, 2, "More openings per applicant = tighter labour market = BoJ hikes = bullish JPY"));
  if (ccy === "USD") {
    labour.push(cal("nfp", c, 1, 3, "More jobs than expected = bullish USD"));
    labour.push(cal("claims", c, -1, 1.5, JOBS_INV(ccy)));
    labour.push(cal("jolts", c, 1, 1, "More openings = tighter labour market = bullish USD"));
    labour.push(cal("adp", c, 1, 0.75, "Stronger private hiring = bullish USD"));
  } else if (ccy === "GBP") {
    labour.push(cal("claimant_count", c, -1, 2, JOBS_INV(ccy)));
    labour.push(cal("employment_change", c, 1, 2, `More jobs = bullish ${ccy}`, { scale: EMPLOYMENT_SCALE.GB }));
  } else if (["CAD", "AUD", "NZD", "EUR"].includes(ccy)) {
    labour.push(cal("employment_change", c, 1, 3, `More jobs = bullish ${ccy}`, EMPLOYMENT_SCALE[c] ? { scale: EMPLOYMENT_SCALE[c] } : {}));
  }
  const growth = [
    cal("gdp", c, 1, 3, GROW(ccy), { scale: gdp.surprise, level: { neutral: gdp.neutral, scale: gdp.scale, label: `trend growth \u2248 ${gdp.neutral}%${c === "US" ? " annualized" : " q/q"}` } }),
    cal("mfg_pmi", c, 1, 2, GROW(ccy)),
    // No free source publishes a Swiss services PMI, and Australia's statistics office publishes no monthly industrial production —
    // those two are left out rather than shown as permanently empty (the business-survey indicator covers activity for both).
    ...ccy === "CHF" ? [] : [cal("services_pmi", c, 1, 2.5, GROW(ccy))],
    cal("retail_sales", c, 1, 2, GROW(ccy)),
    ...ccy === "AUD" ? [] : [cal("industrial_production", c, 1, 1, GROW(ccy))]
  ];
  if (ccy === "GBP" || ccy === "CAD") growth.push(cal("gdp_mom", c, 1, 1.5, GROW(ccy)));
  if (["EUR", "GBP", "JPY", "AUD", "NZD", "CHF"].includes(ccy)) growth.push(cal("activity_survey", c, 1, 2, `Stronger business conditions = stronger growth = bullish ${ccy}`));
  if (ccy === "USD") {
    growth.push(cal("regional_mfg", c, 1, 1.5, "Strong Empire/Philly manufacturing surveys point to a firm ISM = bullish USD"));
    growth.push(cal("durable_goods", c, 1, 1, "Rising durable-goods orders = capex and demand strength = bullish USD"));
  }
  if (ccy === "USD") growth.push(cal("housing", c, 1, 0.5, GROW(ccy)));
  const external = [
    cal("consumer_conf", c, 1, 2, `Confident households spend more = bullish ${ccy}`),
    cal("business_conf", ccy === "EUR" ? "DE" : c, 1, 2, `Stronger business sentiment = bullish ${ccy}`),
    cal("trade_balance", c, 1, 1, `Improving trade balance = structural demand for ${ccy}`)
  ];
  if (ccy === "CAD") {
    inflation.push(cal("cpi_median", c, 1, 2, "Bank of Canada CPI-median: hotter underlying inflation keeps the BoC hawkish = bullish CAD", { level: inflLevel }));
    inflation.push(cal("cpi_common", c, 1, 2, "Bank of Canada CPI-common: hotter broad price pressure = bullish CAD", { level: inflLevel }));
  }
  if (ccy === "AUD") inflation.push(cal("cpi_median", c, 1, 2, "RBA weighted-median CPI: hotter underlying inflation keeps the RBA hawkish = bullish AUD", { level: inflLevel }));
  if (ccy === "GBP") inflation.push(cal("services_infl", c, 1, 2.5, "Sticky services inflation keeps the BoE hawkish = bullish GBP", { level: { neutral: 3, scale: 1.5, label: "services inflation consistent with the 2% target \u2248 3%" } }));
  if (ccy === "NZD") inflation.push(cal("infl_expect_ctry", c, 1, 2, "Higher RBNZ survey inflation expectations keep the RBNZ hawkish = bullish NZD", { level: inflLevel }));
  if (ccy === "EUR") inflation.push(cal("infl_expect_ctry", c, 1, 1.5, "Rising euro-area consumer inflation expectations keep the ECB hawkish = bullish EUR", { use: ["surprise", "momentum"] }));
  if (["USD", "GBP", "CAD"].includes(ccy)) labour.push(cal("productivity", c, 1, 1, `Stronger productivity lifts growth without raising unit labour costs = bullish ${ccy}`, { use: ["surprise", "momentum"] }));
  if (["USD", "CAD"].includes(ccy)) growth.push(cal("capacity_util", c, 1, 1, `Higher capacity utilization = tighter supply and firmer growth = bullish ${ccy}`, { use: ["surprise", "momentum"] }));
  if (["USD", "GBP", "CAD"].includes(ccy)) growth.push(cal("house_prices", c, 1, 1, `Rising house prices lift household wealth and spending = bullish ${ccy}`));
  if (["CAD", "NZD", "AUD"].includes(ccy)) growth.push(cal("permits_chg", c, 1, 0.75, `More building approvals = stronger construction demand = bullish ${ccy}`));
  if (ccy === "AUD") growth.push(cal("credit_growth", c, 1, 1, "Faster private-sector credit growth = stronger spending = bullish AUD"));
  if (ccy === "EUR") {
    growth.push(cal("ec_industry", c, 1, 1.5, "Stronger European Commission industry sentiment (free counterpart of the manufacturing PMI) = bullish EUR", { use: ["surprise", "momentum"] }));
    growth.push(cal("ec_services", c, 1, 1.5, "Stronger European Commission services sentiment (free counterpart of the services PMI) = bullish EUR", { use: ["surprise", "momentum"] }));
    external.push(cal("investor_conf", c, 1, 1.25, "Higher Sentix investor confidence = firmer euro-area growth expectations = bullish EUR", { use: ["surprise", "momentum"] }));
  }
  if (ccy !== "CHF") external.push(cal("current_account", c, 1, 1, `A stronger current-account position means structural demand for ${ccy}`));
  if (["USD", "JPY", "CHF"].includes(ccy)) external.push(vixInd(1, ccy === "USD" ? 1 : 2.5, `Rising fear drives safe-haven demand = bullish ${ccy}`));
  if (["AUD", "NZD", "CAD"].includes(ccy)) external.push(vixInd(-1, 2, `Rising fear hurts risk-sensitive ${ccy}`));
  if (ccy === "AUD" || ccy === "NZD") external.push(cal("mfg_pmi", "CN", 1, 2.5, `China is the largest export market \u2014 stronger Chinese factories = bullish ${ccy}`, { name: "China Manufacturing PMI (terms of trade)" }));
  if (ccy === "AUD") {
    external.push(ironOrePx(2.5, "Iron ore is Australia\u2019s largest export \u2014 rising prices = bullish AUD", "aud_iron"));
    external.push(copperPx(1.5, "Rising industrial-metal prices improve Australia\u2019s terms of trade = bullish AUD", "aud_copper"));
    external.push(cal("retail_sales", "CN", 1, 1, "Stronger Chinese demand = bullish AUD", { name: "China Retail Sales" }));
  }
  if (ccy === "NZD") external.push(cal("dairy_auction", "NZ", 1, 2.5, "Dairy is New Zealand\u2019s largest export \u2014 rising auction prices = bullish NZD"));
  if (ccy === "JPY") external.push(fredInd({
    id: "jpy_wti",
    name: "Crude Oil (import bill)",
    desc: "Japan imports almost all of its energy; dearer oil worsens its trade balance.",
    series: "DCOILWTICO",
    days: 21,
    changeScale: 6,
    pct: true,
    polarity: -1,
    weight: 1.5,
    polarityNote: "Rising oil = larger import bill = bearish JPY"
  }));
  if (ccy === "EUR") {
    external.push(cal("industrial_production", "DE", 1, 1, "Germany is the euro area\u2019s largest economy \u2014 stronger output = bullish EUR", { name: "German Industrial Production" }));
    external.push(priceInd({ id: "eur_gas", name: "Natural Gas Price (energy import bill)", desc: "Europe is a large net energy importer; gas-price spikes hit its trade balance and growth.", symbol: "NATGAS", days: 21, changeScale: 12, polarity: -1, weight: 0.75, polarityNote: "Rising gas prices = bearish EUR" }));
  }
  if (ccy === "CAD") external.push(cal("mfg_pmi", "US", 1, 1.5, "About three-quarters of Canada\u2019s exports go to the US \u2014 stronger US industry = bullish CAD", { name: "US ISM Manufacturing PMI (main export market)" }));
  if (ccy === "CAD") external.push(fredInd({
    id: "cad_wti",
    name: "Crude Oil (terms of trade)",
    desc: "Oil is Canada\u2019s largest export; WTI strength improves Canada\u2019s terms of trade.",
    series: "DCOILWTICO",
    days: 21,
    changeScale: 6,
    pct: true,
    polarity: 1,
    weight: 2.5,
    polarityNote: "Rising oil = bullish CAD"
  }));
  return {
    symbol: ccy,
    name: { USD: "US Dollar", EUR: "Euro", GBP: "British Pound", JPY: "Japanese Yen", CHF: "Swiss Franc", CAD: "Canadian Dollar", AUD: "Australian Dollar", NZD: "New Zealand Dollar" }[ccy],
    assetClass: "FOREX",
    meta: { centralBank: CENTRAL_BANK[ccy], country: c, inflationTarget: tgt },
    pillars: [
      { id: "monetary", name: "Monetary Policy", desc: "Policy rate path, rate & real-rate differentials \u2014 the #1 driver of currency value.", weight: 30, indicators: monetary },
      { id: "inflation", name: "Inflation", desc: "Price pressure determines how hawkish the central bank must be.", weight: 20, indicators: inflation },
      { id: "labour", name: "Labour Market", desc: "Jobs and unemployment \u2014 the second half of most central-bank mandates.", weight: 18, indicators: labour },
      { id: "growth", name: "Economic Growth", desc: "Output, activity surveys and consumer spending.", weight: 17, indicators: growth },
      { id: "external", name: "Confidence, Trade & Risk", desc: "Sentiment surveys, trade flows, terms of trade and global risk appetite.", weight: 7, indicators: external },
      { id: "positioning", name: "Institutional Positioning", desc: "CFTC COT: how hedge funds and large speculators are positioned.", weight: 8, indicators: [cotInd(ccy, 1, ccy === "USD" ? "US Dollar Index" : `${ccy} futures`)] }
    ]
  };
}
var CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"];
var realYield = (pol, w) => fredInd({
  id: `ry_${pol}_${++seq}`,
  name: "US 10Y Real Yield (TIPS)",
  desc: "Inflation-adjusted Treasury yield \u2014 the opportunity cost of holding non-yielding assets.",
  series: "DFII10",
  days: 21,
  changeScale: 0.15,
  zWeight: 0.6,
  polarity: pol,
  weight: w,
  unit: "%",
  polarityNote: pol < 0 ? "Falling real yields = bullish" : "Rising real yields = bullish"
});
var fedPath = (pol, w) => fredInd({
  id: `fp_${pol}_${++seq}`,
  name: "Fed Path (2Y Treasury)",
  desc: "2-year yield change \u2014 market pricing of Fed hikes/cuts.",
  series: "DGS2",
  days: 21,
  changeScale: 0.2,
  polarity: pol,
  weight: w,
  unit: "%",
  polarityNote: pol < 0 ? "Falling 2Y (more cuts priced) = bullish" : "Rising 2Y = bullish"
});
var breakevens = (w) => fredInd({
  id: `be_${++seq}`,
  name: "10Y Breakeven Inflation",
  desc: "Market-implied inflation expectations.",
  series: "T10YIE",
  days: 21,
  changeScale: 0.1,
  polarity: 1,
  weight: w,
  unit: "%",
  polarityNote: "Rising inflation expectations = bullish for hard assets"
});
var hyOas = (pol, w) => fredInd({
  id: `hy_${pol}_${++seq}`,
  name: "High-Yield Credit Spread",
  desc: "Extra yield on junk bonds over Treasuries \u2014 widens in stress.",
  series: "BAMLH0A0HYM2",
  days: 21,
  changeScale: 0.3,
  zWeight: 0.5,
  polarity: pol,
  weight: w,
  unit: "%",
  polarityNote: pol > 0 ? "Widening spreads (stress) = bullish safe haven" : "Widening spreads (stress) = bearish"
});
var nfci = (pol, w) => fredInd({
  id: `nf_${pol}_${++seq}`,
  name: "Financial Conditions (NFCI)",
  desc: "Chicago Fed index \u2014 positive = tighter-than-average conditions.",
  series: "NFCI",
  days: 28,
  changeScale: 0.1,
  polarity: pol,
  weight: w,
  interval: 7,
  polarityNote: pol > 0 ? "Tightening conditions = bullish safe haven" : "Tightening conditions = bearish"
});
var fedBs = (w) => fredInd({
  id: `bs_${++seq}`,
  name: "Fed Balance Sheet (Liquidity)",
  desc: "Total Fed assets \u2014 expansion adds liquidity to markets.",
  series: "WALCL",
  days: 28,
  changeScale: 0.8,
  pct: true,
  polarity: 1,
  weight: w,
  interval: 7,
  polarityNote: "Expanding balance sheet = more liquidity = bullish"
});
var usdInverse = (weight) => ({
  id: "usd",
  name: "US Dollar Fundamentals (inverse)",
  desc: "Priced in dollars: a fundamentally stronger USD is a headwind, a weaker USD a tailwind.",
  weight,
  indicators: [],
  mirror: { asset: "USD", sign: -1 }
});
function commodity(symbol, name, own) {
  const ownW = own.reduce((s, p) => s + p.weight, 0);
  return { symbol, name, assetClass: "COMMODITIES", pillars: [...own, usdInverse(ownW)], meta: { quote: "USD" } };
}
var chinaPmi = (w) => cal("mfg_pmi", "CN", 1, w, "Stronger Chinese manufacturing = more metal demand = bullish", { name: "China Manufacturing PMI" });
var usIsm = (w) => cal("mfg_pmi", "US", 1, w, "Stronger US industry = more demand = bullish", { name: "US ISM Manufacturing PMI" });
var euPmi = (w) => cal("mfg_pmi", "EU", 1, w, "Stronger European industry = more demand = bullish", { name: "Euro Area Manufacturing PMI" });
var COMMODITY_SPECS = [
  commodity("XAU", "Gold", [
    {
      id: "rates",
      name: "Real Rates & Fed Path",
      desc: "Gold pays no yield; falling real rates cut the cost of holding it. (Breakevens sit in the inflation pillar so inflation expectations are not counted twice.)",
      weight: 30,
      indicators: [realYield(-1, 4), fedPath(-1, 2)]
    },
    {
      id: "dollar",
      name: "Dollar Momentum",
      desc: "Market-based trend of the broad trade-weighted dollar (FRED, daily) \u2014 gold is priced in dollars, so a falling dollar lifts it independent of the fundamental USD score.",
      weight: 12,
      indicators: [fredInd({
        id: "gold_broad_usd",
        name: "Broad Dollar Index Trend",
        desc: "Nominal Broad US Dollar Index (Fed, trade-weighted), 21-day change.",
        series: "DTWEXBGS",
        interval: 7,
        days: 21,
        changeScale: 1.2,
        pct: true,
        zWeight: 0.5,
        polarity: -1,
        weight: 3,
        polarityNote: "Falling dollar = bullish gold; rising dollar = bearish gold"
      })]
    },
    {
      id: "risk",
      name: "Safe-Haven Demand",
      desc: "Stress in equity, credit and gold-volatility markets drives haven buying.",
      weight: 16,
      indicators: [
        vixInd(1, 2, "Rising fear = safe-haven demand = bullish gold"),
        hyOas(1, 2),
        nfci(1, 1),
        fredInd({
          id: "gold_gvz",
          name: "Gold Volatility (GVZ)",
          desc: "CBOE Gold ETF Volatility Index \u2014 the market\u2019s measure of uncertainty specifically in gold.",
          series: "GVZCLS",
          days: 21,
          changeScale: 3,
          zWeight: 0.8,
          polarity: 1,
          weight: 1,
          polarityNote: "Rising gold volatility = rising uncertainty and haven demand = mildly bullish gold"
        })
      ]
    },
    {
      id: "inflation",
      name: "Inflation Hedge",
      desc: "Sticky inflation and rising inflation expectations increase demand for real assets.",
      weight: 12,
      indicators: [
        cal("core_cpi_yoy", "US", 1, 2, "Hotter US core inflation = inflation-hedge demand = bullish gold", { level: { neutral: 2, scale: 1, label: "2% target" } }),
        breakevens(1.5),
        fredInd({ id: "gold_5y5y", name: "5Y5Y Forward Inflation", desc: "Long-run inflation expectations.", series: "T5YIFR", days: 21, changeScale: 0.1, polarity: 1, weight: 0.75, unit: "%", polarityNote: "Rising long-run expectations = bullish gold" }),
        cal("infl_expect", "US", 1, 1, "Rising consumer inflation expectations = bullish gold")
      ]
    },
    { id: "positioning", name: "Institutional Positioning", desc: "Managed-money positioning in COMEX gold futures.", weight: 20, indicators: [cotInd("XAU", 1, "Gold")] }
  ]),
  commodity("XAG", "Silver", [
    { id: "rates", name: "Real Rates & Fed Path", desc: "Monetary-metal component.", weight: 25, indicators: [realYield(-1, 3), fedPath(-1, 2)] },
    { id: "industrial", name: "Industrial Demand", desc: "~55% of silver demand is industrial (solar, electronics).", weight: 25, indicators: [usIsm(2), chinaPmi(2.5), euPmi(1.5)] },
    { id: "risk", name: "Safe-Haven Demand", desc: "Haven flows (weaker than gold).", weight: 10, indicators: [vixInd(1, 1, "Rising fear = mild haven demand")] },
    { id: "positioning", name: "Institutional Positioning", desc: "COMEX silver speculators.", weight: 20, indicators: [cotInd("XAG", 1, "Silver")] }
  ]),
  commodity("XPT", "Platinum", [
    { id: "industrial", name: "Industrial & Auto Demand", desc: "Autocatalysts and industry dominate platinum demand.", weight: 40, indicators: [chinaPmi(2.5), euPmi(2), usIsm(1.5)] },
    { id: "rates", name: "Real Rates", desc: "Precious-metal component.", weight: 15, indicators: [realYield(-1, 1)] },
    { id: "positioning", name: "Institutional Positioning", desc: "NYMEX platinum speculators.", weight: 25, indicators: [cotInd("XPT", 1, "Platinum")] }
  ]),
  commodity("XCU", "Copper", [
    {
      id: "china",
      name: "China Demand",
      desc: "China consumes over half the world\u2019s copper.",
      weight: 35,
      indicators: [
        chinaPmi(3),
        cal("industrial_production", "CN", 1, 2, "Stronger Chinese output = bullish copper", { name: "China Industrial Production" }),
        cal("retail_sales", "CN", 1, 1, "Stronger Chinese consumption = bullish copper", { name: "China Retail Sales" })
      ]
    },
    { id: "global", name: "Global Manufacturing", desc: "Copper is the bellwether of global industry.", weight: 20, indicators: [usIsm(2), euPmi(2)] },
    { id: "risk", name: "Risk Appetite", desc: "Cyclical asset \u2014 suffers when stress rises.", weight: 15, indicators: [vixInd(-1, 1, "Rising fear = bearish cyclical metals"), hyOas(-1, 1)] },
    { id: "positioning", name: "Institutional Positioning", desc: "COMEX copper speculators.", weight: 20, indicators: [cotInd("XCU", 1, "Copper")] }
  ]),
  commodity("WTI", "WTI Crude Oil", [
    {
      id: "supply",
      name: "Supply & Inventories",
      desc: "Weekly US inventory and drilling data from EIA, API and Baker Hughes.",
      weight: 35,
      indicators: [
        cal("eia_crude", "US", -1, 3, "Inventory build (more supply) = bearish oil; a draw = bullish"),
        cal("api_crude", "US", -1, 1.5, "Inventory build = bearish oil"),
        cal("eia_gasoline", "US", -1, 1.5, "Gasoline build = weaker demand = bearish oil"),
        cal("rig_count", "US", -1, 1, "More rigs = more future supply = bearish oil", { use: ["momentum"] })
      ]
    },
    { id: "demand", name: "Global Demand", desc: "Industrial activity in the three largest economies.", weight: 25, indicators: [usIsm(2), chinaPmi(2.5), euPmi(1.5)] },
    { id: "risk", name: "Risk Appetite", desc: "Oil trades as a growth asset.", weight: 10, indicators: [hyOas(-1, 1), vixInd(-1, 1, "Rising fear = bearish oil")] },
    { id: "positioning", name: "Institutional Positioning", desc: "NYMEX crude speculators.", weight: 20, indicators: [cotInd("WTI", 1, "Crude Oil")] }
  ]),
  commodity("NATGAS", "Natural Gas", [
    {
      id: "storage",
      name: "Storage",
      desc: "EIA weekly storage vs. expectations is the key fundamental driver.",
      weight: 60,
      indicators: [cal("eia_natgas", "US", -1, 1, "Larger injection / smaller draw than expected = bearish gas")]
    },
    { id: "positioning", name: "Institutional Positioning", desc: "NYMEX natural gas speculators.", weight: 40, indicators: [cotInd("NATGAS", 1, "Natural Gas")] }
  ])
];
var EQ_GROW = "Stronger activity = higher earnings = bullish equities";
var EQ_HAWK = "Higher inflation / rates = tighter policy = bearish equities";
function usIndex(symbol, name, cotKey2, rateSensitivity) {
  return {
    symbol,
    name,
    assetClass: "INDICES",
    meta: { region: "United States" },
    pillars: [
      { id: "growth", name: "Growth & Earnings Backdrop", desc: "US activity data that drives corporate revenue.", weight: 25, indicators: [
        cal("mfg_pmi", "US", 1, 2, EQ_GROW, { name: "ISM Manufacturing PMI" }),
        cal("services_pmi", "US", 1, 2.5, EQ_GROW, { name: "ISM Services PMI" }),
        cal("retail_sales", "US", 1, 2, EQ_GROW),
        cal("nfp", "US", 1, 1.5, "Solid job growth supports spending = bullish"),
        cal("gdp", "US", 1, 1.5, EQ_GROW, { scale: 0.5, level: { neutral: 2, scale: 1.5, label: "trend \u2248 2% annualized" } }),
        cal("claims", "US", -1, 1, "Rising layoffs = bearish equities")
      ] },
      { id: "policy", name: "Rates & Fed Policy", desc: "Discount rates and the Fed path drive valuations.", weight: 20 * rateSensitivity, indicators: [
        cal("policy_rate", "US", -1, 2, "A Fed hike = bearish equities; a cut = bullish"),
        fedPath(-1, 2),
        realYield(-1, 2.5)
      ] },
      { id: "inflation", name: "Inflation", desc: "Inflation surprises move rate expectations.", weight: 10, indicators: [
        cal("core_cpi_yoy", "US", -1, 2, EQ_HAWK, { use: ["surprise", "momentum"] }),
        cal("pce_core_mom", "US", -1, 1, EQ_HAWK, { use: ["surprise", "momentum"] })
      ] },
      { id: "risk", name: "Risk & Credit", desc: "Volatility and credit spreads lead equity drawdowns.", weight: 20, indicators: [
        vixInd(-1, 2, "Rising volatility = bearish equities"),
        hyOas(-1, 2),
        nfci(-1, 1)
      ] },
      { id: "consumer", name: "Consumer", desc: "Household spending is about two-thirds of the US economy.", weight: 7, indicators: [
        cal("consumer_conf", "US", 1, 1, "Confident consumers spend more = bullish equities")
      ] },
      { id: "liquidity", name: "Liquidity", desc: "Central-bank balance-sheet liquidity.", weight: 8, indicators: [fedBs(1)] },
      { id: "positioning", name: "Institutional Positioning", desc: "CFTC COT in index futures.", weight: 10, indicators: [cotInd(cotKey2, 1, name)] }
    ]
  };
}
function intlIndex(symbol, name, country, region, extra = [], bizCountry = country) {
  return {
    symbol,
    name,
    assetClass: "INDICES",
    meta: { region },
    pillars: [
      { id: "growth", name: "Domestic Growth", desc: `${region} activity data.`, weight: 28, indicators: [
        cal("mfg_pmi", country, 1, 2, EQ_GROW),
        cal("services_pmi", country, 1, 2, EQ_GROW),
        cal("gdp", country, 1, 1.5, EQ_GROW, { level: null }),
        cal("retail_sales", country, 1, 1, EQ_GROW),
        cal("business_conf", bizCountry, 1, 2, "Stronger business sentiment = bullish equities"),
        cal("unemployment", country, -1, 1, "Rising unemployment = bearish equities")
      ] },
      { id: "policy", name: "Central Bank Policy", desc: "Domestic policy rate path.", weight: 18, indicators: [
        cal("policy_rate", country, -1, 2, "A hike = bearish equities; a cut = bullish"),
        cal("core_cpi_yoy", country, -1, 1.5, EQ_HAWK, { use: ["surprise", "momentum"] })
      ] },
      { id: "global", name: "Global Demand & Risk", desc: "US cycle and global risk appetite.", weight: 22, indicators: [
        cal("mfg_pmi", "US", 1, 1.5, "Stronger US industry = stronger export demand", { name: "US ISM Manufacturing PMI" }),
        vixInd(-1, 2, "Rising volatility = bearish equities"),
        hyOas(-1, 1)
      ] },
      ...extra
    ]
  };
}
var INDEX_SPECS = [
  usIndex("US500", "S&P 500", "US500", 1),
  usIndex("US100", "Nasdaq 100", "US100", 1.4),
  usIndex("US30", "Dow Jones 30", "US30", 0.8),
  intlIndex("GER40", "DAX 40", "EU", "Germany / Euro Area", [
    { id: "china", name: "China Exposure", desc: "German exporters are highly exposed to Chinese demand.", weight: 8, indicators: [chinaPmi(1)] },
    { id: "euro", name: "Euro (inverse)", desc: "DAX companies earn most of their revenue outside Germany; a weaker euro lifts those earnings.", weight: 6, indicators: [], mirror: { asset: "EUR", sign: -1 } }
  ], "DE"),
  intlIndex("UK100", "FTSE 100", "GB", "United Kingdom", [
    { id: "commodities", name: "Commodity Earnings", desc: "Energy and mining are a large share of FTSE earnings.", weight: 10, indicators: [
      fredInd({ id: "ftse_wti", name: "Crude Oil Trend", desc: "Oil majors\u2019 earnings track crude.", series: "DCOILWTICO", days: 21, changeScale: 6, pct: true, polarity: 1, weight: 1, polarityNote: "Rising oil = higher energy earnings = bullish FTSE" }),
      chinaPmi(1),
      copperPx(1, "Rising metal prices = higher mining earnings = bullish FTSE", "ftse_copper")
    ] },
    { id: "pound", name: "Pound (inverse)", desc: "About three-quarters of FTSE 100 revenue is earned abroad; a weaker pound inflates it in sterling terms.", weight: 10, indicators: [], mirror: { asset: "GBP", sign: -1 } }
  ]),
  intlIndex("JP225", "Nikkei 225", "JP", "Japan", [
    { id: "yen", name: "Yen (inverse)", desc: "A weaker yen boosts Japanese exporters\u2019 earnings.", weight: 12, indicators: [], mirror: { asset: "JPY", sign: -1 } },
    { id: "positioning", name: "Institutional Positioning", desc: "CFTC COT in CME Nikkei 225 (yen) futures.", weight: 10, indicators: [cotInd("JP225", 1, "Nikkei 225")] }
  ]),
  intlIndex("AUS200", "ASX 200", "AU", "Australia", [
    { id: "china", name: "China & Resources", desc: "Miners dominate the ASX; China is the key customer.", weight: 14, indicators: [
      chinaPmi(1.5),
      ironOrePx(2, "Rising iron ore = higher miner earnings (BHP, Rio, Fortescue) = bullish ASX", "asx_iron"),
      copperPx(1, "Rising copper = higher miner earnings = bullish ASX", "asx_copper")
    ] }
  ])
];
function retailContrarian(symbol, weight) {
  return {
    kind: "custom",
    id: `retail_${symbol}`,
    name: "Retail Long/Short Ratio",
    freq: "Live",
    polarity: 1,
    weight,
    desc: "Share of retail futures accounts long vs short. Crowds are usually wrong at extremes, so this is read contrarian.",
    polarityNote: "Crowd heavily long = bearish (contrarian); crowd short = bullish",
    compute: (ctx) => {
      const live = getCachedSentiment()?.rows.find((r) => r.symbol === symbol && r.method === "measured");
      const item = live ? {
        longPct: live.longPct,
        shortPct: live.shortPct,
        timestamp: Date.parse(live.updatedAt) || ctx.now,
        traderGroup: "futures accounts",
        source: (live.sources || []).map((x) => x.name).join(" / ") || "Exchanges",
        sourceUrl: "https://www.okx.com/trade-market/data"
      } : sentimentStorage.getAllItems().items.find((i) => i.symbol === symbol && !i.isUnavailable);
      if (!item) return null;
      const v = (item.shortPct - item.longPct) / 100;
      return {
        observation: {
          actual: item.longPct,
          forecast: null,
          previous: null,
          releasedAt: new Date(item.timestamp).toISOString(),
          unit: "% long",
          sourceTitle: item.traderGroup,
          sourceName: item.source,
          sourceUrl: item.sourceUrl,
          extra: { shortPct: item.shortPct }
        },
        components: [{ key: "positioning", label: "Contrarian crowd read", value: clamp(v * 1.6), weight: 1, detail: `${item.longPct}% long / ${item.shortPct}% short` }],
        reasoning: `${item.longPct}% of ${item.traderGroup} are long, ${item.shortPct}% short.`,
        ageDays: (ctx.now - item.timestamp) / DAY3,
        intervalDays: 0.1
      };
    }
  };
}
function cryptoSpec(asset, name) {
  const own = [
    { id: "liquidity", name: "Macro Liquidity", desc: "Crypto is the most liquidity-sensitive asset class.", weight: 30, indicators: [
      realYield(-1, 2),
      fedBs(1.5),
      nfci(-1, 1),
      {
        kind: "custom",
        id: `stables_${asset}`,
        name: "Stablecoin Supply (30d)",
        freq: "Daily",
        polarity: 1,
        weight: 2,
        desc: "Total USD stablecoins in circulation \u2014 the \u201Cdry powder\u201D on crypto exchanges.",
        polarityNote: "Growing stablecoin supply = new capital = bullish",
        compute: (ctx) => {
          const s = getStables();
          if (s.length < 31) return null;
          const last2 = s[s.length - 1];
          const prev = s[s.length - 31];
          const pct2 = (last2.value - prev.value) / prev.value * 100;
          return {
            observation: {
              actual: last2.value,
              forecast: null,
              previous: prev.value,
              releasedAt: new Date(last2.date).toISOString(),
              unit: "USD",
              sourceTitle: "Total stablecoins circulating",
              sourceName: "DefiLlama",
              sourceUrl: "https://defillama.com/stablecoins",
              extra: { change30dPct: r22(pct2) }
            },
            components: [{ key: "trend", label: "30-day change", value: squash(pct2 / 3), weight: 1, detail: `${pct2 >= 0 ? "+" : ""}${r22(pct2)}% in 30 days` }],
            reasoning: `Stablecoin supply $${(last2.value / 1e9).toFixed(1)}B, ${pct2 >= 0 ? "+" : ""}${r22(pct2)}% over 30 days.`,
            ageDays: ageOf2(last2.date, ctx.now),
            intervalDays: 2
          };
        }
      }
    ] },
    { id: "derivatives", name: "Derivatives & Positioning", desc: "Perpetual-swap funding and institutional (CME) positioning.", weight: 25, indicators: [
      {
        kind: "custom",
        id: `funding_${asset}`,
        name: "Perpetual Funding Rate",
        freq: "Live",
        polarity: 1,
        weight: 2,
        desc: "What longs pay shorts every 8h. Neutral \u2248 0.01%. Very high funding = over-leveraged longs (squeeze risk down); negative = crowded shorts.",
        polarityNote: "Funding far above neutral = bearish (contrarian); negative funding = bullish",
        compute: (ctx) => {
          const d = getDeriv(asset);
          if (!d || d.fundingRate === null) return null;
          const f = d.fundingRate;
          const oiChg = d.oiNow && d.oi7dAgo ? (d.oiNow - d.oi7dAgo) / d.oi7dAgo * 100 : null;
          return {
            observation: {
              actual: r22(f * 100 * 1e3) / 1e3,
              forecast: null,
              previous: null,
              releasedAt: d.at,
              unit: "% / 8h",
              sourceTitle: `${asset}USDT perpetual`,
              sourceName: d.via,
              sourceUrl: d.via === "Bybit" ? "https://www.bybit.com/en/announcement-info/fund-rate/" : d.via === "Hyperliquid" ? "https://app.hyperliquid.xyz/fundingComparison" : "https://www.binance.com/en/futures/funding-history",
              extra: { openInterest7dChangePct: oiChg === null ? null : r22(oiChg) }
            },
            components: [{ key: "positioning", label: "Funding vs neutral", value: -squash((f - 1e-4) / 25e-5), weight: 1, detail: `${(f * 100).toFixed(4)}% per 8h (neutral 0.0100%)` }],
            reasoning: `Funding ${(f * 100).toFixed(4)}%/8h on ${d.via}${oiChg !== null ? `; open interest ${oiChg >= 0 ? "+" : ""}${r22(oiChg)}% in 7 days` : ""}.`,
            ageDays: (ctx.now - new Date(d.at).getTime()) / DAY3,
            intervalDays: 0.1
          };
        }
      },
      ...asset === "BTC" || asset === "ETH" || asset === "XRP" ? [cotInd(asset, 1.5, `${name} (CME)`)] : []
    ] },
    { id: "sentiment", name: "Crowd Sentiment", desc: "Contrarian sentiment gauges.", weight: 20, indicators: [
      {
        kind: "custom",
        id: `fng_${asset}`,
        name: "Crypto Fear & Greed Index",
        freq: "Daily",
        polarity: 1,
        weight: 2,
        desc: "0 = extreme fear, 100 = extreme greed. Read contrarian: \u201Cbe greedy when others are fearful\u201D.",
        polarityNote: "Extreme fear = bullish (contrarian); extreme greed = bearish",
        compute: (ctx) => {
          const f = getFng();
          if (!f.length) return null;
          const last2 = f[f.length - 1];
          const wk = f.length > 7 ? f[f.length - 8] : null;
          return {
            observation: {
              actual: last2.value,
              forecast: null,
              previous: wk?.value ?? null,
              releasedAt: new Date(last2.date).toISOString(),
              unit: "/100",
              sourceTitle: "Fear & Greed Index",
              sourceName: "alternative.me",
              sourceUrl: "https://alternative.me/crypto/fear-and-greed-index/"
            },
            components: [{ key: "level", label: "Contrarian level", value: squash((50 - last2.value) / 25), weight: 1, detail: `${last2.value}/100 (${last2.value <= 25 ? "extreme fear" : last2.value < 45 ? "fear" : last2.value <= 55 ? "neutral" : last2.value < 75 ? "greed" : "extreme greed"})` }],
            reasoning: `Fear & Greed at ${last2.value}/100${wk ? ` (week ago ${wk.value})` : ""}.`,
            ageDays: ageOf2(last2.date, ctx.now),
            intervalDays: 1.5
          };
        }
      },
      retailContrarian(`${asset}USDT`, 1.5)
    ] },
    { id: "risk", name: "Risk Appetite", desc: "Crypto trades with high-beta risk assets.", weight: 10, indicators: [vixInd(-1, 1, "Rising fear = bearish crypto"), hyOas(-1, 1)] }
  ];
  if (asset === "BTC") {
    own.push({ id: "network", name: "Network Fundamentals", desc: "Miner investment and network security.", weight: 15, indicators: [{
      kind: "custom",
      id: "btc_hash",
      name: "Hash Rate (30d)",
      freq: "Daily",
      polarity: 1,
      weight: 1,
      desc: "Total mining power securing Bitcoin \u2014 rising hash rate reflects miner conviction and investment.",
      polarityNote: "Rising hash rate = bullish network health",
      compute: (ctx) => {
        const h = getHashrate();
        if (h.length < 37) return null;
        const avg = (a) => a.reduce((s, p) => s + p.value, 0) / a.length;
        const now7 = avg(h.slice(-7));
        const then7 = avg(h.slice(-37, -30));
        const pct2 = (now7 - then7) / then7 * 100;
        const last2 = h[h.length - 1];
        return {
          observation: {
            actual: Math.round(now7),
            forecast: null,
            previous: Math.round(then7),
            releasedAt: new Date(last2.date).toISOString(),
            unit: "TH/s (7d avg)",
            sourceTitle: "Hash rate",
            sourceName: "mempool.space",
            sourceUrl: "https://mempool.space/graphs/mining/hashrate-difficulty"
          },
          components: [{ key: "trend", label: "30-day change (7d avg)", value: squash(pct2 / 5), weight: 1, detail: `${pct2 >= 0 ? "+" : ""}${r22(pct2)}%` }],
          reasoning: `7-day average hash rate ${pct2 >= 0 ? "up" : "down"} ${Math.abs(r22(pct2))}% vs a month ago.`,
          ageDays: ageOf2(last2.date, ctx.now),
          intervalDays: 2
        };
      }
    }] });
  }
  const ownW = own.reduce((s, p) => s + p.weight, 0);
  return { symbol: asset, name, assetClass: "CRYPTO", pillars: [...own, usdInverse(ownW * 0.5)], meta: { quote: "USD" } };
}
var CRYPTO_SPECS = [
  cryptoSpec("BTC", "Bitcoin"),
  cryptoSpec("ETH", "Ethereum"),
  cryptoSpec("XRP", "XRP"),
  cryptoSpec("SOL", "Solana"),
  cryptoSpec("BNB", "BNB"),
  cryptoSpec("DOGE", "Dogecoin"),
  cryptoSpec("ADA", "Cardano"),
  cryptoSpec("LINK", "Chainlink")
];
function pctChange(a, b) {
  return b !== 0 ? (a - b) / Math.abs(b) * 100 : null;
}
function filingInd(ticker, id, name, desc, weight, note, fn) {
  return {
    kind: "custom",
    id: `${ticker}_${id}`,
    name,
    desc,
    freq: "Quarterly",
    polarity: 1,
    weight,
    polarityNote: note,
    compute: (ctx) => {
      const f = getStockFundamentals(ticker);
      if (!f) return null;
      const r = fn(f);
      if (!r) return null;
      return {
        observation: {
          actual: r.actual,
          forecast: null,
          previous: r.previous,
          releasedAt: new Date(r.asOf).toISOString(),
          unit: r.unit,
          sourceTitle: `${ticker} ${r.form}`,
          sourceName: "SEC EDGAR (XBRL company facts)",
          sourceUrl: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${ticker}&type=10-Q`
        },
        components: [{ key: "trend", label: name, value: r.value, weight: 1, detail: r.detail }],
        reasoning: r.reasoning,
        ageDays: ageOf2(r.asOf, ctx.now),
        intervalDays: 100
      };
    }
  };
}
function stockSpec(s) {
  const t = s.ticker;
  return {
    symbol: t,
    name: s.name,
    assetClass: "STOCKS",
    meta: coreStockMeta(s),
    pillars: [
      { id: "growth", name: "Revenue & Earnings Growth", desc: "Year-over-year growth in the latest reported quarter.", weight: 35, indicators: [
        filingInd(t, "rev", "Revenue Growth (YoY)", "Latest quarter revenue vs the same quarter a year earlier.", 3, "Faster growth = bullish", (f) => {
          if (!f.revenue?.yearAgo) return null;
          const g = pctChange(f.revenue.latest.val, f.revenue.yearAgo.val);
          if (g === null) return null;
          return {
            value: squash((g - 5) / 10),
            detail: `${r22(g)}% YoY (${f.revenue.latest.frame})`,
            reasoning: `Revenue $${(f.revenue.latest.val / 1e9).toFixed(2)}B in ${f.revenue.latest.frame}, ${g >= 0 ? "+" : ""}${r22(g)}% YoY.`,
            actual: f.revenue.latest.val,
            previous: f.revenue.yearAgo.val,
            unit: "USD",
            asOf: f.revenue.latest.filed,
            form: f.revenue.latest.form
          };
        }),
        filingInd(t, "eps", "Diluted EPS Growth (YoY)", "Earnings per share vs the same quarter last year.", 3, "Faster EPS growth = bullish", (f) => {
          if (!f.eps?.yearAgo) return null;
          const g = pctChange(f.eps.latest.val, f.eps.yearAgo.val);
          if (g === null) return null;
          return {
            value: squash((g - 8) / 15),
            detail: `$${f.eps.latest.val} vs $${f.eps.yearAgo.val}`,
            reasoning: `Diluted EPS $${f.eps.latest.val} vs $${f.eps.yearAgo.val} a year ago (${g >= 0 ? "+" : ""}${r22(g)}%).`,
            actual: f.eps.latest.val,
            previous: f.eps.yearAgo.val,
            unit: "USD/share",
            asOf: f.eps.latest.filed,
            form: f.eps.latest.form
          };
        }),
        filingInd(t, "op", "Operating Income Growth (YoY)", "Core profit growth before interest and taxes.", 2, "Faster operating growth = bullish", (f) => {
          if (!f.opIncome?.yearAgo) return null;
          const g = pctChange(f.opIncome.latest.val, f.opIncome.yearAgo.val);
          if (g === null) return null;
          return {
            value: squash((g - 8) / 15),
            detail: `${r22(g)}% YoY`,
            reasoning: `Operating income ${g >= 0 ? "+" : ""}${r22(g)}% YoY in ${f.opIncome.latest.frame}.`,
            actual: f.opIncome.latest.val,
            previous: f.opIncome.yearAgo.val,
            unit: "USD",
            asOf: f.opIncome.latest.filed,
            form: f.opIncome.latest.form
          };
        })
      ] },
      { id: "profitability", name: "Profitability", desc: "Margins and their direction.", weight: 25, indicators: [
        filingInd(t, "nm", "Net Margin", "Net income as a share of revenue (latest quarter).", 2, "Higher margin = higher quality = bullish", (f) => {
          if (!f.revenue || !f.netIncome || f.netIncome.latest.frame !== f.revenue.latest.frame) return null;
          const m = f.netIncome.latest.val / f.revenue.latest.val * 100;
          return {
            value: squash((m - 10) / 10),
            detail: `${r22(m)}%`,
            reasoning: `Net margin ${r22(m)}% in ${f.revenue.latest.frame}.`,
            actual: r22(m),
            previous: null,
            unit: "%",
            asOf: f.netIncome.latest.filed,
            form: f.netIncome.latest.form
          };
        }),
        filingInd(t, "om", "Operating Margin Trend", "Change in operating margin vs a year ago (pp).", 2, "Expanding margins = bullish", (f) => {
          if (!f.revenue?.yearAgo || !f.opIncome?.yearAgo || f.opIncome.latest.frame !== f.revenue.latest.frame) return null;
          const now = f.opIncome.latest.val / f.revenue.latest.val * 100;
          const then = f.opIncome.yearAgo.val / f.revenue.yearAgo.val * 100;
          return {
            value: squash((now - then) / 3),
            detail: `${r22(then)}% \u2192 ${r22(now)}%`,
            reasoning: `Operating margin ${r22(then)}% \u2192 ${r22(now)}% (${now - then >= 0 ? "+" : ""}${r22(now - then)}pp).`,
            actual: r22(now),
            previous: r22(then),
            unit: "%",
            asOf: f.opIncome.latest.filed,
            form: f.opIncome.latest.form
          };
        })
      ] },
      { id: "balance", name: "Cash Flow & Balance Sheet", desc: "Free cash flow and leverage from the latest annual/quarterly filings.", weight: 20, indicators: [
        filingInd(t, "fcf", "Free Cash Flow Margin", "Operating cash flow minus capex, as % of revenue (latest fiscal year).", 2, "Higher FCF margin = bullish", (f) => {
          if (!f.ocfAnnual || !f.revenueAnnual || f.ocfAnnual.frame !== f.revenueAnnual.frame) return null;
          const capex = f.capexAnnual && f.capexAnnual.frame === f.ocfAnnual.frame ? f.capexAnnual.val : 0;
          const m = (f.ocfAnnual.val - capex) / f.revenueAnnual.val * 100;
          return {
            value: squash((m - 8) / 10),
            detail: `${r22(m)}% (${f.ocfAnnual.frame})`,
            reasoning: `FCF margin ${r22(m)}% in ${f.ocfAnnual.frame}.`,
            actual: r22(m),
            previous: null,
            unit: "%",
            asOf: f.ocfAnnual.filed,
            form: f.ocfAnnual.form
          };
        }),
        filingInd(t, "de", "Debt to Equity", "Long-term debt divided by shareholders\u2019 equity.", 1.5, "Lower leverage = bullish", (f) => {
          if (!f.longTermDebt || !f.equity || f.equity.val <= 0) return null;
          const de = f.longTermDebt.val / f.equity.val;
          return {
            value: -squash((de - 0.8) / 0.8),
            detail: `${r22(de)}\xD7`,
            reasoning: `Long-term debt / equity = ${r22(de)}\xD7.`,
            actual: r22(de),
            previous: null,
            unit: "\xD7",
            asOf: f.equity.filed,
            form: f.equity.form
          };
        })
      ] },
      valuationPillarFor(t, s.sector),
      { id: "macro", name: "US Macro Backdrop", desc: "The S&P 500 fundamental score (growth, Fed, credit, liquidity).", weight: 15, indicators: [], mirror: { asset: "US500", sign: 1 } }
    ]
  };
}
var STOCK_SPECS = STOCKS.map(stockSpec);
var CURRENCY_SPECS = CURRENCIES.map(currencySpec);
function buildPolicyMap(ctx) {
  const m = /* @__PURE__ */ new Map();
  for (const ccy of CURRENCIES) {
    const c = CURRENCY_COUNTRY[ccy];
    const rate = findLatest(ctx.events, "policy_rate", c, ctx.now);
    const cpi = findLatest(ctx.events, "cpi_yoy", c, ctx.now);
    m.set(c, { rate: rate?.event.actual ?? null, cpi: cpi?.event.actual ?? null, rateEvent: rate?.event ?? null, cpiEvent: cpi?.event ?? null });
  }
  return m;
}

// server/macro/pairs.ts
var round3 = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
var PRIORITY = ["EUR", "GBP", "AUD", "NZD", "USD", "CAD", "CHF", "JPY"];
function fxPairs() {
  const out = [];
  for (let i = 0; i < PRIORITY.length; i++) for (let j = i + 1; j < PRIORITY.length; j++) out.push([PRIORITY[i], PRIORITY[j]]);
  return out.filter(([a, b]) => CURRENCIES.includes(a) && CURRENCIES.includes(b));
}
function retailFor(symbol) {
  const items = sentimentStorage.getAllItems().items;
  const it = items.find((i) => i.symbol === symbol && !i.isUnavailable && !i.notProvided);
  if (!it) return null;
  return { longPct: it.longPct, shortPct: it.shortPct, source: it.source, contrarianScore: round3(it.shortPct - it.longPct, 1) };
}
function buildPairs(results, corr90) {
  const out = [];
  const corrToDxy = (sym) => {
    if (!corr90) return null;
    const i = corr90.symbols.indexOf(sym);
    const j = corr90.symbols.indexOf("DXY");
    return i >= 0 && j >= 0 ? corr90.matrix[i][j] : null;
  };
  for (const [b, q] of fxPairs()) {
    const B2 = results.get(b);
    const Q = results.get(q);
    const macro = B2?.score != null && Q?.score != null ? round3((B2.score - Q.score) / 2) : null;
    const symbol = `${b}${q}`;
    const retail = retailFor(symbol);
    const score = macro === null ? null : retail ? round3(0.85 * macro + 0.15 * retail.contrarianScore) : macro;
    const confidence = B2 && Q ? Math.round(Math.min(B2.confidence, Q.confidence)) : 0;
    out.push({
      symbol,
      display: `${b}/${q}`,
      base: b,
      quote: q,
      assetClass: "FOREX",
      score,
      bullishPct: score === null ? null : round3((score + 100) / 2),
      bias: biasFromScore(score),
      confidence,
      baseScore: B2?.score ?? null,
      quoteScore: Q?.score ?? null,
      retailSentiment: retail,
      correlationToUsd: corrToDxy(symbol),
      explanation: macro === null ? `Waiting for live data on ${b} or ${q}.` : `${b} scores ${fmtS(B2.score)} and ${q} scores ${fmtS(Q.score)} \u2192 macro differential ${fmtS(macro)}.` + (retail ? ` Retail traders are ${retail.longPct}% long ${b}/${q} (contrarian ${fmtS(retail.contrarianScore)}, 15% weight).` : "") + ` Net: ${fmtS(score)} = ${biasLabel(biasFromScore(score))} ${b}/${q}.`
    });
  }
  const usdPriced = [
    ["XAU", "XAUUSD", "COMMODITIES"],
    ["XAG", "XAGUSD", "COMMODITIES"],
    ["XPT", "XPTUSD", "COMMODITIES"],
    ["XCU", "XCUUSD", "COMMODITIES"],
    ["WTI", "USOIL", "COMMODITIES"],
    ["NATGAS", "NATGAS", "COMMODITIES"],
    ["BTC", "BTCUSD", "CRYPTO"],
    ["ETH", "ETHUSD", "CRYPTO"],
    ["XRP", "XRPUSD", "CRYPTO"],
    ["SOL", "SOLUSD", "CRYPTO"]
  ];
  const usd = results.get("USD");
  for (const [asset, sym, cls] of usdPriced) {
    const A = results.get(asset);
    if (!A) continue;
    const retail = retailFor(cls === "CRYPTO" ? `${asset}USDT` : `${asset}USD`);
    const own = A.pillars.filter((p) => p.id !== "usd" && p.score !== null);
    const ownW = own.reduce((s, p) => s + p.weight, 0);
    const ownScore = ownW ? round3(own.reduce((s, p) => s + p.score * p.weight, 0) / ownW) : null;
    out.push({
      symbol: sym,
      display: `${asset}/USD`,
      base: asset,
      quote: "USD",
      assetClass: cls,
      score: A.score,
      bullishPct: A.bullishPct,
      bias: A.bias,
      confidence: Math.min(A.confidence, usd?.confidence ?? 0),
      baseScore: ownScore,
      quoteScore: usd?.score ?? null,
      retailSentiment: retail,
      correlationToUsd: corrToDxy(sym),
      explanation: A.score === null ? `Waiting for live data on ${asset}.` : `${A.name}'s own drivers score ${fmtS(ownScore)}; the US Dollar scores ${fmtS(usd?.score ?? null)} and enters inverted. Combined: ${fmtS(A.score)} = ${biasLabel(A.bias)} ${asset}/USD.` + (retail ? ` Retail is ${retail.longPct}% long (shown for context, contrarian ${fmtS(retail.contrarianScore)}).` : "")
    });
  }
  return out.sort((a, b) => Math.abs(b.score ?? 0) - Math.abs(a.score ?? 0));
}
function fmtS(v) {
  return v === null ? "\u2014" : `${v > 0 ? "+" : ""}${v}`;
}
function logReturns(points) {
  const m = /* @__PURE__ */ new Map();
  for (let i = 1; i < points.length; i++) {
    if (points[i - 1].value > 0 && points[i].value > 0) m.set(points[i].date, Math.log(points[i].value / points[i - 1].value));
  }
  return m;
}
function pearson(a, b) {
  const n = a.length;
  if (n < 15) return null;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num3 = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num3 += x * y;
    da += x * x;
    db += y * y;
  }
  if (!da || !db) return null;
  return num3 / Math.sqrt(da * db);
}
function buildCorrelation(window) {
  const series = PRICE_UNIVERSE.map((s) => ({ spec: s, rets: logReturns(getPrices(s.symbol)) })).filter((s) => s.rets.size > window / 2);
  if (series.length < 3) return null;
  const allDates = /* @__PURE__ */ new Set();
  series.forEach((s) => s.rets.forEach((_, d) => allDates.add(d)));
  const dates = Array.from(allDates).sort();
  const rows = series.map((s) => dates.map((d) => s.rets.get(d)));
  const matrix = series.map(() => series.map(() => null));
  for (let i = 0; i < series.length; i++) {
    for (let j = i; j < series.length; j++) {
      if (i === j) {
        matrix[i][j] = 1;
        continue;
      }
      const a = [], b = [];
      for (let k = dates.length - 1; k >= 0 && a.length < window; k--) {
        const x = rows[i][k], y = rows[j][k];
        if (x !== void 0 && y !== void 0) {
          a.push(x);
          b.push(y);
        }
      }
      const r = pearson(a.reverse(), b.reverse());
      const v = r === null ? null : Math.round(r * 100) / 100;
      matrix[i][j] = v;
      matrix[j][i] = v;
    }
  }
  return {
    window,
    symbols: series.map((s) => s.spec.symbol),
    labels: series.map((s) => s.spec.label),
    matrix,
    asOf: dates[dates.length - 1] || null,
    source: "Daily closes \u2014 Yahoo Finance, FRED fallback"
  };
}

// server/macro/sources/tvCalendar.ts
var import_fs3 = __toESM(require("fs"), 1);
var import_path3 = __toESM(require("path"), 1);
var TV_SOURCE_ID = "tradingview_calendar";
registerSource(
  TV_SOURCE_ID,
  "TradingView Economic Calendar",
  "https://www.tradingview.com/economic-calendar/",
  "Actual / forecast / previous for every scheduled release. Refreshed every 60s around releases."
);
var TV_COUNTRY_CODES = ["US", "EU", "DE", "GB", "JP", "CA", "AU", "NZ", "CH", "CN"];
var STAGE_SUFFIX = /\s+(prel(im(inary)?)?|flash|final|adv(ance)?|2nd est(imate)?|3rd est(imate)?|second estimate|third estimate|rev(ised)?|s\.a\.?|n\.s\.a\.?)$/i;
function normalizeKey(s) {
  let k = String(s || "").replace(/\*/g, "").trim().replace(/\s+/g, " ");
  for (let i = 0; i < 3; i++) k = k.replace(STAGE_SUFFIX, "");
  return k.toLowerCase();
}
function inferUnit(title) {
  const t = title.toLowerCase();
  if (/\b(index|pmi|confidence|sentiment|climate|count|stocks|change|payrolls|claims|openings|balance|starts|permits|sales|reserves)\b/.test(t) && !/\b(yoy|mom|qoq)\b/.test(t)) return "";
  if (/\b(yoy|mom|qoq|rate|inflation|growth|earnings|wages|annualized)\b/.test(t)) return "%";
  return "";
}
function parseTvEvent(raw) {
  const ts = raw?.date ? new Date(raw.date).getTime() : NaN;
  if (!Number.isFinite(ts)) return null;
  const title = String(raw?.title ?? "").trim();
  if (!title) return null;
  const indicator = String(raw?.indicator ?? title).trim();
  const country = String(raw?.country ?? "").toUpperCase().trim();
  return {
    id: String(raw?.id ?? `${country}-${title}-${ts}`),
    title,
    indicator,
    key: normalizeKey(title),
    indicatorKey: normalizeKey(indicator),
    country,
    currency: String(raw?.currency ?? "").toUpperCase().trim(),
    timestamp: ts,
    iso: new Date(ts).toISOString(),
    period: raw?.period ? String(raw.period) : null,
    actual: toNum(raw?.actual),
    forecast: toNum(raw?.forecast ?? raw?.estimate),
    previous: toNum(raw?.previous),
    unit: raw?.unit ? String(raw.unit).trim() : inferUnit(title),
    scale: raw?.scale ? String(raw.scale).trim() : "",
    importance: Number.isFinite(Number(raw?.importance)) ? Number(raw.importance) : 0,
    source: raw?.source ? String(raw.source) : "TradingView",
    sourceUrl: raw?.source_url ? String(raw.source_url) : "https://www.tradingview.com/economic-calendar/",
    ticker: raw?.ticker ? String(raw.ticker) : null
  };
}
async function fetchRangeOnce(from, to) {
  const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}&countries=${TV_COUNTRY_CODES.join(",")}`;
  const payload = await fetchJson(url, {
    timeoutMs: 15e3,
    headers: { Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" }
  });
  const rows = Array.isArray(payload?.result) ? payload.result : Array.isArray(payload) ? payload : [];
  return rows.map(parseTvEvent).filter((e) => e !== null);
}
var ROW_CAP = 1800;
async function fetchRange(from, to, depth = 0) {
  const rows = await fetchRangeOnce(from, to);
  const span = to.getTime() - from.getTime();
  if (rows.length < ROW_CAP || depth >= 5 || span < 2 * 864e5) return rows;
  const mid = new Date(from.getTime() + span / 2);
  const [a, b] = await Promise.all([fetchRange(from, mid, depth + 1), fetchRange(new Date(mid.getTime() - 1), to, depth + 1)]);
  return [...a, ...b];
}
var store2 = /* @__PURE__ */ new Map();
var lastHistoryLoad = 0;
var lastLiveLoad = 0;
var SERVERLESS = !!(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
var HISTORY_DAYS = SERVERLESS ? 240 : 400;
var HISTORY_TTL = 6 * 60 * 60 * 1e3;
function merge(events) {
  for (const e of events) store2.set(e.id, e);
}
function withDeadline(p, ms, what) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} timed out after ${Math.round(ms / 1e3)}s`)), ms))]);
}
var CAL_SNAPSHOT_URL = process.env.PPFX_CAL_SNAPSHOT_URL || "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/calendar-data/calendar.json";
var lastSnapshotLoad = 0;
var lastTopUpTry = 0;
async function parseEventsChunked(text) {
  const key = text.indexOf('"events"');
  const open = key < 0 ? -1 : text.indexOf("[", key);
  if (open < 0) {
    const j = JSON.parse(text);
    return Array.isArray(j?.events) ? j.events : [];
  }
  const out = [];
  let depth = 0, inStr = false, esc = false, start = -1, sliceEnd = open + 12e4;
  for (let i = open + 1; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inStr) {
      if (esc) esc = false;
      else if (c === 92) esc = true;
      else if (c === 34) inStr = false;
    } else if (c === 34) inStr = true;
    else if (c === 123) {
      if (depth++ === 0) start = i;
    } else if (c === 125) {
      if (--depth === 0 && start >= 0) {
        try {
          out.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
        }
        start = -1;
      }
    } else if (c === 93 && depth === 0) break;
    if (i >= sliceEnd) {
      await new Promise((r) => setImmediate(r));
      sliceEnd = i + 12e4;
    }
  }
  return out;
}
async function loadCalendarSeedAsync() {
  for (const p of [import_path3.default.join(process.cwd(), "data", "calendar_seed.json"), import_path3.default.join(process.cwd(), "dist", "calendar_seed.json")]) {
    try {
      const text = await import_fs3.default.promises.readFile(p, "utf8").catch(() => "");
      if (!text) continue;
      const rows = await parseEventsChunked(text);
      const evs = rows.filter((e) => e && typeof e.id === "string" && Number.isFinite(e.timestamp) && typeof e.key === "string");
      if (evs.length < 500) continue;
      for (let i = 0; i < evs.length; i += 2e3) {
        merge(evs.slice(i, i + 2e3));
        await new Promise((r) => setImmediate(r));
      }
      return evs.length;
    } catch {
    }
  }
  return 0;
}
async function loadCalendarSnapshot() {
  const text = await withDeadline(fetchText(CAL_SNAPSHOT_URL, { timeoutMs: 4e4, retries: 1 }), 75e3, "calendar snapshot");
  const rows = await parseEventsChunked(text);
  const evs = rows.filter((e) => e && typeof e.id === "string" && Number.isFinite(e.timestamp) && typeof e.key === "string");
  if (evs.length < 500) throw new Error("Calendar snapshot is empty or malformed");
  for (let i = 0; i < evs.length; i += 2e3) {
    merge(evs.slice(i, i + 2e3));
    await new Promise((r) => setImmediate(r));
  }
  lastSnapshotLoad = Date.now();
  return evs.length;
}
async function refreshCalendar(opts = {}) {
  const now = Date.now();
  const tasks = [];
  if (opts.force || now - lastHistoryLoad > HISTORY_TTL || store2.size === 0) {
    tasks.push(
      withDeadline((async () => {
        if (store2.size === 0 || now - lastSnapshotLoad > 60 * 6e4) {
          try {
            await loadCalendarSnapshot();
            lastHistoryLoad = Date.now();
            if (store2.size > 0 && !opts.force) return;
          } catch (e) {
            console.warn("[Calendar] snapshot unavailable:", e?.message || e);
            if (store2.size === 0) {
              const n = await loadCalendarSeedAsync();
              if (n) {
                console.warn(`[Calendar] using the ${n}-event seed shipped with this deploy`);
                lastHistoryLoad = Date.now();
                return;
              }
            }
          }
        }
        if (store2.size > 0 && !opts.force && now - lastHistoryLoad <= HISTORY_TTL) return;
        const chunkDays = 24;
        const ranges = [];
        for (let back = HISTORY_DAYS; back > 0; back -= chunkDays) {
          ranges.push([new Date(now - back * 864e5), new Date(Math.min(now - (back - chunkDays) * 864e5, now))]);
        }
        const results = await Promise.allSettled(ranges.map(([f, t]) => withDeadline(fetchRange(f, t), 6e4, "calendar window")));
        let okChunks = 0;
        for (const r of results) if (r.status === "fulfilled") {
          merge(r.value);
          okChunks++;
        }
        if (okChunks === 0) throw results[0].reason;
        lastHistoryLoad = Date.now();
      })(), 17e4, "calendar history")
    );
  }
  if (!tasks.length && now - lastSnapshotLoad > 20 * 6e4 && now - lastTopUpTry > 20 * 6e4) {
    lastTopUpTry = now;
    tasks.push((async () => {
      try {
        await loadCalendarSnapshot();
        return;
      } catch (e) {
        console.warn("[Calendar] snapshot top-up failed, filling recent window from TradingView:", e?.message || e);
      }
      merge(await withDeadline(fetchRange(new Date(now - 75 * 864e5), new Date(now + 10 * 864e5)), 9e4, "calendar recent window"));
      lastSnapshotLoad = Date.now() - 10 * 6e4;
    })());
  }
  const minLive = opts.minLiveIntervalMs ?? 55e3;
  if (opts.force || now - lastLiveLoad > minLive) {
    tasks.push(
      (async () => {
        merge(await withDeadline(fetchRange(new Date(now - 3 * 864e5), new Date(now + 10 * 864e5)), 6e4, "live calendar"));
        lastLiveLoad = Date.now();
      })()
    );
  }
  if (tasks.length === 0) return;
  const settled = await Promise.allSettled(tasks);
  const failed = settled.find((r) => r.status === "rejected");
  if (failed) markFailure(TV_SOURCE_ID, failed.reason);
  if (store2.size > 0) markSuccess(TV_SOURCE_ID, store2.size);
  else if (failed) throw failed.reason;
}
var supplemental = () => [];
function setSupplementalProvider(fn) {
  supplemental = fn;
}
function getAllEvents() {
  const base = Array.from(store2.values());
  const have = new Set(base.filter((e) => /^core inflation rate yoy$|^core cpi yoy$/.test(e.key) && e.actual != null).map((e) => e.country));
  const extra = supplemental().filter((e) => !have.has(e.country));
  return base.concat(extra).sort((a, b) => a.timestamp - b.timestamp);
}
function calendarLoaded() {
  return store2.size > 0;
}
function isHotWindow(windowMin = 12) {
  const now = Date.now();
  const w = windowMin * 6e4;
  for (const e of store2.values()) {
    if (e.importance >= 0 && Math.abs(e.timestamp - now) <= w) return true;
  }
  return false;
}

// server/macro/sources/supplemental.ts
var SUPP_SOURCE_ID = "oecd_supplemental";
registerSource(
  SUPP_SOURCE_ID,
  "Swiss & New Zealand core inflation",
  "https://www.bfs.admin.ch/",
  "Core inflation (YoY) for Switzerland (Federal Statistical Office, monthly) and New Zealand (Stats NZ, quarterly), collected by a GitHub job because the OECD feed was retired."
);
var SNAPSHOT_URL = process.env.PPFX_YIELDS_SNAPSHOT_URL || "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json";
var SPECS = [
  { key: "CH_CORE", country: "CH", currency: "CHF", title: "Core Inflation Rate YoY", lagDays: 12, period: "M", maxAgeDays: 75, url: "https://www.bfs.admin.ch/bfs/en/home/statistics/prices/consumer-price-index.html" },
  { key: "NZ_CORE", country: "NZ", currency: "NZD", title: "Core Inflation Rate YoY", lagDays: 20, period: "Q", maxAgeDays: 200, url: "https://www.stats.govt.nz/indicators/consumers-price-index-cpi/" }
];
var store3 = /* @__PURE__ */ new Map();
var getSupplementalEvents = () => [...store3.values()];
async function refreshSupplemental() {
  const notes = [];
  let ok = 0;
  try {
    const j = await fetchJson(SNAPSHOT_URL, { timeoutMs: 2e4, retries: 1, headers: { Accept: "application/json" } });
    for (const s of SPECS) {
      const pts = (j?.series?.[s.key] || []).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(v) && Math.abs(v) < 60).map(([date, value]) => ({ date, value }));
      if (pts.length < 3) {
        notes.push(`${s.currency} failed: only ${pts.length} points`);
        continue;
      }
      const last2 = pts[pts.length - 1];
      const ageDays = (Date.now() - Date.parse(last2.date)) / 864e5;
      if (ageDays > s.maxAgeDays) {
        notes.push(`${s.currency} stale (last ${last2.date}); not used`);
        continue;
      }
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const span = s.period === "Q" ? 92 : 31;
        const ts = Math.min(Date.parse(p.date) + (span + s.lagDays) * 864e5, Date.now());
        const prev = i > 0 ? pts[i - 1].value : null;
        const id = `supp:${s.country}:core:${p.date}`;
        store3.set(id, {
          id,
          title: s.title,
          indicator: "CORE CPI YY",
          key: s.title.toLowerCase(),
          indicatorKey: "core cpi yy",
          country: s.country,
          currency: s.currency,
          timestamp: ts,
          iso: new Date(ts).toISOString(),
          period: p.date.slice(0, 7),
          actual: p.value,
          forecast: null,
          previous: prev,
          unit: "%",
          scale: "",
          importance: 1,
          source: String(j?.sources?.[s.key] || "Core inflation (via TradingView)"),
          sourceUrl: s.url,
          ticker: s.key
        });
      }
      ok++;
      notes.push(`${s.currency} latest ${last2.date} = ${last2.value}%`);
    }
  } catch (e) {
    notes.push(`snapshot failed: ${String(e?.message || e).slice(0, 80)}`);
  }
  setSourceNote(SUPP_SOURCE_ID, notes.join(" | "));
  if (ok) markSuccess(SUPP_SOURCE_ID, store3.size);
  else markFailure(SUPP_SOURCE_ID, notes.join(" | ") || "no data");
}

// server/macro/macroService.ts
setSupplementalProvider(getSupplementalEvents);
var STORE_FILE = "macro_fundamentals_store.json";
var SERVERLESS2 = !!(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
var GUARD = Symbol.for("ppfx.macro.rejectionGuard");
if (!globalThis[GUARD]) {
  globalThis[GUARD] = true;
  process.on("unhandledRejection", (reason) => {
    console.warn("[Fundamentals] Unhandled rejection contained:", reason?.message || reason);
  });
}
var store4 = safeReadJsonFile(STORE_FILE, { lastSeen: {}, releases: [], lastScores: {} });
if (!store4.lastSeen) store4.lastSeen = {};
if (!Array.isArray(store4.releases)) store4.releases = [];
if (!store4.lastScores) store4.lastScores = {};
var snapshot = null;
var EVERY = { fred: 2 * 36e5, prices: 30 * 6e4, cot: 3 * 36e5, crypto: 5 * 6e4, edgar: 12 * 36e5 };
function cotReleaseWindow(now = /* @__PURE__ */ new Date()) {
  const ny = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const mins = ny.getHours() * 60 + ny.getMinutes();
  return ny.getDay() === 5 && mins >= 15 * 60 + 30 && mins <= 18 * 60;
}
var inflight5 = {};
var due = {};
var lastCompute = 0;
var rcTimer = null;
var rcDirty = false;
function computeNow() {
  try {
    snapshot = computeSnapshot();
    lastCompute = Date.now();
  } catch (e) {
    console.warn("[Fundamentals] compute failed:", e?.message || e);
  }
}
var computing = null;
function computeNowAsync() {
  if (SERVERLESS2) {
    computeNow();
    return Promise.resolve();
  }
  if (computing) return computing;
  computing = (async () => {
    try {
      snapshot = await computeSnapshotAsync();
      lastCompute = Date.now();
    } catch (e) {
      console.warn("[Fundamentals] compute failed:", e?.message || e);
    } finally {
      computing = null;
    }
  })();
  return computing;
}
function recompute() {
  if (SERVERLESS2) {
    computeNow();
    return;
  }
  if (!snapshot) {
    void computeNowAsync();
    return;
  }
  rcDirty = true;
  if (rcTimer) return;
  const wait = Math.max(1500, 12e3 - (Date.now() - lastCompute));
  rcTimer = setTimeout(() => {
    rcTimer = null;
    if (rcDirty) {
      rcDirty = false;
      void computeNowAsync();
    }
  }, wait);
}
function sourceSucceededSince(sourceId, since) {
  const h = getSourceHealth().find((x) => x.id === sourceId);
  return h?.status === "ok" && !!h.lastSuccess && Date.parse(h.lastSuccess) >= since - 1e3;
}
function runJob(name, fn, sourceId, everyMs) {
  const existing = inflight5[name];
  if (existing) return existing;
  const started = Date.now();
  const p = (async () => {
    try {
      await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error(`${name} job timed out`)), 2e5))]);
    } catch {
    } finally {
      inflight5[name] = void 0;
      if (sourceId && everyMs) due[name] = Date.now() + (sourceSucceededSince(sourceId, started) ? everyMs : name === "fred" ? 15 * 6e4 : 6e4);
      recompute();
    }
  })();
  inflight5[name] = p;
  return p;
}
var deferUntil = {};
var isDue = (name, force) => Date.now() >= (deferUntil[name] ?? 0) && (force || Date.now() >= (due[name] ?? 0));
function refreshSources(force) {
  const jobs = [];
  const hot = isHotWindow(12);
  const calendar = runJob("calendar", () => refreshCalendar({ force, minLiveIntervalMs: hot ? 45e3 : 4 * 6e4 }));
  jobs.push(calendar);
  if (isDue("fred", force)) {
    due.fred = Date.now() + 12e4;
    jobs.push(runJob("fred", () => refreshFred(force), "fred", EVERY.fred));
  }
  if (isDue("prices", force)) {
    due.prices = Date.now() + 12e4;
    jobs.push(runJob("prices", () => refreshPrices(force), "prices", EVERY.prices));
  }
  const cotEvery = cotReleaseWindow() ? 10 * 6e4 : EVERY.cot;
  if (isDue("cot", force)) {
    due.cot = Date.now() + 12e4;
    jobs.push(runJob("cot", () => refreshCot(true), "cftc_cot", cotEvery));
  }
  if (isDue("yields", force)) {
    due.yields = Date.now() + 12e4;
    jobs.push(runJob("yields", () => refreshYields(force), "gov_yields", 3 * 36e5));
  }
  if (isDue("supp", force)) {
    due.supp = Date.now() + 12e4;
    jobs.push(runJob("supp", () => refreshSupplemental(), SUPP_SOURCE_ID, 6 * 36e5));
  }
  if (isDue("fundsnap", force)) {
    due.fundsnap = Date.now() + 12e4;
    jobs.push(runJob("fundsnap", () => refreshSnapshot(force), "fund_snapshot", 30 * 6e4));
  }
  if (isDue("crypto", force)) {
    due.crypto = Date.now() + 12e4;
    jobs.push(runJob("crypto", () => refreshCrypto(true), "crypto_fng", EVERY.crypto));
  }
  if (isDue("sentiment", force)) {
    due.sentiment = Date.now() + 5 * 6e4;
    jobs.push(runJob("sentiment", () => getSentiment(force ? 0 : 6e4).then(() => void 0)));
  }
  if (SERVERLESS2) {
    for (const t of missingTickers(4)) jobs.push(runJob(`edgar_${t}`, () => loadEdgarTicker(t)));
  } else if (isDue("edgar", force)) {
    due.edgar = Date.now() + 12e4;
    jobs.push(runJob("edgar", () => refreshEdgar(force), "sec_edgar", EVERY.edgar));
  }
  return { calendar, all: Promise.all(jobs).then(() => void 0) };
}
function* computeSteps(now) {
  const events = getAllEvents();
  const results = /* @__PURE__ */ new Map();
  const ctx = { now, events, results, policy: /* @__PURE__ */ new Map() };
  ctx.policy = buildPolicyMap(ctx);
  let n = 0;
  for (const s of CURRENCY_SPECS) {
    results.set(s.symbol, scoreAsset(s, ctx));
    if (++n % 4 === 0) yield;
  }
  for (const s of INDEX_SPECS) {
    results.set(s.symbol, scoreAsset(s, ctx));
    if (++n % 4 === 0) yield;
  }
  for (const s of [...COMMODITY_SPECS, ...CRYPTO_SPECS, ...STOCK_SPECS, ...GLOBAL_STOCK_SPECS]) {
    results.set(s.symbol, scoreAsset(s, ctx));
    if (++n % 4 === 0) yield;
  }
  for (const s of BASKET_SPECS) {
    results.set(s.symbol, scoreAsset(s, ctx));
    if (++n % 4 === 0) yield;
  }
  applyBasketConfidence(results);
  explainStockCoverage(results, now);
  yield;
  const w30 = buildCorrelation(30);
  yield;
  const w90 = buildCorrelation(90);
  yield;
  const assets = Array.from(results.values());
  const releases = detectReleases(assets, now);
  yield;
  const tracked = [];
  const countryToCcy = Object.fromEntries(Object.entries(CURRENCY_COUNTRY).map(([k, v]) => [v, k]));
  countryToCcy.DE = "EUR";
  countryToCcy.CN = "CNY";
  const allPatterns = Object.keys(CONCEPTS);
  const isTracked = /* @__PURE__ */ new Map();
  for (const e of events) {
    if (e.actual !== null || e.timestamp < now - 5 * 6e4 || e.timestamp > now + 7 * 864e5) continue;
    const title = `${e.country}
${e.key}
${e.indicatorKey || ""}`;
    let matched = isTracked.get(title);
    if (matched === void 0) isTracked.set(title, matched = allPatterns.some((c) => patternsFor(c, e.country).some((p) => eventMatches(e, p, CONCEPTS[c]))));
    if (!matched) continue;
    tracked.push({
      asset: countryToCcy[e.country] || e.country,
      title: e.title,
      scheduledAt: e.iso,
      forecast: e.forecast,
      previous: e.previous,
      importance: e.importance >= 1 ? "HIGH" : e.importance === 0 ? "MEDIUM" : "LOW"
    });
  }
  tracked.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  for (const a of assets) store4.lastScores[a.symbol] = a.score;
  persist2();
  return {
    generatedAt: new Date(now).toISOString(),
    assets,
    pairs: buildPairs(results, w90),
    correlations: { w30, w90 },
    releases,
    upcoming: tracked.slice(0, 60),
    sources: getSourceHealth(),
    methodologyVersion: METHODOLOGY_VERSION
  };
}
function computeSnapshot(now = Date.now()) {
  const g = computeSteps(now);
  for (; ; ) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
async function computeSnapshotAsync(now = Date.now()) {
  const g = computeSteps(now);
  for (; ; ) {
    const r = g.next();
    if (r.done) return r.value;
    await new Promise((res) => setImmediate(res));
  }
}
function detectReleases(assets, now) {
  const firstRun = Object.keys(store4.lastSeen).length === 0;
  const grouped = /* @__PURE__ */ new Map();
  const order = { FOREX: 0, INDICES: 1, COMMODITIES: 2, CRYPTO: 3, STOCKS: 4 };
  const sorted2 = [...assets].sort((a, b) => order[a.assetClass] - order[b.assetClass]);
  for (const a of sorted2) {
    if (a.assetClass === "STOCKS") continue;
    for (const p of a.pillars) {
      for (const ind2 of p.indicators) {
        const o = ind2.observation;
        if (!o || !o.sourceTitle || !o.sourceName.includes("TradingView")) continue;
        const key = `${a.symbol}|${ind2.id}`;
        const sig = `${o.releasedAt}|${o.actual}`;
        const prev = store4.lastSeen[key];
        store4.lastSeen[key] = sig;
        const age = now - new Date(o.releasedAt).getTime();
        const isNew = firstRun ? age < 36 * 36e5 : prev !== sig && age < 3 * 864e5;
        if (!isNew) continue;
        const impact = {
          asset: a.symbol,
          indicatorScore: ind2.score,
          assetScoreBefore: firstRun ? null : store4.lastScores[a.symbol] ?? null,
          assetScoreAfter: a.score
        };
        const gid = `${o.sourceTitle}|${o.releasedAt}|${o.actual}`;
        const existing = grouped.get(gid);
        if (existing) {
          if (!existing.impacts.some((x) => x.asset === a.symbol)) existing.impacts.push(impact);
          continue;
        }
        const surprise = o.forecast !== null ? o.actual - o.forecast : null;
        const dir = ind2.score === null ? null : ind2.score > 15 ? `Bullish ${a.symbol}` : ind2.score < -15 ? `Bearish ${a.symbol}` : `Neutral for ${a.symbol}`;
        grouped.set(gid, {
          id: gid,
          asset: a.symbol,
          indicatorId: ind2.id,
          indicatorName: ind2.name,
          sourceTitle: o.sourceTitle,
          actual: o.actual,
          forecast: o.forecast,
          previous: o.previous,
          unit: o.unit,
          releasedAt: o.releasedAt,
          detectedAt: new Date(now).toISOString(),
          indicatorScore: ind2.score,
          assetScoreBefore: impact.assetScoreBefore,
          assetScoreAfter: impact.assetScoreAfter,
          verdict: dir === null ? "Recorded" : `${surprise === null ? "" : surprise > 0 ? "Above forecast \u2192 " : surprise < 0 ? "Below forecast \u2192 " : "As forecast \u2192 "}${dir} (${ind2.score > 0 ? "+" : ""}${ind2.score})`,
          impacts: [impact]
        });
      }
    }
  }
  if (grouped.size) {
    const byId = new Map(store4.releases.map((r) => [r.id, r]));
    for (const r of grouped.values()) if (!byId.has(r.id)) store4.releases.unshift(r);
    store4.releases.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
    store4.releases = store4.releases.slice(0, 150);
  }
  return store4.releases.slice(0, 80).map((r) => ({ ...r, impacts: r.impacts || [] }));
}
var persistTimer = null;
function persist2() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      safeWriteJsonFile(STORE_FILE, store4);
    } catch {
    }
  }, 500);
}
async function refreshAndCompute(force = false) {
  await refreshSources(force).all;
  if (force) await computeNowAsync();
  else recompute();
  return snapshot ?? emptySnapshot();
}
var bgRefresh = null;
async function getSnapshot(maxAgeMs = SERVERLESS2 ? 5 * 6e4 : 6e4, budgetMs = SERVERLESS2 ? 6e3 : 25e3) {
  const age = snapshot ? Date.now() - new Date(snapshot.generatedAt).getTime() : Infinity;
  if (snapshot && age < maxAgeMs) {
    const { all: all2 } = refreshSources(false);
    if (SERVERLESS2) await Promise.race([all2, new Promise((r) => setTimeout(r, budgetMs))]);
    return snapshot;
  }
  if (!SERVERLESS2 && snapshot) {
    if (!bgRefresh) {
      bgRefresh = (async () => {
        try {
          const r = refreshSources(false);
          await Promise.race([r.calendar, new Promise((x) => setTimeout(x, 3e3))]);
          recompute();
        } catch {
        }
      })().finally(() => {
        bgRefresh = null;
      });
    }
    return snapshot;
  }
  const { calendar, all } = refreshSources(false);
  const waitFor = SERVERLESS2 ? all : calendar;
  const wait = SERVERLESS2 ? budgetMs : snapshot ? Math.min(budgetMs, 3e3) : budgetMs;
  await Promise.race([waitFor, new Promise((r) => setTimeout(r, wait))]);
  if (SERVERLESS2) recompute();
  else await computeNowAsync();
  return snapshot ?? emptySnapshot();
}
async function ensureStockLoaded(ticker, budgetMs = 5e3) {
  const p = loadEdgarTicker(ticker).catch(() => void 0);
  await Promise.race([p, new Promise((r) => setTimeout(r, budgetMs))]);
  try {
    snapshot = computeSnapshot();
  } catch {
  }
  return snapshot ?? emptySnapshot();
}
function emptySnapshot() {
  return {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    assets: [],
    pairs: [],
    correlations: { w30: null, w90: null },
    releases: [],
    upcoming: [],
    sources: getSourceHealth(),
    methodologyVersion: METHODOLOGY_VERSION
  };
}
function unmatchedCalendarTitles() {
  const out = {};
  if (!calendarLoaded()) return {};
  const concepts = Object.keys(CONCEPTS);
  for (const e of getAllEvents()) {
    if (e.actual === null) continue;
    const hit = concepts.some((c) => patternsFor(c, e.country).some((p) => eventMatches(e, p, CONCEPTS[c])));
    if (!hit) (out[e.country] ||= /* @__PURE__ */ new Set()).add(e.title);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.from(v).sort()]));
}

// src/utils/sbtMarket.ts
var aliases = {
  BTCUSD: "BTCUSDT",
  ETHUSD: "ETHUSDT",
  SOLUSD: "SOLUSDT",
  XRPUSD: "XRPUSDT",
  BNBUSD: "BNBUSDT",
  DOGEUSD: "DOGEUSDT",
  ADAUSD: "ADAUSDT",
  XCUUSD: "COPPER",
  NAS100: "US100",
  SP500: "US500",
  SPX500: "US500"
};
function sbtTicker(symbol) {
  const ticker = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return aliases[ticker] || ticker;
}

// server/sbt/fundamentalUniverse.ts
var SHORT_TERM_PILLARS2 = /* @__PURE__ */ new Set(["risk", "sentiment", "derivatives", "external"]);
function longTermScore(asset) {
  const pillars = asset?.pillars.filter((p) => !SHORT_TERM_PILLARS2.has(p.id) && p.score !== null && p.weight > 0) ?? [];
  const weight = pillars.reduce((sum, p) => sum + p.weight, 0);
  const score = weight ? Math.round(pillars.reduce((sum, p) => sum + p.score * p.weight, 0) / weight * 10) / 10 : null;
  return { score, pillars: pillars.map((p) => p.name) };
}
function fundamentalUniverse(snapshot2) {
  const assets = new Map(snapshot2.assets.map((asset) => [asset.symbol, asset]));
  const markets = /* @__PURE__ */ new Map();
  const add = (symbol, display, market, score) => {
    if (score === null || !Number.isFinite(score) || score === 0) return;
    const ticker = sbtTicker(symbol);
    markets.set(ticker, { symbol: ticker, display, market, score, side: score > 0 ? 1 : -1 });
  };
  for (const p of snapshot2.pairs) {
    const base = longTermScore(assets.get(p.base)).score;
    if (p.assetClass === "FOREX") {
      const quote = longTermScore(assets.get(p.quote)).score;
      if (base !== null && quote !== null) add(p.symbol, p.display, "forex", Math.round((base - quote) * 5) / 10);
    } else {
      add(p.symbol, p.display, p.assetClass.toLowerCase(), base);
    }
  }
  for (const [symbol, display] of [["US30", "US30"], ["US100", "NAS100"], ["US500", "S&P 500"]]) {
    add(symbol, display, "indices", longTermScore(assets.get(symbol)).score);
  }
  add("UKOIL", "Brent Oil", "energy", longTermScore(assets.get("UKOIL") ?? assets.get("BRENT")).score);
  return [...markets.values()].sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}

// server/macro/universeMap.ts
var sideOf = (score) => score >= 10 ? "bull" : score <= -10 ? "bear" : "neutral";
var r13 = (n) => Math.round(n * 10) / 10;
function buildUniverseMap(s) {
  const assets = [];
  for (const a of s.assets) {
    if (a.score === null || a.bullishPct === null) continue;
    assets.push({
      kind: "asset",
      symbol: a.symbol,
      label: a.symbol,
      name: a.name,
      assetClass: a.assetClass,
      score: r13(a.score),
      bullishPct: r13(a.bullishPct),
      bearishPct: r13(100 - a.bullishPct),
      side: sideOf(a.score),
      confidence: Math.round(a.confidence)
    });
  }
  const pairs = [];
  for (const p of s.pairs) {
    if (p.score === null || p.bullishPct === null) continue;
    pairs.push({
      kind: "pair",
      symbol: p.symbol,
      label: p.display,
      name: p.display,
      assetClass: p.assetClass,
      score: r13(p.score),
      bullishPct: r13(p.bullishPct),
      bearishPct: r13(100 - p.bullishPct),
      side: sideOf(p.score),
      confidence: Math.round(p.confidence)
    });
  }
  return { generatedAt: s.generatedAt, assets, pairs };
}

// server/macro/scenario.ts
var PRESETS = [
  { id: "fed-dovish", title: "Fed turns dovish (rate cuts)", plain: "The US central bank cuts rates faster than expected.", shocks: [{ asset: "USD", pillar: "monetary", delta: -40 }] },
  { id: "fed-hawkish", title: "Fed turns hawkish (rates stay high / hike)", plain: "The US central bank signals higher-for-longer.", shocks: [{ asset: "USD", pillar: "monetary", delta: 40 }] },
  { id: "us-inflation-hot", title: "US inflation comes in hot", plain: "US prices rise faster than forecast, so rate cuts get pushed back.", shocks: [{ asset: "USD", pillar: "inflation", delta: 35 }, { asset: "USD", pillar: "monetary", delta: 15 }] },
  { id: "ecb-hawkish", title: "ECB turns hawkish", plain: "The European central bank signals higher rates.", shocks: [{ asset: "EUR", pillar: "monetary", delta: 40 }] },
  { id: "boj-hike", title: "Bank of Japan hikes", plain: "Japan raises interest rates, ending the ultra-low-rate era.", shocks: [{ asset: "JPY", pillar: "monetary", delta: 45 }] },
  { id: "boe-dovish", title: "Bank of England cuts", plain: "The UK central bank cuts rates.", shocks: [{ asset: "GBP", pillar: "monetary", delta: -40 }] },
  { id: "us-jobs-weak", title: "US jobs collapse", plain: "US jobs data comes in far weaker than expected.", shocks: [{ asset: "USD", pillar: "labour", delta: -40 }, { asset: "US500", pillar: "growth", delta: -25 }] },
  { id: "risk-off", title: "Global risk-off shock", plain: "Fear spikes: stocks fall, safe havens (USD, JPY, CHF) gain, risk currencies (AUD, NZD, CAD) fall.", shocks: [
    { asset: "US500", pillar: "risk", delta: -40 },
    { asset: "US100", pillar: "risk", delta: -40 },
    { asset: "US30", pillar: "risk", delta: -40 },
    { asset: "GER40", pillar: "risk", delta: -40 },
    { asset: "JPY", pillar: "external", delta: 30 },
    { asset: "CHF", pillar: "external", delta: 30 },
    { asset: "USD", pillar: "external", delta: 15 },
    { asset: "AUD", pillar: "external", delta: -30 },
    { asset: "NZD", pillar: "external", delta: -30 },
    { asset: "CAD", pillar: "external", delta: -20 }
  ] },
  { id: "china-slowdown", title: "China slowdown", plain: "Chinese factories and demand weaken sharply.", shocks: [{ asset: "AUD", pillar: "external", delta: -35 }, { asset: "NZD", pillar: "external", delta: -30 }, { asset: "XCU", pillar: "china", delta: -40 }] }
];
var r14 = (v) => Math.round(v * 10) / 10;
var clamp3 = (v) => Math.max(-100, Math.min(100, v));
function mirrorOf(a, p) {
  if (p.indicators.length) return null;
  if (p.id === "usd") return { ref: "USD", sign: -1 };
  if (p.id === "euro") return { ref: "EUR", sign: -1 };
  if (p.id === "pound") return { ref: "GBP", sign: -1 };
  if (p.id === "yen") return { ref: "JPY", sign: -1 };
  if (p.id === "macro") return { ref: String(a.meta?.macroAsset || "US500"), sign: 1 };
  return null;
}
function aggregate(pillars) {
  const scored = pillars.filter((p) => p.score !== null && p.coverage > 0);
  const eff = (p) => p.weight * (0.5 + 0.5 * Math.min(1, p.coverage));
  const W = scored.reduce((s, p) => s + eff(p), 0);
  return W > 0 ? r14(scored.reduce((s, p) => s + p.score * eff(p), 0) / W) : null;
}
var side = (b) => b.includes("BULL") ? "bullish" : b.includes("BEAR") ? "bearish" : "neutral";
function runScenario(snap2, shocks) {
  const base = new Map(snap2.assets.map((a) => [a.symbol, a]));
  const work = new Map(snap2.assets.map((a) => [a.symbol, { ...a, pillars: a.pillars.map((p) => ({ ...p })) }]));
  const applied = [];
  const skipped = [];
  const direct = /* @__PURE__ */ new Map();
  for (const s of shocks) {
    const a = work.get(s.asset);
    const p = a?.pillars.find((x) => x.id === s.pillar);
    if (!a || !p) {
      skipped.push({ ...s, reason: !a ? `${s.asset} is not scored` : `${s.asset} has no \u201C${s.pillar}\u201D pillar` });
      continue;
    }
    if (p.score === null) {
      skipped.push({ ...s, reason: `${a.name} \xB7 ${p.name} has no live data` });
      continue;
    }
    if (!Number.isFinite(s.delta)) {
      skipped.push({ ...s, reason: "shock size is not a number" });
      continue;
    }
    const before = p.score;
    p.score = r14(clamp3(before + s.delta));
    p.bullishPct = r14((p.score + 100) / 2);
    applied.push({ ...s, assetName: a.name, pillarName: p.name, before, after: p.score });
    direct.set(a.symbol, [...direct.get(a.symbol) || [], `${p.name} ${s.delta > 0 ? "+" : ""}${s.delta}`]);
  }
  const rescore = (a) => {
    if (a.score !== null) {
      const v = aggregate(a.pillars);
      if (v !== null) {
        a.score = v;
        a.bullishPct = r14((v + 100) / 2);
        a.bearishPct = r14(100 - a.bullishPct);
        a.bias = biasFromScore(v);
      }
    }
  };
  const via = /* @__PURE__ */ new Map();
  for (let pass = 0; pass < 4; pass++) {
    for (const a of work.values()) {
      let touched = false;
      for (const p of a.pillars) {
        const m = mirrorOf(a, p);
        const ref = m && work.get(m.ref);
        if (!m || !ref || ref.score === null) continue;
        const next = r14(clamp3(ref.score * m.sign));
        if (p.score !== next) {
          p.score = next;
          p.bullishPct = r14((next + 100) / 2);
          touched = true;
          if (Math.abs(next - (base.get(a.symbol)?.pillars.find((x) => x.id === p.id)?.score ?? next)) >= 0.5) via.set(a.symbol, [`${ref.name} ${m.sign < 0 ? "(inverse)" : ""}`.trim()]);
        }
      }
      if (touched || direct.has(a.symbol)) rescore(a);
    }
  }
  const assets = [];
  for (const a of work.values()) {
    const b = base.get(a.symbol);
    if (b.score === null || a.score === null) continue;
    const delta = r14(a.score - b.score);
    if (Math.abs(delta) < 0.1) continue;
    const bits = [...(direct.get(a.symbol) || []).map((d) => `shock: ${d}`), ...(via.get(a.symbol) || []).map((v) => `follows ${v}`)];
    assets.push({ symbol: a.symbol, name: a.name, assetClass: a.assetClass, before: b.score, after: a.score, delta, biasBefore: b.bias, biasAfter: a.bias, flipped: side(b.bias) !== side(a.bias), why: bits.join(" \xB7 ") || "knock-on effect" });
  }
  assets.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const was = new Map(buildPairs(base, null).map((p) => [p.symbol, p]));
  const pairs = [];
  for (const p of buildPairs(work, null)) {
    const b = was.get(p.symbol);
    if (!b || b.score === null || p.score === null) continue;
    const delta = r14(p.score - b.score);
    if (Math.abs(delta) < 0.1) continue;
    const ba = base.get(p.base)?.score, aa = work.get(p.base)?.score, bq = base.get(p.quote)?.score, aq = work.get(p.quote)?.score;
    const moved = (n, x, y) => x != null && y != null && Math.abs(y - x) >= 0.1 ? `${n} ${x > 0 ? "+" : ""}${x} \u2192 ${y > 0 ? "+" : ""}${y}` : "";
    pairs.push({ symbol: p.symbol, display: p.display, assetClass: p.assetClass, before: b.score, after: p.score, delta, biasBefore: b.bias, biasAfter: p.bias, flipped: side(b.bias) !== side(p.bias), sideBefore: side(b.bias), sideAfter: side(p.bias), why: [moved(p.base, ba, aa), moved(p.quote, bq, aq)].filter(Boolean).join(" \xB7 ") || "knock-on effect" });
  }
  pairs.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  return {
    applied,
    skipped,
    assets,
    pairs,
    flips: { toBullish: pairs.filter((p) => p.flipped && p.sideAfter === "bullish"), toBearish: pairs.filter((p) => p.flipped && p.sideAfter === "bearish") },
    method: "Today\u2019s real readings + your shock, re-scored with the live engine\u2019s own pillar weights. Not a forecast: the shock size is your assumption."
  };
}

// server/routes/macroRoutes.ts
var macroRouter = (0, import_express.Router)();
macroRouter.use(["/audit", "/diagnostics"], (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  const guard = req.app.locals.macroAdmin;
  if (typeof guard !== "function") return res.sendStatus(403);
  return guard(req, res, next);
});
function lite(a) {
  return {
    symbol: a.symbol,
    name: a.name,
    assetClass: a.assetClass,
    score: a.score,
    bullishPct: a.bullishPct,
    bearishPct: a.bearishPct,
    bias: a.bias,
    confidence: a.confidence,
    summary: a.summary,
    updatedAt: a.updatedAt,
    meta: a.meta,
    topDrivers: a.topDrivers.slice(0, 3),
    institutional: instSummary(a.symbol),
    pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, weight: p.weight, score: p.score, bullishPct: p.bullishPct, coverage: p.coverage }))
  };
}
function cotKey(symbol) {
  return COT_CODES[symbol] ? symbol : null;
}
function institutionalFor(symbol) {
  const key = cotKey(symbol);
  if (!key) return { available: false, reason: `There is no CFTC-regulated futures market for ${symbol}, so official institutional positioning is not published for it.` };
  const pos = getInstitutional(key);
  if (!pos) return { available: false, reason: "CFTC data is loading or temporarily unavailable \u2014 it fills in automatically." };
  return { available: true, ...pos };
}
function instSummary(symbol) {
  const key = cotKey(symbol);
  const pos = key ? getInstitutional(key) : null;
  if (!pos) return null;
  return { specNet: pos.speculators.net, specNetChange: pos.speculators.netChange, cotIndex52w: pos.speculators.cotIndex52w, longPct: pos.speculators.longPct, reportDate: pos.reportDate };
}
function warming(s) {
  return !s.sources.some((x) => x.id === "tradingview_calendar" && x.lastSuccess);
}
function overview(s) {
  return {
    ...s,
    sources: [],
    methodologyVersion: void 0,
    limited: s.sources.some((x) => !["ok", "retired", "not_configured"].includes(x.status)),
    curve: latestCurve(),
    assets: s.assets.map(lite),
    warming: warming(s)
  };
}
function cacheHeaders(res, s) {
  if (SERVERLESS2 && s && !warming(s)) res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=1800");
  else res.setHeader("Cache-Control", "no-store");
}
function fail(res, err) {
  console.warn("[Fundamentals] route error:", err?.message || err);
  if (!res.headersSent) res.status(503).json({ ok: false, error: "The fundamentals engine is temporarily unavailable. Retrying automatically." });
}
macroRouter.get("/overview", async (_req, res) => {
  try {
    const sentimentReady = SERVERLESS2 ? Promise.race([getSentiment().catch(() => null), new Promise((r) => setTimeout(() => r(null), 4e3))]) : null;
    const [s] = await Promise.all([getSnapshot(), sentimentReady]);
    cacheHeaders(res, s);
    res.json({ ok: true, data: overview(s) });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/universe", async (_req, res) => {
  try {
    const s = await getSnapshot();
    cacheHeaders(res, s);
    res.json({ ok: true, data: buildUniverseMap(s) });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/scenario/presets", async (_req, res) => {
  try {
    const s = await getSnapshot();
    cacheHeaders(res, s);
    const targets = s.assets.filter((a) => a.assetClass !== "STOCKS" && a.score !== null).map((a) => ({
      symbol: a.symbol,
      name: a.name,
      assetClass: a.assetClass,
      score: a.score,
      pillars: a.pillars.filter((p) => p.indicators.length && p.score !== null).map((p) => ({ id: p.id, name: p.name, score: p.score }))
    })).filter((a) => a.pillars.length);
    res.json({ ok: true, data: { presets: PRESETS, targets, generatedAt: s.generatedAt } });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.post("/scenario/run", async (req, res) => {
  try {
    const body = req.body || {};
    let shocks = [];
    let title = "Custom scenario";
    if (body.presetId) {
      const pr = PRESETS.find((p) => p.id === body.presetId);
      if (!pr) return res.status(400).json({ ok: false, error: "Unknown scenario" });
      shocks = pr.shocks;
      title = pr.title;
    } else if (Array.isArray(body.shocks)) {
      shocks = body.shocks.slice(0, 20).map((x) => ({ asset: String(x?.asset || "").toUpperCase().slice(0, 12), pillar: String(x?.pillar || "").slice(0, 24), delta: Math.max(-100, Math.min(100, Number(x?.delta))) }));
    }
    if (!shocks.length) return res.status(400).json({ ok: false, error: "Choose a scenario or add at least one shock" });
    const s = await getSnapshot();
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, data: { title, generatedAt: s.generatedAt, ...runScenario(s, shocks) } });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/asset/:symbol", async (req, res) => {
  try {
    const sym = fundamentalSymbol(String(req.params.symbol));
    let s = await getSnapshot();
    let a = s.assets.find((x) => x.symbol === sym);
    if (a && a.assetClass === "STOCKS" && STOCKS.some((t) => t.ticker === sym) && a.pillars.some((p) => p.id !== "macro" && p.score === null)) {
      s = await ensureStockLoaded(sym);
      a = s.assets.find((x) => x.symbol === sym) || a;
    }
    if (!a) return res.status(404).json({ ok: false, error: `Unknown asset ${sym}` });
    const mirrors = {};
    for (const p of a.pillars) {
      const ref = p.id === "usd" ? "USD" : p.id === "yen" ? "JPY" : p.id === "macro" ? String(a.meta?.macroAsset || "US500") : null;
      const m = ref ? s.assets.find((x) => x.symbol === ref) : null;
      if (ref && m) mirrors[ref] = m;
    }
    cacheHeaders(res, s);
    res.json({ ok: true, data: a, mirrors, institutional: institutionalFor(sym), generatedAt: s.generatedAt });
  } catch (err) {
    fail(res, err);
  }
});
function pickRow(a) {
  const m = a.meta || {};
  return {
    symbol: a.symbol,
    name: a.name,
    assetClass: a.assetClass,
    region: m.region ?? null,
    sector: m.sector ?? null,
    kind: m.kind ?? null,
    score: a.score,
    bullishPct: a.bullishPct,
    bearishPct: a.bearishPct,
    confidence: a.confidence,
    bias: a.bias,
    price: m.price ?? null,
    currency: m.currency ?? null,
    change1y: m.change1y ?? null,
    pe: m.pe ?? null,
    divYield: m.divYield ?? null,
    members: m.members ?? null,
    covered: m.covered ?? null,
    pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, score: p.score })),
    drivers: a.topDrivers.slice(0, 3).map((d) => ({ name: d.name, impact: d.impact }))
  };
}
function isVip(a) {
  if (a.assetClass !== "STOCKS" || a.score === null || a.score < 55 || a.confidence < 70) return false;
  const scored = a.pillars.filter((p) => p.score !== null && p.id !== "macro");
  if (scored.some((p) => p.score <= -15)) return false;
  const g = a.pillars.find((p) => p.id === "growth")?.score ?? null;
  const q = a.pillars.find((p) => p.id === "profitability")?.score ?? null;
  return g !== null && q !== null && g >= 20 && q >= 20;
}
macroRouter.get("/picks", async (_req, res) => {
  try {
    const s = await getSnapshot();
    const scored = s.assets.filter((a) => a.score !== null);
    const stocks = scored.filter((a) => a.assetClass === "STOCKS");
    const byScore = (x, y) => y.score - x.score;
    const regions = ["PK", "ASIA", "US", "EU", "GLOBAL"];
    const perRegion = {};
    for (const r of regions) {
      const list = stocks.filter((a) => a.meta?.region === r && a.confidence >= 40).sort(byScore);
      perRegion[r] = { bullish: list.filter((a) => a.score >= 10).slice(0, 12).map(pickRow), bearish: list.filter((a) => a.score <= -10).reverse().slice(0, 12).map(pickRow) };
    }
    const solid = stocks.filter((a) => a.confidence >= 50).sort(byScore);
    const idx = scored.filter((a) => a.assetClass === "INDICES").sort(byScore);
    const com = scored.filter((a) => a.assetClass === "COMMODITIES").sort(byScore);
    const fx = scored.filter((a) => a.assetClass === "FOREX").sort(byScore);
    const cry = scored.filter((a) => a.assetClass === "CRYPTO").sort(byScore);
    const meta2 = snapshotMeta();
    const have = new Set(s.assets.filter((a) => a.score !== null).map((a) => a.symbol));
    cacheHeaders(res, s);
    res.json({ ok: true, data: {
      generatedAt: s.generatedAt,
      dataAsOf: meta2?.generatedAt ?? null,
      tracked: UNIVERSE.length + STOCKS.length,
      scoredStocks: stocks.length,
      criteria: {
        vip: "Stocks only: score \u2265 +55, confidence \u2265 70%, Growth and Profitability pillars both \u2265 +20, and no scored pillar at or below \u221215.",
        strong: "Score \u2265 +60 (Strong Bullish) or \u2264 \u221260 (Strong Bearish) with confidence \u2265 50%."
      },
      vip: solid.filter(isVip).slice(0, 15).map(pickRow),
      strongBullish: solid.filter((a) => a.score >= 60).slice(0, 25).map(pickRow),
      strongBearish: [...solid].reverse().filter((a) => a.score <= -60).slice(0, 25).map(pickRow),
      regions: perRegion,
      indices: { bullish: idx.filter((a) => a.score >= 10).slice(0, 10).map(pickRow), bearish: [...idx].reverse().filter((a) => a.score <= -10).slice(0, 10).map(pickRow) },
      commodities: { bullish: com.filter((a) => a.score >= 10).map(pickRow), bearish: [...com].reverse().filter((a) => a.score <= -10).map(pickRow), all: com.map(pickRow) },
      forex: { all: fx.map(pickRow) },
      crypto: { all: cry.map(pickRow) },
      noFreeData: UNIVERSE.filter((u) => !have.has(u.s)).map((u) => ({ symbol: u.s, name: u.name, region: u.region, url: issuerLink(u.s) ?? (u.region === "PK" ? `https://dps.psx.com.pk/company/${u.s}` : `https://finance.yahoo.com/quote/${encodeURIComponent(u.y)}`) }))
    } });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/pair/:symbol", async (req, res) => {
  try {
    const s = await getSnapshot();
    const sym = fundamentalSymbol(String(req.params.symbol));
    const p = s.pairs.find((x) => x.symbol === sym);
    if (!p) return res.status(404).json({ ok: false, error: `Unknown pair ${sym}` });
    const base = s.assets.find((x) => x.symbol === p.base) || null;
    const quote = s.assets.find((x) => x.symbol === p.quote) || null;
    cacheHeaders(res, s);
    const sent = await Promise.race([getSentiment().catch(() => null), new Promise((r) => setTimeout(() => r(null), 6e3))]);
    const sentiment = sent ? { pair: sentimentFor(sent, p.symbol), base: sent.currencies.find((c) => c.currency === p.base) || null, quote: sent.currencies.find((c) => c.currency === p.quote) || null, updatedAt: sent.updatedAt } : null;
    res.json({ ok: true, data: p, base, quote, institutional: { base: institutionalFor(p.base), quote: institutionalFor(p.quote) }, sentiment, generatedAt: s.generatedAt });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/brief/:symbol", async (req, res) => {
  try {
    const sym = fundamentalSymbol(String(req.params.symbol));
    let s = await getSnapshot();
    const pair = s.pairs.find((x) => x.symbol === sym);
    if (pair) {
      cacheHeaders(res, s);
      return res.json({ ok: true, data: pairBrief(pair, s.assets.find((x) => x.symbol === pair.base), s.assets.find((x) => x.symbol === pair.quote), s) });
    }
    let a = s.assets.find((x) => x.symbol === sym);
    if (a && a.assetClass === "STOCKS" && STOCKS.some((t) => t.ticker === sym) && a.pillars.some((p) => p.id !== "macro" && p.score === null)) {
      s = await ensureStockLoaded(sym);
      a = s.assets.find((x) => x.symbol === sym) || a;
    }
    if (!a) return res.status(404).json({ ok: false, error: `Unknown symbol ${sym}` });
    cacheHeaders(res, s);
    res.json({ ok: true, data: assetBrief(a, s) });
  } catch (err) {
    fail(res, err);
  }
});
async function outlookHandler(symbol, res) {
  const s = await getSnapshot();
  const data2 = buildOutlook(s, fundamentalSymbol(symbol));
  if (!data2) return res.status(404).json({ ok: false, error: `Unknown symbol ${symbol}` });
  const gs = gexSymbolFor(SYMBOLS, data2.symbol);
  if (gs) {
    try {
      const g = await Promise.race([gexFor(gs), new Promise((_, rej) => setTimeout(() => rej(new Error("gex timeout")), 650))]);
      data2.overlay = gexOverlay(g, data2.display);
    } catch {
      data2.overlay = [{ tone: "neutral", en: "Gamma exposure (GEX) is temporarily unavailable for this market \u2014 nothing is shown rather than made-up numbers.", ur: "\u0627\u0633 \u0645\u0627\u0631\u06A9\u06CC\u0679 \u06A9\u06D2 \u0644\u06CC\u06D2 \u06AF\u06CC\u0645\u0627 \u0627\u06CC\u06A9\u0633\u067E\u0648\u0698\u0631 (GEX) \u0639\u0627\u0631\u0636\u06CC \u0637\u0648\u0631 \u067E\u0631 \u062F\u0633\u062A\u06CC\u0627\u0628 \u0646\u06C1\u06CC\u06BA \u2014 \u0645\u0646 \u06AF\u06BE\u0691\u062A \u0646\u0645\u0628\u0631 \u062F\u06A9\u06BE\u0627\u0646\u06D2 \u06A9\u06D2 \u0628\u062C\u0627\u0626\u06D2 \u06A9\u0686\u06BE \u0646\u06C1\u06CC\u06BA \u062F\u06A9\u06BE\u0627\u06CC\u0627 \u062C\u0627\u062A\u0627\u06D4" }];
    }
  }
  cacheHeaders(res, s);
  res.json({ ok: true, data: data2 });
}
macroRouter.get("/outlook/:symbol", async (req, res) => {
  try {
    await outlookHandler(String(req.params.symbol), res);
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/gold-outlook", async (_req, res) => {
  try {
    await outlookHandler("XAUUSD", res);
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/sentiment", async (_req, res) => {
  try {
    const data2 = await getSentiment();
    res.setHeader("Cache-Control", SERVERLESS2 ? "public, s-maxage=60, stale-while-revalidate=1800" : "no-store");
    res.json({ ok: true, data: data2 });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/rankings", async (_req, res) => {
  try {
    const s = await getSnapshot();
    const bySym = new Map(s.assets.map((a) => [a.symbol, a]));
    const rows = s.pairs.map((p) => {
      let lt;
      let basis;
      if (p.assetClass === "FOREX") {
        const b = longTermScore(bySym.get(p.base)), q = longTermScore(bySym.get(p.quote));
        lt = b.score !== null && q.score !== null ? Math.round((b.score - q.score) / 2 * 10) / 10 : null;
        basis = Array.from(/* @__PURE__ */ new Set([...b.pillars, ...q.pillars]));
      } else {
        const a = longTermScore(bySym.get(p.base));
        lt = a.score;
        basis = a.pillars;
      }
      return { symbol: p.symbol, display: p.display, assetClass: p.assetClass, base: p.base, quote: p.quote, shortTerm: p.score, longTerm: lt, confidence: p.confidence, basis };
    });
    const ok = (k) => rows.filter((r) => r[k] !== null && r.confidence >= 25);
    const top = (k, dir) => ok(k).filter((r) => r[k] * dir > 0).sort((a, b) => (b[k] - a[k]) * dir).slice(0, 12);
    const empty = !top("longTerm", 1).length && !top("longTerm", -1).length && !top("shortTerm", 1).length && !top("shortTerm", -1).length;
    if (empty) res.setHeader("Cache-Control", "no-store");
    else cacheHeaders(res, s);
    res.json({ ok: true, data: {
      warming: empty || warming(s),
      longTerm: { bullish: top("longTerm", 1), bearish: top("longTerm", -1) },
      shortTerm: { bullish: top("shortTerm", 1), bearish: top("shortTerm", -1) },
      // Every scored pair (for watchlists: any pair the user adds shows its fundamentals).
      all: rows.filter((r) => r.longTerm !== null || r.shortTerm !== null).map((r) => ({ symbol: r.symbol, display: r.display, longTerm: r.longTerm, shortTerm: r.shortTerm, confidence: r.confidence })),
      tradeDesk: fundamentalUniverse(s),
      method: "Long-term = weighted structural pillars only (monetary policy, inflation, labour, growth, real rates, supply/demand, institutional COT positioning); risk mood, crowd sentiment and derivatives excluded. Pair = (base \u2212 quote) / 2. Short-term = full live score.",
      generatedAt: s.generatedAt
    } });
  } catch (err) {
    fail(res, err);
  }
});
var lastForce = 0;
macroRouter.post("/refresh", async (_req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const now = Date.now();
    if (now - lastForce < 6e4) {
      const s2 = await getSnapshot();
      return res.json({ ok: true, throttled: true, data: overview(s2) });
    }
    lastForce = now;
    const run = refreshAndCompute(true);
    run.catch(() => void 0);
    const s = await Promise.race([run, new Promise((r) => setTimeout(() => getSnapshot(Infinity).then(r), SERVERLESS2 ? 8e3 : 2500))]);
    res.json({ ok: true, data: overview(s) });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/audit", async (_req, res) => {
  try {
    const s = await getSnapshot();
    res.setHeader("Cache-Control", "no-store");
    const rows = s.assets.map((a) => {
      const inds = a.pillars.flatMap((p) => (p.indicators || []).map((i) => ({ pillar: p.id, ...i })));
      const count = (st) => inds.filter((i) => i.status === st).length;
      return {
        symbol: a.symbol,
        name: a.name,
        assetClass: a.assetClass,
        score: a.score,
        bias: a.bias,
        confidence: a.confidence,
        indicators: inds.length,
        live: count("live"),
        stale: count("stale"),
        missing: count("missing"),
        gaps: inds.filter((i) => i.status !== "live").map((i) => ({ pillar: i.pillar, name: i.name, status: i.status, observedAt: i.observation?.releasedAt ?? null })),
        pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, weight: p.weight, coverage: p.coverage, score: p.score }))
      };
    });
    const ccys = rows.filter((r) => r.assetClass === "FOREX");
    const names = Array.from(new Set(s.assets.filter((a) => a.assetClass === "FOREX").flatMap((a) => a.pillars.flatMap((p) => (p.indicators || []).map((i) => i.name)))));
    const parity = names.map((n) => ({
      indicator: n,
      byCurrency: Object.fromEntries(s.assets.filter((a) => a.assetClass === "FOREX").map((a) => {
        const hit = a.pillars.flatMap((p) => p.indicators || []).find((i) => i.name === n);
        return [a.symbol, hit ? hit.status : "n/a"];
      }))
    }));
    res.json({ ok: true, generatedAt: s.generatedAt, assets: rows, currencyParity: parity, currencyCount: ccys.length });
  } catch (err) {
    fail(res, err);
  }
});
macroRouter.get("/diagnostics", async (_req, res) => {
  try {
    const s = await getSnapshot();
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, methodologyVersion: s.methodologyVersion, serverless: SERVERLESS2, warming: warming(s), sources: s.sources, unmatchedCalendarTitles: unmatchedCalendarTitles(), generatedAt: s.generatedAt });
  } catch (err) {
    fail(res, err);
  }
});

// server/routes/historyRoutes.ts
var import_express2 = require("express");

// server/history/archive.ts
var import_node_stream = require("node:stream");
var import_node_zlib = require("node:zlib");
init_historyService();

// server/runtimeMemory.ts
var import_node_fs2 = require("node:fs");
var import_node_os = require("node:os");
var MIB = 1024 * 1024;
var files = [
  ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"],
  ["/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes"]
];
function containerMemory() {
  for (const [limitFile, usageFile] of files) {
    try {
      const limit2 = Number((0, import_node_fs2.readFileSync)(limitFile, "utf8"));
      const used = Number((0, import_node_fs2.readFileSync)(usageFile, "utf8"));
      if (limit2 > 0 && limit2 < 2 ** 50 && Number.isFinite(used)) {
        return { limit: limit2 / MIB, free: Math.max(0, limit2 - used) / MIB };
      }
    } catch {
    }
  }
  const limit = process.constrainedMemory?.();
  if (limit > 0) {
    const free = process.availableMemory?.() ?? limit - process.memoryUsage.rss();
    return { limit: Math.min(limit, (0, import_node_os.totalmem)()) / MIB, free: Math.max(0, free) / MIB };
  }
  return null;
}
var smallContainer = () => (containerMemory()?.limit ?? Infinity) <= 768;

// server/history/archive.ts
var REPO = process.env.HISTORY_ARCHIVE_REPO || "whbzafar/prime-pip-command-center-level";
var MIN = 6e4;
var TF_MS2 = { m1: MIN, m5: 5 * MIN, m15: 15 * MIN, m30: 30 * MIN, h1: 60 * MIN, h4: 240 * MIN, d1: 1440 * MIN, w1: 7 * 1440 * MIN, mn1: 30 * 1440 * MIN };
var fileCache = /* @__PURE__ */ new Map();
var loadingFiles = /* @__PURE__ */ new Map();
function cget(k) {
  const v = fileCache.get(k);
  if (!v || Date.now() - v.at > v.ttl) return void 0;
  fileCache.delete(k);
  fileCache.set(k, v);
  return v.data;
}
var sizeOf = (d) => Array.isArray(d) ? d.length : 1;
function cset(k, data2, ttl) {
  const maxCandles = smallContainer() ? 12e4 : 6e5;
  if (sizeOf(data2) > maxCandles) return;
  fileCache.set(k, { at: Date.now(), ttl, data: data2 });
  let total = 0;
  for (const v of fileCache.values()) total += sizeOf(v.data);
  while (fileCache.size > 60 || total > maxCandles) {
    const oldest = fileCache.keys().next().value;
    total -= sizeOf(fileCache.get(oldest)?.data);
    fileCache.delete(oldest);
  }
}
async function fetchAsset(ticker, name) {
  const url = `https://github.com/${REPO}/releases/download/hist-${encodeURIComponent(ticker)}/${name}`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, redirect: "follow", signal: AbortSignal.timeout(12e3) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`archive ${name}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function getManifest(ticker) {
  const k = `man|${ticker}`;
  const hit = cget(k);
  if (hit !== void 0) return hit;
  let m = null;
  for (let attempt = 0; attempt < 2 && !m; attempt++) {
    try {
      const buf = await fetchAsset(ticker, "manifest.json");
      m = buf ? JSON.parse(buf.toString("utf8")) : null;
      if (!buf) break;
    } catch {
      m = null;
    }
  }
  if (m) {
    try {
      const hist = await fetchAsset(ticker, "hist_m1.json");
      const hj = hist ? JSON.parse(hist.toString("utf8")) : null;
      const hm = hj?.months || [];
      if (hm.length) m.m1Months = Array.from(/* @__PURE__ */ new Set([...m.m1Months || [], ...hm])).sort();
      m.m1YearOf = {};
      for (const [y, ms] of Object.entries(hj?.years || {})) for (const mm of ms) m.m1YearOf[mm] = y;
    } catch {
    }
  }
  cset(k, m, m ? 10 * MIN : 2e4);
  return m;
}
async function parseCsv(buf, month) {
  const from = month ? Date.parse(month + "-01T00:00:00Z") : -Infinity;
  const monthStart = new Date(from);
  const until2 = month ? Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1) : Infinity;
  const out = [];
  const addLine = (line) => {
    const firstComma = line.indexOf(",");
    if (firstComma < 0) return;
    const timestamp = Number(line.slice(0, firstComma)) * 1e3;
    if (!Number.isFinite(timestamp) || timestamp < from || timestamp >= until2) return;
    const [open, high, low, close, volume = 0] = line.slice(firstComma + 1).split(",").map(Number);
    if (!(open > 0 && high >= low) || close === void 0) return;
    if (volume === 0 && open === high && high === low && low === close) return;
    out.push({ timestamp, open, high, low, close, volume });
  };
  let remainder = "";
  for await (const chunk of import_node_stream.Readable.from([buf]).pipe((0, import_node_zlib.createGunzip)()).setEncoding("utf8")) {
    const text = remainder + chunk;
    let start = 0;
    let end2;
    while ((end2 = text.indexOf("\n", start)) !== -1) {
      addLine(text.slice(start, end2));
      start = end2 + 1;
    }
    remainder = text.slice(start);
  }
  if (remainder) addLine(remainder);
  return out;
}
async function loadFile(ticker, name, recent, month) {
  const k = `f|${ticker}|${name}|${month ?? ""}`;
  const hit = cget(k);
  if (hit !== void 0) return hit;
  const pending2 = loadingFiles.get(k);
  if (pending2) return pending2;
  const load = (async () => {
    const buf = await fetchAsset(ticker, name);
    const rows = buf ? await parseCsv(buf, month) : [];
    cset(k, rows, recent ? 10 * MIN : 24 * 60 * MIN);
    return rows;
  })().finally(() => loadingFiles.delete(k));
  loadingFiles.set(k, load);
  return load;
}
function bucket(rows, ms) {
  const out = [];
  for (const c of rows) {
    const b = c.timestamp - c.timestamp % ms;
    const last2 = out[out.length - 1];
    if (last2 && last2.timestamp === b) {
      last2.high = Math.max(last2.high, c.high);
      last2.low = Math.min(last2.low, c.low);
      last2.close = c.close;
      last2.volume += c.volume;
    } else out.push({ ...c, timestamp: b });
  }
  return out;
}
function shape(rows, tf) {
  if (tf === "w1" || tf === "mn1") return aggregate2(rows, tf);
  if (tf === "m1" || tf === "h1" || tf === "d1") return rows;
  return bucket(rows, TF_MS2[tf]);
}
var ym = (ts) => {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
async function archiveBefore(ticker, tf, before, count, fillRecent, budgetMs = 8e3) {
  const man = await getManifest(ticker);
  if (!man) return null;
  const started = Date.now();
  const family = tf === "m1" || tf === "m5" || tf === "m15" || tf === "m30" ? "m1" : tf === "h1" || tf === "h4" ? "h1" : "d1";
  let acc = [];
  let reachedStart = false;
  if (family === "d1") {
    if (man.d1Years?.length) {
      const years = man.d1Years.filter((y) => y <= new Date(before - 1).getUTCFullYear()).sort((a, b) => a - b);
      const parts = await Promise.all(years.map((y) => loadFile(ticker, `d1_${y}.csv.gz`, true)));
      acc = parts.flat().filter((c) => c.timestamp < before);
    } else {
      acc = (await loadFile(ticker, "d1.csv.gz", true)).filter((c) => c.timestamp < before);
    }
    reachedStart = true;
  } else {
    const keys = family === "m1" ? [...man.m1Months].sort().reverse().filter((k) => k <= ym(before - 1)) : [...man.h1Years].sort((a, b) => b - a).filter((y) => y <= new Date(before - 1).getUTCFullYear()).map(String);
    let i = 0;
    for (; i < keys.length; i++) {
      const yearFile = family === "m1" ? man.m1YearOf?.[keys[i]] : void 0;
      let rows;
      if (yearFile) {
        rows = await loadFile(ticker, `m1y_${yearFile}.csv.gz`, false, keys[i]);
        if (!rows.length) rows = await loadFile(ticker, `m1_${keys[i]}.csv.gz`, true);
      } else rows = await loadFile(ticker, `${family}_${keys[i]}.csv.gz`, true);
      acc = rows.filter((c) => c.timestamp < before).concat(acc);
      if (shape(acc, tf).length >= count) break;
      if (Date.now() - started > budgetMs) break;
    }
    reachedStart = i >= keys.length && (family === "h1" || man.m1Complete);
  }
  let live = 0;
  const lastArchived = acc.length ? acc[acc.length - 1].timestamp : 0;
  const now = Date.now();
  if (fillRecent && lastArchived && before > now - 5 * 864e5) {
    try {
      const nativeMs = TF_MS2[family];
      const all = (await fillRecent(family, lastArchived, Math.min(before, now + MIN))).map((c) => ({ ...c, timestamp: family === "d1" ? Math.floor((c.timestamp + 6 * 36e5) / 864e5) * 864e5 : c.timestamp - c.timestamp % nativeMs }));
      let fresh = all.filter((c) => c.timestamp > lastArchived && c.timestamp < before);
      const archLast = acc[acc.length - 1];
      const ov = all.find((c) => c.timestamp === lastArchived) || all.filter((c) => c.timestamp <= lastArchived).pop();
      if (archLast && ov && fresh.length && Math.abs(ov.close - archLast.close) / archLast.close > 15e-4) {
        if (Math.abs(ov.close - archLast.close) / archLast.close < 0.02) {
          const off = archLast.close - ov.close;
          fresh = fresh.map((c) => ({ ...c, open: c.open + off, high: c.high + off, low: c.low + off, close: c.close + off }));
        } else fresh = [];
      }
      const merged = bucket(fresh, nativeMs);
      live = merged.length;
      acc = acc.concat(merged);
    } catch {
    }
  }
  const candles = shape(acc, tf);
  return { candles: candles.slice(-count), reachedStart: reachedStart && candles.length <= count, live };
}

// server/history/forexcom.ts
var API = () => (process.env.FOREXCOM_API || "https://ciapi.cityindex.com/TradingAPI").replace(/\/$/, "");
var forexcomConfigured = () => Boolean(process.env.FOREXCOM_USERNAME && process.env.FOREXCOM_PASSWORD && process.env.FOREXCOM_APPKEY);
var session = null;
var lastError = null;
var lastOkAt = 0;
var marketIds = /* @__PURE__ */ new Map();
async function login() {
  if (session && Date.now() - session.at < 50 * 6e4) return session.id;
  const r = await fetch(`${API()}/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ UserName: process.env.FOREXCOM_USERNAME, Password: process.env.FOREXCOM_PASSWORD, AppKey: process.env.FOREXCOM_APPKEY, AppVersion: "1", AppComments: "PrimePipFX" }),
    signal: AbortSignal.timeout(8e3)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.Session) throw new Error(`login failed (${j.ErrorMessage || j.Message || `HTTP ${r.status}`})`);
  session = { id: j.Session, at: Date.now() };
  return j.Session;
}
async function api(path5) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = await login();
    const r = await fetch(`${API()}${path5}`, { headers: { Session: s, UserName: String(process.env.FOREXCOM_USERNAME) }, signal: AbortSignal.timeout(9e3) });
    if (r.status === 401 && attempt === 0) {
      session = null;
      continue;
    }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.ErrorMessage || `HTTP ${r.status}`);
    return j;
  }
}
var COMMODITY = {
  xauusd: ["Spot Gold", "Gold"],
  xagusd: ["Spot Silver", "Silver"],
  lightcmdusd: ["US Crude Oil", "US Crude", "WTI"],
  brentcmdusd: ["UK Crude Oil", "UK Crude", "Brent"],
  gascmdusd: ["Natural Gas"],
  coppercmdusd: ["Copper"],
  xptusd: ["Spot Platinum", "Platinum"],
  xpdusd: ["Spot Palladium", "Palladium"]
};
function forexcomQueries(dukaId) {
  const id = dukaId.toLowerCase();
  if (COMMODITY[id]) return COMMODITY[id];
  if (/^[a-z]{6}$/.test(id)) return [`${id.slice(0, 3).toUpperCase()}/${id.slice(3).toUpperCase()}`];
  return null;
}
async function marketId(dukaId) {
  if (marketIds.has(dukaId)) return marketIds.get(dukaId);
  const qs = forexcomQueries(dukaId) || [];
  for (const q of qs) {
    const j = await api(`/market/fullsearchwithtags?query=${encodeURIComponent(q)}&maxResults=20`);
    const list = j?.MarketInformation || j?.Markets || [];
    const norm = (s) => String(s || "").toUpperCase();
    const pick = list.find((m) => norm(m.Name) === norm(q)) || list.find((m) => norm(m.Name).startsWith(norm(q)) && !/FUTURE|\d{2}\b/i.test(m.Name)) || list.find((m) => norm(m.Name).includes(norm(q)));
    if (pick?.MarketId) {
      marketIds.set(dukaId, Number(pick.MarketId));
      return Number(pick.MarketId);
    }
  }
  marketIds.set(dukaId, null);
  return null;
}
var TF_MAP = {
  m1: { interval: "MINUTE", span: 1 },
  m5: { interval: "MINUTE", span: 5 },
  m15: { interval: "MINUTE", span: 15 },
  m30: { interval: "MINUTE", span: 30 },
  h1: { interval: "HOUR", span: 1 },
  h4: { interval: "HOUR", span: 4 },
  d1: { interval: "DAY", span: 1 },
  w1: { interval: "WEEK", span: 1 },
  mn1: { interval: "DAY", span: 1, agg: "mn1" }
};
var parseCiDate = (v) => {
  const m = /Date\((-?\d+)/.exec(String(v));
  return m ? Number(m[1]) : Date.parse(String(v));
};
async function forexcomBefore(dukaId, tf, before, count) {
  if (!forexcomConfigured() || !forexcomQueries(dukaId)) return null;
  try {
    const id = await marketId(dukaId);
    if (!id) return null;
    const t = TF_MAP[tf];
    const n = Math.min(4e3, t.agg ? count * 23 : count);
    const j = await api(`/market/${id}/barhistorybefore?interval=${t.interval}&span=${t.span}&maxResults=${n}&toTimestampUTC=${Math.floor(before / 1e3)}&priceType=MID`);
    let candles = (j?.PriceBars || []).map((b) => ({ timestamp: parseCiDate(b.BarDate), open: +b.Open, high: +b.High, low: +b.Low, close: +b.Close, volume: 0 })).filter((c) => Number.isFinite(c.timestamp) && c.timestamp < before && Number.isFinite(c.close)).sort((a, b) => a.timestamp - b.timestamp);
    if (before >= Date.now() - 6e4 && j?.PartialPriceBar) {
      const b = j.PartialPriceBar;
      const ts = parseCiDate(b.BarDate);
      if (Number.isFinite(ts) && (!candles.length || ts > candles[candles.length - 1].timestamp)) candles.push({ timestamp: ts, open: +b.Open, high: +b.High, low: +b.Low, close: +b.Close, volume: 0 });
    }
    if (t.agg) {
      const { aggregate: aggregate3 } = await Promise.resolve().then(() => (init_historyService(), historyService_exports));
      candles = aggregate3(candles, t.agg);
    }
    if (!candles.length) return null;
    lastOkAt = Date.now();
    lastError = null;
    return { candles: candles.slice(-count), reachedStart: candles.length < Math.min(count, n) * 0.5 };
  } catch (err) {
    lastError = String(err?.message || err);
    return null;
  }
}
var forexcomStatus = () => ({ configured: forexcomConfigured(), lastOkAt: lastOkAt || null, lastError, markets: Object.fromEntries(marketIds) });

// server/history/oanda.ts
var oandaConfigured = () => Boolean(process.env.OANDA_TOKEN);
var HOST = () => process.env.OANDA_ENV === "live" ? "https://api-fxtrade.oanda.com" : "https://api-fxpractice.oanda.com";
var lastError2 = null;
var lastOkAt2 = 0;
var COMMODITY2 = {
  xauusd: "XAU_USD",
  xagusd: "XAG_USD",
  xptusd: "XPT_USD",
  xpdusd: "XPD_USD",
  lightcmdusd: "WTICO_USD",
  brentcmdusd: "BCO_USD",
  gascmdusd: "NATGAS_USD",
  coppercmdusd: "XCU_USD"
};
function oandaInstrument(dukaId) {
  const id = dukaId.toLowerCase();
  if (COMMODITY2[id]) return COMMODITY2[id];
  if (/^[a-z]{6}$/.test(id)) return `${id.slice(0, 3).toUpperCase()}_${id.slice(3).toUpperCase()}`;
  return null;
}
var GRAN = { m1: "M1", m5: "M5", m15: "M15", m30: "M30", h1: "H1", h4: "H4", d1: "D", w1: "W", mn1: "M" };
async function oandaBefore(dukaId, tf, before, count) {
  const inst = oandaInstrument(dukaId);
  if (!oandaConfigured() || !inst) return null;
  try {
    const live = before >= Date.now() - 6e4;
    const n = Math.min(5e3, Math.max(1, count));
    const q = `granularity=${GRAN[tf]}&count=${n}&price=M&alignmentTimezone=UTC&dailyAlignment=0&weeklyAlignment=Monday${live ? "" : `&to=${encodeURIComponent(new Date(before).toISOString())}`}`;
    const r = await fetch(`${HOST()}/v3/instruments/${inst}/candles?${q}`, { headers: { Authorization: `Bearer ${process.env.OANDA_TOKEN}`, "Accept-Datetime-Format": "UNIX" }, signal: AbortSignal.timeout(9e3) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.errorMessage || `HTTP ${r.status}`);
    const candles = (j?.candles || []).map((c) => ({ timestamp: Math.round(Number(c.time) * 1e3), open: +c.mid.o, high: +c.mid.h, low: +c.mid.l, close: +c.mid.c, volume: Number(c.volume) || 0 })).filter((c) => Number.isFinite(c.timestamp) && c.timestamp < before + (live ? 864e5 : 0) && Number.isFinite(c.close));
    if (!candles.length) return null;
    lastOkAt2 = Date.now();
    lastError2 = null;
    return { candles, reachedStart: candles.length < n * 0.5 };
  } catch (err) {
    lastError2 = String(err?.message || err);
    return null;
  }
}
var oandaStatus = () => ({ configured: oandaConfigured(), env: process.env.OANDA_ENV === "live" ? "live" : "practice", lastOkAt: lastOkAt2 || null, lastError: lastError2 });

// server/routes/historyRoutes.ts
init_historyService();
var historyRouter = (0, import_express2.Router)();
var CANDLE_MEM = /* @__PURE__ */ new Map();
var CANDLE_RUNNING = /* @__PURE__ */ new Map();
historyRouter.use("/candles", (req, res, next) => {
  if (req.method !== "GET") return next();
  const q = req.query;
  const before = Number(q.before) || Date.now();
  const live = before >= Date.now() && before <= Date.now() + 65e3 || !q.before;
  const b = live ? "latest" : before;
  const key = JSON.stringify([q.src, q.id, q.tf, q.count, q.alt, q.arch, q.feed, b]);
  const hit = CANDLE_MEM.get(key);
  if (hit && Date.now() - hit.t < hit.ttl) return res.json(hit.body);
  const pending2 = CANDLE_RUNNING.get(key);
  if (pending2) {
    void pending2.then((result) => {
      if (res.destroyed) return;
      if (!result) return next();
      if (result.cache) res.setHeader("Cache-Control", result.cache);
      res.status(result.status).json(result.body);
    });
    return;
  }
  let finish2;
  const job = new Promise((resolve) => {
    finish2 = resolve;
  });
  CANDLE_RUNNING.set(key, job);
  const settle = (value) => {
    if (CANDLE_RUNNING.get(key) === job) CANDLE_RUNNING.delete(key);
    finish2(value);
  };
  res.once("close", () => settle(null));
  const origJson = res.json.bind(res);
  res.json = ((body) => {
    if (body && body.ok && Array.isArray(body.candles) && body.candles.length) {
      if (CANDLE_MEM.size > 300) CANDLE_MEM.delete(CANDLE_MEM.keys().next().value);
      CANDLE_MEM.set(key, { t: Date.now(), ttl: live || before > Date.now() - 3 * 864e5 ? 5e3 : 6e5, body });
    }
    settle({ body, status: res.statusCode, cache: res.getHeader("Cache-Control") });
    return origJson(body);
  });
  next();
});
function withDeadline2(p, ms, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => {
    t = setTimeout(() => rej(new Error(`${what} timed out`)), ms);
  })]).finally(() => clearTimeout(t));
}
historyRouter.get("/candles", async (req, res) => {
  const src = String(req.query.src || "");
  const id = String(req.query.id || "").trim();
  const tf = String(req.query.tf || "");
  const before = Number(req.query.before) || Date.now();
  const count = Math.min(5e3, Math.max(1, Number(req.query.count) || 500));
  if (!id || !TF_LIST.includes(tf) || src !== "duka" && src !== "yahoo") {
    return res.status(400).json({ ok: false, error: "Required: src=duka|yahoo, id, tf (m1,m5,m15,m30,h1,h4,d1,w1,mn1)" });
  }
  const alt = String(req.query.alt || "").trim();
  const arch = String(req.query.arch || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  try {
    let r = { candles: [], reachedStart: false };
    let used = src;
    let primaryError = null;
    if (src === "duka" && req.query.feed !== "duka") {
      let fxSrc = "forexcom";
      let fx = await forexcomBefore(id, tf, before, count);
      if (!fx?.candles.length) {
        fx = await oandaBefore(id, tf, before, count);
        fxSrc = "oanda";
      }
      if (fx && fx.candles.length) {
        res.setHeader("Cache-Control", before < Date.now() - 3 * 864e5 ? "public, max-age=3600, s-maxage=86400" : "public, max-age=5, s-maxage=10, stale-while-revalidate=30");
        return res.json({ ok: true, src: fxSrc, id, tf, candles: fx.candles, reachedStart: fx.reachedStart, fallback: false });
      }
    }
    const edge = before >= Date.now() - 5e3 && count >= 100 && src === "duka";
    const direct = () => dukaBefore(id.toLowerCase(), tf, before, count, edge ? 4500 : 7e3);
    const backup = () => withDeadline2(yahooAny(alt, tf, before, count), 1e4, "Yahoo");
    const fastPrimary = edge && arch ? direct() : null;
    const fastBackup = edge && alt ? backup() : null;
    fastPrimary?.catch(() => {
    });
    fastBackup?.catch(() => {
    });
    let archive;
    if (src === "duka" && arch) {
      try {
        archive = archiveBefore(arch, tf, before, count, async (native, after, until2) => {
          const n = Math.min(5e3, Math.ceil((until2 - after) / { m1: 6e4, h1: 36e5, d1: 864e5 }[native]) + 5);
          const [d, y] = await Promise.all([
            dukaBefore(id.toLowerCase(), native, until2, n, edge ? 3e3 : 6e3).then((r3) => r3.candles).catch(() => []),
            alt ? yahooAny(alt, native, until2, n).then((r3) => r3.candles).catch(() => []) : Promise.resolve([])
          ]);
          if (!d.length) return y;
          const last2 = d[d.length - 1];
          const tailY = y.filter((c) => c.timestamp > last2.timestamp);
          const ref = y.filter((c) => c.timestamp <= last2.timestamp).pop();
          const same = ref && Math.abs(ref.close - last2.close) / last2.close < 15e-4;
          if (same) return d.concat(tailY);
          if (ref && tailY.length && Math.abs(ref.close - last2.close) / last2.close < 0.02) {
            const off = last2.close - ref.close;
            return d.concat(tailY.map((c) => ({ ...c, open: c.open + off, high: c.high + off, low: c.low + off, close: c.close + off })));
          }
          return d;
        });
        const a = await withDeadline2(archive, edge ? 4e3 : 9e3, "Archive");
        if (a && a.candles.length) {
          const historicA = before < Date.now() - 3 * 864e5;
          res.setHeader("Cache-Control", historicA ? "public, max-age=86400, s-maxage=604800" : "public, max-age=5, s-maxage=10, stale-while-revalidate=30");
          return res.json({ ok: true, src: "archive", id, tf, candles: a.candles, reachedStart: a.reachedStart, live: a.live, fallback: false });
        }
      } catch (err) {
        primaryError = `Archive: ${err?.message || err}`;
      }
    }
    try {
      r = src === "duka" ? await (fastPrimary ?? direct()) : await yahooBefore(id, tf, before, count);
    } catch (err) {
      primaryError = `${src === "duka" ? "Dukascopy" : "Yahoo"}: ${err?.message || err}`;
      r = { candles: [], reachedStart: false };
    }
    if ((primaryError || !r.candles.length && !r.reachedStart) && alt && src === "duka") {
      try {
        r = await (fastBackup ?? backup());
        used = "yahoo";
      } catch (err) {
        primaryError = [primaryError, err?.message].filter(Boolean).join(" / ");
      }
    }
    if (!r.candles.length && archive && edge) {
      const recovered = await withDeadline2(archive, 12e3, "Archive recovery").catch(() => null);
      if (recovered?.candles.length) {
        res.setHeader("Cache-Control", "public, max-age=5");
        return res.json({ ok: true, src: "archive", id, tf, ...recovered, fallback: false });
      }
    }
    if (!r.candles.length && primaryError) throw new Error(primaryError);
    if (used === "yahoo" && /^xauusd$/i.test(id) && r.candles.length) {
      try {
        r = { ...r, candles: (await withDeadline2(fillGoldGaps(r.candles, tf), edge ? 1200 : 1e4, "Gap fill")).slice(-count) };
      } catch {
      }
    }
    const historic = before < Date.now() - 3 * 864e5;
    res.setHeader("Cache-Control", !r.candles.length ? "no-store" : !historic ? "public, max-age=5, s-maxage=10, stale-while-revalidate=30" : used === src ? "public, max-age=86400, s-maxage=2592000, immutable" : "public, max-age=0, s-maxage=60");
    res.json({ ok: true, src: used, id, tf, candles: r.candles, reachedStart: r.reachedStart, fallback: used !== src, archiveNote: primaryError || void 0 });
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ ok: false, error: err?.message || "History source unavailable" });
  }
});
historyRouter.get("/forexcom", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, forexcom: forexcomStatus(), oanda: oandaStatus() });
});
historyRouter.get("/feeds", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, forexcom: forexcomStatus(), oanda: oandaStatus() });
});
historyRouter.get("/archive", async (req, res) => {
  const t = String(req.query.ticker || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = t ? await getManifest(t) : null;
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
  if (!m) return res.json({ ok: false, error: `No archive yet for ${t || "?"}` });
  res.json({
    ok: true,
    ticker: t,
    minuteFrom: m.m1Months[0] || null,
    minuteMonths: m.m1Months.length,
    minuteComplete: m.m1Complete,
    minutePending: m.m1Pending ?? null,
    hourlyYears: m.h1Years,
    dailyYears: m.d1Years ?? null,
    lastCandle: new Date(m.lastCandle * 1e3).toISOString(),
    builtAt: new Date(m.builtAt * 1e3).toISOString(),
    source: m.source
  });
});
historyRouter.get("/instruments", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
  res.json({ ok: true, instruments: listDukaInstruments() });
});

// server/macro/standalone.ts
var macroApp = (0, import_express3.default)();
macroApp.use("/api/macro", macroRouter);
macroApp.use("/api/history", historyRouter);
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  historyRouter,
  macroApp,
  macroRouter
});
