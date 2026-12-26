import React,{useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {destination,parseDevice,type DeviceAction} from '../../utils/deviceActions'
import {PrimeDrive} from './PrimeDrive'

export function DeviceSession({owner}:{owner:boolean}){
  const [pending,set]=useState<DeviceAction|null>(null)
  const [until,expire]=useState(0)
  const [status,report]=useState('')
  const [command,type]=useState('')
  const [running,busy]=useState(false)
  const [mini,minimize]=useState(false)
  const seq=useRef(0)
  function stop(){
    minimize(false);seq.current++
    set(null);expire(0);report('');type('')
  }
  function open(a:Extract<DeviceAction,{kind:'web'}>){
    try {
      const tab=window.open('about:blank','_blank')
      if(tab){
        tab.opener=null
        tab.location.replace(destination(a))
        set(null)
        return 'Opened a '+a.site+' tab. Check the tab for results.'
      }
    }catch{/* leave the reviewed link available */}
    set(a)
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
      if(pending){d.status='Finish or cancel the current device request first.';return}
      const action:DeviceAction|null=d.source==='desktop' && d.input.trim()?{kind:'pc',text:d.input.slice(0,300)}:parseDevice(d.input)
      if(!action){d.status='Try “Search Google for …” or “Open YouTube”.';return}
      if(action.kind==='pc'&&!owner){d.status='Windows control is restricted to the owner.';return}
      if(action.kind==='web'&&until>Date.now()&&d.source==='typed'&&navigator.userActivation?.isActive){
        d.status=open(action);report(d.status);return
      }
      if(action.kind==='pc')expire(0)
      set(action);report('')
      d.status='Review the request in Device controls. No action taken yet.'
    }
    window.addEventListener('prime-device-request',handle)
    return ()=>window.removeEventListener('prime-device-request',handle)
  },[pending,until,owner])
  if(!pending&&!until)return null
  const pc=pending?.kind==='pc'
  const share=pending?.kind==='share'
  const web=pending?.kind==='web'
  const btn='rounded-lg px-3 py-2 border border-white/20 hover:bg-white/10'
  return createPortal(<aside role="dialog" aria-label="Device controls" className="fixed rounded-2xl shadow-2xl border border-cyan-400/40 text-white p-4 text-sm space-y-3 overflow-auto" style={{zIndex:2147483646,right:10,top:10,width:'min(410px, 95vw)',maxHeight:'85dvh',background:'#071327',overflowWrap:'anywhere'}}>
    <div className="flex justify-between items-center"><b className="text-cyan-200">Prime · {pc?'Windows control':until?'Browser session active':'Device controls'}</b>
    {!running&&<button className={btn} onClick={stop}>{until?'Stop':'Cancel'}</button>}</div>
    {until>0&&!pending&&<button className={btn} onClick={()=>minimize(!mini)}>{mini?"Show commands":"Minimize"}</button>}
    {mini&&!pending?null:pc?<PrimeDrive initialGoal={pending.text} onBusy={busy}/>:<>
      {web&&<p className="font-semibold">{pending.text?'Search '+pending.site+' for “'+pending.text+'”':'Open '+pending.site}</p>}
      {share?<><p>Share this text using your device?</p><blockquote>{pending.text}</blockquote>
        {navigator.share!==undefined?<button className={btn} onClick={async()=>{
          const id=seq.current
          try{await navigator.share({text:pending.text});if(id===seq.current)stop()}catch{if(id===seq.current)report('Sharing canceled or unavailable.')}
        }}>Choose app</button>:<p>Sharing unavailable. Select and copy the text above.</p>}</>:<>
      {!until?<p>Allow Prime to open Google, Maps and YouTube searches you request for 10 minutes? Search terms go to the selected site. No screen or keyboard access.</p>:<p>Until {new Date(until).toLocaleTimeString()} · Google, Maps and YouTube only</p>}
      {(!until||web)&&<button className="rounded-lg bg-cyan-300 text-black font-bold px-4 py-2" onClick={()=>{
        if(until&&Date.now()>=until)return stop()
        if(!until)expire(Date.now()+600000)
        if(web)report(open(pending));else set(null)
      }}>{until?'Open':'Allow'}</button>}
      {until>0&&!web&&<form className="flex gap-2" onSubmit={e=>{
        e.preventDefault()
        if(Date.now()>=until)return stop()
        const a=parseDevice(command)
        if(a?.kind==='web'){report(open(a));type('')}
        else if(a?.kind==='share'){set(a);type('');report('')}
        else report('Try “Open Google”, “Search Maps for Lahore” or “Share text Hello”.')
      }}><input aria-label="Device command" className="min-w-0 flex-1 bg-black/30 p-2 rounded-lg" placeholder="Search Google for …" value={command} onChange={e=>type(e.target.value)}/><button className={btn}>Run</button></form>}
      {owner&&!web&&<button className={btn} onClick={()=>{expire(0);report('');set({kind:'pc',text:''})}}>Control Windows PC</button>}
      </>}
      {status&&<p role="status">{status}</p>}
      {web&&status&&<a className="underline" href={destination(pending)} target="_blank" rel="noreferrer" onClick={()=>set(null)}>Continue to {pending.site}</a>}
    </>}
  </aside>,document.body)
}
