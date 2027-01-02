import { requestCalculation } from './requestCalculation';
/**
 * Vela scripting engine that runs a PRIVATE indicator on the server.
 *
 * The chart only knows an indicator by reference (`ppfx:<scriptId>`). Bars go up, the drawn
 * output (plots, labels, boxes, tables, strategy fills…) comes back — the Pine source never
 * reaches the browser. `request.security` series are loaded here from the app's own feed when
 * the server asks for them, then the run completes on the server.
 */
import { authInit, pineLib, setIndicatorStatus } from './pineLibrary';
import { getStoredUser } from '../../utils/authClient';
import { chartWindow, historyChanged } from './sbtWindow';
import { executeSbt, markSubmittedBar, provisional } from './sbtPreview';

// Broker switches recreate the chart. Reuse safe schemas only within the same account and release.
const preparedByScope = new Map<string, Promise<any>>();
const loadingSeries=new Map<string,Promise<any[]>>();
const recentSeries=new Map<string,{expires:number;rows:any[]}>();
const isSbtIndicator = (id: string) => /\bSBT\b/i.test(pineLib.get().scripts.find((s) => s.id === id)?.name || '');
/** Statistics panels (SBT model table, win-rate / trade-statistics box) are never shown on the chart; the small status box stays. */
const STATS_TABLE = /WIN RATE|Total R\b|Avg R\b|\bSkipped\b|Zone R\b|TP\/Hurdle|\bTrades\b|\bBull\b[\s\S]*\bBear\b/i;
const tableText = (t: any) => { try { return (t?.cells || []).flat().map((c: any) => String(c?.text ?? '')).join(' | '); } catch { return ''; } };
export const dropStatsTables = (tables: any) => (Array.isArray(tables) ? tables.filter((t) => !STATS_TABLE.test(tableText(t))) : tables);
/** Local (worker) engine too: the same statistics panels are stripped from every model before it reaches the chart. */
/** Lightweight chart: no SBT 6 model drawings and no entry / stop / target / exit markers — fewer objects to draw, faster to apply. */
const HEAVY = /SBT ?6\b|\bRR ?1:\d|\blot\b|\bTP\b|\bSL\b|\bTP ?\d|Target|\bExit\b|\bBE\b|\b(BUY|SELL) L\d/i;
const lean = (arr: any) => (Array.isArray(arr) ? arr.filter((x) => { try { return !HEAVY.test(JSON.stringify(x)); } catch { return true; } }) : arr);
export const leanModel = (m: any) => {
  if (!m) return m;
  const o: any = { ...m };
  if (Array.isArray(m.tables)) o.tables = dropStatsTables(m.tables);
  for (const k of ['labels', 'boxes', 'lines', 'polylines', 'linefills', 'priceLines']) if (Array.isArray(m[k])) o[k] = lean(m[k]);
  if (Array.isArray(m.series)) o.series = m.series.filter((x: any) => { try { return !(x?.kind !== 'line' && HEAVY.test(JSON.stringify(x?.title ?? '') + JSON.stringify(x?.style?.text ?? ''))); } catch { return true; } });
  if ('trades' in m) o.trades = [];
  return o;
};
/** Retain the indicator's exact coordinates and make its markings legible on the chart. */
export const sbtChartModel = (model: any) => {
  if (!model) return model;
  const larger = (size: string | number) => typeof size === 'number' ? Math.max(12, size) :
    ['auto', 'tiny', 'small'].includes(size) || !size ? 'normal' : size;
  return {
    ...model,
    labels: model.labels?.map((label: any) => label.text
      ? { ...label, size: larger(label.size), bold: true, ...(label.style === 'none' ? { style: 'text_outline' } : {}) }
      : label),
    boxes: model.boxes?.map((box: any) => ({
      ...box, ...(box.text ? { textSize: larger(box.textSize), bold: true } : {}),
      borderWidth: box.borderColor && box.borderWidth > 0 ? Math.max(2, box.borderWidth) : box.borderWidth,
    })),
    lines: model.lines?.map((line: any) => line.invisible ? line : { ...line, width: Math.max(2, line.width || 1) }),
    tables: dropStatsTables(model.tables),
  };
};
export const withoutStatsPanels = (handlers: any, sbt = false) => ({
  ...handlers, onModel: (m: any) => handlers.onModel(sbt ? sbtChartModel(m) : leanModel(m)),
});

let warmed = false;
/** Compile every strategy on the server in the background (once per visit), so clicking one later skips the compile wait. */
export function warmPine(scripts: Array<{ id: string }>) {
  if (warmed || !scripts.length) return;
  warmed = true;
  const idle = (f: () => void) => (typeof (window as any).requestIdleCallback === 'function' ? (window as any).requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 800));
  idle(async () => {
    for (const sc of scripts) {
      try { await fetch('/api/pine/prepare', authInit({ method: 'POST', body: JSON.stringify({ id: sc.id, instanceId: `warm-${sc.id}` }) })); } catch { /* best effort */ }
    }
  });
}

export const REMOTE_LANG = 'ppfx';
export const remoteRef = (id: string) => `ppfx:${id}`;
const idOf = (source: string) => source.replace(/^ppfx:/, '');

const MAX_BARS = 5000;
const QUICK_BARS = 1200;
const TICK_RERUN_MS = 20_000;

type Handlers = { onModel(m: any): void; onError?(e: Error): void; onWarning?(w: any): void; onAlert?(a: any): void; onDone?(): void };

type SeriesHint = { symbol: string; timeframe: string; range?: { from?: number; to?: number; limit?: number } };

// Accept legacy JSON and incremental responses, including split UTF-8 characters.
export async function readChartResult(response: Response, paint: (model:any, ready?:boolean, stage?:string)=>void) {
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson'))
    return response.json().catch(() => ({ok:false,error:'HTTP '+response.status}));
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    for (;;) {
      const {done,value} = await reader.read();
      pending += decoder.decode(value,{stream:!done});
      const records = pending.split('\n');
      pending = done ? '' : records.pop()!;
      for (const line of records) {
        if (!line.trim()) continue;
        const part = JSON.parse(line);
        if (!part.ok || !part.previewBars) return part;
        if (part.stage) paint(part.model, true, part.stage); else if (part.ready) paint(part.model, true); else paint(part.model);
      }
      if (done) throw new TypeError('Incomplete chart stream');
    }
  } finally { reader.releaseLock(); }
}

export class RemotePineEngine {
  readonly language = REMOTE_LANG;
  readonly capabilities = { streaming: false, visibleRange: true, inputs: true, props: true };
  private readonly preparing = preparedByScope;

  constructor(
    private readonly broker = '',
    private readonly currentMarket?: () => { symbol: string; timeframe: string } | undefined,
    private readonly onFirstSbtModel?: (symbol: string, timeframe: string, cached: boolean) => void,
    private readonly resolveFeed?: (ticker:string) => string,
    private readonly previewStatus?: (text:string) => void,
  ) {}

  private scope(id: string) {
    const { scripts } = pineLib.get();
    return JSON.stringify([getStoredUser()?.id, this.broker, id, scripts.find(script => script.id === id)?.updatedAt]);
  }

  preloadShown() {
    const { shown, scripts, isAdmin } = pineLib.get();
    const script = scripts.find(row => shown.includes(row.id) && /\bSBT\b/i.test(row.name));
    if (script && !(isAdmin && script.source)) {
      void this.prepare(remoteRef(script.id), `ind_${script.id}`).catch(() => {});
    }
  }

  prepare(source: string, instanceId: string): Promise<any> {
    const id = idOf(source);
    const scope = this.scope(id);
    const key = JSON.stringify([scope, instanceId]);
    let pending = this.preparing.get(key);
    if (!pending) {
      pending = this.loadPrepared(id, instanceId, scope).then(prepared => {
        // Retain a successful preload just long enough for the chart to attach.
        setTimeout(() => { if(this.preparing.get(key)===pending)this.preparing.delete(key); }, 30_000);
        return prepared;
      }).catch(error => {
        this.preparing.delete(key);
        throw error;
      });
      if(this.preparing.size>=48)this.preparing.delete(this.preparing.keys().next().value!);
      this.preparing.set(key, pending);
    }
    return pending;
  }

  private async loadPrepared(id: string, instanceId: string, scope: string) {
    const schema = pineLib.get().scripts.find(s=>s.id===id)?.schema;
    if(schema && instanceId === 'ind_'+id) {
      return {...structuredClone(schema.prepared), reactsToViewport:true, token:{id, instanceId, scope, needs:schema.needs as SeriesHint[]}};
    }
    const r = await requestCalculation(authInit({ method: 'POST', signal: AbortSignal.timeout(15_000), body: JSON.stringify({ id, instanceId }) }), '/api/pine/prepare');
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `Indicator unavailable (HTTP ${r.status})`);
    return { ...j.prepared, reactsToViewport:isSbtIndicator(id) || j.prepared?.reactsToViewport, token: { id, instanceId, scope, needs: j.needs as SeriesHint[] | undefined } };
  }

  execute(req: any, handlers: Handlers) {
    const { id, instanceId, scope } = req.prepared.token as { id: string; instanceId: string; scope: string };
    if (isSbtIndicator(id) && pineLib.get().shown.includes(id))
      setIndicatorStatus(id,{kind:'busy',text:'Calculating SBT for '+req.market.symbol+' · '+req.market.timeframe});
    return executeSbt((request, callbacks, cached) => this.runSession(request, callbacks, cached), req, handlers, {
      scope, instanceId, currentMarket: this.currentMarket,startWorkerEarly:isSbtIndicator(id),
      snapshotStatus: isSbtIndicator(id) ? this.previewStatus : undefined,
      onFirstModel: isSbtIndicator(id) ? this.onFirstSbtModel : undefined,
    });
  }

  private runSession(req: any, handlers: Handlers, cached?: boolean) {
    const { id, instanceId, needs } = req.prepared.token as { id: string; instanceId: string; needs?: SeriesHint[] };
    let inputs = { ...(req.inputs || {}) };
    let props = { ...(req.props || {}) };
    let stopped = false;
    let previewVisible = false;
    let running = false;
    let dirty = false;
    let refine=false;
    let leftEdge: number | undefined = req.visibleRange?.left;
    let expanded = false;
    let panTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    const retry = () => {
      if (stopped || retries >= 2 || !isSbtIndicator(id)) return false;
      retryTimer = setTimeout(() => { if (!stopped) void run(); }, ++retries * 1800);
      return true;
    };
    let lastRunAt = 0;
    let lastAttemptAt = 0;
    let lastBarTime = 0;
    let ctrl: AbortController | null = null;
    let waitingForHistory = req.historyState === 'backfill';
    const reportFailure = (error: Error) => {
      if (previewVisible || cached) this.previewStatus?.('SBT preview only · Full calculation failed. Retry the indicator.');
      setIndicatorStatus(id, { kind: 'error', text: error.message });
      handlers.onError?.(error);
    };

    const chartSymbol = String(req.market.symbol).toUpperCase();
    const bareSymbol = chartSymbol.replace(/^[^:]+:/, '');
    const brokerFeed = isSbtIndicator(id) && this.resolveFeed && chartSymbol.startsWith('TRADINGVIEW:')
      ? this.resolveFeed(bareSymbol) : undefined;
    const compact = (b: any) => [b.time, b.open, b.high, b.low, b.close, b.volume ?? 0];
    const seriesCache = recentSeries;
    const getSeries = async (need: SeriesHint, prefetch = false):Promise<readonly [string,any[]]> => {
      const symbol = (need.symbol === '$SYM' ? bareSymbol : need.symbol).toUpperCase();
      const key = symbol + '|' + need.timeframe;
      const range = prefetch ? { limit: Math.min(MAX_BARS, Math.max(1500, need.range?.limit || 0)) } : (need.range || {});
      const cacheKey = JSON.stringify([this.scope(id), chartSymbol, key, range]);
      const cached = seriesCache.get(cacheKey);
      if (cached && cached.expires > Date.now()) return [key, cached.rows] as const;
      try {
        const feedSymbol = symbol === bareSymbol ? chartSymbol : symbol;
        let work=loadingSeries.get(cacheKey);
        if(!work){
          work=Promise.resolve(req.fetchSeries?.(feedSymbol,need.timeframe,range)).then(rows=>(rows||[]).slice(-MAX_BARS).map(compact));
          loadingSeries.set(cacheKey,work);
          const clear=()=>loadingSeries.delete(cacheKey);
          work.then(clear,clear);
        }
        const rows=await work;
        if (rows.length) {
          seriesCache.set(cacheKey, { rows, expires: Date.now() + 15_000 });
          if (seriesCache.size > 32) seriesCache.delete(seriesCache.keys().next().value!);
        }
        return [key, rows] as const;
      } catch {
        return [key, []] as const;
      }
    };
    const showPreview = this.previewStatus;
    let firstRound = true;
    let lastDelivered = '';
    // The result that is on the chart. The server answers "still the same" instead of sending 80 KB that would be drawn again.
    let shown: { mark: string; for: string } | null = null;
    let deliveredAt = 0;
    const run = async () => {
      if (stopped) return;
      if (running) { dirty = true; return; }
      clearTimeout(retryTimer);
      running = true; dirty = false;
      try {
        const all = (req.getBars?.() || req.bars || []) as any[];
        const base = chartWindow(isSbtIndicator(id),inputs);
        // Vela reports the visible edges in epoch milliseconds. Start before
        // reaching the last calculated bar and expand only once per market.
        if (base === QUICK_BARS && leftEdge && all.length > QUICK_BARS &&
            leftEdge <= all[all.length - QUICK_BARS + 120].time) expanded = true;
        const limit = expanded ? MAX_BARS : base;
        const quick=!expanded&&isSbtIndicator(id)&&!inputs.useDR&&inputs.visWin!==false&&limit>QUICK_BARS&&firstRound&&all.length>QUICK_BARS;
        const bars = all.slice(quick ? -QUICK_BARS : -limit).map(compact);
        if (!bars.length) { waitingForHistory = true; return; }
        waitingForHistory = false;
        // Backfill often appends only older history. Do not send the same private calculation twice.
        const signature = isSbtIndicator(id) ? JSON.stringify([bars,inputs,props]) : '';
        if (signature && signature === lastDelivered && Date.now()-deliveredAt < TICK_RERUN_MS) return;
        lastAttemptAt = Date.now();
        lastBarTime = bars[bars.length - 1][0] as number;
        const preview = !cached && !previewVisible && !!showPreview && (firstRound || retries > 0) && isSbtIndicator(id) && !inputs.useDR && inputs.visWin!==false && bars.length > 360;
        // A prepared result can answer any first paint, including charts too short for the 240-candle preview.
        const stream = preview || (!cached && !previewVisible && !!showPreview && firstRound && isSbtIndicator(id) && !expanded);
        firstRound = false;
        const settings = JSON.stringify([inputs, props, bars.length]);
        const have = shown?.for === settings ? shown.mark : undefined;
        const series: Record<string, any[]> = {};
        if (!brokerFeed && isSbtIndicator(id) && needs?.length) {
          const hints = needs.filter(n => n.symbol === '$SYM').slice(0,4);
          // Give parallel history reads time to complete before paying for
          // a full Pine pass. Failed reads still go through explicit needs.
          const ready = new Map<string,any[]>();
          const preload = Promise.all(hints.map(async n => {
            const [key,rows] = await getSeries(n,true);
            if (rows.length) ready.set(key,rows);
          }));
          let deadline: ReturnType<typeof setTimeout> | undefined;
          try {
            // Slow speculative hints must not block the first request. Explicit
            // series needs below still wait for the real provider response.
            await Promise.race([preload, new Promise(resolve => { deadline = setTimeout(resolve, 4000); })]);
          } finally { clearTimeout(deadline); }
          if(stopped)return;
          for(const [key,rows] of ready) series[key]=rows;
        }
        for (let round = 0; round < 4 && !stopped; round++) {
          ctrl = new AbortController();
          const r = await requestCalculation(authInit({
            method: 'POST',
            signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(preview ? 125_000 : 105_000)]),
            body: JSON.stringify({ id, brokerFeed, preview, stream, have, market: { symbol: req.market.symbol, timeframe: req.market.timeframe, symbolInfo: req.market.symbolInfo }, bars, inputs, props, series }),
          }));
          const j = await readChartResult(r, (model, ready, stage) => {
            if (stopped || !stream || !model) return;
            const partial = {...sbtChartModel(model),id:instanceId};
            markSubmittedBar(partial,bars[bars.length-1]);
            provisional.add(partial);
            previewVisible = true;
            showPreview?.(stage === 'structure' ? 'SBT levels ready · Reading the other timeframes for the structure panel' : ready ? 'SBT ready · Updating to the live candle' : 'SBT preview · 240 candles · Levels may change while history loads');
            handlers.onModel(partial);
          });
          if (stopped) return;
          if (!j.ok) {
            if ((j.retryable || [502,503,504].includes(r.status)) && retry()) return;
            reportFailure(Object.assign(new Error(j.error || 'The indicator failed to run.'), { line: j.line ?? null }));
            return;
          }
          if (j.need?.length) {
            const required = await Promise.all((j.need as SeriesHint[]).map(n => getSeries(n)));
            if (stopped) return;
            if (isSbtIndicator(id) && required.some(([,rows]) => !rows.length)) {
              if (!retry()) reportFailure(new Error('Required timeframe history is unavailable. Please retry.'));
              return;
            }
            for (const [key, rows] of required) series[key] = rows;
            continue;
          }
          if (j.same) {
            retries = 0; lastDelivered = signature; deliveredAt = lastRunAt = Date.now();
            if (previewVisible || cached) { previewVisible = false; showPreview?.(''); }
            if (pineLib.get().shown.includes(id)) setIndicatorStatus(id, { kind: 'ok', text: 'Indicator is on the chart' });
            return;
          }
          for (const w of j.warnings || []) handlers.onWarning?.({ message: w });
          for (const a of j.alerts || []) handlers.onAlert?.(a);
          const out = { ...(isSbtIndicator(id) ? sbtChartModel(j.model) : leanModel(j.model)), id: instanceId };
          if (isSbtIndicator(id)) markSubmittedBar(out, bars[bars.length - 1]);
          if (j.previewBars) {
            provisional.add(out);
            previewVisible = true;
            showPreview?.('SBT preview · 240 candles · Levels may change while history loads');
            handlers.onModel(out);
            dirty = true;
            refine = true;
            return;
          }
          if (previewVisible || cached) { previewVisible = false; showPreview?.(''); }
          retries = 0;
          handlers.onModel(out);
          lastDelivered = signature;
          shown = j.mark ? { mark: j.mark, for: settings } : null;
          deliveredAt = Date.now();
          if (pineLib.get().shown.includes(id)) setIndicatorStatus(id, { kind: 'ok', text: 'Indicator is on the chart' });
          handlers.onDone?.();
          lastRunAt = Date.now();
          if (quick) {dirty = true; refine=true;} // follow up with the full-history run
          return;
        }
        if (!stopped) reportFailure(new Error('Missing indicator history. Retry this timeframe.'));
      } catch (err: any) {
        if (!stopped && err?.name !== 'AbortError') {
          if ((err?.name === 'TimeoutError' || err instanceof TypeError) && retry()) return;
          reportFailure(new Error(err?.name === 'TimeoutError' ? 'The indicator calculation timed out. It will retry on the next update.' : 'Could not reach the indicator server. It will retry on the next update.'));
        }
      } finally {
        running = false;
        // Avoid queuing an expensive history pass for a chart the user just left.
        if (dirty && !stopped) {
          const deferred=refine;refine=false;
          setTimeout(()=>{if(dirty&&!running&&!stopped)void run()},deferred?120:35);
        }
      }
    };

    // Run at once on the bars already on screen (fast first paint), then again when the full history lands.
    queueMicrotask(()=>void run());
    const resize=()=>{if(!stopped){expanded=false;leftEdge=undefined;firstRound=false;void run()}};
    if(isSbtIndicator(id))window.addEventListener(historyChanged,resize);

    return {
      stop() { stopped = true; if (previewVisible || cached) showPreview?.(''); clearTimeout(panTimer); clearTimeout(retryTimer); window.removeEventListener(historyChanged,resize); try { ctrl?.abort(); } catch { /* ignore */ } },
      update(nextInputs: Record<string, any>, nextProps?: Record<string, any>) {
        inputs = { ...inputs, ...(nextInputs || {}) };
        if (nextProps) props = { ...props, ...nextProps };
        run();
      },
      setVisibleRange(range: {left:number;right:number}) {
        if (stopped || expanded || !isSbtIndicator(id)) return;
        leftEdge = range.left;
        clearTimeout(panTimer);
        const bars = req.getBars?.() ?? req.bars;
        if (chartWindow(true,inputs) === QUICK_BARS && bars.length > QUICK_BARS &&
            range.left > 0 && range.left <= bars[bars.length - QUICK_BARS + 120].time) {
          panTimer = setTimeout(() => { if (!stopped && !expanded) void run(); }, 100);
        }
      },
      notifyBars(reason?: 'backfill' | 'complete') {
        if (reason === 'backfill') {
          if (isSbtIndicator(id) && !running && !lastAttemptAt) void run();
          return;
        }
        if (reason === 'complete') { waitingForHistory = false; run(); return; }
        if (waitingForHistory && (!isSbtIndicator(id) || lastAttemptAt)) return;
        // Live tick: re-run on every new bar, otherwise at most every 20 s.
        const all = (req.getBars?.() || []) as any[];
        const t = all.length ? all[all.length - 1].time : 0;
        if (t && (t !== lastBarTime || Date.now() - Math.max(lastRunAt, lastAttemptAt) > TICK_RERUN_MS)) run();
      },
    };
  }
}
