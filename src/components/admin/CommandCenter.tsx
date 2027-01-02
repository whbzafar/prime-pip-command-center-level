import React,{useState,useEffect,useRef} from 'react';
import { Activity, RefreshCw, ScanLine } from 'lucide-react';
import { getStoredToken } from '../../utils/authClient';
import type { Research } from '../../../server/routes/proResearch';
import type { Finding } from '../../../server/routes/commandCenter';
import type { CapabilityRow } from '../../../server/routes/capabilities';
import FeatureCheck from './FeatureCheck';
import ToolBuilder,{type BuilderReport} from './ToolBuilder';
import { CategoryBriefButton } from '../shell/CategoryBrief';
import GeneratedMarkets from '../fundamentalAnalysis/GeneratedMarkets';

type Result={steps?:{name:string;ms:number|null;ok:boolean|null}[];builder?:BuilderReport;performance:Pick<ReturnType<typeof import("../../../server/agent/core/primeSight").primeSight.report>,"visitors"|"areas"|"findings">;running:boolean;saveFailed:boolean;state:{audit?:{checked:number;passed:number;missing:number;invalid:number;stale:number;unknown:number;duplicates:number;snapshotAt:number|null;feeds:number;failing:number};lastScan:number;scans:number;research:Research[];problem?:string;findings:Finding[];features?:CapabilityRow[];history:{at:number;action:string;count:number;missing:number;issues:number;duration:number}[]}};
const date=(n:number)=>n?new Date(n).toLocaleString():'Awaiting first check';
const sections=['Tool builder','Health','Speed','Feature check','Market groups','Research','History'];
const coverage=new Set(['Backtesting','Charting','Fundamentals','Yield curves','Sector breadth']);
const card='rounded-2xl border border-slate-700/70 bg-slate-900/75 p-4';
// Opening the panel again shows the last state at once; the new one replaces it a moment later.
let remembered:Result|undefined;
export function ProEvolutionCommandCenter(){
  const [result,store]=useState<Result|undefined>(remembered);
  const set=(next:Result|undefined|((r:Result|undefined)=>Result|undefined))=>store(r=>remembered=typeof next==='function'?next(r):next);
  const [issue,error]=useState(false);
  const [tab,select]=useState('Health');
  const [busy,working]=useState(false);
  const request=useRef<AbortController|null>(null);
  const [trigger,restart]=useState(0);
  useEffect(()=>{
    let stopped=false,timer:ReturnType<typeof setTimeout>;
    async function poll(manual=false){
      if(stopped||request.current)return;
      clearTimeout(timer);
      if(document.hidden&&!manual){timer=setTimeout(poll,30000);return}
      const ctrl=new AbortController();
      request.current=ctrl;
      const timeout=setTimeout(()=>ctrl.abort(),15000);
      let next=60000;
      try{
        const token=getStoredToken();
        const r=await fetch('/api/admin/command-center'+(manual?'/scan':''),{
          method:manual?'POST':'GET',cache:'no-store',credentials:'include',signal:ctrl.signal,
          headers:token?{Authorization:'Bearer '+token}:{}});
        if(!r.ok){if(!stopped&&[401,403].includes(r.status))set(undefined);throw Error()}
        const j=await r.json();
        if(!j.ok||!Array.isArray(j.state?.research))throw Error();
        if(!stopped){set(j);error(false)}
        next=j.running?500:60000;
      }catch{if(!stopped){error(true);next=15000}}
      finally{
        clearTimeout(timeout);
        if(request.current===ctrl)request.current=null;
        if(!stopped){working(false);timer=setTimeout(poll,next)}
      }
    }
    const focus=()=>{if(!document.hidden)poll()};
    poll(trigger>0);
    document.addEventListener('visibilitychange',focus);
    return ()=>{stopped=true;clearTimeout(timer);request.current?.abort();request.current=null;document.removeEventListener('visibilitychange',focus)};
  },[trigger]);
  const st=result?.state,h=st?.history[0];
  const audit=st?.audit
  const outdated=issue||st?.problem||!!st?.lastScan&&Date.now()-st.lastScan>7*60_000
  const waiting=!!result?.running||busy;
  const references=st?.research.flatMap(f=>f.releases)||[];
  const topics=[...new Set<string>(references.flatMap(x=>x.topics))];
  const listed=(t:string)=>coverage.has(t)||!!st?.features?.some(f=>f.topic===t&&['works','old','ready'].includes(f.state));
  return <section className="rounded-3xl border border-cyan-500/25 bg-slate-950 p-3 sm:p-6 space-y-5 text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold">Pro Evolution Engine</h2><CategoryBriefButton id="ADMIN/ENGINE"/></div>
        <p className="text-xs text-slate-400 mt-1">It looks for gaps, builds what the data allows, and takes away what is too old. Last scan {date(st?.lastScan||0)}, checks due every five minutes.</p></div>
      <button type="button" disabled={waiting} onClick={()=>{working(true);restart(x=>x+1)}} className="rounded-xl bg-cyan-300 text-slate-950 font-semibold text-sm px-4 py-3 flex items-center gap-2 disabled:opacity-60"><RefreshCw size={15} className={waiting?'animate-spin':''}/>{waiting?'Scanning…':'Run scan'}</button>
    </header>
    {(issue||st?.problem||result?.saveFailed)&&<p role="alert" className="text-amber-300">{issue?'Status unavailable. Retrying automatically. ':''}{st?.problem} {result?.saveFailed?'The scan ran, but its history could not be saved this time.':''}</p>}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      {[['Tools built',result?.builder?.at?result.builder.board.filter(b=>b.state==='live').length+' of '+result.builder.checked+' ideas':undefined],['Features here',st?.features?st.features.filter(f=>!['buildable','licence'].includes(f.state)).length+' of '+st.features.length:undefined],['Findings',h?.issues],['Research feeds',st?.research.length?st.research.filter(f=>!f.issue&&f.success).length+' / '+st.research.length:undefined]].map(([label,v])=><div key={label} className={card}><div className="text-xs text-slate-400">{label}</div><div className="font-mono text-xl mt-1">{v??'—'}</div></div>)}
    </div>
    {!!result?.steps?.length&&(waiting||Date.now()-(st?.lastScan||0)<45_000)&&<ol aria-label="Checks of this scan" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">{result.steps.map(x=><li key={x.name} className="flex items-center gap-1.5">
      <span aria-hidden className={'size-2 rounded-full '+(x.ok===null?'animate-pulse bg-cyan-300':x.ok?'bg-emerald-400':'bg-amber-400')}/>{x.name} <span className="tabular-nums text-slate-400">{x.ok===null?'checking':x.ok?(x.ms!<1000?x.ms+' ms':(x.ms!/1000).toFixed(1)+' s'):'no answer, last reading used'}</span></li>)}</ol>}
    <div className="flex flex-wrap gap-2">{sections.map(x=><button type="button" key={x} aria-pressed={x===tab} onClick={()=>select(x)} className={'rounded-xl px-3 py-2 text-sm '+(x===tab?'bg-cyan-300/15 text-cyan-200 ring-1 ring-cyan-500':'bg-slate-900 text-slate-300')}>{x}</button>)}</div>
    {tab==='Tool builder'&&<ToolBuilder report={result?.builder} onChange={builder=>set(r=>r&&{...r,builder})}/>}
    {tab==='Health'&&<div className="space-y-2">
      {audit&&<section className={card}>
        <div className="flex flex-wrap justify-between gap-2"><b>Data integrity · {outdated?'Previous scan':date(st?.lastScan||0)}</b><span className="text-xs">Snapshot {date(audit.snapshotAt||0)}</span></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-3">{[['Scores passing checks',audit.passed+' / '+audit.checked],['Missing',audit.missing],['Outside bounds',audit.invalid],['Older than 6 hours',audit.stale],['Unverified time',audit.unknown],['Ambiguous IDs',audit.duplicates],['Failing feeds',audit.feeds?audit.failing+' / '+audit.feeds:'Unknown'],['Scan duration',h?.duration+' ms']].map(([k,v])=><div key={k} className="bg-slate-950 rounded-lg p-3"><p className="text-slate-400 text-xs">{k}</p><b className="font-mono">{v}</b></div>)}</div>
        <p className="text-xs text-slate-400">Checks cover ranges, unique symbols and score timestamps. One score may have several issues. Release dates can differ from score refresh times.</p></section>}
      <p className="text-xs text-slate-400">Due feeds retry independently. Missing scores stay unavailable. Research never executes downloaded code.</p>
      {!h?<p role="status">Waiting for the first completed scan…</p>:!st?.findings.length?<p>{outdated?'Waiting for a fresh scan.':'No gaps detected by this scan.'}</p>:st.findings.map(x=><details key={x.id} className={card}>
        <summary className="cursor-pointer text-sm"><span className={x.severity==='critical'?'text-rose-300':x.severity==='warning'?'text-amber-300':'text-sky-300'}>{x.area} · {x.severity}</span>　{x.title}</summary>
        <p className="mt-3 text-sm">{x.detail}</p><ul className="text-xs text-slate-300 space-y-1 my-3 break-words">{x.evidence?.map((e,i)=><li key={i}>{e}</li>)}</ul><p className="text-sm text-cyan-200">{x.fix}</p></details>)}
    </div>}
    {tab==='Speed'&&result?.performance&&<div className="space-y-3">
      <div className={card}><h3 className="font-bold">Visitor experience · Last 24 hours</h3>
        <p className="text-xs text-slate-300 my-2">Google Web Vitals · 75th percentile · {result.performance.visitors.visits} reports</p>
        <div className="flex gap-4 flex-wrap">{[['Main content',result.performance.visitors.loadMs],['Interaction',result.performance.visitors.tapMs]].map(([k,v])=><span key={k}>{k} · {v==null?'No samples':v+' ms'}</span>)}</div>
      </div>
      {result.performance.findings.map((f,i)=><div className={card} key={i}><b>{f.part} · {f.what}</b><p className="text-sm text-slate-300">{f.why} {f.next}</p></div>)}
      <div className={card}><h3 className="font-bold">Recent server response times</h3>
        {!result.performance.areas.length&&<p>Waiting for request samples.</p>}
        {result.performance.areas.slice().sort((a,b)=>b.avgMs-a.avgMs).map(x=><div key={x.name} className="py-2 text-sm border-b border-slate-800"><b>{x.name}</b> · {x.avgMs} ms average · {x.calls} requests · {x.failed} failed · {x.unanswered} interrupted</div>)}
      </div></div>}
    {tab==='Feature check'&&<FeatureCheck rows={st?.features}/>}
    {tab==='Market groups'&&<GeneratedMarkets/>}
    {tab==='Research'&&<div className="space-y-3">
       <div className={card}><h3 className="flex gap-2 items-center"><ScanLine size={18}/> Capability comparison</h3>
       <p className="text-xs text-slate-400 my-2">Public release notes checked every three hours. Keyword matches are leads for review against the feature list, not proof of a missing product.</p>
       {topics.length?topics.map(t=><details key={t} className="py-2 text-sm border-t border-slate-800"><summary className="cursor-pointer">{t} · {listed(t)?'Listed in terminal':'Review opportunity'}</summary>
         {references.filter(x=>x.topics.includes(t)).map(x=><p className="text-xs text-slate-300 mt-1" key={x.url}>{x.source} · {x.title} · {x.published.slice(0,10)}</p>)}</details>):<p>No matching release topics yet.</p>}</div>
       <div className="grid gap-3 md:grid-cols-2">{st?.research.map(f=><article key={f.source} className={card}><h4 className="font-bold">{f.source}</h4><p className="text-xs text-slate-400 my-2">Last success · {date(f.success)}</p>
         {f.issue&&<p className="text-amber-300 text-xs">{f.issue} · Any entries shown are cached.</p>}
         {f.releases.map(x=><a className="block py-2 text-sm text-cyan-200 hover:underline break-words" href={x.url} key={x.url} target="_blank" rel="noopener noreferrer">{x.published.slice(0,10)} · {x.title} ↗</a>)}</article>)}</div>
    </div>}
    {tab==='History'&&<div className="space-y-2">{!h&&<p>No completed scans yet.</p>}{st?.history.map(x=><div key={x.at} className={card}><p className="text-sm flex items-center gap-2"><Activity size={14}/>{date(x.at)} · {x.action}</p><p className="mt-1 text-xs text-slate-400">{x.duration} ms scan · {x.count} markets · {x.missing} without scores · {x.issues} findings</p></div>)}</div>}
  </section>
}
