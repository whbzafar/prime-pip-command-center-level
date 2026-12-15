import React,{useState,useRef,useEffect} from 'react'
export type Layer='title'|'object'
type Pose={x:number;y:number;scale:number}
export type Layout=Record<Layer,Pose>
export const original:Layout={title:{x:0,y:0,scale:1},object:{x:0,y:0,scale:1}}
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
export function position(layout:Layout,layer:Layer,tall:boolean,film:boolean){
  const p=layout[layer]
  return {x:p.x+(tall||film ? .5:layer==='title' ? .28:.733),y:p.y+(tall&&!film?(layer==='title' ? .7:.28):.5)}
}
export function modify(layout:Layout,layer:Layer,tall:boolean,film:boolean,dx:number,dy:number,scale=1){
  const p=layout[layer], center=position(layout,layer,tall,film)
  return {...layout,[layer]:{x:p.x+clamp(center.x+dx,.04,.96)-center.x,y:p.y+clamp(center.y+dy,.04,.96)-center.y,scale:clamp(p.scale*scale,.2,3)}}
}
export function instructions(layout:Layout,layer:Layer,tall:boolean,film:boolean,footage:boolean,text:string){
  let current=layout
  for(const phrase of text.toLowerCase().replace(/[.!?]+$/,'').split(/,|\band\b/)){
    const key=/\b(title|text|caption)\b/.test(phrase)?'title':/\b(object|model|shape)\b/.test(phrase)?'object':layer
    if((film&&key==='title')||(footage&&key==='object'))throw Error('This layer is unavailable in this scene.')
    const c=position(current,key,tall,film)
    const dir=phrase.match(/\b(left|right|up|down|top|bottom|center|centre|larger|bigger|smaller)\b/)?.[0]
    if(!dir)throw Error('Try “move title up and object left” or “make it larger”.')
    const step=Number(phrase.match(/(\d+)(?:%| percent)/)?.[1]||10)/100
    const center=/^cent/.test(dir)
    current=modify(current,key,tall,film,center ? .5-c.x:dir==='left'?-step:dir==='right'?step:0,
      center ? .5-c.y:dir==='up'?-step:dir==='down'?step:dir==='top' ? .16-c.y:dir==='bottom' ? .84-c.y:0,
      dir==='smaller' ? .8:/larger|bigger/.test(dir)?1.25:1)
  }
  return current
}
export function useMotionLayout(tall:boolean,film:boolean,footage:boolean,locked:boolean){
  const [layer,pick]=useState<Layer>('object'),[command,type]=useState(''),[message,note]=useState('')
  const [layout,set]=useState(original)
  const active=film?'object':footage?'title':layer
  const history=useRef<Layout[]>([]),mic=useRef<any>(null)
  const drag=useRef<{x:number;y:number;layer:Layer;layout:Layout;id:number}|null>(null)
  function save(){history.current.push(layout);if(history.current.length>50)history.current.shift()}
  function apply(text:string){
    try{const next=instructions(layout,active,tall,film,footage,text);save();set(next);note('Updated preview')}
    catch(e){note((e as Error).message)}
  }
  useEffect(()=>()=>{const m=mic.current;if(m){m.onresult=m.onend=m.onerror=null;m.abort();mic.current=null}},[film,footage,tall,locked,layout,active])
  function voice(){
    const Voice=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
    if(!Voice){note('Voice unavailable in this browser. Type your command.');return}
    if(mic.current){mic.current.abort();return}
    try{
      const m=mic.current=new Voice()
      m.lang='en-US'
      m.onresult=(e:any)=>{const t=e.results[0][0].transcript;type(t);apply(t)}
      m.onerror=()=>note('Speech stopped. Type your command or check microphone access.')
      m.onend=()=>{mic.current=null;note(v=>v==='Listening…'?'':v)}
      m.start();note('Listening…')
    }catch{mic.current=null;note('Microphone unavailable.')}
  }
  function point(e:React.PointerEvent<HTMLCanvasElement>){
    const el=e.currentTarget,b=el.getBoundingClientRect(),s=Math.min(b.width/el.width,b.height/el.height)
    return {x:(e.clientX-b.left-b.width/2)/(el.width*s)+.5,y:(e.clientY-b.top-b.height/2)/(el.height*s)+.5}
  }
  const events={
    onPointerDown(e:React.PointerEvent<HTMLCanvasElement>){
      if(locked||!e.isPrimary||e.button!==0)return
      const {x,y}=point(e)
      const distance=(key:Layer)=>{const c=position(layout,key,tall,film);return Math.hypot(x-c.x,y-c.y)}
      const target=film||footage?active:distance('title')<distance('object')?'title':'object'
      e.currentTarget.setPointerCapture(e.pointerId);pick(target);save()
      drag.current={x,y,layer:target,layout,id:e.pointerId}
    },
    onPointerMove(e:React.PointerEvent<HTMLCanvasElement>){
      const d=drag.current
      if(!d||locked||d.id!==e.pointerId)return
      const p=point(e);set(modify(d.layout,d.layer,tall,film,p.x-d.x,p.y-d.y))
    },
    onLostPointerCapture(){drag.current=null}
  }
  const controls=<fieldset disabled={locked} style={{minWidth:0}}>
    <legend>Live edit · Drag the preview or give a command</legend>
    <div className="pa-actions">
      {!film&&<button aria-pressed={active==='title'} onClick={()=>pick('title')}>Title</button>}
      {!footage&&<button aria-pressed={active==='object'} onClick={()=>pick('object')}>Object</button>}
      <button onClick={()=>apply('smaller')}>Smaller</button><button onClick={()=>apply('larger')}>Larger</button>
      <button onClick={()=>set(history.current.pop()||layout)}>Undo</button>
      <button onClick={()=>{save();set(original)}}>Reset</button>
    </div>
    <div className="pa-actions"><input style={{flex:1,minWidth:110}} aria-label="Motion command" placeholder="Move it left 15%" value={command} maxLength={240} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')apply(command)}}/>
      <button onClick={voice}>Voice</button><button onClick={()=>apply(command)}>Apply</button></div>
    <small role="status">{message}</small>
  </fieldset>
  return {layout,controls,events}
}
