import type { Candle, Tf } from '../../history/historyService.js';
import { dukaBefore, yahooAny } from '../../history/historyService.js';
import { archiveBefore } from '../../history/archive.js';
import { feedFor } from '../../routes/copilotRoutes.js';
import { analyseRegime } from '../../routes/radarRoutes.js';
import { atr, ema, rsi, type Bar } from './strategyEngine.js';

/** Live data for Prime's agents: prices with their source and age, computed readings, web search and news. Nothing here is estimated. */
const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timed out')), ms))]);
export const cleanSymbol = (s: unknown) => { const t = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); return ({ GOLD: 'XAUUSD', SILVER: 'XAGUSD', OIL: 'USOIL', BITCOIN: 'BTCUSD', BTCUSDT: 'BTCUSD', ETHUSDT: 'ETHUSD', NASDAQ: 'US100', NAS100: 'US100' } as Record<string, string>)[t] ?? t; };

export async function loadBars(symbol: string, tf: Tf, count: number): Promise<{ bars: Bar[]; source: string }> {
  const f = feedFor(symbol); if (!f) throw new Error(`${symbol || 'That symbol'} is not covered. Use a major forex pair, XAUUSD, XAGUSD, USOIL, UKOIL, US30, US100, US500, GER40, UK100, JP225, BTCUSD or ETHUSD.`);
  const now = Date.now(); const conv = (c: Candle[]) => c.map((x) => ({ t: x.timestamp, o: x.open, h: x.high, l: x.low, c: x.close, v: x.volume ?? 0 }));
  const tries: Array<[string, () => Promise<Candle[]>]> = [
    ...(f.duka ? [
      ['Dukascopy', async () => (await within(dukaBefore(f.duka!, tf, now, count, 7_000), 8_000)).candles],
      ['Dukascopy archive', async () => (await within(archiveBefore(symbol, tf, now, count, undefined, 9_000), 10_000))?.candles ?? []],
    ] as Array<[string, () => Promise<Candle[]>]> : []),
    [`Yahoo ${f.yahoo}`, async () => (await within(yahooAny(f.yahoo, tf, now, count), 12_000)).candles],
  ];
  let best: { bars: Bar[]; source: string } | null = null;
  for (const [source, get] of tries) { try { const bars = conv(await get()); if (bars.length >= Math.min(count, 200) * 0.9) return { bars, source }; if (!best || bars.length > best.bars.length) best = { bars, source }; } catch { /* next source */ } }
  if (best?.bars.length) return best; throw new Error(`No price source answered for ${symbol}.`);
}
const r2 = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(7)) : null);
export async function marketView(symbol: string) {
  const rows = await Promise.all((['d1', 'h4', 'h1'] as Tf[]).map(async (tf) => {
    try {
      const { bars, source } = await loadBars(symbol, tf, 220); const c = bars.map((b) => b.c), n = c.length - 1; const e20 = ema(c, 20)[n], e50 = ema(c, 50)[n]; const last20 = bars.slice(-21, -1);
      const reg: any = tf === 'd1' ? analyseRegime(bars.map((b) => ({ timestamp: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }))) : null;
      return { timeframe: tf, close: r2(c[n]), lastCandleUtc: new Date(bars[n].t).toISOString().slice(0, 16), trend: e20 > e50 ? 'EMA20 above EMA50 (up)' : 'EMA20 below EMA50 (down)', ema20: r2(e20), ema50: r2(e50), rsi14: Math.round(rsi(c, 14)[n]), atr14: r2(atr(bars, 14)[n]), high20: r2(Math.max(...last20.map((b) => b.h))), low20: r2(Math.min(...last20.map((b) => b.l))), ...(reg ? { regime: reg.regime } : {}), source };
    } catch (e: any) { return { timeframe: tf, error: String(e?.message || e) }; }
  }));
  if (rows.every((x) => 'error' in x)) throw new Error((rows[0] as any).error); return { symbol, readings: rows, note: 'Calculated from real candles. Check lastCandleUtc: weekends and some sources lag.' };
}

const SEARCHERS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
export interface Found { title: string; url: string; date?: string }
/** Google Search through the app's Gemini connection; when that is not available, the open GDELT news index. */
export async function webSearch(ai: any | null, query: string, signal?: AbortSignal, f: typeof fetch = fetch): Promise<{ via: string; summary: string; results: Found[] }> {
  if (ai) for (const model of SEARCHERS) { // the light models search just as well and leave the few answers of the big ones for writing
    if (signal?.aborted) throw new Error('stopped');
    try {
      const r: any = await within(ai.models.generateContent({ model, contents: `Search the web and report what current, reliable sources say. State dates. If the sources do not answer it, say so. Question: ${JSON.stringify(query)}`, config: { temperature: 0, tools: [{ googleSearch: {} }] } }), 25_000);
      const results = (r?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).map((c: any) => ({ title: String(c?.web?.title || '').slice(0, 140), url: String(c?.web?.uri || '') })).filter((x: Found) => x.url.startsWith('https://')).slice(0, 10);
      if (results.length) return { via: 'Google Search', summary: String(r.text || '').slice(0, 2500), results };
    } catch { /* the next one */ }
  }
  const r = await f(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${query.replace(/[^\p{L}\p{N}\s"-]/gu, ' ').trim()} sourcelang:english`)}&mode=artlist&maxrecords=10&format=json&sort=hybridrel&timespan=3m`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000) });
  const text = await r.text(); let j: any = null; try { j = JSON.parse(text); } catch { /* it did not accept the words */ }
  const results = (j?.articles ?? []).filter((x: any) => String(x?.url).startsWith('https://')).map((x: any) => ({ title: String(x.title || '').slice(0, 140), url: String(x.url), date: String(x.seendate || '').slice(0, 8) }));
  if (results.length) return { via: 'GDELT news index (last 3 months)', summary: '', results };
  const w = await f(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query.slice(0, 200))}&srlimit=5&format=json&origin=*`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000), headers: { 'User-Agent': 'PrimePipOperator/1.0' } }).then((x) => x.json()).catch(() => null) as any;
  const wiki = (w?.query?.search ?? []).map((x: any) => ({ title: String(x.title).slice(0, 120), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(x.title).replace(/ /g, '_'))}` })); if (!wiki.length && !j) throw new Error('The web search did not accept this. Use fewer, simpler words.'); return { via: wiki.length ? 'Wikipedia' : 'GDELT news index (last 3 months)', summary: '', results: wiki };
}
