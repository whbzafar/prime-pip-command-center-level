import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {destination,supportedSites,parseDevice,type DeviceAction} from '../../utils/deviceActions'
import {PrimeDrive} from './PrimeDrive'

export function DeviceSession({owner,ask}:{owner:boolean;ask?:(text:string)=>string}){
  const [pending,set]=useState<DeviceAction|null>(null)
  const [until,expire]=useState(0)
  const [status,report]=useState('')
  const [command,type]=useState('')
  const [running,busy]=useState(false)
  const [mini,minimize]=useState(false)
  const seq=useRef(0)
  const tabRef=useRef<Window|null>(null)
  const lastSite=useRef<Extract<DeviceAction,{kind:'web'}>['site']>('Google')
  const [last,setLast]=useState('')
  const [preview,view]=useState('')
  const [track,select]=useState('')
  useEffect(()=>()=>{if(track)URL.revokeObjectURL(track)},[track])
  function stop(){
    tabRef.current=null;lastSite.current='Google';setLast('');select('')
    view('');minimize(false);seq.current++
    set(null);expire(0);report('');type('')
  }
  function separate(url:string){
    view('')
    const width=Math.max(400,window.innerWidth-460)
    const tab=window.open(url,'_blank','popup,width='+width+',height='+Math.max(480,window.innerHeight-60)+',left='+window.screenX+',top='+window.screenY)
    if(tab)tab.opener=null
    report(tab?'Separate window requested. Check the destination before signing in.':'Window blocked. Use the direct link.')
  }
  function open(a:Extract<DeviceAction,{kind:'web'}>){
    const action=a.follow?{...a,site:lastSite.current}:a
    const url=destination(action)
    const label=action.site+(action.text?' search':'')
    view('');setLast(url)
    try {
      let tab=tabRef.current
      if(!tab||tab.closed||navigator.userActivation?.isActive){
        tab=window.open(url,'_blank')
        if(tab)tab.opener=null
      }else{
        tab.location.href=url
        try{tab.focus()}catch{/* browser manages focus */}
      }
      if(tab){
        tabRef.current=tab
        lastSite.current=action.text||['YouTube','Facebook','Google','Maps','GitHub','Bing'].includes(action.site)?action.site:'Google'
        set(null)
        return 'Sent '+label+' to a browser tab. Check Device controls if it did not appear.'+(action.site==='YouTube'&&action.text?' Select a video to play it.':'')
      }
    }catch{tabRef.current=null}
    set(action)
    return 'Pop-up blocked. Tap the link below to continue.'
  }
  useEffect(()=>{
    if(!until)return
    const timer=setTimeout(stop,Math.max(0,until-Date.now()))
    return ()=>clearTimeout(timer)
  },[until])
  useEffect(()=>{
    function handle(e:Event){
      const d=(e as CustomEvent).detail
      if(typeof d?.input!=='string')return
      minimize(false)
      if(pending&&pending.kind!=='connect'&&!(pending.kind==='web'&&until>Date.now())){d.status='Finish or cancel the current device request first.';return}
      const action:DeviceAction|null=parseDevice(d.input) || (d.source==='desktop' && d.input.trim()?{kind:'pc',text:d.input.slice(0,300)}:null)
      if(!action){d.status='Try “Search Google for …” or “Open YouTube”.';return}
      if(action.kind==='pc'&&!owner){d.status='Windows control is restricted to the owner.';return}
      if(action.kind==='web'&&until>Date.now()&&(d.source==='typed'||d.source==='speech')){
        d.status=open(action);report(d.status);return
      }
      view('');setLast('');if(action.kind==='pc'||action.kind==='audio'){expire(0);tabRef.current=null;lastSite.current='Google'}
      set(action);report('')
      d.status='Review the request in Device controls. No action taken yet.'
    }
    window.addEventListener('prime-device-request',handle)
    return ()=>window.removeEventListener('prime-device-request',handle)
  },[pending,until,owner])
  if(!pending&&!until)return null
  const pc=pending?.kind==='pc'
  const address=pending?.kind==='address'
  const audio=pending?.kind==='audio'
  const share=pending?.kind==='share'
  const web=pending?.kind==='web'
  const btn='rounded-lg px-3 py-2 border border-white/20 hover:bg-white/10'
  return createPortal(<>
    {preview&&<section aria-label="Site workspace" className="fixed flex flex-col bg-slate-950 text-white rounded-xl overflow-hidden border border-cyan-300/30" style={{zIndex:2147483645,left:8,top:8,bottom:8,right:window.innerWidth>820?432:8}}>
      <div className="flex flex-wrap items-center gap-2 text-sm p-2">
        <b className="mr-auto">{new URL(preview).hostname}</b>
        <button className={btn} onClick={()=>separate(preview)}>Open separately</button>
        <button className={btn} onClick={()=>view('')}>Close preview</button>
      </div>
      <p className="text-xs p-2">If this site blocks previews or needs sign-in, open it separately.</p>
      <iframe title="Interactive site preview" key={preview} className="bg-white flex-1 w-full" referrerPolicy="no-referrer" sandbox="allow-scripts allow-forms" src={preview}/>
    </section>}
    <aside hidden={!!preview&&window.innerWidth<=820} role="dialog" aria-label="Device controls" className="fixed rounded-2xl shadow-2xl border border-cyan-400/40 text-white p-4 text-sm space-y-3 overflow-auto" style={{zIndex:2147483646,right:10,top:10,width:'min(410px, 95vw)',maxHeight:'85dvh',background:'#071327',overflowWrap:'anywhere'}}>
    <div className="flex justify-between items-center"><b className="text-cyan-200">Prime · {pc?'Windows control':until?'Browser session active':'Device controls'}</b>
    {!running&&<button className={btn} onClick={stop}>{until?'Stop':'Cancel'}</button>}</div>
    {until>0&&!pending&&<button className={btn} onClick={()=>minimize(!mini)}>{mini?"Show commands":"Minimize"}</button>}
    {mini&&!pending?null:pc?<PrimeDrive initialGoal={pending.text} onBusy={busy}/>:<>
      {web&&<p className="font-semibold">{pending.text?'Search '+pending.site+' for “'+pending.text+'”':'Open '+pending.site}</p>}
      {address?<>{until>0&&<button className={btn} onClick={()=>{view("");set(null);report("")}}>Back to commands</button>}<p>Review this external address. Open only sites you trust.</p><p className="font-mono" dir="ltr">{pending.url}</p>
        <a className={btn} href={pending.url} target="_blank" rel="noopener noreferrer" onClick={()=>{if(!until)stop();else set(null)}}>Open site</a>
        <button className={btn} onClick={()=>separate(pending.url)}>Side by side</button>
        <button className={btn} onClick={()=>view(pending.url)}>Preview here</button>
      </>:audio?<><p>Play “{pending.text}” from this device</p><p>Select your audio file. It stays on this device.</p>
        <input type="file" accept="audio/*" aria-label="Choose audio file" onChange={e=>{const f=e.target.files?.[0];if(f)select(URL.createObjectURL(f))}}/>
        {track&&<audio key={track} controls autoPlay src={track} className="w-full" onPlaying={()=>report('Playing the selected recording.')} onError={()=>report('Unable to play this file. Choose another audio format.')}/>}</>:share?<><p>Share this text using your device?</p><blockquote>{pending.text}</blockquote>
        {navigator.share!==undefined?<button className={btn} onClick={async()=>{
          const id=seq.current
          try{await navigator.share({text:pending.text});if(id===seq.current)stop()}catch{if(id===seq.current)report('Sharing canceled or unavailable.')}
        }}>Choose app</button>:<p>Sharing unavailable. Select and copy the text above.</p>}</>:<>
      {!until?<p>Allow requested sites and searches for 10 minutes? Typed and spoken commands can open tabs or change the last Prime tab. Queries go to the selected site. No screen or keyboard access.</p>:<p>Until {new Date(until).toLocaleTimeString()} · Supported sites only</p>}
      <details><summary>Supported sites</summary>{supportedSites.join(", ")}</details>
      {(!until||web)&&<button className="rounded-lg bg-cyan-300 text-black font-bold px-4 py-2" onClick={()=>{
        if(until&&Date.now()>=until)return stop()
        if(!until){lastSite.current="Google";tabRef.current=null;expire(Date.now()+600000)}
        if(web)report(open(pending));else set(null)
      }}>{until?'Open':'Allow'}</button>}
      {until>0&&!web&&<form className="flex gap-2" onSubmit={e=>{
        e.preventDefault()
        if(Date.now()>=until)return stop()
        const a=parseDevice(command)
        view('')
        if(a?.kind==='web'){report(open(a));type('')}
        else if(a?.kind==='pc'&&owner){expire(0);setLast("");set(a);type("");report("")}
        else if(a?.kind==='address'||a?.kind==='audio'||a?.kind==='share'){setLast('');set(a);type('');report('')}
        else if(!a&&ask&&command.trim()){const msg=ask(command.trim());report(msg);if(msg.startsWith('Sent'))type('');setLast('')}
        else report('Try “Open Google”, “Search Maps for Lahore” or “Share text Hello”.')
      }}><input aria-label="Device command" className="min-w-0 flex-1 bg-black/30 p-2 rounded-lg" placeholder="Open Facebook or ask Prime…" value={command} onChange={e=>type(e.target.value)}/><button className={btn}>Run</button></form>}
      {until>0&&!web&&<p className="text-xs text-slate-300">Other questions go to Ask Prime. See chat for answers.</p>}
      {until>0&&!web&&<p className="text-xs">Type a website address to review it.{owner&&" Use Open app … for a paired Windows PC."}</p>}
      {owner&&!web&&<button className={btn} onClick={()=>{view('');expire(0);report('');set({kind:'pc',text:''})}}>Control Windows PC</button>}
      </>}
      {status&&<p role="status">{status}</p>}
      {last&&<div className="flex gap-2 flex-wrap items-center"><button className={btn} onClick={()=>separate(last)}>Side by side</button><button className={btn} onClick={()=>view(last)}>Preview here</button><a className="underline" href={last} target="_blank" rel="noreferrer" onClick={()=>set(null)}>Open {new URL(last).hostname} directly</a></div>}
    </>}
  </aside></>,document.body)
}
