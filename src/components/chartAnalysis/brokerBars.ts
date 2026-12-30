import {rememberWindow,readWindow} from './chartWindows';
import {replayTf,venueFor} from '../backtest/replayVenue';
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
  const shared=JSON.stringify([owner,symbol,tf])
  const recent=readWindow(shared,count)
  if(recent)return Promise.resolve(recent.bars.map(b=>({...b,timestamp:b.time})))
  const task = (async () => {
    const q = new URLSearchParams({ symbol, tf, count: String(count) });
    if(count>=800) q.set('format','rows');
    const read=async(ms:number)=>{
      const r=await fetch('/api/tv/bars?'+q,authInit({signal:AbortSignal.timeout(ms),priority:'high'}))
      if([502,503,504].includes(r.status))throw Error('Broker temporarily unavailable')
      return {r,data:await r.json()}
    }
    const {r,data}=await read(16000).catch(err=>{
      if(count<800||owner!==getStoredUser()?.id)throw err
      return read(28000)
    })
    if(owner!==getStoredUser()?.id)throw Error('Account changed')
    if (!r.ok || !data.ok || !data.bars?.length)
      throw Error(data.error || 'No candles for ' + symbol + '. Select archive mode for older history.');
    const parsed=data.bars.map((b: any) => Array.isArray(b)
      ? {timestamp:b[0],time:b[0],open:b[1],high:b[2],low:b[3],close:b[4],volume:b[5]}
      : { ...b, timestamp: b.time }) as (KLineData & {time:number;volume:number})[];
    rememberWindow(shared,parsed)
    return parsed as KLineData[];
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

export async function warmWorkspace(){
 const state=JSON.parse(localStorage.getItem('ppfx.unlimitedCharts.pro.v2')||'null')
 const pane=state?.panes?.[0]??{ticker:'XAUUSD',period:'1H'}
 const {CATALOG,PRO_PERIODS}=await import('./fullHistoryDatafeed')
 const item=CATALOG.find(c=>c.ticker===pane.ticker)
 if(!item||item.binance||!PRO_PERIODS.some(p=>p.text===pane.period))return
 const venue=venueFor(item.ticker,item.market||'')
 if(venue)await brokerBars(venue,replayTf(pane.period),1200)
}
