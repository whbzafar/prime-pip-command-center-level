import type { Express } from 'express';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';
import { calendarLiveAt, calendarLoaded, getAllEvents } from './macro/sources/tvCalendar.js';
import { surpriseBoard } from './macro/surprise.js';
import { UNIVERSE } from './macro/universe.js';
import { STOCKS } from './macro/sources/edgar.js';
import { getYahoo, refreshSnapshot, snapshotMeta, type YahooRec } from './macro/sources/snapshot.js';
import type { Company } from '../src/components/marketLab/screener.js';
import type { Lab } from '../src/components/marketLab/lab.js';

/**
 * MARKET LAB — the server only hands out a file that GitHub's machines have prepared (scripts/collect-market-lab.mjs), so opening the
 * category costs it nothing. The economic surprise index is the exception: it follows the live calendar and takes a few milliseconds.
 */
const URL_ = process.env.PPFX_MARKET_LAB_URL || 'https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/market-lab/market-lab.json';
const FILE = 'market_lab.json', ASK_EVERY = 15 * 60_000, KEEP = 7 * 86_400_000;
let generated = 0;
let text = '', tag = '', asked = 0, loading: Promise<void> | null = null; let parts: Record<string, { ok: boolean; at: number }> = {};
const keep = (j: any) => { generated = Date.parse(j.generatedAt); text = JSON.stringify(j); parts = Object.fromEntries(Object.entries<any>(j.parts).map(([k, p]) => [k, { ok: !!p?.ok, at: Date.parse(p?.at) || 0 }])); };
export const usable = (j: any, now = Date.now()) => j?.version === 1 && !!j.parts && typeof j.parts === 'object' && now - Date.parse(j.generatedAt) < KEEP && Date.parse(j.generatedAt) <= now + 600_000;

function load(): Promise<void> {
  return loading ??= (async () => {
    asked = Date.now();
    if (!text) { const j = safeReadJsonFile<any>(FILE, null); if (usable(j)) keep(j); }
    const r = await fetch(URL_, { headers: tag ? { 'If-None-Match': tag } : {}, signal: AbortSignal.timeout(12_000) }); if (r.status === 304) return; if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json(); if (!usable(j) || Date.parse(j.generatedAt) < generated) throw new Error('unexpected file'); keep(j); tag = r.headers.get('etag') || ''; safeWriteJsonFile(FILE, j);
  })().catch((e) => {
    asked = Date.now() - ASK_EVERY + 60_000;
    console.warn('[Market Lab]', (e as Error).message);
  }).finally(() => { loading = null; });
}
const r1 = (v: number | null | undefined, times = 1) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * times * 10) / 10 : null);
/** Pure: one line of the stock screener from the company record; a figure the source does not have stays empty. */
export function companyRow(u: { symbol: string; name: string; sector: string; region: string }, r: YahooRec): Company {
  const price = r.fd.currentPrice ?? r.price, n = r.fd.analysts ?? 0, target = r.fd.targetMeanPrice; const positive = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? v : null);
  return { symbol: u.symbol, name: u.name, sector: u.sector, region: u.region, currency: r.currency, price: price ?? null, year: r1(r.change1y), pe: r1(positive(r.sd.trailingPE)), ahead: r1(positive(r.sd.forwardPE)), sales: r1(r.fd.revenueGrowth, 100), profit: r1(r.fd.earningsGrowth, 100),
    margin: r1(r.fd.profitMargins, 100), roe: r1(r.fd.returnOnEquity, 100), debt: r1(r.fd.debtToEquity), dividend: r1(r.sd.dividendYield, 100), upside: target && price && n >= 3 ? r1(target / price - 1, 100) : null, analysts: n };
}
let companies: { of: string; body: string; rows: Company[] } | null = null;
function companyList(): string | null {
  const meta = snapshotMeta(); if (!meta || !(Date.now() - Date.parse(meta.generatedAt) < 86400000)) return null; if (companies?.of === meta.generatedAt) return companies.body;
  const list = [...STOCKS.map((s) => ({ symbol: s.ticker, name: s.name, sector: s.sector, region: 'US' })), ...UNIVERSE.map((u) => ({ symbol: u.s, name: u.name, sector: u.sector, region: u.region as string }))];
  const seen = new Set<string>(); const rows = list.flatMap((u) => { const r = getYahoo(u.symbol); if (!r || seen.has(u.symbol)) return []; seen.add(u.symbol); return [companyRow(u, r)]; });
  companies = { of: meta.generatedAt, rows, body: JSON.stringify({ ok: true, at: meta.generatedAt, source: 'Yahoo Finance company statements, collected every six hours', rows }) }; return companies.body;
}
/** The companies of the screener for the tool builder. */
export function companyRows(): { at: string; rows: Company[] } | null { return companyList() && companies ? { at: companies.of, rows: companies.rows } : null; }
/** The collected file itself, for the tool builder. */
export async function labFile(): Promise<Lab | null> { await labParts(); return text && Date.now()-generated < KEEP ? JSON.parse(text) as Lab : null; }
/** For the feature check: how old each part of the file is. Asks for a newer file when that is due, without keeping anybody waiting. */
export async function labParts(): Promise<typeof parts> { if (Date.now() - asked > ASK_EVERY) {
    if (!text || Date.now()-generated >= KEEP) await load(); else void load();
  } else if (!text && loading) await loading;
  return Date.now()-generated < KEEP ? parts : {}; }
export function registerMarketLabRoutes(app: Express): void {
  app.get('/api/market-lab', async (_req, res) => {
    await labParts();
    if (!text || Date.now()-generated >= KEEP) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'No recent market snapshot is available. Try again in a minute.' }); }
    res.set('Cache-Control', 'no-cache'); return res.type('application/json').send(text);
  });
  app.get('/api/market-lab/companies', async (_req, res) => {
    const refresh = refreshSnapshot().catch(() => undefined);
    if (!snapshotMeta()) await refresh;
    const body = companyList();
    if (!body) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'The company figures are still loading. Try again in a minute.' }); }
    res.set('Cache-Control', 'no-cache'); return res.type('application/json').send(body);
  });
  app.get('/api/market-lab/surprise', (_req, res) => {
    if (!calendarLoaded()) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'The calendar is still loading. Try again in a minute.' }); }
    res.set('Cache-Control', 'no-cache'); return res.json({ ok: true, calendarAt: calendarLiveAt(), ...surpriseBoard(getAllEvents()) });
  });
}
