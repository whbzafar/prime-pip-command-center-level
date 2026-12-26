import React, {useEffect, useRef, useState} from 'react';
import {Share2} from 'lucide-react';
import {getStoredToken} from '../utils/authClient';

type Capture = {image:string|null; drawings?:unknown; feed?:string|null};
export function ShareChartButton({symbol, interval, engine, capture, compact, className=''}:{
  symbol:string; interval:string; engine:'pro'|'tv'; capture:()=>Promise<Capture>; compact?:boolean; className?:string;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const busy=useRef(false);
  const [draft,setDraft]=useState<(Capture & {symbol:string;interval:string})|null>(null);
  const [status,setStatus]=useState('');
  const [link,setLink]=useState('');
  const [working,setWorking]=useState(false);
  const preview=async()=>{
    if (busy.current || dialog.current?.open) return;
    busy.current=true; setWorking(true); setDraft(null); setLink(''); setStatus('');
    try {
      const frame=await capture();
      if (!frame.image) throw Error(engine==='tv'
        ? 'To include your drawings, select this tab when sharing your screen. If tab capture is unavailable, try desktop Chrome or Edge.'
        : 'Wait for the candles to load, then try again.');
      setDraft({...frame,symbol,interval});
    } catch(e:any) { setStatus(e.message || 'Could not capture this chart.'); }
    finally { busy.current=false; setWorking(false); dialog.current?.showModal(); }
  };
  const action=useRef(preview); action.current=preview;
  useEffect(()=>{
    const event='ppfx:share-'+engine+'-chart';
    const start=()=>void action.current();
    window.addEventListener(event,start);
    return ()=>window.removeEventListener(event,start);
  },[engine]);
  const publish=async()=>{
    if(!draft || busy.current) return;
    busy.current=true; setWorking(true); setStatus('');
    try {
      const token=getStoredToken();
      const r=await fetch('/api/charts/share',{method:'POST',credentials:'include',
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        signal:AbortSignal.timeout(30000),
        body:JSON.stringify({...draft,engine,version:4})});
      const j=await r.json().catch(()=>({}));
      if(!r.ok || !j.id) throw Error(j.error || 'Unable to save this chart.');
      const url=location.origin+'/?chart='+j.id;
      setLink(url);
      try { await navigator.clipboard.writeText(url); setStatus('Link copied'); }
      catch { setStatus('Select and copy your link below.'); }
    } catch(e:any) {setStatus(e.message || 'Sharing failed. Please try again.');}
    finally {busy.current=false; setWorking(false);}
  };
  return <>
    <button type="button" data-testid="share-chart" disabled={working} onClick={preview}
      title="Share chart with visible markings" aria-label="Share chart with markings"
      className={'inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-cyan-300 '+className}>
      <Share2 size={16}/>{!compact && <span className="hidden sm:inline">{working?'Capturing…':'Share'}</span>}
    </button>
    <dialog ref={dialog} aria-label="Share chart" onCancel={e=>{if(busy.current)e.preventDefault()}}
      className="m-auto w-[min(92vw,840px)] max-h-[92dvh] overflow-auto rounded-2xl border border-slate-700 bg-slate-950 p-4 text-sm text-slate-100 backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-2 mb-3">
        <strong>{draft ? (draft.feed || draft.symbol)+' · '+draft.interval : 'Share chart'}</strong>
        <button type="button" disabled={working} onClick={()=>dialog.current?.close()}>Close</button>
      </div>
      {draft?.image && <img src={draft.image} alt="Chart preview with markings" className="w-full max-h-[58dvh] object-contain"/>}
      {status && <p role="status" className="my-3">{status}</p>}
      {link ? <><input aria-label="Chart link" readOnly value={link} onFocus={e=>e.target.select()} className="w-full bg-slate-800 p-3 rounded-lg"/><button type="button" className="mt-2 rounded-lg bg-cyan-300 text-slate-950 px-4 py-2" onClick={async()=>{try{await navigator.clipboard.writeText(link);setStatus("Link copied")}catch{setStatus("Select and copy the link above.")}}}>Copy link</button></> :
        draft && <><p className="my-3">Anyone with the link can see this image, including visible indicators and notes. Check the preview before sharing.</p>
        <button type="button" className="rounded-xl bg-cyan-300 text-slate-950 px-4 py-2 font-bold" disabled={working} onClick={publish}>{working?'Saving…':'Create & copy link'}</button></>}
    </dialog>
  </>;
}
export default ShareChartButton;
