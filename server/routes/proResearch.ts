import { mapLimit } from '../macro/sources/http.js';

export const feeds = {
  OpenBB: 'openbq-org/OpenBB',
  Fincept: 'Fincept-Corporation/FinceptTerminal',
  TradingView: 'tradingview/lightweight-charts',
  QuantConnect: 'QuantConnect/Lean',
};
export type Release = { source:string; title:string; url:string; published:string; topics:string[] };
export type Research = {source:string; checked:number; success:number; releases:Release[]; issue?:string};
const topics:Record<string, RegExp>={
  'Backtesting':/backtest|replay/i, 'Charting':/candlestick|chart|drawing tool/i,
  'Fundamentals':/fundamental|economic data|macroeconomic/i, 'Yield curves':/yield curve|treasury yield/i,
  'Order book depth':/order book|level ii|market depth/i, 'Options chains':/option(s)? chain/i,
  'Portfolio attribution':/performance attribution|portfolio attribution/i,
  'Earnings transcripts':/earnings (call|transcript)/i, 'Bond screening':/bond screen|fixed income screen/i,
  'Filing comparisons':/filing comparison|filing diff/i, 'Sector breadth':/market breadth|sector breadth/i,
};
export function releases(source:keyof typeof feeds, data:unknown, now:number):Release[]{
  if(!Array.isArray(data))return [];
  return data.flatMap(r=>{
    if(!r||r.prerelease||r.draft||typeof r.tag_name!=='string'||!r.tag_name.trim()||
      typeof r.published_at!=='string'||!(Date.parse(r.published_at)<=now))return [];
    const title=String(r.name||r.tag_name).slice(0,120);
    const text=title+' '+String(r.body||'').slice(0,40000);
    return [{source,title,url:'https://github.com/'+feeds[source]+'/releases/tag/'+encodeURIComponent(r.tag_name),
      published:r.published_at,topics:Object.keys(topics).filter(k=>topics[k].test(text))}];
  }).slice(0,4);
}
export async function research(previous:Research[], read:typeof fetch=fetch) {
  return mapLimit(Object.keys(feeds) as (keyof typeof feeds)[],2,async source=>{
    const checked=Date.now();
    try {
      const r=await read('https://api.github.com/repos/'+feeds[source]+'/releases?per_page=4',
        {headers:{Accept:'application/vnd.github+json','User-Agent':'PrimePipFX-Research'},signal:AbortSignal.timeout(8500)});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const entries=releases(source,await r.json(),Date.now());
      if(!entries.length)throw new Error('No dated public releases');
      return {source,checked,success:Date.now(),releases:entries};
    }catch(e){
      const old=previous.find(x=>x.source===source);
      return {source,checked,success:old?.success||0,releases:old?.releases||[],
        issue:e instanceof Error && /^(HTTP \d+|No dated public releases)$/.test(e.message)?e.message:'Feed unavailable'};
    }
  });
}
