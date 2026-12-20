import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Download, Square, X } from 'lucide-react';
import { getTopics } from '../utils/topicContent';
import {openScreen} from '../utils/agentCapture';
import {urduCut, deliverySummary, preference, styles} from '../utils/urduDirector';
import { recordSeries, tourStore } from '../utils/tour';
import { makeThumbnail } from '../utils/publishPack';
import {agentTopic} from '../utils/agentTopic'
import {channels as destinations,editions} from '../utils/reelEditions'
import { startPublish, waitPublish, stageVideo, defaultCfg } from '../utils/publishClient';
import { getStoredToken } from '../utils/authClient';
import { CategoryPicker } from './CategoryPicker';

/** Admin-only Urdu recorder. Pick a category and press Record: the app records the tour, writes the title,
 *  caption and hashtags, and the server posts it to the academy channels. No key or token is ever sent to this screen. */
const authH = (): Record<string, string> => { const t = getStoredToken(); return t ? { Authorization: `Bearer ${t}` } : {}; };

export const StudentRecorder: React.FC = () => {
  const topics = useMemo(() => [agentTopic,...getTopics().filter(t=>!/(admin|owner)/i.test(t.id))], []);
  const [open, setOpen] = useState(false);
  const [tid, setTid] = useState(topics[1]?.id || '');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const stopRef = useRef({ stop: false }); const mounted = useRef(true); useEffect(() => {mounted.current=true;return ()=>{mounted.current=false;stopRef.current.stop=true}}, []);
  const [big, setBig] = useState<number | null>(null);
  const closeClips = () => { clips.forEach((c) => URL.revokeObjectURL(c.url)); setClips([]); setBig(null); };
  const [clips, setClips] = useState<{ title: string; url: string; bytes: number; ext: string }[]>([]);
  const [lockSt, setLockSt] = useState<{ busy: boolean; mine: boolean; since: number; by: string; skew: number }>({ busy: false, mine: false, since: 0, by: '', skew: 0 });
  const [tick, setTick] = useState(0); const [scanning, setScanning] = useState(false);
  const lockCall = async (path: 'lock' | 'unlock', method: 'GET' | 'POST' = 'POST') => { try { const r = await fetch(`/api/student/social/${path}`, { method, credentials: 'include', headers: authH(), cache: 'no-store' }); const j = await r.json(); setLockSt({ busy: !!j.busy, mine: !!j.mine, since: j.since || 0, by: j.by || '', skew: j.now ? Date.now() - j.now : 0 }); return j; } catch { return { ok: false, error:'Could not verify recorder access. Retry.' }; } };
  useEffect(() => { if(!open)return; void lockCall('lock', 'GET'); const t = window.setInterval(() => { if (!busy) void lockCall('lock', 'GET'); }, 6000); return () => window.clearInterval(t); }, [busy,open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!lockSt.busy && !busy) return; const t = window.setInterval(() => setTick((n) => n + 1), 1000); return () => window.clearInterval(t); }, [lockSt.busy, busy]);
  useEffect(() => { if (!busy) return; const t = window.setInterval(() => { void lockCall('lock'); }, 20_000); const off = () => { try { navigator.sendBeacon('/api/student/social/unlock'); } catch { /* ignore */ } }; window.addEventListener('pagehide', off); return () => { window.clearInterval(t); window.removeEventListener('pagehide', off); }; }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { clips.forEach((c) => URL.revokeObjectURL(c.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  void tick; const others = lockSt.busy && !lockSt.mine && !busy;
  const mmss = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const elapsed = lockSt.since ? mmss(Date.now() - lockSt.skew - lockSt.since) : '00:00';

  const [channels,setChannels]=useState<{name:string;connected:boolean;enabled:boolean}[]>([])
  const [ready,setReady]=useState(false)
  const [submitted,setSubmitted]=useState(false)
  const [preview,setPreview]=useState(false)
  const toolNames=agentTopic.features.map(f=>f.split(" · ")[0])
  const [tools,setTools]=useState(toolNames)
  const selected=topics.find(t=>t.id===tid)
  const [gender,setGender]=useState(()=>{try{return localStorage.getItem('ppfx_voice_gender')==='female'?'female':'male'}catch{return 'male'}})
  const [posts,setPosts]=useState<Parameters<typeof preference>[0]>([])
  const [take,setTake]=useState(0)
  const [research,setResearch]=useState({angle:'',status:'',sources:[] as {title:string;url:string}[]})
  useEffect(()=>{
    if(!open)return
    const controller=new AbortController()
    fetch('/api/admin/social/insights',{credentials:'include',headers:authH(),signal:controller.signal,cache:'no-store'})
      .then(r=>r.json()).then(j=>{if(j.ok&&Array.isArray(j.posts))setPosts(j.posts)}).catch(()=>{})
    return ()=>controller.abort()
  },[open])
  useEffect(()=>{
    if(!open||!selected)return
    const key='pp_reel_research_'+selected.id
    try{setTake(Number(localStorage.getItem('pp_take_'+selected.tab))||0)}catch{setTake(0)}
    try{
      const hit=JSON.parse(sessionStorage.getItem(key)||'null')
      if(hit&&Date.now()-hit.at<6*3600000){setResearch(hit.data);return}
    }catch{/* refresh */}
    const controller=new AbortController()
    setResearch({angle:'',status:'Checking audience questions and editing trends…',sources:[]})
    const timer=window.setTimeout(async()=>{
      try{
        const r=await fetch('/api/admin/director/lab/research',{method:'POST',credentials:'include',signal:controller.signal,
          headers:{...authH(),'Content-Type':'application/json'},body:JSON.stringify({
            recorder:true,topic:selected.title+' tutorial for Pakistani traders. Compare popular questions, hooks and editing patterns with public evidence.',
            platforms:['YouTube Shorts','Instagram Reels','Facebook Reels'],lang:'English'})})
        const j=await r.json()
        if(!j.ok||!j.sources?.length)throw Error()
        const sources=j.sources.filter((s:any)=>typeof s.title==='string'&&/^https:\/\//.test(s.url)).slice(0,4)
        if(!sources.length||controller.signal.aborted)throw Error()
        const angle=String(j.research?.audienceQuestions?.[0]||j.research?.trendingAngles?.[0]?.angle||'').slice(0,170)
        const data={angle,status:j.note?'News and discussion sources':'Web research',sources}
        setResearch(data)
        try{sessionStorage.setItem(key,JSON.stringify({data,at:Date.now()}))}catch{/* optional */}
      }catch{if(!controller.signal.aborted)setResearch({angle:'',status:'Live research unavailable · using prepared script',sources:[]})}
    },750)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[open,selected])
  const advice=useMemo(()=>preference(posts,tid,channels.filter(c=>c.connected&&c.enabled).map(c=>c.name)),[posts,tid,channels])
  const brief=useMemo(()=>{try{return selected?urduCut(selected,take,advice.winner,research.angle,tools):null}catch{return null}},[selected,take,advice,research,tools])

  useEffect(()=>{
    const show=(e:Event)=>{if(!busy){setTid((e as CustomEvent).detail);setOpen(true)}}
    window.addEventListener('prime-urdu-record',show)
    return ()=>window.removeEventListener('prime-urdu-record',show)
  },[busy])
  useEffect(()=>{
    if(!open)return
    const c=new AbortController()
    setChannels([]);setReady(false)
    fetch('/api/student/social/ready',{credentials:'include',headers:authH(),cache:'no-store',signal:c.signal})
      .then(r=>r.json()).then(j=>{if(!c.signal.aborted&&j.ok&&Array.isArray(j.channels)){setChannels(j.channels);setReady(true)}}).catch(()=>{})
    return ()=>c.abort()
  },[open])
  const available=channels.filter(c=>c.connected&&c.enabled)
  const agent=selected?.id==='PRIME_AGENT'
  const copy=useMemo(()=>brief&&selected?editions(selected,brief,posts):null,[brief,selected,posts])
  const record = async () => {
    const topic=selected
    if(!topic||!brief||!copy||busy||!ready||(!available.length&&!preview))return
    setSubmitted(false);setBusy(true);setOpen(false);setResult(null);closeClips();stopRef.current={stop:false}
    let capture:Awaited<ReturnType<typeof openScreen>>|undefined
    try{
      if(!agent){
      setStep('Share this terminal tab. Keep private details off screen.')
      capture=await openScreen()
      if(capture.stream.getVideoTracks()[0]?.getSettings().displaySurface!=='browser')throw Error('Select the terminal tab only.')
      }else setStep('Running Prime Agent tools locally…')
      const got=await lockCall('lock')
      if(stopRef.current.stop)return
      if(!got.ok)throw Error(got.error||'Recorder unavailable')
      localStorage.setItem('pp_take_'+topic.tab,String(take))
      localStorage.setItem('ppfx_voice_gender',gender)
      const n=await recordSeries({
        capture,short:brief,tab:topic.tab,title:topic.title,theme:brief.style||0,features:topic.features,
        script:async()=>({hook:brief.hook,scenes:[],cta:brief.cta}),finish:preview,
        voice:true,audio:'ai',voiceLang:'ur',format:'9:16',stop:stopRef.current,returnTab:'DASHBOARD',onStatus:setStep,
        onVideo: async (blob, meta) => {
          capture?.stream.getTracks().forEach(t=>t.stop());
          const title = `${topic.title} — ${meta.label}`; setClips((c) => [...c, { title, url: URL.createObjectURL(blob), bytes: blob.size, ext: blob.type.includes('mp4') ? 'mp4' : 'webm' }]);
          if(preview){setResult({ok:true,text:'Preview ready. No posts sent.'});return}
          setStep(`Sending “${meta.label}” to the academy channels…`); tourStore.uploading = true;
          const attempt = async (): Promise<string> => {
            const cover = makeThumbnail(blob, `${topic.title}: ${meta.label}`).then((th) => stageVideo(th, 'jpg')).catch(() => undefined);
            const [id, coverId] = await Promise.all([stageVideo(blob,blob.type.includes("mp4")?"mp4":"webm"), cover]);
            if(stopRef.current.stop)throw Error('Cancelled before publishing.')
            return startPublish(id, defaultCfg(), {platform:'facebook',...copy.facebook,hashtags:copy.facebook.tags}, {platform:'instagram',...copy.instagram,hashtags:copy.instagram.tags}, [], coverId, undefined, { editions:copy, category: topic.id, title: '['+styles[brief.style||0]+'] '+title, student: true, finishFirst: true });
          };
          try{
            const job=await attempt();setSubmitted(true)
            setStep('Upload accepted. Checking each channel…')
            const results=await waitPublish(job,setStep)
            if(mounted.current)setResult(deliverySummary(results))
          }finally{tourStore.uploading=false}
        },
      })
      if(!n)setResult({ok:false,text:'Recording stopped before publishing.'})
    }catch(e:any){setResult({ok:false,text:String(e.message||e)+' Check channel history before retrying.'})}
    finally{capture?.stream.getTracks().forEach(t=>t.stop());setBusy(false);setStep('');void lockCall('unlock')}
  }

  return (
    <>
      {!busy && <button type="button" onClick={() => setOpen(true)} title={others ? `${lockSt.by || 'Someone'} is recording right now` : 'Record a video'} className={`fixed bottom-4 left-4 z-[70] flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold shadow-lg ${others ? 'cursor-not-allowed bg-slate-700 text-slate-400 opacity-60' : 'bg-rose-600 text-white shadow-rose-900/40 hover:bg-rose-500'}`} data-testid="student-record-open"><Clapperboard className="h-4 w-4" /> {others ? `${lockSt.by || 'Someone'} is recording · ${elapsed}` : preview?'Record preview':'Record and send'}</button>}
      {busy && <div className="fixed left-1/2 top-2 z-[80] flex w-[min(92vw,640px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-400/50 bg-slate-950/95 px-3 py-2 text-xs text-rose-100 shadow-xl" role="status" data-testid="student-record-status"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /><span className="font-mono text-rose-300">{elapsed}</span><span className="flex-1">{step || 'Working…'}</span><button type="button" disabled={submitted} onClick={() => { stopRef.current.stop = true; }} className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 font-semibold hover:bg-slate-700"><Square className="h-3 w-3" /> {submitted?'Submitted':'Stop'}</button></div>}
      {result && !busy && <div className={`fixed bottom-20 left-4 z-[70] max-w-sm rounded-xl border px-3 py-2 text-sm font-semibold shadow-lg ${result.ok ? 'border-emerald-400/50 bg-emerald-950/95 text-emerald-100' : 'border-rose-400/50 bg-rose-950/95 text-rose-100'}`} role="status">{result.text}<button type="button" className="ml-2 text-slate-300" aria-label="Close" onClick={() => setResult(null)}>×</button></div>}
      {!busy && clips.length > 0 && !open && <details open className="fixed bottom-32 left-4 z-[70] max-h-[60vh] w-[min(92vw,340px)] overflow-auto rounded-xl border border-slate-600 bg-slate-950/95 p-2 text-xs text-slate-100 shadow-xl" data-testid="student-clips"><summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold"><span>🎞️ Your videos ({clips.length}) — tap a video to open it</span><button type="button" aria-label="Close videos" title="Close" data-testid="student-clips-close" onClick={(e) => { e.preventDefault(); e.stopPropagation(); closeClips(); }} className="rounded-full bg-slate-800 p-1 hover:bg-rose-700"><X className="h-4 w-4" /></button></summary>{clips.map((c, i) => <div key={c.url} className="mt-2 space-y-1 border-t border-slate-800 pt-2"><div className="font-semibold">{c.title}</div><video src={c.url} controls preload="metadata" className="w-full cursor-pointer rounded bg-black" onDoubleClick={() => setBig(i)} /><button type="button" onClick={() => setBig(i)} className="inline-flex items-center gap-1 rounded bg-sky-700 px-2 py-1 font-semibold hover:bg-sky-600" data-testid="student-clip-open">Open full screen</button><a href={c.url} download={`${c.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'video'}-${i + 1}.${c.ext}`} className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 font-semibold hover:bg-slate-700"><Download className="h-3 w-3" /> Download ({(c.bytes / 1048576).toFixed(1)} MB)</a></div>)}</details>}
      {open && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" data-testid="student-record-dialog">
          <div className="max-h-[94vh] w-full max-w-3xl space-y-3 overflow-auto rounded-2xl border border-slate-700 bg-slate-950 p-4 text-slate-100 sm:p-5">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Urdu Reel · 9:16</h2><button type="button" aria-label="Close" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button></div>
            <CategoryPicker topics={topics} value={tid} onChange={setTid} back="DASHBOARD" onScanning={setScanning} />
            {agent&&<fieldset className="rounded-xl border border-cyan-800 p-3 text-sm">
              <legend className="px-2 text-cyan-200">Tools to demonstrate · {tools.length} of {toolNames.length}</legend>
              <div className="grid grid-cols-2 gap-2">
                {toolNames.map(name=><label key={name} className="flex gap-2 items-center">
                  <input type="checkbox" checked={tools.includes(name)} disabled={tools.length===1&&tools.includes(name)}
                    onChange={e=>setTools(e.target.checked?[...tools,name]:tools.filter(x=>x!==name))}/>{name}
                </label>)}
              </div>
              <button type="button" className="mt-3 text-cyan-200 underline" onClick={()=>setTools(toolNames)}>Select all</button>
              <p className="mt-2 text-xs text-slate-300">A sample website, telescope and music track are built locally. Gestures use sample points. Video Lab and Open an app check links only.</p>
            </fieldset>}
            <div className="flex flex-wrap gap-2 text-xs">{channels.map(c=><span key={c.name} className={c.connected&&c.enabled?'text-teal-300':'text-slate-400'}>{c.name} · {!c.enabled?'off':!c.connected?'connect':c.name==='tiktok'?'inbox':'auto'}</span>)}</div>
            {!ready&&<p>Checking admin access and connections… If this persists, reopen after signing in.</p>}
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label>Pakistani Urdu voice <select className="rounded-lg bg-slate-800 p-2" value={gender} onChange={e=>{setGender(e.target.value);localStorage.setItem('ppfx_voice_gender',e.target.value)}}>
                <option value="male">Asad · Male</option><option value="female">Uzma · Female</option>
              </select></label>
              <span>Roman Urdu captions · {brief?.scenes.length} scenes</span>
              <button type="button" className="rounded-lg border border-cyan-800 px-3 py-2" onClick={()=>setTake(t=>t+1)}>New take</button>
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <p>{research.status} {research.angle}</p>
              {research.sources.map((s,i)=><a key={i} href={s.url} target="_blank" rel="noreferrer" className="mr-3 text-cyan-300 underline">{s.title.slice(0,46)}</a>)}
              <p>Channel preference · {advice.evidence.join(' / ')||'Testing styles until comparable results arrive'}</p>
              <p>Voice availability depends on the provider. Backtest examples use simulated orders.</p>
            </div>
            {brief?<div className="space-y-2 rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm">
              <p className="text-xs uppercase tracking-widest text-cyan-300">{styles[brief.style||0]} · timed to narration</p>
              {[brief.hookRoman,...brief.scenes.map(s=>s.roman),brief.ctaRoman].map((line,i)=><p key={i} dir="ltr" lang="ur-Latn" className="leading-7">{line}</p>)}
            </div>:<p>Choose a category with verified narration.</p>}
            {copy&&<details className="rounded-xl border border-slate-700 p-3 text-sm"><summary className="cursor-pointer text-cyan-200">Review platform titles and captions</summary>
              {destinations.map(d=><details key={d} className="mt-3 border-t border-slate-700 pt-2">
                <summary className="cursor-pointer capitalize">{d} · {available.some(c=>c.name===d)?d==='tiktok'?'Inbox · suggested caption':d==='pinterest'?'Check board access':'Enabled':'Inactive'}</summary>
                <strong className="block mt-2">{copy[d].title}</strong><p className="whitespace-pre-line text-xs text-slate-300 mt-2">{copy[d].description}</p>
                {d==="tiktok"&&<button type="button" className="text-cyan-200 underline" onClick={async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText(copy[d].description);b.textContent="Copied"}catch{b.textContent="Select and copy the caption above"}}}>Copy for TikTok</button>}
              </details>)}</details>}
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/>Preview only · no publishing</label>
            <p className="text-xs text-slate-300">{agent?'Studio demo uses sample inputs. No screen, camera or account capture.':'Share this terminal tab only. Hide account details first.'} {preview?'Download your preview after recording.':'Posts to enabled, connected channels. TikTok requires approval in its app.'}</p>
            <button type="button" disabled={others||scanning||!ready||!brief||(!preview&&!available.length)} onClick={() => void record()} className="w-full rounded-xl bg-rose-600 py-3 text-base font-bold text-white hover:bg-rose-500 disabled:cursor-wait disabled:opacity-60" data-testid="student-record-go">{scanning ? 'Reading the category…' : 'Record'}</button>
          </div>
        </div>
      )}
      {big !== null && clips[big] && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-3" role="dialog" aria-modal="true" data-testid="student-clip-lightbox" onClick={() => setBig(null)}>
          <div className="relative max-h-[96vh] w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Close video" onClick={() => setBig(null)} className="absolute -top-2 right-0 z-10 rounded-full bg-slate-900 p-2 text-white shadow hover:bg-rose-700"><X className="h-5 w-5" /></button>
            <video src={clips[big].url} controls autoPlay playsInline className="max-h-[84vh] w-full rounded-xl bg-black" />
            <a href={clips[big].url} download={`${clips[big].title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'video'}.${clips[big].ext}`} className="mt-2 inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-600"><Download className="h-4 w-4" /> Download ({(clips[big].bytes / 1048576).toFixed(1)} MB)</a>
          </div>
        </div>
      )}
    </>
  );
};
