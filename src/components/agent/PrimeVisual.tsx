import React,{useRef} from 'react'
import {diagram,prefix,language,languages} from '../../utils/primeVisual'
export function LanguagePicker({disabled=false}:{disabled?:boolean}){
 return <select aria-label="Call language" className="prime-lang" disabled={disabled} defaultValue={language()} onChange={e=>{
   try{localStorage.setItem('prime:call-language',e.target.value)}catch{}
 }}>{Object.entries(languages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
}
export function PrimeVisual({text}:{text:string}){
 const dialog=useRef<HTMLDialogElement>(null)
 const d=text.startsWith(prefix)?diagram(text):null
 if(!d)return <span>{text}</span>
 const max=Math.max(...d.bars.map(b=>b[1])),min=Math.min(...d.bars.map(b=>b[2]))
 const y=(p:number)=>max===min?95:12+(max-p)/(max-min)*162
 const dx=Math.min(65,380/d.bars.length)
 const figure=<figure className="prime-figure" dir="auto"><strong>{d.title}</strong>
 {!!d.bars.length&&<><svg width="100%" viewBox="0 0 400 202" role="img" aria-label={d.title}>
 {[12,52,93,134,174].map(n=><path key={n} d={'M5 '+n+'h390'} stroke="#27384d" strokeDasharray="3 4"/>)}
 {d.bars.map(([o,h,l,c],i)=>{
 const x=200+(i-(d.bars.length-1)/2)*dx,color=c===o?'#ffc767':c>o?'#36dcc1':'#ff6589'
 return <g key={i}><title>{[o,h,l,c].join(' / ')}</title><path d={'M'+x+' '+y(h)+'V'+y(l)} stroke={color} strokeWidth="2"/>
 <rect x={x-dx*.29} width={dx*.58} y={y(Math.max(o,c))} height={Math.max(2,Math.abs(y(o)-y(c)))} fill={color} rx="2"/>
 <text x={x} y={196} textAnchor="middle" fill="#b9cbe7" fontSize={d.bars.length>18?9:13}>{i+1}</text></g>
 })}
 </svg><small>Illustrative candles · synthetic prices</small></>}
 <ol>{d.steps.map((x,i)=><li key={i}><b>{i+1}</b><span>{x}</span></li>)}</ol></figure>
 return <>{figure}<button className="prime-expand" onClick={()=>dialog.current?.showModal()}>Expand diagram ↗</button>
 <dialog ref={dialog} className="prime-diagram"><button className="prime-expand" onClick={()=>dialog.current?.close()}>Close</button>{figure}</dialog></>
}
