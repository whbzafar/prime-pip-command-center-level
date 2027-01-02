import {cachedTvContext} from '../tvFeed.js';

// Every row of the structure panel. With four, a chart below H1 (month, week, day, H4 and H1) always missed one series,
// and the whole request had to be sent a second time.
const MAX_SERIES = 12;
type Hint = {symbol:string; timeframe:string; range?:{limit?:number}};

// Resolve only same-symbol series. The script uses the chart ticker as its key,
// while the candles must use the broker's full identifier (including aliases).
export async function brokerContext(feed:string, ticker:string, hints:Hint[],
  supplied:Record<string,any[]>, read=cachedTvContext) {
  if (typeof feed !== 'string' || feed.length>40 || !/^[A-Z0-9_.!&-]+:[A-Z0-9_.!&-]+$/.test(feed)) return supplied;
  const series = {...supplied};
  const same = hints.filter(n=>n.symbol==='$SYM' && /^(1|3|5|15|30|60|120|180|240|D|W|M)$/.test(n.timeframe));
  await Promise.all(same.slice(0,MAX_SERIES).map(async n=>{
    const key = ticker.toUpperCase()+'|'+n.timeframe;
    if (Object.hasOwn(series,key)) return;
    const count = Math.min(5000,Math.max(1500,Number(n.range?.limit)||0));
    try {
      const rows = await read(feed,n.timeframe,count);
      if (rows.length) series[key] = rows.map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume ?? 0]);
    } catch { /* Leave absent so Pine requests the actual series through its normal fallback. */ }
  }));
  return series;
}
