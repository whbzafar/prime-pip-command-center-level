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

// Revisit a replay within the same interval without requesting 5,000 candles
// again. Keep the forming candle out even if a fetch crosses a boundary.
const replays=new Map<string,Promise<KLineData[]>>();
export function replayBars(symbol:string,tf:string){
  const minutes=Number(tf);
  if(!Number.isInteger(minutes)||minutes<1||minutes>60)return brokerBars(symbol,tf);
  const period=minutes*60000;
  const boundary=Math.floor(Date.now()/period)*period;
  const key=JSON.stringify([getStoredUser()?.id,symbol,tf,boundary]);
  const old=replays.get(key);
  if(old)return old;
  const task=brokerBars(symbol,tf).then(rows=>rows.filter(b=>b.timestamp+period<=boundary));
  replays.set(key,task);
  if(replays.size>8)replays.delete(replays.keys().next().value!);
  const clear=()=>{if(replays.get(key)===task)replays.delete(key)};
  task.then(rows=>{
    if(!rows.length||rows.at(-1)!.timestamp+period!==boundary)clear();
    else setTimeout(clear,Math.max(0,boundary+period-Date.now()));
  },clear);
  return task;
}
