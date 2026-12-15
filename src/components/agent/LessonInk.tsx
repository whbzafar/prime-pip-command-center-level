import React,{useRef,useState} from 'react'
import {Pencil,Undo2} from 'lucide-react'
import {geometry,describeInk,type Mark,type Pen} from '../../utils/lessonInk'

export function InkTools({tool,choose,undo,disabled=false}:{tool:Pen|null;choose:(p:Pen|null)=>void;undo?:()=>void;disabled?:boolean}){
  return <>{(['pencil','green','red'] as const).map(p=>{
    const label=p==='pencil'?'Pencil':p==='green'?'Green candle':'Red candle'
    return <button type="button" key={p} disabled={disabled} title={label+' · tap or drag, select again to exit'} aria-label={label} aria-pressed={tool===p} onClick={()=>choose(tool===p?null:p)}>
      {p==='pencil'?<><Pencil size={16}/>Pencil</>:<svg aria-hidden width="18" height="20" viewBox="0 0 18 22" style={{color:p==='green'?'#34e5aa':'#ff586e'}}><path stroke="currentColor" strokeWidth="2" d="M9 0v22"/><rect fill="currentColor" x="4" y="4" width="10" height="14" rx="1"/></svg>}
    </button>
  })}{undo&&<button aria-label="Undo mark" onClick={undo}><Undo2 size={16}/></button>}</>
}

export function InkLayer({marks,tool=null,add}:{key?:string;marks:Mark[];tool?:Pen|null;add?:(m:Mark)=>void}){
  const drag=useRef<{id:number;mark:Mark}|null>(null)
  const [draft,draw]=useState<Mark|null>(null)
  function point(e:React.PointerEvent<SVGSVGElement>):[number,number]{
    const r=e.currentTarget.getBoundingClientRect()
    const unit=(n:number)=>Math.round(1000*Math.max(0,Math.min(1,n)))
    return [unit((e.clientX-r.left)/r.width),unit((e.clientY-r.top)/r.height)]
  }
  function update(e:React.PointerEvent<SVGSVGElement>){
    const d=drag.current
    if(!d||d.id!==e.pointerId)return
    const {tool,points}=d.mark, [x,y]=point(e),[a,b]=points[0]
    if(tool==='pencil'){
      const [u,v]=points[points.length-1]
      if(Math.hypot(x-u,y-v)>2){
        if(points.length>=400)points.splice(0,400,...points.filter((_,i)=>i%2===0))
        points.push([x,y])
      }
    }else points[1]=[a,Math.abs(y-b)<8?b+(b>850?-104:104):y]
    draw({...d.mark})
    return d.mark
  }
  function cancel(){drag.current=null;draw(null)}
  return <svg aria-label="Lesson markings" data-lesson-geometry={marks.length?describeInk(marks):undefined} viewBox="0 0 1000 1000" preserveAspectRatio="none"
    style={{position:'absolute',inset:0,width:'100%',height:'100%',zIndex:3,touchAction:'none',cursor:'crosshair',pointerEvents:tool?'auto':'none'}}
    onPointerDown={e=>{
      if(!tool||e.button!==0||!e.isPrimary)return
      e.currentTarget.setPointerCapture(e.pointerId)
      const [x,y]=point(e)
      drag.current={id:e.pointerId,mark:{tool,points:[[x,y],[x+.1,y]]}}
      update(e)
    }} onPointerMove={update} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerUp={e=>{const mark=update(e);if(mark){cancel();add?.(mark)}}}>
    {(draft?[...marks,draft]:marks).map((m,i)=>{
      const {d,color,fill}=geometry(m)
      return <path key={i} d={d} fill={fill} stroke={color} strokeWidth={m.tool==='pencil'?5:2} strokeLinejoin="round" strokeLinecap="round"/>
    })}
  </svg>
}
