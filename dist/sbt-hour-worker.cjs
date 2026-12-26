var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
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

// server/dataPath.ts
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
var import_fs, import_path, import_os, resolvedDataDir;
var init_dataPath = __esm({
  "server/dataPath.ts"() {
    import_fs = __toESM(require("fs"), 1);
    import_path = __toESM(require("path"), 1);
    import_os = __toESM(require("os"), 1);
    resolvedDataDir = null;
  }
});

// server/durableStore.ts
async function cmd(args) {
  if (Date.now() < pauseUntil) throw Error(quotaMessage);
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args.map(String)),
    signal: AbortSignal.timeout(6e3)
  });
  const j = await r.json().catch(() => ({}));
  if (/max requests limit exceeded/i.test(String(j?.error))) {
    pauseUntil = Date.now() + 15 * 6e4;
    throw Error(quotaMessage);
  }
  if (!r.ok || j.error || !Object.hasOwn(j, "result")) throw new Error(`redis ${args[0]}: ${j.error || r.status}`);
  return j.result;
}
async function privateGet(key) {
  if (!durableEnabled) return null;
  return await cmd(["GET", `ppfx:private:${key}`]) ?? "";
}
var import_node_fs2, import_node_path, URL_, TOKEN, durableEnabled, SEAL_SECRET, SEAL_PREFIX, sealedEnabled, sealedQueue, mountedData, pauseUntil, quotaMessage, KVDB, listQueue;
var init_durableStore = __esm({
  "server/durableStore.ts"() {
    import_node_fs2 = __toESM(require("node:fs"), 1);
    import_node_path = __toESM(require("node:path"), 1);
    init_dataPath();
    URL_ = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, "");
    TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
    durableEnabled = Boolean(URL_ && TOKEN);
    SEAL_SECRET = process.env.PRIMEPIPFX_SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.PPFX_STRATEGY_KEY || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
    SEAL_PREFIX = (process.env.PPFX_SEALED_PREFIX || "ppfx_sealed_users").replace(/[^a-z0-9_]/gi, "");
    sealedEnabled = !durableEnabled && SEAL_SECRET.length >= 16;
    sealedQueue = Promise.resolve();
    mountedData = (() => {
      try {
        return !process.env.VERCEL && import_node_fs2.default.existsSync("/proc/self/mountinfo") && import_node_fs2.default.readFileSync("/proc/self/mountinfo", "utf8").split("\n").some((line) => line.split(" ")[4]?.replaceAll("\\040", " ") === import_node_path.default.join(process.cwd(), "data"));
      } catch {
        return false;
      }
    })();
    pauseUntil = 0;
    quotaMessage = "Redis monthly quota reached. Automatic retry is scheduled.";
    KVDB = (process.env.PPFX_SHARED_KV_URL || "https://kvdb.io/2ST3F4wjgBy2qEaTquQPuU").replace(/\/$/, "");
    listQueue = Promise.resolve();
  }
});

// server/pine/pineStore.ts
function cfg() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key, enabled: Boolean(url && key) };
}
async function readScripts(force = false) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  if (force) return fetchScripts();
  return reading ??= fetchScripts().finally(() => {
    reading = void 0;
  });
}
async function fetchScripts() {
  const before = cache;
  const { url, key, enabled } = cfg();
  let rows = [];
  if (durableEnabled) {
    try {
      const raw = await privateGet("pine_scripts");
      rows = raw ? JSON.parse(import_zlib.default.gunzipSync(Buffer.from(raw, "base64")).toString("utf8")) : [];
      degraded = null;
    } catch (e) {
      degraded = netErr(e);
      rows = cache?.rows || readLocal();
    }
  } else if (enabled) {
    try {
      const r = await fetch(`${url}/storage/v1/object/authenticated/${BUCKET}/${OBJECT}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8e3)
      });
      if (r.ok) rows = await r.json().catch(() => []);
      else if (r.status !== 400 && r.status !== 404) throw new Error(`Pine storage read: HTTP ${r.status}`);
      degraded = null;
    } catch (e) {
      degraded = netErr(e);
      rows = readLocal();
    }
  } else {
    rows = readLocal();
  }
  rows = Array.isArray(rows) ? rows.filter((s) => s && typeof s.id === "string" && typeof s.source === "string") : [];
  if (cache && cache !== before) return cache.rows;
  cache = { at: Date.now(), rows };
  return rows;
}
var import_zlib, import_fs2, import_path2, BUCKET, OBJECT, CACHE_MS, cache, localFile, degraded, readLocal, netErr, reading;
var init_pineStore = __esm({
  "server/pine/pineStore.ts"() {
    import_zlib = __toESM(require("zlib"), 1);
    init_durableStore();
    import_fs2 = __toESM(require("fs"), 1);
    import_path2 = __toESM(require("path"), 1);
    init_dataPath();
    BUCKET = "primepipfx-pine";
    OBJECT = "scripts.json";
    CACHE_MS = 2e4;
    cache = null;
    localFile = () => import_path2.default.join(getDataDir(), "pine_private_scripts.json");
    degraded = null;
    readLocal = () => {
      try {
        return JSON.parse(import_fs2.default.readFileSync(localFile(), "utf8"));
      } catch {
        return [];
      }
    };
    netErr = (e) => `${e?.message || e}${e?.cause?.code ? ` ${e.cause.code}` : ""}`;
  }
});

// server/sbt/sbtScanner.ts
var import_crypto2 = __toESM(require("crypto"), 1);
var import_fs4 = __toESM(require("fs"), 1);
var import_path4 = __toESM(require("path"), 1);
var import_zlib2 = __toESM(require("zlib"), 1);

// src/utils/authClient.ts
var USER_KEY = "primepipfx_user_profile";
function isValidStoredUser(value) {
  if (!value || typeof value !== "object") return false;
  const candidate = value;
  return typeof candidate.id === "string" && candidate.id.trim().length > 0;
}
function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidStoredUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// src/components/pine/pineLibrary.ts
var DRAFT_ID = "__draft__";
var SHOWN_KEY = "ppfx_pine_shown_v2";
var state = {
  scripts: [],
  isAdmin: false,
  loaded: false,
  error: null,
  backend: "",
  sbtTrialDeadline: null,
  shown: (() => {
    try {
      const v = JSON.parse(localStorage.getItem(SHOWN_KEY) || "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x !== DRAFT_ID) : [];
    } catch {
      return [];
    }
  })(),
  draft: null
};
var viewer = getStoredUser()?.id ?? null;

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
var forexCom = {
  US30: "DJI",
  US100: "NSXUSD",
  US500: "SPXUSD",
  NATGAS: "NATURALGAS",
  XPTUSD: "PLATINUM",
  XPDUSD: "PALLADIUM"
};
function sbtTicker(symbol) {
  const ticker = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return aliases[ticker] || ticker;
}
function sbtFeed(symbol) {
  const ticker = sbtTicker(symbol);
  return ticker.endsWith("USDT") ? `BINANCE:${ticker}` : `FOREXCOM:${forexCom[ticker] || ticker}`;
}

// src/components/chartAnalysis/fullHistoryDatafeed.ts
var fx = (t, n) => ({ ticker: t, name: n, shortName: t, market: "forex", exchange: "Dukascopy", pricePrecision: t.endsWith("JPY") ? 3 : 5, volumePrecision: 0, duka: t.toLowerCase(), alt: `${t}=X` });
var CATALOG = [
  fx("EURUSD", "Euro / US Dollar"),
  fx("GBPUSD", "British Pound / US Dollar"),
  fx("USDJPY", "US Dollar / Japanese Yen"),
  fx("AUDUSD", "Australian Dollar / US Dollar"),
  fx("USDCAD", "US Dollar / Canadian Dollar"),
  fx("USDCHF", "US Dollar / Swiss Franc"),
  fx("NZDUSD", "New Zealand Dollar / US Dollar"),
  fx("EURGBP", "Euro / British Pound"),
  fx("EURJPY", "Euro / Japanese Yen"),
  fx("GBPJPY", "British Pound / Japanese Yen"),
  fx("AUDJPY", "Australian Dollar / Yen"),
  fx("CADJPY", "Canadian Dollar / Yen"),
  fx("CHFJPY", "Swiss Franc / Yen"),
  fx("NZDJPY", "New Zealand Dollar / Yen"),
  fx("EURAUD", "Euro / Australian Dollar"),
  fx("EURCAD", "Euro / Canadian Dollar"),
  fx("EURCHF", "Euro / Swiss Franc"),
  fx("EURNZD", "Euro / New Zealand Dollar"),
  fx("GBPAUD", "Pound / Australian Dollar"),
  fx("GBPCAD", "Pound / Canadian Dollar"),
  fx("GBPCHF", "Pound / Swiss Franc"),
  fx("GBPNZD", "Pound / New Zealand Dollar"),
  fx("AUDCAD", "Australian / Canadian Dollar"),
  fx("AUDCHF", "Australian Dollar / Franc"),
  fx("AUDNZD", "Australian / New Zealand Dollar"),
  fx("CADCHF", "Canadian Dollar / Franc"),
  fx("NZDCAD", "New Zealand / Canadian Dollar"),
  fx("NZDCHF", "New Zealand Dollar / Franc"),
  fx("USDMXN", "US Dollar / Mexican Peso"),
  fx("USDZAR", "US Dollar / Rand"),
  fx("USDTRY", "US Dollar / Turkish Lira"),
  fx("USDSGD", "US Dollar / Singapore Dollar"),
  fx("USDHKD", "US Dollar / Hong Kong Dollar"),
  fx("USDNOK", "US Dollar / Norwegian Krone"),
  fx("USDSEK", "US Dollar / Swedish Krona"),
  { ticker: "XAUUSD", name: "Gold / US Dollar", shortName: "XAUUSD", market: "metals", exchange: "Dukascopy", pricePrecision: 2, volumePrecision: 0, duka: "xauusd", alt: "GC=F" },
  { ticker: "XAGUSD", name: "Silver / US Dollar", shortName: "XAGUSD", market: "metals", exchange: "Dukascopy", pricePrecision: 3, volumePrecision: 0, duka: "xagusd", alt: "SI=F" },
  { ticker: "USOIL", name: "WTI Crude Oil", shortName: "USOIL", market: "energy", exchange: "Dukascopy", pricePrecision: 2, volumePrecision: 0, duka: "lightcmdusd", alt: "CL=F" },
  { ticker: "UKOIL", name: "Brent Crude Oil", shortName: "UKOIL", market: "energy", exchange: "Dukascopy", pricePrecision: 2, volumePrecision: 0, duka: "brentcmdusd", alt: "BZ=F" },
  { ticker: "NATGAS", name: "Natural Gas", shortName: "NATGAS", market: "energy", exchange: "Dukascopy", pricePrecision: 3, volumePrecision: 0, duka: "gascmdusd", alt: "NG=F" },
  { ticker: "COPPER", name: "High Grade Copper", shortName: "COPPER", market: "energy", exchange: "Dukascopy", pricePrecision: 4, volumePrecision: 0, duka: "coppercmdusd", yahoo: "HG=F", alt: "HG=F" },
  { ticker: "US500", name: "S&P 500", shortName: "US500", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "usa500idxusd", yahoo: "^GSPC", alt: "^GSPC" },
  { ticker: "US100", name: "Nasdaq 100", shortName: "US100", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "usatechidxusd", yahoo: "^NDX", alt: "^NDX" },
  { ticker: "US30", name: "Dow Jones 30", shortName: "US30", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "usa30idxusd", yahoo: "^DJI", alt: "^DJI" },
  { ticker: "GER40", name: "DAX 40", shortName: "GER40", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "deuidxeur", yahoo: "^GDAXI", alt: "^GDAXI" },
  { ticker: "UK100", name: "FTSE 100", shortName: "UK100", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "gbridxgbp", yahoo: "^FTSE", alt: "^FTSE" },
  { ticker: "JP225", name: "Nikkei 225", shortName: "JP225", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "jpnidxjpy", yahoo: "^N225", alt: "^N225" },
  { ticker: "FRA40", name: "CAC 40", shortName: "FRA40", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "fraidxeur", yahoo: "^FCHI", alt: "^FCHI" },
  { ticker: "AUS200", name: "ASX 200", shortName: "AUS200", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "ausidxaud", yahoo: "^AXJO", alt: "^AXJO" },
  { ticker: "HK50", name: "Hang Seng", shortName: "HK50", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "hkgidxhkd", yahoo: "^HSI", alt: "^HSI" },
  { ticker: "DXY", name: "US Dollar Index", shortName: "DXY", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 3, volumePrecision: 0, duka: "dollaridxusd", yahoo: "DX-Y.NYB", alt: "DX-Y.NYB" },
  { ticker: "VIX", name: "CBOE Volatility Index", shortName: "VIX", market: "indices", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: "volidxusd", yahoo: "^VIX", alt: "^VIX" },
  ...["BTC", "ETH", "XRP", "SOL", "BNB", "DOGE", "ADA", "LINK", "AVAX", "DOT", "LTC", "TRX", "TON", "SHIB", "PEPE", "SUI"].map((c) => ({
    ticker: `${c}USDT`,
    name: `${c} / Tether`,
    shortName: `${c}USDT`,
    market: "crypto",
    exchange: "Binance",
    pricePrecision: ["BTC", "ETH", "BNB", "SOL", "LTC", "AVAX"].includes(c) ? 2 : ["SHIB", "PEPE"].includes(c) ? 8 : 4,
    volumePrecision: 2,
    binance: `${c}USDT`
  })),
  ...[["AAPL", "Apple"], ["MSFT", "Microsoft"], ["NVDA", "NVIDIA"], ["AMZN", "Amazon"], ["GOOGL", "Alphabet"], ["META", "Meta Platforms"], ["TSLA", "Tesla"], ["AMD", "AMD"], ["NFLX", "Netflix"], ["JPM", "JPMorgan Chase"], ["V", "Visa"], ["XOM", "Exxon Mobil"], ["WMT", "Walmart"], ["LLY", "Eli Lilly"]].map(([t, n]) => stockEntry(t, n))
];
var ARCHIVED = new Set(CATALOG.filter((c) => c.duka && !c.binance && c.ticker !== "META").map((c) => c.ticker));
function stockEntry(t, n) {
  return { ticker: t, name: n || t, shortName: t, market: "stocks", exchange: "Dukascopy \xB7 Yahoo", pricePrecision: 2, volumePrecision: 0, duka: `${t.toLowerCase()}ususd`, yahoo: t, alt: t };
}

// server/history/historyService.ts
var import_dukascopy_node = require("dukascopy-node");
var DAY = 864e5;
var TF_MS = { m1: 6e4, m5: 3e5, m15: 9e5, m30: 18e5, h1: 36e5, h4: 144e5, d1: DAY, w1: 7 * DAY, mn1: 30 * DAY };
var DUKA_CHUNK = { m1: 1 * DAY, m5: 4 * DAY, m15: 10 * DAY, m30: 20 * DAY, h1: 30 * DAY, h4: 120 * DAY, d1: 730 * DAY, w1: 3650 * DAY, mn1: 3650 * DAY };
var YAHOO_SPAN = { d1: 12 * 365 * DAY, w1: 60 * 365 * DAY, mn1: 150 * 365 * DAY };
var TF_LIST = Object.keys(TF_MS);
var YAHOO_INTRADAY = {
  m1: { interval: "1m", lookback: 29 * DAY, window: 7 * DAY },
  m5: { interval: "5m", lookback: 59 * DAY, window: 59 * DAY },
  m15: { interval: "15m", lookback: 59 * DAY, window: 59 * DAY },
  m30: { interval: "30m", lookback: 59 * DAY, window: 59 * DAY },
  h1: { interval: "60m", lookback: 729 * DAY, window: 729 * DAY },
  h4: { interval: "60m", lookback: 729 * DAY, window: 729 * DAY }
};

// server/runtimeMemory.ts
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var MIB = 1024 * 1024;
var files = [
  ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"],
  ["/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes"]
];
function containerMemory() {
  for (const [limitFile, usageFile] of files) {
    try {
      const limit2 = Number((0, import_node_fs.readFileSync)(limitFile, "utf8"));
      const used = Number((0, import_node_fs.readFileSync)(usageFile, "utf8"));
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
var mediaActive = false;
var isMediaActive = () => mediaActive;

// server/history/archive.ts
var REPO = process.env.HISTORY_ARCHIVE_REPO || "whbzafar/prime-pip-command-center-level";
var MIN = 6e4;
var TF_MS2 = { m1: MIN, m5: 5 * MIN, m15: 15 * MIN, m30: 30 * MIN, h1: 60 * MIN, h4: 240 * MIN, d1: 1440 * MIN, w1: 7 * 1440 * MIN, mn1: 30 * 1440 * MIN };

// server/sbt/sbtScanner.ts
init_pineStore();

// server/pine/chartQueue.ts
function chartQueue(capacity, busy) {
  const jobs = /* @__PURE__ */ new Map();
  const waiting = /* @__PURE__ */ new Set();
  let running = 0;
  let streak = 0;
  function pump() {
    while (running < capacity && waiting.size) {
      const oldest = waiting.values().next().value;
      const job = streak < 2 ? [...waiting].find((j) => j.interactive) ?? oldest : oldest;
      streak = job === oldest ? 0 : streak + 1;
      waiting.delete(job);
      running++;
      Promise.resolve().then(() => job.task(job.controller.signal)).catch(busy).then((value) => {
        if (jobs.get(job.key) === job) jobs.delete(job.key);
        running--;
        for (const finish of job.listeners) finish(value);
        pump();
      });
    }
  }
  return (key, task, signal, interactive = false) => {
    if (signal?.aborted) return Promise.resolve(busy());
    let job = jobs.get(key);
    if (!job) {
      if (signal && waiting.size >= capacity * 3) return Promise.resolve(busy());
      job = { controller: new AbortController(), interactive, key, task, listeners: /* @__PURE__ */ new Set() };
      jobs.set(key, job);
      waiting.add(job);
    }
    if (interactive) job.interactive = true;
    const current = job;
    return new Promise((resolve) => {
      const finish = (value) => {
        signal?.removeEventListener("abort", cancel);
        current.listeners.delete(finish);
        resolve(value);
      };
      const cancel = () => {
        finish(busy());
        if (current.listeners.size) return;
        if (waiting.delete(current)) {
          jobs.delete(key);
          return;
        }
        const retire = setTimeout(() => {
          if (current.listeners.size || jobs.get(key) !== current) return;
          jobs.delete(key);
          current.controller.abort();
        }, 150);
        retire.unref?.();
      };
      current.listeners.add(finish);
      signal?.addEventListener("abort", cancel, { once: true });
      pump();
    });
  };
}

// server/pine/pineRunner.ts
var import_path3 = __toESM(require("path"), 1);
var import_node_os2 = require("node:os");
var import_crypto = require("crypto");
var import_url = require("url");

// src/utils/pineCompat.ts
var isId = (c) => /[A-Za-z0-9_.]/.test(c);
var KEYWORDS = /* @__PURE__ */ new Set(["if", "while", "for", "switch", "and", "or", "not", "else", "in", "to", "by", "return"]);
function skipLiteral(s, i) {
  const c = s[i];
  if (c === '"' || c === "'") {
    let j = i + 1;
    while (j < s.length && s[j] !== c) {
      if (s[j] === "\\") j++;
      j++;
    }
    return Math.min(s.length, j + 1);
  }
  if (c === "/" && s[i + 1] === "/") {
    const n = s.indexOf("\n", i);
    return n < 0 ? s.length : n;
  }
  return i;
}
function matchClose(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const j = skipLiteral(s, i);
    if (j !== i) {
      i = j - 1;
      continue;
    }
    const c = s[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}
function splitArgs(s) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const j = skipLiteral(s, i);
    if (j !== i) {
      i = j - 1;
      continue;
    }
    const c = s[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out;
}
function isLogical(expr) {
  let depth = 0;
  let logical = false;
  for (let i = 0; i < expr.length; i++) {
    const j = skipLiteral(expr, i);
    if (j !== i) {
      if (expr[i] === "/") return false;
      i = j - 1;
      continue;
    }
    const c = expr[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0) {
      if (c === "?") return false;
      if ((c === "a" || c === "o") && (i === 0 || !isId(expr[i - 1]))) {
        const w = expr.startsWith("and", i) ? 3 : expr.startsWith("or", i) ? 2 : 0;
        if (w && !isId(expr[i + w] || " ")) logical = true;
      }
    }
  }
  return logical;
}
function fixArg(arg) {
  const named = arg.match(/^(\s*[A-Za-z_]\w*\s*=(?!=))([\s\S]*)$/);
  const head = named ? named[1] : "";
  const body = fix(named ? named[2] : arg);
  if (!isLogical(body)) return head + body;
  const lead = body.match(/^\s*/)[0];
  const trail = body.match(/\s*$/)[0];
  return `${head}${lead}((${body.trim()}) ? true : false)${trail}`;
}
function fix(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const j = skipLiteral(s, i);
    if (j !== i) {
      out += s.slice(i, j);
      i = j - 1;
      continue;
    }
    if (s[i] !== "(") {
      out += s[i];
      continue;
    }
    const close = matchClose(s, i);
    if (close < 0) {
      out += s.slice(i);
      break;
    }
    const inner = s.slice(i + 1, close);
    let k = i - 1;
    while (k >= 0 && isId(s[k])) k--;
    const name = s.slice(k + 1, i);
    const isCall = name !== "" && !/^[0-9.]/.test(name) && !KEYWORDS.has(name);
    const isDefinition = /^[ \t]*=>/.test(s.slice(close + 1, close + 12));
    if (isDefinition) out += `(${inner})`;
    else if (isCall) out += `(${splitArgs(inner).map(fixArg).join(",")})`;
    else out += `(${fix(inner)})`;
    i = close;
  }
  return out;
}
function pineCompat(source) {
  try {
    const f = fix(String(source || "").replace(/\r\n/g, "\n"));
    return guardLoops(f) ?? f;
  } catch {
    return source;
  }
}
function guardLoops(src) {
  const lines = src.split("\n");
  const at = lines.findIndex((l) => /^\s+for k = \(s\.tst \? s\.next : math\.max\(s\.next, sI\)\) to i\b/.test(l));
  if (at < 0) return null;
  const indent = lines[at].match(/^\s+/)[0];
  let end = at + 1;
  while (end < lines.length && (lines[end].trim() === "" || lines[end].match(/^\s*/)[0].length > indent.length)) end++;
  while (end > at + 1 && lines[end - 1].trim() === "") end--;
  const block = lines.slice(at, end).map((l) => l.trim() ? `    ${l}` : l);
  return [...lines.slice(0, at), `${indent}if (s.tst ? s.next : math.max(s.next, sI)) <= i`, ...block, ...lines.slice(end)].join("\n");
}

// server/pine/pineRunner.ts
var import_worker_threads = require("worker_threads");
var import_fs3 = __toESM(require("fs"), 1);
var esmImport = new Function("s", "return import(s)");
var enginePromise = null;
var bundled = () => esmImport((0, import_url.pathToFileURL)(import_path3.default.join(process.cwd(), "dist", "pine-engine.mjs")).href);
var loadEngine = () => enginePromise ??= bundled().catch(() => esmImport("@luxalgo/vela-pinets")).catch(() => import("@luxalgo/vela-pinets")).then((m) => m.PineEngine || m.default?.PineEngine);
var sharedEngine = null;
var newEngine = async () => sharedEngine ??= loadEngine().then((PineEngine) => new PineEngine()).catch((e) => {
  sharedEngine = null;
  throw e;
});
var preparedCache = /* @__PURE__ */ new Map();
var sourceKey = (src) => `${src.length}:${(0, import_crypto.createHash)("sha1").update(src).digest("hex")}`;
async function prepareCached(engine, source) {
  const k = sourceKey(source);
  const hit = preparedCache.get(k);
  if (hit) return hit;
  const prepared = await engine.prepare(pineCompat(source), "srv");
  preparedCache.set(k, prepared);
  if (preparedCache.size > 8) preparedCache.delete(preparedCache.keys().next().value);
  return prepared;
}
var STATS = /WIN RATE|Total R\b|Avg R\b|\bSkipped\b|Zone R\b|TP\/Hurdle|\bTrades\b|\bBull\b[\s\S]*\bBear\b/i;
function stripStatsTables(model) {
  if (!model) return model;
  model = { ...model };
  if ("trades" in model) model.trades = [];
  if (!Array.isArray(model.tables)) return model;
  const keep = model.tables.filter((t) => {
    try {
      return !STATS.test((t?.cells || []).flat().map((c) => String(c?.text ?? "")).join(" | "));
    } catch {
      return true;
    }
  });
  return { ...model, tables: keep };
}
var resultCache = /* @__PURE__ */ new Map();
var RESULT_TTL = 45e3;
var runKey = (input, bars) => {
  const h = (0, import_crypto.createHash)("sha1");
  h.update(sourceKey(input.source));
  h.update(JSON.stringify([input.market, input.inputs || null, input.props || null]));
  h.update(JSON.stringify(bars));
  const sup = input.series || {};
  for (const k of Object.keys(sup).sort()) {
    h.update(k);
    h.update(JSON.stringify(sup[k] ?? null));
  }
  return h.digest("hex");
};
var MAX_BARS = 5e3;
var RUN_TIMEOUT_MS = 4e4;
var seriesKey = (symbol, timeframe) => `${String(symbol).toUpperCase()}|${timeframe}`;
var cleanBars = (bars) => (Array.isArray(bars) ? bars : []).map((b) => Array.isArray(b) ? { time: Number(b[0]), open: Number(b[1]), high: Number(b[2]), low: Number(b[3]), close: Number(b[4]), volume: Number(b[5] ?? 0) } : { time: Number(b.time), open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume ?? 0) }).filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close)).slice(-MAX_BARS);
var needHints = /* @__PURE__ */ new Map();
function recordNeeds(source, symbol, need) {
  const k = sourceKey(source);
  const cur = needHints.get(k) || [];
  for (const n of need) {
    const t = { symbol: String(n.symbol).toUpperCase() === String(symbol).toUpperCase() ? "$SYM" : String(n.symbol), timeframe: n.timeframe, range: n.range };
    if (!cur.some((c) => c.symbol === t.symbol && c.timeframe === t.timeframe)) cur.push(t);
  }
  needHints.set(k, cur);
}
function errorLine(err) {
  const msg = String(err?.message || err || "");
  const line = Number(err?.line ?? err?.loc?.line ?? msg.match(/line\s+(\d+)/i)?.[1] ?? NaN);
  return Number.isFinite(line) ? line : null;
}
async function runScriptInProcess(input) {
  const t0 = Date.now();
  let engine;
  try {
    engine = await newEngine();
  } catch (err) {
    return { ok: false, error: `Pine engine unavailable: ${err?.message || err}`, ms: Date.now() - t0 };
  }
  const supplied = input.series || {};
  const need = /* @__PURE__ */ new Map();
  const warnings = [];
  const alerts = [];
  let prepared;
  try {
    prepared = await prepareCached(engine, input.source);
  } catch (err) {
    return { ok: false, error: String(err?.message || err), line: errorLine(err), ms: Date.now() - t0 };
  }
  const bars = cleanBars(input.bars);
  if (!bars.length) return { ok: false, error: "No bars to run on.", ms: Date.now() - t0 };
  const cacheKey = runKey(input, bars);
  const cached = resultCache.get(cacheKey);
  if (cached && Date.now() - cached.at < RESULT_TTL) return { ...cached.out, ms: Date.now() - t0 };
  const fetchSeries = async (symbol, timeframe, range) => {
    const key = seriesKey(symbol, timeframe);
    const rows = supplied[key];
    if (!rows) {
      need.set(key, { symbol, timeframe, range: { from: range?.from, to: range?.to, limit: range?.limit } });
      return [];
    }
    return cleanBars(rows).filter((b) => (range?.from === void 0 || b.time >= range.from) && (range?.to === void 0 || b.time <= range.to));
  };
  return await new Promise((resolve) => {
    let model = null;
    let settled = false;
    const finish = (out) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        session?.stop();
      } catch {
      }
      const full = { ...out, ms: Date.now() - t0 };
      if (full.ok && !full.need) {
        resultCache.set(cacheKey, { at: Date.now(), out: full });
        if (resultCache.size > (import_worker_threads.isMainThread ? 10 : 2)) resultCache.delete(resultCache.keys().next().value);
      }
      resolve(full);
    };
    const timer = setTimeout(() => finish({ ok: false, error: "The script took too long to run on this many bars." }), RUN_TIMEOUT_MS);
    let session;
    try {
      session = engine.execute(
        {
          prepared,
          market: { symbol: input.market.symbol, timeframe: input.market.timeframe, symbolInfo: input.market.symbolInfo },
          bars,
          getBars: () => bars,
          fetchSeries,
          inputs: input.inputs,
          props: input.props,
          mode: "static",
          historyState: "complete"
        },
        {
          onModel: (m) => {
            model = m;
          },
          onWarning: (w) => {
            warnings.push(String(w?.message || w));
          },
          onAlert: (a) => {
            alerts.push(a);
          },
          onError: (err) => {
            if (process.env.PPFX_PINE_DEBUG) console.error("PINE-ERR", err?.stack || err, JSON.stringify(err)?.slice(0, 500));
            finish({ ok: false, error: String(err?.message || err), line: errorLine(err) });
          },
          onDone: () => {
            if (need.size) finish({ ok: true, need: [...need.values()] });
            else finish({ ok: true, model: stripStatsTables(model), warnings, alerts: alerts.slice(-50) });
          }
        }
      );
    } catch (err) {
      finish({ ok: false, error: String(err?.message || err), line: errorLine(err) });
    }
  });
}
var resources = containerMemory();
var roomy = (resources?.limit ?? (0, import_node_os2.totalmem)() / 2 ** 20) >= 3072 && (resources?.free ?? (0, import_node_os2.freemem)() / 2 ** 20) >= 1024;
function pineWorkerHeapMiB(hostMiB, containerMiB) {
  return Math.min(hostMiB, containerMiB ?? Infinity) >= 850 ? 256 : 112;
}
var workerHeap = pineWorkerHeapMiB((0, import_node_os2.totalmem)() / 2 ** 20, resources?.limit);
var defaultWorkers = roomy && (0, import_node_os2.availableParallelism)() >= 3 ? 2 : 1;
var POOL_SIZE = Math.max(1, Math.min(3, Number(process.env.PPFX_PINE_WORKERS) || defaultWorkers));
var WARM_IDLE_MS = Math.max(1e4, Number(process.env.PPFX_PINE_IDLE_MS) || (roomy ? 6e5 : 12e5));
var LOW_MEMORY_IDLE_MS = 45e3;
var WORKER_IDLE_MS = WARM_IDLE_MS;
var memoryIsTight = () => {
  const m = containerMemory();
  return m && m.free < 200 || (0, import_node_os2.totalmem)() < 1.5 * 2 ** 30 && (process.availableMemory?.() ?? (0, import_node_os2.freemem)()) < 160 * 2 ** 20;
};
var pool = Array.from({ length: POOL_SIZE }, () => null);
var seq = 0;
var pending = /* @__PURE__ */ new Map();
function slotFor(i) {
  if (pool[i]) return pool[i];
  const file = import_path3.default.join(process.cwd(), "dist", "pine-worker.cjs");
  if (!import_fs3.default.existsSync(file)) return null;
  try {
    const w = new import_worker_threads.Worker(file, { resourceLimits: { maxOldGenerationSizeMb: workerHeap, maxYoungGenerationSizeMb: 12 } });
    const slot = { w, busy: 0 };
    w.on("message", (m) => {
      const f = pending.get(m.id);
      if (f) {
        pending.delete(m.id);
        slot.busy = Math.max(0, slot.busy - 1);
        f.done(m.out);
        if (slot.busy === 0) {
          clearTimeout(slot.idle);
          slot.idle = setTimeout(() => {
            if (slot.busy === 0) {
              try {
                void w.terminate();
              } catch {
              }
            }
          }, memoryIsTight() ? LOW_MEMORY_IDLE_MS : WORKER_IDLE_MS);
          slot.idle?.unref?.();
        }
      }
    });
    const fail = (why) => {
      for (const [id, f] of pending) if (f.slot === slot) {
        pending.delete(id);
        f.done({ ok: false, retryable: true, error: why, ms: 0 });
      }
      if (pool[i] === slot) pool[i] = null;
    };
    w.on("error", (e) => fail(`Indicator worker error: ${e?.message || e}`));
    w.on("exit", () => fail("The indicator worker restarted \u2014 please try again."));
    w.unref();
    pool[i] = slot;
    return slot;
  } catch {
    return null;
  }
}
function pickWorker() {
  const idle = pool.find((slot) => slot?.busy === 0);
  if (idle) return idle;
  let best = -1;
  let load = Infinity;
  for (let i = 0; i < POOL_SIZE; i++) {
    const l = pool[i] ? pool[i].busy : -1;
    if (l < load) {
      load = l;
      best = i;
    }
  }
  const s = slotFor(best);
  return s || null;
}
var sharedCache = /* @__PURE__ */ new Map();
var schedule = chartQueue(POOL_SIZE, () => ({
  ok: false,
  retryable: true,
  error: "The chart engine is busy. Please retry.",
  ms: 0
}));
var SHARED_TTL = 15 * 6e4;
async function runScript(input, signal, preview = false, interactive = false) {
  let key = "";
  try {
    key = runKey(input, cleanBars(input.bars));
  } catch {
    key = "";
  }
  if (key) {
    const hit = sharedCache.get(key);
    if (hit && Date.now() - hit.at < SHARED_TTL) return { ...hit.out, ms: 0 };
  }
  if (preview && Array.isArray(input.bars) && input.bars.length > 360) {
    const partial = await runScript({ ...input, bars: input.bars.slice(-240) }, signal, false, true);
    if (partial.ok && !partial.need && partial.model)
      return { ...partial, previewBars: 240, alerts: [] };
    if (partial.retryable || signal?.aborted) return partial;
  }
  if (!key) return runScriptUncached(input);
  return schedule(key, async (lifetime) => {
    const out = await runScriptUncached(input, lifetime);
    if (out.ok && !out.need) {
      sharedCache.set(key, { at: Date.now(), out });
      if (sharedCache.size > 40) sharedCache.delete(sharedCache.keys().next().value);
    }
    return out;
  }, signal, interactive);
}
async function runScriptUncached(input, lifetime) {
  if (lifetime?.aborted) return { ok: false, retryable: true, error: "Chart changed", ms: 0 };
  const memory = containerMemory();
  const constrained = memory && memory.limit <= 768;
  if (constrained && (isMediaActive() || memory.free < 124 || pending.size >= 2)) {
    return { ok: false, retryable: true, error: "The indicator engine is busy. Try again in a moment.", ms: 0 };
  }
  const slot = pickWorker();
  if (!slot) {
    if (constrained && !process.env.VERCEL) return { ok: false, retryable: true, error: "The indicator engine is restarting. Try again in a moment.", ms: 0 };
    return runScriptInProcess(input);
  }
  const w = slot.w;
  const t0 = Date.now();
  const out = await new Promise((resolve) => {
    const id = ++seq;
    slot.busy++;
    clearTimeout(slot.idle);
    const dog = setTimeout(() => {
      if (pending.has(id)) {
        console.log(`[Pine] watchdog: ${input.market?.symbol} ${input.market?.timeframe} did not finish in 100 s \u2014 worker restarted`);
        try {
          void w.terminate();
        } catch {
        }
      }
    }, 1e5);
    const interrupt = () => {
      if (!pending.has(id) || slot.busy !== 1) return;
      const index = pool.indexOf(slot);
      if (index >= 0) pool[index] = null;
      void w.terminate();
    };
    lifetime?.addEventListener("abort", interrupt, { once: true });
    pending.set(id, { slot, done: (o) => {
      lifetime?.removeEventListener("abort", interrupt);
      clearTimeout(dog);
      resolve(o);
    } });
    try {
      w.postMessage({ id, input });
    } catch {
      lifetime?.removeEventListener("abort", interrupt);
      pending.delete(id);
      slot.busy--;
      clearTimeout(dog);
      resolve({ ok: false, retryable: true, error: "The indicator engine restarted. Try again in a moment.", ms: 0 });
    }
  });
  const ms = Date.now() - t0;
  if (out.need?.length) recordNeeds(input.source, String(input.market?.symbol || ""), out.need);
  if (ms > 1500) console.log(`[Pine] ${input.market?.symbol} ${input.market?.timeframe} \xB7 ${Array.isArray(input.bars) ? input.bars.length : 0} bars \xB7 ${ms} ms${out.need ? " (needs series)" : ""}${out.ok ? "" : " \xB7 " + out.error}`);
  return out;
}

// server/util/candleCache.ts
var CandleCache = class {
  constructor(maxBars, maxKeys = 300) {
    this.maxBars = maxBars;
    this.maxKeys = maxKeys;
    this.entries = /* @__PURE__ */ new Map();
    this.retained = 0;
  }
  get count() {
    return this.retained;
  }
  get size() {
    return this.entries.size;
  }
  remove(key) {
    const previous = this.entries.get(key);
    if (previous) {
      this.retained -= previous.bars.length;
      this.entries.delete(key);
    }
  }
  set(key, value) {
    this.remove(key);
    if (!value.bars.length || value.bars.length > this.maxBars) return;
    this.entries.set(key, value);
    this.retained += value.bars.length;
    while (this.retained > this.maxBars || this.entries.size > this.maxKeys)
      this.remove(this.entries.keys().next().value);
  }
  get(key, ttl, now = Date.now()) {
    const hit = this.entries.get(key);
    if (!hit || now - hit.at >= ttl) return void 0;
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit;
  }
  covering(prefix, count, ttl, now = Date.now()) {
    let newest;
    for (const [key, value] of this.entries) {
      if (key.startsWith(prefix) && value.bars.length >= count && now - value.at < ttl && (!newest || value.at > this.entries.get(newest).at)) newest = key;
    }
    return newest ? this.get(newest, ttl, now) : void 0;
  }
};

// server/tvFeed.ts
var import_ws = __toESM(require("ws"), 1);
var import_node_os3 = require("node:os");
var frame = (o) => {
  const s = JSON.stringify(o);
  return `~m~${s.length}~m~${s}`;
};
var rnd = () => Math.random().toString(36).slice(2, 14);
var HISTORY_TIMEOUT = 8e3;
var QUOTE_TIMEOUT = 5e3;
var TV_SOCKET = "wss://data.tradingview.com/socket.io/websocket";
var TV_HEADERS = { Origin: "https://www.tradingview.com", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" };
function readRow(v) {
  if (!Array.isArray(v)) return null;
  const [time, open, high, low, close, volume] = v;
  if (![time, open, high, low, close].every(Number.isFinite)) return null;
  return { time: time * 1e3, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 };
}
function frames(ws, raw) {
  const updates = [];
  for (const part of String(raw).split(/~m~\d+~m~/)) {
    if (!part) continue;
    if (/^~h~\d+$/.test(part)) {
      if (ws.readyState === import_ws.default.OPEN) ws.send(`~m~${part.length}~m~${part}`);
      continue;
    }
    try {
      updates.push(JSON.parse(part));
    } catch {
    }
  }
  return updates;
}
function chartSeries(ws, cs, symbol, tf, count) {
  ws.send(frame({ m: "chart_create_session", p: [cs, ""] }));
  ws.send(frame({
    m: "resolve_symbol",
    p: [cs, "sds_sym_1", "=" + JSON.stringify({ symbol, adjustment: "splits", session: "extended" })]
  }));
  ws.send(frame({ m: "create_series", p: [cs, "sds_1", "s1", "sds_sym_1", tf, count, ""] }));
}
function tvBars(symbol, tf, count, timeoutMs = HISTORY_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const ws = new import_ws.default(TV_SOCKET, { headers: TV_HEADERS });
    const cs = `cs_${rnd()}`;
    const candles = /* @__PURE__ */ new Map();
    let done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ws.close();
      if (error) reject(error);
      else resolve([...candles.values()].sort((a, b) => a.time - b.time).slice(-count));
    };
    const failUnlessPartial = (error) => finish(candles.size ? void 0 : new Error(error));
    const timer = setTimeout(() => failUnlessPartial("TradingView feed timed out"), timeoutMs);
    ws.on("open", () => {
      ws.send(frame({ m: "set_auth_token", p: ["unauthorized_user_token"] }));
      chartSeries(ws, cs, symbol, tf, count);
    });
    ws.on("error", () => failUnlessPartial("TradingView connection failed"));
    ws.on("close", () => failUnlessPartial("TradingView connection closed before candles arrived"));
    ws.on("message", (raw) => {
      for (const j of frames(ws, raw)) {
        if (done) break;
        if (j?.m === "symbol_error") finish(new Error("TradingView does not have this symbol"));
        if (j?.m === "series_error" || j?.m === "critical_error") failUnlessPartial("TradingView could not load this feed");
        if (j?.m === "timescale_update" || j?.m === "du") {
          const rows = j.p?.[1]?.sds_1?.s;
          if (!Array.isArray(rows)) continue;
          for (const row of rows) {
            const bar = readRow(row?.v);
            if (bar) candles.set(bar.time, bar);
          }
        }
        if (j?.m === "series_completed") failUnlessPartial("No candles returned for this broker and timeframe");
      }
    });
  });
}
var MAX_HISTORY_SESSIONS = 8;
var historySocket;
var historyIdle;
var historyRequests = /* @__PURE__ */ new Map();
function reuseHistorySocket(symbol, timeframe, count, timeoutMs) {
  clearTimeout(historyIdle);
  if (historyRequests.size >= MAX_HISTORY_SESSIONS) return tvBars(symbol, timeframe, count, timeoutMs);
  if (!historySocket) {
    const socket2 = new import_ws.default(TV_SOCKET, { headers: TV_HEADERS, handshakeTimeout: 4e3 });
    historySocket = socket2;
    const disconnect = () => {
      if (historySocket !== socket2) return;
      historySocket = void 0;
      clearTimeout(historyIdle);
      for (const [id, request] of historyRequests) {
        settleHistory(id, request.bars.size ? void 0 : new Error("TradingView history connection ended"));
      }
    };
    socket2.on("open", () => {
      if (historySocket !== socket2) return;
      socket2.send(frame({ m: "set_auth_token", p: ["unauthorized_user_token"] }));
      for (const [id, request] of historyRequests) chartSeries(socket2, id, request.symbol, request.timeframe, request.count);
    });
    socket2.on("error", () => {
      disconnect();
      socket2.terminate();
    });
    socket2.on("close", disconnect);
    socket2.on("message", (raw) => {
      if (historySocket !== socket2) return;
      for (const update of frames(socket2, raw)) {
        const id = update.p?.[0];
        const req = historyRequests.get(id);
        if (!req) continue;
        switch (update.m) {
          case "timescale_update":
          case "du": {
            const rows = update.p?.[1]?.sds_1?.s;
            if (!Array.isArray(rows)) break;
            for (const row of rows) {
              const bar = readRow(row?.v);
              if (bar) req.bars.set(bar.time, bar);
            }
            if (req.bars.size >= req.count) settleHistory(id);
            break;
          }
          case "symbol_error":
            settleHistory(id, new Error("TradingView does not have this symbol"));
            break;
          case "series_error":
          case "critical_error":
            settleHistory(id, req.bars.size ? void 0 : new Error("TradingView could not load this feed"));
            break;
          case "series_completed":
            settleHistory(id, req.bars.size ? void 0 : new Error("No candles returned for this broker and timeframe"));
            break;
        }
      }
    });
  }
  const socket = historySocket;
  return new Promise((resolve, reject) => {
    const id = `cs_${rnd()}`;
    const bars = /* @__PURE__ */ new Map();
    const timer = setTimeout(() => settleHistory(id, bars.size ? void 0 : new Error("TradingView feed timed out")), timeoutMs);
    historyRequests.set(id, { symbol, timeframe, count, bars, timer, resolve, reject });
    if (socket.readyState === import_ws.default.OPEN) chartSeries(socket, id, symbol, timeframe, count);
  });
}
function settleHistory(id, error) {
  const request = historyRequests.get(id);
  if (!request) return;
  clearTimeout(request.timer);
  historyRequests.delete(id);
  const socket = historySocket;
  if (socket?.readyState === import_ws.default.OPEN) socket.send(frame({ m: "chart_delete_session", p: [id] }));
  if (!historyRequests.size && socket) {
    historyIdle = setTimeout(() => {
      if (historySocket === socket) historySocket = void 0;
      socket.close();
    }, 3e4);
    historyIdle.unref?.();
  }
  if (error) request.reject(error);
  else request.resolve([...request.bars.values()].sort((a, b) => a.time - b.time).slice(-request.count));
}
var memoryMiB = Math.min((0, import_node_os3.totalmem)() / 1048576, containerMemory()?.limit ?? Infinity);
var cache2 = new CandleCache(memoryMiB <= 768 ? 9e4 : memoryMiB <= 1536 ? 18e4 : 6e5);
var inflight = /* @__PURE__ */ new Map();
async function cachedTvBars(symbol, tf, count, ttl = count <= 5 ? 4e3 : 12e4) {
  const key = `${symbol}|${tf}|${count}`;
  const hit = cache2.get(key, ttl);
  if (hit) return hit.bars;
  if (count > 5 && count < 5e3) {
    const prefix = symbol + "|" + tf + "|";
    const best = cache2.covering(prefix, count, ttl);
    if (best) return best.bars.slice(-count);
    for (const [candidate, task] of inflight) {
      if (!candidate.startsWith(prefix) || Number(candidate.slice(prefix.length)) <= count) continue;
      const rows = await task.catch(() => null);
      if (rows && rows.length >= count) return rows.slice(-count);
      break;
    }
  }
  let pending2 = inflight.get(key);
  if (!pending2) {
    const timeout = count <= 5 ? QUOTE_TIMEOUT : HISTORY_TIMEOUT;
    const started = Date.now();
    pending2 = reuseHistorySocket(symbol, tf, count, timeout).catch((error) => {
      const remaining = timeout - (Date.now() - started);
      if (remaining < 900 || !/history connection ended/i.test(String(error?.message))) throw error;
      return tvBars(symbol, tf, count, remaining);
    }).then((bars) => {
      cache2.set(key, { at: Date.now(), bars });
      return bars;
    }).finally(() => inflight.delete(key));
    inflight.set(key, pending2);
  }
  return pending2;
}
var CONTEXT_MAX_AGE_MS = 30 * 6e4;

// server/sbt/sbtScanner.ts
var H1 = 36e5;
var H1_BARS = Number(process.env.PPFX_SBT_BARS || 1200);
var MODEL_NAMES = ["SBT 1", "SBT 2", "SBT 3", "SBT 4", "SBT 5", "SBT 6", "SBT 7A", "SBT 7B", "SBT 8A", "SBT 8B", "SBT 9A", "SBT 9B", "SBT 10A", "SBT 10B"];
var ZONE_SLOTS = { 1: [1, 2, 4], 2: [0, 3] };
var LIQ_SLOTS = { 1: [8, 9, 10, 11], 2: [6, 7, 12, 13] };
function bundled2() {
  const key = process.env.PPFX_STRATEGY_KEY || "";
  if (!key) return null;
  try {
    const raw = Buffer.from(import_fs4.default.readFileSync(import_path4.default.join(process.cwd(), "data", "sbt_strategy.enc"), "utf8").trim(), "base64");
    const d = import_crypto2.default.createDecipheriv("aes-256-gcm", import_crypto2.default.createHash("sha256").update(key).digest(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return import_zlib2.default.gunzipSync(Buffer.concat([d.update(raw.subarray(28)), d.final()])).toString("utf8");
  } catch {
    return null;
  }
}
function instrument(src) {
  const out = [];
  const pd = /float\s+sl1\b/.test(src) && /float\s+sl2\b/.test(src);
  const onSignal = pd ? ' + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.sl1 : t.sl2), "#.##########")' : "";
  const onState = pd ? ' + "," + str.tostring(trd.dir * trd.sl1, "#.##########") + "," + str.tostring(trd.dir * trd.sl2, "#.##########")' : "";
  const shift = src.includes("eng.evMss") ? ' + "," + (not na(eng) and eng.evMss ? "1" : "0")' : "";
  let cnt = false, sig = false;
  for (const line of src.split(/\r?\n/)) {
    if (!cnt && /^f_cnt\s*\(\s*int\s+slot\s*,\s*int\s+dir\s*,\s*int\s+d\s*\)\s*=>\s*(?:\/\/.*)?$/.test(line)) {
      cnt = true;
      out.push(
        "var array<string> ppfxEv = array.new<string>()",
        "var array<string> ppfxSig = array.new<string>()",
        line,
        "    if d > 0",
        '        array.push(ppfxEv, str.tostring(slot) + "," + str.tostring(dir) + "," + str.tostring(time))',
        "        if array.size(ppfxEv) > 16",
        "            array.shift(ppfxEv)"
      );
      continue;
    }
    const m = !sig && cnt ? line.match(/^(\s+)strategy\.entry\(\s*idS\s*,/) : null;
    if (m) {
      sig = true;
      const p = m[1];
      out.push(
        `${p}array.push(ppfxSig, str.tostring(array.get(T, i)) + "|" + str.tostring(t.dir) + "|" + str.tostring(t.sigLvl) + "|" + str.tostring(t.dir * c) + "|" + str.tostring(t.dir * slS) + "|" + str.tostring(t.dir * t.sigTp) + "|" + str.tostring(array.get(T, t.bos)) + "|" + (t.pd1 ? "1" : "0") + (t.pd2 ? "1" : "0") + (t.m1 ? "1" : "0") + (t.m2 ? "1" : "0") + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.z1Top : t.z2Top)) + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.z1Bot : t.z2Bot)) + "|" + array.join(ppfxEv, ";")${onSignal})`,
        `${p}if array.size(ppfxSig) > 6`,
        `${p}    array.shift(ppfxSig)`
      );
    }
    out.push(line);
  }
  if (!cnt || !sig) return null;
  const trBlock = src.match(/^type Tr\b[^\n]*\n((?:[ \t]+[^\n]*\n|[ \t]*\n)*)/m)?.[1] || "";
  const hasHb = /^\s+bool hb\b/m.test(trBlock);
  out.push(
    "",
    "if barstate.islast or barstate.islastconfirmedhistory",
    '    label.new(bar_index, high, "PPFXOUT#" + str.tostring(time) + "#" + str.tostring(trend) + "#" + (trd.arm ? "1" : "0") + "," + str.tostring(trd.dir) + "," + (trd.z1 ? str.tostring(trd.dir * trd.z1Top) + "," + str.tostring(trd.dir * trd.z1Bot) : ",") + "," + (trd.z2 ? str.tostring(trd.dir * trd.z2Top) + "," + str.tostring(trd.dir * trd.z2Bot) : ",") + "," + (trd.pd1 ? "1" : "0") + (trd.pd2 ? "1" : "0") + (trd.m1 ? "1" : "0") + (trd.m2 ? "1" : "0") + (trd.l1Dead ? "1" : "0") + (trd.dead ? "1" : "0") + ' + (hasHb ? '(trd.hb ? "1" : "0")' : '"0"') + ' + (trd.live ? "1" : "0")' + onState + shift + ' + "#" + array.join(ppfxSig, "#"))',
    ""
  );
  return out.join("\n");
}
var scriptCache = null;
async function loadScript() {
  if (scriptCache && Date.now() - scriptCache.at < 6e4) return scriptCache.v;
  let v = null;
  const make = (raw, source) => {
    const i = instrument(raw.replace(/\r\n/g, "\n"));
    if (!i) return null;
    const g = guardLoops(i);
    return { src: i, guarded: g, source };
  };
  try {
    const lib = (await readScripts()).filter((s) => /sbt/i.test(s.name)).sort((a, b) => Number(b.id === "ppfx_sbt_levels") - Number(a.id === "ppfx_sbt_levels") || b.updatedAt - a.updatedAt);
    for (const s of lib) {
      v = make(s.source, "library");
      if (v) break;
    }
  } catch {
  }
  if (!v) {
    const b = bundled2();
    if (b) v = make(b, "bundled");
  }
  scriptCache = { at: Date.now(), v };
  return v;
}
async function sbtStatus() {
  const v = await loadScript();
  return { configured: Boolean(v), source: v?.source || null, version: v ? v.src.match(/strategy\s*\(\s*"([^"]+)"/)?.[1] || null : null };
}
var PINE_TF = { W: "w1", "1W": "w1", D: "d1", "1D": "d1", M: "mn1", "1M": "mn1", "240": "h4", "60": "h1" };
var BROKER_TF = { m5: "5", h1: "60", h4: "240", d1: "D", w1: "W", mn1: "M" };
async function loadSbtBars(symbol, tf, before, count) {
  const interval = BROKER_TF[tf];
  if (!interval) return [];
  const feed = sbtFeed(symbol);
  const bars = await cachedTvBars(feed, interval, Math.min(5e3, count + 12), tf === "m5" ? 5e3 : tf === "h1" ? Date.now() - before < 3e4 ? 0 : 15e3 : 12e4);
  return bars.filter((bar) => bar.time < before).slice(-count);
}
var NY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
var offCache = /* @__PURE__ */ new Map();
function nyOffset(t) {
  const k = Math.floor(t / H1);
  const hit = offCache.get(k);
  if (hit !== void 0) return hit;
  const p = Object.fromEntries(NY.formatToParts(new Date(k * H1)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  const off = asUtc - k * H1;
  if (offCache.size > 5e4) offCache.clear();
  offCache.set(k, off);
  return off;
}
var DAY2 = 24 * H1;
function sessionStart(t) {
  const local = t + nyOffset(t);
  const since17 = ((local % DAY2 - 17 * H1) % DAY2 + DAY2) % DAY2;
  return t - since17;
}
function sessionAggregate(h1, unit) {
  const out = [];
  for (const b of h1) {
    const s0 = sessionStart(b.time);
    let k = s0;
    if (unit === "h4") k = s0 + Math.floor((b.time - s0) / (4 * H1)) * 4 * H1;
    else if (unit === "w1") {
      const tradingDow = new Date(s0 + nyOffset(s0) + 7 * H1).getUTCDay();
      const back = (tradingDow + 6) % 7;
      k = s0 - back * DAY2;
    }
    const last = out[out.length - 1];
    if (last && last.time === k) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else out.push({ ...b, time: k });
  }
  return out;
}
function joinHistory(older, built) {
  if (!built.length) return older;
  const first = built[0].time;
  return [...older.filter((b) => b.time < first - 12 * H1), ...built];
}
var BROKER_SESSION = /* @__PURE__ */ new Set(["forex", "metals", "energy", "indices", "other"]);
var SESSION_H1 = Number(process.env.PPFX_SBT_SESSION_BARS || 4e3);
function aggregateH4(h1) {
  const out = [];
  for (const b of h1) {
    const k = Math.floor(b.time / (4 * H1)) * 4 * H1;
    const last = out[out.length - 1];
    if (last && last.time === k) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else out.push({ ...b, time: k });
  }
  return out;
}
var num = (s) => {
  const v = Number(s);
  return Number.isFinite(v) ? v : NaN;
};
function parseOut(text, symbol) {
  const parts = text.split("#");
  const lastCandle = num(parts[1]);
  const trend = Math.sign(num(parts[2])) || 0;
  const st = (parts[3] || "").split(",");
  const flags = st[6] || "";
  const dir = Math.sign(num(st[1])) || 0;
  const zone = (a, b, ready, pd) => {
    const x = num(a), y = num(b);
    return Number.isFinite(x) && Number.isFinite(y) ? { top: Math.max(x, y), bottom: Math.min(x, y), modelReady: ready, pd } : null;
  };
  const armed = st[0] === "1";
  const signals = [];
  for (const raw of parts.slice(4)) {
    const f = raw.split("|");
    if (f.length < 10) continue;
    const time = num(f[0]);
    const d = num(f[1]) >= 0 ? 1 : -1;
    const level = num(f[2]) === 2 ? 2 : 1;
    const bosTime = num(f[6]);
    const fl = f[7] || "";
    const zoneOk = level === 1 ? fl[0] === "1" : fl[1] === "1";
    const liqOk = level === 1 ? fl[2] === "1" : fl[3] === "1";
    const ev = (f[10] || "").split(";").map((x) => x.split(",").map(Number)).filter((x) => x.length === 3 && x[1] === d && x[2] <= time);
    const models = [];
    if (zoneOk) {
      const z = ev.filter((x) => ZONE_SLOTS[level].includes(x[0])).pop();
      if (z) models.push(MODEL_NAMES[z[0]]);
    }
    if (liqOk) {
      for (const x of ev) if (LIQ_SLOTS[level].includes(x[0]) && x[2] >= bosTime && !models.includes(MODEL_NAMES[x[0]])) models.push(MODEL_NAMES[x[0]]);
    }
    const zt = num(f[8]), zb = num(f[9]);
    signals.push({ pd: num(f[11]), time, dir: d, level, price: num(f[3]), stop: num(f[4]), target: num(f[5]), zoneTop: Math.max(zt, zb), zoneBottom: Math.min(zt, zb), bosTime, models });
  }
  return {
    symbol,
    lastCandle,
    trend,
    shift: st[9] === "1",
    armed,
    dir: armed ? dir : 0,
    level1: armed ? zone(st[2], st[3], flags[0] === "1" || flags[2] === "1", num(st[7])) : null,
    level2: armed ? zone(st[4], st[5], flags[1] === "1" || flags[3] === "1", num(st[8])) : null,
    level1Done: flags[4] === "1",
    htfWait: flags[6] === "1",
    inTrade: flags[7] === "1",
    signals
  };
}
function readState(model, symbol) {
  const label = [...model.labels || []].reverse().find((l) => l?.text?.startsWith("PPFXOUT#"));
  return label ? parseOut(label.text, symbol) : null;
}
var chain = Promise.resolve();
var currentBar = (now = Date.now()) => Math.floor(now / H1) * H1;
function scanInHourWorker(symbol, bar) {
  return doScan(sbtTicker(symbol), bar, runScriptInProcess);
}
async function doScan(symbol, bar, execute = runScript) {
  const result = await evaluateH1(symbol, bar, Infinity, execute);
  if (result.ok === false) return result;
  const { model, h1, digits, source, guarded, ms } = result;
  const label = [...model.labels || []].reverse().find((l) => typeof l?.text === "string" && l.text.startsWith("PPFXOUT#"));
  if (!label) return { ok: false, symbol, error: "The strategy produced no result on this pair.", code: "run_failed" };
  const parsed = parseOut(label.text, symbol);
  const gap = bar - H1 - parsed.lastCandle;
  const stale = gap > 0;
  const lastBar = h1[h1.length - 1];
  const byTime = new Map(h1.map((b) => [b.time, b]));
  const pip = digits >= 4 ? Math.pow(10, -(digits - 1)) : digits === 3 ? 0.01 : digits === 2 ? 0.1 : 1;
  for (const sg of parsed.signals) {
    const c = byTime.get(sg.time);
    if (!c) continue;
    sg.candleHigh = c.high;
    sg.candleLow = c.low;
    const depth = sg.dir > 0 ? sg.zoneTop - c.low : c.high - sg.zoneBottom;
    sg.depthPips = Math.round(depth / pip * 10) / 10;
  }
  console.log(`[SBT] ${symbol} scan done in ${ms} ms`);
  const context = stale ? {} : await result.context().catch(() => ({}));
  const lastBuy = parsed.signals.find((s) => s.time === parsed.lastCandle && s.dir === 1 && s.level === 1);
  const first = lastBuy?.zoneBottom ?? parsed.level1?.bottom;
  let suppressLong = false;
  if (parsed.trend === 1 && parsed.level2 && first) for (const b of h1.slice().reverse()) {
    if (lastBuy && b.time < lastBuy.bosTime) break;
    if (b.low <= parsed.level2.top && b.high >= parsed.level2.bottom) {
      suppressLong = true;
      break;
    }
    if (b.low > (lastBuy?.zoneTop ?? parsed.level1?.top ?? first)) break;
  }
  return { ok: true, ...parsed, context, barData: lastBar, digits, suppressLong, pip, lastClose: lastBar?.close, lastHigh: lastBar?.high, lastLow: lastBar?.low, bar, bars: h1.length, ms, source, guarded, stale };
}
function scannerInputs() {
  return { trOn: true };
}
async function evaluateH1(symbol, bar, deadline = Infinity, execute = runScript) {
  const t0 = Date.now();
  const e = CATALOG.find((c) => c.ticker === symbol) ?? (symbol === "XPTUSD" || symbol === "XPDUSD" ? { ticker: symbol, market: "metals", name: symbol, pricePrecision: 2 } : void 0);
  if (!e) return { ok: false, symbol, error: "This pair is not available on the chart feed.", code: "unknown_symbol" };
  const script = await loadScript();
  if (!script) return { ok: false, symbol, error: "The strategy is not loaded on the server yet.", code: "not_configured" };
  let h1 = [], d1 = [], w1 = [], mn = [];
  try {
    const session = BROKER_SESSION.has(String(e.market));
    [h1, d1, w1, mn] = await Promise.all([
      loadSbtBars(symbol, "h1", bar, session ? Math.max(H1_BARS, SESSION_H1) : H1_BARS),
      loadSbtBars(symbol, "d1", bar, 600).catch(() => []),
      loadSbtBars(symbol, "w1", bar, 300).catch(() => []),
      loadSbtBars(symbol, "mn1", bar, 120).catch(() => [])
    ]);
  } catch (err) {
    return { ok: false, symbol, error: `No price data: ${err?.message || err}`, code: "no_data" };
  }
  console.log(`[SBT] ${symbol} data ready in ${Date.now() - t0} ms \xB7 h1 ${h1.length} d1 ${d1.length} w1 ${w1.length} mn ${mn.length}`);
  h1 = h1.filter((b) => b.time + H1 <= bar);
  if (h1.length < 300 || bar - h1[h1.length - 1].time > 4 * 24 * H1 || Number.isFinite(deadline) && (h1.at(-1)?.time !== bar - H1 || Date.now() >= deadline)) {
    return { ok: false, symbol, error: "The required broker H1 history is unavailable or expired.", code: "no_data" };
  }
  let h4 = aggregateH4(h1);
  if (BROKER_SESSION.has(String(e.market)) && h1.length > 500) {
    h4 = sessionAggregate(h1, "h4");
    d1 = joinHistory(d1, sessionAggregate(h1, "d1"));
    w1 = joinHistory(w1, sessionAggregate(h1, "w1"));
  }
  h1 = h1.slice(-H1_BARS);
  const digits = e.pricePrecision ?? 5;
  const market = { symbol, timeframe: "60", symbolInfo: { ticker: symbol, description: e.name || symbol, type: e.market || "forex", currency: e.market === "crypto" ? "USDT" : "USD", mintick: Number((10 ** -digits).toFixed(digits)), pricescale: 10 ** digits, minmov: 1 } };
  const byTf = { h1, h4, d1, w1, mn1: mn };
  const series = {};
  for (const [ptf, tf] of Object.entries(PINE_TF)) if (byTf[tf]?.length) series[seriesKey(symbol, ptf)] = byTf[tf];
  const run = async (source, bars = h1, timeframe = "60") => {
    for (let round = 0; round < 4; round++) {
      const out2 = await execute({ source, market: { ...market, timeframe }, bars, series, inputs: scannerInputs() });
      if (!out2.ok || !out2.need?.length) return out2;
      for (const n of out2.need) {
        const tf = PINE_TF[String(n.timeframe).toUpperCase()];
        const sameSymbol = String(n.symbol).toUpperCase().replace(/^[A-Z_]+:/, "") === symbol;
        series[seriesKey(n.symbol, n.timeframe)] = sameSymbol && tf ? byTf[tf] || [] : [];
      }
    }
    return { ok: false, error: "The indicator could not resolve its higher-timeframe data.", ms: 0 };
  };
  let out = await run(script.src);
  let guarded = false;
  if (!out.ok && /out of bounds/i.test(out.error || "") && script.guarded) {
    out = await run(script.guarded);
    guarded = out.ok;
  }
  if (!out.ok || !out.model || out.need?.length) return { ok: false, symbol, error: "The strategy did not finish on this pair.", code: "run_failed" };
  async function context() {
    const frames2 = {};
    const session = BROKER_SESSION.has(String(e.market));
    for (const [name, tf, history, unit] of [["H4", "240", h4, "h4"], ["Daily", "D", d1, "d1"], ["Weekly", "W", w1, "w1"]]) {
      const boundary = session ? sessionAggregate([{ time: bar, open: 1, high: 1, low: 1, close: 1, volume: 0 }], unit)[0].time : unit === "w1" ? Math.floor((bar + 72 * H1) / (168 * H1)) * 168 * H1 - 72 * H1 : Math.floor(bar / ((unit === "h4" ? 4 : 24) * H1)) * (unit === "h4" ? 4 : 24) * H1;
      const bars = history.filter((v) => v.time < boundary).slice(-600);
      if (bars.length < 20) continue;
      const result = await run(script.src, bars, tf);
      if (!result.ok || !result.model || result.need?.length) continue;
      const state2 = readState(result.model, symbol);
      if (!state2 || state2.lastCandle !== bars.at(-1)?.time) continue;
      const close = bars.at(-1).close, previousClose = bars.at(-2).close;
      const beyond = (z, v) => z && (state2.trend < 0 ? v > z.top : v < z.bottom);
      frames2[name] = {
        time: state2.lastCandle,
        dir: state2.trend,
        close,
        previousClose,
        level1: beyond(state2.level1, close) ? null : state2.level1,
        level2: beyond(state2.level2, close) && beyond(state2.level2, previousClose) ? null : state2.level2,
        shift: state2.shift
      };
    }
    return frames2;
  }
  return { ok: true, context, model: out.model, h1, digits, source: script.source, guarded, ms: Date.now() - t0 };
}

// server/sbt/hourWorker.ts
process.once("message", async ({ symbol, bar, version }) => {
  try {
    if (typeof symbol !== "string" || bar !== currentBar()) {
      process.exit(1);
    }
    if ((await sbtStatus()).version !== version) {
      process.send?.({ ok: false, symbol, code: "not_configured", error: "Waiting for matching strategy" }, () => process.exit(0));
      return;
    }
    const result = await scanInHourWorker(symbol, bar);
    process.send?.(result, () => process.exit(0));
  } catch {
    process.exit(1);
  }
});
