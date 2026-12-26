import React,{useEffect,useState} from 'react'
interface Rate{date:string;effective:number;low:number;high:number}
type Snapshot={checked:number;delayed:boolean;rates:Rate[]}
const pct=(x:number)=>x.toFixed(2)+'%'
export function FedPanel(){
 const [snapshot,update]=useState<Snapshot>()
 const [error,fail]=useState(false)
 useEffect(()=>{
   let busy=false
   const controller=new AbortController()
   async function load(){
     if(document.hidden||busy)return
     busy=true
     try{
       const r=await fetch('/api/macro/fed-rates',{signal:controller.signal,cache:'no-store'})
       const j=await r.json()
       if(!r.ok||!j.data?.rates?.length)throw Error()
       update(j.data);fail(false)
     }catch{if(!controller.signal.aborted)fail(true)}finally{busy=false}
   }
   void load()
   const t=setInterval(load,60000)
   document.addEventListener('visibilitychange',load)
   return ()=>{clearInterval(t);controller.abort();document.removeEventListener('visibilitychange',load)}
 },[])
 const [current,previous]=snapshot?.rates||[]
 const move=previous?Math.round((current.effective-previous.effective)*100):null
 return <section className="rounded-2xl bg-slate-950/90 border border-cyan-500/30 p-5 space-y-4 text-slate-200">
   <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold text-lg">US Federal Reserve · Published rates</h3><a className="text-sm text-cyan-300 underline" href="https://www.newyorkfed.org/markets/reference-rates/effr" target="_blank" rel="noreferrer">New York Fed ↗</a></div>
   {(error||snapshot?.delayed)&&<p role="status" className="text-amber-300 text-sm">Refresh delayed. Check the observation date before using these rates.</p>}
   {!current&&!error&&<p>Checking official rates…</p>}
   {current&&<><div className="grid gap-3 sm:grid-cols-3">{[['Target range',pct(current.low)+' – '+pct(current.high)],['Effective overnight rate',pct(current.effective)],['Change from prior observation',move===null?'Unavailable':(move>0?'+':'')+move+' bp']].map(([label,value])=><div key={label} className="bg-slate-900 rounded-xl p-3"><div className="text-xs text-slate-400">{label}</div><div className="text-xl font-semibold text-white tabular-nums">{value}</div></div>)}</div>
   <p className="text-xs text-slate-400">Observation {current.date} · Checked {new Date(snapshot!.checked).toLocaleString()} · 100 basis points equal one percentage point.</p></>}
   <div className="border-t border-slate-700 pt-3 space-y-2 text-sm"><a className="inline-block font-semibold rounded-lg px-3 py-2 bg-cyan-300 text-slate-950" target="_blank" rel="noreferrer" href="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html">CME FedWatch · Meeting probabilities ↗</a>
   <p>Select a meeting on CME. A lower target range implies a cut, the same range a hold, and a higher range a hike. Futures prices reflect expectations. The Fed decides the outcome.</p></div>
 </section>
}
