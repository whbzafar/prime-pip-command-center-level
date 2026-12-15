import {DiscoveryLab} from './DiscoveryLab';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Check, Code2, Film, GraduationCap, Layers, MonitorUp, Music2, AppWindow, Blocks, Radio, Sparkles, X } from 'lucide-react';
import type { StudioRequest, Workspace } from '../../utils/primeIntent';
import { agentApi } from '../../utils/agentCloud';
import { openPrimeTab } from '../../utils/primeTerminalActions';
import { practiceApp } from '../../utils/practiceApp';
import { buildEvent, mt5Event } from './BuildStage';
import { studyLines, studyPrompt, youtubeId } from '../../utils/primeVideo';
import { getStoredUser,isUserAdmin } from '../../utils/authClient';
import './PrimeWorkspace.css';
import './Creator.css';

function warmTool(key:string){
  const net=(navigator as any).connection
  if(net?.saveData||/2g/.test(net?.effectiveType))return
  const load=key==='teach'||key==='video'?import('./CourseMap'):key==='projects'?import('./PrimeProjects'):key==='create'?import('./PrimeMotion'):key==='car'?import('./MotorStudio'):null
  void load?.catch(()=>{})
}
const Computer=lazy(()=>import('./PrimeComputer').then(m=>({default:m.PrimeComputer})))
const Player=lazy(()=>import('./PrimePlayer'));
const Projects=lazy(()=>import('./PrimeProjects'));
import { launchers } from '../../utils/creatorIntent';
import { stopMusic } from '../../utils/primeMusic';
const Car = lazy(()=>import('./MotorStudio'));
const Motion = lazy(()=>import('./PrimeMotion'));
const Courses = lazy(()=>import('./CourseStudio').then(m=>({default:m.CourseStudio})));
const CourseMap=lazy(()=>import('./CourseMap').then(m=>({default:m.CourseMap})));
const titles = {
  discovery:'Discovery Lab',car:'3D object studio',tools:'Tools', music:'Music player', projects:'Projects', launch:'Open an app', create:'Motion Studio', courses:'PDF & transcript quizzes',
  teach:'Teach & build', access:'Your terminal', video:'Video study & strategy builder',
};
const cards = [
  ['discovery',Sparkles,'Turn a question into hypotheses, experiments and a prototype.'],
  ['projects',Blocks,'Make a website, game or app. Reopen projects and revise the code.'],
  ['music',Music2,'Play original tracks, audio files and YouTube videos.'],
  ['launch',AppWindow,'Launch Google, open web apps or connect a paired computer.'],
  ['car',Layers,'Describe an object, orbit the model and save a PNG.'],
  ['create',Layers,'Design a 3D cover and export video, PNG or sound.'],
  ['teach',MonitorUp,'Teach from a screen or course. Approve rules, then build an indicator or app.'],
  ['courses',BookOpen,'Study documents and transcripts, then take a quiz.'],
  ['video',Film,'Analyze a public YouTube video or turn notes into an app.'],
  ['access',GraduationCap,'Check your access and jump to a feature.'],
] as const;
function Video({close,request}:{close:()=>void;request:StudioRequest}) {
  const [url,setUrl]=useState(request.source||'');
  const [notes,setNotes]=useState(request.cards||'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const analyze=async()=>{
    setBusy(true);setError('');
    try {
      const r=await agentApi('/workspace/video',{url,question:studyPrompt});
      const lines=studyLines(String(r.answer||''));
      if(!lines.length){setNotes(String(r.answer||''));setError('Review the notes and add missing timestamps.');return}
      setNotes(n=>[...new Set([...n.split('\n'),...lines].filter(Boolean))].join('\n'));
    } catch(e:any){setError(e.message);}
    finally{setBusy(false);}
  };
  const build=()=>{
    let html: string;
    try { html=practiceApp(notes); } catch(e:any) {setError(e.message);return;}
    buildEvent({id:crypto.randomUUID(),title:'Recall · study cards',kind:'app',files:[{name:'Recall.html',content:html,lang:'html'}],
      steps:[{text:'Created an offline study app from your notes',state:'ok'}],preview:html,view:'preview'});
    close();
  };
  return <>
    <p>Use a single public video you have permission to process, or start directly with notes. Video analysis sends the video ID to the configured AI service.</p>
    <label>YouTube link<input disabled={busy} value={url} onChange={e=>setUrl(e.target.value.trim())} placeholder="https://www.youtube.com/watch?v=…"/></label>
    <div className="pa-actions"><button disabled={busy || !youtubeId(url)} onClick={()=>void analyze()}><Film/>{busy?'Analyzing…':'Analyze video'}</button></div>
    {url && !youtubeId(url) && <p>Use a video link instead of a channel or playlist.</p>}
    {error && <p role="alert">{error}</p>}
    <label>Study cards · one question | answer per line<textarea rows={7} value={notes} maxLength={20000} onChange={e=>setNotes(e.target.value)} placeholder="Which candle is complete? | The previous hourly candle."/></label>
    <div className="pa-actions"><button disabled={!notes.trim() || busy} onClick={build}><Code2/>Build study app</button></div>
    <p>Review generated notes first. Preview, inspect the HTML and download the app for offline use. Up to 60 cards.</p>
  </>;
}

function Directory({close}:{close:()=>void}) {
  const [query,setQuery]=useState('');
  const [result,setResult]=useState<any>();
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    const load=async()=>{
      try{
        const data=await agentApi('/catalog');
        if(active){setResult(data);setError('');}
      }catch(e:any){if(active)setError(e.message);}
    };
    void load();
    return ()=>{active=false;};
  },[]);
  return <>
    <label>Search available features<input type="search" value={query} maxLength={80} placeholder="Chart, contacts, calendar…" onChange={e=>{setQuery(e.target.value);}}/></label>
    {error?<p role="alert">{error}</p>:!result?<p role="status">Checking access…</p>:<>
      <p>{result.plan.status} · SBT {result.plan.sbt} {result.plan.expiryDate && ' · Ends '+new Date(result.plan.expiryDate).toLocaleDateString()}</p>
      <div className="pa-grid">{[...result.features].filter(f=>(f.name+' '+f.description).toLowerCase().includes(query.toLowerCase())).map(f=><button key={f.id} onClick={()=>{if(openPrimeTab(f.id))close();else setError('This section could not open.')}}><ArrowUpRight/><b>{f.name}</b><small>{f.description}</small></button>)}</div>
    </>}
  </>;
}

export default function PrimeWorkspace({request,owner,close}:{request:StudioRequest;owner:boolean;close:()=>void}) {
  const [page,setPage]=useState<Workspace>(request.page);
  useEffect(()=>{if(page!=='music')return;window.addEventListener('ppfx-music-stop',close);return ()=>window.removeEventListener('ppfx-music-stop',close);},[page,close]);
  useEffect(()=>{if(page!=='music')stopMusic();},[page]);
  const [correction,setCorrection]=useState('');
  const [status,setStatus]=useState('');
  const [saving,setSaving]=useState(false);
  const user=useRef(getStoredUser()?.id);
  const save=async()=>{
    const fact=correction.trim();
    if(!fact || saving) return;
    setSaving(true);
    try {
      const r=await agentApi('/me/memory',{op:'add',text:'User correction — '+fact});
      if(getStoredUser()?.id!==user.current) return;
      window.dispatchEvent(new CustomEvent('ppfx-memories',{detail:r.memories}));
      setCorrection('');setStatus('Saved to your personal memory for future replies.');
    }catch(e:any){setStatus(e.message);}
    finally{setSaving(false);}
  };
  const [connection,setConnection]=useState('');
  const [discovery,setDiscovery]=useState('');return <section className={page==='projects'?'pa-workspace pa-projects':'pa-workspace'} role="dialog" aria-label={'Prime · '+titles[page]} onKeyDown={e=>{if(e.key==='Escape')close();}}>
    <header>{page!=='tools'?<button aria-label="All tools" onClick={()=>setPage('tools')}><ArrowLeft/></button>:<Sparkles/>}
      <div><small>PRIME AGENT</small><h2>{titles[page]}</h2></div><button aria-label="Close tools" onClick={close}><X/></button>
    </header>
    <div className="pa-body" key={page}>
      <Suspense fallback={<p role="status">Opening…</p>}>
        {page==='tools' && <>
          {connection&&isUserAdmin(getStoredUser())&&<><button onClick={()=>setConnection('')}>Close diagnostics</button><iframe title="Connection Provider" srcDoc={connection} sandbox="allow-scripts allow-downloads" style={{height:440,width:'100%',border:0}}/></>}
          <div className="pa-grid">{isUserAdmin(getStoredUser())&&<button onClick={async()=>{
            const {authInit}=await import('../pine/pineLibrary')
            try{
              const r=await fetch('/api/admin/connection',authInit())
              if(!r.ok)throw Error()
              const {page}=await r.json()
              setConnection(page)
            }catch{setConnection('Administrator session required.')}
          }}><ArrowUpRight/><b>Connection Provider</b><small>Admin network diagnostics</small></button>}{cards.map(([key,Icon,desc])=><button key={key} onFocus={()=>warmTool(key)} onPointerEnter={()=>warmTool(key)} onClick={()=>setPage(key)}><Icon/><b>{titles[key]}</b><small>{desc}</small></button>)}
            <button onClick={()=>{mt5Event();close();}}><Radio/><b>MT5 bridge</b><small>Connect your terminal. Review a ticket before sending any order.</small></button>
          </div>
          <label>Teach a correction<textarea rows={2} maxLength={240} placeholder="What should Prime remember next time?" value={correction} onChange={e=>setCorrection(e.target.value)}/></label>
          <div className="pa-actions"><button disabled={saving || !correction.trim()} onClick={()=>void save()}><Check/>Remember</button></div>
          {status && <p role="status">{status}</p>}
        </>}
        {page==='music'&&<div className="pa-player"><Player query={request.query} source={request.source}/></div>}
        {page==='projects'&&<Projects request={discovery?{page:"projects",query:discovery,mode:"new"}:request}/>}
        {page==='launch'&&<>
          {isUserAdmin(getStoredUser())&&<Computer/>}
          <p>Choose a web app to open in a new tab. Prime does not sign in or operate other accounts.</p>
          <div className="pa-grid">{Object.entries(launchers).filter(([name])=>!request.query||name===request.query).map(([name,url])=><a key={name} href={url} target="_blank" rel="noreferrer"><ArrowUpRight/>{name}</a>)}
          <button onClick={()=>setPage('access')}><AppWindow/>Terminal categories</button></div>
        </>}
        {page==='discovery'&&<DiscoveryLab initial={request.query||''} build={v=>{setPage('projects');setDiscovery(v)}}/>}
        {page==='car'&&<Car initial={request.query}/>}
        {page==='create'&&<Motion {...request}/>}
        {page==='courses'&&<Courses initiallyOpen/>}
        {page==='teach'&&<CourseMap source={request.source} query={request.query}/>}
        {page==='video'&&<><CourseMap source={request.source||request.query?.match(/https?:\/\/\S+/)?.[0]} query=""/><details><summary>Optional · build flashcards</summary><Video request={request} close={close}/></details></>}
        {page==='access'&&<Directory close={close}/>}
      </Suspense>
    </div>
  </section>;
}
