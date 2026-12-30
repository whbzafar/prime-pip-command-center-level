/**
 * INDIAN MARKETS — real, dated, automatically refreshed fundamentals.
 *  • Indices: the official NSE India feed (level, P/E, P/B, dividend yield, market breadth, 52-week range) — the same numbers shown on nseindia.com.
 *  • Stocks (Nifty 50): Yahoo Finance quote data for the NSE listing (.NS): valuation, profitability, growth, debt, dividends, analyst view.
 *  • Economy: World Bank (GDP, inflation, unemployment, current account, debt, reserves) and FRED/OECD (policy rate, 10-year yield, CPI), USD/INR.
 * Rules: nothing is invented or estimated. A number that fails a sanity check, or that the source does not give, is null and the page shows "—".
 * Every record carries the source and the time it was read, so a student always knows how fresh it is.
 */
import type { Express } from 'express';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';
import { fredSeries } from './fundamentalLiveFeed.js';
import { defineJob, trackJob } from './jobsRegistry.js';
import { calm } from './util/calm.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const STORE = 'india_fundamentals.json';
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const raw = (v: any): number | null => { const n = typeof v === 'object' && v ? v.raw : v; return isNum(n) ? n : null; };
const within = (n: number | null, lo: number, hi: number) => (n !== null && n >= lo && n <= hi ? n : null);
const r2 = (n: number | null) => (n === null ? null : Number(n.toFixed(2)));

/* ───────────── stock universe: Nifty 50 with sector groups (the group decides which indicators matter) ───────────── */
export type SectorGroup = 'Banks & Finance' | 'IT & Tech' | 'Energy & Materials' | 'Consumer' | 'Auto' | 'Pharma & Health' | 'Industrials & Infra' | 'Telecom & Utilities';
export const INDIA_STOCKS: { sym: string; name: string; group: SectorGroup }[] = [
  { sym: 'RELIANCE', name: 'Reliance Industries', group: 'Energy & Materials' }, { sym: 'TCS', name: 'Tata Consultancy Services', group: 'IT & Tech' },
  { sym: 'HDFCBANK', name: 'HDFC Bank', group: 'Banks & Finance' }, { sym: 'ICICIBANK', name: 'ICICI Bank', group: 'Banks & Finance' },
  { sym: 'INFY', name: 'Infosys', group: 'IT & Tech' }, { sym: 'BHARTIARTL', name: 'Bharti Airtel', group: 'Telecom & Utilities' },
  { sym: 'SBIN', name: 'State Bank of India', group: 'Banks & Finance' }, { sym: 'ITC', name: 'ITC', group: 'Consumer' },
  { sym: 'LT', name: 'Larsen & Toubro', group: 'Industrials & Infra' }, { sym: 'HINDUNILVR', name: 'Hindustan Unilever', group: 'Consumer' },
  { sym: 'KOTAKBANK', name: 'Kotak Mahindra Bank', group: 'Banks & Finance' }, { sym: 'AXISBANK', name: 'Axis Bank', group: 'Banks & Finance' },
  { sym: 'BAJFINANCE', name: 'Bajaj Finance', group: 'Banks & Finance' }, { sym: 'MARUTI', name: 'Maruti Suzuki', group: 'Auto' },
  { sym: 'SUNPHARMA', name: 'Sun Pharma', group: 'Pharma & Health' }, { sym: 'M&M', name: 'Mahindra & Mahindra', group: 'Auto' },
  { sym: 'NTPC', name: 'NTPC', group: 'Telecom & Utilities' }, { sym: 'POWERGRID', name: 'Power Grid', group: 'Telecom & Utilities' },
  { sym: 'ONGC', name: 'ONGC', group: 'Energy & Materials' }, { sym: 'TMPV', name: 'Tata Motors Passenger Vehicles', group: 'Auto' },
  { sym: 'TITAN', name: 'Titan Company', group: 'Consumer' }, { sym: 'ULTRACEMCO', name: 'UltraTech Cement', group: 'Energy & Materials' },
  { sym: 'ASIANPAINT', name: 'Asian Paints', group: 'Consumer' }, { sym: 'WIPRO', name: 'Wipro', group: 'IT & Tech' },
  { sym: 'HCLTECH', name: 'HCL Technologies', group: 'IT & Tech' }, { sym: 'TECHM', name: 'Tech Mahindra', group: 'IT & Tech' },
  { sym: 'NESTLEIND', name: 'Nestle India', group: 'Consumer' }, { sym: 'JSWSTEEL', name: 'JSW Steel', group: 'Energy & Materials' },
  { sym: 'TATASTEEL', name: 'Tata Steel', group: 'Energy & Materials' }, { sym: 'COALINDIA', name: 'Coal India', group: 'Energy & Materials' },
  { sym: 'ADANIENT', name: 'Adani Enterprises', group: 'Industrials & Infra' }, { sym: 'ADANIPORTS', name: 'Adani Ports', group: 'Industrials & Infra' },
  { sym: 'BAJAJFINSV', name: 'Bajaj Finserv', group: 'Banks & Finance' }, { sym: 'GRASIM', name: 'Grasim Industries', group: 'Energy & Materials' },
  { sym: 'CIPLA', name: 'Cipla', group: 'Pharma & Health' }, { sym: 'DRREDDY', name: "Dr. Reddy's", group: 'Pharma & Health' },
  { sym: 'EICHERMOT', name: 'Eicher Motors', group: 'Auto' }, { sym: 'HEROMOTOCO', name: 'Hero MotoCorp', group: 'Auto' },
  { sym: 'BRITANNIA', name: 'Britannia', group: 'Consumer' }, { sym: 'APOLLOHOSP', name: 'Apollo Hospitals', group: 'Pharma & Health' },
  { sym: 'HINDALCO', name: 'Hindalco', group: 'Energy & Materials' }, { sym: 'INDUSINDBK', name: 'IndusInd Bank', group: 'Banks & Finance' },
  { sym: 'SBILIFE', name: 'SBI Life Insurance', group: 'Banks & Finance' }, { sym: 'HDFCLIFE', name: 'HDFC Life', group: 'Banks & Finance' },
  { sym: 'TATACONSUM', name: 'Tata Consumer', group: 'Consumer' }, { sym: 'BPCL', name: 'BPCL', group: 'Energy & Materials' },
  { sym: 'SHRIRAMFIN', name: 'Shriram Finance', group: 'Banks & Finance' }, { sym: 'TRENT', name: 'Trent', group: 'Consumer' },
  { sym: 'BEL', name: 'Bharat Electronics', group: 'Industrials & Infra' }, { sym: 'JIOFIN', name: 'Jio Financial Services', group: 'Banks & Finance' },
];

/** Which indicators matter for which kind of company, and why — shown to students in plain words. */
export const INDICATOR_GUIDE: Record<SectorGroup, { key: string[]; skip: string[]; why: string }> = {
  'Banks & Finance': { key: ['pb', 'roe', 'roa', 'pe', 'divYield', 'revGrowth'], skip: ['debtToEquity', 'currentRatio', 'grossMargin'], why: 'Banks live on borrowed money, so debt ratios mean little. What matters is price versus book value (P/B), how much profit they make on shareholders\' money (ROE), and steady growth.' },
  'IT & Tech': { key: ['pe', 'roe', 'opMargin', 'revGrowth', 'fcf', 'divYield'], skip: [], why: 'IT companies carry little debt and earn in dollars. Look at profit margins, revenue growth, return on equity and free cash flow.' },
  'Energy & Materials': { key: ['evEbitda', 'pe', 'debtToEquity', 'roe', 'fcf', 'divYield'], skip: [], why: 'Oil, metals and cement are cyclical and capital-heavy. EV/EBITDA and debt show whether the company can survive a bad cycle.' },
  'Consumer': { key: ['pe', 'roe', 'opMargin', 'revGrowth', 'divYield', 'debtToEquity'], skip: [], why: 'Consumer brands earn steady profits, so people pay higher P/E. Check margins stay stable and growth continues.' },
  'Auto': { key: ['pe', 'evEbitda', 'opMargin', 'revGrowth', 'debtToEquity', 'roe'], skip: [], why: 'Auto is cyclical: sales growth, margins and debt tell you where in the cycle the company is.' },
  'Pharma & Health': { key: ['pe', 'roe', 'opMargin', 'revGrowth', 'debtToEquity', 'fcf'], skip: [], why: 'Pharma and hospitals depend on steady margins and growth; low debt and cash flow add safety.' },
  'Industrials & Infra': { key: ['pe', 'evEbitda', 'debtToEquity', 'revGrowth', 'roe', 'opMargin'], skip: [], why: 'Infrastructure firms borrow a lot to build. Debt, order growth and return on equity matter most.' },
  'Telecom & Utilities': { key: ['evEbitda', 'debtToEquity', 'divYield', 'pe', 'roe', 'fcf'], skip: [], why: 'Telecom and power companies have heavy debt and steady cash flows. Dividend, debt and EV/EBITDA are the key checks.' },
};

/* ───────────── HTTP helpers ───────────── */
async function getJson(url: string, headers: Record<string, string> = {}, ms = 20_000): Promise<any | null> {
  for (let k = 0; k < 2; k++) {
    try { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(ms) }); if (r.ok) return await r.json(); if (r.status >= 400 && r.status < 500 && r.status !== 429) return null; } catch { /* retry */ }
    await new Promise((x) => setTimeout(x, 900));
  }
  return null;
}
let nse: { cookie: string; at: number } | null = null;
async function nseCookie(force = false): Promise<string> {
  if (nse && !force && Date.now() - nse.at < 8 * 60_000) return nse.cookie;
  const r = await fetch('https://www.nseindia.com/', { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(15_000) });
  const list = ((r.headers as any).getSetCookie?.() as string[] | undefined) || []; const cookie = list.map((c) => c.split(';')[0]).join('; ');
  nse = { cookie, at: Date.now() }; return cookie;
}
async function nseJson(path: string): Promise<any | null> {
  for (let k = 0; k < 2; k++) {
    try { const cookie = await nseCookie(k > 0); const r = await fetch(`https://www.nseindia.com${path}`, { headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://www.nseindia.com/', Cookie: cookie }, signal: AbortSignal.timeout(20_000) }); if (r.ok) return await r.json(); } catch { /* retry with a fresh cookie */ }
  }
  return null;
}
let yh: { cookie: string; crumb: string; at: number } | null = null;
async function yahooAuth(force = false) {
  if (yh && !force && Date.now() - yh.at < 25 * 60_000) return yh;
  const r = await fetch('https://fc.yahoo.com', { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(12_000) });
  const list = ((r.headers as any).getSetCookie?.() as string[] | undefined) || []; const cookie = list.map((c) => c.split(';')[0]).join('; ');
  const c = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', { headers: { 'User-Agent': UA, Cookie: cookie }, signal: AbortSignal.timeout(12_000) });
  const crumb = (await c.text()).trim(); if (!c.ok || !crumb || crumb.length > 40 || /</.test(crumb)) throw new Error('Yahoo crumb refused');
  yh = { cookie, crumb, at: Date.now() }; return yh;
}
async function yahooSummary(ticker: string, retry = true): Promise<any | null> {
  const a = await yahooAuth();
  const r = await fetch(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}?modules=price,summaryDetail,defaultKeyStatistics,financialData,assetProfile&crumb=${encodeURIComponent(a.crumb)}`, { headers: { 'User-Agent': UA, Cookie: a.cookie }, signal: AbortSignal.timeout(20_000) });
  if ((r.status === 401 || r.status === 403 || r.status === 429) && retry) { await yahooAuth(true); return yahooSummary(ticker, false); }
  if (!r.ok) return null; return (await r.json())?.quoteSummary?.result?.[0] || null;
}
async function yahooQuote(ticker: string): Promise<{ price: number; prev: number | null; at: number } | null> {
  const j = await getJson(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=1d`); const m = j?.chart?.result?.[0]?.meta;
  const price = raw(m?.regularMarketPrice); if (price === null || price<=0 || !raw(m?.regularMarketTime) || m.regularMarketTime*1000>Date.now()+60000) return null; return { price, prev: raw(m?.previousClose) ?? raw(m?.chartPreviousClose), at: (raw(m?.regularMarketTime) || 0) * 1000 };
}

/* ───────────── data shapes ───────────── */
export interface IndexRow { name: string; last: number; change: number | null; changePct: number | null; open: number | null; high: number | null; low: number | null; prevClose: number | null; yearHigh: number | null; yearLow: number | null; pe: number | null; pb: number | null; divYield: number | null; advances: number | null; declines: number | null; unchanged: number | null; chg30d: number | null; chg365d: number | null; posIn52w: number | null; asOf: string }
export interface StockRow { quoteOnly?: boolean; sym: string; name: string; group: SectorGroup; sector: string | null; industry: string | null; price: number | null; changePct: number | null; currency: string; priceAt: number; marketCap: number | null; pe: number | null; forwardPe: number | null; pb: number | null; evEbitda: number | null; divYield: number | null; roe: number | null; roa: number | null; opMargin: number | null; netMargin: number | null; grossMargin: number | null; revGrowth: number | null; earnGrowth: number | null; debtToEquity: number | null; currentRatio: number | null; fcf: number | null; beta: number | null; high52: number | null; low52: number | null; targetMean: number | null; analysts: number | null; rating: number | null; sectorPeMedian?: number | null; valuation?: 'cheaper' | 'in line' | 'dearer' | null; fetchedAt: number }
export interface MacroRow { id: string; label: string; value: number; unit: string; date: string; source: string; meaning: string; prev?: number | null }
export interface IndiaData { updatedAt: string; indices: IndexRow[]; stocks: StockRow[]; macro: MacroRow[]; usdinr: { rate: number; at: number } | null; sensex: { last: number; prev: number | null; at: number } | null; status: Record<string, string> }

const WANT_INDICES = ['NIFTY 50', 'NIFTY BANK', 'NIFTY NEXT 50', 'NIFTY 100', 'NIFTY 500', 'NIFTY MIDCAP 100', 'NIFTY SMALLCAP 100', 'NIFTY IT', 'NIFTY FINANCIAL SERVICES', 'NIFTY FMCG', 'NIFTY PHARMA', 'NIFTY AUTO', 'NIFTY METAL', 'NIFTY ENERGY', 'NIFTY REALTY', 'NIFTY PSU BANK', 'NIFTY INFRASTRUCTURE', 'INDIA VIX'];
export function parseIndices(j: any): IndexRow[] {
  const out: IndexRow[] = []; const rows: any[] = Array.isArray(j?.data) ? j.data : [];
  for (const r of rows) {
    const name = String(r?.index || r?.indexSymbol || '').toUpperCase(); if (!WANT_INDICES.includes(name)) continue; if (out.some((x) => x.name === name)) continue;
    const last = raw(r.last); if (last === null || last <= 0) continue;
    const hi = raw(r.yearHigh), lo = raw(r.yearLow);
    out.push({ name, last, change: raw(r.variation), changePct: raw(r.percentChange), open: raw(r.open), high: raw(r.high), low: raw(r.low), prevClose: raw(r.previousClose), yearHigh: hi, yearLow: lo,
      pe: within(raw(r.pe), 1, 200), pb: within(raw(r.pb), 0.1, 30), divYield: within(raw(r.dy), 0, 15), advances: raw(r.advances), declines: raw(r.declines), unchanged: raw(r.unchanged), chg30d: raw(r.perChange30d), chg365d: raw(r.perChange365d),
      posIn52w: hi !== null && lo !== null && hi > lo ? r2(((last - lo) / (hi - lo)) * 100) : null, asOf: String(r.date || j?.timestamp || '') });
  }
  return WANT_INDICES.map((n) => out.find((x) => x.name === n)).filter(Boolean) as IndexRow[];
}
export function parseStock(def: { sym: string; name: string; group: SectorGroup }, s: any, now: number): StockRow | null {
  if (!s || (s.price?.currency && s.price.currency!=="INR") || (s.price?.symbol && s.price.symbol!==def.sym+".NS")) return null; const p = s.price || {}, d = s.summaryDetail || {}, k = s.defaultKeyStatistics || {}, f = s.financialData || {}, a = s.assetProfile || {};
  const price = raw(p.regularMarketPrice); if (price === null || price <= 0) return null;
  const hi = raw(d.fiftyTwoWeekHigh), lo = raw(d.fiftyTwoWeekLow);
  if (hi !== null && lo !== null && (price > hi * 1.2 || price < lo * 0.8)) return null; // price outside its own 52-week range: refuse rather than show a doubtful number
  const rate = raw(d.dividendRate); const dy = rate !== null && rate >= 0 ? (rate / price) * 100 : null;
  const pct = (v: number | null) => (v === null ? null : r2(v * 100));
  const de = raw(f.debtToEquity); // Yahoo gives this in percent already (e.g. 45 = 0.45x)
  return { sym: def.sym, name: def.name, group: def.group, sector: a.sector || null, industry: a.industry || null, price: r2(price), changePct: pct(raw(p.regularMarketChangePercent)), currency: String(p.currency || 'INR'), priceAt: (raw(p.regularMarketTime) || 0) * 1000,
    marketCap: raw(p.marketCap) ?? raw(d.marketCap), pe: r2(within(raw(d.trailingPE), 0.5, 500)), forwardPe: r2(within(raw(d.forwardPE), 0.5, 500)), pb: r2(within(raw(k.priceToBook), 0.05, 100)), evEbitda: r2(within(raw(k.enterpriseToEbitda), -50, 300)),
    divYield: r2(within(dy, 0, 20)), roe: pct(within(raw(f.returnOnEquity), -2, 3)), roa: pct(within(raw(f.returnOnAssets), -1, 1)), opMargin: pct(within(raw(f.operatingMargins), -3, 1)), netMargin: pct(within(raw(f.profitMargins), -3, 1)), grossMargin: pct(within(raw(f.grossMargins), -1, 1)),
    revGrowth: pct(within(raw(f.revenueGrowth), -1, 5)), earnGrowth: pct(within(raw(f.earningsGrowth), -5, 20)), debtToEquity: r2(within(de, 0, 3000) === null ? null : (de as number) / 100), currentRatio: r2(within(raw(f.currentRatio), 0, 50)),
    fcf: raw(f.freeCashflow), beta: r2(within(raw(d.beta), -3, 5)), high52: r2(hi), low52: r2(lo), targetMean: r2(raw(f.targetMeanPrice)), analysts: raw(f.numberOfAnalystOpinions), rating: r2(within(raw(f.recommendationMean), 1, 5)), fetchedAt: now };
}
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export function addSectorContext(rows: StockRow[]): StockRow[] {
  for (const g of new Set(rows.map((r) => r.group))) {
    const pes = rows.filter((r) => r.group === g && r.pe !== null).map((r) => r.pe as number); const m = pes.length >= 3 ? median(pes) : null;
    for (const r of rows.filter((x) => x.group === g)) { r.sectorPeMedian = m === null ? null : r2(m); r.valuation = m === null || r.pe === null ? null : r.pe < m * 0.85 ? 'cheaper' : r.pe > m * 1.15 ? 'dearer' : 'in line'; }
  }
  return rows;
}

/* ───────────── economy ───────────── */
const WB: { id: string; label: string; unit: string; meaning: string }[] = [
  { id: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth', unit: '% a year', meaning: 'How fast the whole economy grows. Faster growth usually supports the rupee and the stock market.' },
  { id: 'FP.CPI.TOTL.ZG', label: 'Inflation (consumer prices)', unit: '% a year', meaning: 'How fast prices rise. High inflation pushes the central bank (RBI) to keep rates high, which weighs on stocks.' },
  { id: 'SL.UEM.TOTL.ZS', label: 'Unemployment', unit: '% of workers', meaning: 'Share of workers without a job.' },
  { id: 'BN.CAB.XOKA.GD.ZS', label: 'Current account balance', unit: '% of GDP', meaning: 'Negative means India pays more abroad than it earns, which can weaken the rupee.' },
  { id: 'GC.DOD.TOTL.GD.ZS', label: 'Central government debt · historical', unit: '% of GDP', meaning: 'How much the government owes compared with the size of the economy.' },
];
async function worldBank(): Promise<MacroRow[]> {
  const out: MacroRow[] = [];
  for (const w of WB) {
    const j = await getJson(`https://api.worldbank.org/v2/country/IN/indicator/${w.id}?format=json&mrv=3`); const rows: any[] = Array.isArray(j) ? j[1] || [] : []; const vals = rows.filter((r) => isNum(r?.value));
    if (vals.length) out.push({ id: w.id, label: w.label, value: r2(vals[0].value) as number, unit: w.unit, date: String(vals[0].date), prev: vals[1] ? r2(vals[1].value) : null, source: 'World Bank (annual data)', meaning: w.meaning });
    await calm();
  }
  return out;
}
const dayMs=86400000
export function indiaReleases(rows:any[],now=Date.now()):MacroRow[]{
 const result:MacroRow[]=[]
 for(const [title,id,label,meaning,days] of [
   ['RBI Interest Rate Decision','policy','RBI repo rate','A higher repo rate can raise borrowing costs. Actual loan rates also depend on lenders.',95],
   ['Inflation Rate YoY','cpi_yoy','Consumer inflation · YoY','Faster price growth can add pressure to tighten policy. A single print does not decide rates.',55],
   ['GDP Growth Rate YoY','gdp_yoy','Quarterly real GDP · YoY','Growth against the same quarter last year. It is distinct from annual GDP growth.',135]
 ] as const){
   const matches=rows.filter(e=>e?.country==='IN'&&e.title===title&&e.unit==='%'&&Date.parse(e.date)<=now&&now-Date.parse(e.date)<days*dayMs).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
   const row=matches[0]
   if(!row||!isNum(row.actual)||Math.abs(row.actual)>100||matches.some(e=>e.date===row.date&&e.actual!==row.actual))continue
   result.push({id,label,value:row.actual,prev:isNum(row.previous)?row.previous:null,date:new Date(row.date).toISOString().slice(0,10),unit:'%',source:'TradingView economic calendar · '+String(row.period||'India')+' · release date',meaning})
 }
 return result
}
async function indiaCalendar(){
 const now=Date.now()
 const url=new URL('https://economic-calendar.tradingview.com/events')
 url.search=new URLSearchParams({countries:'IN',from:new Date(now-140*dayMs).toISOString(),to:new Date(now).toISOString()}).toString()
 const j=await getJson(url.href,{Origin:'https://www.tradingview.com',Referer:'https://www.tradingview.com/'})
 return Array.isArray(j?.result)?indiaReleases(j.result,now):[]
}
async function fredIndia(): Promise<MacroRow[]> {
  const out: MacroRow[] = [];
  const y10 = await fredSeries('INDIRLTLT01STM', 3); if (y10?.length) out.push({ id: 'y10', label: '10-year government bond yield', unit: '%', value: r2(y10[0].value) as number, date: y10[0].date, prev: y10[1] ? r2(y10[1].value) : null, source: 'OECD via FRED (monthly)', meaning: 'What the government pays to borrow for 10 years. A higher yield competes with stocks for investors\' money.' });
  return out;
}

/* ───────────── refresh ───────────── */
let current: IndiaData | null = safeReadJsonFile<IndiaData | null>(STORE, null);
function cleanIndia(d:IndiaData):IndiaData{
 const now=Date.now()
 const limits:Record<string,number>={policy:95,cpi_yoy:55,gdp_yoy:135,y10:95}
 const macro=d.macro.filter(m=>!limits[m.id]||((m.id==='y10'||m.source.startsWith('TradingView economic calendar'))&&now-Date.parse(m.date)<limits[m.id]*dayMs))
 const status=Object.fromEntries(Object.entries(d.status).map(([k,v])=>[k,v.split(' (latest attempt')[0].slice(0,220)]))
 return {...d,status,macro}
}
if(current)current=cleanIndia(current)
export const getIndia = () => current&&cleanIndia(current);
export const nseOpen = (now = Date.now()) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(now)); const g = (t: string) => p.find((x) => x.type === t)?.value || ''; const m = (Number(g('hour')) % 24) * 60 + Number(g('minute')); return !['Sat', 'Sun'].includes(g('weekday')) && m >= 9 * 60 + 15 && m <= 15 * 60 + 30; };

type IndiaPart="indices"|"stocks"|"macro"; const jobs=new Map<IndiaPart,Promise<IndiaData|null>>()
export function refreshIndia(parts: { indices?: boolean; stocks?: boolean; macro?: boolean } = { indices: true, stocks: true, macro: true }): Promise<IndiaData | null> {
  const keys=(Object.keys(parts) as IndiaPart[]).filter(k=>parts[k])
  if(keys.length!==1)return Promise.all(keys.map(k=>refreshIndia({[k]:true}))).then(()=>current)
  const key=keys[0],running=jobs.get(key)
  if(running)return running
  const refreshing = (async () => {
    const now = Date.now(); const base: IndiaData = current || { updatedAt: '', indices: [], stocks: [], macro: [], usdinr: null, sensex: null, status: {} }; const next: IndiaData = { ...base, status: { ...base.status } };
    if (parts.indices) {
      const [idx,sx,fx]=await Promise.all([nseJson('/api/allIndices').then(parseIndices).catch(()=>[]),yahooQuote('^BSESN'),yahooQuote('INR=X')])
      if(idx.length>=5){next.indices=idx;next.status.indices='NSE India · '+idx.length+' indices · '+new Date().toISOString()}
      else {
        const results=await Promise.all(['^NSEI','^NSEBANK','^INDIAVIX'].map(async (ticker,i)=>{
          const q=await yahooQuote(ticker)
          if(!q||Date.now()-q.at>6*dayMs)return null
          return {index:['NIFTY 50','NIFTY BANK','INDIA VIX'][i],last:q.price,previousClose:q.prev,variation:q.prev?r2(q.price-q.prev):null,percentChange:q.prev?r2(100*(q.price/q.prev-1)):null,date:new Date(q.at).toISOString()}
        }))
        const alt=parseIndices({data:results.filter(Boolean)})
        if(alt.length){next.indices=alt;next.status.indices='Yahoo Finance · NSE feed unavailable · price data only'}
        else next.status.indices='Refresh delayed · last available index readings only'
      }
       if (sx) next.sensex = { last: sx.price, prev: sx.prev, at: sx.at };
      if (fx && fx.price > 40 && fx.price < 200) next.usdinr = { rate: r2(fx.price) as number, at: fx.at };
    }
    if (parts.stocks) {
      const out: StockRow[] = []; let fail = 0;
      for (const def of [...INDIA_STOCKS].sort((a,b)=>Number(base.stocks.some(x=>x.sym===a.sym&&!x.quoteOnly))-Number(base.stocks.some(x=>x.sym===b.sym&&!x.quoteOnly)))) {
        await calm(); try { const row = parseStock(def, await yahooSummary(`${def.sym}.NS`), Date.now()); if (row) out.push(row); else fail++; } catch { fail++; }
        await new Promise((r) => setTimeout(r, 350));
      }
      const fresh=out.length
      // Preserve full reports on intermittent failures. Fill absent listings with
      // a dated, clearly identified price only, never an estimated company report.
      for(const def of INDIA_STOCKS.filter(d=>!out.some(x=>x.sym===d.sym)&&!base.stocks.some(x=>x.sym===d.sym&&!x.quoteOnly)).slice(0,4)){
        const quote=await yahooQuote(def.sym+'.NS')
        if(!quote||Date.now()-quote.at>6*dayMs)continue
        const price={regularMarketPrice:quote.price,regularMarketTime:quote.at/1000,regularMarketChangePercent:quote.prev?quote.price/quote.prev-1:null}
        const row=parseStock(def,{price},Date.now())
        if(row)out.push({...row,quoteOnly:true})
      }
      if (out.length >= 20) { const kept = new Map((base.stocks || []).map((s) => [s.sym, s])); for (const r of out) kept.set(r.sym, r); next.stocks = addSectorContext(INDIA_STOCKS.map((d) => kept.get(d.sym)).filter(Boolean) as StockRow[]); next.status.stocks = `Yahoo Finance (NSE listings) · ${fresh}/${INDIA_STOCKS.length} full reports refreshed${fail ? `, ${fail} partial, cached or unavailable` : ''}`; } else next.status.stocks = `Refresh delayed · only ${out.length} stocks returned`;
    }
    if (parts.macro) {
      const [wb,fr,cal]=await Promise.all([worldBank().catch(()=>[]),fredIndia().catch(()=>[]),indiaCalendar().catch(()=>[])])
      const merged=new Map(base.macro.map(m=>[m.id,m]))
      for(const m of [...wb,...fr,...cal])if((merged.get(m.id)?.date||'')<=m.date)merged.set(m.id,m)
      next.macro=[...merged.values()]
      next.status.macro=cal.length===3?'Calendar updated':'Partial calendar · check release dates'
    }
    const latest=current||base
    current=cleanIndia({...latest,[key]:next[key],...(key==='indices'?{sensex:next.sensex,usdinr:next.usdinr}:{}),status:{...latest.status,[key]:next.status[key]},updatedAt:new Date().toISOString()})
    try { safeWriteJsonFile(STORE, current); } catch { /* cache only */ }
    return current;
  })().finally(() => { jobs.delete(key); });
  jobs.set(key,refreshing)
  return refreshing;
}

export function startIndiaRefresh(): void {
  defineJob('india-indices', 'India · NSE indices', 'Nifty 50, Bank Nifty, sector indices, India VIX, Sensex and USD/INR', 'NSE India (official) + Yahoo', 'every 5 min while the Indian market is open, else every 60 min', () => refreshIndia({ indices: true }));
  defineJob('india-stocks', 'India · NSE stock watchlist', 'Valuation, profit, growth, debt and dividends for 50 big Indian companies', 'Yahoo Finance (NSE listings)', 'every 30 min while the market is open, else every 4 hours', () => refreshIndia({ stocks: true }));
  defineJob('india-macro', 'India · economy', 'GDP, inflation, interest rate, bond yield, unemployment, debt', 'TradingView calendar, World Bank, OECD/FRED', 'every 30 minutes', () => refreshIndia({ macro: true }));
  const run = (id: string, parts: any) => void trackJob(id, () => refreshIndia(parts), () => 'Updated');
  setTimeout(() => { run('india-indices', { indices: true }); setTimeout(() => run('india-macro', { macro: true }), 20_000); setTimeout(() => run('india-stocks', { stocks: true }), 45_000); }, 25_000);
  let lastIdx = Date.now(), lastStk = Date.now(), lastMac = Date.now();
  setInterval(() => { const n = Date.now(), open = nseOpen(n);
    if (n - lastIdx > (open ? 5 : 60) * 60_000) { lastIdx = n; run('india-indices', { indices: true }); }
    if (n - lastStk > (open ? 30 : 240) * 60_000) { lastStk = n; run('india-stocks', { stocks: true }); }
    if (n - lastMac > 30 * 60_000) { lastMac = n; run('india-macro', { macro: true }); } }, 60_000).unref?.();
}

export function registerIndiaRoutes(app: Express): void {
  app.get('/api/india/fundamentals', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    if (!current) return res.status(503).json({ ok: false, error: 'The Indian market data is being loaded for the first time. Try again in a minute.' });
    res.json({ ok: true, marketOpen: nseOpen(), data: getIndia(), guide: INDICATOR_GUIDE });
  });
  startIndiaRefresh();
}
