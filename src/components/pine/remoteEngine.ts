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

/** The SBT indicator's own right-hand "models" table is not shown on the chart (everything else it draws stays). */
const hidesTables = (id: string) => /\bSBT\b/i.test(pineLib.get().scripts.find((s) => s.id === id)?.name || '');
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
export const withoutStatsPanels = (handlers: any) => ({ ...handlers, onModel: (m: any) => handlers.onModel(leanModel(m)) });
/** Last model per indicator + pair + timeframe: shown instantly on the next visit while the fresh run is on its way. */
const modelCache = new Map<string, any>();
const rememberModel = (k: string, m: any) => { modelCache.delete(k); modelCache.set(k, m); if (modelCache.size > 16) modelCache.delete(modelCache.keys().next().value as string); };

/**
 * Speed: the server asks for extra series (other timeframes/symbols) in rounds, and every round re-runs the script.
 * We remember what each indicator asked for last time and fetch it up-front (in parallel), so the next run — after a pair
 * or timeframe switch — usually needs one round instead of several.
 */
type NeedTpl = { symbol: string; timeframe: string; range?: any };
const needTemplates = new Map<string, NeedTpl[]>();
const SYM = '$SYM';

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
const QUICK_BARS = 800;
const TICK_RERUN_MS = 20_000;

type Handlers = { onModel(m: any): void; onError?(e: Error): void; onWarning?(w: any): void; onAlert?(a: any): void; onDone?(): void };

export class RemotePineEngine {
  readonly language = REMOTE_LANG;
  readonly capabilities = { streaming: false, visibleRange: false, inputs: true, props: true };

  constructor(private readonly broker = '') {}

  private scope(id: string) {
    const { scripts } = pineLib.get();
    return JSON.stringify([getStoredUser()?.id, this.broker, id, scripts.find(script => script.id === id)?.updatedAt]);
  }

  async prepare(source: string, instanceId: string): Promise<any> {
    const id = idOf(source);
    const scope = this.scope(id);
    const r = await fetch('/api/pine/prepare', authInit({ method: 'POST', signal: AbortSignal.timeout(15_000), body: JSON.stringify({ id, instanceId }) }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `Indicator unavailable (HTTP ${r.status})`);
    if (Array.isArray(j.needs) && j.needs.length && !needTemplates.has(scope)) needTemplates.set(scope, j.needs);
    return { ...j.prepared, token: { id, instanceId, scope } };
  }

  execute(req: any, handlers: Handlers) {
    const { id, instanceId, scope } = req.prepared.token as { id: string; instanceId: string; scope: string };
    let inputs = { ...(req.inputs || {}) };
    let props = { ...(req.props || {}) };
    let stopped = false;
    let running = false;
    let dirty = false;
    let lastRunAt = 0;
    let lastAttemptAt = 0;
    let lastBarTime = 0;
    let ctrl: AbortController | null = null;
    const series: Record<string, any[]> = {};
    let waitingForHistory = req.historyState === 'backfill';
    const reportFailure = (error: Error) => {
      setIndicatorStatus(id, { kind: 'error', text: error.message });
      handlers.onError?.(error);
    };

    const keyOf = (symbol: string, timeframe: string) => `${String(symbol).toUpperCase()}|${timeframe}`;
    const prefetch = async () => {
      const tpl = needTemplates.get(scope);
      if (!tpl?.length || !req.fetchSeries) return;
      await Promise.all(tpl.map(async (n) => {
        const symbol = n.symbol === SYM ? req.market.symbol : n.symbol;
        const k = keyOf(symbol, n.timeframe);
        if (series[k]) return;
        try {
          const rows = await req.fetchSeries(symbol, n.timeframe, n.range || {});
          series[k] = (rows || []).slice(-MAX_BARS * 2).map((b: any) => [b.time, b.open, b.high, b.low, b.close, b.volume ?? 0]);
        } catch { /* the normal round will ask again */ }
      }));
    };
    const remember = (need: any[]) => {
      const cur = needTemplates.get(scope) || [];
      for (const n of need) {
        const t: NeedTpl = { symbol: String(n.symbol).toUpperCase() === String(req.market.symbol).toUpperCase() ? SYM : String(n.symbol), timeframe: n.timeframe, range: n.range };
        if (!cur.some((c) => c.symbol === t.symbol && c.timeframe === t.timeframe)) cur.push(t);
      }
      needTemplates.set(scope, cur);
    };
    let firstRound = true;
    const mkey = () => JSON.stringify([scope, String(req.market.symbol).toUpperCase(), req.market.timeframe, inputs, props]);
    { const hit = modelCache.get(mkey()); if (hit) setTimeout(() => { if (!stopped && !lastRunAt) handlers.onModel({ ...hit, id: instanceId }); }, 0); }
    const run = async () => {
      if (stopped) return;
      if (running) { dirty = true; return; }
      running = true; dirty = false;
      try {
        const all = (req.getBars?.() || req.bars || []) as any[];
        const quick = firstRound && all.length > QUICK_BARS; // first paint: a short run on the newest bars, then the full history right after
        const bars = all.slice(quick ? -QUICK_BARS : -MAX_BARS).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume ?? 0]); // compact rows: half the upload
        if (!bars.length) return;
        lastAttemptAt = Date.now();
        lastBarTime = bars[bars.length - 1][0] as number;
        if (firstRound) { firstRound = false; await prefetch(); if (stopped) return; }
        for (let round = 0; round < 4 && !stopped; round++) {
          ctrl = new AbortController();
          const r = await fetch('/api/pine/run', authInit({
            method: 'POST',
            signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(35_000)]),
            body: JSON.stringify({ id, market: { symbol: req.market.symbol, timeframe: req.market.timeframe, symbolInfo: req.market.symbolInfo }, bars, inputs, props, series }),
          }));
          const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
          if (stopped) return;
          if (!j.ok) {
            reportFailure(Object.assign(new Error(j.error || 'The indicator failed to run.'), { line: j.line ?? null }));
            return;
          }
          if (j.need?.length) {
            remember(j.need);
            if (!req.fetchSeries) { for (const n of j.need) series[`${String(n.symbol).toUpperCase()}|${n.timeframe}`] = []; continue; }
            await Promise.all(j.need.map(async (n: any) => {
              let rows: any[] = [];
              try { rows = await req.fetchSeries(n.symbol, n.timeframe, n.range || {}); } catch { rows = []; }
              series[`${String(n.symbol).toUpperCase()}|${n.timeframe}`] = (rows || []).slice(-MAX_BARS * 2).map((b: any) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume ?? 0 }));
            }));
            continue;
          }
          for (const w of j.warnings || []) handlers.onWarning?.({ message: w });
          for (const a of j.alerts || []) handlers.onAlert?.(a);
          const out = { ...leanModel(j.model), ...(hidesTables(id) ? { tables: [] } : {}), id: instanceId };
          rememberModel(mkey(), out);
          handlers.onModel(out);
          if (pineLib.get().shown.includes(id)) setIndicatorStatus(id, { kind: 'ok', text: 'Indicator is on the chart' });
          handlers.onDone?.();
          lastRunAt = Date.now();
          if (quick) dirty = true; // follow up with the full-history run
          return;
        }
      } catch (err: any) {
        if (!stopped && err?.name !== 'AbortError') {
          reportFailure(new Error(err?.name === 'TimeoutError' ? 'The indicator calculation timed out. It will retry on the next update.' : 'Could not reach the indicator server. It will retry on the next update.'));
        }
      } finally {
        running = false;
        if (dirty && !stopped) setTimeout(run, 50);
      }
    };

    // Run at once on the bars already on screen (fast first paint), then again when the full history lands.
    setTimeout(run, 0);

    return {
      stop() { stopped = true; try { ctrl?.abort(); } catch { /* ignore */ } },
      update(nextInputs: Record<string, any>, nextProps?: Record<string, any>) {
        inputs = { ...inputs, ...(nextInputs || {}) };
        if (nextProps) props = { ...props, ...nextProps };
        run();
      },
      setVisibleRange() { /* not viewport dependent */ },
      notifyBars(reason?: 'backfill' | 'complete') {
        if (reason === 'backfill') { if (Date.now() - lastRunAt > 4000) run(); return; }
        if (reason === 'complete') { waitingForHistory = false; run(); return; }
        if (waitingForHistory) return;
        // Live tick: re-run on every new bar, otherwise at most every 20 s.
        const all = (req.getBars?.() || []) as any[];
        const t = all.length ? all[all.length - 1].time : 0;
        if (t !== lastBarTime || Date.now() - Math.max(lastRunAt, lastAttemptAt) > TICK_RERUN_MS) run();
      },
    };
  }
}
