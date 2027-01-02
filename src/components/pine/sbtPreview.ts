import type { PineWorkerEngine } from '@luxalgo/vela-pinets';
import { chartWindow } from './sbtWindow';
import { getStoredUser } from '../../utils/authClient';

type Execute = PineWorkerEngine['execute'];
type Request = Parameters<Execute>[0];
type Handlers = Parameters<Execute>[1];

const previews = new Map<string, { at: number; model: Parameters<Handlers['onModel']>[0] }>();
// Bind each remote result to the candle submitted, even if ticks arrived in flight.
export const provisional = new WeakSet<object>();
const submitted = new WeakMap<object, string>();
export function markSubmittedBar(model: object, values: unknown[]) {
  submitted.set(model, JSON.stringify(values));
}
/** The key holds the candle, so a drawing is never shown for another one. Within that candle it stays useful for half an hour. */
const PREVIEW_TTL = 30 * 60_000;

/** Paint the last matching SBT result while the engine refreshes it. */
export function executeSbt(
  execute: (req: Request, handlers: Handlers, cached?: boolean) => ReturnType<Execute>,
  req: Request,
  handlers: Handlers,
  { scope, instanceId, currentMarket, startWorkerEarly = false, onFirstModel, snapshotStatus }: {
    scope: string;
    instanceId: string;
    currentMarket?: () => { symbol: string; timeframe: string } | undefined;
    snapshotStatus?: (text:string)=>void;
    startWorkerEarly?: boolean;
    onFirstModel?: (symbol: string, timeframe: string, cached: boolean) => void;
  },
) {
  const viewer = getStoredUser()?.id;
  const latestBar = () => {
    const bar = (req.getBars?.() ?? req.bars).at(-1);
    return bar && JSON.stringify([bar.time,bar.open,bar.high,bar.low,bar.close,bar.volume ?? 0]);
  };
  const windowSize = chartWindow(true, req.inputs ?? {});
  const key = (time: string) => JSON.stringify([
    viewer, scope, windowSize, req.market.symbol, req.market.timeframe, req.market.chartStyle,
    req.market.session, req.inputs, req.props, time,
  ]);
  let time = latestBar();
  const candleKey = (snapshot:string) => key('candle:'+JSON.parse(snapshot)[0]);
  function find(snapshot?:string) {
    if (!viewer || !snapshot) return;
    const exact = previews.get(key(snapshot));
    if (exact && Date.now()-exact.at < PREVIEW_TTL) return {model:exact.model,exact:true};
    if (!snapshotStatus) return;
    const recent = previews.get(candleKey(snapshot));
    if (recent && Date.now()-recent.at < PREVIEW_TTL) return {model:recent.model,exact:false};
  }
  let showingSnapshot = false;
  const clearSnapshot = () => { if (showingSnapshot) snapshotStatus?.(''); showingSnapshot=false; };
  let hit = find(time);
  let stopped = false;
  let rendered = false;
  let measured = false;
  let settingsChanged = false;
  const active = () => {
    const market = currentMarket?.();
    return !stopped && (!market || (market.symbol === req.market.symbol && market.timeframe === req.market.timeframe));
  };
  const first = (cached: boolean) => {
    if (measured) return;
    measured = true;
    onFirstModel?.(req.market.symbol, req.market.timeframe, cached);
  };

  // Vela attaches the returned session before it processes a model.
  function paintCached() {
    if (!hit) return;
    if (active() && latestBar() === time && !rendered && !settingsChanged) {
      if (!hit.exact) {
        showingSnapshot = true;
        snapshotStatus?.(provisional.has(hit.model)
          ? 'Previous SBT preview · 240 candles · Updating live levels'
          : "Previous SBT snapshot · Updating live levels");
      }
      handlers.onModel({ ...hit.model, id: instanceId });
      if (hit.exact) first(true);
    }
  }
  if (hit) queueMicrotask(paintCached);

  const session = execute(
    // With no cached drawing to show, run on the first candles. The worker
    // automatically reruns on all candles when it receives "complete".
    startWorkerEarly && !hit && req.historyState === 'backfill' ? { ...req, historyState: 'complete' } : req,
    {
      ...handlers,
      onModel(model) {
        if (!active()) return;
        if (provisional.has(model)) {
          if (!rendered && !settingsChanged && !hit?.exact) {
            const bar = submitted.get(model);
            if (viewer && snapshotStatus && bar) {
              const k = candleKey(bar);
              const prior = previews.get(k);
              if (!prior || provisional.has(prior.model) || Date.now()-prior.at >= PREVIEW_TTL) {
                previews.delete(k);
                previews.set(k,{at:Date.now(),model});
                if (previews.size>48) previews.delete(previews.keys().next().value!);
              }
            }
            handlers.onModel(model);
          }
          return;
        }
        clearSnapshot();
        rendered = true;
        const last = latestBar();
        const snapshot = submitted.get(model) ?? (last === time ? last : undefined);
        if (viewer && snapshot && !settingsChanged && windowSize === chartWindow(true, req.inputs ?? {})) {
          const entry = {at:Date.now(),model};
          for (const k of snapshotStatus ? [key(snapshot),candleKey(snapshot)] : [key(snapshot)]) {
            previews.delete(k);
            previews.set(k, entry);
            if (previews.size > 48) previews.delete(previews.keys().next().value!);
          }
        }
        handlers.onModel(model);
        if (model) first(false);
      },
    },
    !!hit,
  );
  return {
    ...session,
    notifyBars(reason) {
      // On a cold venue Vela installs the session before delivering the first candles.
      if (!time && !rendered && !settingsChanged && !stopped) {
        time = latestBar();
        hit = find(time);
        paintCached();
      }
      session.notifyBars?.(reason);
    },
    stop() { clearSnapshot(); stopped = true; session.stop(); },
    update(inputs, props) {
      clearSnapshot(); settingsChanged = true;
      session.update(inputs, props);
    },
  };
}
