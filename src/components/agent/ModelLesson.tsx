import React,{useState,useEffect} from 'react'
import {AUTHORITATIVE_SBT_MODELS as models} from '../../data/sbtModelsSourceData'
const button="rounded-lg bg-slate-800 px-3 py-2 text-xs hover:bg-cyan-900 disabled:opacity-40"
export default function Lesson({number,quiz=false}:{number:number;quiz?:boolean}){
 const [round,next]=useState(0),[score,points]=useState(0),[picked,pick]=useState(0)
 const [deck,deal]=useState(()=>shuffle(Array.from({length:10},(_,i)=>i+1)))
 const id=quiz?deck[round]:number
 const m=models.find(x=>x.modelNumber===id)!
 const [step,seek]=useState(m.candles.length),[play,run]=useState(false),[zones,toggle]=useState(true)
 const [zoom,magnify]=useState(false)
 const total=m.candles.length,n=Math.min(step,total),c=m.candles[n-1]
 useEffect(()=>{if(!play)return;if(n>=total){run(false);return}
 const timer=setTimeout(()=>seek(n+1),570);return()=>clearTimeout(timer)},[play,n,total])
 const reveal=!quiz||!!picked
 return <div dir="ltr" className="mx-auto max-w-2xl space-y-2 rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-200">
 <div className="flex justify-between text-xs font-bold text-cyan-300"><span>{quiz?'Identify the setup · '+(round+1)+'/10':'SBT '+id+' · Course replay'}</span>{quiz?<span>{score} points</span>:<span>Illustration</span>}</div>
 <div className="overflow-x-auto rounded-lg bg-gradient-to-br from-slate-900 to-black">
 <svg style={{width:zoom?'190%':'100%',maxHeight:zoom?650:370}} viewBox={m.viewBox} role="img" aria-label="SBT course example">
 {zones&&m.zones.map(z=><g key={z.id}><rect x={z.x} y={z.y} width={z.width} height={z.height} fill="#06b6d427" stroke="#22d3ee"/><text x={z.x} y={z.y-5} fill="#67e8f9" fontSize="12">{z.label}</text></g>)}
 {zones&&m.lines.map(l=><g key={l.id}><line x1={l.x1} x2={l.x2} y1={l.y1} y2={l.y2} stroke="#fbbf24" strokeDasharray="4 3"/><text x={l.labelX??l.x1} y={l.labelY??l.y1-5} fill="#fcd34d" fontSize="12">{l.label}</text></g>)}
 {m.candles.slice(0,n).map((v,i)=>{
 const w=v.width||12,color=v.type==='BULLISH'?'#2dd4bf':'#fb7185'
 const label=id===1?[3,7,10].indexOf(i):-1
 return <g key={i} onClick={()=>{seek(i+1);run(false)}} cursor="pointer">
 <path d={'M'+v.x+' '+v.highY+'V'+v.lowY} stroke={color} strokeWidth={2}/>
 <rect x={v.x-w/2} width={w} y={Math.min(v.openY,v.closeY)} height={Math.max(1,Math.abs(v.openY-v.closeY))} fill={color} stroke={i===n-1?'white':'none'}/>
 {zones&&label>=0&&<text x={v.x} y={label===1?v.lowY+18:v.highY-8} textAnchor="middle" fontSize="16" fill="white">{label+1}</text>}</g>})}
 </svg></div>
 <input type="range" className="w-full accent-cyan-400" aria-label="Reveal candles" min={1} max={total} value={n} onChange={e=>{run(false);seek(+e.target.value)}}/>
 <div className="flex flex-wrap items-center gap-1"><button className={button} onClick={()=>{if(n===total)seek(1);run(!play)}}>{play?'Pause':n===total?'Replay':'Play'}</button><button className={button} onClick={()=>toggle(!zones)}>{zones?'Hide':'Show'} zones</button><button className={button} onClick={()=>magnify(!zoom)}>{zoom?'Fit':'Zoom'}</button><small>{n}/{total} · {c?.type.toLowerCase()}</small></div>
 {quiz&&<div className="grid grid-cols-5 gap-1">{models.slice(0,10).map(({modelNumber:k})=><button key={k} disabled={!!picked} className={button} style={{background:picked&&k===id?'#047857':picked===k?'#be123c':undefined}} onClick={()=>{pick(k);if(k===id)points(score+100)}}>{k}</button>)}</div>}
 {reveal&&<><strong>{quiz?(picked===id?'Correct! ':'Review · ')+'Model '+id:''}</strong><p>{m.subtitle}</p>
 <details><summary className="cursor-pointer text-cyan-300">Rules, entry and invalidation</summary>{m.rules.map((r,i)=><p key={i}>{i+1}. {r}</p>)}<p>{m.entryCondition}</p><p>{m.invalidationCondition}</p><p>{m.targetCondition}</p></details>
 {quiz&&<button className={button} onClick={()=>{if(round===9){points(0);deal(shuffle([...deck]))}next((round+1)%10);pick(0);seek(999);run(false);magnify(false)}}>{round===9?'Play again':'Next setup →'}</button>}</>}
 </div>
}
function shuffle(a:number[]){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
