import React,{useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Maximize2,Minimize2,Music2,Pause,Play,RotateCcw,Minus,Plus} from 'lucide-react'
import type {Trade} from '../../types'
import {angle,myJournal,observations,places,worlds,type Sample,type View} from './science'
import './space.css'

const channels=['Past','Present','Future','Reflection'] as const
type Channel=typeof channels[number]
const destinations:Record<Channel,View>={Past:'Time cube',Present:'Shadow',Future:'Orbits',Reflection:'Galaxy'}
const archive=['KSC-19690716-MH-NAS01-0001-Apollo_11_Launch_President_Johnson_Jack_King_Narration_Press_Site-B_1372','KSC-20090716-MH-NAS01-0001-Apollo_11_Restored_Moonwalk-HM_795']
function Link({url,children}:{url:string;children:React.ReactNode}){
 return <a href={url} target="_blank" rel="noopener noreferrer">{children} <ArrowUpRight size={14}/></a>
}
type RoomProps={owner?:string;trades:Trade[];steps:{name:string;at:number}[]}
function Past({owner,trades,mute,steps}:RoomProps&{mute:()=>void}){
 const [index,pick]=useState(1)
 const id=archive[index]
 const [error,fail]=useState(false)
 const rows=myJournal(owner,trades)
 return <>
 <small>NASA archive · Apollo 11</small>
 <h2>{index?'The first steps':'Departure from Earth'}</h2>
 <div className="bh-row">{['16 Jul 1969 · Launch','21 Jul UTC · Moonwalk'].map((s,i)=><button key={s} aria-pressed={index===i} onClick={()=>{pick(i);fail(false)}}>{s}</button>)}</div>
 <video aria-label="Historical NASA archive footage" key={id} controls playsInline preload="metadata" onPlay={mute} onError={()=>fail(true)} src={'https://images-assets.nasa.gov/video/'+id+'/'+id+'~medium.mp4'}/>
 {error&&<p>Video could not load here. Try NASA’s archive below.</p>}
 <p>{index?'Neil Armstrong stepped onto the Moon, followed by Buzz Aldrin. Michael Collins remained in lunar orbit.':'Saturn V lifted off from Kennedy Space Center carrying Armstrong, Aldrin and Collins.'} Recorded footage, shown in replay.</p>
 <Link url={'https://images.nasa.gov/details/'+id}>NASA film record</Link> <Link url="https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/video11.html">Mission journal</Link>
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
 <Link url="https://www.swpc.noaa.gov/products/real-time-solar-wind">NOAA</Link> <Link url="https://www.nasa.gov/live/">NASA live broadcasts</Link>
 <details><summary>Why can’t we see a distant galaxy live?</summary>
 <p>Light travels at a finite speed. Andromeda is about 2.5 million light-years away, so the light arriving today left it about 2.5 million years ago. The room is a visual model. The glowing disk illustrates light bending around a dark shadow.</p>
 <Link url="https://science.nasa.gov/universe/black-holes/anatomy/">Black hole anatomy</Link></details>
 </>
}
function Library(){
 const [q,type]=useState('Andromeda')
 const [result,set]=useState<{url:string;title:string;id:string}[]>([])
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
     const images=json.collection.items.slice(0,12).map((item:any)=>({url:item.links?.[0]?.href?.replace(/^http:/,'https:'),title:item.data?.[0]?.title,id:item.data?.[0]?.nasa_id})).filter((x:any)=>x.id&&/^https:\/\/images-assets\.nasa\.gov\//.test(x.url))
     if(!ctl.signal.aborted){set(images);say(images.length?'Archive imagery and illustrations · open for credits and details.':'No matching image. Try another name.')}
   }catch{if(!ctl.signal.aborted)say('Archive unavailable. Please try again later.')}
 }
 return <section className="bh-library"><small>NASA image library · archived</small><h2>Explore the sky</h2>
 <form className="bh-row" onSubmit={e=>{e.preventDefault();void search(q)}}><input value={q} aria-label="Star, planet or galaxy" maxLength={90} onChange={e=>type(e.target.value)}/><button>Search NASA</button></form>
 <div className="bh-row">{['Andromeda','Orion Nebula','Sirius','Saturn','M87'].map(name=><button key={name} onClick={()=>search(name)}>{name}</button>)}<Link url="https://eyes.nasa.gov/">NASA Eyes 3D</Link></div>
 <p role="status">{status}</p>
 <div className="bh-images">{result.map(x=><a key={x.id} href={'https://images.nasa.gov/details/'+encodeURIComponent(x.id)} target="_blank" rel="noreferrer"><img loading="lazy" alt="" src={x.url}/>{x.title}</a>)}</div></section>
}
function Reflection(){
 return <><small>Islamic perspectives · reflection</small><h2>Looking upward</h2>
 <p>These reading notes paraphrase the verses. The visual models are separate scientific illustrations.</p>
 {[
 ['3:190–191','ali-imran/190-191','The creation of the heavens and Earth and the alternation of night and day invite remembrance and reflection. What changes in the sky over one night?'],
 ['6:97','al-anam/97','The stars offer guidance through darkness on land and sea. How might a traveller find direction before modern instruments?'],
 ['67:3–4','al-mulk/3-4','The passage invites the observer to look again at the order of the heavens. What do you notice on a second look?']
 ].map(([ref,path,note])=><div key={ref}><Link url={'https://quran.com/'+path}>Qur’an {ref}</Link><p>{note}</p></div>)}</>
}

export default function BlackHole({owner,trades,steps}:RoomProps){
 const host=useRef<HTMLDivElement>(null),room=useRef<HTMLDivElement>(null),player=useRef<HTMLAudioElement>(null)
 const engine=useRef<ReturnType<typeof import('./space').mount>|null>(null)
 const [tab,select]=useState<Channel>('Present'),[view,choose]=useState<View>('Shadow')
 const [days,seek]=useState(0),[moving,move]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
 const [sound,play]=useState(false),[notice,warn]=useState(''),[full,expand]=useState(false),[fallback,flat]=useState(false)
 const latest=useRef({view,moving,days});latest.current={view,moving,days}
 useEffect(()=>{
   let stopped=false
   import('./space').then(({mount})=>{
     if(stopped||!host.current)return
     const state=latest.current
     engine.current=mount(host.current,state.view,state.moving,state.days)
   }).catch(()=>{if(!stopped)flat(true)})
   function escape(e:KeyboardEvent){if(e.key==='Escape')expand(false)}
   document.addEventListener('keydown',escape)
   return ()=>{stopped=true;engine.current?.destroy();engine.current=null;document.removeEventListener('keydown',escape)}
 },[])
 useEffect(()=>engine.current?.change(view),[view])
 useEffect(()=>engine.current?.motion(moving),[moving])
 useEffect(()=>engine.current?.setDay(days),[days])
 function enter(c:Channel){select(c);choose(destinations[c])}
 return <div ref={room} className={'bh-room'+(full?' bh-full':'')}>
 <header><div><small>Prime Pip / Observatory</small><h1>Black Hole</h1></div>
 <div className="bh-row">
 <audio ref={player} preload="none" loop src="/observatory-score.mp3" onPlay={()=>play(true)} onPause={()=>play(false)}/>
 <button aria-pressed={sound} onClick={()=>{warn('');if(sound)player.current?.pause();else if(player.current){player.current.volume=.34;void player.current.play().catch(()=>warn('Audio unavailable.'))}}}><Music2 size={15}/>{sound?'Mute':'Sound'}</button>
 <button aria-label={full?'Exit full screen':'Full screen'} onClick={()=>expand(!full)}>{full?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button></div></header>
 {notice&&<p>{notice}</p>}
 <nav aria-label="Time gallery">{channels.map((c,i)=><button key={c} aria-pressed={c===tab} onClick={()=>enter(c)}><span>0{i+1}</span>{c}</button>)}</nav>
 <div className="bh-grid">
 <div className="bh-stage">
 <div className="bh-canvas" aria-hidden ref={host}/>
 {fallback&&tab==='Future'&&<svg viewBox="-100 -100 200 200" style={{position:'absolute',inset:0,width:'100%',height:'100%',background:'#040714'}} aria-label="Orbital projection"><circle r="5" fill="#ffca77"/>{worlds.map(([name,period,color],i)=><g key={name}><circle r={10+9*i} stroke="#414966" strokeWidth=".45" fill="none"/><circle cx={10+9*i} r="2.7" fill={'#'+color.toString(16)} transform={'rotate('+(-angle(days,period)-137*i)+')'}/></g>)}</svg>}
 <div className="bh-caption"><small>{fallback?'Static artwork':'3D illustration'} / {view}</small>
 <span>{fallback?'WebGL unavailable':view==='Orbits'?'Adjust the day slider to advance the planets':'Drag to orbit · Pinch or scroll to zoom'}</span></div>
 {!fallback&&<div className="bh-controls">
 <div className="bh-row">{places.map(v=><button key={v} aria-pressed={view===v} onClick={()=>choose(v)}>{v}</button>)}</div>
 <div className="bh-row">
 <button aria-label={moving?'Pause motion':'Start motion'} onClick={()=>move(!moving)}>{moving?<Pause size={14}/>:<Play size={14}/>}</button>
 <button aria-label="Zoom in" onClick={()=>engine.current?.zoom(.78)}><Plus size={14}/></button>
 <button aria-label="Zoom out" onClick={()=>engine.current?.zoom(1.28)}><Minus size={14}/></button>
 <button aria-label="Reset camera" onClick={()=>engine.current?.reset()}><RotateCcw size={14}/></button></div></div>}
 </div>
 <aside key={tab}>
 {tab==='Past'?<Past steps={steps} owner={owner} trades={trades} mute={()=>player.current?.pause()}/>:tab==='Present'?<Present/>:tab==='Reflection'?<Reflection/>:<>
 <small>Future · circular orbit model</small><h2>Advance time</h2>
 <div className="bh-stat">+{days} <em>Earth days</em></div>
 <input aria-label="Earth days forward" type="range" min="0" max="3650" value={days} onChange={e=>{seek(Number(e.target.value));choose('Orbits')}}/>
 <div className="bh-row">{[0,30,365,3650].map(d=><button key={d} onClick={()=>{seek(d);choose('Orbits')}}>{d===0?'Reset':'+'+d+' d'}</button>)}</div>
 <p>Angle travelled since day zero, modulo one orbit. Inner planets complete a revolution faster.</p>
 {worlds.map(([name,period,color])=><div className="bh-planet" key={name}><i style={{background:'#'+color.toString(16)}}/>{name}<b>{angle(days,period).toFixed(1)}°</b></div>)}
 <p>Approximate periods with uniform motion, illustrative starting positions and compressed distances. These are relative changes only.</p>
 <Link url="https://science.nasa.gov/resource/orbits-and-keplers-laws/">Kepler’s laws</Link></>}
 </aside></div>
 <Library/>
 </div>
}
