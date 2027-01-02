import {retainWindow} from '../chartAnalysis/brokerArchive'
import {readWindow,rememberWindow} from '../chartAnalysis/chartWindows';
import { getStoredUser } from '../../utils/authClient';
/** Data + symbol helpers shared by the Pine main chart and the Pine Editor. */
import type { DataProvider, OHLCV } from '@luxalgo/vela';
import { CATALOG, FullHistoryDatafeed, PRO_PERIODS, type CatalogEntry } from '../chartAnalysis/fullHistoryDatafeed';
import { priceAlerts } from './priceAlerts';
import { authInit } from './pineLibrary';

export const titleOf = (src: string) => (src.match(/(?:indicator|strategy|library)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/)?.[1] || 'Untitled script').slice(0, 60);

// ───────────────────────────── symbol / timeframe mapping
const ALIAS: Record<string, string> = { SPX500: 'US500', NAS100: 'US100', BRENT: 'UKOIL' };
export const catalogFor = (sym: string) => { const c = sym.replace(/^[A-Z_]+:/, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return CATALOG.find((e) => e.ticker === (ALIAS[c] || c)); };
export function chartCatalogFor(symbol: string, broker?: string): CatalogEntry | undefined {
  const known = catalogFor(symbol);
  if (known || broker !== 'FOREXCOM') return known;
  const ticker = symbol.replace(/^FOREXCOM:/i, '').replace('/', '').toUpperCase();
  if (!/^[A-Z]{6}$/.test(ticker)) return undefined;
  const base = ticker.slice(0, 3);
  const quote = ticker.slice(3);
  const currencies = Intl.supportedValuesOf('currency');
  if (base === quote || !currencies.includes(base) || !currencies.includes(quote)) return undefined;
  return { ticker, name: `${base}/${quote}`, shortName: ticker, market: 'forex', exchange: 'FOREX.com', pricePrecision: quote === 'JPY' ? 3 : 5, volumePrecision: 0 };
}
/** TradingView interval (1, 5, 60, 240, D, W, M) → Vela timeframe (same notation). */
export const velaTf = (iv: string) => ({ '1': '1', '3': '3', '5': '5', '15': '15', '30': '30', '60': '60', '120': '120', '180': '180', '240': '240', D: 'D', '1D': 'D', W: 'W', '1W': 'W', M: 'M', '1M': 'M' } as Record<string, string>)[iv] || '60';
export const PERIOD_TEXT: Record<string, string> = { '1': '1m', '3': '3m', '5': '5m', '15': '15m', '30': '30m', '60': '1H', '120': '2H', '240': '4H', D: 'D', W: 'W', M: 'M' };
export const normTf = (tf: string) => {
  const t = String(tf).trim().replace(/H$/, 'h');
  const m = t.match(/^(\d+)\s*([mhdwM]?)$/);
  if (m) { const n = Number(m[1]); const u = m[2]; if (u === 'h') return String(n * 60); if (u === 'd') return 'D'; if (u === 'w') return 'W'; if (u === 'M') return 'M'; return String(n); }
  return t.toUpperCase().replace(/^1/, '');
};

/** Where each instrument's data really comes from (shown on the chart instead of a generic label). */
export const sourceOf = (ticker: string): 'binance' | 'dukascopy' => (CATALOG.find((e) => e.ticker === ticker)?.binance ? 'binance' : 'dukascopy');
export const SOURCE_LABEL = { dukascopy: 'Dukascopy', binance: 'Binance' } as const;
/** The chart symbol for a ticker, pinned to its real venue, e.g. DUKASCOPY:EURUSD, BINANCE:BTCUSDT. */
export const venueSymbol = (ticker: string) => `${sourceOf(ticker).toUpperCase()}:${ticker}`;

/** Vela data provider backed by the app's full-history feed (same data as Unlimited Charts / replay). */
// Speed: bars just loaded for a pair/timeframe are kept for a minute, and a request already in flight is shared,
// so flipping between pairs (or re-opening one) paints at once instead of re-downloading the history.
const BARS_TTL = 60_000;
const barsCache = new Map<string, { at: number; bars: OHLCV[] }>();
type HistoryJob = { controller: AbortController; promise: Promise<OHLCV[]>; latest?: OHLCV[]; listeners: Set<(bars: OHLCV[])=>void> };
const barsInflight = new Map<string, HistoryJob>();
export function prewarmBars(ticker: string, timeframe: string, limit = 1500) {
  try { void makeProvider(sourceOf(ticker)).getBars(ticker, timeframe, { limit } as any); } catch { /* ignore */ }
}

/** After the chart is up, quietly pre-loads the most-used pairs (one at a time, only while idle) so switching to them is instant. */
export function prewarmPopular(current: string, timeframe: string, limit: number, extra: string[] = []): () => void {
  const nav: any = navigator;
  if (nav.connection?.saveData) return () => {};
  const want = [...extra, 'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'NAS100', 'US30', 'GBPJPY', 'AUDUSD', 'USDCAD']
    .filter((t, i, a) => a.indexOf(t) === i && t !== current && CATALOG.some((e) => e.ticker === t)).slice(0, 8);
  let stopped = false; let timer = 0;
  const next = () => {
    if (stopped) return;
    const t = want.shift(); if (!t) return;
    if (!document.hidden) prewarmBars(t, timeframe, limit);
    timer = window.setTimeout(next, 2500);
  };
  timer = window.setTimeout(next, 4000);
  return () => { stopped = true; window.clearTimeout(timer); };
}

export function makeProvider(source: 'dukascopy' | 'binance' = 'dukascopy', onHistory?: BrokerFeedStatus): DataProvider {
  const fetchBarsRaw = async (ticker: string, timeframe: string, range: any, onBatch?: (bars: OHLCV[]) => void, signal?: AbortSignal) => {
    const entry = CATALOG.find((e) => e.ticker === ticker.replace(/^[A-Z]+:/i, '').toUpperCase());
    const text = PERIOD_TEXT[normTf(timeframe)];
    const period = PRO_PERIODS.find((p) => p.text === text);
    if (!entry || !period) return [];
    let cursor = range.to ?? Date.now() + 60_000;
    const want = range.limit ?? 0;
    const all = new Map<number, OHLCV>();
    const sorted = () => {
      let bars = [...all.values()].filter((b) => range.from === undefined || b.time >= range.from).sort((a, b) => a.time - b.time);
      if (want > 0 && bars.length > want) bars = bars.slice(-want);
      return bars;
    };
    // A fresh feed per request (the feed keeps paging state). Big pages: 2,000 bars per request.
    for (let page = 0; page < 12 && !signal?.aborted; page++) {
      const feed = new FullHistoryDatafeed(() => {});
      feed.pageSize = Math.min(page === 0 ? 1500 : 2500, want || 2500);
      let rows: any[] = [];
      for (let attempt = 0; attempt < 2 && !rows.length && !signal?.aborted; attempt++) {
        try { rows = (await feed.getHistoryKLineData(entry as any, period, 0, cursor)) || []; } catch { rows = []; }
      }
      feed.destroy();
      if (!rows.length || signal?.aborted) break;
      for (const r of rows) if (r.timestamp < (range.to ?? Infinity) + 1) all.set(r.timestamp, { time: r.timestamp, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume ?? 0 });
      onBatch?.(sorted());
      const oldest = rows[0].timestamp;
      if (oldest >= cursor) break; // no progress
      cursor = oldest - 1;
      const coveredFrom = range.from !== undefined && oldest <= range.from;
      const enough = want > 0 && all.size >= want;
      if (coveredFrom || enough || (range.from === undefined && !want)) break;
    }
    return sorted();
  };
  const fetchBars = async (ticker: string, timeframe: string, range: any, onBatch?: (bars: OHLCV[]) => void, signal?: AbortSignal): Promise<OHLCV[]> => {
    if (signal?.aborted) return [];
    const latest = range.to === undefined && range.from === undefined;
    if (!latest) return fetchBarsRaw(ticker, timeframe, range, onBatch, signal);
    const key = `${ticker.replace(/^[A-Z]+:/i, '').toUpperCase()}|${normTf(timeframe)}|${range.limit ?? 0}`;
    const hit = barsCache.get(key);
    if (hit && Date.now() - hit.at < BARS_TTL && hit.bars.length) { const copy = [...hit.bars]; onBatch?.(copy); return copy; }
    let job = barsInflight.get(key);
    if (!job) {
      const created: HistoryJob = { controller:new AbortController(), listeners: new Set(), promise: Promise.resolve([]) };
      barsInflight.set(key, created);
      created.promise = fetchBarsRaw(ticker, timeframe, range, batch => {
        created.latest = batch;
        for (const deliver of created.listeners) deliver(batch.slice());
      }, created.controller.signal).then(rows => {
        if (rows.length && !created.controller.signal.aborted) {
          barsCache.delete(key);
          barsCache.set(key, {at:Date.now(),bars:rows});
          if (barsCache.size > 24) barsCache.delete(barsCache.keys().next().value!);
        }
        return rows;
      }).finally(() => { if (barsInflight.get(key) === created) barsInflight.delete(key); });
      job = created;
    }
    const notify = (batch: OHLCV[]) => { if (!signal?.aborted) onBatch?.(batch); };
    const cancel = () => {
      job.listeners.delete(notify);
      if (!job.listeners.size && barsInflight.get(key) === job) {
        barsInflight.delete(key);
        job.controller.abort();
      }
    };
    signal?.addEventListener('abort',cancel,{once:true});
    job.listeners.add(notify);
    try {
      if (job.latest) notify(job.latest.slice());
      const result = await job.promise;
      return signal?.aborted ? [] : result.slice();
    } finally { signal?.removeEventListener('abort',cancel); job.listeners.delete(notify); }
  };
  return {
    info: () => ({ name: source, displayName: SOURCE_LABEL[source], capabilities: {} }) as any,
    getBars: (ticker, timeframe, range) => fetchBars(ticker, timeframe, range),
    /** Paints the first page at once, then fills the rest of the history behind it. */
    async getBarsProgressive(ticker: string, timeframe: string, range: any, onBatch: (bars: OHLCV[]) => void, opts?: { signal?: AbortSignal }) {
      const result = await fetchBars(ticker, timeframe, range, onBatch, opts?.signal);
      if (!opts?.signal?.aborted && range.from === undefined && range.to === undefined)
        onHistory?.(ticker.replace(/^[A-Z]+:/i, '').toUpperCase(), normTf(timeframe), result.length ? null : 'History unavailable. Please retry.');
      return result;
    },
    /** True live stream: Binance WebSocket for crypto, a 5-second poll for everything else. Also feeds price alerts. */
    subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void) {
      const t = ticker.replace(/^[A-Z]+:/i, '').toUpperCase();
      const entry = CATALOG.find((e) => e.ticker === t);
      const period = PRO_PERIODS.find((p) => p.text === PERIOD_TEXT[normTf(timeframe)]);
      if (!entry || !period) return () => {};
      const feed = new FullHistoryDatafeed(() => {});
      feed.subscribe(entry as any, period, (k: any) => {
        if (!k) return;
        onBar({ time: k.timestamp, open: k.open, high: k.high, low: k.low, close: k.close, volume: k.volume ?? 0 });
        try { priceAlerts.tick(t, k.close); } catch { /* ignore */ }
      });
      return () => { try { feed.unsubscribe(entry as any, period); feed.destroy(); } catch { /* ignore */ } };
    },
    async listSymbols() {
      return CATALOG.filter((e) => (e.binance ? 'binance' : 'dukascopy') === source).map((e) => ({ ticker: e.ticker, description: e.name, type: e.market === 'forex' ? 'forex' : e.market === 'crypto' ? 'crypto' : e.market === 'stocks' ? 'stock' : e.market === 'indices' ? 'index' : 'commodity' })) as any;
    },
    async getSymbolInfo(ticker: string) {
      const e = CATALOG.find((x) => x.ticker === ticker.replace(/^[A-Z]+:/i, '').toUpperCase()) as CatalogEntry | undefined;
      const p = e?.pricePrecision ?? 2;
      return { ticker, exchange: SOURCE_LABEL[source], description: e?.name || ticker, type: e?.market || 'forex', currency: e?.market === 'crypto' ? 'USDT' : 'USD', mintick: Number((10 ** -p).toFixed(p)), pricescale: 10 ** p, timezone: 'Etc/UTC', session: e?.market === 'crypto' ? '24x7' : '24x5' } as any;
    },
  } as DataProvider;
}


/**
 * Data provider for the "TradingView" chart: the broker's own candles from TradingView's public feed (through the app's server),
 * so the chart can show any broker's prices while every marking is kept by the app's own drawing layer.
 */
const brokerBarsCache = new Map<string, { at: number; bars: OHLCV[] }>();
// Retain a warm chart only while the same venue supplies overlapping updates.
export function joinBrokerTail(history:OHLCV[], updates:OHLCV[]) {
  const last=history.at(-1);
  if (!last || updates.length<2) return;
  const overlap=updates.findIndex(b=>b.time===last.time);
  if (overlap<0 || updates[overlap].open!==last.open) return;
  for(let i=1;i<updates.length;i++) if(updates[i].time<=updates[i-1].time)return;
  const start=history.length-1-overlap;
  if(start<0 || updates.slice(0,overlap).some((b,i)=>b.time!==history[start+i].time))return;
  return history.slice(0,start).concat(updates).slice(-history.length);
}
let deferPreloadsUntil=0;
const brokerPreviews = new Map<string, Promise<OHLCV[]>>();
type BarsRange = { limit?: number; from?: number; to?: number };
type BrokerFeedStatus = (symbol: string, timeframe: string, error: string | null) => void;

export function makeTvProvider(feedFor: (ticker: string) => string, onHistory?: BrokerFeedStatus, onLoad?: (symbol: string, timeframe: string) => void, context?: () => boolean): DataProvider {
  const base = makeProvider('dukascopy');
  const feedSymbol = (ticker: string) => {
    const symbol = ticker.toUpperCase().replace(/^TRADINGVIEW:/, '');
    return symbol.includes(':') ? symbol : feedFor(symbol);
  };
  const requestBars = async (symbol: string, timeframe: string, count: number, signal?: AbortSignal): Promise<OHLCV[]> => {
    const timeout = AbortSignal.timeout(14_000);
    const q = new URLSearchParams({ symbol, tf: normTf(timeframe), count: String(count) });
    if (count >= 300) q.set('format','rows');
    if (count === 1200 && context?.()) q.set('context','sbt');
    const began=Date.now();
    const response = await fetch(`/api/tv/bars?${q}`, authInit({ signal: signal ? AbortSignal.any([signal, timeout]) : timeout }))
      .finally(()=>{if(Date.now()-began>1800)deferPreloadsUntil=Date.now()+60_000;});
    const data = await response.json().catch(() => null);
    signal?.throwIfAborted();
    if (!response.ok || !data?.ok || !Array.isArray(data.bars) || !data.bars.length) {
      // Headers can arrive before the body times out. A 200 here previously
      // skipped both the retry and the shorter same-feed history fallback.
      const transient = response.ok && (!data || data.ok === true);
      throw Object.assign(new Error(data?.error || (data ? 'The selected feed returned no candles.' : 'The candle download was interrupted.')), {status:transient ? 502 : response.status});
    }
    if (Array.isArray(data.bars[0])) return data.bars.map(([time,open,high,low,close,volume]:number[]) => ({time,open,high,low,close,volume}));
    return data.bars;
  };
  const get = async (symbol:string, timeframe:string, count:number, signal?:AbortSignal) => {
    try { return await requestBars(symbol,timeframe,count,signal); }
    catch (err:any) {
      if (signal?.aborted || count <= 5 || /invalid symbol|symbol unavailable|unknown symbol/i.test(err.message) ||
          (err.status && ![502,503,504].includes(err.status))) throw err;
      return requestBars(symbol,timeframe,count,signal);
    }
  };
  const historySize = (range: BarsRange) => range.from!==undefined||range.to!==undefined?5000:Math.max(50, Math.min(5000, range.limit || 1500));
  const load = async (symbol: string, timeframe: string, count: number, range: BarsRange, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const market = `${getStoredUser()?.id ?? "guest"}|${symbol}|${normTf(timeframe)}|`;
    const key = `${market}${count}`;
    const shared=JSON.stringify([getStoredUser()?.id,symbol,normTf(timeframe)])
    const hit = brokerBarsCache.get(key);
    const now = Date.now();
    let bars = hit && now - hit.at < 60_000 ? hit.bars : null;
    if (!bars && range.from === undefined && range.to === undefined) {
      let freshest = 0;
      for (const [candidate, cached] of brokerBarsCache) {
        if (!candidate.startsWith(market) || now - cached.at >= 60_000 || cached.bars.length < count || cached.at <= freshest) continue;
        bars = cached.bars.slice(-count);
        freshest = cached.at;
      }
    }
    if(!bars&&range.from===undefined&&range.to===undefined)bars=readWindow(shared,count)?.bars??null
    if (!bars) {
      if (count >= 800) {
        let pending = brokerPreviews.get(key);
        if (!pending) {
          pending = get(symbol, timeframe, count).finally(() => brokerPreviews.delete(key));
          brokerPreviews.set(key, pending);
        }
        bars = await pending;
      } else {
        bars = await get(symbol, timeframe, count, signal);
      }
      signal?.throwIfAborted();
      // Never restore an older snapshot after switching between history sizes.
      // A fresh large window already satisfies smaller requests via slice().
      for (const [other, saved] of brokerBarsCache) {
        if (other.startsWith(market) && saved.bars.length<=bars.length && saved.bars.at(-1)!.time <= bars.at(-1)!.time) {
          brokerBarsCache.delete(other);
        }
      }
      brokerBarsCache.delete(key);
      brokerBarsCache.set(key, { at: Date.now(), bars });
      rememberWindow(shared,bars);
      if (brokerBarsCache.size > 32) brokerBarsCache.delete(brokerBarsCache.keys().next().value!);
    }
    if(count===5000&&symbol.startsWith('FOREXCOM:')){
      bars=await retainWindow(shared,bars)
      signal?.throwIfAborted()
    }
    if (range.from === undefined && range.to === undefined) return bars.slice();
    return bars.filter(bar => bar.time >= (range.from ?? -Infinity) && bar.time <= (range.to ?? Infinity));
  };
  return {
    ...base,
    info: () => ({ name: 'tradingview', displayName: 'TradingView', capabilities: {} }) as any,
    async getSymbolInfo(ticker: string) {
      const info = await base.getSymbolInfo!(ticker.replace(/^TRADINGVIEW:/i, ''));
      const resolved = feedSymbol(ticker);
      const exchange = resolved.split(':')[0];
      const entry = chartCatalogFor(resolved, exchange) ?? catalogFor(ticker);
      const quote = entry?.market === 'forex' ? entry.ticker.slice(3) : info?.currency;
      const pricescale = entry ? 10 ** entry.pricePrecision : undefined;
      return { ...info, ticker, exchange, currency: quote, ...(pricescale ? { pricescale, mintick: 1 / pricescale } : {}) };
    },
    async getBars(ticker, timeframe, range) {
      const symbol = feedSymbol(ticker);
      try {
        const bars = await load(symbol, timeframe, historySize(range), range);
        if (range.from === undefined && range.to === undefined) onHistory?.(symbol, normTf(timeframe), null);
        return bars;
      } catch (error) {
        if (range.from === undefined && range.to === undefined) onHistory?.(symbol, normTf(timeframe), error instanceof Error ? error.message : 'The selected feed is unavailable.');
        throw error;
      }
    },
    async getBarsProgressive(ticker: string, timeframe: string, range: BarsRange, onBatch: (bars: OHLCV[]) => void, opts?: { signal?: AbortSignal }) {
      const symbol = feedSymbol(ticker);
      const signal = opts?.signal;
      const size = historySize(range);
      const firstSize = range.from === undefined && range.to === undefined ? Math.min(1200, size) : size;
      const fullHit = brokerBarsCache.get(`${getStoredUser()?.id ?? "guest"}|${symbol}|${normTf(timeframe)}|${size}`);
      if (signal?.aborted) return [];
      if (range.from === undefined && range.to === undefined) onLoad?.(symbol, normTf(timeframe));
      if (range.from === undefined && range.to === undefined && fullHit && firstSize < size && Date.now() - fullHit.at < 60_000) {
        onHistory?.(symbol, normTf(timeframe), null);
        if (fullHit.bars.length > firstSize) {
          const latest = fullHit.bars.slice(-firstSize);
          onBatch(latest);
          await new Promise<void>(resolve => {
            // Let the short history reach the screen before processing the full cached chart.
            const fallback = window.setTimeout(resolve, 34);
            requestAnimationFrame(() => requestAnimationFrame(() => { window.clearTimeout(fallback); resolve(); }));
          });
          if (signal?.aborted) return [];
        }
        return size===5000&&symbol.startsWith('FOREXCOM:')?retainWindow(JSON.stringify([getStoredUser()?.id,symbol,normTf(timeframe)]),fullHit.bars):fullHit.bars.slice();
      }
      let bars: OHLCV[];
      try {
        const primary=load(symbol,timeframe,firstSize,range,signal)
        // Only race a lightweight same-feed preview when the first window stalls.
        // Never let a late preview replace a complete chart or a different market.
        const viewer=getStoredUser()?.id
        let complete=false
        const preview=firstSize===1200&&range.from===undefined&&range.to===undefined?setTimeout(()=>{
          if(complete||signal?.aborted||getStoredUser()?.id!==viewer)return
          void load(symbol,timeframe,300,range,signal).then(rows=>{
            if(!complete&&!signal?.aborted&&getStoredUser()?.id===viewer&&rows.length)onBatch(rows)
          }).catch(()=>{})
        },1250):undefined
        try{bars=await primary}finally{complete=true;clearTimeout(preview)}
      } catch (error) {
        if (!signal?.aborted && firstSize > 300 && error instanceof Error && !/invalid symbol|symbol unavailable|unknown symbol/i.test(error.message) && (!(error as any)?.status || [502,503,504].includes((error as any).status))) {
          try {
            const recent = await load(symbol,timeframe,300,range,signal);
            if (signal?.aborted) return [];
            onBatch(recent);
            onHistory?.(symbol,normTf(timeframe),"Partial history. Reload to retry the full chart.");
            return recent;
          } catch { /* report original failure */ }
        }
        if (!signal?.aborted) onHistory?.(symbol, normTf(timeframe), error instanceof Error ? error.message : 'The selected feed is unavailable.');
        return [];
      }
      if (signal?.aborted) return [];
      onHistory?.(symbol, normTf(timeframe), null);
      onBatch(bars);
      if (size === firstSize) return bars;
      try {
        // Let the study request start first. Skip deep history on a transient selection.
        if (signal) await new Promise(resolve => setTimeout(resolve, 60));
        if (signal?.aborted) return [];
        const full = await load(symbol, timeframe, size, range, signal);
        if (!signal?.aborted && full.length >= bars.length) {
          // Vela paints the returned batch on completion. Avoid painting 5,000 bars twice.
          if (!signal) onBatch(full);
          return full;
        }
      } catch { /* Keep the candles already shown if additional history is unavailable. */ }
      return bars;
    },
    subscribe(ticker: string, timeframe: string, onBar: (bar: OHLCV) => void) {
      const symbol = feedSymbol(ticker);
      const viewer = getStoredUser()?.id ?? 'guest';
      const prefix = viewer+'|'+symbol+'|'+normTf(timeframe)+'|';
      const controller = new AbortController();
      let polling = false;
      const tick = async () => {
        if (polling || controller.signal.aborted || document.hidden) return;
        polling = true;
        try {
          const started=Date.now();
          const bars = await get(symbol, timeframe, 3, controller.signal);
          if (controller.signal.aborted) return;
          if ((getStoredUser()?.id ?? 'guest')!==viewer) return;
          for(const [key,snapshot] of brokerBarsCache){
            if(!key.startsWith(prefix)||snapshot.at>started||started-snapshot.at>90_000)continue;
            const merged=joinBrokerTail(snapshot.bars,bars);
            if (merged) brokerBarsCache.set(key,{at:started,bars:merged});
          }
          for (const bar of bars) onBar(bar);
          const last = bars.at(-1);
          if (last) priceAlerts.tick(ticker.replace(/^[^:]+:/, '').toUpperCase(), last.close);
        } catch { /* Retry on the next poll. */ }
        finally { polling = false; }
      };
      const id = window.setInterval(tick, 4000);
      return () => { controller.abort(); window.clearInterval(id); };
    },
  } as DataProvider;
}

/** Prefetch only likely selections after the initial chart has painted. */
export function prewarmBrokerTimeframes(symbol: string, current: string, alternatives: string[] = []) {
  if (document.hidden || (navigator as any).connection?.saveData) return () => {};
  // Only warm higher timeframes for a different market once, never for each interval.
  const provider = makeTvProvider(() => symbol);
  const otherMarket = makeTvProvider(() => symbol, undefined, undefined, () => true);
  const frames = ['60', '240', '15', '5', '1'].filter(tf => tf !== current);
  const next = [
    ...frames.slice(0, 1).map(timeframe => ({ symbol, timeframe })),
    ...[...new Set(alternatives)].filter(other => other !== symbol).slice(0, 2).map(other => ({ symbol: other, timeframe: current })),
    ...frames.slice(1).map(timeframe => ({ symbol, timeframe })),
  ];
  let canceled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const loadNext = async () => {
    if (canceled || document.hidden || !next.length || Date.now()<deferPreloadsUntil) return;
    const started = Date.now();
    const slow = /2g|3g/.test((navigator as any).connection?.effectiveType || '');
    await Promise.all(next.splice(0, 1).map(target =>
      (target.symbol === symbol || slow ? provider : otherMarket).getBars(target.symbol, target.timeframe, { limit: 1200 }).catch(() => [])));
    if(Date.now()-started>1800){deferPreloadsUntil=Date.now()+60_000;return}
    if (!canceled && next.length) timer = setTimeout(loadNext, slow ? 550 : 240);
  };
  // Broker context is resolved on the server. Defer speculative pairs until idle.
  timer = setTimeout(loadNext, 2000);
  return () => { canceled = true; clearTimeout(timer); };
}

// Warm the first visible window on deliberate hover. Foreground requests share this promise.
let hover:ReturnType<typeof setTimeout>|undefined;
export function primeMarket(symbol: string, timeframe: string, sbt: boolean) {
  const provider = makeTvProvider(() => symbol, undefined, undefined, () => sbt);
  void provider.getBars(symbol, timeframe, {limit:1200}).catch(() => {});
}

export function warmSelection(symbol:string,timeframe:string,sbt=false){
  clearTimeout(hover);
  if(!symbol||document.hidden||(navigator as any).connection?.saveData)return;
  hover=setTimeout(() => {
    primeMarket(symbol,timeframe,sbt);
  }, 65);
}
