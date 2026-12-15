import React,{useEffect,useRef,useState} from 'react'
import {agentApi} from '../../utils/agentCloud'
import {region,visualPatch,type Patch} from '../../utils/visualPatch'

type Props={target:string;brief:string;apply:(patch:Patch)=>void}
export function ReferenceEdit({target,brief,apply}:Props){
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null)
  const anchor=useRef<{x:number;y:number}|null>(null),job=useRef(0)
  const [box,mark]=useState<ReturnType<typeof region>|null>(null)
  const [live,show]=useState(false),[busy,wait]=useState(false),[msg,note]=useState('')
  const [crop,preview]=useState(''),[patch,propose]=useState<Patch|null>(null)
  function reset(){job.current++;propose(null);note('');wait(false)}
  function stop(){
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null
    if(video.current)video.current.srcObject=null
    reset();show(false);mark(null);preview('');anchor.current=null
  }
  useEffect(()=>()=>stop(),[])
  useEffect(reset,[target,brief])
  async function share(){
    stop()
    const n=job.current
    try{
      const s=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})
      if(!video.current||n!==job.current){s.getTracks().forEach(t=>t.stop());return}
      stream.current=s;s.getVideoTracks()[0].onended=()=>{if(stream.current===s)stop()}
      video.current.srcObject=s;show(true);await video.current.play()
    }catch{stop();note('Screen sharing unavailable or cancelled. Use a desktop browser or describe the style.')}
  }
  function point(e:React.PointerEvent<HTMLDivElement>){
    const b=e.currentTarget.getBoundingClientRect()
    return {x:Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),y:Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))}
  }
  function capture(e:React.PointerEvent<HTMLDivElement>){
    const v=video.current
    if(!anchor.current||!v?.videoWidth||!e.isPrimary)return
    const r=region(anchor.current,point(e));anchor.current=null;mark(r)
    const w=r.w*v.videoWidth,h=r.h*v.videoHeight
    if(w<10||h<10){note('Drag a larger rectangle.');return}
    const canvas=document.createElement('canvas'),scale=Math.min(1,960/Math.max(w,h))
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
    canvas.getContext('2d')!.drawImage(v,r.x*v.videoWidth,r.y*v.videoHeight,w,h,0,0,canvas.width,canvas.height)
    preview(canvas.toDataURL('image/jpeg',.84))
  }
  async function suggest(){
    reset();const n=job.current;wait(true)
    try{
      const r=await agentApi('/course-bench',{mode:'style',question:brief||'Match this reference',...(crop?{image:crop}:{})})
      if(n===job.current)propose(visualPatch(r.text))
    }catch(e:any){if(n===job.current)note(e.message||'Try another selection.')}
    finally{if(n===job.current)wait(false)}
  }
  return <details onToggle={e=>{if(!e.currentTarget.open)stop()}}>
    <summary>Style from screen or prompt</summary>
    <small>Select a project layer. Describe the change in the command box or share a window and drag over a reference. Only the crop shown below and your instruction go to AI when you choose Suggest style.</small>
    <div className="pa-actions">
      <button onClick={live?stop:share}>{live?'Stop sharing':'Share reference'}</button>
      <button disabled={busy||!target||(!crop&&!brief.trim())} onClick={suggest}>{busy?'Reading style…':'Suggest style'}</button>
      {crop&&<button onClick={()=>{reset();preview('');mark(null)}}>Clear crop</button>}
    </div>
    <div hidden={!live} style={{position:'relative',maxWidth:420,touchAction:'none',cursor:'crosshair'}}
      onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;reset();preview('');mark(null);anchor.current=point(e);e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(anchor.current&&e.isPrimary)mark(region(anchor.current,point(e)))}}
      onPointerCancel={()=>{anchor.current=null;mark(null)}} onPointerUp={capture}>
      <video muted playsInline ref={video} style={{display:'block',width:'100%',height:'auto',maxHeight:'none',pointerEvents:'none'}}/>
      {box&&<span style={{position:'absolute',left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%',outline:'2px solid cyan',pointerEvents:'none'}}/>}
    </div>
    {crop&&<img src={crop} alt="Selected reference sent only on request" style={{maxHeight:110,maxWidth:'100%'}}/>}
    {patch&&<div><small>{Object.entries(patch).map(([k,v])=>k+' '+v).join(' · ')}</small>
      <button onClick={()=>{apply(patch);reset()}}>Apply to {target}</button></div>}
    <small role="status">{msg}</small>
  </details>
}
