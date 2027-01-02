import React,{useState,useRef,useEffect} from 'react'
import {agentApi} from '../../utils/agentCloud'
import {historyFrame,reportLink} from '../../utils/historyFrame'
import {sbtFeed} from '../../utils/sbtMarket'
type Bar={time:number;open:number;close:number;high:number;low:number}
type Hit={index:number;model:number;variant:string;dir:number}
type Sample={feed:string;frame:string;from:number;to:number;bars:number;events:Hit[];candles:Bar[]}
type Props={symbol:string;frame:string;initial?:number;until?:number;pause?:()=>void;venue?:string}
const utc=(t:number)=>new Date(t).toISOString().slice(0,16).replace('T',' ')
export function HistoryLink({text}:{text:string}){
 const info=reportLink(text)
 return info?<SbtHistory {...info}/>:null
}
export function SbtHistory(p:Props){
 const frame=historyFrame(p.frame)
 const [open,set]=useState(false)
 if(!frame||!p.symbol||p.venue&&p.venue!==sbtFeed(p.symbol))return null
 return <><button type="button" className="rounded-lg px-3 py-1 text-xs bg-cyan-950 text-cyan-200 border border-cyan-500/40" onClick={()=>{p.pause?.();set(true)}}>SBT history</button>
 {open&&<History key={[p.symbol,frame,p.until].join('/')} {...p} frame={frame} dismiss={()=>set(false)}/>}</>
}
function History({symbol,frame,initial=0,until,dismiss}:Props&{key?:string;dismiss:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [data,set]=useState<Sample>()
 const [error,fail]=useState('')
 const [model,select]=useState(initial)
 const [at,choose]=useState('')
 const keyOf=(e:Hit)=>[data?.candles[e.index].time,e.model,e.variant,e.dir].join('/')
 const [refresh,reload]=useState(0)
 const [extended,extend]=useState(false)
 const [zoom,scale]=useState(30)
 useEffect(()=>{ref.current?.showModal()},[])
 useEffect(()=>{
   let stopped=false,busy=false
   async function read(){
     if(stopped||busy||document.hidden)return
     busy=true
     try{
       const j=await agentApi('/workspace/research',{kind:'history',symbol,frame,number:1,until,extended})
       if(!stopped){set(j);fail('')}
     }catch(e:any){if(!stopped){set(undefined);fail(e?.message||'Unable to verify data.')}}
     finally{busy=false}
   }
   void read()
   const timer=setInterval(read,60000)
   document.addEventListener('visibilitychange',read)
   return ()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',read)}
 },[symbol,frame,until,refresh,extended])
 const hits=data?.events.filter(e=>!model||e.model===model).reverse()||[]
 const current=hits.find(e=>keyOf(e)===at)||hits[0]
 const bars=data&&current?data.candles.slice(Math.max(0,current.index-zoom),current.index+9):[]
 const top=Math.max(...bars.map(b=>b.high)),low=Math.min(...bars.map(b=>b.low))
 const y=(p:number)=>22+154*(top-p)/(top-low||1)
 const w=560/(bars.length||1)
 const chosen=current&&data?.candles[current.index]
 return <dialog ref={ref} onClose={dismiss} aria-label="SBT event history" className="m-auto w-[min(94vw,760px)] max-h-[90dvh] overflow-auto rounded-2xl bg-slate-950 border border-cyan-800 text-slate-100 p-4 shadow-2xl backdrop:bg-black/70">
 <div className="flex justify-between gap-2 items-center"><strong>SBT history · {data?.feed||symbol} · {frame}</strong><button type="button" className="p-2" onClick={dismiss}>Close ×</button></div>
 <button type="button" className="my-2 border border-slate-700 text-xs p-2 rounded-lg" onClick={()=>{set(undefined);fail('');choose('');extend(v=>!v)}}>{extended?'Return to latest 1,000 bars':'Scan longer history · up to 4,699 bars'}</button>
 {error?<p role="alert">{error} <button type="button" onClick={()=>reload(v=>v+1)}>Retry</button></p>:!data?<p role="status">Checking the indicator against closed candles…</p>:<>
 <p className="my-2 text-xs text-slate-300">{data.bars} scanned candles · {utc(data.from)} – {utc(data.to)} UTC · {until?'Through replay cursor':'Checks every minute'}</p>
 <div className="flex flex-wrap gap-1">{Array.from({length:11},(_,i)=><button type="button" key={i} aria-pressed={model===i} onClick={()=>{select(i);choose("")}} className={'text-xs rounded-lg p-2 '+(model===i?'bg-cyan-300 text-slate-950':'bg-slate-800')}>{i?'SBT '+i:'All'} · {data.events.filter(e=>!i||e.model===i).length}</button>)}</div>
 {current&&chosen?<><div className="flex flex-wrap items-center justify-between gap-2 my-3 text-sm"><b>SBT {current.model}{current.variant} · {utc(chosen.time)} UTC</b><select aria-label="Chart context" className="bg-slate-800 p-1" value={zoom} onChange={e=>scale(Number(e.target.value))}>{[12,30,60,120].map(n=><option key={n} value={n}>{n} prior bars</option>)}</select></div>
 <svg viewBox="0 0 640 200" className="w-full rounded-xl bg-[#091426]" role="img" aria-label="Historical candles with the counter event marked in gold">
 {[0,1,2,3,4].map(i=><g key={i}><path d={'M0 '+(22+38.5*i)+'h560'} stroke="#223348"/><text x={564} y={26+38.5*i} fill="#b9cde6" fontSize={11}>{+(top-(top-low)*i/4).toPrecision(7)}</text></g>)}
 {bars.map((b,i)=>{const x=w*(i+.5),color=b.close>=b.open?'#38d7b2':'#fb7185'
 return <g key={b.time}><title>{utc(b.time)} UTC · {b.open} / {b.high} / {b.low} / {b.close}</title>
 {b===chosen&&<><path d={'M'+x+' 15v175'} stroke="#facc15" strokeDasharray="3 3"/><circle cx={x} cy={12} r={5} fill="#facc15"/></>}
 <line x1={x} x2={x} y1={y(b.high)} y2={y(b.low)} stroke={color}/><rect x={x-w*.31} width={w*.62} y={y(Math.max(b.open,b.close))} height={Math.max(1,Math.abs(y(b.open)-y(b.close)))} fill={color}/></g>})}</svg>
 <p className="text-xs my-2">Open {chosen.open} · High {chosen.high} · Low {chosen.low} · Close {chosen.close}</p>
 <div className="max-h-48 overflow-auto">{hits.map((h,i)=>{const b=data.candles[h.index];return <button type="button" key={i} onClick={()=>choose(keyOf(h))} className={'flex w-full flex-wrap justify-between p-2 text-xs border-b border-slate-800 '+(h===current?'bg-cyan-900':'')}><span>{utc(b.time)}</span><b>SBT {h.model}{h.variant}</b><span className={h.dir>0?'text-emerald-300':'text-rose-300'}>{h.dir>0?'Bullish':'Bearish'}</span><span>{b.close}</span></button>})}</div></>:<p className="py-5">No matching counter events in this sample.</p>}
 <p className="mt-3 text-xs text-slate-400">Gold marks the candle when the script recorded a positive count. Earlier pivots may differ. Events can later be invalidated. This is a historical sample, not a win rate.</p>
 </>}</dialog>
}
