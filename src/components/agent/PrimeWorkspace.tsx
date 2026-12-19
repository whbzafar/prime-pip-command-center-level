import {DiscoveryLab} from './DiscoveryLab';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, Check, Code2, Film, GraduationCap, Layers, MonitorUp, Music2, AppWindow, Blocks, Radio, Sparkles, X } from 'lucide-react';
import type { StudioRequest, Workspace } from '../../utils/primeIntent';
import { agentApi } from '../../utils/agentCloud';
import { openPrimeTab } from '../../utils/primeTerminalActions';
import { practiceApp } from '../../utils/practiceApp';
import { getStoredUser,isUserAdmin } from '../../utils/authClient';
import './PrimeWorkspace.css';
import './Creator.css';


const Computer=lazy(()=>import('./PrimeComputer').then(m=>({default:m.PrimeComputer})))
const Player=lazy(()=>import('./PrimePlayer'));
const Projects=lazy(()=>import('./PrimeProjects'));
import { launchers } from '../../utils/creatorIntent';
import { stopMusic } from '../../utils/primeMusic';
const Gesture=lazy(()=>import('./GestureStudio'));
const Car = lazy(()=>import('./MotorStudio'));
const Motion = lazy(()=>import('./PrimeMotion'));
const CourseMap=lazy(()=>import('./CourseMap').then(m=>({default:m.CourseMap})));
import {cards,titles,warmTool} from './PrimeCatalog';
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
  const [page,setPage]=useState<Workspace>(request.page==='courses'?'tools':request.page);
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
  const [discovery,setDiscovery]=useState('');if(page==='gesture')return <Gesture close={()=>setPage('tools')}/>;
  return <section className={page==='projects'?'pa-workspace pa-projects':'pa-workspace'} role="dialog" aria-label={'Prime · '+titles[page]} onKeyDown={e=>{if(e.key==='Escape')close();}}>
    <header>{page!=='tools'?<button aria-label="All tools" onClick={()=>setPage('tools')}><ArrowLeft/></button>:<Sparkles/>}
      <div><small>PRIME AGENT</small><h2>{titles[page]}</h2></div><button aria-label="Close tools" onClick={close}><X/></button>
    </header>
    <div className="pa-body" key={page}>
      <Suspense fallback={<p role="status">Opening…</p>}>
        {page==='tools' && <>
          <div className="pa-grid">{cards.map(([key,Icon,desc])=><button key={key} onFocus={()=>warmTool(key)} onPointerEnter={()=>warmTool(key)} onClick={()=>setPage(key)}><Icon/><b>{titles[key]}</b><small>{desc}</small></button>)}
          </div>
          <label>Save a correction<textarea rows={2} maxLength={240} placeholder="What should Prime remember next time?" value={correction} onChange={e=>setCorrection(e.target.value)}/></label>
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
        {page==='car'&&<Car initial={request.page==='car'?request.query:undefined}/>}
        {page==='create'&&<Motion {...(request.page==='create'?request:{})}/>}
        {page==='video'&&<CourseMap lecture source={request.source} query={request.query}/>}
        {page==='teach'&&<CourseMap source={request.source} query={request.query}/>}
        {page==='access'&&<Directory close={close}/>}
      </Suspense>
    </div>
  </section>;
}
