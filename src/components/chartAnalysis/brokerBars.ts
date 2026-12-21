import { authInit } from '../pine/pineLibrary';
import { getStoredUser } from '../../utils/authClient';
import type { KLineData } from 'klinecharts';
const pending = new Map<string, Promise<KLineData[]>>();
export function brokerBars(symbol: string, tf: string, count = 5000) {
  const key = JSON.stringify([getStoredUser()?.id, symbol, tf, count]);
  const previous = pending.get(key);
  if (!previous && count > 5 && count < 5000) {
    const full = pending.get(JSON.stringify([getStoredUser()?.id, symbol, tf, 5000]));
    if (full) return full.then(rows => rows.slice(-count));
  }
  if (previous) return previous;
  const task = (async () => {
    const q = new URLSearchParams({ symbol, tf, count: String(count) });
    const r = await fetch('/api/tv/bars?' + q, authInit({ signal: AbortSignal.timeout(16000) }));
    const data = await r.json();
    if (!r.ok || !data.ok || !data.bars?.length)
      throw Error(data.error || 'No candles for ' + symbol + '. Select archive mode for older history.');
    return data.bars.map((b: any) => ({ ...b, timestamp: b.time })) as KLineData[];
  })();
  pending.set(key, task);
  task.then(
    () => setTimeout(() => pending.delete(key), 4000),
    () => pending.delete(key),
  );
  return task;
}
