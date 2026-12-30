import {Planet,Missions} from './Observations'
import React,{useEffect,useRef,useState} from 'react'
import {Maximize2,Minimize2,Music2,Pause,Play,RotateCcw,Minus,Plus} from 'lucide-react'
import type {Trade} from '../../types'
import {angle,myJournal,observations,places,worlds,type Sample,type View} from './science'
import './space.css'

const channels=['Past','Present','Future','Reflection'] as const
type Channel=typeof channels[number]
const destinations:Record<Channel,View>={Past:'Time cube',Present:'Shadow',Future:'Orbits',Reflection:'Galaxy'}
import {Gallery,Viewer,type Exhibit} from './Gallery'
const Transit=React.lazy(()=>import('./Transit'))
const Physics=React.lazy(()=>import('./Physics'))
type RoomProps={owner?:string;trades:Trade[];steps:{name:string;at:number}[]}
function Past({owner,trades,steps}:RoomProps){
 const rows=myJournal(owner,trades)
 return <>
 <small>04 dimensions / 16 vertices</small><h2>The tesseract</h2>
 <p>Follow one gold edge as the inner cube passes through the outer one. This is a rotating four-dimensional cube projected into three dimensions. Its edges stay equal in four dimensions.</p>
 <p>Drag to change your viewpoint. Pause to trace the 32 edges. Films and photographs are in Archive.</p>
 <details><summary>My journey · {steps.length} recent visits</summary>
 <p>Private to this session. The most recent visit appears first. Reloading clears this list.</p>
 <ol>{steps.map(v=><li key={v.at}>{new Date(v.at).toLocaleTimeString()} · {v.name}</li>)}</ol>
 </details>
 <details><summary>My private timeline · {rows.length} journal entries</summary>
 <p>From your current journal, in Pakistan time. Only entries linked to your own account appear.</p>
 <ol>{rows.map(t=><li key={t.id}><b>{t.instrument} · {t.direction}</b><br/>{t.date} · {t.time} · {t.timeframe}</li>)}</ol>
 {!rows.length&&<p>No linked entries to show.</p>}</details>
 </>
}
function Present(){
 const [data,set]=useState<Sample[]>([])
 const [failed,fail]=useState(false)
 const [now,time]=useState(Date.now)
 useEffect(()=>{
   const ctl=new AbortController()
   let busy=false
   async function read(){
     if(document.hidden||busy)return
     busy=true
     const timeout=AbortSignal.timeout(12000)
     try{
       const r=await fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json',{signal:AbortSignal.any([ctl.signal,timeout])})
       if(!r.ok)throw Error()
       const samples=observations(await r.json(),Date.now())
       if(!samples.length)throw Error()
       if(!ctl.signal.aborted){set(samples);fail(false)}
     }catch{if(!ctl.signal.aborted)fail(true)}finally{busy=false;time(Date.now())}
   }
   void read()
   const timer=setInterval(read,120000)
   document.addEventListener('visibilitychange',read)
   return ()=>{clearInterval(timer);ctl.abort();document.removeEventListener('visibilitychange',read)}
 },[])
 const s=data.at(-1),speeds=data.map(x=>x.speed),min=Math.min(...speeds),range=Math.max(1,Math.max(...speeds)-min)
 return <>
 <small>Earth observatory · NOAA</small><h2>Solar wind</h2>
 {s&&<>
 <div className="bh-stat">{s.speed.toFixed(1)} <em>km/s</em></div>
 {data.length>1&&<svg viewBox="0 0 300 56" role="img" aria-label="Proton speed, recent valid samples from oldest to newest"><polyline fill="none" stroke="#9ddeff" strokeWidth="1.8" points={data.map((x,i)=>i*300/(data.length-1)+','+(52-(x.speed-min)*48/range)).join(' ')}/></svg>}
 <p>Proton density {s.density.toFixed(2)} / cm³<br/>{s.source} · {new Date(s.at).toISOString().slice(0,16).replace('T',' ')} UTC</p>
 {(failed||now-s.at>900000)&&<strong>Delayed observation · last available sample</strong>}
 </>}
 {!s&&<p role="status">{failed?'No verified sample available. Retrying automatically.':'Checking the latest measurement…'}</p>}
 <p>Charged particles flow away from the Sun. This reading measures their speed near Earth. The graph shows up to 60 valid samples. Checked every two minutes.</p>
  
 <details><summary>Why can’t we see a distant galaxy live?</summary>
 <p>Light travels at a finite speed. Andromeda is about 2.5 million light-years away, so the light arriving today left it about 2.5 million years ago. The room is a visual model. The glowing disk illustrates light bending around a dark shadow.</p>
 </details>
 </>
}
function Library(){
 const [item,open]=useState<Exhibit|null>(null)
 const [q,type]=useState('Andromeda')
 const [result,set]=useState<{url:string;title:string;id:string;note:string}[]>([])
 const [status,say]=useState('')
 const controller=useRef<AbortController|null>(null)
 useEffect(()=>()=>controller.current?.abort(),[])
 async function search(term:string){
   if(!term.trim())return
   type(term);controller.current?.abort()
   const ctl=controller.current=new AbortController()
   say('Searching NASA’s image archive…');set([])
   try{
     const r=await fetch('https://images-api.nasa.gov/search?media_type=image&q='+encodeURIComponent(term.trim()),{signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(12000)])})
     if(!r.ok)throw Error()
     const json=await r.json()
     const images=json.collection.items.slice(0,12).map((item:any)=>({url:item.links?.[0]?.href?.replace(/^http:/,'https:'),note:[item.data?.[0]?.photographer,item.data?.[0]?.center,item.data?.[0]?.description].filter(Boolean).join(" · "),title:item.data?.[0]?.title,id:item.data?.[0]?.nasa_id})).filter((x:any)=>x.id&&/^https:\/\/images-assets\.nasa\.gov\//.test(x.url))
     if(!ctl.signal.aborted){set(images);say(images.length?'Archive imagery and illustrations · open for credits and details.':'No matching image. Try another name.')}
   }catch{if(!ctl.signal.aborted)say('Archive unavailable. Please try again later.')}
 }
 return <section className="bh-library"><small>NASA image library · archived</small><h2>Explore the sky</h2>
 <form className="bh-row" onSubmit={e=>{e.preventDefault();void search(q)}}><input value={q} aria-label="Star, planet or galaxy" maxLength={90} onChange={e=>type(e.target.value)}/><button>Search NASA</button></form>
 <div className="bh-row">{['Andromeda','Orion Nebula','Sirius','Saturn','M87'].map(name=><button key={name} onClick={()=>search(name)}>{name}</button>)}</div>
 <p role="status">{status}</p>
 <div className="bh-images">{result.map(x=><button key={x.id} onClick={()=>open({image:x.url,title:x.title,date:'NASA · '+x.id,note:x.note})}><img loading="lazy" alt="" src={x.url}/>{x.title}</button>)}</div>{item&&<Viewer item={item} close={()=>open(null)} mute={()=>{}}/>}</section>
}
function Reflection(){
 return <><small>Islamic perspectives · reflection</small><h2>Looking upward</h2>
 <p>These reading notes paraphrase the verses. The visual models are separate scientific illustrations.</p>
 {[
 ['3:190–191','ali-imran/190-191','The creation of the heavens and Earth and the alternation of night and day invite remembrance and reflection. What changes in the sky over one night?'],
 ['6:97','al-anam/97','The stars offer guidance through darkness on land and sea. How might a traveller find direction before modern instruments?'],
 ['67:3–4','al-mulk/3-4','The passage invites the observer to look again at the order of the heavens. What do you notice on a second look?']
 ].map(([ref,path,note])=><div key={ref}><strong>Qur’an {ref}</strong><p>{note}</p></div>)}</>
}

export default function BlackHole({owner,trades,steps}:RoomProps){
 const host=useRef<HTMLDivElement>(null),room=useRef<HTMLDivElement>(null),player=useRef<HTMLAudioElement>(null)
 const engine=useRef<ReturnType<typeof import('./space').mount>|null>(null)
 const [tab,select]=useState<Channel>('Past'),[view,choose]=useState<View>('Time cube')
 const [lab,tool]=useState('Observatory'),[grade,tint]=useState('Ember')
 const [focus,inspect]=useState('')
 const [section,scrub]=useState(0)
 const [layers,setLayers]=useState(14)
 useEffect(()=>{if(focus&&view==='Orbits')room.current?.querySelector('.bh-focus')?.scrollIntoView({block:'nearest'})},[focus,view])
 const [days,seek]=useState(0),[moving,move]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
 const [sound,play]=useState(false),[notice,warn]=useState(''),[full,expand]=useState(false),[fallback,flat]=useState(false)
 const latest=useRef({view,moving,days});latest.current={view,moving:moving&&lab==='Observatory',days}
 useEffect(()=>{
   let stopped=false
   import('./space').then(({mount})=>{
     if(stopped||!host.current)return
     const state=latest.current
     engine.current=mount(host.current,state.view,state.moving,state.days,inspect)
   }).catch(()=>{if(!stopped)flat(true)})
   function escape(e:KeyboardEvent){if(e.key==='Escape'&&!room.current?.querySelector('dialog[open]'))expand(false)}
   document.addEventListener('keydown',escape)
   return ()=>{stopped=true;engine.current?.destroy();engine.current=null;document.removeEventListener('keydown',escape)}
 },[])
 useEffect(()=>{engine.current?.change(view)},[view])
 useEffect(()=>engine.current?.motion(moving&&lab==='Observatory'),[moving,lab])
 useEffect(()=>engine.current?.setDay(days),[days])
 function enter(c:Channel){tool("Observatory");inspect("");select(c);choose(destinations[c])}
 return <div ref={room} data-grade={grade} className={'bh-room'+(full?' bh-full':'')}>
 <header><div><small>Prime Pip / Observatory</small><h1>Black Hole</h1></div>
 <div className="bh-row">
 <audio ref={player} preload="none" loop src="/observatory-score.mp3" onPlay={()=>play(true)} onPause={()=>play(false)}/>
 <button aria-pressed={sound} onClick={()=>{warn('');if(sound)player.current?.pause();else if(player.current){player.current.volume=.34;void player.current.play().catch(()=>warn('Audio unavailable.'))}}}><Music2 size={15}/>{sound?'Mute':'Sound'}</button>
 <button aria-label={full?'Exit full screen':'Full screen'} onClick={()=>expand(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button></div></header>
 {notice&&<p>{notice}</p>}
 <div className="bh-row bh-tools">{['Observatory','Mission feeds','Archive','Find a planet','Physics','NASA library'].map(t=><button key={t} aria-pressed={lab===t} onClick={()=>tool(t)}>{t}</button>)}</div>
 {lab==='Observatory'&&<nav aria-label="Time gallery">{channels.map((c,i)=><button key={c} aria-pressed={c===tab} onClick={()=>enter(c)}><span>0{i+1}</span>{c}</button>)}</nav>}
 <div className="bh-grid" style={lab==="Observatory"?undefined:{display:"none"}}>
 <div className="bh-stage">
 <div className="bh-canvas" aria-hidden ref={host}/>

 {fallback&&view==='Orbits'&&tab==='Future'&&<svg viewBox="-100 -100 200 200" style={{position:'absolute',inset:0,width:'100%',height:'100%',background:'#040714'}} aria-label="Orbital projection"><circle r="5" fill="#ffca77"/>{worlds.map(([name,period,color],i)=><g key={name}><circle r={10+9*i} stroke="#414966" strokeWidth=".45" fill="none"/><circle cx={10+9*i} r="2.7" fill={'#'+color.toString(16)} transform={'rotate('+(-angle(days,period)-137*i)+')'}/></g>)}</svg>}
 <div className="bh-caption"><small>{fallback?'Static artwork':'3D illustration'} / {view}</small>
 <span>{fallback?'WebGL unavailable':view==='Orbits'?'Adjust the day slider to advance the planets':'Drag to orbit · Pinch or scroll to zoom'}</span></div>
 {!fallback&&<div className="bh-controls">
 <div className="bh-row">{places.map(v=><button key={v} aria-pressed={view===v} onClick={()=>{inspect("");if(v==="Time cube")enter("Past");else if(v==="Orbits")enter("Future");else if(v==="Galaxy")enter("Reflection");else enter("Present")}}>{v}</button>)}</div>
 <div className="bh-row">
 <button aria-label={moving?'Pause motion':'Start motion'} onClick={()=>move(!moving)}>{moving?<Pause size={14}/>:<Play size={14}/>}</button>
 <button aria-label="Zoom in" onClick={()=>engine.current?.zoom(.78)}><Plus size={14}/></button>
 <button aria-label="Zoom out" onClick={()=>engine.current?.zoom(1.28)}><Minus size={14}/></button>
 <button aria-label="Reset camera" onClick={()=>engine.current?.reset()}><RotateCcw size={14}/></button></div></div>}
 </div>
 <aside key={tab+'-'+focus}>
 {focus&&<div className="bh-focus"><small>Selected · {focus}</small><p>{worlds.find(w=>w[0]===focus)?.[1]||''}{view==='Orbits'?' Earth days per orbit':view==='Time cube'?'Each corner has four neighbours. Violet edges connect the two cubes along the fourth axis.':view==='Shadow'?'The bright arc illustrates light bent around the shadow. Zoom in to trace it.':'The spiral arms show a model of stellar density. Drag to see the disk edge-on.'}</p><button onClick={()=>{engine.current?.reset();inspect('')}}>Release focus</button>{view==="Orbits"&&lab==="Observatory"&&<><p>NASA archive · tap to magnify</p><Planet name={focus}/></>}</div>}
 {view==='Time cube'&&<><div className="bh-row">
 <button aria-pressed={layers===0} onClick={()=>{setLayers(0);engine.current?.depth(0)}}>Geometry</button>
 <button aria-pressed={layers===14} onClick={()=>{setLayers(14);engine.current?.depth(14)}}>Light tunnel</button>
 <button onClick={()=>{move(false);engine.current?.highlight((Number(focus.match(/^Vertex (\d+)/)?.[1])||0)%16)}}>Next vertex</button>
 </div><small>16 vertices · 32 edges · Tap a glowing corner for its coordinates. Drag to orbit or pinch to zoom.</small>
 <label>Rotate through the fourth dimension · {section}°<input aria-label="Fourth dimension rotation" type="range" min="0" max="360" value={section} onChange={e=>{move(false);scrub(+e.target.value);engine.current?.slice(+e.target.value)}}/></label></>}
 {tab==='Past'?<Past steps={steps} owner={owner} trades={trades}/>:tab==='Present'?(lab==='Observatory'?<Present/>:null):tab==='Reflection'?<Reflection/>:<>
 <small>Future · circular orbit model</small><h2>Advance time</h2>
 <div className="bh-stat">+{days} <em>Earth days</em></div>
 <input aria-label="Earth days forward" type="range" min="0" max="3650" value={days} onChange={e=>{seek(Number(e.target.value));choose('Orbits')}}/>
 <div className="bh-row">{[0,30,365,3650].map(d=><button key={d} onClick={()=>{seek(d);choose('Orbits')}}>{d===0?'Reset':'+'+d+' d'}</button>)}</div>
 <p>Angle travelled since day zero, modulo one orbit. Inner planets complete a revolution faster.</p>
 {worlds.map(([name,period,color])=><button className="bh-planet" key={name} onClick={()=>{if(engine.current)engine.current.focus(name);else inspect(name)}}><i style={{background:'#'+color.toString(16)}}/>{name}<b>{angle(days,period).toFixed(1)}°</b></button>)}
 <p>Approximate periods with uniform motion, illustrative starting positions and compressed distances. These are relative changes only.</p>
 </>}
 </aside></div>
 {lab==='Observatory'&&<div className="bh-row"><small>Colour grade</small>{['Ember','Aurora','Indigo'].map(g=><button key={g} aria-pressed={g===grade} onClick={()=>tint(g)}>{g}</button>)}</div>}
 {lab==='Mission feeds'&&<Missions/>}
 {lab==='Archive'&&<Gallery mute={()=>player.current?.pause()}/>}
 {lab==='NASA library'&&<Library/>}
 <React.Suspense fallback={<p>Preparing experiment…</p>}>{lab==='Find a planet'?<Transit/>:lab==='Physics'?<Physics/>:null}</React.Suspense>
 </div>
}
