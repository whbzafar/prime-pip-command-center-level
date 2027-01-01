import {mars} from '../macro/mars.js'
import {bondHistory} from '../macro/bondHistory.js';
import {loadPolicy} from '../macro/policyWatch.js';
import {rateDrivers,type RateDrivers} from '../macro/rateDrivers.js';
import {getYield,yieldSourceOf} from '../macro/sources/yields.js';
import {calendarLastFetch,getAllEvents} from '../macro/sources/tvCalendar.js';
import {meetingOdds} from '../macro/meetingOdds.js';
import {fedRates} from '../macro/fedRates.js';
import { getCachedFred, latestCurve } from '../macro/sources/fred.js';
import { issuerLink } from '../macro/sources/issuerReports.js';
import { fundamentalSymbol } from '../../src/utils/fundamentalSymbol.js';
import { assetBrief, pairBrief } from '../macro/brief.js';
import { buildOutlook, gexOverlay, gexSymbolFor } from '../macro/outlook.js';
import { gexFor, SYMBOLS as GEX_SYMBOLS } from '../gexService.js';
import { Router, type Request, type Response } from 'express';
import { SERVERLESS, ensureStockLoaded, getSnapshot, refreshAndCompute, unmatchedCalendarTitles } from '../macro/macroService.js';
import { fundamentalUniverse, longTermScore } from '../sbt/fundamentalUniverse.js';
import type { AssetResult, MacroSnapshot } from '../macro/types.js';
import { COT_CODES, getInstitutional } from '../macro/sources/cot.js';
import { getSentiment, sentimentFor } from '../macro/sources/sentiment.js';
import { STOCKS } from '../macro/sources/edgar.js';
import { snapshotMeta } from '../macro/sources/snapshot.js';
import { UNIVERSE } from '../macro/universe.js';
import { buildUniverseMap } from '../macro/universeMap.js';
import { PRESETS, runScenario, type Shock } from '../macro/scenario.js';

export const macroRouter = Router();
macroRouter.use(['/audit','/diagnostics'], (req,res,next) => {
  res.setHeader('Cache-Control','private, no-store');
  const guard = req.app.locals.macroAdmin;
  if (typeof guard !== 'function') return res.sendStatus(403);
  return guard(req,res,next);
});

function lite(a: AssetResult) {
  return {
    symbol: a.symbol, name: a.name, assetClass: a.assetClass, score: a.score, bullishPct: a.bullishPct, bearishPct: a.bearishPct,
    bias: a.bias, confidence: a.confidence, summary: a.summary, updatedAt: a.updatedAt, meta: a.meta,
    topDrivers: a.topDrivers.slice(0, 3),
    institutional: instSummary(a.symbol),
    pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, weight: p.weight, score: p.score, bullishPct: p.bullishPct, coverage: p.coverage })),
  };
}

/** CFTC asset key for an engine symbol (currencies, metals, energy, indices, crypto). */
function cotKey(symbol: string): string | null {
  return COT_CODES[symbol] ? symbol : null;
}

/** Full institutional positioning, or an explicit explanation when no CFTC market exists. */
function institutionalFor(symbol: string) {
  const key = cotKey(symbol);
  if (!key) return { available: false, reason: `There is no CFTC-regulated futures market for ${symbol}, so official institutional positioning is not published for it.` };
  const pos = getInstitutional(key);
  if (!pos) return { available: false, reason: 'CFTC data is loading or temporarily unavailable — it fills in automatically.' };
  return { available: true, ...pos };
}

function instSummary(symbol: string) {
  const key = cotKey(symbol);
  const pos = key ? getInstitutional(key) : null;
  if (!pos) return null;
  return { specNet: pos.speculators.net, specNetChange: pos.speculators.netChange, cotIndex52w: pos.speculators.cotIndex52w, longPct: pos.speculators.longPct, reportDate: pos.reportDate };
}

/** True while the core calendar feed has not loaded yet (first seconds after a cold start). */
function warming(s: MacroSnapshot): boolean {
  return !s.sources.some((x) => x.id === 'tradingview_calendar' && x.lastSuccess);
}

function overview(s: MacroSnapshot) {
  return { ...s, sources: [], methodologyVersion: undefined,
    limited: s.sources.some(x=>!['ok','retired','not_configured'].includes(x.status)),
    curve: latestCurve(), assets: s.assets.map(lite), warming: warming(s) };
}

/**
 * Serverless: let Vercel's edge serve the same answer to everyone for 20s and refresh it in the
 * background, so visitors almost never wait for a cold function. Long-running servers: no cache.
 */
function cacheHeaders(res: Response, s?: MacroSnapshot) {
  if (SERVERLESS && s && !warming(s)) res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=1800');
  else res.setHeader('Cache-Control', 'no-store');
}

function fail(res: Response, err: any) {
  console.warn('[Fundamentals] route error:', err?.message || err);
  if (!res.headersSent) res.status(503).json({ ok: false, error: 'The fundamentals engine is temporarily unavailable. Retrying automatically.' });
}

// Reuse the redacted public payload across readers of a single immutable generation.
const publicOverviews=new WeakMap<MacroSnapshot,{at:number;body:string}>()
/** GET /api/macro/overview — all assets (pillar level), pairs, correlations, releases, sources. */
macroRouter.get('/overview', async (_req: Request, res: Response) => {
  try {
    // On serverless each instance keeps its own source-health list; make sure the retail-sentiment
    // sources have been checked on THIS instance so the Data Audit never shows them as un-checked.
    // Long-running instances already refresh sentiment in the macro scheduler.
    const sentimentReady = SERVERLESS ? Promise.race([getSentiment().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]) : null;
    const [s] = await Promise.all([getSnapshot(), sentimentReady]);
    cacheHeaders(res, s);
    const hit=publicOverviews.get(s)
    if(hit&&Date.now()-hit.at<5000)return res.type('json').send(hit.body)
    const body=JSON.stringify({ok:true,data:overview(s)})
    publicOverviews.set(s,{at:Date.now(),body})
    res.type('json').send(body);
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/universe — lean list of every scored asset and pair for the Financial Universe map. */
macroRouter.get('/universe', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    cacheHeaders(res, s);
    res.json({ ok: true, data: buildUniverseMap(s) });
  } catch (err) { fail(res, err); }
});

macroRouter.get('/meeting-odds', async (_req:Request,res:Response)=>{
  const data=await meetingOdds()
  res.setHeader('Cache-Control','public, max-age=60')
  res.status(data?200:503).json({ok:!!data,data})
});

macroRouter.get('/mars-observations',async (_req:Request,res:Response)=>{
  const data=await mars()
  res.setHeader('Cache-Control','public, max-age='+(data.delayed?10:120))
  res.status(data.images.length?200:503).json(data)
})

macroRouter.get('/policy-yields/:currency',(req:Request,res:Response)=>{
  const data=bondHistory(String(req.params.currency))
  if(!data)return res.status(400).json({ok:false,error:'Unknown currency'})
  res.setHeader('Cache-Control','private, max-age='+(data.pending?2:60))
  return res.json({ok:true,data})
})

macroRouter.get('/policy-watch',async (_req:Request,res:Response)=>{
  try{
    void getSnapshot().catch(()=>{})
    const data=await loadPolicy(getAllEvents)
    const calendarAt=calendarLastFetch()
    if(!calendarAt||Date.now()-calendarAt>1800000)for(const bank of data.banks)bank.forecast=null
    res.setHeader('Cache-Control','private, max-age=30')
    res.json({ok:true,data:{...data,calendarAt}})
  }catch{res.status(503).json({ok:false,error:'Rates temporarily unavailable'})}
});

/** GET /api/macro/rate-drivers/USD — what comes out before the next rate decision, how often, how much it counts, and what could move the rate. */
const driverCache=new Map<string,{at:number;events:unknown;data:RateDrivers}>()
macroRouter.get('/rate-drivers/:currency',async (req:Request,res:Response)=>{
  const code=String(req.params.currency).toUpperCase()
  try{
    void getSnapshot().catch(()=>{})
    const events=getAllEvents(),now=Date.now(),old=driverCache.get(code)
    res.setHeader('Cache-Control','private, max-age=60')
    if(old&&old.events===events&&now-old.at<600000)return res.json({ok:true,data:{...old.data,calendarAt:calendarLastFetch()}})
    if(!events.length)return res.status(503).json({ok:false,error:'The calendar is still loading'})
    const two=code==='USD'?getCachedFred('DGS2'):getYield(code,'2Y'),tenor=two.length>=60?'2-year':'10-year'
    const rows=tenor==='2-year'?two:code==='USD'?getCachedFred('DGS10'):getYield(code,'10Y')
    const bank=(await loadPolicy(getAllEvents)).banks.find(b=>b.code===code)
    const data=rateDrivers(code,events,{tenor,source:code==='USD'?'US Treasury':yieldSourceOf(code),rows},bank?.rows||[],now)
    if(!data)return res.status(400).json({ok:false,error:'Unknown currency'})
    driverCache.set(code,{at:now,events,data})
    return res.json({ok:true,data:{...data,calendarAt:calendarLastFetch()}})
  }catch(e){console.warn('[Rate drivers]',(e as Error)?.message);return res.status(503).json({ok:false,error:'Rate indicators are not available right now'})}
});

macroRouter.get('/fed-rates', async (_req:Request,res:Response)=>{
  try{const data=await fedRates();res.setHeader('Cache-Control','public, max-age=30');res.json({ok:true,data})}
  catch{res.status(503).json({ok:false,error:'Official rate data unavailable'})}
});

/** GET /api/macro/scenario/presets — ready-made what-ifs plus every pillar a custom shock can target. */
macroRouter.get('/scenario/presets', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    cacheHeaders(res, s);
    const targets = s.assets.filter((a) => a.assetClass !== 'STOCKS' && a.score !== null).map((a) => ({
      symbol: a.symbol, name: a.name, assetClass: a.assetClass, score: a.score,
      pillars: a.pillars.filter((p) => p.indicators.length && p.score !== null).map((p) => ({ id: p.id, name: p.name, score: p.score })),
    })).filter((a) => a.pillars.length);
    res.json({ ok: true, data: { presets: PRESETS, targets, generatedAt: s.generatedAt } });
  } catch (err) { fail(res, err); }
});

/** POST /api/macro/scenario/run — { presetId } or { shocks:[{asset,pillar,delta}] } → what flips. */
macroRouter.post('/scenario/run', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as { presetId?: string; shocks?: unknown };
    let shocks: Shock[] = [];
    let title = 'Custom scenario';
    if (body.presetId) {
      const pr = PRESETS.find((p) => p.id === body.presetId);
      if (!pr) return res.status(400).json({ ok: false, error: 'Unknown scenario' });
      shocks = pr.shocks; title = pr.title;
    } else if (Array.isArray(body.shocks)) {
      shocks = body.shocks.slice(0, 20).map((x: any) => ({ asset: String(x?.asset || '').toUpperCase().slice(0, 12), pillar: String(x?.pillar || '').slice(0, 24), delta: Math.max(-100, Math.min(100, Number(x?.delta))) }));
    }
    if (!shocks.length) return res.status(400).json({ ok: false, error: 'Choose a scenario or add at least one shock' });
    const s = await getSnapshot();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, data: { title, generatedAt: s.generatedAt, ...runScenario(s, shocks) } });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/asset/:symbol — full drill-down (pillars → indicators → components). */
macroRouter.get('/asset/:symbol', async (req: Request, res: Response) => {
  try {
    const sym = fundamentalSymbol(String(req.params.symbol));
    let s = await getSnapshot();
    let a = s.assets.find((x) => x.symbol === sym);
    if (a && a.assetClass === 'STOCKS' && STOCKS.some((t) => t.ticker === sym) && a.pillars.some((p) => p.id !== 'macro' && p.score === null)) {
      s = await ensureStockLoaded(sym);
      a = s.assets.find((x) => x.symbol === sym) || a;
    }
    if (!a) return res.status(404).json({ ok: false, error: `Unknown asset ${sym}` });
    const mirrors: Record<string, AssetResult> = {};
    for (const p of a.pillars) {
      const ref = p.id === 'usd' ? 'USD' : p.id === 'yen' ? 'JPY' : p.id === 'macro' ? String(a.meta?.macroAsset || 'US500') : null;
      const m = ref ? s.assets.find((x) => x.symbol === ref) : null;
      if (ref && m) mirrors[ref] = m;
    }
    cacheHeaders(res, s);
    res.json({ ok: true, data: a, mirrors, institutional: institutionalFor(sym), generatedAt: s.generatedAt });
  } catch (err) { fail(res, err); }
});

/** A compact row for the picks lists. */
function pickRow(a: AssetResult) {
  const m = (a.meta || {}) as Record<string, string | number | null>;
  return {
    symbol: a.symbol, name: a.name, assetClass: a.assetClass, region: m.region ?? null, sector: m.sector ?? null, kind: m.kind ?? null,
    score: a.score, bullishPct: a.bullishPct, bearishPct: a.bearishPct, confidence: a.confidence, bias: a.bias,
    price: m.price ?? null, currency: m.currency ?? null, change1y: m.change1y ?? null, pe: m.pe ?? null, divYield: m.divYield ?? null, members: m.members ?? null, covered: m.covered ?? null,
    pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, score: p.score })),
    drivers: a.topDrivers.slice(0, 3).map((d) => ({ name: d.name, impact: d.impact })),
  };
}

/** Quality gate for a long-term "VIP" pick: strong score, solid data, no weak pillar, strong growth AND profitability. */
export function isVip(a: AssetResult): boolean {
  if (a.assetClass !== 'STOCKS' || a.score === null || a.score < 55 || a.confidence < 70) return false;
  const scored = a.pillars.filter((p) => p.score !== null && p.id !== 'macro');
  if (scored.some((p) => (p.score as number) <= -15)) return false;
  const g = a.pillars.find((p) => p.id === 'growth')?.score ?? null;
  const q = a.pillars.find((p) => p.id === 'profitability')?.score ?? null;
  return g !== null && q !== null && g >= 20 && q >= 20;
}

/** GET /api/macro/picks — long-term bullish / bearish stocks, indices, commodities and currencies (all from the live scores). */
macroRouter.get('/picks', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    const scored = s.assets.filter((a) => a.score !== null);
    const stocks = scored.filter((a) => a.assetClass === 'STOCKS');
    const byScore = (x: AssetResult, y: AssetResult) => (y.score as number) - (x.score as number);
    const regions = ['PK', 'ASIA', 'US', 'EU', 'GLOBAL'];
    const perRegion: Record<string, { bullish: ReturnType<typeof pickRow>[]; bearish: ReturnType<typeof pickRow>[] }> = {};
    for (const r of regions) {
      const list = stocks.filter((a) => a.meta?.region === r && a.confidence >= 40).sort(byScore);
      perRegion[r] = { bullish: list.filter((a) => (a.score as number) >= 10).slice(0, 12).map(pickRow), bearish: list.filter((a) => (a.score as number) <= -10).reverse().slice(0, 12).map(pickRow) };
    }
    const solid = stocks.filter((a) => a.confidence >= 50).sort(byScore);
    const idx = scored.filter((a) => a.assetClass === 'INDICES').sort(byScore);
    const com = scored.filter((a) => a.assetClass === 'COMMODITIES').sort(byScore);
    const fx = scored.filter((a) => a.assetClass === 'FOREX').sort(byScore);
    const cry = scored.filter((a) => a.assetClass === 'CRYPTO').sort(byScore);
    const meta = snapshotMeta();
    const have = new Set(s.assets.filter((a) => a.score !== null).map((a) => a.symbol));
    cacheHeaders(res, s);
    res.json({ ok: true, data: {
      generatedAt: s.generatedAt, dataAsOf: meta?.generatedAt ?? null, tracked: UNIVERSE.length + STOCKS.length, scoredStocks: stocks.length,
      criteria: {
        vip: 'Stocks only: score ≥ +55, confidence ≥ 70%, Growth and Profitability pillars both ≥ +20, and no scored pillar at or below −15.',
        strong: 'Score ≥ +60 (Strong Bullish) or ≤ −60 (Strong Bearish) with confidence ≥ 50%.',
      },
      vip: solid.filter(isVip).slice(0, 15).map(pickRow),
      strongBullish: solid.filter((a) => (a.score as number) >= 60).slice(0, 25).map(pickRow),
      strongBearish: [...solid].reverse().filter((a) => (a.score as number) <= -60).slice(0, 25).map(pickRow),
      regions: perRegion,
      indices: { bullish: idx.filter((a) => (a.score as number) >= 10).slice(0, 10).map(pickRow), bearish: [...idx].reverse().filter((a) => (a.score as number) <= -10).slice(0, 10).map(pickRow) },
      commodities: { bullish: com.filter((a) => (a.score as number) >= 10).map(pickRow), bearish: [...com].reverse().filter((a) => (a.score as number) <= -10).map(pickRow), all: com.map(pickRow) },
      forex: { all: fx.map(pickRow) },
      crypto: { all: cry.map(pickRow) },
      noFreeData: UNIVERSE.filter((u) => !have.has(u.s)).map((u) => ({ symbol: u.s, name: u.name, region: u.region, url: issuerLink(u.s) ?? (u.region === 'PK' ? `https://dps.psx.com.pk/company/${u.s}` : `https://finance.yahoo.com/quote/${encodeURIComponent(u.y)}`) })),
    } });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/pair/:symbol — pair + both legs in full. */
macroRouter.get('/pair/:symbol', async (req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    const sym = fundamentalSymbol(String(req.params.symbol));
    const p = s.pairs.find((x) => x.symbol === sym);
    if (!p) return res.status(404).json({ ok: false, error: `Unknown pair ${sym}` });
    const base = s.assets.find((x) => x.symbol === p.base) || null;
    const quote = s.assets.find((x) => x.symbol === p.quote) || null;
    cacheHeaders(res, s);
    const sent = await Promise.race([getSentiment().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 6000))]);
    const sentiment = sent ? { pair: sentimentFor(sent, p.symbol), base: sent.currencies.find((c) => c.currency === p.base) || null, quote: sent.currencies.find((c) => c.currency === p.quote) || null, updatedAt: sent.updatedAt } : null;
    res.json({ ok: true, data: p, base, quote, institutional: { base: institutionalFor(p.base), quote: institutionalFor(p.quote) }, sentiment, generatedAt: s.generatedAt });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/brief/:symbol — plain-language "why bullish / bearish" + outlook, English and Urdu, for any pair or asset. */
macroRouter.get('/brief/:symbol', async (req: Request, res: Response) => {
  try {
    const sym = fundamentalSymbol(String(req.params.symbol));
    let s = await getSnapshot();
    const pair = s.pairs.find((x) => x.symbol === sym);
    if (pair) {
      cacheHeaders(res, s);
      return res.json({ ok: true, data: pairBrief(pair, s.assets.find((x) => x.symbol === pair.base), s.assets.find((x) => x.symbol === pair.quote), s) });
    }
    let a = s.assets.find((x) => x.symbol === sym);
    if (a && a.assetClass === 'STOCKS' && STOCKS.some((t) => t.ticker === sym) && a.pillars.some((p) => p.id !== 'macro' && p.score === null)) {
      s = await ensureStockLoaded(sym); a = s.assets.find((x) => x.symbol === sym) || a;
    }
    if (!a) return res.status(404).json({ ok: false, error: `Unknown symbol ${sym}` });
    cacheHeaders(res, s);
    res.json({ ok: true, data: assetBrief(a, s) });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/outlook/:symbol — today / this week / long-term fundamental outlook for any pair or asset, plus a gamma-exposure overlay when available. */
async function outlookHandler(symbol: string, res: Response) {
  const s = await getSnapshot();
  const data = buildOutlook(s, fundamentalSymbol(symbol));
  if (!data) return res.status(404).json({ ok: false, error: `Unknown symbol ${symbol}` });
  const gs = gexSymbolFor(GEX_SYMBOLS, data.symbol);
  if (gs) {
    try {
      const g = await Promise.race([gexFor(gs), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('gex timeout')), 650))]);
      data.overlay = gexOverlay(g as any, data.display);
    } catch { data.overlay = [{ tone: 'neutral', en: 'Gamma exposure (GEX) is temporarily unavailable for this market — nothing is shown rather than made-up numbers.', ur: 'اس مارکیٹ کے لیے گیما ایکسپوژر (GEX) عارضی طور پر دستیاب نہیں — من گھڑت نمبر دکھانے کے بجائے کچھ نہیں دکھایا جاتا۔' }]; }
  }
  cacheHeaders(res, s);
  res.json({ ok: true, data });
}
macroRouter.get('/outlook/:symbol', async (req: Request, res: Response) => { try { await outlookHandler(String(req.params.symbol), res); } catch (err) { fail(res, err); } });
macroRouter.get('/gold-outlook', async (_req: Request, res: Response) => { try { await outlookHandler('XAUUSD', res); } catch (err) { fail(res, err); } });

/** GET /api/macro/sentiment — live trader positioning for FX, commodities, indices and crypto USDT pairs. */
macroRouter.get('/sentiment', async (_req: Request, res: Response) => {
  try {
    const data = await getSentiment();
    res.setHeader('Cache-Control', SERVERLESS ? 'public, s-maxage=60, stale-while-revalidate=1800' : 'no-store');
    res.json({ ok: true, data });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/rankings — strongest long-term and short-term bullish / bearish pairs. */
macroRouter.get('/rankings', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    const bySym = new Map(s.assets.map((a) => [a.symbol, a]));
    const rows = s.pairs.map((p) => {
      let lt: number | null; let basis: string[];
      if (p.assetClass === 'FOREX') {
        const b = longTermScore(bySym.get(p.base)), q = longTermScore(bySym.get(p.quote));
        lt = b.score !== null && q.score !== null ? Math.round(((b.score - q.score) / 2) * 10) / 10 : null;
        basis = Array.from(new Set([...b.pillars, ...q.pillars]));
      } else {
        const a = longTermScore(bySym.get(p.base)); lt = a.score; basis = a.pillars;
      }
      return { symbol: p.symbol, display: p.display, assetClass: p.assetClass, base: p.base, quote: p.quote, shortTerm: p.score, longTerm: lt, confidence: p.confidence, basis };
    });
    const ok = (k: 'longTerm' | 'shortTerm') => rows.filter((r) => r[k] !== null && r.confidence >= 25);
    const top = (k: 'longTerm' | 'shortTerm', dir: 1 | -1) => ok(k).filter((r) => (r[k] as number) * dir > 0).sort((a, b) => ((b[k] as number) - (a[k] as number)) * dir).slice(0, 12);
    const empty = !top('longTerm', 1).length && !top('longTerm', -1).length && !top('shortTerm', 1).length && !top('shortTerm', -1).length;
    // Right after a restart the scores exist but their confidence is still low (prices / COT not loaded yet): say so instead of showing "no pairs".
    if (empty) res.setHeader('Cache-Control', 'no-store'); else cacheHeaders(res, s);
    res.json({ ok: true, data: {
      warming: empty || warming(s),
      longTerm: { bullish: top('longTerm', 1), bearish: top('longTerm', -1) },
      shortTerm: { bullish: top('shortTerm', 1), bearish: top('shortTerm', -1) },
      // Every scored pair (for watchlists: any pair the user adds shows its fundamentals).
      all: rows.filter((r) => r.longTerm !== null || r.shortTerm !== null).map((r) => ({ symbol: r.symbol, display: r.display, longTerm: r.longTerm, shortTerm: r.shortTerm, confidence: r.confidence })),
      tradeDesk: fundamentalUniverse(s),
      method: 'Long-term = weighted structural pillars only (monetary policy, inflation, labour, growth, real rates, supply/demand, institutional COT positioning); risk mood, crowd sentiment and derivatives excluded. Pair = (base − quote) / 2. Short-term = full live score.',
      generatedAt: s.generatedAt,
    } });
  } catch (err) { fail(res, err); }
});

let lastForce = 0;
/** POST /api/macro/refresh — force a full re-pull of every source (max once / 60s). */
macroRouter.post('/refresh', async (_req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    if (now - lastForce < 60_000) {
      const s = await getSnapshot();
      return res.json({ ok: true, throttled: true, data: overview(s) });
    }
    lastForce = now;
    const run = refreshAndCompute(true);
    run.catch(() => undefined);
    // Bounded wait so serverless never hits its time limit; whatever is not done lands on the next poll.
    const s = await Promise.race([run, new Promise<MacroSnapshot>((r) => setTimeout(() => getSnapshot(Infinity).then(r), SERVERLESS ? 8_000 : 2_500))]);
    res.json({ ok: true, data: overview(s) });
  } catch (err) { fail(res, err); }
});

/**
 * GET /api/macro/audit — transparency report: for every asset, how many indicators are live / stale / missing
 * (and which), per-pillar coverage, and a cross-currency parity matrix so gaps and inconsistencies are visible.
 */
macroRouter.get('/audit', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    res.setHeader('Cache-Control', 'no-store');
    const rows = s.assets.map((a) => {
      const inds = a.pillars.flatMap((p) => (p.indicators || []).map((i) => ({ pillar: p.id, ...i })));
      const count = (st: string) => inds.filter((i) => i.status === st).length;
      return {
        symbol: a.symbol, name: a.name, assetClass: a.assetClass, score: a.score, bias: a.bias, confidence: a.confidence,
        indicators: inds.length, live: count('live'), stale: count('stale'), missing: count('missing'),
        gaps: inds.filter((i) => i.status !== 'live').map((i) => ({ pillar: i.pillar, name: i.name, status: i.status, observedAt: i.observation?.releasedAt ?? null })),
        pillars: a.pillars.map((p) => ({ id: p.id, name: p.name, weight: p.weight, coverage: p.coverage, score: p.score })),
      };
    });
    const ccys = rows.filter((r) => r.assetClass === 'FOREX');
    const names = Array.from(new Set(s.assets.filter((a) => a.assetClass === 'FOREX').flatMap((a) => a.pillars.flatMap((p) => (p.indicators || []).map((i) => i.name)))));
    const parity = names.map((n) => ({
      indicator: n,
      byCurrency: Object.fromEntries(s.assets.filter((a) => a.assetClass === 'FOREX').map((a) => {
        const hit = a.pillars.flatMap((p) => p.indicators || []).find((i) => i.name === n);
        return [a.symbol, hit ? hit.status : 'n/a'];
      })),
    }));
    res.json({ ok: true, generatedAt: s.generatedAt, assets: rows, currencyParity: parity, currencyCount: ccys.length });
  } catch (err) { fail(res, err); }
});

/** GET /api/macro/diagnostics — source health + calendar titles not mapped to any indicator. */
macroRouter.get('/diagnostics', async (_req: Request, res: Response) => {
  try {
    const s = await getSnapshot();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, methodologyVersion:s.methodologyVersion, serverless: SERVERLESS, warming: warming(s), sources: s.sources, unmatchedCalendarTitles: unmatchedCalendarTitles(), generatedAt: s.generatedAt });
  } catch (err) { fail(res, err); }
});
