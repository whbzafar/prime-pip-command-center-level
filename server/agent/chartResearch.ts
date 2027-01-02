import { readScripts } from '../pine/pineStore.js'
import { runScript } from '../pine/pineRunner.js'
import { cachedTvBars } from '../tvFeed.js'
import { sbtFeed } from '../../src/utils/sbtMarket.js'
import { frames, observedScript, readCounts,readEvents,validBars,type EventBar } from './modelCounts.js'
import { CATALOG } from '../../src/components/chartAnalysis/fullHistoryDatafeed'

type Report={candles:EventBar[],events:ReturnType<typeof readEvents>,counts:number[],bars:number,from:number,to:number}
// Reuse successful scans across requests until the script or any input candle changes.
const scans=new Map<string,Report>()
const pending=new Map<string,Promise<Report|null>>()
const recent=new Map<string,{at:number,report:Report|null}>()
export async function chartResearch(symbol:string,frame:string,extended=false){
 const asset=CATALOG.find(c=>c.ticker===symbol)
 if(!asset||!Object.hasOwn(frames,frame))return null
 const depth=extended?5000:1301
 const key=symbol+'/'+frame+'/'+depth
 const prior=pending.get(key)
 if(prior)return prior
 if(pending.size>=2)return null
 const job=(async()=>{
   const script=(await readScripts()).find(s=>s.id==='ppfx_sbt_chart')
   if(!script)return null
   const {createHash}=await import('node:crypto')
   const id=key+createHash('sha256').update(script.source).digest('hex')
   const hit=recent.get(id)
   if(hit&&Date.now()-hit.at<30000)return hit.report
   const tf=frames[frame]
   // Exclude the newest (possibly open) candle and use 300 earlier bars as context.
   const history=await cachedTvBars(sbtFeed(symbol),tf,depth,30000)
   const bars=history.slice(-depth,-1)
   if(!validBars(bars))return null
   const signature=id+createHash('sha256').update(JSON.stringify(bars)).digest('hex')
   const saved=scans.get(signature)
   if(saved){
     if(recent.size>=32)recent.delete(recent.keys().next().value!)
     recent.set(id,{report:saved,at:Date.now()})
     return saved
   }
   const from=bars[300].time,to=bars[bars.length-1].time
   const source=observedScript(script.source.replace(/\r/g,''),from)
   if(!source)return null
   const digits=asset.pricePrecision??5
   const out=await runScript({source,bars,market:{symbol,timeframe:tf,symbolInfo:{
     ticker:symbol,description:asset.name,type:asset.market,currency:symbol.endsWith('USDT')?'USDT':symbol.slice(-3),
     mintick:10**-digits,pricescale:10**digits,minmov:1}},inputs:{statusMode:'Hide',maxScan:0}})
   const counts=out.ok&&!out.need?.length?readCounts(out.model?.labels):null
   const report=counts?{events:readEvents(out.model?.labels,bars,counts),candles:bars.map(({time,open,high,low,close})=>({time,open,high,low,close})),counts,bars:bars.length-300,from,to}:null
   if(recent.size>=32)recent.delete(recent.keys().next().value!)
   if(report){
     if(scans.size>=32)scans.delete(scans.keys().next().value!)
     scans.set(signature,report)
     recent.set(id,{report,at:Date.now()})
   }
   return report
 })().catch(()=>null).finally(()=>pending.delete(key))
 pending.set(key,job)
 return job
}
