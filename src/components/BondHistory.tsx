import React,{useEffect,useState} from 'react'
import type {bondHistory} from '../../server/macro/bondHistory'
type Data=NonNullable<ReturnType<typeof bondHistory>>
const month=(s:string)=>new Date(s).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'})
const pct=(x:number)=>x.toFixed(3)+'%'
function validPoint(p:{date:string;value:number}){
 const t=Date.parse(p?.date)
 return Number.isFinite(t)&&t<=Date.now()&&new Date(t).toISOString().slice(0,10)===p.date&&Number.isFinite(p.value)&&p.value>=-5&&p.value<=30
}
export function validYields(d:Data,code:string){
 if(!d||d.code!==code)return false
 for(const series of [d.rows,...(d.archive?[d.archive]:[])]){
   if(!Array.isArray(series)||!series.length||!series.every((p,i)=>validPoint(p)&&(!i||p.date>series[i-1].date)))return false
 }
 if((d.ten&&!validPoint(d.ten))||(d.two&&!validPoint(d.two)))return false
 return d.spread===(d.ten&&d.two&&d.ten.date===d.two.date?Math.round((d.ten.value-d.two.value)*100):null)
}
const late=(s:string)=>Date.now()-Date.parse(s)>5*86400000
const snapshots=new Map<string,{received:number;data:Data}>()
export default function BondHistory({code,version}:{code:string;version:number;key?:string}){
 const [archive,choose]=useState(false)
 const [data,set]=useState<Data|undefined>(()=>{const old=snapshots.get(code);return old&&Date.now()-old.received<60000?old.data:undefined}),[failed,error]=useState(false),[years,span]=useState(10),[cursor,point]=useState(-1)
 useEffect(()=>{
   let busy=false,timer:number|undefined
   const ctl=new AbortController()
   async function read(){
     if(document.hidden||busy||ctl.signal.aborted)return
     busy=true;window.clearTimeout(timer)
     let delay=60000
     try{
       const r=await fetch('/api/macro/policy-yields/'+code,{signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(16000)]),cache:'no-store'})
       const d=(await r.json()).data as Data
       if(!r.ok||!validYields(d,code))throw Error()
       if(!ctl.signal.aborted){snapshots.set(code,{received:Date.now(),data:d});set(d);error(false);if(d.pending)delay=5000}
     }catch{if(!ctl.signal.aborted)error(true)}finally{
       busy=false;if(!ctl.signal.aborted)timer=window.setTimeout(read,delay)
     }
   }
   void read();window.addEventListener('online',read);document.addEventListener('visibilitychange',read)
   return ()=>{ctl.abort();window.clearTimeout(timer);window.removeEventListener('online',read);document.removeEventListener('visibilitychange',read)}
 },[code,version])
 if(!data)return <p role="status">{failed?'Yield service unavailable. Retrying automatically.':'Checking yields…'}</p>
 const {two,ten,source,spread}=data
 const series=archive&&data.archive?data.archive:data.rows
 const end=series[series.length-1]
 const cutoff=new Date(end.date);cutoff.setUTCFullYear(cutoff.getUTCFullYear()-years)
 const rows=years?series.filter(x=>Date.parse(x.date)>=+cutoff):series
 const start=rows[0],min=Math.min(...rows.map(x=>x.value)),max=Math.max(...rows.map(x=>x.value))
 const x=(date:string)=>68+610*(Date.parse(date)-Date.parse(start.date))/Math.max(1,Date.parse(end.date)-Date.parse(start.date))
 const y=(v:number)=>max===min?105:196-176*(v-min)/(max-min)
 const index=cursor<0?rows.length-1:Math.min(cursor,rows.length-1),selected=rows[index]
 return <div className="pw-detail">
 <div>
 <h4>{code} · Government bond yields</h4>
 {(two&&late(two.date)||ten&&late(ten.date))&&<p role="status">Older daily observation · check both dates. The publisher may close for holidays or release with a delay.</p>}
 <small>Published daily observations · not streaming quotes</small>
 {[ten,two].map((q,i)=><div key={i} className="pw-note"><small>{i?'2-year':'10-year'}</small>
 {q?<><h3>{pct(q.value)}</h3><small>{q.date} · {source}{late(q.date)?' · Older observation':''}</small></>:i===0?<><h3>{pct(data.rows.at(-1)!.value)}</h3><small>Monthly benchmark · {month(data.rows.at(-1)!.date)} · Daily unavailable</small></>:<p>Daily quote unavailable</p>}</div>)}
 {data.pending&&<p role="status">Checking for newer observations…</p>}
 {two&&ten&&spread===null&&<p role="status">The two dates differ. No spread is shown until both maturities have the same observation date.</p>}
 {spread!==null&&<p>{spread===0?'Both bonds have the same yield.':<>The {spread>0?'10-year':'2-year'} yield was <b>{Math.abs(spread)/100} percentage points higher</b> on {ten?.date}.</>}</p>}
 <p>A rising 2-year yield can reflect expectations of higher central bank rates. It cannot establish the probability of a specific meeting outcome.</p>
 <p>Short yields tend to reflect the expected policy path. Longer yields also reflect inflation, bond supply and compensation for holding longer maturities.</p>
 {code==='EUR'&&<p>Daily data covers AAA euro-area issuers. The ECB chart averages daily AAA yields by month. The separate OECD archive covers a broader aggregate, including pre-euro history.</p>}
 </div>
 <div className="pw-history"><h4>10-year benchmark · Monthly</h4>
 {data.archive&&<button onClick={()=>{choose(!archive);point(-1);span(0)}}>{archive?'Show ECB AAA':'Open OECD archive · 1970–Jan 2026'}</button>}
 <div className="pw-line">{[1,5,10,50,0].map(n=><button key={n} aria-pressed={n===years} onClick={()=>{span(n);point(-1)}}>{n?n+'Y':'All'}</button>)}</div>
 <p><b>{month(selected.date)} · {pct(selected.value)}</b> · {Math.round((selected.value-start.value)*100)} basis points from start (100 = 1 percentage point)</p>
 <svg role="img" aria-label={code+' 10-year yield, monthly percent'} viewBox="0 0 700 220">
 {[...new Set([min,(max+min)/2,max])].map(v=><g key={v}><text x={0} y={y(v)+6} fill="#bad4ef" fontSize={17}>{v.toFixed(2)}%</text><path d={'M68 '+y(v)+'H685'} stroke="#91b1ce50" strokeDasharray="5 4"/></g>)}
 <path d={rows.map((r,i)=>(!i||Date.parse(r.date)-Date.parse(rows[i-1].date)>32*86400000?'M':'L')+x(r.date)+' '+y(r.value)).join(' ')} stroke="#53e8d5" strokeWidth={3} fill="none"/>
 <circle cx={x(selected.date)} cy={y(selected.value)} r={6} fill="#ffe095"/>
 </svg>
 <input aria-label="Inspect monthly yield" aria-valuetext={month(selected.date)+' '+pct(selected.value)} style={{width:'100%',accentColor:'#5ce5d7'}} type="range" min={0} max={rows.length-1} value={index} onChange={e=>point(+e.target.value)}/>
 <div className="pw-line"><small>{month(start.date)}</small><small>{month(end.date)}</small></div>
 <p>{rows.length} months · {archive?<a href="https://fred.stlouisfed.org/series/IRLTLT01EZM156N" target="_blank" rel="noreferrer">OECD via FRED · EUR archive</a>:data.archive?<a href="https://data.ecb.europa.eu/data/datasets/YC/YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y" target="_blank" rel="noreferrer">ECB · AAA spot yield</a>:<a href={'https://fred.stlouisfed.org/series/'+data.id} target="_blank" rel="noreferrer">OECD via FRED · {data.id} ↗</a>}</p>
 <small>{archive?'Historical series only · ends January 2026':data.checked?'Archive checked '+new Date(data.checked).toLocaleString():'Saved archive · retrieved 28 Dec 2026'}{data.pending?' · Checking for revisions…':''}</small>
 {(failed||data.delayed||data.failed)&&<p role="alert">Refresh delayed. Check observation dates before using these figures.</p>}
 <p>Ranges end at the latest published month and show only available observations. Monthly benchmarks can differ from daily quotes.</p>
 </div></div>
}
