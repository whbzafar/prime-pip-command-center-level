import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BookOpen, ChartCandlestick, Check, Code2, Film, GraduationCap, Layers, MonitorUp, Music2, AppWindow, Blocks, Radio, Sparkles, X } from 'lucide-react';
import type { StudioRequest, Workspace } from '../../utils/primeIntent';
import { agentApi } from '../../utils/agentCloud';
import { research } from '../../utils/primeActions';
import { openPrimeTab } from '../../utils/primeTerminalActions';
import { practiceApp } from '../../utils/practiceApp';
import { buildEvent, mt5Event } from './BuildStage';
import { studyLines, studyPrompt, youtubeId } from '../../utils/primeVideo';
import { getStoredUser } from '../../utils/authClient';
import './PrimeWorkspace.css';
import './Creator.css';

const Player=lazy(()=>import('./PrimePlayer'));
const Lab=lazy(()=>import('./PrimeRuleLab'));
const Projects=lazy(()=>import('./PrimeProjects'));
import { launchers } from '../../utils/creatorIntent';
import { stopMusic } from '../../utils/primeMusic';
const Motion = lazy(()=>import('./PrimeMotion'));
const Courses = lazy(()=>import('./CourseStudio').then(m=>({default:m.CourseStudio})));
const Teach = lazy(()=>import('./TeachingStudio').then(m=>({default:m.TeachingStudio})));
const titles = {
  tools:'Tools', rule:'Strategy lab', music:'Music player', projects:'Projects', launch:'Open an app', research:'Strategy research', create:'Motion Studio', courses:'Courses & PDFs',
  teach:'Screen lessons', access:'Your terminal', video:'Video & study apps',
};
const cards = [
  ['projects',Blocks,'Make a website, game or app. Reopen projects and revise the code.'],
  ['music',Music2,'Play original tracks, audio files and YouTube videos.'],
  ['launch',AppWindow,'Open a supported web app or a terminal category.'],
  ['rule',Code2,'Design a rule, test higher costs and export indicator code.'],
  ['research',ChartCandlestick,'Compare six strategies or inspect recent SBT signals.'],
  ['create',Layers,'Design a 3D cover and export video, PNG or sound.'],
  ['teach',MonitorUp,'Share a window, explain a rule and review what Prime learned.'],
  ['courses',BookOpen,'Study documents and transcripts, then take a quiz.'],
  ['video',Film,'Analyze a public YouTube video or turn notes into an app.'],
  ['access',GraduationCap,'Check your access and jump to a feature.'],
] as const;
const date = (ms:number)=>new Date(ms).toISOString().slice(0,10);

function Research({symbol,close}:{symbol?:string;close:()=>void}) {
  const [pair,setPair]=useState(symbol||'EURUSD');
  const [data,setData]=useState<any>(null);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const user = useRef(getStoredUser()?.id);
  const run=async(kind:'models'|'compare')=>{
    setBusy(kind);setError('');setData(null);
    try {setData(await research(kind,pair.trim()));}
    catch(e:any){setError(e.message);}
    finally{setBusy('');}
  };
  const exportCode=async()=>{
    setBusy('code');setError('');
    try{
      const files=await Promise.all((['pine','mql5'] as const).map(async target=>{
        const file=await agentApi('/export',{rule:data.selected,target});
        return {name:file.filename,lang:target,content:file.code};
      }));
      if (getStoredUser()?.id !== user.current) return;
      buildEvent({id:crypto.randomUUID(),kind:'bot',title:data.selected.name+' · review code',files,
        steps:[{text:'Generated from the training candidate. Test in simulation before use.',state:'ok'}],view:'code'});
      close();
    } catch(e:any){setError(e.message);}
    finally{setBusy('');}
  };
  return <>
    <p>Use one tracked symbol, or leave it blank for SBT counts across the scanner. The timeframe is H1.</p>
    <label>Market<input disabled={!!busy} maxLength={15} value={pair} placeholder="All markets" onChange={e=>{setPair(e.target.value.toUpperCase());setData(null);setError('');}}/></label>
    <div className="pa-actions">
      <button disabled={!!busy || !pair.trim()} onClick={()=>void run('compare')}><ChartCandlestick/>Compare strategies</button>
      <button disabled={!!busy} onClick={()=>void run('models')}>SBT models</button>
    </div>
    {busy && <p role="status">{busy==='code'?'Preparing files…':'Checking H1 history…'}</p>}
    {error && <p role="alert">{error}</p>}
    {data && <div className="pa-output">
      <h3>{data.feed || 'All tracked markets'} · H1</h3>
      {data.models ? <>
        <p>{data.signals} retained signals {data.first && ' · '+date(data.first)+' — '+date(data.last)} {data.stale && ' · Stale snapshot'}</p>
        {data.models.map((m:any)=><div key={m.name} className="pa-result">
          <span>{m.name}<small>{data.feed && (m.targets+' target first · '+m.stops+' stop first · '+(m.unresolved+m.ambiguous)+' inconclusive')}</small></span>
          <strong>{m.occurrences}×</strong>
        </div>)}
      </> : <>
        <p>{data.count} closed bars · {date(data.from)} — {date(data.to)}</p>
        {data.candidates.map((c:any)=><div className="pa-result" key={c.rule.name}>
          <span>{c.rule.name}<small>{c.stats.trades} training trades</small></span>
          <strong>{c.stats.avgR===null?'—':c.stats.avgR+'R avg'}</strong>
        </div>)}
        {data.selected ? <div className="pa-held">
          <h4>Unseen data · {data.selected.name}</h4>
          <p>From {date(data.split)} · {data.holdout.trades} trades · {data.holdout.winRate ?? '—'}% wins · {data.holdout.avgR ?? '—'}R average · {data.holdout.maxDrawdownR}R drawdown</p>
          <p>{data.holdout.trades<10?'Too few trades to draw a conclusion.':data.holdout.avgR<=0?'This candidate did not show a positive average after costs.':'A positive historical result needs independent testing.'}</p>
          <div className="pa-actions"><button disabled={!!busy} onClick={()=>void exportCode()}><Code2/>Review Pine & MT5 code</button></div>
        </div>:<p>No rule reached the minimum of 20 training trades.</p>}
      </>}
      <p>{data.method}</p>
    </div>}
  </>;
}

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
      if (!lines.length) throw new Error('No timestamped questions could be verified. Try another video or use your own notes.');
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
  return <section className={page==='projects'?'pa-workspace pa-projects':'pa-workspace'} role="dialog" aria-label={'Prime · '+titles[page]} onKeyDown={e=>{if(e.key==='Escape')close();}}>
    <header>{page!=='tools'?<button aria-label="All tools" onClick={()=>setPage('tools')}><ArrowLeft/></button>:<Sparkles/>}
      <div><small>PRIME AGENT</small><h2>{titles[page]}</h2></div><button aria-label="Close tools" onClick={close}><X/></button>
    </header>
    <div className="pa-body" key={page}>
      <Suspense fallback={<p role="status">Opening…</p>}>
        {page==='tools' && <>
          <div className="pa-grid">{cards.map(([key,Icon,desc])=><button key={key} onClick={()=>setPage(key)}><Icon/><b>{titles[key]}</b><small>{desc}</small></button>)}
            <button onClick={()=>{mt5Event();close();}}><Radio/><b>MT5 bridge</b><small>Connect your terminal. Review a ticket before sending any order.</small></button>
          </div>
          <label>Teach a correction<textarea rows={2} maxLength={240} placeholder="What should Prime remember next time?" value={correction} onChange={e=>setCorrection(e.target.value)}/></label>
          <div className="pa-actions"><button disabled={saving || !correction.trim()} onClick={()=>void save()}><Check/>Remember</button></div>
          {status && <p role="status">{status}</p>}
        </>}
        {page==='music'&&<div className="pa-player"><Player query={request.query} source={request.source}/></div>}
        {page==='projects'&&<Projects request={request}/>}
        {page==='launch'&&<>
          <p>Choose a web app to open in a new tab. Prime does not sign in or operate other accounts.</p>
          <div className="pa-grid">{Object.entries(launchers).filter(([name])=>!request.query||name===request.query).map(([name,url])=><a key={name} href={url} target="_blank" rel="noreferrer"><ArrowUpRight/>{name}</a>)}
          <button onClick={()=>setPage('access')}><AppWindow/>Terminal categories</button></div>
        </>}
        {page==='create'&&<Motion {...request}/>}
        {page==='rule'&&<Lab close={close} request={request}/>}
        {page==='research'&&<Research close={close} symbol={request.symbol}/>}
        {page==='courses'&&<Courses initiallyOpen/>}
        {page==='teach'&&<Teach initiallyOpen/>}
        {page==='video'&&<Video request={request} close={close}/>}
        {page==='access'&&<Directory close={close}/>}
      </Suspense>
    </div>
  </section>;
}
