import {attachEditor,editPreview} from '../../utils/liveEditBridge'
import {InkLayer} from './LessonInk'
import {geometry,validInk,describeInk,type Pen} from '../../utils/lessonInk'
import {ReferenceEdit} from './ReferenceEdit'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import source from './liveFrame.js?raw'
import {Mic,Undo2,Redo2,MapPin,ArrowRight} from 'lucide-react'

export const landscape={title:'Blue hour',html:`<!doctype html><html><head><title>Blue hour</title>
<style>body{margin:0;background:#101437}svg{width:100%;height:100vh;display:block}</style></head><body>
<svg viewBox="0 0 900 560" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#11183f"/><stop offset=".55" stop-color="#8266b3"/><stop offset=".8" stop-color="#ffa18c"/><stop offset="1" stop-color="#342962"/></linearGradient>
<linearGradient id="water" x2="0" y2="1"><stop stop-color="#ed98ac"/><stop offset="1" stop-color="#302d69"/></linearGradient>
</defs>
<rect width="900" height="560" fill="url(#sky)" data-layer="Sky"/>
<g data-layer="Stars" fill="#ffffff">${Array.from({length:48},(_,i)=>'<circle cx="'+(i*373%900)+'" cy="'+(i*67%210)+'" r="'+(i%3+.7)/2+'"/>').join('')}</g>
<g data-layer="Moon" fill="#fff7d3"><circle cx="690" cy="128" r="86" opacity=".08"/><circle cx="690" cy="128" r="66" opacity=".13"/><circle cx="690" cy="128" r="51"/></g>
<path data-layer="Ridge" d="M0 286L138 331 289 241 455 329 643 240 748 309 900 212V409H0Z" fill="#524379"/>
<g data-layer="Mountain" fill="#28295a"><path d="M40 394L178 290 216 278 319 139 355 186 390 202 562 394Z"/><path fill="#c4beef" d="M216 278L319 139 355 186 390 202 455 275 353 217 331 232 318 187 268 248 280 219Z"/><path fill="#141c47" d="M319 187L331 232 353 217 455 275 562 394 248 394Z"/></g>
<path data-layer="Lake" d="M0 394H900V560H0Z" fill="url(#water)"/>
<path data-layer="Reflection" stroke="#ffc5af" stroke-width="4" d="M596 400h153m-121 11h98m-135 9h120m-59 18h92m-120 16h93m-42 24h64"/>
<path data-layer="Shore" d="M0 344L262 431 97 463 451 560H0ZM900 325L714 406 844 448 627 560H900Z" fill="#0e1636"/>
</svg></body></html>`}

function shell(){
  const nonce=crypto.getRandomValues(new Uint32Array(5)).join('-')
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'"><script nonce="${nonce}">${source}</script>`
}

type Props={tool?:Pen|null;key?:number;html:string;change:(html:string)=>void;revise:(brief:string,now?:boolean)=>void}
export default function LiveLayout({html,change,revise,tool}:Props){
  const [evidence,record]=useState('')
  const pending=useRef<{id:number;finish:(message:string,ok:boolean)=>void}|null>(null)
  const serial=useRef(0)
  const [page]=useState(shell), frame=useRef<HTMLIFrameElement>(null)
  const [names,list]=useState<string[]>([]),[status,set]=useState({undo:false,redo:false,selected:-1,placing:false,message:''})
  const [brief,type]=useState(''),[listening,listen]=useState(false)
  const instruction=(names[status.selected]?'Change the layer named '+names[status.selected]+'. Preserve the other layers. ':'')+brief
  const mic=useRef<any>(null)
  const post=(action:string,value?:string|number|Record<string,string>)=>frame.current?.contentWindow?.postMessage({action,value},'*')
  const note=(message:string)=>set(s=>({...s,message}))
  const context=useRef('')
  context.current=JSON.stringify({selected:names[status.selected]||null,layers:names.slice(0,80),example:evidence})
  useLayoutEffect(()=>{
    const detach=attachEditor({
      read:()=>context.current,
      apply:command=>new Promise<string>((resolve,reject)=>{
        const target=frame.current?.contentWindow
        if(!target||pending.current)return reject(Error('Editor busy or unavailable. Try again.'))
        const id=++serial.current
        const timeout=setTimeout(()=>pending.current?.finish('Edit unconfirmed. Check the preview before retrying.',false),3000)
        pending.current={id,finish:(message,ok)=>{
          clearTimeout(timeout);pending.current=null
          if(ok)resolve(message)
          else {note(message);reject(Error(message))}
        }}
        target.postMessage({action:'verified',value:command,id},'*')
      })
    })
    return ()=>{detach();pending.current?.finish('Editor closed before verification.',false)}
  },[])
  useLayoutEffect(()=>{
    function receive(e:MessageEvent){
      if(!frame.current||e.source!==frame.current.contentWindow||e.data?.channel!=='prime-layout')return
      const {names,html,marks,receipt,...state}=e.data
      if(receipt){
        if(pending.current?.id===receipt.id)pending.current.finish(receipt.message,receipt.ok)
        return
      }
      if(validInk(marks))record(describeInk(marks))
      if(names){list(names);return}
      set(state)
      if(typeof html==='string'){
        try{change(html)}catch{pending.current?.finish('Project rejected the change. Undo before saving.',false);note('Could not apply this change. Undo it before saving.')}
      }
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[change])
  useEffect(()=>()=>{const m=mic.current;if(m){m.onresult=m.onerror=m.onend=null;m.abort()}},[])
  function apply(text:string){
    if(text.trim())void editPreview(text).then(note,e=>note(e.message))
  }
  function speak(){
    if(mic.current){mic.current.abort();return}
    const Voice=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
    if(!Voice){note('Voice unavailable here. Type a command or drag a layer.');return}
    try{
      const m=mic.current=new Voice()
      m.lang='en-US'
      m.onresult=(e:any)=>{const text=e.results[0][0].transcript;type(text);apply(text)}
      m.onerror=()=>note('Voice stopped. Check microphone access or type a command.')
      m.onend=()=>{listen(false);mic.current=null}
      m.start();listen(true)
    }catch{mic.current=null;note('Microphone unavailable. Type a command instead.')}
  }
  return <>
    <div className="pc-layout">
      <div className="pa-actions">
        <select aria-label="Choose layer" value={status.selected} onChange={e=>post('select',Number(e.target.value))}>
          <option disabled value={-1}>Pick a layer</option>
          {names.map((name,i)=><option key={i} value={i}>{name}</option>)}
        </select>
        <button disabled={status.selected<0} aria-pressed={status.placing} onClick={()=>post('place')}><MapPin/>Place</button>
        <button disabled={!status.undo} aria-label="Undo" onClick={()=>post('undo')}><Undo2/></button>
        <button disabled={!status.redo} aria-label="Redo" onClick={()=>post('redo')}><Redo2/></button>
      </div>
      <div className="pa-actions">
        <input aria-label="Layout command" placeholder="Move Moon left and Mountain right" value={brief} maxLength={400} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')apply(brief)}}/>
        <button title="Speak a command in English" aria-label="Voice command" aria-pressed={listening} onClick={speak}><Mic/>{listening?'Stop':''}</button>
        <button aria-label="Apply command" disabled={!brief.trim()} onClick={()=>apply(brief)}><ArrowRight/></button>
        <button title="Copy this instruction into the AI revision brief" disabled={!brief.trim()} onClick={()=>revise(instruction)}>To brief</button>
        <button disabled={!brief.trim()} title="Send project source and the instruction for a revised copy" onClick={()=>revise(instruction+(evidence?'\nPreserve this teacher example. '+evidence:''),true)}>AI revision</button>
      </div>
      <ReferenceEdit target={names[status.selected]||''} brief={brief} apply={patch=>post('style',patch)}/>
      <details><summary>Commands &amp; tips</summary><small>Drag or pick a layer and tap Place, then its destination. Try “move Moon left and Mountain right”, “up 20 pixels”, “make it larger”, “paint it gold” or select text and say “set text to Welcome”. To point, select a layer, draw with Pencil, then say “move it here”. Voice uses browser speech recognition. For other changes, use To brief then Revise with AI. Scripts pause during editing. Canvas and photos move as one layer.</small></details>
      <small role="status">{tool?'Tap or drag to draw. Choose Live edit to move marks.':listening?'Listening…':status.message||'Select and drag · Preview to run scripts'}</small>
    </div>
    <div data-lesson-geometry={evidence||undefined} style={{position:'relative',minHeight:240,flex:1}}>
    <iframe style={{position:'absolute',inset:0,height:'100%'}} title="Live layout" ref={frame} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={page} onLoad={()=>post('init',html)}/>
    {tool&&<InkLayer key={tool} marks={[]} tool={tool} add={mark=>frame.current?.contentWindow?.postMessage({action:'ink',value:{mark,...geometry(mark)}},'*')}/>}
    </div>
  </>
}
