import { authInit } from '../pine/pineLibrary';
import { getStoredUser } from '../../utils/authClient';
import type { KLineData } from 'klinecharts';
const pending = new Map<string, Promise<KLineData[]>>();
export function brokerBars(symbol: string, tf: string, count = 5000) {
  const owner=getStoredUser()?.id;
  const bucket=count>5 ? Math.floor(Date.now()/60000) : 0;
  const key = JSON.stringify([owner, symbol, tf, count,bucket]);
  const previous = pending.get(key);
  if (!previous && count > 5 && count < 5000) {
    const full = pending.get(JSON.stringify([owner, symbol, tf, 5000,bucket]));
    if (full) return full.then(rows => rows.slice(-count));
  }
  if (previous) return previous;
  const task = (async () => {
    const q = new URLSearchParams({ symbol, tf, count: String(count) });
    if(count>=800) q.set('format','rows');
    const r = await fetch('/api/tv/bars?' + q, authInit({ signal: AbortSignal.timeout(16000) }));
    const data = await r.json();
    if (!r.ok || !data.ok || !data.bars?.length)
      throw Error(data.error || 'No candles for ' + symbol + '. Select archive mode for older history.');
    return data.bars.map((b: any) => Array.isArray(b)
      ? {timestamp:b[0],time:b[0],open:b[1],high:b[2],low:b[3],close:b[4],volume:b[5]}
      : { ...b, timestamp: b.time }) as KLineData[];
  })();
  pending.set(key, task);
  task.then(
    () => {
      setTimeout(() => {if(pending.get(key)===task)pending.delete(key)},count>5 ? 60000 : 4000);
      if(pending.size>24) pending.delete(pending.keys().next().value!);
    },
    () => {if(pending.get(key)===task)pending.delete(key)},
  );
  return task;
}
