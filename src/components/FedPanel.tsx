import React,{useEffect,useState} from 'react'
interface Rate{date:string;effective:number;low:number;high:number}
type Snapshot={checked:number;delayed:boolean;rates:Rate[]}
const pct=(x:number)=>x.toFixed(2)+'%'
export function FedPanel({odds,version=0}:{odds?:Odds|null;version?:number}){
 const [snapshot,update]=useState<Snapshot>()
 const [error,fail]=useState(false)
 useEffect(()=>{
   let busy=false
   const controller=new AbortController()
   async function load(){
     if(document.hidden||busy)return
     busy=true
     try{
       const r=await fetch('/api/macro/fed-rates',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'})
       const j=await r.json()
       if(!r.ok||!j.data?.rates?.length)throw Error()
       if(!controller.signal.aborted){update(j.data);fail(false)}
     }catch{if(!controller.signal.aborted)fail(true)}finally{busy=false}
   }
   void load()
   const t=setInterval(load,60000)
   window.addEventListener('online',load);document.addEventListener('visibilitychange',load)
   return ()=>{clearInterval(t);controller.abort();window.removeEventListener('online',load);document.removeEventListener('visibilitychange',load)}
 },[version])
 const [current,previous]=snapshot?.rates||[]
 const move=previous?Math.round((current.effective-previous.effective)*100):null
 return <section className="rounded-2xl bg-slate-950/90 border border-cyan-500/30 p-5 space-y-4 text-slate-200">
   <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-lg">US Federal Reserve · Published rates</h3><a className="text-sm text-cyan-300 underline" href="https://www.newyorkfed.org/markets/reference-rates/effr" target="_blank" rel="noreferrer">New York Fed ↗</a></div>
   {(error||snapshot?.delayed)&&<p role="status" className="text-amber-300 text-sm">Refresh delayed. Check the observation date before using these rates.</p>}
   {!current&&!error&&<p>Checking official rates…</p>}
   {current&&<><div className="grid gap-3 sm:grid-cols-3">{[['Target range',pct(current.low)+' – '+pct(current.high)],['Overnight rate between banks',pct(current.effective)],['Change in overnight rate',move===null?'Unavailable':(move>0?'+':'')+(move/100)+' percentage points']].map(([label,value])=><div key={label} className="bg-slate-900 rounded-xl p-3"><div className="text-xs text-slate-400">{label}</div><div className="text-xl font-semibold text-white tabular-nums">{value}</div></div>)}</div>
   <p className="text-xs text-slate-400">Observation {current.date} · Checked {new Date(snapshot!.checked).toLocaleString()} · 100 basis points equal one percentage point.</p></>}
   <MeetingOdds odds={odds}/>
   <div className="border-t border-slate-700 pt-3 space-y-2 text-sm"><a className="inline-block font-semibold rounded-lg px-3 py-2 bg-cyan-300 text-slate-950" target="_blank" rel="noreferrer" href="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html">CME FedWatch · Meeting probabilities ↗</a>
   <p>Select a meeting on CME. A lower target range implies a cut, the same range a hold, and a higher range a hike. Futures prices reflect expectations. The Fed decides the outcome.</p></div>
 </section>
}

export type Odds={date:string;day:string;asOf:number;cut:number;hold:number;hike:number;delayed:boolean}
export function useOdds(version:number){
 const [odds,set]=useState<Odds|null>()
 useEffect(()=>{
   let busy=false
   const controller=new AbortController()
   async function check(){
     if(document.hidden||busy)return
     busy=true
     try{
       const r=await fetch('/api/macro/meeting-odds',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:"no-store"})
       const j=await r.json()
       if(!controller.signal.aborted)set(r.ok&&j.data?j.data:null)
     }catch{if(!controller.signal.aborted)set(null)}finally{busy=false}
   }
   void check()
   const timer=setInterval(check,60000)
   window.addEventListener('online',check);document.addEventListener('visibilitychange',check)
   return ()=>{controller.abort();clearInterval(timer);window.removeEventListener('online',check);document.removeEventListener('visibilitychange',check)}
 },[version])
 return odds
}
function MeetingOdds({odds}:{odds?:Odds|null}){
 const items=odds?[{name:'Lower by 0.25 points',p:odds.cut},{name:'No change',p:odds.hold},{name:'Higher by 0.25 points',p:odds.hike}]:[]
 const leaders=items.filter(i=>i.p===Math.max(...items.map(x=>x.p)))
 return <section className="border-t border-slate-700 pt-4 space-y-3 text-sm">
   <h3 className="font-semibold text-base text-white">Next Fed decision {odds&&' · '+odds.date}</h3>
   {odds===undefined?'Checking futures prices…':!odds?'Meeting probabilities unavailable. Check CME below.':<>
     {odds.delayed?<p className="text-amber-300">Delayed snapshot. Check CME for a newer reading.</p>:<p>{leaders.length===1?leaders[0].name+' is the most likely of these three outcomes.':'No single outcome leads.'} Expectations can change before the decision.</p>}
     {items.map(({name,p})=><div key={name} className="flex items-center gap-3">
       <span className="w-24">{name}</span><div className="flex-1 rounded-full bg-slate-800 overflow-hidden"><div className="h-2 bg-cyan-400" style={{width:p*100+'%'}}/></div>
       <b className="w-16 text-right tabular-nums">{(p*100).toFixed(1)}%</b>
     </div>)}
     <p className="text-xs text-slate-300">The bars show estimated chances. A 0.25 percentage point rise would take 4% to 4.25%. Prices from {odds.day} · Feed timestamp {new Date(odds.asOf).toLocaleString()}. Independent estimates from CME Fed Funds futures. The model excludes larger changes and may differ from official FedWatch.</p>
     <p className="text-xs text-slate-400">Data: Kalshi, Polymarket US, Polymarket.com (international book) and a CME fed funds futures implied probability, captured daily by <a className="underline" target="_blank" rel="noreferrer" href="https://predictionmarketspicks.com/tools/fed-rate-tracker/divergence">predictionmarketspicks.com</a>. Futures only, shown as percentages · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">CC BY 4.0</a></p>
   </>}
 </section>
}
