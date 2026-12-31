import { calm } from './util/calm.js';
import type { Express } from "express";
import { computeGexGently, mergeGex, readout, getRate, setRate, type Contract, type GexResult } from "./gexEngine.js";
import { fredSeries } from "./fundamentalLiveFeed.js";
import { safeReadJsonFile, safeWriteJsonFile } from "./dataPath.js";
import { defineJob, trackJob } from "./jobsRegistry.js";
import { recordSnapshot, snapshotsFor, backtest } from "./gexSnapshots.js";
import { EventEmitter } from "node:events";
import { totalmem } from "node:os";

/* Live GEX data, all free and keyless:
   - Nasdaq.com option chain: US ETFs and stocks, every US option exchange combined, about 15 minutes delayed.
   - Yahoo Finance option chain: the real index options (SPX, NDX, RUT) that professionals watch, also delayed.
   Nothing is simulated. When a source cannot be reached the API says so (or shows the last real reading marked stale). */

type Provider = "nasdaq" | "yahoo" | "cboe";
export interface SymbolDef {
  sym: string; name: string; group: "Indices" | "Gold & Silver" | "Forex" | "Commodities" | "Crypto" | "ETFs" | "Bonds & Rates" | "Global & India" | "Sectors" | "Stocks"; note: string;
  /** primary source and the symbol to ask it for */ src: Provider; q: string; cls?: "etf" | "stocks";
  /** same market through another chain, used when the primary source is unreachable */ fallback?: string;
  /** live price symbol in the app feed that the levels convert to (ETF -> index / spot metal); absent when levels are already in market units */ feed?: string;
  /** several chains merged into one picture (base is the first) */ parts?: string[];
  /** true when the chain is in the same units as the feed (real index options) */ native?: boolean;
  /** the ETF moves opposite to the market it is converted to (FXY vs USDJPY): levels convert as 1/price and mirror */ inverse?: boolean;
  /** Cboe delayed-quotes symbol for the same index, tried when Yahoo does not answer */ cboe?: string;
}
export const SYMBOLS: SymbolDef[] = [
  { sym: "SPX", name: "S&P 500 (SPX)", group: "Indices", src: "yahoo", q: "^SPX", cboe: "_SPX", fallback: "SPY", feed: "SPX", native: true, note: "The real SPX index options, the benchmark market. Levels are in index points." },
  { sym: "NDX", name: "Nasdaq-100 (NDX)", group: "Indices", src: "yahoo", q: "^NDX", cboe: "_NDX", fallback: "QQQ", feed: "NDX", native: true, note: "The real NDX index options. Levels are in index points (NAS100 / US100 on most brokers)." },
  { sym: "RUT", name: "Russell 2000 (RUT)", group: "Indices", src: "yahoo", q: "^RUT", cboe: "_RUT", fallback: "IWM", feed: "RUT", native: true, note: "Small caps, real index options." },
  { sym: "GOLD", name: "Gold XAUUSD · all gold ETFs", group: "Gold & Silver", src: "nasdaq", q: "GLD", cls: "etf", parts: ["GLD", "IAU"], feed: "XAUUSD", note: "GLD and IAU options combined, converted to XAUUSD with the live gold price. The broadest free view of gold options positioning." },
  { sym: "GCF", name: "Gold XAUUSD · COMEX GC futures options (view A)", group: "Gold & Silver", src: "yahoo", q: "GC=F", feed: "XAUUSD", note: "Options on COMEX gold futures (100 oz per contract), the source gold desks watch. Levels are in futures terms and are converted to XAUUSD by the live basis (futures minus spot); the conversion is an approximation, not exact spot-dealer positioning. Free delayed Yahoo data: coverage can be thin." },
  { sym: "GLD", name: "Gold XAUUSD · GLD", group: "Gold & Silver", src: "nasdaq", q: "GLD", cls: "etf", feed: "XAUUSD", note: "The largest gold ETF options market, converted to XAUUSD." },
  { sym: "IAU", name: "Gold XAUUSD · IAU", group: "Gold & Silver", src: "nasdaq", q: "IAU", cls: "etf", feed: "XAUUSD", note: "Second gold ETF, converted to XAUUSD." },
  { sym: "SLV", name: "Silver XAGUSD · SLV", group: "Gold & Silver", src: "nasdaq", q: "SLV", cls: "etf", feed: "XAGUSD", note: "Silver ETF options, converted to XAGUSD." },
  { sym: "SPY", name: "S&P 500 · SPY", group: "ETFs", src: "nasdaq", q: "SPY", cls: "etf", feed: "SPX", note: "Most liquid ETF options; converted to S&P 500 index points." },
  { sym: "QQQ", name: "NASDAQ-100 · QQQ", group: "ETFs", src: "nasdaq", q: "QQQ", cls: "etf", feed: "NDX", note: "Converted to NASDAQ-100 index points." },
  { sym: "IWM", name: "Russell 2000 · IWM", group: "ETFs", src: "nasdaq", q: "IWM", cls: "etf", feed: "RUT", note: "Small caps, converted to Russell 2000 index points." },
  { sym: "TLT", name: "20Y Treasury bonds · TLT", group: "Bonds & Rates", src: "nasdaq", q: "TLT", cls: "etf", note: "Rates / bond-market positioning." },
  { sym: "FXE", name: "EUR/USD · via FXE", group: "Forex", src: "nasdaq", q: "FXE", cls: "etf", feed: "EURUSD", note: "Euro currency ETF options, converted to EURUSD. Thinner than index options: check the contract count." },
  { sym: "FXB", name: "GBP/USD · via FXB", group: "Forex", src: "nasdaq", q: "FXB", cls: "etf", feed: "GBPUSD", note: "British pound ETF options, converted to GBPUSD. Thin market." },
  { sym: "FXA", name: "AUD/USD · via FXA", group: "Forex", src: "nasdaq", q: "FXA", cls: "etf", feed: "AUDUSD", note: "Australian dollar ETF options, converted to AUDUSD. Thin market." },
  { sym: "FXY", name: "USD/JPY · via FXY", group: "Forex", src: "nasdaq", q: "FXY", cls: "etf", feed: "USDJPY", inverse: true, note: "Japanese yen ETF options. The yen ETF rises when USDJPY falls, so levels are converted and mirrored: a call wall above the ETF price sits BELOW USDJPY." },
  { sym: "FXC", name: "USD/CAD · via FXC", group: "Forex", src: "nasdaq", q: "FXC", cls: "etf", feed: "USDCAD", inverse: true, note: "Canadian dollar ETF options, converted and mirrored to USDCAD (the ETF moves opposite to the pair). Thin market." },
  { sym: "FXF", name: "USD/CHF · via FXF", group: "Forex", src: "nasdaq", q: "FXF", cls: "etf", feed: "USDCHF", inverse: true, note: "Swiss franc ETF options, converted and mirrored to USDCHF. Very thin market." },
  { sym: "UUP", name: "Dollar Index DXY · via UUP", group: "Forex", src: "nasdaq", q: "UUP", cls: "etf", feed: "DXY", note: "Dollar-index ETF options converted to DXY; thin, treat with care." },
  { sym: "USO", name: "WTI Oil · via USO", group: "Commodities", src: "nasdaq", q: "USO", cls: "etf", feed: "USOIL", note: "Oil ETF options, converted to WTI crude (USOIL)." },
  { sym: "UNG", name: "Natural Gas · via UNG", group: "Commodities", src: "nasdaq", q: "UNG", cls: "etf", feed: "NATGAS", note: "Natural-gas ETF options, converted to NATGAS." },
  { sym: "CPER", name: "Copper · via CPER", group: "Commodities", src: "nasdaq", q: "CPER", cls: "etf", feed: "COPPER", note: "Copper ETF options (thin), converted to COPPER." },
  { sym: "GDX", name: "Gold miners · GDX", group: "Gold & Silver", src: "nasdaq", q: "GDX", cls: "etf", note: "Gold-mining stocks: shows how options traders are positioned on the gold trade's leverage." },
  { sym: "IBIT", name: "Bitcoin BTC · via IBIT", group: "Crypto", src: "nasdaq", q: "IBIT", cls: "etf", feed: "BTCUSD", note: "The largest spot-Bitcoin ETF options, converted to BTCUSD." },
  { sym: "ETHA", name: "Ethereum ETH · via ETHA", group: "Crypto", src: "nasdaq", q: "ETHA", cls: "etf", feed: "ETHUSD", note: "Spot-Ether ETF options, converted to ETHUSD." },
  { sym: "MSTR", name: "Strategy (MSTR)", group: "Crypto", src: "nasdaq", q: "MSTR", cls: "stocks", note: "The listed Bitcoin proxy; options positioning often leads bitcoin swings." },
  { sym: "COIN", name: "Coinbase", group: "Crypto", src: "nasdaq", q: "COIN", cls: "stocks", note: "Crypto-exchange stock options." },
  { sym: "XLF", name: "Financials · XLF", group: "Sectors", src: "nasdaq", q: "XLF", cls: "etf", note: "US banks and insurers." },
  { sym: "XLK", name: "Technology · XLK", group: "Sectors", src: "nasdaq", q: "XLK", cls: "etf", note: "US technology sector." },
  { sym: "XLE", name: "Energy · XLE", group: "Sectors", src: "nasdaq", q: "XLE", cls: "etf", note: "US energy producers; moves with oil." },
  { sym: "SMH", name: "Semiconductors · SMH", group: "Sectors", src: "nasdaq", q: "SMH", cls: "etf", note: "Chip stocks, the engine of the Nasdaq." },
  { sym: "DIA", name: "Dow 30 (US30) · DIA", group: "Indices", src: "nasdaq", q: "DIA", cls: "etf", feed: "US30", note: "Dow Jones options, converted to US30 index points." },
  { sym: "IEF", name: "7-10Y Treasuries · IEF", group: "Bonds & Rates", src: "nasdaq", q: "IEF", cls: "etf", note: "Medium-term US bonds: how options traders position on interest rates." },
  { sym: "SHY", name: "1-3Y Treasuries · SHY", group: "Bonds & Rates", src: "nasdaq", q: "SHY", cls: "etf", note: "Short-term US bonds: reacts to Fed rate expectations." },
  { sym: "HYG", name: "High-yield credit · HYG", group: "Bonds & Rates", src: "nasdaq", q: "HYG", cls: "etf", note: "Risky corporate bonds: a stress gauge for the whole market." },
  { sym: "BITO", name: "Bitcoin futures · BITO", group: "Crypto", src: "nasdaq", q: "BITO", cls: "etf", feed: "BTCUSD", note: "Bitcoin futures ETF options, converted to BTCUSD." },
  { sym: "FBTC", name: "Bitcoin · via FBTC", group: "Crypto", src: "nasdaq", q: "FBTC", cls: "etf", feed: "BTCUSD", note: "Fidelity spot-Bitcoin ETF options, converted to BTCUSD." },
  { sym: "SIL", name: "Silver miners · SIL", group: "Gold & Silver", src: "nasdaq", q: "SIL", cls: "etf", note: "Silver-mining stocks: shows how options traders are positioned on the silver trade." },
  { sym: "GDXJ", name: "Junior gold miners · GDXJ", group: "Gold & Silver", src: "nasdaq", q: "GDXJ", cls: "etf", note: "Smaller gold miners: the high-risk end of the gold trade." },
  { sym: "PPLT", name: "Platinum · PPLT", group: "Commodities", src: "nasdaq", q: "PPLT", cls: "etf", note: "Platinum ETF options (thin). Levels are in ETF dollars." },
  { sym: "BNO", name: "Brent oil · BNO", group: "Commodities", src: "nasdaq", q: "BNO", cls: "etf", note: "Brent crude ETF options (thin). Levels are in ETF dollars." },
  { sym: "XOP", name: "Oil producers · XOP", group: "Commodities", src: "nasdaq", q: "XOP", cls: "etf", note: "Oil & gas producer stocks: positioning on the energy trade." },
  { sym: "CORN", name: "Corn · CORN", group: "Commodities", src: "nasdaq", q: "CORN", cls: "etf", note: "Corn futures ETF options (thin)." },
  { sym: "WEAT", name: "Wheat · WEAT", group: "Commodities", src: "nasdaq", q: "WEAT", cls: "etf", note: "Wheat futures ETF options (thin)." },
  { sym: "INDA", name: "India · INDA", group: "Global & India", src: "nasdaq", q: "INDA", cls: "etf", note: "iShares MSCI India: how US options traders are positioned on Indian stocks (Nifty-style exposure, in US dollars)." },
  { sym: "EEM", name: "Emerging markets · EEM", group: "Global & India", src: "nasdaq", q: "EEM", cls: "etf", note: "Emerging markets (China, India, Taiwan, Brazil...)." },
  { sym: "FXI", name: "China large caps · FXI", group: "Global & India", src: "nasdaq", q: "FXI", cls: "etf", note: "Chinese large-cap stocks." },
  { sym: "EFA", name: "Europe, Japan, Australia · EFA", group: "Global & India", src: "nasdaq", q: "EFA", cls: "etf", note: "Developed markets outside the US." },
  { sym: "EWJ", name: "Japan · EWJ", group: "Global & India", src: "nasdaq", q: "EWJ", cls: "etf", note: "Japanese stocks (Nikkei-style exposure)." },
  { sym: "EWZ", name: "Brazil · EWZ", group: "Global & India", src: "nasdaq", q: "EWZ", cls: "etf", note: "Brazilian stocks." },
  { sym: "XLV", name: "Health care · XLV", group: "Sectors", src: "nasdaq", q: "XLV", cls: "etf", note: "US health-care sector." },
  { sym: "XLY", name: "Consumer discretionary · XLY", group: "Sectors", src: "nasdaq", q: "XLY", cls: "etf", note: "Amazon, Tesla and other consumer-spending stocks." },
  { sym: "XLI", name: "Industrials · XLI", group: "Sectors", src: "nasdaq", q: "XLI", cls: "etf", note: "US industrial companies." },
  { sym: "KRE", name: "Regional banks · KRE", group: "Sectors", src: "nasdaq", q: "KRE", cls: "etf", note: "Smaller US banks: sensitive to rates and credit stress." },
  { sym: "XBI", name: "Biotech · XBI", group: "Sectors", src: "nasdaq", q: "XBI", cls: "etf", note: "US biotechnology stocks." },
  { sym: "ARKK", name: "Innovation · ARKK", group: "Sectors", src: "nasdaq", q: "ARKK", cls: "etf", note: "High-growth technology stocks." },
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
  { sym: "AAPL", name: "Apple", group: "Stocks", src: "nasdaq", q: "AAPL", cls: "stocks", note: "Mega-cap." },
];
export const GOLD_VIEWS = ["GCF", "GLD", "IAU", "GOLD"]; // A: COMEX futures options, B: ETFs, C: broker XAUUSD (conversion)
const ETF_SET = new Set(["SPY", "QQQ", "IWM", "DIA", "TLT", "UUP", "USO", "UNG", "CPER", "GLD", "IAU", "SLV", "GDX", "GDXJ", "XLF", "XLE", "XLK", "XLV", "XLY", "XLP", "XLU", "SMH", "TQQQ", "SQQQ", "FXE", "FXB", "FXA", "FXY", "FXC", "FXF", "IBIT", "ETHA", "BITO", "ARKK", "EEM", "EFA", "HYG", "VXX", "SOXL"]);
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const NASDAQ_HEAD = { "User-Agent": UA, Accept: "application/json, text/plain, */*", Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" };
const MONTHS: Record<string, number> = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
const DAY = 86400_000; const WINDOW_DAYS = 45;

const num = (v: unknown): number | undefined => { if (v === null || v === undefined) return undefined; if (typeof v === "number") return Number.isFinite(v) ? v : undefined; const s = String(v).replace(/[$,\s]/g, ""); if (!s || s === "--" || s === "N/A") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };

/** 16:00 New York time on a calendar date, as a UTC timestamp (handles daylight saving). */
export function closeOf(y: number, m: number, d: number): number {
  const guess = Date.UTC(y, m, d, 21, 0, 0); const known = closes.get(guess); if (known !== undefined) return known;
  const tz = NY_ZONE.formatToParts(new Date(guess)).find((p) => p.type === "timeZoneName")?.value || "EST";
  const at = tz === "EDT" ? Date.UTC(y, m, d, 20, 0, 0) : guess; if (closes.size > 2000) closes.clear(); closes.set(guess, at); return at;
}
/** An option list has up to 30,000 contracts but only a few dozen dates. Working each date out once matters: building a new time formatter for
 *  every contract stopped the whole live server for 46 seconds at a time. */
const closes = new Map<number, number>();
const NY_ZONE = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false, timeZoneName: "short" });
const NY_CLOCK = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false });

/** US cash session: weekdays 09:30-16:00 New York. Used to choose how often to refresh. */
export function usMarketOpen(now = Date.now()): boolean {
  const p = NY_CLOCK.formatToParts(new Date(now));
  const g = (t: string) => p.find((x) => x.type === t)?.value || ""; const wd = g("weekday"); const mins = (Number(g("hour")) % 24) * 60 + Number(g("minute"));
  return !["Sat", "Sun"].includes(wd) && mins >= 9 * 60 + 30 && mins < 16 * 60;
}

/** Nasdaq's grouped table (a header row per expiry, then one row per strike with call and put columns) into contracts. */
export function parseChain(rows: any[]): Contract[] {
  const out: Contract[] = []; let exp = 0;
  for (const r of rows || []) {
    const g = typeof r?.expirygroup === "string" ? r.expirygroup.trim() : "";
    if (g) { const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(g); if (m && MONTHS[m[1].toLowerCase()] !== undefined) exp = closeOf(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2])); continue; }
    const strike = num(r?.strike); if (!exp || !strike) continue;
    const co = num(r.c_Openinterest), po = num(r.p_Openinterest);
    if (co) out.push({ exp, strike, type: "C", oi: co, bid: num(r.c_Bid), ask: num(r.c_Ask), last: num(r.c_Last), volume: num(r.c_Volume) });
    if (po) out.push({ exp, strike, type: "P", oi: po, bid: num(r.p_Bid), ask: num(r.p_Ask), last: num(r.p_Last), volume: num(r.p_Volume) });
  }
  return out;
}
/** Yahoo's option list (one object per contract) into contracts; expiry is the listed date at 16:00 New York. */
export function parseYahoo(list: any[], type: "C" | "P"): Contract[] {
  const out: Contract[] = [];
  for (const o of list || []) {
    const strike = num(o?.strike), oi = num(o?.openInterest), e = num(o?.expiration); if (!strike || !oi || !e) continue;
    const d = new Date(e * 1000); out.push({ exp: closeOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), strike, type, oi, bid: num(o.bid), ask: num(o.ask), last: num(o.lastPrice), volume: num(o.volume) });
  }
  return out;
}

/** Cboe's delayed option list: one object per contract, the symbol carries root, expiry (YYMMDD), call/put and strike x 1000. */
export function parseCboe(list: any[]): Contract[] {
  const out: Contract[] = [];
  for (const o of list || []) {
    const m = /^[A-Z]+W?\d?(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/.exec(String(o?.option || "")); if (!m) continue;
    const oi = num(o.open_interest), strike = Number(m[5]) / 1000; if (!oi || !strike) continue;
    out.push({ exp: closeOf(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3])), strike, type: m[4] as "C" | "P", oi, bid: num(o.bid), ask: num(o.ask), last: num(o.last_trade_price), volume: num(o.volume) });
  }
  return out;
}
async function getJson(url: string, headers: Record<string, string>, ms = 25_000): Promise<any> {
  let last: unknown;
  for (let k = 0; k < 2; k++) { // one quiet retry: these free endpoints drop a connection now and then
    try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(ms) }); if (!r.ok) { if (r.status >= 500 && k === 0) { await new Promise((x) => setTimeout(x, 700)); continue; } throw new Error(`${new URL(url).hostname} answered ${r.status}`); } return await r.json(); }
    catch (e: any) { last = e; if (k === 1 || /answered 4\d\d/.test(String(e?.message))) break; await new Promise((x) => setTimeout(x, 700)); }
  }
  throw last instanceof Error ? last : new Error("request failed");
}
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/* ---------- Nasdaq ---------- */
async function nasdaqQuote(sym: string, cls: string): Promise<{ price: number; at: string; open: boolean } | null> {
  try {
    const j = await getJson(`https://api.nasdaq.com/api/quote/${sym}/info?assetclass=${cls}`, NASDAQ_HEAD, 15_000); const p = j?.data?.primaryData; const price = num(p?.lastSalePrice);
    if (!price) return null; const st = String(j?.data?.marketStatus || ""); return { price, at: String(p?.lastTradeTimestamp || ""), open: /open/i.test(st) && !/closed/i.test(st) };
  } catch { return null; }
}
async function nasdaqChain(sym: string, cls: "etf" | "stocks", now: number): Promise<{ spot: number; at: string; open: boolean; contracts: Contract[] }> {
  let q = await nasdaqQuote(sym, cls);
  if (!q) { const alt = cls === "etf" ? "stocks" : "etf"; const q2 = await nasdaqQuote(sym, alt); if (q2) { q = q2; cls = alt; } } // some funds are filed under the other asset class
  if (!q) throw new Error("Could not read the latest price from the options source");
  const from = isoDay(now - DAY), to = isoDay(now + WINDOW_DAYS * DAY); const rows: any[] = [];
  const url = (off: number) => `https://api.nasdaq.com/api/quote/${sym}/option-chain?assetclass=${cls}&limit=1500&offset=${off}&fromdate=${from}&todate=${to}&callput=callput&money=all&type=all`;
  const first = await getJson(url(0), NASDAQ_HEAD); rows.push(...(first?.data?.table?.rows || []));
  const total = Number(first?.data?.totalRecord) || 0; const offs: number[] = []; for (let o = 1500; o < Math.min(total, 6000); o += 1500) offs.push(o);
  const rest = await Promise.all(offs.map((o) => getJson(url(o), NASDAQ_HEAD).catch(() => null))); for (const j of rest) rows.push(...(j?.data?.table?.rows || []));
  return { spot: q.price, at: q.at, open: q.open, contracts: parseChain(rows) };
}

/* ---------- Yahoo (cookie + crumb, reused until it expires) ---------- */
let yahoo: { cookie: string; crumb: string; at: number } | null = null;
async function yahooAuth(force = false): Promise<{ cookie: string; crumb: string }> {
  if (yahoo && !force && Date.now() - yahoo.at < 25 * 60_000) return yahoo;
  const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(12_000) });
  const raw = (r.headers as any).getSetCookie?.() as string[] | undefined; const cookie = (raw && raw.length ? raw : [r.headers.get("set-cookie") || ""]).map((c) => c.split(";")[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error("Yahoo did not hand out a session");
  const c = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, signal: AbortSignal.timeout(12_000) });
  const crumb = (await c.text()).trim(); if (!c.ok || !crumb || crumb.length > 40 || /</.test(crumb)) throw new Error(`Yahoo crumb refused (${c.status})`);
  yahoo = { cookie, crumb, at: Date.now() }; return yahoo;
}
async function yahooJson(sym: string, date?: number, retry = true): Promise<any> {
  const a = await yahooAuth();
  const r = await fetch(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(sym)}?crumb=${encodeURIComponent(a.crumb)}${date ? `&date=${date}` : ""}`, { headers: { "User-Agent": UA, Accept: "application/json", Cookie: a.cookie }, signal: AbortSignal.timeout(20_000) });
  if ((r.status === 401 || r.status === 403 || r.status === 429) && retry) { await yahooAuth(true); return yahooJson(sym, date, false); }
  if (!r.ok) throw new Error(`Yahoo answered ${r.status}`);
  const res = (await r.json())?.optionChain?.result?.[0]; if (!res) throw new Error("Yahoo returned no chain");
  return res;
}
async function yahooChain(sym: string, now: number): Promise<{ spot: number; at: string; open: boolean; contracts: Contract[] }> {
  const first = await yahooJson(sym); const spot = num(first?.quote?.regularMarketPrice); if (!spot) throw new Error("Yahoo has no price for this symbol");
  const stamps: number[] = (first.expirationDates || []).filter((e: number) => e * 1000 >= now - DAY && e * 1000 <= now + WINDOW_DAYS * DAY).slice(0, 22);
  const contracts: Contract[] = []; const take = (res: any) => { const o = res?.options?.[0]; if (o) contracts.push(...parseYahoo(o.calls, "C"), ...parseYahoo(o.puts, "P")); };
  take(first); const firstStamp = first.options?.[0]?.expirationDate;
  const todo = stamps.filter((s) => s !== firstStamp); let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (i < todo.length) { const s = todo[i++]; try { take(await yahooJson(sym, s)); } catch { /* one missing expiry must not lose the rest */ } } }));
  const t = num(first?.quote?.regularMarketTime); const state = String(first?.quote?.marketState || "");
  return { spot, at: t ? new Date(t * 1000).toISOString() : "", open: state === "REGULAR", contracts };
}

async function cboeChain(sym: string, now: number): Promise<{ spot: number; at: string; open: boolean; contracts: Contract[] }> {
  const j = await getJson(`https://cdn.cboe.com/api/global/delayed_quotes/options/${sym}.json`, { "User-Agent": UA, Accept: "application/json", Origin: "https://www.cboe.com", Referer: "https://www.cboe.com/" }, 50_000);
  const spot = num(j?.data?.current_price); if (!spot) throw new Error("Cboe has no price for this index");
  const horizon = now + WINDOW_DAYS * DAY; const contracts = parseCboe(j?.data?.options).filter((c) => c.exp >= now - DAY && c.exp <= horizon);
  return { spot, at: String(j?.data?.last_trade_time || j?.timestamp || ""), open: usMarketOpen(now), contracts };
}

/** Daily record of net gamma per symbol, kept on disk, so today's reading can be put in context. */
export interface GexHistorySummary { days: number; percentile: number | null; netMin: number; netMax: number; series: { d: string; net: number; spot: number }[] }
const HIST_FILE = "gex_history.json";
function recordHistory(sym: string, net: number, spot: number, now: number): GexHistorySummary {
  const all = safeReadJsonFile<Record<string, { d: string; net: number; spot: number }[]>>(HIST_FILE, {});
  const arr = all[sym] || []; const d = new Date(now).toISOString().slice(0, 10);
  const last = arr[arr.length - 1];
  if (last && last.d === d) { last.net = net; last.spot = spot; } else arr.push({ d, net, spot });
  all[sym] = arr.slice(-400);
  try { safeWriteJsonFile(HIST_FILE, all); } catch { /* history is a bonus, never fatal */ }
  const nets = all[sym].map((x) => x.net);
  const percentile = nets.length >= 5 ? (nets.filter((x) => x <= net).length / nets.length) * 100 : null;
  return { days: nets.length, percentile, netMin: Math.min(...nets), netMax: Math.max(...nets), series: all[sym].slice(-60) };
}
let lastHistWrite = new Map<string, number>();

export type DataStatus = "DELAYED" | "MARKET CLOSED" | "STALE" | "PROXY DATA";
export interface GexPayload {
  ok: true; /** honest freshness label: this free source is ~15 min delayed, never real time */ dataStatus?: DataStatus; /** when each input was produced */ stamps?: { underlying: string; chain: number; openInterest: string; calculated: number };
  symbol: string; name: string; note: string; group: string; spot: number; spotAt: string; marketOpen: boolean; source: string; model: string; fetchedAt: number; stale?: boolean; usedFallback?: string; sourceNote?: string;
  /** feed symbol the levels convert to (null when the chain is already in market units) */ history?: GexHistorySummary; convert: { to: string; inverse?: boolean } | null; parts?: { sym: string; spot: number }[]; result: GexResult; read: ReturnType<typeof readout>;
}

async function chainFor(src: Provider, q: string, cls: "etf" | "stocks", now: number) { return src === "yahoo" ? yahooChain(q, now) : src === "cboe" ? cboeChain(q, now) : nasdaqChain(q, cls, now); }
const clsOf = (s: string): "etf" | "stocks" => (ETF_SET.has(s) ? "etf" : "stocks");

async function one(src: Provider, q: string, cls: "etf" | "stocks", now: number): Promise<{ res: GexResult; spot: number; at: string; open: boolean }> {
  const c = await chainFor(src, q, cls, now); if (c.contracts.length < 20) throw new Error("The options source returned too few contracts");
  await new Promise((next) => setImmediate(next)); // let waiting visitors through between reading the list and the calculation
  const res = await computeGexGently(c.contracts, c.spot, now); if (res.used < 10) throw new Error("Not enough priced contracts to compute gamma");
  return { res, spot: c.spot, at: c.at, open: c.open };
}

const blocked = new Map<Provider, number>();
/** Per-provider health, shown at /api/gex/providers. A failing provider is skipped for a while (exponential back-off) and the next authorized source is tried; the last valid snapshot is kept and marked stale. */
interface Health { ok: number; fail: number; lastOk: number | null; lastFail: number | null; lastError: string | null; streak: number }
const healthMap = new Map<Provider, Health>();
function health(p: Provider, ok: boolean, err?: string) {
  const h = healthMap.get(p) || { ok: 0, fail: 0, lastOk: null, lastFail: null, lastError: null, streak: 0 };
  if (ok) { h.ok++; h.lastOk = Date.now(); h.streak = 0; } else { h.fail++; h.lastFail = Date.now(); h.lastError = String(err || "").slice(0, 120); h.streak++; if (h.streak >= 3) blocked.set(p, Date.now() + Math.min(30, 2 ** h.streak) * 60_000); }
  healthMap.set(p, h);
}
export const gexEvents = new EventEmitter(); gexEvents.setMaxListeners(200);

async function build(def: SymbolDef): Promise<GexPayload> {
  const now = Date.now(); let usedFallback: string | undefined;
  const label = (s: Provider) => (s === "yahoo" ? "Yahoo Finance option chain" : s === "cboe" ? "Cboe delayed option chain" : "Nasdaq.com option chain (all US option exchanges)");
  const model = `Generalized Black-Scholes-Merton (carry read from each expiry's put-call parity), volatility solved from quoted prices, r=${(getRate() * 100).toFixed(2)}% (3-month T-bill), contract multiplier 100, next ${WINDOW_DAYS} days, strikes within ±18% (every exclusion is counted in the data-quality panel)`;
  if (def.parts) {
    const got = await Promise.allSettled(def.parts.map((p) => one("nasdaq", p, "etf", now)));
    const ok = got.map((g, i) => (g.status === "fulfilled" ? { sym: def.parts![i], ...g.value } : null)).filter(Boolean) as { sym: string; res: GexResult; spot: number; at: string; open: boolean }[];
    if (!ok.length) throw new Error((got[0] as PromiseRejectedResult).reason?.message || "Options source unavailable");
    const base = ok[0]; const merged = ok.length > 1 ? mergeGex(ok.map((o) => o.res), base.spot) : base.res;
    return { ok: true, symbol: def.sym, name: def.name, note: def.note, group: def.group, spot: base.spot, spotAt: base.at, marketOpen: base.open, source: `${label("nasdaq")}: ${ok.map((o) => o.sym).join(" + ")}`, model, fetchedAt: now, convert: def.feed ? { to: def.feed, ...(def.inverse ? { inverse: true } : {}) } : null, parts: ok.map((o) => ({ sym: o.sym, spot: o.spot })), result: merged, read: readout(merged) };
  }
  let r: Awaited<ReturnType<typeof one>> | undefined; let src: Provider = def.src; const notes: string[] = [];
  const attempts: { src: Provider; q: string; cls: "etf" | "stocks"; fb?: boolean }[] = []; // Cboe answers from the server reliably; Yahoo often rate-limits data-centre addresses, so it goes second
  if (def.cboe) attempts.push({ src: "cboe", q: def.cboe, cls: "etf" });
  attempts.push({ src: def.src, q: def.q, cls: def.cls || clsOf(def.q) });
  if (def.cboe && def.cboe.startsWith("_")) attempts.push({ src: "nasdaq", q: def.cboe.slice(1), cls: "index" as any }); // Nasdaq.com also carries some index option chains
  if (def.fallback && def.fallback !== def.q) attempts.push({ src: "nasdaq", q: def.fallback, cls: clsOf(def.fallback), fb: true });
  const live = attempts.filter((a) => (blocked.get(a.src) || 0) < Date.now()); const order = live.length ? live : attempts; // a source that just refused this server is skipped for a while, so answers stay fast
  for (const a of order) { try { r = await one(a.src, a.q, a.cls, now); src = a.src; health(a.src, true); if (a.fb) usedFallback = a.q; break; } catch (e: any) { health(a.src, false, String(e?.message || e)); if (/answered (403|429)|refused|no session/i.test(String(e?.message))) blocked.set(a.src, Date.now() + 25 * 60_000); notes.push(`${a.src}: ${String(e?.message || e).slice(0, 90)}`); } }
  if (!r) throw new Error(notes.join(" | ") || "Options source unavailable");
  const native = !!def.native && !usedFallback;
  return { ok: true, symbol: def.sym, name: usedFallback ? `${def.name} (via ${usedFallback})` : def.name, note: usedFallback ? `${def.note} The index options source did not answer, so this uses ${usedFallback}, which tracks it.` : def.note, group: def.group, spot: r.spot, spotAt: r.at, marketOpen: r.open, source: label(src), model, fetchedAt: now, usedFallback, sourceNote: usedFallback ? notes.join(" | ") : undefined, convert: def.feed && !native ? { to: def.feed, ...(def.inverse ? { inverse: true } : {}) } : null, result: r.res, read: readout(r.res) };
}

/** Fresh for 2 minutes while the US market trades, 20 minutes otherwise (the numbers cannot change when it is closed). */
const freshMs = () => (usMarketOpen() ? 2 * 60_000 : 20 * 60_000); const STALE_OK_MS = 12 * 3600_000;
const cache = new Map<string, { at: number; data: GexPayload }>(); const inflight = new Map<string, Promise<GexPayload>>();
const defOf = (sym: string): SymbolDef => SYMBOLS.find((s) => s.sym === sym) || { sym, name: sym, group: "Stocks", src: "nasdaq", q: sym, cls: clsOf(sym), note: "Options chain for this US-listed symbol." };
/** Honest freshness label. Both free sources are about 15 minutes delayed, so nothing here is ever called LIVE. */
export function withStatus(d: GexPayload, now = Date.now()): GexPayload {
  const age = now - d.fetchedAt; const status: DataStatus = d.stale || age > (d.marketOpen ? 6 : 40) * 3600_000 / 60 ? "STALE" : d.usedFallback ? "PROXY DATA" : d.marketOpen ? "DELAYED" : "MARKET CLOSED";
  return { ...d, dataStatus: status, stamps: { underlying: d.spotAt, chain: d.fetchedAt, openInterest: "previous settlement (open interest is published once a day by the OCC)", calculated: d.result.asOf } };
}
/** When each market was last asked for. A small server only keeps those fresh that somebody looks at. */
const asked = new Map<string, number>();
const SMALL_HOST = totalmem() < 2 * 1024 ** 3 && process.env.PPFX_GEX_WARM !== "1"; const WATCHED_MS = 12 * 60_000, SERVE_MS = 25 * 60_000;
export async function gexFor(symRaw: string, force = false, visitor = true): Promise<GexPayload> {
  const sym = symRaw.toUpperCase(); if (!/^[A-Z]{1,5}$/.test(sym)) throw new Error("Unknown symbol");
  if (visitor) { if (asked.size > 500) asked.clear(); asked.set(sym, Date.now()); }
  const hit = cache.get(sym); if (hit && !force && Date.now() - hit.at < freshMs()) return withStatus(hit.data);
  // The source itself is 15 minutes behind: show the last reading at once, with its time, and send the new one when it is ready.
  if (hit && !force && visitor && Date.now() - hit.at < SERVE_MS) { void gexFor(sym, true, false).catch(() => undefined); return withStatus(hit.data); }
  if (hit && force && Date.now() - hit.at < 30_000) return withStatus(hit.data); // a refresh button cannot hammer the source
  let p = inflight.get(sym);
  if (!p) { p = build(defOf(sym)).then((d0) => { const d = withStatus(d0); if (Date.now() - (lastHistWrite.get(sym) || 0) > 30 * 60_000) { lastHistWrite.set(sym, Date.now()); try { d.history = recordHistory(sym, d.result.totalNet, d.spot, Date.now()); } catch { /* ignore */ } } else { const h = cache.get(sym)?.data.history; if (h) d.history = h; } cache.set(sym, { at: Date.now(), data: d }); recordSnapshot(sym, d.result); gexEvents.emit(sym, d); if (cache.size > 40) cache.delete(cache.keys().next().value as string); return d; }).finally(() => inflight.delete(sym)); inflight.set(sym, p); }
  try { return await p; } catch (e) { if (hit && Date.now() - hit.at < STALE_OK_MS) return withStatus({ ...hit.data, stale: true }); throw e; }
}

/** Keeps the busiest markets warm so a visitor gets an instant answer, and the numbers stay current while the US market trades. */
const WARM = ["GOLD", "GCF", "SPX", "NDX", "SPY", "QQQ", "GLD", "SLV", "RUT", "IAU", "IBIT", "USO", "FXE", "FXB", "FXA", "FXY", "FXC", "FXF", "UUP", "NVDA", "TSLA", "AAPL"]; let warming = false;
/** What to refresh in advance. Reading and calculating all 22 option lists every 90 seconds used most of what the free 1 GB machine has. */
export function warmList(all: string[], seen: ReadonlyMap<string, number>, small: boolean, now: number, last: (s: string) => number | undefined): string[] {
  const watched = [...seen].filter(([, t]) => now - t < WATCHED_MS).map(([s]) => s); if (!small) return [...new Set([...watched, ...all])];
  return [...new Set([...watched, ...all.slice(0, 1).filter((s) => now - (last(s) ?? 0) > 20 * 60_000)])];
}
/** The forward test needs one real reading of every market per trading day: the next one still missing, from an hour before the US close on. */
export function dailyNext(all: string[], lastDay: (s: string) => string | undefined, now: number): string | null {
  const d = new Date(now); if ([0, 6].includes(d.getUTCDay()) || d.getUTCHours() < 20) return null;
  const today = d.toISOString().slice(0, 10); return all.find((s) => lastDay(s) !== today) ?? null;
}
let dailyTried = new Set<string>(), dailyDay = "";
async function daily() {
  const day = new Date().toISOString().slice(0, 10); if (day !== dailyDay) { dailyDay = day; dailyTried = new Set(); }
  const next = dailyNext(WARM.filter((s) => !dailyTried.has(s)), (s) => snapshotsFor(s).at(-1)?.d, Date.now()); if (!next) return;
  dailyTried.add(next); await calm(); await gexFor(next, true, false).catch(() => undefined);
}
async function warm(all: boolean) {
  if (warming) return; warming = true;
  try {
    const one = async (s: string) => { const hit = cache.get(s); if (!all && hit && Date.now() - hit.at < freshMs() * 0.9) return; try { await gexFor(s, true, false); } catch { /* next */ } };
    const list = warmList(WARM, asked, SMALL_HOST, Date.now(), (s) => cache.get(s)?.at);
    for (let i = 0; i < list.length; i += 1) { await calm(); await one(list[i]); await new Promise((r) => setTimeout(r, 800)); } // two at a time: fast, still gentle on memory and the free sources
  } finally { warming = false; }
}
async function refreshRate(): Promise<void> {
  try { const p = await fredSeries("DTB3", 1); if (p && p.length) setRate(p[0].value / 100); } catch { /* keep the last rate */ }
}
export function startGexWarmer(): void {
  void refreshRate(); setInterval(() => void refreshRate(), 6 * 3600_000).unref?.();
  defineJob('gex', 'Gamma Exposure (GEX)', 'Dealer gamma, flip level, call/put walls for gold, indices, FX, crypto and stocks', 'Cboe / Nasdaq / Yahoo options chains (about 15 min delayed)', 'every 90 s while the US market is open, otherwise on demand every 20 min', () => warm(true));
  setTimeout(() => void trackJob('gex', () => warm(true)), 60_000);
  setInterval(() => { if (usMarketOpen()) void trackJob('gex', () => warm(false)); if (SMALL_HOST && !warming) void daily(); }, 90_000);
}

export function registerGexRoutes(app: Express): void {
  app.get("/api/gex/symbols", (_req, res) => { res.set("Cache-Control", "public, max-age=300"); res.json({ ok: true, symbols: SYMBOLS.map(({ sym, name, group, feed, native, inverse, note }) => ({ sym, name, group, feed, native, inverse, note })) }); });
  app.get("/api/gex/providers", (_req, res) => { res.set("Cache-Control", "no-store"); res.json({ ok: true, providers: [...healthMap.entries()].map(([name, h]) => ({ name, ...h, skippedUntil: blocked.get(name) || null })), frequency: { marketOpenMs: 2 * 60_000, closedMs: 20 * 60_000, warmEveryMs: 90_000 }, note: "All sources are free, delayed about 15 minutes, and rate-limited; the app never presents them as real time." }); });
  app.get("/api/gex/:symbol/backtest", (req, res) => { const sym = String(req.params.symbol).toUpperCase(); res.set("Cache-Control", "no-store"); res.json({ ok: true, ...backtest(sym, snapshotsFor(sym)) }); });
  app.get("/api/gex/:symbol/stream", async (req, res) => {
    const sym = String(req.params.symbol).toUpperCase(); if (!/^[A-Z]{1,5}$/.test(sym)) { res.status(400).end(); return; }
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" }); res.flushHeaders?.();
    const send = (d: GexPayload) => { try { res.write(`event: gex\ndata: ${JSON.stringify(withStatus(d))}\n\n`); } catch { /* closed */ } };
    asked.set(sym, Date.now()); const hit = cache.get(sym); if (hit) send(hit.data);
    const on = (d: GexPayload) => send(d); gexEvents.on(sym, on); const ka = setInterval(() => { asked.set(sym, Date.now()); try { res.write(": ka\n\n"); } catch { /* closed */ } }, 25_000);
    req.on("close", () => { gexEvents.off(sym, on); clearInterval(ka); });
  });
  app.get("/api/gex/:symbol", async (req, res) => {
    try { const d = await gexFor(String(req.params.symbol), req.query.fresh === "1"); res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=90"); res.json(d); }
    catch (e: any) { res.set("Cache-Control", "no-store"); res.status(502).json({ ok: false, error: String(e?.message || e).slice(0, 200), hint: "The free options source did not answer. Nothing is shown rather than made-up numbers; try again in a minute." }); }
  });
  startGexWarmer();
}
