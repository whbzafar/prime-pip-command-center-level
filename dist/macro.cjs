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
  const iso2 = tf === "m1" || tf === "m5" || tf === "m15" || tf === "m30" ? m.startDayForMinuteCandles : tf === "h1" || tf === "h4" ? m.startMonthForHourlyCandles : m.startYearForDailyCandles;
  const t = new Date(iso2).getTime();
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
  const v = cache9.get(k);
  if (!v || Date.now() - v.at > ttl) return null;
  cache9.delete(k);
  cache9.set(k, v);
  return v.data;
}
function cacheSet(k, data2) {
  cache9.set(k, { at: Date.now(), data: data2 });
  while (cache9.size > 120) cache9.delete(cache9.keys().next().value);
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
  const day5 = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day5);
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
  const historic = to < Date.now() - 2 * DAY5;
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
  const to = Math.min(before, Date.now() + DAY5);
  const from = Math.max(to - YAHOO_SPAN[tf], Date.UTC(1920, 0, 1));
  const historic = to < Date.now() - 2 * DAY5;
  const key = `yahoo|${symbol}|${tf}|${Math.floor(from / DAY5)}|${Math.floor(to / DAY5)}`;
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
  const reachedStart = candles.length === 0 || firstTrade !== null && candles[0].timestamp <= firstTrade + 7 * DAY5 || candles.length < 3;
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
var import_dukascopy_node, DAY5, TF_MS, DUKA_CHUNK, meta, cache9, clearHistoryCache, dukaBlockedUntil, dukaIsBlocked, YAHOO_INTERVAL, YAHOO_SPAN, TF_LIST, YAHOO_INTRADAY, PAXG_INTERVAL, spansWeekend;
var init_historyService = __esm({
  "server/history/historyService.ts"() {
    import_dukascopy_node = require("dukascopy-node");
    DAY5 = 864e5;
    TF_MS = { m1: 6e4, m5: 3e5, m15: 9e5, m30: 18e5, h1: 36e5, h4: 144e5, d1: DAY5, w1: 7 * DAY5, mn1: 30 * DAY5 };
    DUKA_CHUNK = { m1: 1 * DAY5, m5: 4 * DAY5, m15: 10 * DAY5, m30: 20 * DAY5, h1: 30 * DAY5, h4: 120 * DAY5, d1: 730 * DAY5, w1: 3650 * DAY5, mn1: 3650 * DAY5 };
    meta = import_dukascopy_node.instrumentMetaData;
    cache9 = /* @__PURE__ */ new Map();
    clearHistoryCache = () => cache9.clear();
    dukaBlockedUntil = 0;
    dukaIsBlocked = () => Date.now() < dukaBlockedUntil;
    YAHOO_INTERVAL = { d1: "1d", w1: "1wk", mn1: "1mo" };
    YAHOO_SPAN = { d1: 12 * 365 * DAY5, w1: 60 * 365 * DAY5, mn1: 150 * 365 * DAY5 };
    TF_LIST = Object.keys(TF_MS);
    YAHOO_INTRADAY = {
      m1: { interval: "1m", lookback: 29 * DAY5, window: 7 * DAY5 },
      m5: { interval: "5m", lookback: 59 * DAY5, window: 59 * DAY5 },
      m15: { interval: "15m", lookback: 59 * DAY5, window: 59 * DAY5 },
      m30: { interval: "30m", lookback: 59 * DAY5, window: 59 * DAY5 },
      h1: { interval: "60m", lookback: 729 * DAY5, window: 729 * DAY5 },
      h4: { interval: "60m", lookback: 729 * DAY5, window: 729 * DAY5 }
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

// server/macro/mars.ts
var source = "https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=12&page=0&order=sol%20desc";
var seed = [{ "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/meda/WSM_2081_0851698153_000ECM_N0940000MEDA00000_0000LUJ01_800.jpg" }, "camera": { "instrument": "SKYCAM" }, "credit": "NASA/JPL-Caltech/CAB", "sol": 2081, "date_taken_utc": "2026-12-28T03:15:11.918", "date_received": "2026-12-28T14:39:58Z", "caption": "NASA's Mars Perseverance rover acquired this image using the SkyCam, an upward-facing camera located on the top deck of the rover." }, { "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR7_2081_0851694158_488EBY_N0940000ZCAM01019_0340LMJ01_800.jpg" }, "camera": { "instrument": "MCZ_RIGHT" }, "credit": "NASA/JPL-Caltech/ASU", "sol": 2081, "date_taken_utc": "2026-12-28T02:08:50.895", "date_received": "2026-12-28T06:22:58Z", "caption": "NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera." }, { "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR7_2081_0851694158_488ECM_N0940000ZCAM01019_0340LMJ01_800.jpg" }, "camera": { "instrument": "MCZ_RIGHT" }, "credit": "NASA/JPL-Caltech/ASU", "sol": 2081, "date_taken_utc": "2026-12-28T02:08:50.895", "date_received": "2026-12-28T06:13:03Z", "caption": "NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera." }, { "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZL7_2081_0851694158_488EBY_N0940000ZCAM01019_0340LMJ01_800.jpg" }, "camera": { "instrument": "MCZ_LEFT" }, "credit": "NASA/JPL-Caltech/ASU", "sol": 2081, "date_taken_utc": "2026-12-28T02:08:49.903", "date_received": "2026-12-28T06:22:58Z", "caption": "NASA's Mars Perseverance rover acquired this image using its Left Mastcam-Z camera." }, { "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZL7_2081_0851694158_488ECM_N0940000ZCAM01019_0340LMJ01_800.jpg" }, "camera": { "instrument": "MCZ_LEFT" }, "credit": "NASA/JPL-Caltech/ASU", "sol": 2081, "date_taken_utc": "2026-12-28T02:08:49.903", "date_received": "2026-12-28T06:13:03Z", "caption": "NASA's Mars Perseverance rover acquired this image using its Left Mastcam-Z camera." }, { "image_files": { "medium": "https://mars.nasa.gov/mars2020-raw-images/pub/ods/surface/sol/02081/ids/edr/browse/zcam/ZR2_2081_0851694113_488ECM_N0940000ZCAM01019_034080J01_800.jpg" }, "camera": { "instrument": "MCZ_RIGHT" }, "credit": "NASA/JPL-Caltech/ASU", "sol": 2081, "date_taken_utc": "2026-12-28T02:08:06.901", "date_received": "2026-12-28T06:13:03Z", "caption": "NASA's Mars Perseverance rover acquired this image using its Right Mastcam-Z camera." }];
function validatedMars(rows, now) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((r) => {
    const date = Date.parse(String(r?.date_taken_utc).replace(/Z?$/, "Z")), received = Date.parse(r?.date_received);
    return Number.isInteger(r?.sol) && typeof r.camera?.instrument === "string" && typeof r.credit === "string" && date <= received && received <= now && /^https:\/\/mars\.nasa\.gov\/mars2020-raw-images\/[\w./-]+\.jpg$/.test(r.image_files?.medium);
  }).map((r) => ({
    sol: r.sol,
    date_taken_utc: r.date_taken_utc,
    date_received: r.date_received,
    credit: r.credit,
    image_files: { medium: r.image_files.medium },
    camera: { instrument: r.camera.instrument },
    caption: String(r.caption || "").slice(0, 1e3)
  })).sort((a, b) => String(b.date_taken_utc).localeCompare(a.date_taken_utc)).slice(0, 12);
}
var images = validatedMars(seed, Date.now());
var next = 0;
var checked = 0;
var failed = false;
var pending;
async function mars() {
  if (Date.now() >= next) {
    pending ??= (async () => {
      try {
        const r = await fetch(source, { signal: AbortSignal.timeout(35e3) });
        if (!r.ok) throw Error();
        const fresh = validatedMars((await r.json()).images, Date.now());
        if (!fresh.length || images.length && fresh[0].date_taken_utc < images[0].date_taken_utc) throw Error();
        images = fresh;
        checked = Date.now();
        failed = false;
        next = checked + 24e4;
      } catch {
        failed = true;
        next = Date.now() + 6e4;
      }
    })().finally(() => {
      pending = void 0;
    });
    if (!checked) await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 1800))]);
  }
  return { images, checked, delayed: failed || !checked };
}

// server/macro/yieldSeed.ts
var seed2 = { "USD": [23439, 28300, 30500, 31100, 29300, 29500, 28700, 26600, 26800, 25900, 24800, 24700, 23700, 22900, 23700, 23800, 23e3, 23600, 23800, 24300, 24800, 25100, 26100, 26500, 26800, 27500, 27600, 27800, 29e3, 29700, 29700, 28800, 28900, 29600, 29e3, 28400, 29600, 31800, 30700, 3e4, 31100, 33300, 33800, 33400, 34900, 35900, 34600, 33400, 34100, 34800, 36e3, 38e3, 39300, 39300, 39200, 39700, 37200, 32100, 30900, 30500, 29800, 28800, 29200, 29700, 32e3, 35400, 37600, 38e3, 37400, 38600, 40200, 39600, 39900, 41200, 43100, 43400, 44e3, 44300, 46800, 45300, 45300, 46900, 47200, 44900, 42500, 42800, 43500, 41500, 39e3, 38e3, 38e3, 38900, 39300, 38400, 38400, 37800, 37400, 37800, 37100, 38800, 39200, 40400, 39800, 39200, 39400, 40600, 40800, 40400, 39300, 38400, 38700, 39100, 40100, 39800, 39800, 39300, 39200, 38600, 38300, 39200, 39300, 39700, 39300, 39900, 40200, 4e4, 40800, 41100, 41200, 41300, 41700, 41500, 42200, 42300, 42e3, 41700, 41900, 41900, 42e3, 41900, 41500, 41800, 41900, 42100, 42100, 42e3, 42100, 42100, 42e3, 42500, 42900, 43500, 44500, 46200, 46100, 48300, 48700, 47500, 47800, 48100, 50200, 52200, 51800, 50100, 51600, 48400, 45800, 46300, 45400, 45900, 48500, 50200, 51600, 52800, 53e3, 54800, 57500, 57e3, 55300, 55600, 57400, 56400, 58700, 57200, 55e3, 54200, 54600, 55800, 57e3, 60300, 60400, 61900, 63e3, 61700, 63200, 65700, 67200, 66900, 71600, 71e3, 71400, 76500, 77900, 72400, 70700, 73900, 79100, 78400, 74600, 75300, 73900, 73300, 68400, 63900, 62400, 61100, 57e3, 58300, 63900, 65200, 67300, 65800, 61400, 59300, 58100, 59300, 59500, 60800, 60700, 61900, 61300, 61100, 61100, 62100, 65500, 64800, 62800, 63600, 64600, 66400, 67100, 66700, 68500, 69e3, 71300, 74e3, 70900, 67900, 67300, 67400, 69900, 69600, 72100, 75100, 75800, 75400, 78100, 80400, 80400, 79e3, 76800, 74300, 75e3, 73900, 77300, 82300, 80600, 78600, 80600, 84e3, 84300, 81400, 80500, 8e4, 77400, 77900, 77300, 75600, 79e3, 78600, 78300, 77700, 75900, 74100, 72900, 68700, 72100, 73900, 74600, 73700, 74600, 72800, 73300, 74e3, 73400, 75200, 75800, 76900, 79600, 80300, 80400, 81500, 83500, 84600, 86400, 84100, 84200, 86400, 88100, 90100, 91e3, 91e3, 91200, 91800, 92500, 89100, 89500, 90300, 93300, 103e3, 106500, 103900, 108e3, 124100, 127500, 114700, 101800, 97800, 102500, 111e3, 115100, 117500, 126800, 128400, 125700, 131900, 131200, 136800, 141e3, 134700, 142800, 149400, 153200, 151500, 133900, 137200, 145900, 144300, 138600, 138700, 136200, 143e3, 139500, 130600, 123400, 109100, 105500, 105400, 104600, 107200, 105100, 104e3, 103800, 108500, 113800, 118500, 116500, 115400, 116900, 118300, 116700, 118400, 123200, 126300, 134100, 135600, 133600, 127200, 125200, 121600, 115700, 115e3, 113800, 115100, 118600, 114300, 108500, 101600, 103100, 103300, 103700, 102400, 97800, 92600, 91900, 87e3, 77800, 73e3, 77100, 78e3, 73e3, 71700, 74500, 74300, 72500, 71100, 70800, 72500, 72500, 80200, 86100, 84e3, 84500, 87600, 94200, 95200, 88600, 89900, 86700, 82100, 83700, 87200, 90900, 89200, 90600, 92600, 89800, 88e3, 89600, 91100, 90900, 91700, 93600, 91800, 88600, 82800, 80200, 81100, 81900, 80100, 78700, 78400, 82100, 84700, 85900, 87900, 87600, 84800, 84700, 87500, 88900, 87200, 83900, 80800, 80900, 78500, 81100, 80400, 80700, 82800, 82700, 79e3, 76500, 75300, 74200, 70900, 70300, 73400, 75400, 74800, 73900, 72600, 68400, 65900, 64200, 65900, 68700, 67700, 66e3, 62600, 59800, 59700, 60400, 59600, 58100, 56800, 53600, 53300, 57200, 57700, 57500, 59700, 64800, 69700, 71800, 71e3, 73e3, 72400, 74600, 77400, 79600, 78100, 77800, 74700, 72e3, 70600, 66300, 61700, 62800, 64900, 62e3, 60400, 59300, 57100, 56500, 58100, 62700, 65100, 67400, 69100, 68700, 66400, 68300, 65300, 62e3, 63e3, 65800, 64200, 66900, 68900, 67100, 64900, 62200, 63e3, 62100, 60300, 58800, 58100, 55400, 55700, 56500, 56400, 56500, 55e3, 54600, 53400, 48100, 45300, 48300, 46500, 47200, 5e4, 52300, 51800, 55400, 59e3, 57900, 59400, 59200, 61100, 60300, 62800, 66600, 65200, 62600, 59900, 64400, 61e3, 60500, 58300, 58e3, 57400, 57200, 52400, 51600, 51e3, 48900, 51400, 53900, 52800, 52400, 49700, 47300, 45700, 46500, 50900, 50400, 49100, 52800, 52100, 51600, 49300, 46500, 42600, 38700, 39400, 40500, 40300, 40500, 39e3, 38100, 39600, 35700, 33300, 39800, 44500, 42700, 42900, 43e3, 42700, 41500, 40800, 38300, 43500, 47200, 47300, 45e3, 42800, 41300, 41e3, 41900, 42300, 42200, 41700, 45e3, 43400, 41400, 4e4, 41800, 42600, 42e3, 44600, 45400, 44700, 44200, 45700, 47200, 49900, 51100, 51100, 50900, 48800, 47200, 47300, 46e3, 45600, 47600, 47200, 45600, 46900, 47500, 51e3, 5e4, 46700, 45200, 45300, 41500, 41e3, 37400, 37400, 35100, 36800, 38800, 41e3, 40100, 38900, 36900, 38100, 35300, 24200, 25200, 28700, 28200, 29300, 32900, 37200, 35600, 35900, 34e3, 33900, 34e3, 35900, 37300, 36900, 37300, 38500, 34200, 32e3, 30100, 27e3, 26500, 25400, 27600, 32900, 33900, 35800, 34100, 34600, 31700, 3e4, 3e4, 23e3, 19800, 21500, 20100, 19800, 19700, 19700, 21700, 20500, 18e3, 16200, 15300, 16800, 17200, 17500, 16500, 17200, 19100, 19800, 19600, 17600, 19300, 23e3, 25800, 27400, 28100, 26200, 27200, 29e3, 28600, 27100, 27200, 27100, 25600, 26e3, 25400, 24200, 25300, 23e3, 23300, 22100, 18800, 19800, 20400, 19400, 22e3, 23600, 23200, 21700, 21700, 20700, 22600, 22400, 20900, 17800, 18900, 18100, 18100, 16400, 15e3, 15600, 16300, 17600, 21400, 24900, 24300, 24200, 24800, 23e3, 23e3, 21900, 23200, 22100, 22e3, 23600, 23500, 24e3, 25800, 28600, 28400, 28700, 29800, 29100, 28900, 28900, 3e4, 31500, 31200, 28300, 27100, 26800, 25700, 25300, 24e3, 20700, 20600, 16300, 17e3, 17100, 18100, 18600, 17600, 15e3, 8700, 6600, 6700, 7300, 6200, 6500, 6800, 7900, 8700, 9300, 10800, 12600, 16100, 16400, 16200, 15200, 13200, 12800, 13700, 15800, 15600, 14700, 17600, 19300, 21300, 27500, 29e3, 31400, 29e3, 29e3, 35200, 39800, 38900, 36200, 35300, 37500, 36600, 34600, 35700, 37500, 39e3, 41700, 43800, 48e3, 45e3, 40200, 40600, 42100, 42100, 45400, 44800, 43100, 42500, 38700, 37200, 41e3, 43600, 43900, 46300, 44500, 42800, 42800, 44200, 43800, 43900, 42600, 41200, 40600, 40900, 41400, 42100, 41300, 42500, 43200, 44800, 44700, 46e3, 46800, 49900, 51300, 49700], "EUR": [23640, 77526, 79037, 81123, 80727, 82432, 84474, 83504, 83939, 84100, 84266, 83732, 82230, 79060, 78307, 78452, 78564, 78969, 80390, 80691, 80168, 79950, 79028, 78459, 77894, 76783, 75580, 75266, 75822, 75091, 75579, 75823, 75773, 75887, 76969, 78108, 79364, 80049, 79358, 79869, 80678, 83608, 84870, 85397, 85913, 86748, 86125, 86814, 88539, 90286, 93990, 95933, 97112, 100002, 104820, 106275, 107212, 107450, 107186, 104901, 105528, 100865, 98808, 97282, 97350, 95184, 94415, 93352, 94320, 95580, 93803, 92408, 92410, 93627, 93867, 95429, 98410, 100866, 103845, 101639, 104178, 103951, 105423, 103770, 103871, 103235, 103427, 102666, 102781, 101676, 102235, 101503, 100850, 100194, 100354, 99699, 99375, 97574, 97459, 96471, 95186, 96363, 95711, 95751, 95260, 96290, 98057, 98495, 96583, 96236, 97419, 98235, 99274, 102010, 103992, 105292, 105991, 106704, 108468, 111374, 114201, 115023, 120853, 126850, 125724, 122638, 121057, 121237, 121640, 124537, 127621, 129068, 128410, 129312, 134494, 137055, 139322, 147366, 148977, 150344, 152041, 154353, 152037, 151985, 149096, 148468, 148963, 146102, 144708, 144346, 146425, 145892, 142299, 139851, 138124, 138141, 134026, 131128, 130497, 128272, 127883, 129350, 130909, 130450, 131460, 132007, 131173, 131762, 129664, 127903, 125778, 124550, 124637, 125921, 124619, 123281, 122078, 120916, 116297, 114203, 112049, 108550, 109617, 110255, 108583, 108509, 108231, 107913, 106780, 105376, 104002, 102661, 102047, 99611, 99428, 93951, 87663, 84784, 85498, 85312, 83521, 83279, 84165, 85350, 84674, 84529, 85029, 84579, 84889, 86779, 89002, 91785, 95074, 97306, 99950, 94947, 93506, 92041, 89186, 88357, 88230, 89674, 88584, 89715, 90870, 90438, 89263, 89300, 90858, 91623, 94056, 96448, 95960, 96817, 96037, 95854, 95375, 96914, 98685, 101543, 102373, 104502, 109205, 110549, 108743, 107959, 107063, 105673, 109569, 111356, 110790, 109892, 108649, 108449, 104413, 103725, 101174, 99855, 100527, 102246, 102017, 100021, 98719, 99183, 98923, 96114, 95470, 95812, 96231, 95797, 98254, 100331, 101014, 100219, 102245, 98813, 99328, 97027, 94030, 91458, 91559, 90423, 87796, 84018, 79197, 76120, 73615, 73806, 71853, 66900, 68800, 73500, 74600, 77500, 83700, 83900, 86800, 91200, 91600, 91200, 91400, 93400, 91900, 94300, 92600, 87800, 87500, 87100, 84700, 83600, 84800, 81600, 78200, 74400, 76600, 78300, 76200, 74800, 75100, 73900, 73100, 71300, 66800, 64300, 63100, 62300, 60600, 63200, 63900, 61800, 60900, 58300, 59400, 56600, 57500, 55900, 54600, 52200, 51200, 50100, 5e4, 50600, 49100, 48200, 45900, 42700, 42500, 42400, 39500, 38220, 39742, 41810, 40407, 42049, 45267, 48562, 50606, 52353, 54716, 51842, 53044, 56985, 56636, 54906, 54138, 55155, 53454, 54537, 53982, 54672, 54163, 53357, 50680, 50082, 50211, 49381, 51014, 52625, 52083, 52500, 50582, 50374, 48169, 46667, 49588, 50229, 50661, 53165, 52972, 53031, 51649, 50274, 47311, 45233, 46235, 45924, 44065, 42703, 40608, 41272, 42289, 39187, 37233, 40626, 42047, 42319, 43081, 44378, 43560, 42567, 41833, 40194, 42424, 43862, 44426, 43396, 41679, 41140, 39794, 38687, 36893, 36336, 36153, 37625, 35709, 34074, 32541, 33160, 33155, 31555, 33234, 35273, 34090, 33927, 35510, 37312, 40116, 40603, 40751, 40963, 39682, 38398, 38813, 38041, 39026, 41028, 41175, 40227, 42459, 43731, 46608, 46284, 44263, 43694, 44002, 42515, 43818, 42317, 41394, 40705, 42827, 44233, 48093, 48145, 44960, 45043, 44158, 41964, 38881, 40999, 41965, 41420, 40893, 41331, 43250, 40887, 38915, 38670, 38039, 38350, 38716, 41017, 41060, 39867, 41671, 36842, 36898, 36104, 34379, 34921, 33293, 37183, 40535, 39326, 44748, 44879, 46604, 43675, 43744, 45967, 42045, 40345, 40778, 43917, 40926, 39043, 37441, 32828, 33819, 35255, 34060, 32490, 30080, 24187, 23058, 22467, 20991, 23942, 28579, 30268, 28557, 26846, 30696, 31014, 30968, 34071, 31630, 31712, 33129, 32117, 30888, 28861, 26100, 25549, 22751, 21570, 19908, 18493, 16894, 16168, 14465, 12657, 12089, 9506, 8498, 13301, 16595, 15297, 13877, 14799, 12024, 11537, 11918, 11145, 10418, 9307, 9602, 9723, 8830, 6211, 6112, 7325, 7664, 12259, 12832, 13074, 14371, 14531, 12626, 11724, 10721, 12065, 10445, 11159, 11494, 9487, 8790, 10309, 12697, 11684, 11255, 12362, 12873, 11959, 13658, 13192, 15540, 14052, 12106, 12024, 11200, 9920, 9520, 8715, 5740, 3576, 995, 475, 1316, 3013, 3660, 3159, 1323, 3726, 5538, 4791, 3515, 2209, 1601, 1235, 4, -550, -919, -638, 632, 1479, 2049, 3772, 3040, 1634, 595, 1971, 3525, 3122, 2784, 5345, 9441, 10535, 15679, 18741, 24387, 20930, 20566, 28138, 31842, 29375, 29996, 30441, 32210, 32331, 31931, 32053, 31642, 32689, 33424, 35043, 37221, 34187, 28643, 29044, 30254, 29533, 30736, 31215, 31650, 31130, 29059, 28342, 28659, 29291, 28123, 30880, 29887, 33138, 30972, 30710, 30848, 31736, 32050, 32330, 31239, 31362, 32447, 32210], "GBP": [23520, 53300, 54e3, 55900, 56700, 56900, 60400, 60100, 60300, 61e3, 61e3, 61400, 61700, 61500, 6e4, 60600, 60300, 60900, 63400, 65600, 66900, 66800, 61100, 62100, 62500, 62e3, 62700, 62700, 62800, 62800, 61900, 58100, 56200, 48900, 50500, 51700, 51400, 52300, 54300, 54500, 52900, 51700, 50800, 50600, 49600, 49e3, 49700, 52100, 52400, 52700, 54500, 54600, 54900, 55500, 56400, 57600, 57500, 57700, 58400, 60700, 63800, 63500, 63600, 65200, 66e3, 66900, 67300, 67900, 66800, 64700, 64300, 64100, 65900, 64200, 65500, 67300, 67e3, 67600, 7e4, 73400, 74900, 7e4, 69200, 68600, 66300, 65700, 64e3, 64300, 63700, 64200, 66400, 68100, 67100, 67400, 69e3, 71e3, 73100, 73e3, 72700, 73e3, 72700, 73600, 76100, 76900, 75500, 75e3, 75200, 77300, 80100, 82600, 84e3, 86600, 86500, 89700, 92900, 89800, 90200, 90600, 88400, 89200, 89100, 88900, 86800, 85400, 85500, 88e3, 88500, 85e3, 83300, 84300, 84200, 86900, 89300, 88e3, 85900, 83400, 82100, 80900, 81400, 77100, 76900, 74700, 72400, 70500, 70900, 70300, 70500, 73900, 74400, 78500, 89500, 89e3, 90500, 92900, 91e3, 90900, 93600, 91700, 93300, 97800, 96600, 97400, 98800, 104300, 112200, 114800, 112900, 120800, 126400, 13e4, 134600, 135100, 138200, 133300, 138100, 141700, 145200, 141700, 146100, 157600, 163200, 150700, 133300, 122400, 124200, 131100, 129900, 127500, 127700, 127600, 135100, 136600, 135700, 126400, 121300, 125500, 124700, 123700, 134500, 135600, 136700, 141800, 156700, 154600, 151700, 140700, 133400, 124400, 121800, 118600, 125200, 128700, 122900, 110300, 103100, 107200, 107e3, 106100, 103900, 112e3, 119100, 122800, 124800, 123700, 122300, 123800, 127200, 130900, 131200, 135500, 139900, 120800, 113900, 117500, 125600, 123400, 122600, 125600, 130900, 147600, 150200, 144100, 147400, 149300, 144200, 141100, 137800, 130800, 137e3, 134700, 132e3, 133400, 137800, 139700, 138400, 136600, 136600, 144e3, 146900, 152800, 152300, 158100, 163400, 157200, 16e4, 159400, 150900, 140100, 142e3, 138900, 137500, 133500, 122100, 115100, 106900, 108e3, 115800, 118700, 117900, 113800, 110600, 111600, 109900, 115300, 117200, 112500, 110200, 106800, 107700, 107700, 108700, 106600, 108500, 113800, 115900, 120700, 114100, 112300, 111e3, 107300, 108700, 113600, 114900, 113300, 110700, 112300, 110300, 107700, 106900, 106800, 105200, 106900, 107800, 111300, 107300, 96900, 89400, 91500, 94500, 96100, 96600, 102800, 109200, 110800, 109800, 102700, 99700, 91100, 91400, 88e3, 89300, 92900, 101300, 102100, 101400, 92300, 96300, 97100, 95200, 92200, 92e3, 94100, 95100, 98400, 99100, 101e3, 96900, 98600, 101400, 99600, 97200, 98800, 101800, 101700, 105500, 101500, 99100, 102100, 104500, 105500, 105600, 108900, 113300, 124200, 127400, 124100, 118e3, 118400, 121500, 121e3, 117400, 113700, 108400, 105900, 101300, 102900, 101900, 103800, 105800, 102800, 100300, 96400, 97200, 97700, 96600, 94600, 93e3, 96800, 94300, 90200, 91200, 90500, 93500, 91900, 86500, 81900, 83200, 82900, 79500, 77200, 78900, 81500, 79600, 76200, 70700, 69600, 68700, 68500, 64253, 63794, 67572, 74170, 78401, 82825, 87105, 85330, 86524, 88959, 87797, 86361, 85814, 87349, 86557, 85938, 84378, 81802, 81097, 82613, 81169, 79486, 80967, 77752, 74926, 74408, 77618, 80570, 80602, 80871, 80540, 79162, 78219, 78151, 75413, 75952, 75716, 75552, 71962, 74544, 76380, 71681, 71418, 70577, 70893, 68216, 65109, 66240, 63739, 60978, 60461, 59920, 58249, 58648, 57743, 58319, 55706, 51510, 50114, 49292, 45175, 42868, 44319, 46554, 45920, 49068, 51716, 53721, 54312, 56909, 58801, 53145, 53890, 58227, 56347, 53707, 53213, 54033, 52097, 52388, 53312, 53873, 52179, 50983, 49118, 48471, 48248, 47030, 49468, 51153, 51951, 52037, 49854, 49876, 48253, 46271, 48928, 49171, 49251, 52202, 52331, 52689, 50990, 50027, 47460, 45006, 46160, 46378, 45644, 43899, 42131, 43243, 44663, 42197, 41127, 44078, 46040, 47132, 49071, 50650, 48960, 47875, 48056, 47088, 49570, 51118, 52e3, 51083, 50071, 49109, 47683, 46903, 45316, 45419, 45884, 47960, 46218, 44173, 42847, 43011, 43249, 42109, 43482, 43129, 42186, 40752, 41543, 43177, 45177, 46488, 46645, 46560, 46535, 45522, 46155, 45452, 46195, 48694, 48960, 48194, 50439, 51458, 54321, 54084, 51499, 49928, 49576, 47263, 46937, 44925, 46234, 44450, 46432, 48683, 52103, 50494, 47267, 45701, 45789, 42571, 36238, 36699, 36899, 32497, 34072, 36206, 37221, 38238, 37142, 36566, 35699, 37592, 38871, 40025, 40624, 40915, 41007, 37772, 36007, 35087, 32330, 31271, 30685, 33110, 36098, 37273, 38799, 37386, 37619, 35053, 34144, 33137, 27833, 25040, 25290, 22917, 21828, 21104, 22191, 23230, 22117, 19416, 17698, 16523, 16735, 17222, 17721, 17741, 18467, 20795, 21781, 19768, 17824, 19462, 23063, 24710, 27088, 28443, 26784, 27598, 29458, 29100, 28147, 27837, 27417, 26989, 27842, 27343, 25347, 24919, 22469, 21593, 19287, 15890, 17365, 17941, 17550, 20243, 21696, 21353, 19799, 18814, 18460, 19779, 19234, 17833, 15032, 15434, 15688, 15366, 13105, 9569, 7421, 8243, 10780, 13818, 14336, 14203, 13058, 11940, 10789, 11175, 10846, 12713, 11241, 12436, 13816, 13299, 12781, 13931, 16034, 15080, 15108, 15016, 14229, 13739, 13991, 15023, 15462, 14541, 13125, 13221, 12390, 11900, 11906, 11300, 9190, 8304, 5776, 5981, 6373, 7650, 8308, 7235, 6330, 4609, 3577, 2743, 2780, 2094, 2717, 2730, 3058, 3836, 3224, 3672, 6222, 8456, 8515, 9058, 8549, 6979, 6440, 8023, 10830, 9394, 8375, 12051, 14891, 15457, 18362, 19069, 23824, 21454, 23278, 35007, 41096, 34171, 35015, 35115, 35553, 35638, 36503, 39621, 43659, 44372, 45298, 44199, 45695, 42721, 38622, 39319, 41230, 40330, 42172, 42229, 41644, 41386, 39444, 39053, 41993, 44164, 44345, 46627, 45063, 46448, 45762, 46004, 45248, 45924, 46369, 46885, 45721, 44985, 44826, 44510, 44324, 47007, 48207, 49416, 47960, 49318, 49886, 52421, 53393, 51974], "JPY": [23868, 48e3, 48940, 51470, 52210, 51740, 52250, 50400, 48830, 50960, 51560, 53710, 55200, 64490, 67780, 68990, 69060, 65080, 64210, 67720, 76200, 80320, 76e3, 70800, 64540, 64320, 63090, 65910, 66400, 66370, 67350, 66700, 64140, 60810, 58850, 59270, 57190, 54490, 55780, 55310, 57100, 57390, 56400, 54080, 51120, 50210, 50150, 48680, 48480, 47230, 44090, 43180, 45930, 49430, 48360, 45170, 44070, 40160, 39310, 37620, 33960, 35970, 40410, 44530, 40930, 39840, 42780, 45310, 47780, 46420, 46840, 47180, 45610, 46050, 45150, 41130, 35450, 33860, 30240, 29330, 32150, 30300, 29250, 30480, 29830, 31200, 32710, 32990, 33010, 33880, 32520, 32940, 32090, 29280, 28e3, 27590, 25970, 26320, 25830, 25240, 23820, 27360, 26840, 25050, 23540, 22100, 19940, 19410, 19390, 19480, 2e4, 18550, 18670, 16550, 15400, 16830, 15020, 11030, 8790, 9770, 14880, 19100, 21170, 18160, 15630, 13340, 16320, 17030, 18780, 17590, 16920, 18170, 17670, 16910, 17960, 18190, 17400, 17050, 16640, 16890, 17500, 18760, 18150, 17640, 16240, 15080, 14150, 11690, 13150, 12500, 11520, 13050, 13430, 13460, 13630, 13280, 13340, 14200, 15010, 14210, 13940, 13650, 13280, 12960, 12550, 11290, 10950, 9790, 9750, 8360, 8280, 7240, 6630, 5770, 5290, 9560, 14060, 14200, 14370, 13330, 13300, 13300, 12110, 14180, 15200, 15050, 18070, 18080, 15880, 13930, 14830, 14520, 13970, 13100, 14190, 13250, 12570, 12380, 11430, 12950, 13650, 14500, 15130, 14540, 14880, 15470, 15980, 17590, 19560, 18490, 19010, 19270, 16680, 16280, 17180, 16900, 16450, 17050, 16400, 16290, 16530, 17330, 19030, 18090, 15770, 16980, 16160, 14970, 15260, 14290, 14290, 12450, 16e3, 17780, 16010, 15370, 14310, 14810, 14860, 13770, 12140, 12720, 12770, 13230, 14020, 14810, 13630, 13860, 13140, 12580, 14040, 12530, 12720, 13080, 12950, 13610, 12860, 12570, 10800, 10750, 10230, 8980, 9030, 11610, 11330, 12130, 12410, 12140, 12150, 11180, 10840, 10750, 10230, 9750, 10380, 10620, 9710, 9590, 9620, 9660, 9140, 8460, 7890, 7800, 8e3, 7570, 7600, 7130, 7810, 7750, 6690, 4920, 5890, 8790, 8220, 7900, 7080, 6690, 5900, 6050, 6880, 6140, 5860, 6050, 6100, 5660, 5360, 5270, 4880, 4970, 4650, 4200, 3300, 2750, 3300, 4e3, 3400, 3900, 4550, 4100, 3800, 3500, 3e3, 3e3, 2700, 950, -650, -500, -850, -1200, -2300, -1950, -700, -850, -500, 200, 400, 850, 500, 650, 150, 400, 750, 750, 100, 600, 650, 350, 450, 800, 450, 450, 500, 300, 300, 600, 1100, 1250, 1300, 850, -100, 0, -150, -950, -450, -950, -1650, -1600, -2800, -2150, -1500, -800, -250, -650, -1550, 50, -400, 0, 300, 100, 450, 150, 400, 300, 200, 550, 1500, 1200, 900, 800, 500, 150, 200, 650, 950, 500, 700, 1700, 1800, 2100, 2150, 2350, 2250, 1800, 2200, 2400, 2450, 2500, 4100, 4900, 5e3, 3200, 3850, 4300, 3950, 5950, 6400, 7650, 9500, 6600, 6200, 7300, 7100, 7250, 8700, 10700, 10500, 10450, 8900, 8550, 9350, 10500, 10900, 12450, 13700, 14850, 13100, 15e3, 14200, 15450, 16e3, 16450, 16550, 18050, 20600, 22400, 21100, 23450, 25150, 26500, 26700, 27900, 29400, 30500, 27550, 26400], "CAD": [23460, 32e3, 31300, 30900, 30900, 31100, 31e3, 31200, 32100, 32500, 32600, 33e3, 34100, 33800, 33e3, 33600, 35100, 35700, 34500, 34800, 37e3, 38100, 38700, 39e3, 39400, 41e3, 40600, 4e4, 40300, 41900, 42200, 42500, 43300, 43200, 41900, 39800, 38300, 39300, 39400, 39600, 39500, 38600, 39100, 40600, 41100, 41900, 43100, 45400, 46300, 46300, 46800, 48600, 47900, 49500, 50300, 50200, 52e3, 54200, 53300, 53e3, 53700, 55400, 54600, 53900, 52900, 52100, 50700, 50800, 49800, 48e3, 49600, 52e3, 52800, 52700, 51700, 51400, 52100, 51700, 50400, 49500, 49900, 49800, 49700, 48700, 49400, 49600, 49500, 48800, 48100, 48900, 51300, 54100, 54200, 53800, 51900, 50600, 51100, 51e3, 51100, 51100, 50100, 49500, 49500, 50600, 52200, 52200, 50700, 51400, 51500, 51700, 51700, 52200, 52400, 52e3, 52e3, 52100, 52400, 52200, 51900, 50900, 50600, 49800, 5e4, 50900, 50500, 50800, 51500, 52400, 53e3, 53e3, 53600, 54200, 54200, 54100, 55400, 56300, 56e3, 56e3, 56400, 57200, 58800, 57900, 57300, 58200, 58600, 56200, 55700, 55e3, 55100, 57200, 58500, 58500, 59200, 60500, 63200, 63900, 64800, 64900, 66900, 68800, 66100, 68100, 67400, 66e3, 64500, 65100, 68e3, 69300, 71900, 72300, 71600, 72400, 72300, 73800, 75500, 75400, 75100, 77200, 78400, 80300, 82700, 83400, 82100, 80500, 78800, 81800, 80600, 79700, 79900, 79200, 79300, 78e3, 72600, 66900, 68100, 68e3, 68300, 71900, 72500, 74100, 73400, 7e4, 68200, 66600, 65400, 66600, 68700, 70700, 73200, 73300, 73900, 74800, 74600, 74800, 73400, 71800, 71200, 71200, 71800, 73e3, 73400, 75800, 77600, 77500, 78e3, 78200, 76300, 73700, 76900, 77400, 77300, 79200, 85900, 88700, 92600, 96600, 97300, 97600, 94200, 89200, 88400, 84200, 82e3, 82600, 87300, 88100, 88e3, 90600, 94100, 97e3, 95400, 94500, 95400, 93900, 92900, 94700, 93300, 93300, 93200, 93500, 93200, 91400, 91300, 90100, 86700, 85e3, 85700, 87600, 88e3, 88100, 87400, 87200, 86700, 85700, 86900, 87300, 87600, 89800, 91200, 91500, 92300, 91600, 92300, 91900, 91300, 91600, 93e3, 95500, 96300, 98300, 99100, 99200, 97600, 97600, 97400, 97600, 100100, 102900, 108500, 111200, 112e3, 116900, 126100, 132200, 125600, 114e3, 112800, 116e3, 123800, 125900, 127600, 130300, 129400, 128200, 133e3, 133700, 142500, 153400, 147600, 158900, 164500, 17e4, 167600, 149300, 15e4, 158200, 156600, 149500, 149300, 147e3, 159600, 161625, 149625, 139260, 127350, 117700, 116480, 113650, 114325, 111860, 110675, 107100, 110460, 115675, 117900, 117700, 115475, 115160, 117850, 117175, 118720, 128425, 132350, 136400, 136675, 137300, 129120, 127675, 125440, 119300, 116625, 114060, 118550, 121600, 115450, 110740, 105150, 105940, 105950, 107925, 106680, 100175, 97200, 100420, 99675, 94025, 88480, 89325, 91200, 88720, 88250, 90025, 91660, 89025, 86660, 83300, 84575, 82825, 88280, 95925, 93325, 95740, 100950, 107220, 104375, 98750, 101220, 97150, 92e3, 94220, 96925, 99425, 97220, 99e3, 102420, 101500, 98475, 100200, 101175, 101271, 102555, 105632, 103260, 99005, 94327, 93245, 93509, 95465, 94905, 94886, 95811, 98377, 102830, 108059, 115185, 111450, 107400, 106543, 107050, 109795, 111827, 106186, 102547, 101164, 95510, 96210, 95205, 95818, 99265, 99777, 97414, 94410, 90068, 85735, 84135, 81405, 83870, 87450, 87886, 85450, 82386, 77268, 72935, 74743, 76781, 78560, 78614, 79690, 76585, 74439, 74686, 75660, 74555, 72038, 69543, 68814, 67975, 68490, 66933, 64640, 67065, 74657, 80800, 84405, 89986, 91455, 88964, 89029, 90620, 91514, 90650, 93495, 89015, 86422, 84168, 80605, 78582, 80760, 82641, 79285, 77210, 74738, 72495, 70918, 72405, 76219, 76995, 77682, 78095, 77118, 73057, 73385, 66445, 61350, 63920, 66327, 63035, 65395, 67845, 65733, 62714, 59632, 59945, 58762, 56091, 55032, 56657, 53605, 54340, 54273, 53124, 53870, 53186, 53477, 55650, 52467, 49081, 51690, 48724, 49465, 51240, 52204, 50295, 53595, 55809, 54910, 57557, 57214, 60895, 60348, 61400, 64915, 63386, 60283, 59242, 62150, 58955, 58635, 57664, 57295, 57233, 57271, 54021, 54186, 54300, 53014, 55915, 58514, 57181, 58005, 55309, 53026, 52327, 51771, 54084, 53436, 53210, 56670, 56586, 55959, 54240, 52905, 51205, 48855, 51273, 50895, 49675, 49618, 50120, 49971, 50519, 46719, 42881, 46832, 49020, 47571, 48155, 48568, 47290, 45862, 44515, 42604, 46129, 47730, 49327, 47500, 46310, 46024, 45500, 44848, 43205, 42605, 42050, 43582, 41938, 40738, 38282, 38995, 39205, 38686, 40470, 41071, 40410, 40290, 41700, 41996, 44158, 43995, 44414, 44440, 42527, 40686, 41067, 39995, 39663, 41218, 41175, 40459, 41715, 42927, 46129, 45900, 44286, 43563, 43627, 41214, 40158, 38482, 38280, 35090, 36286, 36214, 37600, 37505, 35915, 35410, 36682, 35716, 29457, 28124, 29605, 28859, 29543, 32020, 34591, 34291, 34645, 33657, 34252, 33925, 34162, 34850, 34237, 34904, 36700, 34455, 32977, 31852, 29495, 28814, 27660, 30224, 32048, 32530, 34174, 32665, 33280, 31519, 29877, 29385, 24464, 21967, 22960, 21224, 19920, 19800, 20210, 21068, 20645, 19223, 17476, 16562, 18268, 18379, 18118, 17381, 17679, 19314, 19679, 18515, 17486, 19018, 22445, 24382, 26114, 26980, 25182, 25585, 26735, 25341, 24200, 24543, 24448, 23152, 22986, 21945, 20620, 21810, 20105, 20032, 18519, 15257, 13795, 14214, 14110, 17440, 17800, 15695, 13915, 14814, 14633, 16335, 14595, 12580, 11245, 12682, 13362, 13500, 11682, 10510, 10427, 10862, 11665, 14376, 17320, 17224, 17021, 17143, 15232, 15132, 15027, 19080, 18836, 20495, 20510, 19186, 19153, 21982, 23242, 21886, 22490, 23755, 22090, 21871, 22955, 23537, 24886, 24076, 20579, 19536, 19074, 17124, 17243, 16645, 14625, 15191, 12052, 13640, 14495, 14995, 16045, 14923, 12947, 8191, 6571, 5510, 5614, 5164, 5635, 5595, 6029, 6885, 7310, 8055, 10995, 14965, 15162, 15240, 14250, 12514, 11919, 12630, 15970, 16857, 14500, 17590, 18795, 21322, 27040, 29186, 33155, 30432, 28591, 31479, 33805, 31662, 29415, 29376, 31742, 29935, 29161, 30455, 33382, 34520, 36541, 38160, 40620, 37110, 32342, 33464, 35040, 34440, 36959, 36418, 33915, 34077, 30715, 29444, 31864, 32785, 31615, 32886, 30563, 30105, 31086, 32214, 33140, 34805, 34225, 32245, 31282, 31742, 33876, 34024, 32884, 34409, 34833, 35415, 34200, 35473, 37022, 39167, 38748, 37230], "AUD": [23634, 58e3, 57900, 58100, 58300, 58500, 59500, 59500, 59600, 60500, 69400, 68500, 68600, 68900, 68700, 68700, 68800, 68300, 68100, 68500, 68500, 68400, 68500, 68200, 68300, 68100, 68200, 67800, 65800, 63800, 61500, 61400, 58400, 58400, 58500, 58500, 58500, 58e3, 57500, 57500, 57700, 57600, 57800, 56900, 57600, 58e3, 61200, 62e3, 67200, 67400, 67300, 83800, 83500, 83500, 83600, 83600, 83600, 83700, 83800, 84500, 95200, 95e3, 95e3, 95e3, 95e3, 95e3, 95e3, 94e3, 95e3, 95e3, 95e3, 95e3, 95e3, 1e5, 1e5, 1e5, 1e5, 1e5, 1e5, 100200, 1e5, 99900, 1e5, 1e5, 99900, 1e5, 99900, 99900, 99800, 1e5, 104100, 104e3, 104e3, 104e3, 104e3, 104100, 104100, 104100, 104100, 101800, 100100, 97900, 95e3, 93600, 92e3, 92e3, 91700, 91e3, 91e3, 91e3, 9e4, 9e4, 88900, 88e3, 88e3, 88500, 9e4, 93500, 96500, 97e3, 1e5, 100700, 100700, 100700, 100700, 100800, 100800, 104500, 105500, 112e3, 117300, 117800, 117600, 117800, 118200, 117800, 119e3, 124200, 126e3, 131e3, 131e3, 131e3, 131e3, 131e3, 131e3, 139e3, 15e4, 15e4, 15e4, 15e4, 15e4, 15e4, 151e3, 151500, 152e3, 164e3, 164e3, 164e3, 165e3, 152e3, 145500, 146e3, 14e4, 13e4, 136e3, 144e3, 141e3, 131e3, 147e3, 148e3, 147e3, 141500, 134e3, 132e3, 135e3, 135e3, 14e4, 141e3, 139e3, 141500, 137500, 131500, 128e3, 131e3, 132e3, 132500, 134e3, 131e3, 137e3, 138e3, 139500, 138e3, 135e3, 134e3, 139500, 138e3, 145500, 150500, 148500, 141e3, 137e3, 126e3, 122500, 126500, 129500, 142e3, 141e3, 138500, 136e3, 136e3, 134e3, 138e3, 14e4, 134500, 130500, 13e4, 128e3, 129500, 129500, 125e3, 136500, 133e3, 128500, 124e3, 123e3, 119e3, 115e3, 123e3, 119500, 119500, 118e3, 119500, 119e3, 123500, 129500, 133e3, 136500, 136500, 134e3, 139e3, 135e3, 133500, 129500, 136500, 135500, 131e3, 129e3, 128e3, 133e3, 134400, 137800, 135100, 134e3, 131600, 134900, 136300, 133500, 122300, 120700, 115200, 115300, 113800, 109800, 107500, 111700, 109900, 106700, 103100, 98200, 97800, 93900, 101100, 100400, 98900, 94300, 91200, 89e3, 83e3, 89700, 89400, 88600, 91400, 89400, 86e3, 79800, 78200, 75500, 77100, 73700, 68800, 66400, 68400, 64900, 68100, 66800, 63600, 70500, 79500, 84400, 87900, 96300, 95700, 93600, 103300, 105100, 104700, 100400, 103345, 101465, 101378, 97988, 91061, 88562, 90819, 91243, 86862, 85086, 84950, 82547, 81124, 82486, 88081, 88737, 88322, 89316, 86296, 80400, 80033, 75504, 71567, 73240, 74590, 73940, 78995, 79238, 76745, 71510, 66426, 66510, 63114, 61822, 60310, 61390, 58060, 58870, 58650, 56850, 56390, 55762, 55213, 56386, 53459, 49659, 51310, 48548, 51279, 53e3, 55265, 53575, 58757, 62067, 61359, 63400, 63414, 66067, 65564, 67371, 71779, 69576, 65704, 62647, 64657, 61724, 61619, 62274, 61362, 61080, 59895, 55432, 54055, 53213, 51307, 55772, 59435, 58968, 60864, 57615, 55783, 54076, 54577, 58168, 58583, 59458, 63090, 62940, 62152, 60076, 58598, 56484, 54357, 56591, 54995, 53950, 52750, 51678, 52717, 53461, 50282, 48027, 52328, 55240, 55130, 56087, 58740, 57574, 57005, 56205, 54154, 58030, 59581, 58455, 57177, 55832, 54120, 54014, 54e3, 52319, 53518, 53978, 56526, 54720, 52877, 51405, 51902, 52187, 51864, 54002, 54352, 53465, 52035, 52720, 53413, 55797, 57500, 57379, 58340, 57733, 56017, 56650, 55995, 56966, 58776, 58092, 57368, 59097, 59209, 62048, 61498, 59259, 59921, 61743, 60255, 62076, 60764, 62945, 60855, 61705, 63550, 65868, 63665, 58625, 56459, 52152, 49408, 42157, 40858, 42530, 43277, 45120, 50043, 55567, 54878, 55333, 53236, 54502, 54667, 54731, 55575, 54775, 56200, 57950, 54800, 53275, 51450, 49700, 50025, 50850, 53775, 55550, 55200, 56100, 54350, 55125, 53250, 51600, 50200, 44925, 42025, 43700, 40825, 38250, 37950, 39700, 41500, 38575, 32775, 29950, 28875, 31875, 30925, 30225, 30875, 32275, 33975, 34975, 35125, 32450, 32250, 35550, 37720, 38940, 40330, 40090, 41750, 42620, 41580, 41040, 40920, 40270, 37810, 37130, 34860, 34300, 35730, 33440, 32940, 29640, 26220, 24900, 24750, 24100, 28820, 29850, 29220, 27380, 27240, 26570, 28890, 28520, 27080, 24650, 25610, 25120, 23220, 21250, 19360, 18920, 20040, 22310, 25350, 27990, 27110, 27380, 28040, 25570, 25480, 24210, 26640, 26260, 27100, 27680, 25650, 25830, 27470, 28450, 27130, 27340, 27900, 26970, 26370, 25900, 26310, 26820, 26830, 24310, 22710, 21260, 19570, 18650, 16550, 13860, 13200, 9590, 10350, 10370, 11520, 12020, 11590, 9840, 8840, 8540, 9030, 9280, 8970, 9050, 8940, 8020, 8560, 9760, 10530, 13340, 17070, 16760, 16600, 15310, 12540, 11350, 12820, 17100, 18060, 16090, 18880, 21110, 25e3, 30080, 33810, 37670, 34290, 33610, 37470, 39190, 36960, 35510, 36040, 37020, 34680, 33430, 35e3, 39160, 40360, 41280, 42110, 46330, 45780, 41870, 41480, 41410, 40450, 42680, 43250, 42420, 43260, 39760, 39220, 42670, 45440, 43130, 44810, 44230, 44210, 42670, 43500, 42080, 42910, 42750, 42980, 42340, 44160, 47190, 47500, 47580, 49260, 49690, 49820, 48310, 49190, 50150, 52830, 52650, 49930], "NZD": [23640, 55400, 55300, 55400, 55500, 55300, 55e3, 54700, 54700, 54900, 54900, 54900, 54900, 55100, 55100, 55100, 55100, 55100, 55100, 55200, 55300, 55200, 55200, 55200, 55300, 55300, 55300, 55300, 55300, 55200, 55200, 54500, 55400, 55400, 55200, 55300, 55400, 55400, 55300, 55500, 55500, 55500, 56600, 59900, 60100, 60300, 60200, 60500, 60800, 60600, 60400, 60400, 60500, 60500, 61400, 61200, 60900, 60800, 61e3, 61100, 61100, 61100, 61100, 61e3, 61e3, 61e3, 61100, 61e3, 66300, 66300, 66300, 66400, 66600, 69200, 69200, 86e3, 86e3, 86e3, 86e3, 85800, 85800, 85800, 87200, 87e3, 87e3, 87e3, 87e3, 87100, 87100, 87100, 85300, 85300, 99800, 100500, 103300, 99200, 1e5, 1e5, 99800, 1e5, 99900, 99900, 99900, 97900, 99900, 99700, 100100, 100200, 100200, 101e3, 100500, 100200, 126400, 129500, 126400, 120800, 123500, null, 13e4, 129600, 129800, 134400, 134500, 135700, 134700, 134400, 134900, 134e3, 132500, 129800, 129600, 129600, 129900, 128100, 129700, 128800, 128500, 128500, 129e3, 129e3, 130200, 127700, 125700, 129200, 125500, 127800, 127800, 129800, 129200, 129700, 129900, 129700, 127300, 129400, 128200, 13e4, 128400, 127700, 129500, 126900, 139500, 14e4, 135900, 140200, 104100, 101300, 105700, 106100, 105e3, 108400, 115300, 104400, 89100, 85500, 100600, 102500, 150300, 153100, 166500, 169e3, 168500, 171e3, 173500, 174300, 177300, 187100, 172400, 173e3, 178300, 182700, 186200, 173800, 169300, 179800, 184800, 178700, 176400, 156500, 150700, 159400, 160700, 156400, 152500, 155800, 162e3, 16e4, 164400, 167600, 16e4, 157e3, 154900, 155800, 156500, 156700, 156500, 151700, 144100, 141300, 136600, 130500, 129500, 127800, 128100, 126900, 127400, 127600, 128200, 132e3, 138e3, 133800, 131e3, 132300, 133e3, 132200, 131e3, 129500, 122300, 122300, 124600, 123100, 124400, 122600, 121e3, 122100, 123800, 123400, 121600, 120800, 127100, 128700, 129200, 129600, 123500, 121400, 114600, 112900, 107900, 99900, 98e3, 97600, 99300, 94400, 88900, 88600, 89700, 89800, 93200, 90600, 89600, 87800, 86100, 79700, 78700, 79300, 78300, 76900, 78200, 78600, 77900, 74500, 73200, 72700, 73300, 69400, 65500, 62700, 61200, 62300, 60800, 56900, 58100, 62900, 70100, 71900, 74800, 80900, 82e3, 90500, 89900, 90900, 86800, 85900, 85800, 83800, 78700, 74400, 74800, 76100, 79400, 77800, 73200, 71700, 71900, 70600, 72200, 78200, 82500, 85200, 88300, 85500, 81700, 82900, 76400, 71600, 72200, 73400, 73400, 77800, 81e3, 76200, 71300, 68100, 70500, 68800, 66400, 66500, 69600, 67400, 68300, 69300, 68200, 66600, 66e3, 62500, 61700, 60200, 54600, 55900, 53800, 55300, 56200, 58400, 57e3, 61200, 65100, 65400, 68800, 69100, 71100, 70200, 71700, 74800, 73100, 70600, 68400, 71e3, 68500, 67300, 66800, 67400, 67e3, 65900, 61500, 60600, 60400, 59500, 62600, 66200, 66300, 67400, 65800, 65200, 64e3, 63e3, 66200, 65800, 66100, 68800, 68700, 68100, 66400, 65400, 63300, 61700, 63300, 62900, 62800, 61200, 58800, 59100, 59800, 56e3, 52300, 55400, 59100, 59500, 60200, 62100, 60500, 59300, 59100, 57400, 60400, 62600, 62900, 61800, 62e3, 61600, 60800, 60500, 59500, 59900, 59500, 61600, 59900, 58100, 57100, 57500, 57700, 57100, 58800, 59500, 58300, 57200, 57e3, 57200, 57400, 58100, 58400, 58800, 58400, 58e3, 58400, 57100, 57700, 59300, 59400, 58700, 60600, 61700, 67200, 67700, 64e3, 61600, 63700, 63900, 64e3, 62800, 64e3, 63600, 64800, 64300, 64200, 61800, 61300, 58200, 58600, 57300, 48800, 44900, 45300, 47700, 52400, 55900, 59700, 57500, 58200, 56300, 56600, 60100, 60200, 6e4, 58600, 58600, 59600, 57300, 55100, 54e3, 52400, 52800, 50900, 54900, 58200, 56100, 55600, 55800, 57e3, 52300, 50400, 50700, 45500, 44100, 45400, 41400, 39100, 38600, 39800, 41700, 39800, 36600, 34e3, 34e3, 36600, 35700, 35100, 34700, 35600, 35500, 38100, 37200, 33300, 33700, 38300, 42300, 44700, 47e3, 46500, 47e3, 47600, 46400, 45700, 45800, 45500, 42900, 44200, 43700, 42e3, 41900, 40400, 40300, 37700, 34200, 32600, 33e3, 32500, 36500, 37700, 34700, 32900, 32900, 33400, 34900, 35500, 33100, 30600, 30200, 28600, 26700, 25100, 22700, 21900, 24e3, 25300, 29900, 33300, 32300, 32900, 32800, 30500, 29300, 27700, 29700, 28800, 29100, 29700, 28500, 27600, 28800, 29600, 28700, 28200, 27800, 29e3, 28100, 26300, 25900, 26200, 26800, 24400, 23200, 21700, 20200, 19600, 18e3, 16200, 15500, 11200, 11600, 11600, 13500, 15400, 14700, 12700, 11100, 9400, 6300, 9e3, 9e3, 6700, 5500, 5400, 7700, 9200, 10400, 14600, 17600, 16700, 18100, 17600, 15800, 16500, 18800, 22300, 25700, 23700, 25600, 27300, 30700, 34700, 36500, 39800, 36500, 35700, 40600, 44100, 42800, 42100, 41300, 43100, 43400, 40900, 42200, 44900, 46400, 49100, 50500, 54700, 50800, 47e3, 46500, 48e3, 46400, 48200, 47500, 46400, 45e3, 42200, 41900, 43800, 46300, 44900, 46500, 46100, 46300, 45500, 45900, 45800, 45500, 44100, 42900, 40800, 42100, 45200, 45100, 44500, 46400, 46800, 46800, 44600, 46100, 47100, 49400, 50100, 47800], "CHF": [23460, 27e3, 27500, 28400, 28500, 29900, 30600, 30400, 30800, 32e3, 31700, 30700, 30400, 29400, 29100, 29700, 30600, 31400, 31800, 31800, 32400, 32100, 32200, 32300, 32200, 32200, 31600, 35900, 35500, 38e3, 37700, 37900, 38700, 39300, 39200, 38e3, 36100, 34900, 34100, 33400, 32400, 32e3, 30300, 30400, 30400, 30200, 3e4, 30300, 3e4, 29800, 29100, 28500, 28300, 31400, 32200, 31400, 30600, 31600, 31700, 31700, 32900, 33200, 33e3, 32200, 31300, 30700, 30400, 29700, 29400, 30100, 30500, 30400, 30200, 29600, 28600, 28400, 28200, 28600, 29700, 31300, 31e3, 29700, 29700, 30100, 29800, 29600, 29900, 31e3, 32500, 31400, 32600, 31900, 31400, 31100, 31200, 31100, 31200, 31400, 31300, 31e3, 31e3, 31400, 31500, 32200, 32500, 33300, 34400, 34200, 35400, 36400, 38e3, 38900, 38800, 40200, 40500, 40400, 40500, 40500, 40800, 40800, 40700, 40400, 39400, 39100, 39200, 39200, 39200, 39200, 39200, 39400, 39600, 39800, 39800, 39800, 39800, 39800, 40100, 40200, 40400, 41600, 42400, 42700, 43600, 44e3, 45300, 47400, 47400, 47200, 46900, 46800, 47500, 46e3, 44800, 43200, 44500, 45200, 45500, 45900, 43900, 43500, 43700, 43500, 43400, 43500, 43500, 43400, 43800, 43300, 43300, 43800, 44e3, 46e3, 46700, 45800, 46900, 5e4, 52e3, 53700, 52300, 53400, 53400, 53300, 55500, 56600, 58800, 58600, 58700, 58100, 57600, 57400, 57500, 56800, 57e3, 55800, 55200, 54400, 52700, 53200, 53800, 54500, 53100, 51e3, 49700, 48600, 49900, 47600, 46e3, 47700, 49400, 49300, 50600, 49500, 49300, 49800, 50800, 52900, 52700, 53600, 53200, 52900, 54200, 53700, 53600, 53600, 56500, 57900, 57700, 61300, 63100, 63800, 65900, 70900, 72300, 73e3, 72800, 72300, 73600, 74100, 73200, 71900, 71700, 68300, 66600, 67900, 68700, 67600, 65100, 64500, 61800, 62100, 60800, 59600, 59300, 54e3, 52900, 51400, 51900, 52100, 51200, 50900, 49900, 48900, 46e3, 44100, 44600, 40500, 39700, 39500, 39300, 44400, 44900, 42200, 40800, 39400, 38500, 38400, 37800, 36500, 34500, 34900, 34e3, 34800, 33900, 33700, 33100, 32500, 30700, 30300, 30300, 31100, 30800, 32200, 32100, 31800, 34500, 34900, 35100, 35e3, 36e3, 40400, 40400, 44800, 47200, 51e3, 49700, 48200, 47200, 46e3, 48700, 48700, 46900, 46800, 46300, 47900, 52e3, 54700, 54800, 58500, 56200, 55100, 58400, 61300, 59900, 55700, 53900, 53500, 54900, 49600, 48400, 47700, 50500, 47300, 43500, 40800, 39e3, 38700, 37900, 38600, 38600, 41400, 40600, 41800, 42800, 42e3, 44500, 43900, 42600, 42500, 41600, 43100, 43900, 43770, 44710, 46350, 45290, 46600, 46180, 46800, 47400, 46220, 46030, 47060, 49300, 48660, 47610, 47370, 47760, 47790, 46860, 46500, 45750, 45140, 44210, 44140, 42580, 41730, 42610, 43960, 44260, 43170, 41170, 41800, 40780, 40880, 40510, 39300, 40060, 40370, 40350, 40690, 40150, 39810, 40590, 43280, 41210, 38600, 39520, 40920, 40980, 39980, 39650, 41270, 41550, 42220, 42920, 42570, 40140, 40420, 41070, 45170, 47190, 47980, 50540, 52420, 51050, 51730, 51950, 53110, 53100, 54370, 56180, 60400, 62920, 64750, 66290, 63e3, 61470, 60780, 64840, 65090, 64910, 65630, 66010, 64150, 62210, 61550, 60160, 58130, 59710, 59960, 61070, 61980, 66980, 66370, 63700, 61750, 61320, 66760, 65450, 68610, 69240, 68670, 68540, 62920, 60920, 60630, 56800, 55390, 49070, 46880, 48450, 48460, 45660, 45460, 44790, 44550, 42080, 42470, 41360, 42060, 44650, 46340, 50620, 50460, 53340, 52730, 54920, 56360, 55940, 53680, 53040, 53220, 53250, 51790, 50330, 48730, 49360, 48590, 47300, 45550, 43800, 40570, 40900, 44370, 43580, 44060, 43290, 46820, 46270, 45610, 44670, 42560, 41660, 41910, 41250, 39590, 35170, 38530, 37690, 35860, 35220, 35850, 36920, 37040, 37190, 36920, 34450, 30840, 29640, 31090, 33440, 31790, 33080, 31900, 29880, 30860, 29140, 26590, 27100, 25550, 25500, 26040, 25340, 27200, 29370, 30440, 31690, 34270, 36250, 36900, 36170, 37840, 38680, 41550, 40760, 41900, 40080, 39760, 38400, 39540, 39270, 37710, 35520, 34970, 34920, 33270, 35290, 35560, 33830, 33570, 33170, 33020, 30050, 32610, 35550, 35900, 36100, 36360, 35280, 34650, 32990, 32480, 31920, 27610, 28630, 27990, 23960, 23960, 23750, 25370, 26590, 23580, 26070, 26660, 28750, 27770, 28820, 29930, 27800, 28520, 26810, 26320, 28090, 28880, 30400, 29570, 28250, 27500, 26230, 24430, 23820, 22490, 23810, 23550, 20740, 20140, 19990, 19550, 19280, 19500, 20970, 21840, 19600, 21530, 22520, 25170, 27520, 27e3, 28480, 27420, 25470, 23690, 24950, 23410, 24890, 26190, 25560, 27020, 28010, 30320, 31940, 31080, 30490, 30560, 29870, 29060, 31110, 29390, 30590, 30330, 32420, 32840, 32900, 31660, 29420, 26690, 27640, 22260, 21480, 22210, 21740, 21750, 21960, 25360, 24780, 21920, 21240, 21550, 22070, 20020, 19720, 20100, 19310, 19410, 18650, 15730, 15090, 15e3, 11920, 13720, 14580, 15580, 16740, 18180, 18970, 19310, 20830, 18490, 17390, 14360, 11330, 10030, 10820, 9450, 7400, 7350, 7200, 8540, 7350, 6100, 6780, 5610, 5690, 5990, 5970, 5300, 5570, 7890, 7210, 7470, 6120, 7600, 10600, 10970, 11420, 11100, 10700, 10310, 12530, 9830, 9510, 9550, 8600, 7700, 7140, 6160, 5290, 5890, 5580, 4130, 3750, -670, 150, -10, 400, -310, 1010, -350, -1240, -1e3, -2720, -3110, -390, -2990, -4530, -3870, -2450, -2980, -5080, -5430, -4620, -5220, -3620, -1300, -1350, -720, -2130, -1e3, -960, -1450, -250, 600, -1140, 170, -290, -530, -950, 1030, 1160, 540, 1200, -80, -120, 420, -320, 1130, 710, -150, -1540, -2100, -2360, -3520, -2670, -4450, -4820, -6540, -9750, -7e3, -5110, -5800, -4560, -6980, -8320, -3680, -4870, -4710, -4390, -5290, -4100, -5e3, -5180, -5090, -5250, -4540, -2290, -2670, -2100, -1340, -2e3, -3730, -3470, -1660, -460, -2340, -1270, 450, 2630, 6770, 8240, 7790, 11490, 5200, 7860, 11630, 11200, 10550, 15650, 12570, 14460, 12270, 10800, 8480, 9660, 9790, 9520, 10870, 10460, 8220, 6560, 8300, 8280, 6390, 6930, 9150, 5590, 4500, 4510, 4100, 4510, 2890, 3170, 3830, 3960, 5140, 3260, 2590, 4100, 3780, 3200, 2e3, 1800, 1900, 3300, 2700, 2500, 4e3, 4500, 4400, 3100, 4800, 4700, 5900, 5100, 5800] };
var aaa = [["2004-09-01", 4.10469], ["2004-10-01", 3.99993], ["2004-11-01", 3.89116], ["2004-12-01", 3.67326], ["2005-01-01", 3.59703], ["2005-02-01", 3.57067], ["2005-03-01", 3.73429], ["2005-04-01", 3.54711], ["2005-05-01", 3.39886], ["2005-06-01", 3.23884], ["2005-07-01", 3.26738], ["2005-08-01", 3.27703], ["2005-09-01", 3.11468], ["2005-10-01", 3.27571], ["2005-11-01", 3.48183], ["2005-12-01", 3.36564], ["2006-01-01", 3.33453], ["2006-02-01", 3.47917], ["2006-03-01", 3.64591], ["2006-04-01", 3.92359], ["2006-05-01", 3.97673], ["2006-06-01", 3.98195], ["2006-07-01", 3.99726], ["2006-08-01", 3.87152], ["2006-09-01", 3.73572], ["2006-10-01", 3.71648], ["2006-11-01", 3.68766], ["2006-12-01", 3.74981], ["2007-01-01", 3.9841], ["2007-02-01", 4.01533], ["2007-03-01", 3.9243], ["2007-04-01", 4.1299], ["2007-05-01", 4.2515], ["2007-06-01", 4.52604], ["2007-07-01", 4.4905], ["2007-08-01", 4.32323], ["2007-09-01", 4.28802], ["2007-10-01", 4.32764], ["2007-11-01", 4.1833], ["2007-12-01", 4.30625], ["2008-01-01", 4.13738], ["2008-02-01", 4.07957], ["2008-03-01", 4.03956], ["2008-04-01", 4.24039], ["2008-05-01", 4.36987], ["2008-06-01", 4.66717], ["2008-07-01", 4.62741], ["2008-08-01", 4.37604], ["2008-09-01", 4.35361], ["2008-10-01", 4.24776], ["2008-11-01", 4.05831], ["2008-12-01", 3.7138], ["2009-01-01", 3.82039], ["2009-02-01", 3.9039], ["2009-03-01", 3.85044], ["2009-04-01", 3.84195], ["2009-05-01", 3.96725], ["2009-06-01", 4.1157], ["2009-07-01", 3.91294], ["2009-08-01", 3.72731], ["2009-09-01", 3.72606], ["2009-10-01", 3.68752], ["2009-11-01", 3.67689], ["2009-12-01", 3.62831], ["2010-01-01", 3.68006], ["2010-02-01", 3.5703], ["2010-03-01", 3.50511], ["2010-04-01", 3.47044], ["2010-05-01", 3.20213], ["2010-06-01", 3.08204], ["2010-07-01", 3.00437], ["2010-08-01", 2.70931], ["2010-09-01", 2.68636], ["2010-10-01", 2.72897], ["2010-11-01", 2.91957], ["2010-12-01", 3.325], ["2011-01-01", 3.40773], ["2011-02-01", 3.5467], ["2011-03-01", 3.5523], ["2011-04-01", 3.65342], ["2011-05-01", 3.42966], ["2011-06-01", 3.35087], ["2011-07-01", 3.24276], ["2011-08-01", 2.82719], ["2011-09-01", 2.49506], ["2011-10-01", 2.71704], ["2011-11-01", 2.88968], ["2011-12-01", 2.76493], ["2012-01-01", 2.70086], ["2012-02-01", 2.64609], ["2012-03-01", 2.62587], ["2012-04-01", 2.55539], ["2012-05-01", 2.22557], ["2012-06-01", 2.12874], ["2012-07-01", 1.95619], ["2012-08-01", 1.91844], ["2012-09-01", 2.02738], ["2012-10-01", 1.97823], ["2012-11-01", 1.85747], ["2012-12-01", 1.76536], ["2013-01-01", 1.92817], ["2013-02-01", 1.98179], ["2013-03-01", 1.82612], ["2013-04-01", 1.63621], ["2013-05-01", 1.69712], ["2013-06-01", 1.97592], ["2013-07-01", 1.95182], ["2013-08-01", 2.08155], ["2013-09-01", 2.20508], ["2013-10-01", 2.08308], ["2013-11-01", 2.00022], ["2013-12-01", 2.12771], ["2014-01-01", 2.08546], ["2014-02-01", 1.90469], ["2014-03-01", 1.83778], ["2014-04-01", 1.77231], ["2014-05-01", 1.62391], ["2014-06-01", 1.53833], ["2014-07-01", 1.35699], ["2014-08-01", 1.17042], ["2014-09-01", 1.12732], ["2014-10-01", 1.00257], ["2014-11-01", 0.90802], ["2014-12-01", 0.75688], ["2015-01-01", 0.51244], ["2015-02-01", 0.40904], ["2015-03-01", 0.30879], ["2015-04-01", 0.22727], ["2015-05-01", 0.67488], ["2015-06-01", 0.9556], ["2015-07-01", 0.88073], ["2015-08-01", 0.74379], ["2015-09-01", 0.77583], ["2015-10-01", 0.64886], ["2015-11-01", 0.65901], ["2015-12-01", 0.70706], ["2016-01-01", 0.62082], ["2016-02-01", 0.33862], ["2016-03-01", 0.31722], ["2016-04-01", 0.24406], ["2016-05-01", 0.21716], ["2016-06-01", 0.05059], ["2016-07-01", -0.10233], ["2016-08-01", -0.11759], ["2016-09-01", -0.07441], ["2016-10-01", 0.01469], ["2016-11-01", 0.25433], ["2016-12-01", 0.34944], ["2017-01-01", 0.37872], ["2017-02-01", 0.3777], ["2017-03-01", 0.43228], ["2017-04-01", 0.31804], ["2017-05-01", 0.43617], ["2017-06-01", 0.36976], ["2017-07-01", 0.58441], ["2017-08-01", 0.45029], ["2017-09-01", 0.44923], ["2017-10-01", 0.4845], ["2017-11-01", 0.4311], ["2017-12-01", 0.42004], ["2018-01-01", 0.60501], ["2018-02-01", 0.76936], ["2018-03-01", 0.64311], ["2018-04-01", 0.60224], ["2018-05-01", 0.5808], ["2018-06-01", 0.47288], ["2018-07-01", 0.38822], ["2018-08-01", 0.38955], ["2018-09-01", 0.47652], ["2018-10-01", 0.51139], ["2018-11-01", 0.44369], ["2018-12-01", 0.31648], ["2019-01-01", 0.25336], ["2019-02-01", 0.16963], ["2019-03-01", 0.10745], ["2019-04-01", 0.05713], ["2019-05-01", -0.02598], ["2019-06-01", -0.20622], ["2019-07-01", -0.29567], ["2019-08-01", -0.58772], ["2019-09-01", -0.52734], ["2019-10-01", -0.40349], ["2019-11-01", -0.27957], ["2019-12-01", -0.21794], ["2020-01-01", -0.24008], ["2020-02-01", -0.39271], ["2020-03-01", -0.45848], ["2020-04-01", -0.34638], ["2020-05-01", -0.40277], ["2020-06-01", -0.34598], ["2020-07-01", -0.43183], ["2020-08-01", -0.44516], ["2020-09-01", -0.46169], ["2020-10-01", -0.54475], ["2020-11-01", -0.55018], ["2020-12-01", -0.56064], ["2021-01-01", -0.53598], ["2021-02-01", -0.37907], ["2021-03-01", -0.30023], ["2021-04-01", -0.24723], ["2021-05-01", -0.1342], ["2021-06-01", -0.19076], ["2021-07-01", -0.34917], ["2021-08-01", -0.45727], ["2021-09-01", -0.29038], ["2021-10-01", -0.12797], ["2021-11-01", -0.24207], ["2021-12-01", -0.30136], ["2022-01-01", -0.06487], ["2022-02-01", 0.23908], ["2022-03-01", 0.36373], ["2022-04-01", 0.82485], ["2022-05-01", 1.05713], ["2022-06-01", 1.57968], ["2022-07-01", 1.22975], ["2022-08-01", 1.16766], ["2022-09-01", 1.86359], ["2022-10-01", 2.30213], ["2022-11-01", 2.16715], ["2022-12-01", 2.16643], ["2023-01-01", 2.27026], ["2023-02-01", 2.4575], ["2023-03-01", 2.46802], ["2023-04-01", 2.47034], ["2023-05-01", 2.45478], ["2023-06-01", 2.47796], ["2023-07-01", 2.55592], ["2023-08-01", 2.64605], ["2023-09-01", 2.76405], ["2023-10-01", 2.90846], ["2023-11-01", 2.67204], ["2023-12-01", 2.19565], ["2024-01-01", 2.28903], ["2024-02-01", 2.43051], ["2024-03-01", 2.41479], ["2024-04-01", 2.53464], ["2024-05-01", 2.58761], ["2024-06-01", 2.54869], ["2024-07-01", 2.50494], ["2024-08-01", 2.3257], ["2024-09-01", 2.29085], ["2024-10-01", 2.36194], ["2024-11-01", 2.40998], ["2024-12-01", 2.2849], ["2025-01-01", 2.59933], ["2025-02-01", 2.50475], ["2025-03-01", 2.84339], ["2025-04-01", 2.63631], ["2025-05-01", 2.67238], ["2025-06-01", 2.63083], ["2025-07-01", 2.73151], ["2025-08-01", 2.77772], ["2025-09-01", 2.78636], ["2025-10-01", 2.71259], ["2025-11-01", 2.76036], ["2025-12-01", 2.92444], ["2026-01-01", 2.91602], ["2026-02-01", 2.83638], ["2026-03-01", 2.98085], ["2026-04-01", 3.07526], ["2026-05-01", 3.09717], ["2026-06-01", 3.01708], ["2026-07-01", 3.13478], ["2026-08-01", 3.22454], ["2026-09-01", 3.48935], ["2026-10-01", 3.45226], ["2026-11-01", 3.34218]];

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
  let previous2 = 0;
  for (const point of rows) {
    const ts = Date.parse(point?.date);
    if (!Number.isFinite(ts) || ts > now || ts <= previous2 || new Date(ts).toISOString().slice(0, 10) !== point.date || !Number.isFinite(point.value)) return [];
    previous2 = ts;
  }
  return now - previous2 > (id === "DHHNGSP" ? 9 : 16) * day ? [] : rows;
}
function readBatch(batch2, id, now = Date.now()) {
  const age = now - Date.parse(batch2?.generatedAt);
  return age >= 0 && age <= 24 * 36e5 ? verifiedRows(id, batch2?.fred?.[id], now) : [];
}
var pending2;
var until = 0;
async function backupSeries(id) {
  if (!monitored.some((x) => x === id)) return [];
  if (!pending2 || Date.now() > until) {
    until = Date.now() + 6e4;
    pending2 = fetchJson(
      "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json",
      { timeoutMs: 1e4, retries: 0 }
    ).catch(() => null);
  }
  const batch2 = await pending2;
  return batch2 ? readBatch(batch2, id) : [];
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
    const row2 = {};
    head.forEach((h, i) => {
      const v = toNum(cells2[i]);
      if (i && v !== null) row2[h.replace(/\s+/g, "")] = v;
    });
    out.set(`${m[3]}-${m[1]}-${m[2]}`, row2);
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
  const pending6 = pendingCurves.get(kind);
  if (pending6) return pending6;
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
  const day5 = 864e5;
  const today = Date.UTC(field("year"), field("month") - 1, field("day"));
  const weekday = (new Date(today).getUTCDay() + 6) % 7;
  const beforeRelease = weekday === 0 && field("hour") * 60 + field("minute") < 975;
  const week = today - (weekday + (beforeRelease ? 14 : 7)) * day5;
  return stamp >= week + 3 * day5;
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
  let points2 = [];
  let err = null;
  try {
    points2 = await fetchSeries(id, start);
  } catch (e) {
    err = e;
  }
  const current = (rows) => currentFred(id, rows);
  if (!current(points2) && (id.startsWith("DEX") || ["NFCI", "WALCL", "DTWEXBGS", "DCOILWTICO", "DHHNGSP", "BAMLH0A0HYM2"].includes(id))) {
    try {
      const csv = await fetchText("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id + (id === "DTWEXBGS" || id === "DHHNGSP" ? "&cosd=" + start.slice(0, 4) + "-01-01" : ""), { timeoutMs: 1e4, retries: 0 });
      if (csv.split(/\r?\n/, 1)[0].split(",")[1]?.trim() !== id) throw Error("FRED export series mismatch");
      const rows = parseFredCsv(csv).filter((p) => p.date >= start);
      if (current(rows)) points2 = rows;
    } catch {
    }
  }
  if (!current(points2)) {
    points2 = await backupSeries(id);
    if (current(points2)) relayed.add(id);
    else {
      points2 = [];
      relayed.delete(id);
    }
  } else relayed.delete(id);
  if (points2.length) fredFallbackUsed.delete(id);
  if (!points2.length && id === "DCOILWTICO") {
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
      if (date >= start) points2.push({ date, value: price });
    }
    if (points2.length) fredFallbackUsed.add(id);
  }
  if (!points2.length && (id === "DGS2" || id === "DGS10")) {
    const curve = await treasuryCurve("daily_treasury_yield_curve");
    const key = id === "DGS2" ? "2YR" : "10YR";
    points2 = sortPts(new Map([...curve].filter(([, row2]) => Number.isFinite(row2[key])).map(([date, row2]) => [date, row2[key]])));
    if (points2.length) fredFallbackUsed.add(id);
  }
  if (!points2.length && id === "T10Y2Y") {
    const [a, b] = await Promise.all([getFredSeries("DGS10", years), getFredSeries("DGS2", years)]);
    const two = new Map(b.map((p) => [p.date, p.value]));
    points2 = a.filter((p) => two.has(p.date)).map((p) => ({ date: p.date, value: +(p.value - two.get(p.date)).toFixed(3) }));
    if (points2.length) fredFallbackUsed.add(id);
  }
  if (!points2.length && (id === "DFII10" || id === "T10YIE" || id === "T5YIFR")) {
    try {
      points2 = await treasuryFallback(id);
      if (points2.length) fredFallbackUsed.add(id);
    } catch {
    }
  }
  if (!points2.length && id === "NFCI") {
    try {
      points2 = await nfciFallback();
      if (points2.length) fredFallbackUsed.add(id);
    } catch {
    }
  }
  const twin = YAHOO_TWIN[id];
  if (!points2.length && twin) {
    points2 = await fetchYahooDaily(twin.sym, years);
    if (points2.length) fredFallbackUsed.add(id);
  }
  if (!current(points2)) throw err || Error("Missing or dated series " + id);
  if (hit && current(hit.points) && hit.points.at(-1).date > points2.at(-1).date) {
    throw Error("Earlier release rejected for " + id);
  }
  cache.set(id, { at: Date.now(), points: points2 });
  return points2;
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
function latest(points2) {
  return points2.length ? points2[points2.length - 1] : null;
}
function valueDaysAgo(points2, days2) {
  const last2 = latest(points2);
  if (!last2) return null;
  const target = new Date(last2.date).getTime() - days2 * 864e5;
  for (let i = points2.length - 1; i >= 0; i--) {
    if (new Date(points2[i].date).getTime() <= target) return points2[i];
  }
  return null;
}
function zScore(points2, window = 252) {
  if (points2.length < 30) return null;
  const slice = points2.slice(-window);
  const vals = slice.map((p) => p.value);
  const mean2 = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean2) ** 2, 0) / vals.length);
  if (!sd) return null;
  return (vals[vals.length - 1] - mean2) / sd;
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
var TTL2 = 3 * 60 * 60 * 1e3;
var DAYS = 400;
var yieldSourceOf = (ccy) => origin.get(ccy) || "";
function getYield(ccy, tenor) {
  return store.get(`${ccy}_${tenor}`) || [];
}
var MONTHS = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
var sinceIso = () => new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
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
    if (a) d = `${a[3]}-${MONTHS[a[2].toLowerCase()]}-${a[1].padStart(2, "0")}`;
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
    if (plausible(v)) out.set(`${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`, v);
  }
  return out;
}
async function loadGbp() {
  const from = new Date(Date.now() - DAYS * 864e5);
  const f = `${String(from.getUTCDate()).padStart(2, "0")}/${Object.keys(MONTHS)[from.getUTCMonth()].replace(/^./, (x) => x.toUpperCase())}/${from.getUTCFullYear()}`;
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
  if (!force && Date.now() - lastRun < TTL2 && store.size) return;
  lastRun = Date.now();
  const failed4 = [];
  await Promise.all(LOADERS.map(async ([ccy, fn]) => {
    try {
      await fn();
    } catch (e) {
      failed4.push(`${ccy}: ${e?.message || e}`);
    }
  }));
  const have = new Set([...store.keys()].map((k) => k.split("_")[0]));
  const missing = LOADERS.map(([c]) => c).filter((c) => !have.has(c));
  setSourceNote(YIELDS_SOURCE_ID, `Live for ${[...have].sort().join(", ") || "none"}${missing.length ? `; unavailable right now: ${missing.join(", ")}` : ""}${failed4.length ? ` [${failed4.map((f) => f.slice(0, 90)).join(" | ")}]` : ""}. AUD, CHF and NZD arrive through a GitHub collector (RBA table F2 and TradingView daily closes) because those publishers block the small production host. ${jpyInfo}`);
  if (have.size) markSuccess(YIELDS_SOURCE_ID, store.size);
  else markFailure(YIELDS_SOURCE_ID, failed4.join(" | ") || "no data");
}

// server/macro/bondHistory.ts
var countries = { USD: "US", EUR: "EZ", GBP: "GB", JPY: "JP", CAD: "CA", AUD: "AU", NZD: "NZ", CHF: "CH" };
var day2 = 864e5;
function validPoints(rows, now, monthly2 = false) {
  const map = /* @__PURE__ */ new Map();
  for (const { date, value } of rows) {
    const at = Date.parse(date);
    if (!Number.isFinite(at) || at > now || new Date(at).toISOString().slice(0, 10) !== date || !Number.isFinite(value) || value < -5 || value > 30 || monthly2 && !date.endsWith("-01")) continue;
    map.set(date, value);
  }
  return Array.from(map, ([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}
function seedPoints(code) {
  const [start, ...values] = seed2[code];
  return values.flatMap((n, i) => n === null ? [] : [{ date: new Date(Date.UTC(0 + Math.floor((start + i) / 12), (start + i) % 12, 1)).toISOString().slice(0, 10), value: n / 1e4 }]);
}
function euroMonths(daily, now) {
  const month = new Date(now).toISOString().slice(0, 7);
  const groups = /* @__PURE__ */ new Map();
  for (const [date, value] of daily) {
    const key = date.slice(0, 7);
    if (key >= month) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  }
  return validPoints([...groups].filter(([, v]) => v.length >= 15).map(([m, v]) => ({ date: m + "-01", value: v.reduce((a, b) => a + b, 0) / v.length })), now, true);
}
function monthlyUrl(id) {
  return id.startsWith("YC.") ? "https://data-api.ecb.europa.eu/service/data/YC/" + id.slice(3) + "?startPeriod=2026-10-01&format=csvdata" : "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id;
}
var seriesFor = (code) => code === "EUR" ? "YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y" : "IRLTLT01" + countries[code] + "M156N";
async function fetchMonths(code, now) {
  const id = seriesFor(code);
  const response = await fetch(monthlyUrl(id), { signal: AbortSignal.timeout(45e3) });
  if (!response.ok) throw Error("Yield publisher offline");
  const csv = await response.text();
  if (code === "EUR") {
    if (!csv.includes("\n" + id + ",")) throw Error("Unexpected curve");
    return euroMonths(parseEcb(csv), now);
  }
  if (csv.split(/\r?\n/, 1)[0] !== "observation_date," + id) throw Error("Unexpected benchmark");
  return validPoints(parseFredCsv(csv), now, true);
}
var batch;
var again = 0;
var loading;
function backup(now) {
  if (now >= again && !loading) loading = (async () => {
    try {
      const res = await fetch("https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json", { signal: AbortSignal.timeout(45e3) });
      if (!res.ok) throw Error();
      const data2 = await res.json();
      const at = Date.parse(data2.generatedAt);
      if (!Number.isFinite(at) || at > now + 3e5 || now - at > 4 * day2 || batch && at < Date.parse(batch.generatedAt)) throw Error();
      batch = data2;
      again = now + 18e5;
    } catch {
      again = now + 18e4;
    }
  })().finally(() => {
    loading = void 0;
  });
  return batch;
}
var cache2 = /* @__PURE__ */ new Map();
function bondHistory(code, now = Date.now()) {
  if (!Object.hasOwn(countries, code)) return null;
  const euro = code === "EUR";
  const id = seriesFor(code);
  if (!cache2.has(code)) cache2.set(code, { rows: validPoints(euro ? aaa.map(([date, value]) => ({ date, value })) : seedPoints(code), now, true), checked: 0, retry: 0, failed: false });
  const state = cache2.get(code);
  if (now >= state.retry && !state.pending) {
    state.pending = (async () => {
      try {
        const fresh = await fetchMonths(code, now);
        if (!fresh.length) throw Error();
        const rows = validPoints(euro ? [...state.rows, ...fresh] : fresh, now, true);
        if (rows.length < state.rows.length * 0.98 || !rows.length || rows.at(-1).date < (state.rows.at(-1)?.date || "")) throw Error();
        state.rows = rows;
        state.checked = Date.now();
        state.retry = state.checked + 6 * 36e5;
        state.failed = false;
      } catch {
        state.failed = true;
        state.retry = Date.now() + 3e5;
      }
    })().finally(() => {
      state.pending = void 0;
    });
  }
  const read = (tenor) => validPoints(code === "USD" ? getCachedFred(tenor === "2Y" ? "DGS2" : "DGS10") : getYield(code, tenor), now).at(-1) ?? null;
  const copy = backup(now);
  const m = copy?.monthly?.[code];
  if (Array.isArray(m) && Date.parse(copy.generatedAt) > state.checked) {
    const current = validPoints(m, now, true);
    if (current.length && (!state.rows.length || current.at(-1).date >= state.rows.at(-1).date)) {
      state.rows = validPoints([...state.rows, ...current], now, true);
      state.checked = Date.parse(copy.generatedAt);
      state.failed = false;
    }
  }
  let ten = read("10Y"), two = read("2Y"), source3 = code === "USD" ? "US Treasury" : yieldSourceOf(code);
  const curve = code === "USD" ? latestCurve() : null;
  if (curve && curve.date >= (ten?.date || "") && curve.date >= (two?.date || "")) {
    ten = { date: curve.date, value: curve.ten };
    two = { date: curve.date, value: curve.two };
  }
  const pair = copy?.daily?.[code];
  if (pair?.two && pair.ten && pair.ten.date === pair.two.date && (pair.ten.date > (ten?.date || "") || (!two || two.date !== ten?.date) && pair.ten.date === ten?.date) && pair.two.date >= (two?.date || "") && validPoints([pair.ten], now).length && validPoints([pair.two], now).length) {
    ten = pair.ten;
    two = pair.two;
    source3 = pair.source + " \xB7 snapshot";
  }
  return {
    code,
    id,
    archive: euro ? seedPoints("EUR") : null,
    ten,
    two,
    source: source3,
    spread: ten && two && ten.date === two.date ? Math.round((ten.value - two.value) * 100) : null,
    rows: state.rows,
    checked: state.checked,
    pending: !!state.pending || !!loading,
    failed: state.failed,
    delayed: !state.rows.length || now - Date.parse(state.rows.at(-1).date) > 80 * day2
  };
}

// server/macro/decisionSeed.ts
var dates = { "asOf": "2026-12-19T22:11:58.849Z", "source": "https://interestratedecision.com/about/", "licence": "Free to reuse with a link to https://interestratedecision.com", "rates": [{ "bank": "fed", "name": "Federal Reserve", "rateName": "federal funds rate (target range)", "rate": 4.25, "rangeLow": 4, "lastChange": "2026-12-09T19:00:00.000Z", "nextDecision": "2027-01-27T19:00:00.000Z", "page": "https://interestratedecision.com/fed/", "history": "https://interestratedecision.com/fed/rate-history.csv" }, { "bank": "ecb", "name": "European Central Bank", "rateName": "deposit facility rate", "rate": 2.75, "lastChange": "2026-12-17T13:15:00.000Z", "nextDecision": "2027-02-04T13:15:00.000Z", "page": "https://interestratedecision.com/ecb/", "history": "https://interestratedecision.com/ecb/rate-history.csv" }, { "bank": "boe", "name": "Bank of England", "rateName": "Bank Rate", "rate": 4, "lastChange": "2026-11-05T12:00:00.000Z", "nextDecision": "2027-02-04T12:00:00.000Z", "page": "https://interestratedecision.com/boe/", "history": "https://interestratedecision.com/boe/rate-history.csv" }, { "bank": "boj", "name": "Bank of Japan", "rateName": "short-term policy interest rate", "rate": 1.5, "lastChange": "2026-12-18T02:54:06.843Z", "nextDecision": "2027-01-22T03:00:00.000Z", "page": "https://interestratedecision.com/boj/", "history": "https://interestratedecision.com/boj/rate-history.csv" }, { "bank": "boc", "name": "Bank of Canada", "rateName": "overnight rate target", "rate": 2.75, "lastChange": "2026-12-09T14:45:00.000Z", "nextDecision": "2027-01-27T14:45:00.000Z", "page": "https://interestratedecision.com/boc/", "history": "https://interestratedecision.com/boc/rate-history.csv" }, { "bank": "rba", "name": "Reserve Bank of Australia", "rateName": "cash rate target", "rate": 4.85, "lastChange": "2026-11-03T03:30:00.000Z", "nextDecision": "2027-02-09T03:30:00.000Z", "page": "https://interestratedecision.com/rba/", "history": "https://interestratedecision.com/rba/rate-history.csv" }, { "bank": "rbnz", "name": "Reserve Bank of New Zealand", "rateName": "Official Cash Rate (OCR)", "rate": 3, "lastChange": "2026-12-09T01:00:00.000Z", "nextDecision": "2027-02-10T01:00:00.000Z", "page": "https://interestratedecision.com/rbnz/", "history": "https://interestratedecision.com/rbnz/rate-history.csv" }, { "bank": "snb", "name": "Swiss National Bank", "rateName": "SNB policy rate", "rate": 0, "lastChange": "2025-06-19T07:30:00.000Z", "nextDecision": "2027-03-18T08:30:00.000Z", "page": "https://interestratedecision.com/snb/", "history": "https://interestratedecision.com/snb/rate-history.csv" }, { "bank": "norges", "name": "Norges Bank", "rateName": "policy rate", "rate": 4.5, "lastChange": "2026-09-24T08:00:00.000Z", "nextDecision": "2027-01-21T09:00:00.000Z", "page": "https://interestratedecision.com/norges/", "history": "https://interestratedecision.com/norges/rate-history.csv" }, { "bank": "riksbank", "name": "Sveriges Riksbank", "rateName": "policy rate", "rate": 2, "lastChange": "2026-11-04T08:30:00.000Z", "nextDecision": "2027-02-03T08:30:00.000Z", "page": "https://interestratedecision.com/riksbank/", "history": "https://interestratedecision.com/riksbank/rate-history.csv" }] };
var records = "fed 2008-01-22 3.5\nfed 2008-01-30 3\nfed 2008-03-18 2.25\nfed 2008-04-30 2\nfed 2008-06-25 2\nfed 2008-08-05 2\nfed 2008-09-16 2\nfed 2008-10-08 1.5\nfed 2008-10-29 1\nfed 2008-12-16 0.25\nfed 2009-01-28 0.25\nfed 2009-03-18 0.25\nfed 2009-04-29 0.25\nfed 2009-06-24 0.25\nfed 2009-08-12 0.25\nfed 2009-09-23 0.25\nfed 2009-11-04 0.25\nfed 2009-12-16 0.25\nfed 2010-01-27 0.25\nfed 2010-03-16 0.25\nfed 2010-04-28 0.25\nfed 2010-06-23 0.25\nfed 2010-08-10 0.25\nfed 2010-09-21 0.25\nfed 2010-11-03 0.25\nfed 2010-12-14 0.25\nfed 2011-01-26 0.25\nfed 2011-03-15 0.25\nfed 2011-04-27 0.25\nfed 2011-06-22 0.25\nfed 2011-08-09 0.25\nfed 2011-09-21 0.25\nfed 2011-11-02 0.25\nfed 2011-12-13 0.25\nfed 2012-01-25 0.25\nfed 2012-03-13 0.25\nfed 2012-04-25 0.25\nfed 2012-06-20 0.25\nfed 2012-08-01 0.25\nfed 2012-09-13 0.25\nfed 2012-10-24 0.25\nfed 2012-12-12 0.25\nfed 2013-01-30 0.25\nfed 2013-03-20 0.25\nfed 2013-05-01 0.25\nfed 2013-06-19 0.25\nfed 2013-07-31 0.25\nfed 2013-09-18 0.25\nfed 2013-10-30 0.25\nfed 2013-12-18 0.25\nfed 2014-01-29 0.25\nfed 2014-03-19 0.25\nfed 2014-04-30 0.25\nfed 2014-06-18 0.25\nfed 2014-07-30 0.25\nfed 2014-09-17 0.25\nfed 2014-10-29 0.25\nfed 2014-12-17 0.25\nfed 2015-01-28 0.25\nfed 2015-03-18 0.25\nfed 2015-04-29 0.25\nfed 2015-06-17 0.25\nfed 2015-07-29 0.25\nfed 2015-09-17 0.25\nfed 2015-10-28 0.25\nfed 2015-12-16 0.5\nfed 2016-01-27 0.5\nfed 2016-03-16 0.5\nfed 2016-04-27 0.5\nfed 2016-06-15 0.5\nfed 2016-07-27 0.5\nfed 2016-09-21 0.5\nfed 2016-11-02 0.5\nfed 2016-12-14 0.75\nfed 2017-02-01 0.75\nfed 2017-03-15 1\nfed 2017-05-03 1\nfed 2017-06-14 1.25\nfed 2017-07-26 1.25\nfed 2017-09-20 1.25\nfed 2017-11-01 1.25\nfed 2017-12-13 1.5\nfed 2018-01-31 1.5\nfed 2018-03-21 1.75\nfed 2018-05-02 1.75\nfed 2018-06-13 2\nfed 2018-08-01 2\nfed 2018-09-26 2.25\nfed 2018-11-08 2.25\nfed 2018-12-19 2.5\nfed 2019-01-30 2.5\nfed 2019-03-20 2.5\nfed 2019-05-01 2.5\nfed 2019-06-19 2.5\nfed 2019-07-31 2.25\nfed 2019-09-18 2\nfed 2019-10-30 1.75\nfed 2019-12-11 1.75\nfed 2020-01-29 1.75\nfed 2020-03-03 1.25\nfed 2020-03-15 0.25\nfed 2020-04-29 0.25\nfed 2020-06-10 0.25\nfed 2020-07-29 0.25\nfed 2020-09-16 0.25\nfed 2020-11-05 0.25\nfed 2020-12-16 0.25\nfed 2021-01-27 0.25\nfed 2021-03-17 0.25\nfed 2021-04-28 0.25\nfed 2021-06-16 0.25\nfed 2021-07-28 0.25\nfed 2021-09-22 0.25\nfed 2021-11-03 0.25\nfed 2021-12-15 0.25\nfed 2022-01-26 0.25\nfed 2022-03-16 0.5\nfed 2022-05-04 1\nfed 2022-06-15 1.75\nfed 2022-07-27 2.5\nfed 2022-09-21 3.25\nfed 2022-11-02 4\nfed 2022-12-14 4.5\nfed 2023-02-01 4.75\nfed 2023-03-22 5\nfed 2023-05-03 5.25\nfed 2023-06-14 5.25\nfed 2023-07-26 5.5\nfed 2023-09-20 5.5\nfed 2023-11-01 5.5\nfed 2023-12-13 5.5\nfed 2024-01-31 5.5\nfed 2024-03-20 5.5\nfed 2024-05-01 5.5\nfed 2024-06-12 5.5\nfed 2024-07-31 5.5\nfed 2024-09-18 5\nfed 2024-11-07 4.75\nfed 2024-12-18 4.5\nfed 2025-01-29 4.5\nfed 2025-03-19 4.5\nfed 2025-05-07 4.5\nfed 2025-06-18 4.5\nfed 2025-07-30 4.5\nfed 2025-09-17 4.25\nfed 2025-10-29 4\nfed 2025-12-10 3.75\nfed 2026-01-28 3.75\nfed 2026-03-18 3.75\nfed 2026-04-29 3.75\nfed 2026-06-17 3.75\nfed 2026-07-29 3.75\nfed 2026-09-16 4\nfed 2026-10-28 4\nfed 2026-12-09 4.25\necb 2015-03-05 -0.2\necb 2015-04-15 -0.2\necb 2015-06-03 -0.2\necb 2015-07-16 -0.2\necb 2015-09-03 -0.2\necb 2015-10-22 -0.2\necb 2015-12-03 -0.3\necb 2016-01-21 -0.3\necb 2016-03-10 -0.4\necb 2016-04-21 -0.4\necb 2016-06-02 -0.4\necb 2016-07-21 -0.4\necb 2016-09-08 -0.4\necb 2016-10-20 -0.4\necb 2016-12-08 -0.4\necb 2017-01-19 -0.4\necb 2017-03-09 -0.4\necb 2017-04-27 -0.4\necb 2017-06-08 -0.4\necb 2017-07-20 -0.4\necb 2017-09-07 -0.4\necb 2017-10-26 -0.4\necb 2017-12-14 -0.4\necb 2018-01-25 -0.4\necb 2018-03-08 -0.4\necb 2018-04-26 -0.4\necb 2018-06-14 -0.4\necb 2018-07-26 -0.4\necb 2018-09-13 -0.4\necb 2018-10-25 -0.4\necb 2018-12-13 -0.4\necb 2019-01-24 -0.4\necb 2019-03-07 -0.4\necb 2019-04-10 -0.4\necb 2019-06-06 -0.4\necb 2019-07-25 -0.4\necb 2019-09-12 -0.5\necb 2019-10-24 -0.5\necb 2019-12-12 -0.5\necb 2020-01-23 -0.5\necb 2020-03-12 -0.5\necb 2020-04-30 -0.5\necb 2020-06-04 -0.5\necb 2020-07-16 -0.5\necb 2020-09-10 -0.5\necb 2020-10-29 -0.5\necb 2020-12-10 -0.5\necb 2021-01-21 -0.5\necb 2021-03-11 -0.5\necb 2021-04-22 -0.5\necb 2021-06-10 -0.5\necb 2021-07-22 -0.5\necb 2021-09-09 -0.5\necb 2021-10-28 -0.5\necb 2021-12-16 -0.5\necb 2022-02-03 -0.5\necb 2022-03-10 -0.5\necb 2022-04-14 -0.5\necb 2022-06-09 -0.5\necb 2022-07-21 0\necb 2022-09-08 0.75\necb 2022-10-27 1.5\necb 2022-12-15 2\necb 2023-02-02 2.5\necb 2023-03-16 3\necb 2023-05-04 3.25\necb 2023-06-15 3.5\necb 2023-07-27 3.75\necb 2023-09-14 4\necb 2023-10-26 4\necb 2023-12-14 4\necb 2024-01-25 4\necb 2024-03-07 4\necb 2024-04-11 4\necb 2024-06-06 3.75\necb 2024-07-18 3.75\necb 2024-09-12 3.5\necb 2024-10-17 3.25\necb 2024-12-12 3\necb 2025-01-30 2.75\necb 2025-03-06 2.5\necb 2025-04-17 2.25\necb 2025-06-05 2\necb 2025-07-24 2\necb 2025-09-11 2\necb 2025-10-30 2\necb 2025-12-18 2\necb 2026-02-05 2\necb 2026-03-19 2\necb 2026-04-30 2\necb 2026-06-11 2.25\necb 2026-07-23 2.25\necb 2026-09-10 2.5\necb 2026-10-29 2.5\necb 2026-12-17 2.75\nboe 2008-01-10 5.5\nboe 2008-02-07 5.25\nboe 2008-03-06 5.25\nboe 2008-04-10 5\nboe 2008-05-08 5\nboe 2008-06-05 5\nboe 2008-07-10 5\nboe 2008-08-07 5\nboe 2008-09-04 5\nboe 2008-10-08 4.5\nboe 2008-11-06 3\nboe 2008-12-04 2\nboe 2009-01-08 1.5\nboe 2009-02-05 1\nboe 2009-03-05 0.5\nboe 2009-04-09 0.5\nboe 2009-05-07 0.5\nboe 2009-06-04 0.5\nboe 2009-07-09 0.5\nboe 2009-08-06 0.5\nboe 2009-09-10 0.5\nboe 2009-10-08 0.5\nboe 2009-11-05 0.5\nboe 2009-12-10 0.5\nboe 2010-01-07 0.5\nboe 2010-02-04 0.5\nboe 2010-03-04 0.5\nboe 2010-04-08 0.5\nboe 2010-05-10 0.5\nboe 2010-06-10 0.5\nboe 2010-07-08 0.5\nboe 2010-08-05 0.5\nboe 2010-09-09 0.5\nboe 2010-10-07 0.5\nboe 2010-11-04 0.5\nboe 2010-12-09 0.5\nboe 2011-01-13 0.5\nboe 2011-02-10 0.5\nboe 2011-03-10 0.5\nboe 2011-04-07 0.5\nboe 2011-05-05 0.5\nboe 2011-06-09 0.5\nboe 2011-07-07 0.5\nboe 2011-08-04 0.5\nboe 2011-09-08 0.5\nboe 2011-10-06 0.5\nboe 2011-11-10 0.5\nboe 2011-12-08 0.5\nboe 2012-01-12 0.5\nboe 2012-02-09 0.5\nboe 2012-03-08 0.5\nboe 2012-04-05 0.5\nboe 2012-05-10 0.5\nboe 2012-06-07 0.5\nboe 2012-07-05 0.5\nboe 2012-08-02 0.5\nboe 2012-09-06 0.5\nboe 2012-10-04 0.5\nboe 2012-11-08 0.5\nboe 2012-12-06 0.5\nboe 2013-01-10 0.5\nboe 2013-02-07 0.5\nboe 2013-03-07 0.5\nboe 2013-04-04 0.5\nboe 2013-05-09 0.5\nboe 2013-06-06 0.5\nboe 2013-07-04 0.5\nboe 2013-08-01 0.5\nboe 2013-09-05 0.5\nboe 2013-10-10 0.5\nboe 2013-11-07 0.5\nboe 2013-12-05 0.5\nboe 2014-01-09 0.5\nboe 2014-02-06 0.5\nboe 2014-03-06 0.5\nboe 2014-04-10 0.5\nboe 2014-05-08 0.5\nboe 2014-06-05 0.5\nboe 2014-07-10 0.5\nboe 2014-08-07 0.5\nboe 2014-09-04 0.5\nboe 2014-10-09 0.5\nboe 2014-11-06 0.5\nboe 2014-12-04 0.5\nboe 2015-01-08 0.5\nboe 2015-02-05 0.5\nboe 2015-03-05 0.5\nboe 2015-04-09 0.5\nboe 2015-05-11 0.5\nboe 2015-06-04 0.5\nboe 2015-07-09 0.5\nboe 2015-08-06 0.5\nboe 2015-09-10 0.5\nboe 2015-10-08 0.5\nboe 2015-11-05 0.5\nboe 2015-12-10 0.5\nboe 2016-01-14 0.5\nboe 2016-02-04 0.5\nboe 2016-03-17 0.5\nboe 2016-04-14 0.5\nboe 2016-05-12 0.5\nboe 2016-06-16 0.5\nboe 2016-07-14 0.5\nboe 2016-08-04 0.25\nboe 2016-09-15 0.25\nboe 2016-11-03 0.25\nboe 2016-12-15 0.25\nboe 2017-02-02 0.25\nboe 2017-03-16 0.25\nboe 2017-05-11 0.25\nboe 2017-06-15 0.25\nboe 2017-08-03 0.25\nboe 2017-09-14 0.25\nboe 2017-11-02 0.5\nboe 2017-12-14 0.5\nboe 2018-02-08 0.5\nboe 2018-03-22 0.5\nboe 2018-05-10 0.5\nboe 2018-06-21 0.5\nboe 2018-08-02 0.75\nboe 2018-09-13 0.75\nboe 2018-11-01 0.75\nboe 2018-12-20 0.75\nboe 2019-02-07 0.75\nboe 2019-03-21 0.75\nboe 2019-05-02 0.75\nboe 2019-06-20 0.75\nboe 2019-08-01 0.75\nboe 2019-09-19 0.75\nboe 2019-11-07 0.75\nboe 2019-12-19 0.75\nboe 2020-01-30 0.75\nboe 2020-03-11 0.25\nboe 2020-03-19 0.1\nboe 2020-03-26 0.1\nboe 2020-05-07 0.1\nboe 2020-06-18 0.1\nboe 2020-08-06 0.1\nboe 2020-09-17 0.1\nboe 2020-11-05 0.1\nboe 2020-12-17 0.1\nboe 2021-02-04 0.1\nboe 2021-03-18 0.1\nboe 2021-05-06 0.1\nboe 2021-06-24 0.1\nboe 2021-08-05 0.1\nboe 2021-09-23 0.1\nboe 2021-11-04 0.1\nboe 2021-12-16 0.25\nboe 2022-02-03 0.5\nboe 2022-03-17 0.75\nboe 2022-05-05 1\nboe 2022-06-16 1.25\nboe 2022-08-04 1.75\nboe 2022-09-22 2.25\nboe 2022-11-03 3\nboe 2022-12-15 3.5\nboe 2023-02-02 4\nboe 2023-03-23 4.25\nboe 2023-05-11 4.5\nboe 2023-06-22 5\nboe 2023-08-03 5.25\nboe 2023-09-21 5.25\nboe 2023-11-02 5.25\nboe 2023-12-14 5.25\nboe 2024-02-01 5.25\nboe 2024-03-21 5.25\nboe 2024-05-09 5.25\nboe 2024-06-20 5.25\nboe 2024-08-01 5\nboe 2024-09-19 5\nboe 2024-11-07 4.75\nboe 2024-12-19 4.75\nboe 2025-02-06 4.5\nboe 2025-03-20 4.5\nboe 2025-05-08 4.25\nboe 2025-06-19 4.25\nboe 2025-08-07 4\nboe 2025-09-18 4\nboe 2025-11-06 4\nboe 2025-12-18 3.75\nboe 2026-02-05 3.75\nboe 2026-03-19 3.75\nboe 2026-04-30 3.75\nboe 2026-06-18 3.75\nboe 2026-07-30 3.75\nboe 2026-09-17 3.75\nboe 2026-11-05 4\nboe 2026-12-17 4\nboj 2008-01-22 0.5\nboj 2008-02-15 0.5\nboj 2008-03-07 0.5\nboj 2008-04-09 0.5\nboj 2008-04-30 0.5\nboj 2008-06-13 0.5\nboj 2008-07-15 0.5\nboj 2008-08-19 0.5\nboj 2008-10-07 0.5\nboj 2008-10-14 0.5\nboj 2008-10-31 0.3\nboj 2008-11-21 0.3\nboj 2008-12-02 0.3\nboj 2008-12-19 0.1\nboj 2009-01-22 0.1\nboj 2009-02-19 0.1\nboj 2009-03-18 0.1\nboj 2009-04-07 0.1\nboj 2009-04-30 0.1\nboj 2009-05-22 0.1\nboj 2009-06-16 0.1\nboj 2009-07-15 0.1\nboj 2009-08-11 0.1\nboj 2009-09-17 0.1\nboj 2009-10-14 0.1\nboj 2009-10-30 0.1\nboj 2009-11-20 0.1\nboj 2009-12-18 0.1\nboj 2010-01-26 0.1\nboj 2010-02-18 0.1\nboj 2010-03-17 0.1\nboj 2010-04-07 0.1\nboj 2010-04-30 0.1\nboj 2010-05-21 0.1\nboj 2010-06-15 0.1\nboj 2010-07-15 0.1\nboj 2010-08-10 0.1\nboj 2010-09-07 0.1\nboj 2010-10-05 0.1\nboj 2010-10-28 0.1\nboj 2010-11-05 0.1\nboj 2010-12-21 0.1\nboj 2011-01-25 0.1\nboj 2011-02-15 0.1\nboj 2011-03-14 0.1\nboj 2011-04-07 0.1\nboj 2011-04-28 0.1\nboj 2011-05-20 0.1\nboj 2011-06-14 0.1\nboj 2011-07-12 0.1\nboj 2011-08-04 0.1\nboj 2011-09-07 0.1\nboj 2011-10-07 0.1\nboj 2011-10-27 0.1\nboj 2011-11-16 0.1\nboj 2011-12-21 0.1\nboj 2012-01-24 0.1\nboj 2012-02-14 0.1\nboj 2012-03-13 0.1\nboj 2012-04-10 0.1\nboj 2012-04-27 0.1\nboj 2012-05-23 0.1\nboj 2012-06-15 0.1\nboj 2012-07-12 0.1\nboj 2012-08-09 0.1\nboj 2012-09-19 0.1\nboj 2012-10-05 0.1\nboj 2012-10-30 0.1\nboj 2012-11-20 0.1\nboj 2012-12-20 0.1\nboj 2013-01-22 0.1\nboj 2013-02-14 0.1\nboj 2013-03-07 0.1\nboj 2013-04-04 0.1\nboj 2013-04-26 0.1\nboj 2013-05-22 0.1\nboj 2013-06-11 0.1\nboj 2013-07-11 0.1\nboj 2013-08-08 0.1\nboj 2013-09-05 0.1\nboj 2013-10-04 0.1\nboj 2013-10-31 0.1\nboj 2013-11-21 0.1\nboj 2013-12-20 0.1\nboj 2014-01-22 0.1\nboj 2014-03-11 0.1\nboj 2014-04-08 0.1\nboj 2014-04-30 0.1\nboj 2014-05-21 0.1\nboj 2014-06-13 0.1\nboj 2014-07-15 0.1\nboj 2014-08-08 0.1\nboj 2014-09-04 0.1\nboj 2014-10-07 0.1\nboj 2014-10-31 0.1\nboj 2014-11-19 0.1\nboj 2014-12-19 0.1\nboj 2015-04-30 0.1\nboj 2015-05-21 0.1\nboj 2015-06-18 0.1\nboj 2015-07-14 0.1\nboj 2015-08-07 0.1\nboj 2015-09-15 0.1\nboj 2015-10-07 0.1\nboj 2015-10-30 0.1\nboj 2015-11-19 0.1\nboj 2015-12-18 0.1\nboj 2016-01-29 -0.1\nboj 2016-03-15 -0.1\nboj 2016-04-28 -0.1\nboj 2016-06-16 -0.1\nboj 2016-07-29 -0.1\nboj 2016-09-21 -0.1\nboj 2016-11-01 -0.1\nboj 2016-12-20 -0.1\nboj 2017-01-31 -0.1\nboj 2017-03-16 -0.1\nboj 2017-04-27 -0.1\nboj 2017-06-16 -0.1\nboj 2017-07-20 -0.1\nboj 2017-09-21 -0.1\nboj 2017-10-31 -0.1\nboj 2017-12-21 -0.1\nboj 2018-01-23 -0.1\nboj 2018-03-09 -0.1\nboj 2018-04-27 -0.1\nboj 2018-06-15 -0.1\nboj 2018-07-31 -0.1\nboj 2018-09-19 -0.1\nboj 2018-10-31 -0.1\nboj 2018-12-20 -0.1\nboj 2019-01-23 -0.1\nboj 2019-03-15 -0.1\nboj 2019-04-25 -0.1\nboj 2019-06-20 -0.1\nboj 2019-07-30 -0.1\nboj 2019-09-19 -0.1\nboj 2019-10-31 -0.1\nboj 2019-12-19 -0.1\nboj 2020-01-21 -0.1\nboj 2020-03-16 -0.1\nboj 2020-04-27 -0.1\nboj 2020-05-22 -0.1\nboj 2020-06-16 -0.1\nboj 2020-07-15 -0.1\nboj 2020-09-17 -0.1\nboj 2020-10-29 -0.1\nboj 2020-12-18 -0.1\nboj 2021-01-21 -0.1\nboj 2021-03-19 -0.1\nboj 2021-04-27 -0.1\nboj 2021-06-18 -0.1\nboj 2021-07-16 -0.1\nboj 2021-09-22 -0.1\nboj 2021-10-28 -0.1\nboj 2021-12-17 -0.1\nboj 2022-01-18 -0.1\nboj 2022-03-18 -0.1\nboj 2022-04-28 -0.1\nboj 2022-06-17 -0.1\nboj 2022-07-21 -0.1\nboj 2022-09-22 -0.1\nboj 2022-10-28 -0.1\nboj 2022-12-20 -0.1\nboj 2023-01-18 -0.1\nboj 2023-03-10 -0.1\nboj 2023-04-28 -0.1\nboj 2023-06-16 -0.1\nboj 2023-07-28 -0.1\nboj 2023-09-22 -0.1\nboj 2023-10-31 -0.1\nboj 2023-12-19 -0.1\nboj 2024-01-23 -0.1\nboj 2024-03-19 0.1\nboj 2024-04-26 0.1\nboj 2024-06-14 0.1\nboj 2024-07-31 0.25\nboj 2024-09-20 0.25\nboj 2024-10-31 0.25\nboj 2024-12-19 0.25\nboj 2025-01-24 0.5\nboj 2025-03-19 0.5\nboj 2025-05-01 0.5\nboj 2025-06-17 0.5\nboj 2025-07-31 0.5\nboj 2025-09-19 0.5\nboj 2025-10-30 0.5\nboj 2025-12-19 0.75\nboj 2026-01-23 0.75\nboj 2026-03-19 0.75\nboj 2026-04-28 0.75\nboj 2026-06-16 1\nboj 2026-07-31 1\nboj 2026-09-18 1.25\nboj 2026-10-30 1.25\nboj 2026-12-18 1.5\nboc 2008-01-22 4\nboc 2008-03-04 3.5\nboc 2008-04-22 3\nboc 2008-06-10 3\nboc 2008-07-15 3\nboc 2008-09-03 3\nboc 2008-10-08 2.5\nboc 2008-10-21 2.25\nboc 2008-12-09 1.5\nboc 2009-01-20 1\nboc 2009-03-03 0.5\nboc 2009-04-21 0.25\nboc 2009-06-04 0.25\nboc 2009-07-21 0.25\nboc 2009-09-10 0.25\nboc 2009-10-20 0.25\nboc 2009-12-08 0.25\nboc 2010-01-19 0.25\nboc 2010-03-02 0.25\nboc 2010-04-20 0.25\nboc 2010-06-01 0.5\nboc 2010-07-20 0.75\nboc 2010-09-08 1\nboc 2010-10-19 1\nboc 2010-12-07 1\nboc 2011-01-18 1\nboc 2011-03-01 1\nboc 2011-04-12 1\nboc 2011-05-31 1\nboc 2011-07-19 1\nboc 2011-09-07 1\nboc 2011-10-25 1\nboc 2011-12-06 1\nboc 2012-01-17 1\nboc 2012-03-08 1\nboc 2012-04-17 1\nboc 2012-06-05 1\nboc 2012-07-17 1\nboc 2012-09-05 1\nboc 2012-10-23 1\nboc 2012-12-04 1\nboc 2013-01-23 1\nboc 2013-03-06 1\nboc 2013-04-17 1\nboc 2013-05-29 1\nboc 2013-07-17 1\nboc 2013-09-04 1\nboc 2013-10-23 1\nboc 2013-12-04 1\nboc 2014-01-22 1\nboc 2014-03-05 1\nboc 2014-04-16 1\nboc 2014-06-04 1\nboc 2014-07-16 1\nboc 2014-09-03 1\nboc 2014-10-22 1\nboc 2014-12-03 1\nboc 2015-01-21 0.75\nboc 2015-03-04 0.75\nboc 2015-04-15 0.75\nboc 2015-05-27 0.75\nboc 2015-07-15 0.5\nboc 2015-09-09 0.5\nboc 2015-10-21 0.5\nboc 2015-12-02 0.5\nboc 2016-01-20 0.5\nboc 2016-03-09 0.5\nboc 2016-04-13 0.5\nboc 2016-05-25 0.5\nboc 2016-07-13 0.5\nboc 2016-09-07 0.5\nboc 2016-10-19 0.5\nboc 2016-12-07 0.5\nboc 2017-01-18 0.5\nboc 2017-03-01 0.5\nboc 2017-04-12 0.5\nboc 2017-05-24 0.5\nboc 2017-07-12 0.75\nboc 2017-09-06 1\nboc 2017-10-25 1\nboc 2017-12-06 1\nboc 2018-01-17 1.25\nboc 2018-03-07 1.25\nboc 2018-04-18 1.25\nboc 2018-05-30 1.25\nboc 2018-07-11 1.5\nboc 2018-09-05 1.5\nboc 2018-10-24 1.75\nboc 2018-12-05 1.75\nboc 2019-01-09 1.75\nboc 2019-03-06 1.75\nboc 2019-04-24 1.75\nboc 2019-05-29 1.75\nboc 2019-07-10 1.75\nboc 2019-09-04 1.75\nboc 2019-10-30 1.75\nboc 2019-12-04 1.75\nboc 2020-01-22 1.75\nboc 2020-03-04 1.25\nboc 2020-03-13 0.75\nboc 2020-03-27 0.25\nboc 2020-04-15 0.25\nboc 2020-06-03 0.25\nboc 2020-07-15 0.25\nboc 2020-09-09 0.25\nboc 2020-10-28 0.25\nboc 2020-12-09 0.25\nboc 2021-01-20 0.25\nboc 2021-03-10 0.25\nboc 2021-04-21 0.25\nboc 2021-06-09 0.25\nboc 2021-07-14 0.25\nboc 2021-09-08 0.25\nboc 2021-10-27 0.25\nboc 2021-12-08 0.25\nboc 2022-01-26 0.25\nboc 2022-03-02 0.5\nboc 2022-04-13 1\nboc 2022-06-01 1.5\nboc 2022-07-13 2.5\nboc 2022-09-07 3.25\nboc 2022-10-26 3.75\nboc 2022-12-07 4.25\nboc 2023-01-25 4.5\nboc 2023-03-08 4.5\nboc 2023-04-12 4.5\nboc 2023-06-07 4.75\nboc 2023-07-12 5\nboc 2023-09-06 5\nboc 2023-10-25 5\nboc 2023-12-06 5\nboc 2024-01-24 5\nboc 2024-03-06 5\nboc 2024-04-10 5\nboc 2024-06-05 4.75\nboc 2024-07-24 4.5\nboc 2024-09-04 4.25\nboc 2024-10-23 3.75\nboc 2024-12-11 3.25\nboc 2025-01-29 3\nboc 2025-03-12 2.75\nboc 2025-04-16 2.75\nboc 2025-06-04 2.75\nboc 2025-07-30 2.75\nboc 2025-09-17 2.5\nboc 2025-10-29 2.25\nboc 2025-12-10 2.25\nboc 2026-01-28 2.25\nboc 2026-03-18 2.25\nboc 2026-04-29 2.25\nboc 2026-06-10 2.25\nboc 2026-07-15 2.25\nboc 2026-09-02 2.25\nboc 2026-10-28 2.5\nboc 2026-12-09 2.75\nrba 2008-02-05 7\nrba 2008-03-04 7.25\nrba 2008-04-01 7.25\nrba 2008-05-06 7.25\nrba 2008-06-03 7.25\nrba 2008-07-01 7.25\nrba 2008-08-05 7.25\nrba 2008-09-02 7\nrba 2008-10-07 6\nrba 2008-11-04 5.25\nrba 2008-12-02 4.25\nrba 2009-02-03 3.25\nrba 2009-03-03 3.25\nrba 2009-04-07 3\nrba 2009-05-05 3\nrba 2009-06-02 3\nrba 2009-07-07 3\nrba 2009-08-04 3\nrba 2009-09-01 3\nrba 2009-10-06 3.25\nrba 2009-11-03 3.5\nrba 2009-12-01 3.75\nrba 2010-02-02 3.75\nrba 2010-03-02 4\nrba 2010-04-06 4.25\nrba 2010-05-04 4.5\nrba 2010-06-01 4.5\nrba 2010-07-06 4.5\nrba 2010-08-03 4.5\nrba 2010-09-07 4.5\nrba 2010-10-05 4.5\nrba 2010-11-02 4.75\nrba 2010-12-07 4.75\nrba 2011-02-01 4.75\nrba 2011-03-01 4.75\nrba 2011-04-05 4.75\nrba 2011-05-03 4.75\nrba 2011-06-07 4.75\nrba 2011-07-05 4.75\nrba 2011-08-02 4.75\nrba 2011-09-06 4.75\nrba 2011-10-04 4.75\nrba 2011-11-01 4.5\nrba 2011-12-06 4.25\nrba 2012-02-07 4.25\nrba 2012-03-06 4.25\nrba 2012-04-03 4.25\nrba 2012-05-01 3.75\nrba 2012-06-05 3.5\nrba 2012-07-03 3.5\nrba 2012-08-07 3.5\nrba 2012-09-04 3.5\nrba 2012-10-02 3.25\nrba 2012-11-06 3.25\nrba 2012-12-04 3\nrba 2013-02-05 3\nrba 2013-03-05 3\nrba 2013-04-02 3\nrba 2013-05-07 2.75\nrba 2013-06-04 2.75\nrba 2013-07-02 2.75\nrba 2013-08-06 2.5\nrba 2013-09-03 2.5\nrba 2013-10-01 2.5\nrba 2013-11-05 2.5\nrba 2013-12-03 2.5\nrba 2014-02-04 2.5\nrba 2014-03-04 2.5\nrba 2014-04-01 2.5\nrba 2014-05-06 2.5\nrba 2014-06-03 2.5\nrba 2014-07-01 2.5\nrba 2014-08-05 2.5\nrba 2014-09-02 2.5\nrba 2014-10-07 2.5\nrba 2014-11-04 2.5\nrba 2014-12-02 2.5\nrba 2015-02-03 2.25\nrba 2015-03-03 2.25\nrba 2015-04-07 2.25\nrba 2015-05-05 2\nrba 2015-06-02 2\nrba 2015-07-07 2\nrba 2015-08-04 2\nrba 2015-09-01 2\nrba 2015-10-06 2\nrba 2015-11-03 2\nrba 2015-12-01 2\nrba 2016-02-02 2\nrba 2016-03-01 2\nrba 2016-04-05 2\nrba 2016-05-03 1.75\nrba 2016-06-07 1.75\nrba 2016-07-05 1.75\nrba 2016-08-02 1.5\nrba 2016-09-06 1.5\nrba 2016-10-04 1.5\nrba 2016-11-01 1.5\nrba 2016-12-06 1.5\nrba 2017-02-07 1.5\nrba 2017-03-07 1.5\nrba 2017-04-04 1.5\nrba 2017-05-02 1.5\nrba 2017-06-06 1.5\nrba 2017-07-04 1.5\nrba 2017-08-01 1.5\nrba 2017-09-05 1.5\nrba 2017-10-03 1.5\nrba 2017-11-07 1.5\nrba 2017-12-05 1.5\nrba 2018-02-06 1.5\nrba 2018-03-06 1.5\nrba 2018-04-03 1.5\nrba 2018-05-01 1.5\nrba 2018-06-05 1.5\nrba 2018-07-03 1.5\nrba 2018-08-07 1.5\nrba 2018-09-04 1.5\nrba 2018-10-02 1.5\nrba 2018-11-06 1.5\nrba 2018-12-04 1.5\nrba 2019-02-05 1.5\nrba 2019-03-05 1.5\nrba 2019-04-02 1.5\nrba 2019-05-07 1.5\nrba 2019-06-04 1.25\nrba 2019-07-02 1\nrba 2019-08-06 1\nrba 2019-09-03 1\nrba 2019-10-01 0.75\nrba 2019-11-05 0.75\nrba 2019-12-03 0.75\nrba 2020-02-04 0.75\nrba 2020-03-03 0.5\nrba 2020-03-19 0.25\nrba 2020-04-07 0.25\nrba 2020-05-05 0.25\nrba 2020-06-02 0.25\nrba 2020-07-07 0.25\nrba 2020-08-04 0.25\nrba 2020-09-01 0.25\nrba 2020-10-06 0.25\nrba 2020-11-03 0.1\nrba 2020-12-01 0.1\nrba 2021-02-02 0.1\nrba 2021-03-02 0.1\nrba 2021-04-06 0.1\nrba 2021-05-04 0.1\nrba 2021-06-01 0.1\nrba 2021-07-06 0.1\nrba 2021-08-03 0.1\nrba 2021-09-07 0.1\nrba 2021-10-05 0.1\nrba 2021-11-02 0.1\nrba 2021-12-07 0.1\nrba 2022-02-01 0.1\nrba 2022-03-01 0.1\nrba 2022-04-05 0.1\nrba 2022-05-03 0.35\nrba 2022-06-07 0.85\nrba 2022-07-05 1.35\nrba 2022-08-02 1.85\nrba 2022-09-06 2.35\nrba 2022-10-04 2.6\nrba 2022-11-01 2.85\nrba 2022-12-06 3.1\nrba 2023-02-07 3.35\nrba 2023-03-07 3.6\nrba 2023-04-04 3.6\nrba 2023-05-02 3.85\nrba 2023-06-06 4.1\nrba 2023-07-04 4.1\nrba 2023-08-01 4.1\nrba 2023-09-05 4.1\nrba 2023-10-03 4.1\nrba 2023-11-07 4.35\nrba 2023-12-05 4.35\nrba 2024-02-06 4.35\nrba 2024-03-19 4.35\nrba 2024-05-07 4.35\nrba 2024-06-18 4.35\nrba 2024-08-06 4.35\nrba 2024-09-24 4.35\nrba 2024-11-05 4.35\nrba 2024-12-10 4.35\nrba 2025-02-18 4.1\nrba 2025-04-01 4.1\nrba 2025-05-20 3.85\nrba 2025-07-08 3.85\nrba 2025-08-12 3.6\nrba 2025-09-30 3.6\nrba 2025-11-04 3.6\nrba 2025-12-09 3.6\nrba 2026-02-03 3.85\nrba 2026-03-17 4.1\nrba 2026-05-05 4.35\nrba 2026-06-16 4.35\nrba 2026-08-11 4.35\nrba 2026-09-29 4.6\nrba 2026-11-03 4.85\nrba 2026-12-08 4.85\nrbnz 2008-01-23 8.25\nrbnz 2008-03-05 8.25\nrbnz 2008-04-23 8.25\nrbnz 2008-06-04 8.25\nrbnz 2008-07-23 8\nrbnz 2008-09-10 7.5\nrbnz 2008-10-22 6.5\nrbnz 2008-12-03 5\nrbnz 2009-01-28 3.5\nrbnz 2009-03-11 3\nrbnz 2009-04-29 2.5\nrbnz 2009-06-10 2.5\nrbnz 2009-09-09 2.5\nrbnz 2009-10-28 2.5\nrbnz 2009-12-09 2.5\nrbnz 2010-01-27 2.5\nrbnz 2010-03-10 2.5\nrbnz 2010-04-28 2.5\nrbnz 2010-06-09 2.75\nrbnz 2010-07-28 3\nrbnz 2010-09-15 3\nrbnz 2010-10-27 3\nrbnz 2010-12-08 3\nrbnz 2011-01-26 3\nrbnz 2011-03-09 2.5\nrbnz 2011-04-27 2.5\nrbnz 2011-06-08 2.5\nrbnz 2011-07-27 2.5\nrbnz 2011-09-14 2.5\nrbnz 2011-10-26 2.5\nrbnz 2011-12-07 2.5\nrbnz 2012-01-25 2.5\nrbnz 2012-03-07 2.5\nrbnz 2012-04-25 2.5\nrbnz 2012-06-13 2.5\nrbnz 2012-07-25 2.5\nrbnz 2012-09-12 2.5\nrbnz 2012-10-24 2.5\nrbnz 2012-12-05 2.5\nrbnz 2013-01-30 2.5\nrbnz 2013-03-13 2.5\nrbnz 2013-04-23 2.5\nrbnz 2013-06-12 2.5\nrbnz 2013-07-24 2.5\nrbnz 2013-09-11 2.5\nrbnz 2013-10-30 2.5\nrbnz 2013-12-11 2.5\nrbnz 2014-01-29 2.5\nrbnz 2014-03-12 2.75\nrbnz 2014-04-23 3\nrbnz 2014-06-11 3.25\nrbnz 2014-07-23 3.5\nrbnz 2014-09-10 3.5\nrbnz 2014-10-29 3.5\nrbnz 2014-12-10 3.5\nrbnz 2015-01-28 3.5\nrbnz 2015-03-11 3.5\nrbnz 2015-04-29 3.5\nrbnz 2015-06-10 3.25\nrbnz 2015-07-22 3\nrbnz 2015-09-09 2.75\nrbnz 2015-10-28 2.75\nrbnz 2015-12-09 2.5\nrbnz 2016-01-27 2.5\nrbnz 2016-03-09 2.25\nrbnz 2016-04-27 2.25\nrbnz 2016-06-08 2.25\nrbnz 2016-08-10 2\nrbnz 2016-09-21 2\nrbnz 2016-11-09 1.75\nrbnz 2017-02-08 1.75\nrbnz 2017-03-22 1.75\nrbnz 2017-05-10 1.75\nrbnz 2017-06-21 1.75\nrbnz 2017-08-09 1.75\nrbnz 2017-09-27 1.75\nrbnz 2017-11-08 1.75\nrbnz 2018-02-07 1.75\nrbnz 2018-03-21 1.75\nrbnz 2018-05-09 1.75\nrbnz 2018-06-27 1.75\nrbnz 2018-08-08 1.75\nrbnz 2018-09-26 1.75\nrbnz 2018-11-07 1.75\nrbnz 2019-02-13 1.75\nrbnz 2019-03-27 1.75\nrbnz 2019-05-08 1.5\nrbnz 2019-06-26 1.5\nrbnz 2019-08-07 1\nrbnz 2019-09-25 1\nrbnz 2019-11-13 1\nrbnz 2020-02-12 1\nrbnz 2020-03-15 0.25\nrbnz 2020-05-13 0.25\nrbnz 2020-06-24 0.25\nrbnz 2020-08-12 0.25\nrbnz 2020-09-23 0.25\nrbnz 2020-11-11 0.25\nrbnz 2021-02-24 0.25\nrbnz 2021-04-14 0.25\nrbnz 2021-05-26 0.25\nrbnz 2021-07-14 0.25\nrbnz 2021-08-18 0.25\nrbnz 2021-10-06 0.5\nrbnz 2021-11-24 0.75\nrbnz 2022-02-23 1\nrbnz 2022-04-13 1.5\nrbnz 2022-05-25 2\nrbnz 2022-07-13 2.5\nrbnz 2022-08-17 3\nrbnz 2022-10-05 3.5\nrbnz 2022-11-23 4.25\nrbnz 2023-02-22 4.75\nrbnz 2023-04-05 5.25\nrbnz 2023-05-24 5.5\nrbnz 2023-07-12 5.5\nrbnz 2023-08-16 5.5\nrbnz 2023-10-04 5.5\nrbnz 2023-11-29 5.5\nrbnz 2024-02-28 5.5\nrbnz 2024-04-10 5.5\nrbnz 2024-05-22 5.5\nrbnz 2024-07-10 5.5\nrbnz 2024-08-14 5.25\nrbnz 2024-10-09 4.75\nrbnz 2024-11-27 4.25\nrbnz 2025-02-19 3.75\nrbnz 2025-04-09 3.5\nrbnz 2025-05-28 3.25\nrbnz 2025-07-09 3.25\nrbnz 2025-08-20 3\nrbnz 2025-10-08 2.5\nrbnz 2025-11-26 2.25\nrbnz 2026-02-18 2.25\nrbnz 2026-04-08 2.25\nrbnz 2026-05-27 2.25\nrbnz 2026-07-08 2.5\nrbnz 2026-09-02 2.75\nrbnz 2026-10-28 2.75\nrbnz 2026-12-09 3\nsnb 2008-03-13 2.75\nsnb 2008-06-19 2.75\nsnb 2008-09-18 2.75\nsnb 2008-10-08 2.5\nsnb 2008-11-06 2\nsnb 2008-12-11 0.5\nsnb 2009-03-12 0.25\nsnb 2009-06-18 0.25\nsnb 2009-09-17 0.25\nsnb 2009-12-10 0.25\nsnb 2010-03-11 0.25\nsnb 2010-06-17 0.25\nsnb 2010-09-16 0.25\nsnb 2010-12-16 0.25\nsnb 2011-03-17 0.25\nsnb 2011-06-16 0.25\nsnb 2011-08-03 0\nsnb 2011-09-15 0\nsnb 2011-12-15 0\nsnb 2012-03-15 0\nsnb 2012-06-14 0\nsnb 2012-09-13 0\nsnb 2012-12-13 0\nsnb 2013-03-14 0\nsnb 2013-06-20 0\nsnb 2013-09-19 0\nsnb 2013-12-12 0\nsnb 2014-03-20 0\nsnb 2014-06-19 0\nsnb 2014-09-18 0\nsnb 2014-12-11 0\nsnb 2014-12-18 -0.25\nsnb 2015-01-15 -0.75\nsnb 2015-03-19 -0.75\nsnb 2015-06-18 -0.75\nsnb 2015-09-17 -0.75\nsnb 2015-12-10 -0.75\nsnb 2016-03-17 -0.75\nsnb 2016-06-16 -0.75\nsnb 2016-09-15 -0.75\nsnb 2016-12-15 -0.75\nsnb 2017-03-16 -0.75\nsnb 2017-06-15 -0.75\nsnb 2017-09-14 -0.75\nsnb 2017-12-14 -0.75\nsnb 2018-03-15 -0.75\nsnb 2018-06-21 -0.75\nsnb 2018-09-20 -0.75\nsnb 2018-11-13 -0.75\nsnb 2018-12-13 -0.75\nsnb 2019-03-21 -0.75\nsnb 2019-06-13 -0.75\nsnb 2019-09-19 -0.75\nsnb 2019-12-12 -0.75\nsnb 2020-03-19 -0.75\nsnb 2020-06-18 -0.75\nsnb 2020-09-24 -0.75\nsnb 2020-12-17 -0.75\nsnb 2021-03-25 -0.75\nsnb 2021-06-17 -0.75\nsnb 2021-09-23 -0.75\nsnb 2021-12-16 -0.75\nsnb 2022-03-24 -0.75\nsnb 2022-06-16 -0.25\nsnb 2022-09-22 0.5\nsnb 2022-12-15 1\nsnb 2023-03-23 1.5\nsnb 2023-06-22 1.75\nsnb 2023-09-21 1.75\nsnb 2023-12-14 1.75\nsnb 2024-03-21 1.5\nsnb 2024-06-20 1.25\nsnb 2024-09-26 1\nsnb 2024-12-12 0.5\nsnb 2025-03-20 0.25\nsnb 2025-06-19 0\nsnb 2025-09-25 0\nsnb 2025-12-11 0\nsnb 2026-03-19 0\nsnb 2026-06-18 0\nsnb 2026-09-24 0\nsnb 2026-12-10 0";

// server/macro/policyWatch.ts
var banks = [
  ["USD", "fed", "US", "Federal Reserve", "Fed funds target \xB7 upper bound", "https://www.federalreserve.gov/monetarypolicy/openmarket.htm", "Jobs and core PCE inflation"],
  ["EUR", "ecb", "EU", "European Central Bank", "Deposit facility", "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html", "Services inflation and wage growth"],
  ["GBP", "boe", "GB", "Bank of England", "Bank Rate", "https://www.bankofengland.co.uk/monetary-policy/the-interest-rate-bank-rate", "Pay growth and services prices"],
  ["JPY", "boj", "JP", "Bank of Japan", "Short-term policy rate", "https://www.boj.or.jp/en/mopo/mpmdeci/index.htm", "Wage settlements and underlying inflation"],
  ["CAD", "boc", "CA", "Bank of Canada", "Overnight target", "https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/", "Core inflation and excess demand"],
  ["AUD", "rba", "AU", "Reserve Bank of Australia", "Cash rate target", "https://www.rba.gov.au/statistics/cash-rate/", "Trimmed mean inflation and labour demand"],
  ["NZD", "rbnz", "NZ", "Reserve Bank of New Zealand", "Official cash rate", "https://www.rbnz.govt.nz/monetary-policy/about-monetary-policy/the-official-cash-rate", "Domestic inflation and spare capacity"],
  ["CHF", "snb", "CH", "Swiss National Bank", "SNB policy rate", "https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy", "Franc strength and imported inflation"]
];
var day3 = 864e5;
var valid = (v) => typeof v === "number" && Number.isFinite(v) && v >= -5 && v <= 30;
var iso = (t) => new Date(t).toISOString().slice(0, 10);
function parseArchive(csv, json, now) {
  const asOf = Date.parse(json?.asOf);
  if (!Number.isFinite(asOf) || asOf > now + 3e5 || !Array.isArray(json.rates) || !csv.startsWith("bank,bank_name,time_utc,date,rate,change_bp")) throw Error("Invalid rate archive");
  const series = {};
  for (const line of csv.trim().split(/\r?\n/).slice(1)) {
    const [id, , time, date, value] = line.split(",");
    if (!banks.some((b) => b[1] === id) || !value?.trim()) continue;
    const at = Date.parse(time), rate = Number(value);
    if (!valid(rate) || !Number.isFinite(at) || at > now || iso(at) !== date) continue;
    const list = series[id] ??= [];
    const existing = list.find((row2) => row2.date === date);
    if (existing && existing.rate !== rate) throw Error("Conflicting rates in archive");
    if (!existing) list.push({ date, rate });
  }
  const calendar = {};
  for (const [, id] of banks) {
    const v = json.rates.find((x) => x.bank === id), next3 = Date.parse(v?.nextDecision);
    if (!valid(v?.rate) || !series[id]?.length) throw Error("Incomplete archive");
    calendar[id] = { next: Number.isFinite(next3) ? next3 : null, rate: v.rate, low: id === "fed" && valid(v.rangeLow) && v.rangeLow <= v.rate ? v.rangeLow : null };
  }
  return { series, calendar, asOf };
}
function pattern(rows) {
  const counts = [0, 0, 0];
  const move = (i) => Math.sign(rows[i].rate - rows[i + 1].rate);
  const gap = (i) => Date.parse(rows[i].date) - Date.parse(rows[i + 1].date);
  if (rows.length >= 3 && gap(0) <= 130 * day3) {
    for (let i = 1; i < rows.length - 1; i++) {
      if (gap(i) > 130 * day3 || gap(i - 1) > 130 * day3 || move(i) !== move(0)) continue;
      counts[1 + move(i - 1)]++;
    }
  }
  return counts;
}
function policyBoard(events, archive, now) {
  return banks.map(([code, id, country, name, label, url, watch]) => {
    const local = events.filter((e) => e.country === country).sort((a, b) => b.timestamp - a.timestamp);
    const decisions = local.filter((e) => id === "ecb" ? e.key === "deposit facility rate" : [id + " interest rate decision", "interest rate decision", "interest rate", ...id === "rbnz" ? ["official cash rate"] : id === "rba" ? ["cash rate"] : id === "boe" ? ["bank rate"] : []].includes(e.key));
    const history = /* @__PURE__ */ new Map();
    for (const row2 of archive?.series[id] || []) history.set(row2.date, row2.rate);
    const recent = decisions.filter((e) => e.timestamp <= now && valid(e.actual));
    const latest2 = recent[0], meta2 = archive?.calendar[id];
    const latestDate = latest2 ? iso(latest2.timestamp) : "";
    const archiveLatest = Array.from(history.keys()).sort().at(-1);
    const sameDayConflict = !!latest2 && recent.some((e) => iso(e.timestamp) === latestDate && e.actual !== latest2.actual);
    const archiveConflict = !!latest2 && history.has(latestDate) && history.get(latestDate) !== latest2.actual;
    for (const e of [...recent].reverse()) history.set(iso(e.timestamp), e.actual);
    const rows = Array.from(history, ([date, rate]) => ({ date, rate })).sort((a, b) => b.date.localeCompare(a.date));
    const current = rows[0];
    const conflict = !!current && (current.date === latestDate && (sameDayConflict || archiveConflict) || !!meta2 && archiveLatest === current.date && meta2.rate !== current.rate);
    const upcoming = decisions.filter((e) => e.timestamp > now && e.actual == null).at(-1);
    const options = [upcoming?.timestamp, meta2?.next].filter((t) => !!t && t > now && t - now < 150 * day3);
    const dates2 = new Set(options.map(iso));
    const scheduleConflict = dates2.size > 1;
    const next3 = dates2.size === 1 ? iso(options[0]) : null;
    const waiting = decisions.some((e) => e.actual == null && e.timestamp <= now && (!current || iso(e.timestamp) > current.date)) || !!meta2?.next && meta2.next <= now && (!current || iso(meta2.next) > current.date);
    const stale = !current || waiting || conflict || now - Date.parse(current.date) > (id === "snb" ? 115 : 84) * day3;
    const forecast = !stale && upcoming && iso(upcoming.timestamp) === next3 && valid(upcoming.forecast) ? upcoming.forecast : null;
    function factor(key) {
      const matches = local.filter((x) => x.key === key && x.timestamp <= now && now - x.timestamp < (id === "rbnz" ? 125 : 70) * day3 && valid(x.actual));
      const adjusted = (x) => /\s+s\.?a\.?$/i.test(x.title?.trim() || "");
      const e = matches.find((x) => !adjusted(x)) ?? (key === "unemployment rate" ? matches[0] : void 0);
      if (e && matches.some((x) => x.timestamp === e.timestamp && adjusted(x) === adjusted(e) && x.actual !== e.actual)) return null;
      return e ? { date: iso(e.timestamp), value: e.actual, previous: valid(e.previous) ? e.previous : null } : null;
    }
    return {
      code,
      name,
      label,
      url,
      watch,
      rows,
      next: next3,
      scheduleConflict,
      forecast,
      stale,
      conflict,
      waiting,
      low: meta2 && meta2.rate === current?.rate && !stale ? meta2.low : null,
      counts: pattern(rows),
      pce: code === "USD" ? factor("pce price index yoy") : null,
      corePce: code === "USD" ? factor("core pce price index yoy") : null,
      core: factor("core inflation rate yoy"),
      cpi: factor("inflation rate yoy"),
      jobs: factor("unemployment rate")
    };
  });
}
function initial() {
  if (Date.parse(dates.asOf) > Date.now()) return;
  const csv = records.split("\n").map((row2) => {
    const [id, date, value] = row2.split(" ");
    return [id, "", date + "T00:00:00Z", date, value, ""].join(",");
  });
  return parseArchive("bank,bank_name,time_utc,date,rate,change_bp\n" + csv.join("\n"), dates, Date.now());
}
var saved = initial();
var pending3;
var retry = 0;
var failed2 = false;
var root = "https://raw.githubusercontent.com/Interest-Rate-Decision/central-bank-interest-rates/main/data/";
var cache3;
async function loadPolicy(events) {
  if (Date.now() >= retry) {
    pending3 ??= (async () => {
      try {
        const signal = AbortSignal.timeout(45e3);
        const [a, b] = await Promise.all(["decisions.csv", "rates.json"].map((n) => fetch(root + n, { signal })));
        if (!a.ok || !b.ok) throw Error();
        const fresh = parseArchive(await a.text(), await b.json(), Date.now());
        if (saved && fresh.asOf < saved.asOf) throw Error();
        saved = fresh;
        failed2 = false;
        retry = Date.now() + 18e5;
      } catch {
        failed2 = true;
        retry = Date.now() + 6e4;
      }
    })().finally(() => {
      pending3 = void 0;
    });
    if (!saved) await Promise.race([pending3, new Promise((resolve) => setTimeout(resolve, 500))]);
  }
  const checked2 = Date.now();
  if (!cache3 || cache3.source !== saved || checked2 - cache3.at > 3e4) cache3 = { at: checked2, source: saved, banks: policyBoard(events(), saved, checked2) };
  return { checked: cache3.at, archiveAsOf: saved?.asOf ?? null, delayed: failed2 || !saved || checked2 - saved.asOf > 7 * day3, banks: cache3.banks.map((b) => ({ ...b })) };
}

// server/macro/rateDriverList.ts
var FLASH = /flash/i;
var PRELIM = /prel|flash|adv/i;
var final2 = "first estimate; the final figure follows about two weeks later";
var around = (t) => [[t - 2, 15], [t - 1, 35], [t + 1, 65], [t + 3, 85]];
var rise = (keys = ["unemployment rate"]) => ({ id: "jobless", name: "Rise in unemployment", keys, how: "rise", unit: " pt", marks: [[2, 15], [0.5, 35], [0, 50]], say: "above its lowest level of the past year" });
var growth = (key = "gdp growth rate qoq", title) => ({ id: "growth", name: "Growth in the last quarter", keys: [key], title, marks: [[-2, 15], [0, 35], [1, 65], [2, 85]] });
var RATE_LISTS = {
  USD: {
    country: "US",
    bank: "Federal Reserve",
    decision: ["interest rate"],
    drivers: [
      { id: "ism-m", name: "ISM Manufacturing PMI", keys: ["ism manufacturing pmi"], impact: 2, sign: 1, why: "The first big survey of the month. Its price part is an early hint of inflation." },
      { id: "jolts", name: "Job openings (JOLTS)", keys: ["jolts job openings"], impact: 1, sign: 1, why: "Many open jobs mean companies must pay more." },
      { id: "adp", name: "ADP private jobs", keys: ["adp employment change"], impact: 1, sign: 1, why: "An early look at the official jobs report." },
      { id: "ism-s", name: "ISM Services PMI", keys: ["ism services pmi"], impact: 2, sign: 1, why: "Services are the largest part of the US economy." },
      { id: "claims", name: "Jobless claims", keys: ["initial jobless claims"], impact: 1, sign: -1, why: "The fastest sign that people are losing their jobs." },
      { id: "nfp", name: "Non-farm payrolls", keys: ["non farm payrolls"], impact: 3, sign: 1, official: "jobs", why: "Maximum employment is one of the two goals the law gives the Fed." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 3, sign: -1, official: "jobs", why: "When it climbs, the Fed can lower rates to protect jobs." },
      { id: "wages", name: "Average hourly earnings (yearly)", keys: ["average hourly earnings yoy"], impact: 2, sign: 1, official: "jobs", why: "Fast pay growth keeps service prices rising." },
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, official: "cpi", why: "Stable prices are the other goal of the Fed." },
      { id: "core-cpi", name: "Core CPI (monthly)", keys: ["core inflation rate mom"], impact: 3, sign: 1, official: "cpi", why: "Without food and energy it shows where inflation is heading." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi yoy"], impact: 2, sign: 1, official: "ppi", why: "Costs of companies. Some of its parts go straight into PCE inflation." },
      { id: "retail", name: "Retail sales (monthly)", keys: ["retail sales mom"], impact: 2, sign: 1, official: "retail", why: "Shows whether people still spend at today\u2019s rates." },
      { id: "michigan", name: "Inflation expectations (Michigan)", keys: ["michigan inflation expectations"], title: /prel/i, impact: 1, sign: 1, note: final2, why: "If people expect high inflation, it becomes harder to bring down." },
      { id: "gdp", name: "GDP growth (yearly pace)", keys: ["gdp growth rate qoq"], impact: 2, sign: 1, official: "gdp", note: "three estimates for every quarter", why: "Strong growth gives room for high rates, weak growth asks for lower ones." },
      { id: "pce", name: "Core PCE inflation (yearly)", keys: ["core pce price index yoy"], impact: 3, sign: 1, official: "gdp", why: "The Fed\u2019s 2% goal is written in PCE prices. Core shows the trend." },
      { id: "eci", name: "Employment Cost Index", keys: ["employment cost index qoq"], impact: 2, sign: 1, official: "eci", why: "The most complete measure of pay and benefits." }
    ],
    gauges: [
      { id: "core", name: "Core PCE inflation", keys: ["core pce price index yoy"], marks: around(2) },
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: around(2) },
      { id: "expect", name: "Expected inflation, next 12 months", keys: ["michigan inflation expectations"], marks: [[1.5, 15], [2.5, 35], [4, 65], [6, 85]] },
      { id: "wages", name: "Hourly pay growth", keys: ["average hourly earnings yoy"], marks: [[1.5, 15], [2.5, 35], [4.5, 65], [5.5, 85]] },
      { id: "payrolls", name: "New jobs per month", keys: ["non farm payrolls"], how: "average3", unit: "K", marks: [[-300, 15], [0, 35], [250, 65], [500, 85]], say: "average of the last three reports" },
      rise(),
      { id: "growth", name: "GDP growth, yearly pace", keys: ["gdp growth rate qoq"], marks: [[-5, 15], [0, 35], [4, 65], [7, 85]] },
      { id: "services", name: "ISM Services PMI", keys: ["ism services pmi"], marks: [[45, 15], [50, 35], [58, 65], [62, 85]] }
    ],
    shocks: [
      { up: true, what: "Oil, tariffs or shortages make prices jump again", watch: "CPI, producer prices, core PCE" },
      { up: true, what: "Pay and hiring run too hot", watch: "Payrolls, hourly earnings, Employment Cost Index" },
      { up: true, what: "People stop believing in 2% inflation", watch: "Michigan inflation expectations" },
      { up: false, what: "Jobs are lost month after month", watch: "Payrolls below zero, unemployment, jobless claims" },
      { up: false, what: "A bank crisis or credit freeze", watch: "Bank shares, jobless claims, ISM surveys" },
      { up: false, what: "A market crash or pandemic stops spending", watch: "Retail sales, ISM Services, GDP" }
    ]
  },
  EUR: {
    country: "EU",
    bank: "European Central Bank",
    decision: ["deposit facility rate"],
    drivers: [
      { id: "sentiment", name: "Economic sentiment", keys: ["economic sentiment"], impact: 1, sign: 1, why: "Mood of companies and households in all member states." },
      { id: "expect", name: "Consumers\u2019 price expectations", keys: ["consumer inflation expectations"], impact: 1, sign: 1, why: "Shows whether households expect prices to rise faster." },
      { id: "de-cpi", name: "German inflation, first estimate", keys: ["inflation rate yoy"], country: "DE", title: /prel|flash/i, impact: 2, sign: 1, why: "Germany is the largest member state and reports before the euro area." },
      { id: "hicp", name: "Inflation HICP (yearly)", keys: ["inflation rate yoy"], title: FLASH, impact: 3, sign: 1, note: final2, why: "The ECB has one main goal: 2% HICP inflation." },
      { id: "core", name: "Core inflation (yearly)", keys: ["core inflation rate yoy"], title: FLASH, impact: 3, sign: 1, note: final2, why: "Without food and energy it shows whether the rise is lasting." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 2, sign: -1, why: "A weaker jobs market slows pay and prices." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi yoy"], impact: 1, sign: 1, why: "Energy and factory costs reach shops months later." },
      { id: "retail", name: "Retail sales (monthly)", keys: ["retail sales mom"], impact: 1, sign: 1, why: "Shows how much people spend." },
      { id: "industry", name: "Industrial production (monthly)", keys: ["industrial production mom"], impact: 1, sign: 1, why: "Europe\u2019s large factories react early to high rates." },
      { id: "zew", name: "ZEW economic sentiment", keys: ["zew economic sentiment index"], impact: 1, sign: 1, why: "What finance professionals expect for the next six months." },
      { id: "wages", name: "Wage growth (yearly)", keys: ["wage growth yoy"], impact: 2, sign: 1, why: "Pay drives service prices, which fall last." },
      { id: "pmi", name: "Composite PMI, first estimate", keys: ["s&p global composite pmi"], title: FLASH, impact: 2, sign: 1, why: "The quickest picture of the whole economy." },
      { id: "ifo", name: "German Ifo business climate", keys: ["ifo business climate"], country: "DE", impact: 1, sign: 1, why: "A survey of about 9,000 German companies." },
      { id: "credit", name: "Loans to households (yearly)", keys: ["loans to households yoy"], impact: 1, sign: 1, why: "Shows whether past rate moves already reach borrowers." },
      { id: "gdp", name: "GDP growth, first estimate", keys: ["gdp growth rate qoq"], title: FLASH, impact: 2, sign: 1, note: "two more estimates follow for every quarter", why: "A shrinking economy makes a cut more likely." }
    ],
    gauges: [
      { id: "core", name: "Core inflation", keys: ["core inflation rate yoy"], marks: around(2) },
      { id: "headline", name: "Inflation HICP", keys: ["inflation rate yoy"], marks: around(2) },
      { id: "wages", name: "Wage growth", keys: ["wage growth yoy"], marks: [[1, 15], [2, 35], [4, 65], [5.5, 85]] },
      rise(),
      growth()
    ],
    shocks: [
      { up: true, what: "Gas and energy prices jump", watch: "Producer prices, HICP first estimate" },
      { up: true, what: "The euro falls hard and imports get dearer", watch: "EUR/USD, producer prices, core inflation" },
      { up: true, what: "Large pay deals keep service prices high", watch: "Wage growth, core inflation" },
      { up: false, what: "A recession in Germany, France or Italy", watch: "PMI, Ifo, GDP, unemployment" },
      { up: false, what: "Stress between member states\u2019 bonds", watch: "Gap between Italian and German yields" },
      { up: false, what: "Inflation drops clearly below 2%", watch: "HICP and core inflation, price expectations" }
    ]
  },
  GBP: {
    country: "GB",
    bank: "Bank of England",
    decision: ["interest rate"],
    drivers: [
      { id: "house", name: "House prices (monthly)", keys: ["house price index mom"], impact: 1, sign: 1, why: "Many British mortgages are fixed for only a few years, so houses feel rates quickly." },
      { id: "brc", name: "BRC retail sales (yearly)", keys: ["brc retail sales monitor yoy"], impact: 1, sign: 1, why: "Early spending figures from the shops themselves." },
      { id: "gdp-m", name: "Monthly GDP", keys: ["gdp mom"], impact: 2, sign: 1, why: "Shows the direction of the economy every month." },
      { id: "gdp", name: "GDP of the quarter, first estimate", keys: ["gdp growth rate qoq"], title: PRELIM, impact: 2, sign: 1, note: "the final figure follows about six weeks later", why: "A shrinking economy makes a cut more likely." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 2, sign: -1, why: "Rising unemployment takes pressure off pay." },
      { id: "pay", name: "Pay without bonuses (yearly)", keys: ["average earnings excluding bonus"], impact: 3, sign: 1, why: "The Bank names pay growth as a main sign of lasting inflation." },
      { id: "payrolls", name: "Employees on payrolls", keys: ["hmrc payrolls change"], impact: 2, sign: 1, why: "Counted from tax records, so it is fast and complete." },
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, why: "The government sets the Bank a 2% CPI goal." },
      { id: "core", name: "Core CPI (yearly)", keys: ["core inflation rate yoy"], impact: 3, sign: 1, why: "Without food and energy it shows the trend." },
      { id: "services", name: "Services inflation (yearly)", keys: ["services inflation yoy"], impact: 3, sign: 1, why: "The price measure the Bank watches most for home-made inflation." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi output yoy"], impact: 1, sign: 1, why: "Factory prices reach shops months later." },
      { id: "pmi", name: "Composite PMI, first estimate", keys: ["s&p global composite pmi"], title: FLASH, impact: 2, sign: 1, why: "The quickest picture of the whole economy." },
      { id: "retail", name: "Retail sales (monthly)", keys: ["retail sales mom"], impact: 1, sign: 1, why: "Shows how much people spend." }
    ],
    gauges: [
      { id: "services", name: "Services inflation", keys: ["services inflation yoy"], marks: [[1, 15], [2, 35], [5, 65], [7, 85]] },
      { id: "core", name: "Core CPI", keys: ["core inflation rate yoy"], marks: around(2) },
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: around(2) },
      { id: "pay", name: "Pay growth without bonuses", keys: ["average earnings excluding bonus"], marks: [[1.5, 15], [2.5, 35], [5, 65], [7, 85]] },
      rise(),
      growth()
    ],
    shocks: [
      { up: true, what: "Energy bills jump", watch: "CPI, producer prices" },
      { up: true, what: "Pay keeps rising faster than output", watch: "Pay without bonuses, services inflation" },
      { up: true, what: "Pound and government bonds are sold, as in September 2022", watch: "GBP/USD, 10-year yield" },
      { up: false, what: "Companies cut staff quickly", watch: "Employees on payrolls, unemployment rate" },
      { up: false, what: "House prices fall and mortgages fail", watch: "House prices, retail sales" },
      { up: false, what: "The economy shrinks for two quarters", watch: "Monthly GDP, PMI" }
    ]
  },
  JPY: {
    country: "JP",
    bank: "Bank of Japan",
    decision: ["interest rate"],
    drivers: [
      { id: "tankan", name: "Tankan business survey", keys: ["tankan large manufacturers index"], impact: 2, sign: 1, why: "The bank\u2019s own survey of companies." },
      { id: "spending", name: "Household spending (yearly)", keys: ["household spending yoy"], impact: 1, sign: 1, why: "Shows whether higher prices scare buyers away." },
      { id: "pay", name: "Cash earnings (yearly)", keys: ["average cash earnings yoy"], impact: 3, sign: 1, why: "The bank wants to see pay and prices rise together." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi yoy"], impact: 1, sign: 1, why: "A weak yen shows here first, through import costs." },
      { id: "gdp", name: "GDP growth, first estimate", keys: ["gdp growth rate qoq"], title: PRELIM, impact: 2, sign: 1, note: "the second estimate follows about three weeks later", why: "A shrinking economy makes the bank wait." },
      { id: "core", name: "Core CPI without fresh food (yearly)", keys: ["core inflation rate yoy"], impact: 3, sign: 1, why: "The bank\u2019s own inflation forecasts use this measure." },
      { id: "corecore", name: "CPI without food and energy (yearly)", keys: ["inflation rate ex-food and energy yoy"], impact: 2, sign: 1, why: "Shows price rises that come from Japan itself." },
      { id: "sppi", name: "Services producer prices (yearly)", keys: ["services ppi yoy"], impact: 1, sign: 1, why: "Shows whether companies pass higher pay on to customers." },
      { id: "tokyo", name: "Tokyo core CPI (yearly)", keys: ["tokyo core cpi yoy"], impact: 2, sign: 1, why: "Comes about three weeks before the national figure." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 1, sign: -1, why: "Too few workers push pay up." },
      { id: "retail", name: "Retail sales (yearly)", keys: ["retail sales yoy"], impact: 1, sign: 1, why: "Shows how much people spend." },
      { id: "industry", name: "Industrial production, first estimate", keys: ["industrial production mom"], title: PRELIM, impact: 1, sign: 1, why: "Japan lives from its exports and factories." }
    ],
    gauges: [
      { id: "core", name: "Core CPI without fresh food", keys: ["core inflation rate yoy"], marks: around(2) },
      { id: "tokyo", name: "Tokyo core CPI", keys: ["tokyo core cpi yoy"], marks: around(2) },
      { id: "pay", name: "Cash earnings growth", keys: ["average cash earnings yoy"], marks: [[0, 15], [1, 35], [3, 65], [5, 85]] },
      rise(),
      growth()
    ],
    shocks: [
      { up: true, what: "The yen falls hard and imports get dearer", watch: "USD/JPY, producer prices, Tokyo core CPI" },
      { up: true, what: "The spring pay round brings large rises (first results in March)", watch: "Cash earnings, services producer prices" },
      { up: true, what: "Prices keep rising even without food and energy", watch: "CPI without food and energy" },
      { up: false, what: "The yen jumps because carry trades are closed", watch: "USD/JPY, Japanese shares" },
      { up: false, what: "World trade collapses", watch: "Tankan, industrial production, GDP" },
      { up: false, what: "Inflation slips back towards zero", watch: "Tokyo core CPI, cash earnings" }
    ]
  },
  CAD: {
    country: "CA",
    bank: "Bank of Canada",
    decision: ["interest rate"],
    drivers: [
      { id: "bos", name: "Business Outlook Survey", keys: ["boc business outlook future sales"], impact: 2, sign: 1, why: "The bank\u2019s own interviews with companies, shortly before decisions." },
      { id: "ivey", name: "Ivey PMI", keys: ["ivey pmi"], title: /s\.?a\.?$/i, impact: 1, sign: 1, why: "Shows what purchasing managers order." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 2, sign: -1, why: "Rising unemployment takes pressure off prices." },
      { id: "jobs", name: "Employment change", keys: ["employment change"], impact: 2, sign: 1, why: "New or lost jobs in the month." },
      { id: "wages", name: "Hourly wages (yearly)", keys: ["average hourly wages yoy"], impact: 2, sign: 1, why: "Fast pay growth keeps service prices rising." },
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, why: "The goal is 2%, the middle of a 1\u20133% band." },
      { id: "trim", name: "CPI trimmed mean (yearly)", keys: ["cpi trimmed-mean yoy"], impact: 3, sign: 1, why: "One of the bank\u2019s own core measures: the extremes are cut off." },
      { id: "median", name: "CPI median (yearly)", keys: ["cpi median yoy"], impact: 3, sign: 1, why: "The bank\u2019s second core measure: the price change in the middle." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi yoy"], impact: 1, sign: 1, why: "Factory prices reach shops months later." },
      { id: "retail", name: "Retail sales (monthly)", keys: ["retail sales mom"], impact: 1, sign: 1, why: "Shows how much people spend." },
      { id: "gdp-m", name: "Monthly GDP", keys: ["monthly gdp mom"], impact: 2, sign: 1, why: "Shows the direction of the economy every month." },
      { id: "gdp", name: "GDP of the quarter (yearly pace)", keys: ["gdp growth rate annualized"], impact: 2, sign: 1, why: "The bank compares it with its own forecast." }
    ],
    gauges: [
      { id: "core", name: "CPI trimmed mean", keys: ["cpi trimmed-mean yoy"], marks: around(2) },
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: around(2) },
      { id: "wages", name: "Hourly wage growth", keys: ["average hourly wages yoy"], marks: [[1, 15], [2, 35], [5, 65], [6, 85]] },
      rise(),
      growth()
    ],
    shocks: [
      { up: true, what: "Oil jumps: more income for Canada and dearer fuel", watch: "Oil price, CPI, producer prices" },
      { up: true, what: "The Canadian dollar falls or tariffs raise prices", watch: "USD/CAD, producer prices, CPI median" },
      { up: true, what: "Core inflation leaves the 1\u20133% band", watch: "CPI trimmed mean and median" },
      { up: false, what: "The USA slows down or closes its market", watch: "US data, Ivey PMI, employment" },
      { up: false, what: "Oil crashes", watch: "Oil price, monthly GDP, employment" },
      { up: false, what: "Mortgages become too heavy and houses fall", watch: "Retail sales, unemployment" }
    ]
  },
  AUD: {
    country: "AU",
    bank: "Reserve Bank of Australia",
    decision: ["rba interest rate decision"],
    drivers: [
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, why: "The goal is 2\u20133%, and the bank aims for the middle." },
      { id: "trim-m", name: "Trimmed mean, monthly (yearly change)", keys: ["rba trimmed mean cpi yoy"], impact: 2, sign: 1, why: "A new series. It fills the gap between the quarterly figures." },
      { id: "trim-q", name: "Trimmed mean, quarterly (yearly change)", keys: ["quarterly rba trimmed mean cpi yoy"], together: "inflation rate yoy", impact: 3, sign: 1, why: "The bank\u2019s preferred measure of lasting inflation." },
      { id: "spending", name: "Household spending (monthly)", keys: ["household spending mom"], impact: 1, sign: 1, why: "Most mortgages have variable rates, so spending reacts quickly." },
      { id: "consumer", name: "Consumer confidence (monthly)", keys: ["consumer confidence mom"], impact: 1, sign: 1, why: "Shows the mood of households." },
      { id: "nab", name: "NAB business conditions", keys: ["nab business conditions"], impact: 1, sign: 1, why: "Sales, profits and hiring of companies." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 3, sign: -1, why: "Full employment is the bank\u2019s second goal." },
      { id: "jobs", name: "Employment change", keys: ["employment change"], impact: 2, sign: 1, why: "New or lost jobs in the month." },
      { id: "ppi", name: "Producer prices (yearly)", keys: ["ppi yoy"], impact: 1, sign: 1, why: "Costs of companies, including building." },
      { id: "wages", name: "Wage growth (yearly)", keys: ["wage growth yoy"], impact: 2, sign: 1, why: "The bank compares it with productivity." },
      { id: "gdp", name: "GDP growth (quarterly)", keys: ["gdp growth rate qoq"], impact: 2, sign: 1, why: "Shows whether demand is still larger than supply." }
    ],
    gauges: [
      { id: "core", name: "Trimmed mean, quarterly", keys: ["quarterly rba trimmed mean cpi yoy"], marks: around(2.5) },
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: around(2.5) },
      { id: "wages", name: "Wage growth", keys: ["wage growth yoy"], marks: [[1.5, 15], [2.5, 35], [4, 65], [5, 85]] },
      rise(),
      growth()
    ],
    shocks: [
      { up: true, what: "Inflation stays above the 2\u20133% band", watch: "Trimmed mean, CPI" },
      { up: true, what: "Iron ore, coal and gas boom", watch: "Commodity prices, NAB survey, wages" },
      { up: true, what: "The Australian dollar falls hard", watch: "AUD/USD, CPI" },
      { up: false, what: "China\u2019s demand collapses", watch: "Iron ore, Chinese data, NAB survey" },
      { up: false, what: "Unemployment climbs quickly", watch: "Unemployment rate, employment change" },
      { up: false, what: "Families stop spending because of their mortgage", watch: "Household spending, consumer confidence" }
    ]
  },
  NZD: {
    country: "NZ",
    bank: "Reserve Bank of New Zealand",
    decision: ["rbnz interest rate decision"],
    drivers: [
      { id: "gdt", name: "Global dairy prices", keys: ["global dairy trade price index"], impact: 1, sign: 1, why: "Milk products are the country\u2019s largest export." },
      { id: "pmi", name: "BusinessNZ manufacturing PMI", keys: ["business nz pmi"], impact: 1, sign: 1, why: "Above 50 the factories are growing." },
      { id: "nzier", name: "NZIER business survey", keys: ["nzier business confidence"], impact: 2, sign: 1, why: "Shows spare capacity and the price plans of companies." },
      { id: "cards", name: "Card spending (monthly)", keys: ["electronic retail card spending mom"], impact: 1, sign: 1, why: "The quickest figure on spending." },
      { id: "food", name: "Food prices (monthly)", keys: ["food price index mom"], impact: 1, sign: 1, why: "A monthly sign between the quarterly inflation reports." },
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, note: "Stats NZ plans a monthly CPI from July 2027", until: "2027-12-31", why: "The bank\u2019s goal is 1\u20133%, with 2% as the middle." },
      { id: "anz", name: "ANZ business confidence", keys: ["anz business confidence"], impact: 1, sign: 1, why: "Also asks companies which prices they plan." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 3, sign: -1, why: "A weak jobs market lowers home-made inflation." },
      { id: "jobs", name: "Employment (quarterly)", keys: ["employment change qoq"], impact: 2, sign: 1, why: "New or lost jobs in the quarter." },
      { id: "wages", name: "Labour costs (yearly)", keys: ["labour costs index yoy"], impact: 2, sign: 1, why: "Pay for the same work, so it shows real pay pressure." },
      { id: "expect", name: "Expected inflation in one year", keys: ["rbnz inflation expectations 1 year"], impact: 2, sign: 1, why: "The bank\u2019s own survey. It must stay near 2%." },
      { id: "retail", name: "Retail sales (quarterly)", keys: ["retail sales qoq"], impact: 1, sign: 1, why: "Shows how much people spend." },
      { id: "gdp", name: "GDP growth (quarterly)", keys: ["gdp growth rate qoq"], impact: 2, sign: 1, why: "Shows how much spare capacity is left." }
    ],
    gauges: [
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: around(2) },
      { id: "expect", name: "Expected inflation in one year", keys: ["rbnz inflation expectations 1 year"], marks: [[0.5, 15], [1.5, 35], [3, 65], [4.5, 85]] },
      { id: "wages", name: "Labour cost growth", keys: ["labour costs index yoy"], marks: [[0.5, 15], [1.5, 35], [3.5, 65], [4.5, 85]] },
      rise(),
      growth(),
      { id: "pmi", name: "Manufacturing PMI", keys: ["business nz pmi"], marks: [[43, 15], [48, 35], [57, 65], [62, 85]] }
    ],
    shocks: [
      { up: true, what: "Inflation stays above the 1\u20133% band", watch: "CPI, expected inflation" },
      { up: true, what: "The New Zealand dollar falls and fuel gets dearer", watch: "NZD/USD, food prices, CPI" },
      { up: true, what: "Dairy prices boom", watch: "Global dairy prices, business surveys" },
      { up: false, what: "Dairy prices or Chinese demand collapse", watch: "Global dairy prices, Chinese data" },
      { up: false, what: "Unemployment climbs quickly", watch: "Unemployment rate, employment" },
      { up: false, what: "The housing market falls", watch: "Retail sales, card spending" }
    ]
  },
  CHF: {
    country: "CH",
    bank: "Swiss National Bank",
    decision: ["snb interest rate decision"],
    drivers: [
      { id: "pmi", name: "Manufacturing PMI", keys: ["procure.ch manufacturing pmi"], impact: 1, sign: 1, why: "Above 50 the factories are growing." },
      { id: "retail", name: "Retail sales (monthly)", keys: ["retail sales mom"], impact: 1, sign: 1, why: "Shows how much people spend." },
      { id: "cpi", name: "CPI inflation (yearly)", keys: ["inflation rate yoy"], impact: 3, sign: 1, why: "The bank wants inflation above 0 and below 2%." },
      { id: "unemployment", name: "Unemployment rate", keys: ["unemployment rate"], impact: 1, sign: -1, why: "Low in Switzerland, so even small moves count." },
      { id: "import", name: "Producer and import prices (yearly)", keys: ["producer & import prices yoy"], impact: 2, sign: 1, why: "Shows how the franc changes the price of imports." },
      { id: "gdp", name: "GDP growth, first estimate", keys: ["gdp growth rate qoq"], title: FLASH, impact: 2, sign: 1, note: "the full figure follows two to three weeks later", why: "Shows whether the strong franc hurts the economy." },
      { id: "kof", name: "KOF leading indicator", keys: ["kof leading indicators"], impact: 1, sign: 1, why: "Points to growth in the coming months. 100 is normal." }
    ],
    gauges: [
      { id: "headline", name: "CPI inflation", keys: ["inflation rate yoy"], marks: [[-1, 15], [0, 35], [2, 65], [3, 85]] },
      { id: "import", name: "Producer and import prices", keys: ["producer & import prices yoy"], marks: [[-5, 15], [-2, 35], [3, 65], [5, 85]] },
      rise(),
      growth(),
      { id: "pmi", name: "Manufacturing PMI", keys: ["procure.ch manufacturing pmi"], marks: [[43, 15], [48, 35], [58, 65], [63, 85]] }
    ],
    shocks: [
      { up: true, what: "The franc falls and imports get dearer", watch: "EUR/CHF, producer and import prices" },
      { up: true, what: "Inflation reaches 2% or more", watch: "CPI" },
      { up: true, what: "An energy shock in Europe", watch: "Producer and import prices, CPI" },
      { up: false, what: "Investors flee into the franc and it jumps", watch: "EUR/CHF. The bank can also go below zero or buy foreign currency" },
      { up: false, what: "Prices start to fall", watch: "CPI below zero" },
      { up: false, what: "Exports slump", watch: "KOF, manufacturing PMI, GDP" }
    ]
  }
};

// server/macro/rateDates.ts
var days = (year, list) => list.trim().split(/\s+/).map((d) => `${year}-${d}`);
var monthly = (year, n) => n.flatMap((d, i) => d ? [`${year}-${String(i + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`] : []);
var DECISION_DATES = {
  // Revised on 12 Nov 2026: the October meeting is about strategy only and ends without a decision, so seven in 2027.
  USD: { url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm", dates: [...days(2027, "01-27 03-17 04-28 06-09 07-28 09-15 11-17"), "2028-01-26"] },
  EUR: { url: "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html", dates: [...days(2027, "02-04 03-18 04-29 06-10 07-22 09-09 10-28 12-16"), ...days(2028, "02-03 03-23 05-04 06-08 07-20 09-07 10-12 12-07")] },
  GBP: { url: "https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates", dates: days(2027, "02-04 03-18 04-29 06-17 07-29 09-16 11-04 12-16") },
  JPY: { url: "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm", dates: days(2027, "01-22 03-18 04-28 06-11 07-22 09-22 10-29 12-17") },
  CAD: { url: "https://www.bankofcanada.ca/2026/07/bank-canada-publishes-2027-schedule-policy-interest-rate-announcements-other-major-publications/", dates: days(2027, "01-27 03-03 04-28 06-02 07-21 09-08 10-27 12-08") },
  AUD: { url: "https://www.rba.gov.au/schedules-events/board-meeting-schedules.html", dates: [...days(2027, "02-09 03-23 05-04 06-22 08-10 09-28 11-02 12-14"), ...days(2028, "02-08 03-28 05-02 06-20 08-01 09-19 11-07 12-12")] },
  NZD: { url: "https://www.rbnz.govt.nz/news-and-events/how-we-release-information/ocr-decision-dates-and-financial-stability-report-dates-to-feb-2028", dates: [...days(2027, "02-10 03-17 05-05 06-16 08-04 09-15 10-27 12-08"), "2028-02-09"] },
  CHF: { url: "https://www.snb.ch/en/services-events/digital-services/event-schedule", dates: [...days(2027, "03-18 06-24 09-23 12-16"), "2028-03-23"] }
};
var MISSED_DECISIONS = { CHF: [{ date: "2008-11-20", rate: 1 }] };
var PFEI = "https://www.whitehouse.gov/wp-content/uploads/2026/10/FY2027-PFEI.pdf";
var US_DATES = {
  jobs: { url: PFEI, dates: monthly(2027, [8, 5, 5, 2, 7, 4, 2, 6, 3, 8, 5, 3]) },
  cpi: { url: PFEI, dates: monthly(2027, [13, 11, 10, 13, 12, 10, 14, 11, 14, 14, 10, 10]) },
  ppi: { url: PFEI, dates: monthly(2027, [14, 12, 12, 14, 13, 11, 15, 10, 10, 15, 12, 15]) },
  eci: { url: PFEI, dates: monthly(2027, [29, 0, 0, 30, 0, 0, 30, 0, 0, 29, 0, 0]) },
  gdp: { url: PFEI, dates: monthly(2027, [28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22]) },
  retail: { url: PFEI, dates: monthly(2027, [15, 17, 16, 16, 14, 16, 16, 16, 16, 15, 16, 15]) }
};

// server/macro/rateDrivers.ts
var DAY = 864e5;
var ZONES = { US: "America/New_York", EU: "Europe/Berlin", DE: "Europe/Berlin", GB: "Europe/London", JP: "Asia/Tokyo", CA: "America/Toronto", AU: "Australia/Sydney", NZ: "Pacific/Auckland", CH: "Europe/Zurich" };
var clocks = /* @__PURE__ */ new Map();
function localDay(at, country) {
  let f = clocks.get(country);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: ZONES[country] || "UTC", year: "numeric", month: "2-digit", day: "2-digit" });
    clocks.set(country, f);
  }
  return f.format(at);
}
var ms = (d) => Date.parse(d + "T00:00:00Z");
var shift = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
var uniq = (a) => [...new Set(a)].sort();
var WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var MONTHS2 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
function perYear(seen) {
  if (seen >= 40) return 52;
  return [1, 2, 4, 8, 12, 24].reduce((best, n) => Math.abs(Math.log(n / Math.max(1, seen))) < Math.abs(Math.log(best / Math.max(1, seen))) ? n : best, 1);
}
function stretch(dates2) {
  const d = dates2.map((x) => Number(x.slice(8))).sort((a, b) => a - b), need = Math.ceil(d.length * 0.8), ring = [...d, ...d.map((x) => x + 31)];
  let best = [d[0], d[d.length - 1]];
  for (let i = 0; i < d.length; i++) {
    const end2 = ring[i + need - 1];
    if (end2 - ring[i] < best[1] - best[0]) best = [ring[i], end2];
  }
  return [best[0], best[1] > 31 ? best[1] - 31 : best[1]];
}
function usualDays(dates2, year) {
  if (!dates2.length) return "";
  const week = /* @__PURE__ */ new Map();
  for (const d of dates2) {
    const w = new Date(ms(d)).getUTCDay();
    week.set(w, (week.get(w) || 0) + 1);
  }
  const [top, hits] = [...week].sort((a2, b2) => b2[1] - a2[1])[0];
  const fixed = hits / dates2.length >= 0.75 && dates2.length >= 3;
  if (year === 52) return fixed ? `Every ${WEEK[top]}` : "Every week";
  const months = year <= 8 ? " in " + uniq(dates2.map((d) => d.slice(5, 7))).map((m) => MONTHS2[Number(m) - 1]).join(", ") : "";
  const day5 = (d) => Number(d.slice(8));
  if (fixed && year >= 12 && year < 24) {
    const own = dates2.filter((d) => new Date(ms(d)).getUTCDay() === top), nth = /* @__PURE__ */ new Map();
    for (const d of own) nth.set(Math.ceil(day5(d) / 7), (nth.get(Math.ceil(day5(d) / 7)) || 0) + 1);
    const [n, c] = [...nth].sort((a2, b2) => b2[1] - a2[1])[0];
    if (c / dates2.length >= 0.65 && n <= 4) return `${["First", "Second", "Third", "Fourth"][n - 1]} ${WEEK[top]} of the month`;
  }
  if (year >= 24) return fixed ? `Every second ${WEEK[top]}` : "Twice a month";
  const [a, b] = stretch(dates2), wide = (b >= a ? b - a : b + 31 - a) > 10;
  if (months && wide) return fixed ? `A ${WEEK[top]}${months}` : months.trim().replace("in", "In");
  const span = a === b ? `${ordinal(a)}` : `${ordinal(a)} to ${ordinal(b)}`;
  return (fixed ? `${WEEK[top]}, ${span}` : span) + (months || (fixed ? "" : " of the month"));
}
function slot(dates2) {
  if (!dates2.length) return 99;
  let x = 0, y = 0;
  for (const d of dates2) {
    const a = Number(d.slice(8)) / 30.5 * 2 * Math.PI;
    x += Math.cos(a);
    y += Math.sin(a);
  }
  const v = Math.atan2(y, x) / (2 * Math.PI) * 30.5;
  return Math.round((v < 0.5 ? v + 30.5 : v) % 30.5 * 10) / 10;
}
var ADJUSTED = /\s+s\.?a\.?$/i;
function pick(events, keys, title) {
  for (const key of keys) {
    let l = events.filter((e) => e.key === key && (!title || title.test(e.title.trim())));
    if (!title && l.some((e) => !ADJUSTED.test(e.title.trim()))) l = l.filter((e) => !ADJUSTED.test(e.title.trim()));
    if (l.length) return l;
  }
  return [];
}
function points(list, country, now) {
  const by = /* @__PURE__ */ new Map();
  for (const e of list) if (e.timestamp <= now && typeof e.actual === "number") {
    const day5 = localDay(e.timestamp, country);
    by.set(day5, { day: day5, at: e.timestamp, value: e.actual, event: e });
  }
  return [...by.values()].sort((a, b) => a.at - b.at);
}
var text = (v, e) => typeof v === "number" && Number.isFinite(v) ? `${v < 0 ? "\u2212" : ""}${Number(Math.abs(v).toFixed(2))}${e.scale || ""}${e.unit === "%" ? "%" : ""}` : null;
function dailyMoves(rows) {
  const at = (w) => rows.filter((r) => new Date(ms(r.date)).getUTCDay() === w).length;
  const late = at(0) > at(5) ? 1 : 0;
  const out = /* @__PURE__ */ new Map();
  for (let i = 1; i < rows.length; i++) if (ms(rows[i].date) - ms(rows[i - 1].date) <= 5 * DAY) out.set(shift(rows[i].date, late), Math.abs(rows[i].value - rows[i - 1].value) * 100);
  return out;
}
var mean = (a) => Math.round(a.reduce((s, v) => s + v, 0) / a.length * 10) / 10;
function nextDate(future, official, past, country, now, year) {
  const today = localDay(now, country), e = [...future].sort((a, b) => a.timestamp - b.timestamp)[0];
  const planned = official.find((d) => d >= today && !past.includes(d));
  if (e && (!planned || localDay(e.timestamp, country) <= shift(planned, 10))) return { date: localDay(e.timestamp, country), at: e.timestamp, basis: "calendar" };
  if (planned) return { date: planned, at: null, basis: "official" };
  if (e) return { date: localDay(e.timestamp, country), at: e.timestamp, basis: "calendar" };
  const gap = Math.round(365 / year * 0.45), last2 = past[past.length - 1];
  const guess = past.map((d) => shift(d, 364)).find((d) => d >= today && (!last2 || ms(d) - ms(last2) > gap * DAY));
  return guess ? { date: guess, at: null, basis: "usual" } : null;
}
function yearRow(done, set, y, whole) {
  return MONTHS2.map((_, m) => {
    const key = `${y}-${String(m + 1).padStart(2, "0")}`, before = `${y - 1}-${String(m + 1).padStart(2, "0")}`;
    const own = done.filter((d) => d.startsWith(key)), fixed = set.filter((d) => d.startsWith(key)), old = done.filter((d) => d.startsWith(before));
    const days2 = (l) => uniq(l).map((d) => Number(d.slice(8)));
    if (own.length || fixed.length) return { days: days2([...own, ...fixed]), kind: fixed.length ? "set" : "done" };
    return old.length && !whole ? { days: days2(old), kind: "usual" } : null;
  });
}
function row(spec, list, code, events, moves, now) {
  const d = "decision" in spec ? null : spec, country = d?.country || list.country, today = localDay(now, country);
  const all = pick(events.filter((e) => e.country === country), spec.keys, d?.title);
  const pts = points(all, country, now), figures = pts.length > 0;
  const listed2 = uniq(all.filter((e) => e.timestamp <= now).map((e) => localDay(e.timestamp, country)));
  let past = figures ? pts.map((p2) => p2.day) : listed2;
  if (figures && listed2.length > past.length) {
    const apart = 365 / perYear(past.filter((x) => x > shift(today, -366)).length) * 0.45 * DAY;
    past = uniq([...past, ...listed2.filter((x) => ms(today) - ms(x) > 14 * DAY && past.every((o) => Math.abs(ms(o) - ms(x)) > apart))]);
  }
  let future = all.filter((e) => e.timestamp > now && typeof e.actual !== "number");
  if (d?.together) {
    const monthly2 = pick(events.filter((e) => e.country === country), [d.together]);
    future = future.map((e) => {
      const q = /^Q([1-4]) (\d{4})$/.exec(e.period || "");
      const twin = q && monthly2.find((m) => m.period && new RegExp(`^${MONTHS2[Number(q[1]) * 3 - 1]}\\w*\\.? ${q[2]}$`).test(m.period));
      return twin ? { ...e, timestamp: twin.timestamp } : e;
    });
  }
  const official = (d ? d.official ? US_DATES[d.official] : void 0 : DECISION_DATES[code])?.dates || [];
  const lastYear = past.filter((x) => x > shift(today, -366)), y = Number(today.slice(0, 4));
  const planned = official.filter((x) => x.startsWith(String(y)));
  const times = planned.length >= 4 ? planned.length : perYear(lastYear.length);
  const fixedAhead = uniq([...future.map((e) => localDay(e.timestamp, country)), ...official.filter((x) => x >= today && !past.includes(x))]);
  const basis = planned.length >= times * 0.75 ? planned : uniq([...lastYear, ...fixedAhead.filter((x) => x <= shift(today, 40))]).slice(-Math.max(times, 4));
  const next3 = nextDate(future, official, past, country, now, times);
  const p = pts[pts.length - 1];
  const swing = !!p && /\b(mom|qoq|change)\b|dairy trade/.test(p.event.key), known = !p ? null : p.event.forecast ?? (swing ? null : p.event.previous);
  const hits = past.map((x) => moves.get(x)).filter((v) => v !== void 0);
  const live = new Set(future.map((e) => localDay(e.timestamp, country).slice(0, 7)));
  const ahead = times >= 24 ? fixedAhead : fixedAhead.filter((x) => future.some((e) => localDay(e.timestamp, country) === x) || !live.has(x.slice(0, 7)));
  return {
    id: d ? d.id : "decision",
    name: spec.name,
    impact: d ? d.impact : 3,
    sign: d ? d.sign : 1,
    why: d ? d.why : "The bank announces its rate and explains it.",
    perYear: times,
    note: d?.note && !(d.until && today > d.until) ? d.note : "",
    usual: usualDays(basis, times),
    slot: times === 52 ? 0 : slot(basis),
    next: next3,
    last: p ? { day: p.day, text: text(p.value, p.event), before: text(p.event.previous, p.event), expected: text(p.event.forecast, p.event), push: d && typeof known === "number" ? Math.sign(Math.round((p.value - known) * 1e3)) * d.sign : 0 } : null,
    moved: hits.length >= 4 ? { bp: mean(hits), n: hits.length } : null,
    year: yearRow(past, ahead, y, planned.length >= 4)
  };
}
function place(marks, v) {
  const m = [...marks].sort((a, b) => a[0] - b[0]);
  if (m.length < 2) return 50;
  let i = m.findIndex(([x]) => v < x);
  if (i === 0) i = 1;
  if (i < 0) i = m.length - 1;
  const [x0, p0] = m[i - 1], [x1, p1] = m[i], at = p0 + (v - x0) / (x1 - x0) * (p1 - p0);
  return Math.round(Math.max(3, Math.min(97, at)) * 10) / 10;
}
var leanOf = (p) => p <= 15 ? -2 : p <= 35 ? -1 : p >= 85 ? 2 : p >= 65 ? 1 : 0;
function gauge(g, list, events, now) {
  const pts = points(pick(events.filter((e) => e.country === list.country), g.keys, g.title), list.country, now), p = pts[pts.length - 1];
  if (!p || now - p.at > 200 * DAY) return null;
  let v = p.value, unit = g.unit ?? (p.event.unit === "%" ? "%" : "");
  if (g.how === "average3") {
    if (pts.length < 3) return null;
    v = mean(pts.slice(-3).map((x) => x.value));
    unit = p.event.scale || "";
  }
  if (g.how === "rise") {
    const monthly2 = pts.length >= 9, smooth = monthly2 ? pts.slice(2).map((_, i) => (pts[i].value + pts[i + 1].value + pts[i + 2].value) / 3) : pts.map((x) => x.value);
    if (smooth.length < 4) return null;
    v = Math.round((smooth[smooth.length - 1] - Math.min(...smooth.slice(monthly2 ? -13 : -5))) * 100) / 100;
  }
  const at = place(g.marks, v), mark = (pos) => {
    const m = g.marks.find((x) => x[1] === pos);
    return m ? `${m[0] < 0 ? "\u2212" : ""}${Math.abs(m[0])}${m[0] || unit === "%" ? unit : ""}` : null;
  };
  return { id: g.id, name: g.name, now: `${g.how === "rise" && v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Number(Math.abs(v).toFixed(2))}${unit}`, day: p.day, place: at, lean: leanOf(at), bigCut: mark(15), cut: mark(35), hike: mark(65), bigHike: mark(85), say: g.say || "" };
}
function biggest(rows, missed = []) {
  const have = new Set(rows.map((x) => x.date)), r = (rows.length < 5 ? [] : [...rows, ...missed.filter((m) => !have.has(m.date) && rows.some((x) => x.date < m.date))]).sort((a, b) => a.date.localeCompare(b.date));
  if (!r.length) return null;
  let hike = null, cut = null;
  for (let i = 1; i < r.length; i++) {
    const step = Math.round((r[i].rate - r[i - 1].rate) * 1e3) / 1e3;
    if (step > 0 && (!hike || step >= hike.step)) hike = { step, date: r[i].date };
    if (step < 0 && (!cut || step <= cut.step)) cut = { step, date: r[i].date };
  }
  return { since: r[0].date.slice(0, 4), hike, cut };
}
function rateDrivers(code, events, yields, history, now) {
  const list = Object.hasOwn(RATE_LISTS, code) ? RATE_LISTS[code] : null;
  if (!list) return null;
  const moves = dailyMoves(yields.rows), wanted = /* @__PURE__ */ new Set([list.country, ...list.drivers.map((d) => d.country || "")]);
  const own = events.filter((e) => wanted.has(e.country));
  const decision = row({ decision: true, name: "Interest rate decision", keys: list.decision }, list, code, own, moves, now);
  const rows = list.drivers.map((d) => row(d, list, code, own, moves, now)).filter((r) => r.next || r.last);
  const normal = [...moves.values()];
  return {
    code,
    bank: list.bank,
    year: Number(localDay(now, list.country).slice(0, 4)),
    today: localDay(now, list.country),
    decision,
    rows,
    normal: normal.length >= 60 ? { bp: mean(normal), n: normal.length, tenor: yields.tenor, source: yields.source } : null,
    gauges: list.gauges.map((g) => gauge(g, list, own, now)).filter((g) => !!g),
    shocks: list.shocks,
    record: biggest(history, MISSED_DECISIONS[code]),
    sources: [{ name: "TradingView calendar", url: "https://www.tradingview.com/economic-calendar/" }, { name: `${list.bank} meeting dates`, url: DECISION_DATES[code].url }, ...code === "USD" ? [{ name: "US government release schedule", url: US_DATES.jobs.url }] : []]
  };
}

// server/macro/sources/tvCalendar.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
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
var calendarLiveAt = () => lastLiveLoad;
var SERVERLESS = !!(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
var HISTORY_DAYS = SERVERLESS ? 240 : 400;
var HISTORY_TTL = 6 * 60 * 60 * 1e3;
var version = 0;
var same = (a, b) => {
  const x = a, y = b;
  for (const k in y) if (x[k] !== y[k]) return false;
  for (const k in x) if (!(k in y)) return false;
  return true;
};
function merge(events) {
  for (const e of events) {
    const old = store2.get(e.id);
    if (old && same(old, e)) continue;
    store2.set(e.id, e);
    version++;
  }
}
function withDeadline(p, ms2, what) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} timed out after ${Math.round(ms2 / 1e3)}s`)), ms2))]);
}
var CAL_SNAPSHOT_URL = process.env.PPFX_CAL_SNAPSHOT_URL || "https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/calendar-data/calendar.json";
var lastSnapshotLoad = 0;
var lastTopUpTry = 0;
async function parseEventsChunked(text2) {
  const key = text2.indexOf('"events"');
  const open = key < 0 ? -1 : text2.indexOf("[", key);
  if (open < 0) {
    const j = JSON.parse(text2);
    return Array.isArray(j?.events) ? j.events : [];
  }
  const out = [];
  let depth = 0, inStr = false, esc = false, start = -1, sliceEnd = open + 12e4;
  for (let i = open + 1; i < text2.length; i++) {
    const c = text2.charCodeAt(i);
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
          out.push(JSON.parse(text2.slice(start, i + 1)));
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
  for (const p of [import_path.default.join(process.cwd(), "data", "calendar_seed.json"), import_path.default.join(process.cwd(), "dist", "calendar_seed.json")]) {
    try {
      const text2 = await import_fs.default.promises.readFile(p, "utf8").catch(() => "");
      if (!text2) continue;
      const rows = await parseEventsChunked(text2);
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
var snapshotTag = "";
async function newestTag() {
  try {
    const r = await fetch(CAL_SNAPSHOT_URL, { method: "HEAD", signal: AbortSignal.timeout(12e3) });
    return r.ok ? r.headers.get("etag") || "" : "";
  } catch {
    return "";
  }
}
async function loadCalendarSnapshot() {
  const tag = await newestTag();
  if (tag && tag === snapshotTag && store2.size > 0) {
    lastSnapshotLoad = Date.now();
    return store2.size;
  }
  const text2 = await withDeadline(fetchText(CAL_SNAPSHOT_URL, { timeoutMs: 4e4, retries: 1 }), 75e3, "calendar snapshot");
  const rows = await parseEventsChunked(text2);
  const evs = rows.filter((e) => e && typeof e.id === "string" && Number.isFinite(e.timestamp) && typeof e.key === "string");
  if (evs.length < 500) throw new Error("Calendar snapshot is empty or malformed");
  for (let i = 0; i < evs.length; i += 2e3) {
    merge(evs.slice(i, i + 2e3));
    await new Promise((r) => setImmediate(r));
  }
  lastSnapshotLoad = Date.now();
  snapshotTag = tag;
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
        const recent = await withDeadline(fetchRange(new Date(now - 3 * 864e5), new Date(now + 10 * 864e5)), 6e4, "live calendar");
        if (!recent.length) throw Error("Empty live calendar");
        merge(recent);
        lastLiveLoad = Date.now();
      })()
    );
  }
  if (tasks.length === 0) return;
  const settled = await Promise.allSettled(tasks);
  const failed4 = settled.find((r) => r.status === "rejected");
  if (failed4) markFailure(TV_SOURCE_ID, failed4.reason);
  if (store2.size > 0) markSuccess(TV_SOURCE_ID, store2.size);
  else if (failed4) throw failed4.reason;
}
var supplemental = () => [];
function setSupplementalProvider(fn) {
  supplemental = fn;
}
var listed = null;
function getAllEvents() {
  const more = supplemental();
  if (listed && listed.version === version && listed.extra.length === more.length && listed.extra.every((e, i) => e === more[i])) return listed.list;
  const base = Array.from(store2.values());
  const have = new Set(base.filter((e) => /^core inflation rate yoy$|^core cpi yoy$/.test(e.key) && e.actual != null).map((e) => e.country));
  const list = base.concat(more.filter((e) => !have.has(e.country))).sort((a, b) => a.timestamp - b.timestamp);
  listed = { version, extra: more.slice(), list };
  return list;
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

// server/dataPath.ts
var import_fs2 = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_os = __toESM(require("os"), 1);
var import_node_crypto = require("node:crypto");
var resolvedDataDir = null;
function getDataDir() {
  if (resolvedDataDir) return resolvedDataDir;
  const cwdData = import_path2.default.join(process.cwd(), "data");
  let isCwdWritable = false;
  try {
    if (!import_fs2.default.existsSync(cwdData)) {
      import_fs2.default.mkdirSync(cwdData, { recursive: true });
    }
    const testFile = import_path2.default.join(cwdData, `.test_write_${Date.now()}`);
    import_fs2.default.writeFileSync(testFile, "1");
    import_fs2.default.unlinkSync(testFile);
    isCwdWritable = true;
  } catch {
    isCwdWritable = false;
  }
  if (isCwdWritable && !process.env.VERCEL) {
    resolvedDataDir = cwdData;
    return resolvedDataDir;
  }
  const tmpData = import_path2.default.join(import_os.default.tmpdir(), "primepipfx_data");
  try {
    if (!import_fs2.default.existsSync(tmpData)) {
      import_fs2.default.mkdirSync(tmpData, { recursive: true });
    }
  } catch (e) {
    console.warn("[DATA] Error creating tmpData dir:", e);
  }
  try {
    if (import_fs2.default.existsSync(cwdData)) {
      const files2 = import_fs2.default.readdirSync(cwdData);
      for (const file of files2) {
        const src = import_path2.default.join(cwdData, file);
        const dest = import_path2.default.join(tmpData, file);
        if (!import_fs2.default.existsSync(dest)) {
          try {
            const stat = import_fs2.default.statSync(src);
            if (stat.isFile()) {
              import_fs2.default.copyFileSync(src, dest);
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
    if (!import_fs2.default.existsSync(dir)) {
      import_fs2.default.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.warn("[DATA] ensureDataDir warning:", err);
  }
  return dir;
}
function getDataFilePath(filename) {
  return import_path2.default.join(getDataDir(), filename);
}
var memoryFileCache = /* @__PURE__ */ new Map();
function safeReadJsonFile(filename, fallback) {
  const filePath = getDataFilePath(filename);
  try {
    if (import_fs2.default.existsSync(filePath)) {
      const raw = import_fs2.default.readFileSync(filePath, "utf8");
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
    const seedPath = import_path2.default.join(process.cwd(), "data", filename);
    if (import_fs2.default.existsSync(seedPath)) {
      const raw = import_fs2.default.readFileSync(seedPath, "utf8");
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
    import_fs2.default.writeFileSync(temp, raw, { encoding: "utf8", mode: 384, flag: "wx" });
    import_fs2.default.renameSync(temp, file);
    memoryFileCache.set(filename, raw);
    return;
  }
  memoryFileCache.set(filename, raw);
  try {
    ensureDataDir();
    const filePath = getDataFilePath(filename);
    import_fs2.default.writeFileSync(filePath, raw, "utf8");
  } catch (err) {
    console.warn(`[DATA] Failed writing ${filename} to disk (kept in memory cache):`, err);
  }
}

// server/macro/usReleaseCache.ts
var import_node_fs = require("node:fs");
var import_promises = require("node:fs/promises");
var import_node_path = require("node:path");
var import_node_crypto2 = require("node:crypto");
function releaseCache(key, parse) {
  const file = () => (0, import_node_path.join)(getDataDir(), "macro-" + key + ".json");
  return {
    read() {
      try {
        const { checked: checked2, raw } = JSON.parse((0, import_node_fs.readFileSync)(file(), "utf8"));
        if (Number.isFinite(checked2) && checked2 <= Date.now() && Date.now() - checked2 < 7 * 864e5)
          return { checked: checked2, value: parse(raw) };
      } catch {
      }
    },
    async save(raw) {
      try {
        const dest = file(), tmp = dest + "." + (0, import_node_crypto2.randomUUID)();
        await (0, import_promises.writeFile)(tmp, JSON.stringify({ checked: Date.now(), raw }));
        await (0, import_promises.rename)(tmp, dest);
      } catch {
      }
    }
  };
}

// server/macro/meetingOdds.ts
var feed = "https://predictionmarketspicks.com/api/public/fed-divergence";
var dayMs = 864e5;
function dateOf(day5) {
  const t = Date.parse(day5);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day5) throw Error("Invalid date");
  return t;
}
function parseMeeting(raw, now = Date.now()) {
  const date = raw?.meeting?.date;
  const meeting = dateOf(date);
  const asOf = Date.parse(raw.asOf);
  if (raw.basis !== "per_meeting" || raw.meeting.decision != null || !Number.isFinite(asOf) || asOf > now + 3e5 || asOf >= meeting + dayMs || meeting + dayMs <= now) throw Error("Invalid meeting");
  const rows = raw.series.filter((r) => r?.venue === "futures" && r.source === "live");
  const latest2 = rows.reduce((d, r) => Math.max(d, dateOf(r.day)), 0);
  if (!latest2 || latest2 > asOf) throw Error("Invalid capture");
  const day5 = new Date(latest2).toISOString().slice(0, 10);
  const prices = rows.filter((r) => r.day === day5);
  function quote(name) {
    const hits = prices.filter((r) => r.outcome === name);
    const p = hits[0]?.probability;
    if (hits.length !== 1 || !Number.isFinite(p) || p < 0 || p > 1) throw Error("Missing or invalid price");
    return p;
  }
  const cut = quote("CUT-25"), hold = quote("HOLD"), hike = quote("HIKE-25");
  if (prices.length !== 3 || Math.abs(cut + hold + hike - 1) > 0.015) throw Error("Inconsistent odds");
  return { date, day: day5, asOf, cut, hold, hike };
}
var cache4 = releaseCache("futures", parseMeeting);
var saved2 = cache4.read()?.value;
var next2 = 0;
var failed3 = false;
var pending4;
async function meetingOdds() {
  if (Date.now() >= next2) {
    pending4 ??= fetch(feed, { headers: { "User-Agent": "PrimePipFX/1.0 (+https://primepipfx.site)" }, signal: AbortSignal.timeout(35e3) }).then(async (r) => {
      if (!r.ok) throw Error();
      const raw = await r.json(), value = parseMeeting(raw);
      if (saved2 && (value.date < saved2.date || value.day < saved2.day || value.asOf < saved2.asOf)) throw Error();
      saved2 = value;
      failed3 = false;
      next2 = Date.now() + 9e5;
      void cache4.save(raw);
    }).catch(() => {
      failed3 = true;
      next2 = Date.now() + 3e4;
    }).finally(() => {
      pending4 = void 0;
    });
    if (!saved2) await Promise.race([pending4, new Promise((resolve) => setTimeout(resolve, 9500))]);
  }
  const now = Date.now();
  if (!saved2 || now >= Date.parse(saved2.date) + dayMs || now - Date.parse(saved2.day) > 4 * dayMs) return null;
  return { ...saved2, delayed: failed3 || now - saved2.asOf > 72e5 || now - Date.parse(saved2.day) > dayMs * 2 };
}

// server/macro/fedRates.ts
var source2 = "https://markets.newyorkfed.org/api/rates/unsecured/effr/last/5.json";
function parseRates(raw) {
  if (!Array.isArray(raw?.refRates)) throw Error("Missing rates");
  const dates2 = /* @__PURE__ */ new Set();
  const rates = [];
  for (const row2 of raw.refRates) {
    if (row2?.type !== "EFFR") continue;
    const { effectiveDate: date, percentRate: effective, targetRateFrom: low, targetRateTo: high } = row2;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || Date.parse(date) > Date.now() || ![effective, low, high].every(Number.isFinite) || low > high || dates2.has(date)) throw Error("Invalid dated rate");
    dates2.add(date);
    rates.push({ date, effective, low, high });
  }
  if (!rates.length) throw Error("No EFFR");
  return rates.sort((a, b) => b.date.localeCompare(a.date));
}
var cache5 = releaseCache("effr", parseRates);
var previous = cache5.read();
var saved3 = previous ? { checked: previous.checked, rates: previous.value } : void 0;
var pending5;
var retry2 = 0;
async function fedRates() {
  if ((!saved3 || Date.now() - saved3.checked >= 3e5) && Date.now() >= retry2) {
    pending5 ??= fetch(source2, { signal: AbortSignal.timeout(35e3) }).then(async (r) => {
      if (!r.ok) throw Error();
      const raw = await r.json(), rates = parseRates(raw);
      if (saved3 && rates[0].date < saved3.rates[0].date) throw Error();
      saved3 = { rates, checked: Date.now() };
      retry2 = 0;
      void cache5.save(raw);
    }).catch(() => {
      retry2 = Date.now() + 6e4;
    }).finally(() => {
      pending5 = void 0;
    });
    if (!saved3) await Promise.race([pending5, new Promise((resolve) => setTimeout(resolve, 9500))]);
  }
  if (!saved3) throw Error("NY Fed temporarily unavailable");
  return { ...saved3, source: source2, delayed: !!retry2 || Date.now() - saved3.checked > 6e5 || Date.now() - Date.parse(saved3.rates[0].date) > 5 * 864e5 };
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
var day4 = 864e5;
var asPkr = ([latest2, previous2]) => [[prior, previous2 * 1e3], [end, latest2 * 1e3]];
function latestIncomePeriod(r) {
  if (!r) return;
  return Object.entries(r.ts).filter(([key]) => /^(annual|quarterly|trailing)(NetIncome|OperatingIncome|TotalRevenue)$/.test(key)).map(([, values]) => values.at(-1)?.[0]).filter((date) => !!date).sort().at(-1);
}
function issuerQuarter(symbol, r, now) {
  const f = Object.hasOwn(filings, symbol) ? filings[symbol] : void 0;
  if (!f || !Number.isFinite(now) || now < Date.parse(f.approved) + day4 || now > Date.parse(end) + 150 * day4 || (latestIncomePeriod(r) ?? "") > end) return null;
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
var DAYS2 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MONTHS3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var pkt = (at) => {
  const d = new Date(at + 5 * 36e5);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${DAYS2[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS3[d.getUTCMonth()]}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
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
  const pick2 = (hi.length ? hi : ups).slice(0, 3);
  for (const u of pick2) watch.push(eventLine(u, a, 1, now, label));
  if (!pick2.length) watch.push({ tone: "info", en: `No release for ${label} is scheduled in the data window. It will mostly move with new readings and market-based inputs.`, ur: `${label} \u06A9\u06CC \u06A9\u0648\u0626\u06CC \u0631\u06CC\u0644\u06CC\u0632 \u0688\u06CC\u0679\u0627 \u06A9\u06CC \u0645\u062F\u062A \u0645\u06CC\u06BA \u0637\u06D2 \u0646\u06C1\u06CC\u06BA\u06D4 \u06CC\u06C1 \u0632\u06CC\u0627\u062F\u06C1 \u062A\u0631 \u0646\u0626\u06CC \u0631\u06CC\u0688\u0646\u06AF\u0632 \u0627\u0648\u0631 \u0645\u0627\u0631\u06A9\u06CC\u0679 \u067E\u0631 \u0645\u0628\u0646\u06CC \u0627\u0646 \u067E\u0679\u0633 \u06A9\u06D2 \u0633\u0627\u062A\u06BE \u0628\u062F\u0644\u06D2 \u06AF\u0627\u06D4` });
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
function eventMatches(e, pattern2, def) {
  const ok = (k) => !!k && pattern2.re.test(k) && !(def.exclude && def.exclude.test(k));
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
function matchesNewestFirst(events, concept, country, pi, pattern2, def) {
  let m = matchCache.get(events);
  if (!m) matchCache.set(events, m = /* @__PURE__ */ new Map());
  const key = `${concept}|${country}|${pi}`;
  let list = m.get(key);
  if (!list) {
    const found = [];
    for (const g of releasedByCountry(events, country)) if (eventMatches(g.sample, pattern2, def)) g.events.forEach((e, k) => found.push({ e, i: g.at[k] }));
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
    const pattern2 = patterns[pi];
    const best = matchesNewestFirst(events, concept, country, pi, pattern2, def).find((e) => e.timestamp <= now);
    if (best) return { event: best, pattern: pattern2 };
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
var DAYS3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var pkt2 = (at) => {
  const d = new Date(at + 5 * 36e5);
  const h = d.getUTCHours();
  return `${DAYS3[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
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
  const day5 = 864e5, local = now + 5 * 36e5, elapsed = local % day5;
  const weekday = (new Date(local).getUTCDay() + 6) % 7;
  return { elapsed, daily: day5 - elapsed - 1, short: (7 - weekday) * day5 - elapsed - 1, long: 30 * day5 };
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
function gexSymbolFor(feed2, pairSymbol) {
  return feed2.find((x) => x.feed === pairSymbol)?.sym ?? null;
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
  const root2 = Math.sqrt(T2), ln = Math.log(S / K);
  const at = (v2) => {
    const sd = v2 * root2;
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
    await new Promise((next3) => setImmediate(next3));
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
    const row2 = byStrike.get(c.strike) || { strike: c.strike, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    if (c.type === "C") {
      row2.call += g;
      row2.callOi += c.oi;
      callOi += c.oi;
      callGex += g;
    } else {
      row2.put -= g;
      row2.putOi += c.oi;
      putOi += c.oi;
      putGex -= g;
    }
    row2.net = row2.call + row2.put;
    row2.abs = row2.call - row2.put;
    byStrike.set(c.strike, row2);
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
  for (const r of parts) for (const row2 of r.rows) {
    const k = Math.round(row2.strike * f(r) * 2) / 2;
    const a = grid.get(k) || { strike: k, call: 0, put: 0, net: 0, abs: 0, callOi: 0, putOi: 0 };
    a.call += row2.call;
    a.put += row2.put;
    a.callOi += row2.callOi;
    a.putOi += row2.putOi;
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
var import_node_os = require("node:os");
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
var MONTHS4 = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
var DAY2 = 864e5;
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
      if (m && MONTHS4[m[1].toLowerCase()] !== void 0) exp = closeOf(Number(m[3]), MONTHS4[m[1].toLowerCase()], Number(m[2]));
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
async function getJson(url, headers, ms2 = 25e3) {
  let last2;
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms2) });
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
var isoDay = (ms2) => new Date(ms2).toISOString().slice(0, 10);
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
  const from = isoDay(now - DAY2), to = isoDay(now + WINDOW_DAYS * DAY2);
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
async function yahooJson(sym, date, retry3 = true) {
  const a = await yahooAuth();
  const r = await fetch(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(sym)}?crumb=${encodeURIComponent(a.crumb)}${date ? `&date=${date}` : ""}`, { headers: { "User-Agent": UA, Accept: "application/json", Cookie: a.cookie }, signal: AbortSignal.timeout(2e4) });
  if ((r.status === 401 || r.status === 403 || r.status === 429) && retry3) {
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
  const stamps = (first.expirationDates || []).filter((e) => e * 1e3 >= now - DAY2 && e * 1e3 <= now + WINDOW_DAYS * DAY2).slice(0, 22);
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
  const horizon = now + WINDOW_DAYS * DAY2;
  const contracts = parseCboe(j?.data?.options).filter((c) => c.exp >= now - DAY2 && c.exp <= horizon);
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
  await new Promise((next3) => setImmediate(next3));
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
var cache6 = /* @__PURE__ */ new Map();
var inflight = /* @__PURE__ */ new Map();
var defOf = (sym) => SYMBOLS.find((s) => s.sym === sym) || { sym, name: sym, group: "Stocks", src: "nasdaq", q: sym, cls: clsOf(sym), note: "Options chain for this US-listed symbol." };
function withStatus(d, now = Date.now()) {
  const age = now - d.fetchedAt;
  const status = d.stale || age > (d.marketOpen ? 6 : 40) * 36e5 / 60 ? "STALE" : d.usedFallback ? "PROXY DATA" : d.marketOpen ? "DELAYED" : "MARKET CLOSED";
  return { ...d, dataStatus: status, stamps: { underlying: d.spotAt, chain: d.fetchedAt, openInterest: "previous settlement (open interest is published once a day by the OCC)", calculated: d.result.asOf } };
}
var asked = /* @__PURE__ */ new Map();
var SMALL_HOST = (0, import_node_os.totalmem)() < 2 * 1024 ** 3 && process.env.PPFX_GEX_WARM !== "1";
var WATCHED_MS = 12 * 6e4;
var SERVE_MS = 25 * 6e4;
async function gexFor(symRaw, force = false, visitor = true) {
  const sym = symRaw.toUpperCase();
  if (!/^[A-Z]{1,5}$/.test(sym)) throw new Error("Unknown symbol");
  if (visitor) {
    if (asked.size > 500) asked.clear();
    asked.set(sym, Date.now());
  }
  const hit = cache6.get(sym);
  if (hit && !force && Date.now() - hit.at < freshMs()) return withStatus(hit.data);
  if (hit && !force && visitor && Date.now() - hit.at < SERVE_MS) {
    void gexFor(sym, true, false).catch(() => void 0);
    return withStatus(hit.data);
  }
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
        const h = cache6.get(sym)?.data.history;
        if (h) d.history = h;
      }
      cache6.set(sym, { at: Date.now(), data: d });
      recordSnapshot(sym, d.result);
      gexEvents.emit(sym, d);
      if (cache6.size > 40) cache6.delete(cache6.keys().next().value);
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
var cache7 = /* @__PURE__ */ new Map();
var TTL3 = 30 * 60 * 1e3;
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
    const points2 = parseYahooChart(await fetchJson(url, { timeoutMs: 12e3, retries: 1 }));
    if (points2.length > 60) return { points: points2, via: "Yahoo Finance" };
  } catch {
  }
  if (spec.fred) {
    const points2 = (await getFredSeries(spec.fred, 1.2)).filter((p) => p.value > 0);
    if (points2.length > 60) return { points: points2, via: "FRED" };
  }
  return { points: [], via: "unavailable" };
}
async function refreshPrices(force = false) {
  let ok = 0;
  await mapLimit(PRICE_UNIVERSE, 4, async (spec) => {
    const hit = cache7.get(spec.symbol);
    if (!force && hit && Date.now() - hit.at < TTL3) {
      if (hit.points.length) ok++;
      return;
    }
    try {
      const r = await loadOne(spec);
      if (r.points.length) {
        cache7.set(spec.symbol, { at: Date.now(), ...r });
        ok++;
      }
    } catch {
    }
  });
  if (ok > 0) markSuccess(PRICE_SOURCE_ID, ok);
  else markFailure(PRICE_SOURCE_ID, new Error("No price series could be loaded"));
}
function getPrices(symbol) {
  return cache7.get(symbol)?.points || [];
}
function getPriceVia(symbol) {
  return cache7.get(symbol)?.via || "unavailable";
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
function parseAndValidateCotRow(row2) {
  const code = String(row2[COT_COLUMN_MAPPINGS.contractMarketCode] || row2.cftc_contract_market_code || "").trim();
  const rawDate = row2[COT_COLUMN_MAPPINGS.reportDate] || row2.report_date_as_yyyy_mm_dd;
  const reportDate = extractDateString(rawDate);
  if (!code || !reportDate) {
    return { record: null, warning: "Missing market code or report date" };
  }
  const ncLong = parseIntegerSafe(row2[COT_COLUMN_MAPPINGS.nonCommLong] ?? row2.noncomm_positions_long_all);
  const ncShort = parseIntegerSafe(row2[COT_COLUMN_MAPPINGS.nonCommShort] ?? row2.noncomm_positions_short_all);
  const cLong = parseIntegerSafe(row2[COT_COLUMN_MAPPINGS.commLong] ?? row2.comm_positions_long_all);
  const cShort = parseIntegerSafe(row2[COT_COLUMN_MAPPINGS.commShort] ?? row2.comm_positions_short_all);
  const oi = parseIntegerSafe(row2[COT_COLUMN_MAPPINGS.openInterest] ?? row2.open_interest_all) ?? 0;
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
    row2[COT_COLUMN_MAPPINGS.marketAndExchangeNames] || row2.market_and_exchange_names || row2[COT_COLUMN_MAPPINGS.contractMarketName] || code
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
  const mean2 = w.reduce((a, b) => a + b, 0) / w.length;
  const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean2) ** 2, 0) / w.length);
  return sd ? round2((w[w.length - 1] - mean2) / sd, 2) : null;
}
function group(records2, key) {
  const latest2 = records2[records2.length - 1];
  const long = key === "nonComm" ? latest2.nonCommLong : latest2.commLong;
  const short = key === "nonComm" ? latest2.nonCommShort : latest2.commShort;
  const nets = records2.map((r) => key === "nonComm" ? r.nonCommNet : r.commNet);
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
function computeCotSignal(asset, market, records2) {
  if (records2.length < 2) return null;
  const latest2 = records2[records2.length - 1];
  const idx = cotIndex(records2.map((r) => r.nonCommNet), 52);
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
    history: records2.length
  };
}
function computeInstitutional(asset, def, records2, raw) {
  if (records2.length < 2) return null;
  const latest2 = records2[records2.length - 1];
  const spec = group(records2, "nonComm");
  const comm = group(records2, "comm");
  const latestRaw = raw.find((r) => String(r.report_date_as_yyyy_mm_dd || "").slice(0, 10) === latest2.reportDate) || null;
  const sl = Number(latestRaw?.nonrept_positions_long_all), ss = Number(latestRaw?.nonrept_positions_short_all);
  const smallTraders = Number.isFinite(sl) && Number.isFinite(ss) ? { long: sl, short: ss, net: sl - ss, longPct: sl + ss > 0 ? round2(sl / (sl + ss) * 100) : 0 } : null;
  const released = releaseAfter(latest2.reportDate);
  let next3 = releaseAfter(new Date((/* @__PURE__ */ new Date(latest2.reportDate + "T00:00:00Z")).getTime() + 7 * 864e5).toISOString().slice(0, 10));
  if (next3.getTime() < Date.now()) next3 = releaseAfter(new Date(Date.now()).toISOString().slice(0, 10));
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
    nextReleaseAt: next3.toISOString(),
    openInterest: latest2.openInterest,
    openInterestChange: oiChange,
    openInterestChangePct: oiPrev ? round2(oiChange / oiPrev * 100, 2) : 0,
    speculators: spec,
    commercials: comm,
    smallTraders,
    extremes,
    interpretation,
    history: records2.slice(-52).map((r) => ({ date: r.reportDate, specNet: r.nonCommNet, commNet: r.commNet, oi: r.openInterest })),
    weeks: records2.length,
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
  const days2 = /* @__PURE__ */ new Map();
  for (const row2 of rows) {
    const t = row2?.timestamp * 1e3, rate = row2?.avgHashrate;
    if (!Number.isSafeInteger(t) || t <= 0 || t % 864e5 !== 0 || t >= Math.floor(now / 864e5) * 864e5 || !Number.isFinite(rate) || rate <= 0) continue;
    if (days2.has(t) && days2.get(t) !== rate) throw Error("Conflicting network observations");
    days2.set(t, rate);
  }
  const ordered = [...days2.keys()].sort((a, b) => a - b);
  const last2 = ordered.at(-1);
  if (!last2 || now - last2 > 3 * 864e5) throw Error("Bitcoin network history is out of date");
  for (let i = 0; i < 37; i++) if (!days2.has(last2 - i * 864e5)) throw Error("Incomplete Bitcoin network history");
  return ordered.map((t) => ({ date: new Date(t).toISOString().slice(0, 10), value: days2.get(t) / 1e12 }));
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
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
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
function finish(row2) {
  const L = Math.min(100, Math.max(0, row2.longPct));
  const strength = Math.round(Math.abs(L - 50) * 2);
  return {
    ...row2,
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
var cache8 = null;
var getCachedSentiment = () => cache8 && Date.now() - Date.parse(cache8.data.updatedAt) < 15 * 6e4 ? cache8.data : null;
var inflight2 = null;
var persist = process.env.NODE_ENV !== "test" && !process.env.VITEST;
var DISK = import_node_path2.default.join(process.cwd(), "data", "sentiment-live-v2.json");
if (persist) try {
  const j = JSON.parse(import_node_fs2.default.readFileSync(DISK, "utf8"));
  const age = Date.now() - Date.parse(j?.data?.updatedAt);
  if (j?.data?.rows?.length && age >= 0 && age < 9e5) cache8 = { at: 0, data: j.data };
} catch {
}
var withTimeout = (p, ms2, fallback) => new Promise((res) => {
  const t = setTimeout(() => res(fallback), ms2);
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
    cache8 = { at: Date.now(), data: data2 };
    if (persist) try {
      import_node_fs2.default.mkdirSync(import_node_path2.default.dirname(DISK), { recursive: true });
      import_node_fs2.default.writeFileSync(DISK, JSON.stringify(cache8));
    } catch {
    }
    return data2;
  }).finally(() => {
    inflight2 = null;
  });
  return inflight2;
}
async function getSentiment(maxAgeMs = 6e4) {
  if (cache8 && Date.now() - Date.parse(cache8.data.updatedAt) < 15 * 6e4) {
    if (Date.now() - cache8.at >= maxAgeMs) void refresh().catch(() => {
    });
    return cache8.data;
  }
  return refresh();
}
function sentimentFor(snapshot2, ticker) {
  const t = ticker.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const alias = { BTCUSD: "BTCUSDT", ETHUSD: "ETHUSDT", SPX500: "US500", NAS100: "US100", WTI: "USOIL", BRENT: "UKOIL", DXY: "DXY", USDX: "DXY" };
  return snapshot2.rows.find((r) => r.symbol === t) || snapshot2.rows.find((r) => r.symbol === alias[t]) || null;
}

// server/macro/sources/snapshot.ts
var import_fs3 = __toESM(require("fs"), 1);
var import_path3 = __toESM(require("path"), 1);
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
function valid2(j) {
  return j && currentBundle(j.generatedAt) && typeof j === "object" && j.stocks && typeof j.stocks === "object" && Object.keys(j.stocks).length >= 10;
}
function loadSeed() {
  if (snap) return;
  for (const p of [import_path3.default.join(process.cwd(), "data", "fundamentals_seed.json"), import_path3.default.join(process.cwd(), "dist", "fundamentals_seed.json")]) {
    try {
      if (!import_fs3.default.existsSync(p)) continue;
      const j = JSON.parse(import_fs3.default.readFileSync(p, "utf8"));
      if (valid2(j)) {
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
      if (!valid2(j)) throw new Error("Company snapshot invalid or older than 24 hours");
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
var DAY3 = 864e5;
var r2 = (v) => Math.round(v * 100) / 100;
var T = (d) => (/* @__PURE__ */ new Date(`${d}T00:00:00Z`)).getTime();
var ageOf = (d, now) => Math.max(0, (now - T(d)) / DAY3);
var NO_BALANCE_SECTOR = /bank|insurance|financial/i;
function pct(a, b) {
  return b !== 0 ? (a - b) / Math.abs(b) * 100 : null;
}
function yoy(q, a) {
  for (const [ser, kind] of [[q, "quarter"], [a, "year"]]) {
    if (!ser || ser.length < 2) continue;
    const [ld, lv] = ser[ser.length - 1];
    for (let i = ser.length - 2; i >= 0; i--) {
      const diff = (T(ld) - T(ser[i][0])) / DAY3;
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
  const growth2 = { id: "growth", name: "Revenue & Earnings Growth", desc: "Year-over-year growth in the latest reported period.", weight: 35, indicators: [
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
  return noBal ? [growth2, profitability, valuation] : [growth2, profitability, balance, valuation];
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
    this.savedAt = 0;
    /** The entries of each market, oldest first. Searching all entries for every market and pair took seconds on a small server. */
    this.index = null;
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
    this.savedAt = Date.now();
    safeWriteJsonFile(STORAGE_FILE, this.data);
  }
  add(s) {
    this.entriesOf(s.symbol);
    this.data.snapshots.push(s);
    const { by } = this.index;
    const l = by.get(s.symbol);
    if (l) l.push(s);
    else by.set(s.symbol, [s]);
    this.index.size++;
  }
  entriesOf(symbol) {
    const list = this.data.snapshots;
    if (!this.index || this.index.list !== list || this.index.size !== list.length) {
      const by = /* @__PURE__ */ new Map();
      for (const s of list) {
        const l = by.get(s.symbol);
        if (l) l.push(s);
        else by.set(s.symbol, [s]);
      }
      this.index = { list, size: list.length, by };
    }
    return this.index.by.get(symbol) ?? [];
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
    if (this.data.snapshots.some((s) => s.timestamp < cutoff)) this.data.snapshots = this.data.snapshots.filter((s) => s.timestamp >= cutoff);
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
      const lastSnap = this.entriesOf(item.symbol).at(-1);
      if (!lastSnap || now - lastSnap.timestamp >= SNAPSHOT_MIN_INTERVAL_MS) {
        this.add({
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
    if (now - this.savedAt >= 10 * 6e4) this.save();
  }
  /**
   * Compute difference in long percentage versus about 1 hour ago (40 - 90 min window)
   */
  get1HourChange(symbol, currentLongPct) {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1e3;
    const symbolSnaps = this.entriesOf(symbol).filter(
      (s) => s.timestamp <= now - 20 * 60 * 1e3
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
    const list = Object.values(this.data.cache).map((raw) => this.view(raw, now));
    return {
      items: list,
      lastUpdated: this.data.lastUpdated
    };
  }
  /** One market only, without preparing all the others. */
  getItem(symbol) {
    const raw = Object.values(this.data.cache).find((i) => i.symbol === symbol);
    return raw ? this.view(raw, Date.now()) : null;
  }
  view(raw, now) {
    const item = { ...raw };
    item.change1hPct = this.get1HourChange(item.symbol, item.longPct);
    const refreshThreshold = item.assetClass === "CRYPTO" ? 2 * 60 * 1e3 : 2 * 20 * 60 * 1e3;
    const age = now - (item.fetchedAt || item.timestamp || 0);
    item.isStale = age > refreshThreshold;
    item.isUnavailable = age > ONE_HOUR_MS;
    return item;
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
    const history = this.entriesOf(norm).filter((s) => s.timestamp >= now - windowMs).sort((a, b) => a.timestamp - b.timestamp);
    return {
      symbol: norm,
      current,
      history
    };
  }
};
var sentimentStorage = new SentimentStorage();

// server/macro/assets.ts
var DAY4 = 864e5;
var r22 = (v) => Math.round(v * 100) / 100;
var seq = 0;
function cal(concept, country, polarity, weight, polarityNote, extra = {}) {
  return { kind: "cal", id: `${country}_${concept}_${++seq}`, concept, country, polarity, weight, polarityNote, ...extra };
}
function ageOf2(dateIso, now) {
  return Math.max(0, (now - new Date(dateIso).getTime()) / DAY4);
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
      const current = (event, days2) => !!event && event.timestamp <= ctx.now && ctx.now - event.timestamp <= days2 * DAY4;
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
        ageDays: (ctx.now - Math.max(...when)) / DAY4,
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
        for (let i = us2.length - 1; i >= 0; i--) if (us2[i].date <= d) return Date.parse(d) - Date.parse(us2[i].date) <= 4 * DAY4 ? us2[i].value : null;
        return null;
      };
      const spreads = local.map((p) => {
        const u = usAt(p.date);
        return u === null ? null : { date: p.date, local: p.value, us: u, v: p.value - u };
      }).filter((x) => x !== null);
      if (spreads.length < 10) return null;
      const last2 = spreads[spreads.length - 1];
      const target = new Date(last2.date).getTime() - 21 * DAY4;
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
  const growth2 = [
    cal("gdp", c, 1, 3, GROW(ccy), { scale: gdp.surprise, level: { neutral: gdp.neutral, scale: gdp.scale, label: `trend growth \u2248 ${gdp.neutral}%${c === "US" ? " annualized" : " q/q"}` } }),
    cal("mfg_pmi", c, 1, 2, GROW(ccy)),
    // No free source publishes a Swiss services PMI, and Australia's statistics office publishes no monthly industrial production —
    // those two are left out rather than shown as permanently empty (the business-survey indicator covers activity for both).
    ...ccy === "CHF" ? [] : [cal("services_pmi", c, 1, 2.5, GROW(ccy))],
    cal("retail_sales", c, 1, 2, GROW(ccy)),
    ...ccy === "AUD" ? [] : [cal("industrial_production", c, 1, 1, GROW(ccy))]
  ];
  if (ccy === "GBP" || ccy === "CAD") growth2.push(cal("gdp_mom", c, 1, 1.5, GROW(ccy)));
  if (["EUR", "GBP", "JPY", "AUD", "NZD", "CHF"].includes(ccy)) growth2.push(cal("activity_survey", c, 1, 2, `Stronger business conditions = stronger growth = bullish ${ccy}`));
  if (ccy === "USD") {
    growth2.push(cal("regional_mfg", c, 1, 1.5, "Strong Empire/Philly manufacturing surveys point to a firm ISM = bullish USD"));
    growth2.push(cal("durable_goods", c, 1, 1, "Rising durable-goods orders = capex and demand strength = bullish USD"));
  }
  if (ccy === "USD") growth2.push(cal("housing", c, 1, 0.5, GROW(ccy)));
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
  if (["USD", "CAD"].includes(ccy)) growth2.push(cal("capacity_util", c, 1, 1, `Higher capacity utilization = tighter supply and firmer growth = bullish ${ccy}`, { use: ["surprise", "momentum"] }));
  if (["USD", "GBP", "CAD"].includes(ccy)) growth2.push(cal("house_prices", c, 1, 1, `Rising house prices lift household wealth and spending = bullish ${ccy}`));
  if (["CAD", "NZD", "AUD"].includes(ccy)) growth2.push(cal("permits_chg", c, 1, 0.75, `More building approvals = stronger construction demand = bullish ${ccy}`));
  if (ccy === "AUD") growth2.push(cal("credit_growth", c, 1, 1, "Faster private-sector credit growth = stronger spending = bullish AUD"));
  if (ccy === "EUR") {
    growth2.push(cal("ec_industry", c, 1, 1.5, "Stronger European Commission industry sentiment (free counterpart of the manufacturing PMI) = bullish EUR", { use: ["surprise", "momentum"] }));
    growth2.push(cal("ec_services", c, 1, 1.5, "Stronger European Commission services sentiment (free counterpart of the services PMI) = bullish EUR", { use: ["surprise", "momentum"] }));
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
      { id: "growth", name: "Economic Growth", desc: "Output, activity surveys and consumer spending.", weight: 17, indicators: growth2 },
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
      } : sentimentStorage.getItem(symbol);
      if (!item || "isUnavailable" in item && item.isUnavailable) return null;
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
        ageDays: (ctx.now - item.timestamp) / DAY4,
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
            ageDays: (ctx.now - new Date(d.at).getTime()) / DAY4,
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
  const it = sentimentStorage.getItem(symbol);
  if (!it || it.isUnavailable || it.notProvided) return null;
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
function logReturns(points2) {
  const m = /* @__PURE__ */ new Map();
  for (let i = 1; i < points2.length; i++) {
    if (points2[i - 1].value > 0 && points2[i].value > 0) m.set(points2[i].date, Math.log(points2[i].value / points2[i - 1].value));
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
  const dates2 = Array.from(allDates).sort();
  const rows = series.map((s) => dates2.map((d) => s.rets.get(d)));
  const matrix = series.map(() => series.map(() => null));
  for (let i = 0; i < series.length; i++) {
    for (let j = i; j < series.length; j++) {
      if (i === j) {
        matrix[i][j] = 1;
        continue;
      }
      const a = [], b = [];
      for (let k = dates2.length - 1; k >= 0 && a.length < window; k--) {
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
    asOf: dates2[dates2.length - 1] || null,
    source: "Daily closes \u2014 Yahoo Finance, FRED fallback"
  };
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
var timer = null;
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
    let deadline;
    try {
      await Promise.race([fn(), new Promise((_, rej) => {
        deadline = setTimeout(() => rej(new Error(`${name} job timed out`)), 2e5);
      })]);
    } catch {
    } finally {
      clearTimeout(deadline);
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
  if (!SERVERLESS2 && timer && snapshot && age < maxAgeMs) return snapshot;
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
  const before = getStockFundamentals(ticker);
  const update = loadEdgarTicker(ticker).then(async () => {
    if (snapshot && getStockFundamentals(ticker) === before) return;
    if (computing) await computing;
    await computeNowAsync();
  }).catch(() => void 0);
  let deadline;
  try {
    await Promise.race([update, new Promise((r) => {
      deadline = setTimeout(r, SERVERLESS2 || !snapshot ? budgetMs : Math.min(250, budgetMs));
    })]);
  } finally {
    clearTimeout(deadline);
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
var titleRead = /* @__PURE__ */ new Map();
function unmatchedCalendarTitles() {
  const out = {};
  if (!calendarLoaded()) return {};
  const concepts = Object.keys(CONCEPTS);
  for (const e of getAllEvents()) {
    if (e.actual === null) continue;
    const name = `${e.country}|${e.key}|${e.indicatorKey}`;
    let hit = titleRead.get(name);
    if (hit === void 0) {
      hit = concepts.some((c) => patternsFor(c, e.country).some((p) => eventMatches(e, p, CONCEPTS[c])));
      titleRead.set(name, hit);
    }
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
        const next3 = r14(clamp3(ref.score * m.sign));
        if (p.score !== next3) {
          p.score = next3;
          p.bullishPct = r14((next3 + 100) / 2);
          touched = true;
          if (Math.abs(next3 - (base.get(a.symbol)?.pillars.find((x) => x.id === p.id)?.score ?? next3)) >= 0.5) via.set(a.symbol, [`${ref.name} ${m.sign < 0 ? "(inverse)" : ""}`.trim()]);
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
macroRouter.use(["/audit", "/diagnostics"], (req, res, next3) => {
  res.setHeader("Cache-Control", "private, no-store");
  const guard = req.app.locals.macroAdmin;
  if (typeof guard !== "function") return res.sendStatus(403);
  return guard(req, res, next3);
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
var publicOverviews = /* @__PURE__ */ new WeakMap();
macroRouter.get("/overview", async (_req, res) => {
  try {
    const sentimentReady = SERVERLESS2 ? Promise.race([getSentiment().catch(() => null), new Promise((r) => setTimeout(() => r(null), 4e3))]) : null;
    const [s] = await Promise.all([getSnapshot(), sentimentReady]);
    cacheHeaders(res, s);
    const hit = publicOverviews.get(s);
    if (hit && Date.now() - hit.at < 5e3) return res.type("json").send(hit.body);
    const body = JSON.stringify({ ok: true, data: overview(s) });
    publicOverviews.set(s, { at: Date.now(), body });
    res.type("json").send(body);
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
macroRouter.get("/meeting-odds", async (_req, res) => {
  const data2 = await meetingOdds();
  res.setHeader("Cache-Control", "public, max-age=60");
  res.status(data2 ? 200 : 503).json({ ok: !!data2, data: data2 });
});
macroRouter.get("/mars-observations", async (_req, res) => {
  const data2 = await mars();
  res.setHeader("Cache-Control", "public, max-age=" + (data2.delayed ? 10 : 120));
  res.status(data2.images.length ? 200 : 503).json(data2);
});
macroRouter.get("/policy-yields/:currency", (req, res) => {
  const data2 = bondHistory(String(req.params.currency));
  if (!data2) return res.status(400).json({ ok: false, error: "Unknown currency" });
  res.setHeader("Cache-Control", "private, max-age=" + (data2.pending ? 2 : 60));
  return res.json({ ok: true, data: data2 });
});
macroRouter.get("/policy-watch", async (_req, res) => {
  try {
    void getSnapshot().catch(() => {
    });
    const data2 = await loadPolicy(getAllEvents);
    const calendarAt = calendarLiveAt();
    if (!calendarAt || Date.now() - calendarAt > 18e5) for (const bank of data2.banks) bank.forecast = null;
    res.setHeader("Cache-Control", "private, max-age=30");
    res.json({ ok: true, data: { ...data2, calendarAt } });
  } catch {
    res.status(503).json({ ok: false, error: "Rates temporarily unavailable" });
  }
});
var driverCache = /* @__PURE__ */ new Map();
macroRouter.get("/rate-drivers/:currency", async (req, res) => {
  const code = String(req.params.currency).toUpperCase();
  try {
    void getSnapshot().catch(() => {
    });
    const events = getAllEvents(), now = Date.now(), old = driverCache.get(code);
    res.setHeader("Cache-Control", "private, max-age=60");
    if (old && old.events === events && now - old.at < 6e4) return res.json({ ok: true, data: { ...old.data, calendarAt: calendarLiveAt() } });
    if (!events.length) return res.status(503).json({ ok: false, error: "The calendar is still loading" });
    const two = code === "USD" ? getCachedFred("DGS2") : getYield(code, "2Y"), tenor = two.length >= 60 ? "2-year" : "10-year";
    const rows = tenor === "2-year" ? two : code === "USD" ? getCachedFred("DGS10") : getYield(code, "10Y");
    const bank = (await loadPolicy(getAllEvents)).banks.find((b) => b.code === code);
    const data2 = rateDrivers(code, events, { tenor, source: code === "USD" ? "US Treasury" : yieldSourceOf(code), rows }, bank?.rows || [], now);
    if (!data2) return res.status(400).json({ ok: false, error: "Unknown currency" });
    driverCache.set(code, { at: now, events, data: data2 });
    return res.json({ ok: true, data: { ...data2, calendarAt: calendarLiveAt() } });
  } catch (e) {
    console.warn("[Rate drivers]", e?.message);
    return res.status(503).json({ ok: false, error: "Rate indicators are not available right now" });
  }
});
macroRouter.get("/fed-rates", async (_req, res) => {
  try {
    const data2 = await fedRates();
    res.setHeader("Cache-Control", "public, max-age=30");
    res.json({ ok: true, data: data2 });
  } catch {
    res.status(503).json({ ok: false, error: "Official rate data unavailable" });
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
var import_node_fs3 = require("node:fs");
var import_node_os2 = require("node:os");
var MIB = 1024 * 1024;
var files = [
  ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"],
  ["/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes"]
];
function containerMemory() {
  for (const [limitFile, usageFile] of files) {
    try {
      const limit2 = Number((0, import_node_fs3.readFileSync)(limitFile, "utf8"));
      const used = Number((0, import_node_fs3.readFileSync)(usageFile, "utf8"));
      if (limit2 > 0 && limit2 < 2 ** 50 && Number.isFinite(used)) {
        return { limit: limit2 / MIB, free: Math.max(0, limit2 - used) / MIB };
      }
    } catch {
    }
  }
  const limit = process.constrainedMemory?.();
  if (limit > 0) {
    const free = process.availableMemory?.() ?? limit - process.memoryUsage.rss();
    return { limit: Math.min(limit, (0, import_node_os2.totalmem)()) / MIB, free: Math.max(0, free) / MIB };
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
      for (const [y, ms2] of Object.entries(hj?.years || {})) for (const mm of ms2) m.m1YearOf[mm] = y;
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
    const text2 = remainder + chunk;
    let start = 0;
    let end2;
    while ((end2 = text2.indexOf("\n", start)) !== -1) {
      addLine(text2.slice(start, end2));
      start = end2 + 1;
    }
    remainder = text2.slice(start);
  }
  if (remainder) addLine(remainder);
  return out;
}
async function loadFile(ticker, name, recent, month) {
  const k = `f|${ticker}|${name}|${month ?? ""}`;
  const hit = cget(k);
  if (hit !== void 0) return hit;
  const pending6 = loadingFiles.get(k);
  if (pending6) return pending6;
  const load = (async () => {
    const buf = await fetchAsset(ticker, name);
    const rows = buf ? await parseCsv(buf, month) : [];
    cset(k, rows, recent ? 10 * MIN : 24 * 60 * MIN);
    return rows;
  })().finally(() => loadingFiles.delete(k));
  loadingFiles.set(k, load);
  return load;
}
function bucket(rows, ms2) {
  const out = [];
  for (const c of rows) {
    const b = c.timestamp - c.timestamp % ms2;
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
    const pick2 = list.find((m) => norm(m.Name) === norm(q)) || list.find((m) => norm(m.Name).startsWith(norm(q)) && !/FUTURE|\d{2}\b/i.test(m.Name)) || list.find((m) => norm(m.Name).includes(norm(q)));
    if (pick2?.MarketId) {
      marketIds.set(dukaId, Number(pick2.MarketId));
      return Number(pick2.MarketId);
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
historyRouter.use("/candles", (req, res, next3) => {
  if (req.method !== "GET") return next3();
  const q = req.query;
  const before = Number(q.before) || Date.now();
  const live = before >= Date.now() && before <= Date.now() + 65e3 || !q.before;
  const b = live ? "latest" : before;
  const key = JSON.stringify([q.src, q.id, q.tf, q.count, q.alt, q.arch, q.feed, b]);
  const hit = CANDLE_MEM.get(key);
  if (hit && Date.now() - hit.t < hit.ttl) return res.json(hit.body);
  const pending6 = CANDLE_RUNNING.get(key);
  if (pending6) {
    void pending6.then((result) => {
      if (res.destroyed) return;
      if (!result) return next3();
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
  next3();
});
function withDeadline2(p, ms2, what) {
  let t;
  return Promise.race([p, new Promise((_, rej) => {
    t = setTimeout(() => rej(new Error(`${what} timed out`)), ms2);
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
    const backup2 = () => withDeadline2(yahooAny(alt, tf, before, count), 1e4, "Yahoo");
    const fastPrimary = edge && arch ? direct() : null;
    const fastBackup = edge && alt ? backup2() : null;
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
          const same2 = ref && Math.abs(ref.close - last2.close) / last2.close < 15e-4;
          if (same2) return d.concat(tailY);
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
        r = await (fastBackup ?? backup2());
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
