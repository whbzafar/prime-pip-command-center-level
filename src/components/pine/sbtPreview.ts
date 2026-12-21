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
const PREVIEW_TTL = 120_000;

/** Paint the last matching SBT result while the engine refreshes it. */
export function executeSbt(
  execute: (req: Request, handlers: Handlers, cached?: boolean) => ReturnType<Execute>,
  req: Request,
  handlers: Handlers,
  { scope, instanceId, currentMarket, startWorkerEarly = false, onFirstModel }: {
    scope: string;
    instanceId: string;
    currentMarket?: () => { symbol: string; timeframe: string } | undefined;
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
  const time = latestBar();
  const cached = viewer && time ? previews.get(key(time)) : undefined;
  const hit = cached && Date.now() - cached.at < PREVIEW_TTL ? cached.model : undefined;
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
  if (hit) queueMicrotask(() => {
    if (active() && latestBar() === time && !rendered && !settingsChanged) {
      handlers.onModel({ ...hit, id: instanceId });
      first(true);
    }
  });

  const session = execute(
    // With no cached drawing to show, run on the first candles. The worker
    // automatically reruns on all candles when it receives "complete".
    startWorkerEarly && !hit && req.historyState === 'backfill' ? { ...req, historyState: 'complete' } : req,
    {
      ...handlers,
      onModel(model) {
        if (!active()) return;
        if (provisional.has(model)) {
          if (!hit && !rendered && !settingsChanged) handlers.onModel(model);
          return;
        }
        rendered = true;
        const last = latestBar();
        const snapshot = submitted.get(model) ?? (last === time ? last : undefined);
        if (viewer && snapshot && !settingsChanged && windowSize === chartWindow(true, req.inputs ?? {})) {
          const k = key(snapshot);
          previews.delete(k);
          previews.set(k, { at: Date.now(), model });
          if (previews.size > 24) previews.delete(previews.keys().next().value!);
        }
        handlers.onModel(model);
        if (model) first(false);
      },
    },
    !!hit,
  );
  return {
    ...session,
    stop() { stopped = true; session.stop(); },
    update(inputs, props) {
      settingsChanged = true;
      session.update(inputs, props);
    },
  };
}
