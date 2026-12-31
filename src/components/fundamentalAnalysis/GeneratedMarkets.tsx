import React,{useEffect,useState,useMemo} from 'react';
import { BriefButton } from './Brief';
import { CategoryBriefButton } from '../shell/CategoryBrief';
import { marketGroups,validTime } from './marketGroups';
import { fetchJsonSafe,peekJson,scoreColor,fmtScore } from './ui';
import type { Overview } from './types';

const path='/api/macro/overview';
export default function GeneratedMarkets(){
  const [data,setData]=useState<Overview|undefined>(()=>peekJson(path)?.data);
  const [now,tick]=useState(Date.now);
  const [error,fail]=useState(false);
  const [chosen,choose]=useState('');
  const [query,search]=useState('');
  const [sort,order]=useState('High first');
  useEffect(()=>{
    let done=false,busy=false;
    async function load(){
      if(done||document.hidden||busy)return;
      busy=true;
      try{
        const r=await fetchJsonSafe(path);
        if(!Array.isArray(r.data?.assets)||!r.data.assets.length||!Number.isFinite(Date.parse(r.data.generatedAt)))throw Error();
        if(!done){setData(old=>old&&Date.parse(old.generatedAt)>Date.parse(r.data.generatedAt)?old:r.data);fail(false)}
      }catch{if(!done)fail(true)}
      finally{busy=false;if(!done)tick(Date.now())}
    }
    load();
    const timer=setInterval(load,60000);
    document.addEventListener('visibilitychange',load);
    return ()=>{done=true;clearInterval(timer);document.removeEventListener('visibilitychange',load)};
  },[]);
  const {views,excluded,accepted}=useMemo(()=>marketGroups(data?.assets||[],now),[data,now]);
  const group=views.find(g=>g.id===chosen)||views[0];
  const rows=group?.rows.filter(x=>(x.symbol+' '+x.name).toLowerCase().includes(query.toLowerCase().trim()))||[];
  if(sort==='Low first')rows.reverse();
  if(sort==='Name')rows.sort((a,b)=>a.name.localeCompare(b.name));
  return <section className="rounded-2xl border border-cyan-400/20 bg-slate-950 p-4 text-slate-100 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><div className="font-mono text-[10px] tracking-widest text-cyan-300">AUTOMATIC CATEGORIES</div>
        <h3 className="text-xl font-bold">Market Explorer</h3></div>
      <small className="text-slate-300">{data?'Model run · '+new Date(data.generatedAt).toLocaleString():'Waiting for observations'} · Checks every minute</small>
    </div>
    {error&&<p role="alert" className="text-amber-300">Refresh failed. Any readings below are from the last successful check. Retrying automatically.</p>}
    {!data||!validTime(data.generatedAt,now)||!group?<p role="status">{data?'No recent qualifying groups. Scores are withheld until a fresh model run.':'Loading market data…'}</p>:<>
      <p className="text-xs text-slate-300">{views.length} groups from {accepted} markets · {excluded} excluded. Each group needs two markets, model coverage of at least 50% and a calculation within 15 minutes. Source releases may be older. Scores are model estimates.</p>
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <nav aria-label="Generated categories" className="max-h-48 md:max-h-[32rem] overflow-auto space-y-1">
          {views.map(g=><button type="button" key={g.id} aria-pressed={group===g} onClick={()=>{choose(g.id);search('')}} className={'flex justify-between text-left w-full gap-2 rounded-lg p-2 text-xs '+(group===g?'bg-cyan-300 text-slate-950':'bg-slate-900 hover:bg-slate-800')}><span>{g.title}<small className="block opacity-70">{g.id.split(' · ')[0]}</small></span><b>{g.rows.length}</b></button>)}
        </nav>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-3"><h4 className="font-semibold">{group.title}</h4><CategoryBriefButton id={'GROUP/'+group.id}/></div>
          <div className="flex h-2 rounded overflow-hidden bg-slate-600"><div className="bg-emerald-400" style={{width:100*group.positive/group.rows.length+'%'}}/><div className="bg-rose-400 ml-auto" style={{width:100*group.negative/group.rows.length+'%'}}/></div>
          <div className="text-xs text-slate-300">{group.positive} positive · {group.rows.length-group.positive-group.negative} zero · {group.negative} negative scores</div>
          <div className="flex gap-2"><input aria-label="Filter markets" value={query} onChange={e=>search(e.target.value)} placeholder="Symbol or name" className="min-w-0 flex-1 rounded-lg bg-slate-800 p-2 text-sm"/><select aria-label="Sort scores" className="rounded-lg p-2 text-xs bg-slate-800" value={sort} onChange={e=>order(e.target.value)}>{['High first','Low first','Name'].map(x=><option key={x}>{x}</option>)}</select></div>
          <div className="max-h-96 overflow-auto divide-y divide-slate-800">
            {!rows.length&&<p>No matches in this group.</p>}
            {rows.map(a=><div key={a.symbol} className="flex items-center gap-3 py-3 text-sm"><div className="flex-1 min-w-0"><b>{a.symbol}</b> · {a.name}<p className="text-xs text-slate-400">{a.topDrivers?.[0]?.name}</p></div><strong className={scoreColor(a.score)}>{fmtScore(a.score)}</strong><BriefButton symbol={a.symbol}/></div>)}
          </div>
        </div>
      </div>
    </>}
  </section>
}
