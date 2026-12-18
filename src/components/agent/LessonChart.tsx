import React,{useState} from 'react'
import {lessonExamples,type Example} from '../../utils/lessonExample'
import type {Lesson} from '../../utils/courseMap'
import {InkLayer} from './LessonInk'

function Candles({example}:{example:Example;key?:string}){
  const {bars,caption}=example
  const [step,move]=useState(bars.length)
  const max=Math.max(...bars.map(b=>b[1])), min=Math.min(...bars.map(b=>b[2]))
  const y=(price:number)=>max===min?112:24+168*((max-price)/(max-min))
  const dx=510/Math.max(5,bars.length), width=Math.min(28,dx*.62)
  const start=278-(bars.length-1)*dx/2
  return <>
    <svg viewBox="0 0 610 230" width="100%" role="img" aria-label={caption} style={{background:'#081329',borderRadius:12}}>
      {[0,1,2,3,4].map(i=><g key={i}><path d={'M16 '+(24+42*i)+'h525'} stroke="#20334e"/>
        <text x={548} y={28+42*i} fill="#a2b8d4" fontSize={12}>{Number((max-(max-min)*i/4).toPrecision(5))}</text></g>)}
      {bars.slice(0,step).map(([o,h,l,c],i)=>{
        const x=start+i*dx, color=c>o?'#2dd4bf':c<o?'#fb7185':'#fbbf24'
        return <g key={i}><title>{'Open '+o+' High '+h+' Low '+l+' Close '+c}</title>
          <path stroke={color} strokeWidth="2" d={'M'+x+' '+y(h)+'V'+y(l)}/>
          <rect x={x-width/2} y={y(Math.max(o,c))} width={width} height={Math.max(2,Math.abs(y(o)-y(c)))} fill={color} rx="2"/>
          <text x={x} y="217" textAnchor="middle" fontSize="12" fill="#bacce4">{i+1}</text>
        </g>
      })}
    </svg>
    <label>Candle {step} of {bars.length}<input aria-label="Replay example" style={{width:'100%'}} type="range" min={1} max={bars.length} value={step} onChange={e=>move(Number(e.target.value))}/></label>
    <p>{caption}</p>
  </>
}
export function LessonChart({items,code}:{items:Lesson[];code:string}){
  const lessons=items.flatMap((x,i)=>x.approved?[{...x,id:'L'+(i+1)}]:[])
  const examples=lessonExamples(code,lessons.map(l=>l.id))
  const [selected,choose]=useState('')
  const lesson=lessons.find(l=>l.id===selected)||lessons.find(l=>examples.some(x=>x.id===l.id))||lessons[0]
  if(!lesson)return null
  const example=examples.find(x=>x.id===lesson.id)
  return <article>
    <h3>Lesson replay</h3>
    <div className="pa-actions">{lessons.map(l=><button key={l.id} aria-pressed={lesson===l} onClick={()=>choose(l.id)}>{l.id}</button>)}</div>
    {lesson.diagram?.length?<><small>Your original marks</small><div style={{position:'relative',aspectRatio:'16/9',background:'#101b30'}}><InkLayer marks={lesson.diagram}/></div></>:null}
    {example?<><small>Illustrative candles · synthetic prices · Pine has not run</small>
      <Candles key={JSON.stringify(example)} example={example}/></>:<p>No valid example for this lesson. Use Revise to request an example.</p>}
    <details><summary>Approved rule</summary><p style={{whiteSpace:'pre-wrap'}}>{lesson.notes}</p></details>
  </article>
}
