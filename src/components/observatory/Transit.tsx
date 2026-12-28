import React,{useEffect,useRef,useState} from 'react'
import data from './kic11446443.json'
import {prepare,phase,depth,file,searchPeriod} from './research'
const [train,test]=prepare(data)
const show=(v:number|null)=>v===null?'Insufficient samples':v.toFixed(3)+'%'
export default function Transit(){
 const [p,setP]=useState(2.1),[epoch,setEpoch]=useState(132.64),[revealed,reveal]=useState(false),[busy,wait]=useState(false)
 const worker=useRef<Worker|null>(null)
 useEffect(()=>()=>worker.current?.terminate(),[])
 const [code,type]=useState(''),[note,say]=useState('')
 const token='K1-'+p.toFixed(3)+'-'+epoch.toFixed(6)
 function replay(){
   const [id,trial,centre,...extra]=code.trim().split('-')
   const valid=id==='K1'&&!extra.length&&Number(trial)>=1&&Number(trial)<=5&&Number(centre)>=131&&Number(centre)<=137
   if(!valid){say('Use the full K1 code from another experiment.');return}
   setP(+trial);setEpoch(+centre);reveal(false);say('Settings restored. Test the later observations to compare results.')
 }
 const sample=revealed?test:train
 const d=depth(sample,p,epoch)
 function scan(){
   wait(true)
   function result(x:ReturnType<typeof searchPeriod>){
     worker.current?.terminate();setP(x.period);setEpoch(+x.epoch.toFixed(6));wait(false);reveal(false)
   }
   const fallback=()=>result(searchPeriod(train))
   try{
     const w=worker.current=new Worker(new URL('./period.worker.ts',import.meta.url),{type:'module'})
     w.onmessage=e=>result(e.data);w.onerror=fallback;w.postMessage(train)
   }catch{fallback()}
 }
 function report(){
   const snapshot={token,experiment:'KIC 11446443 · Kepler Q1',file,units:'BKJD, electrons per second',periodDays:p,epochBKJD:epoch,
     firstSampleCount:train.length,lastSampleCount:test.length,fitDepthPercent:depth(train,p,epoch),testDepthPercent:depth(test,p,epoch),
     method:'Keep finite positive PDCSAP_FLUX and TIME with SAP_QUALITY=0. Divide by training median. First 67% of time for fit. Compare median flux at |phase| <= 0.032 day with |phase| > 0.09 day. Period scan 1–5 d, step 0.002 d, three adjacent bins at about 48 bins/day. Approximate transit, not discovery confirmation.',
     readings:data}
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot)],{type:'application/json'}));a.download='Kepler-11446443.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 return <div className="exp"><small>01 / Blind test · Kepler Q1 · NASA / MAST</small>
 <h2>Find the hidden planet</h2>
 <p>Each dot is a measured brightness. Try a period, then line up repeated orbits. A planet passing in front of the star should leave a dip near the middle. The last third of the observing time stays hidden until you test.</p>
 <div className="bh-row"><button disabled={busy} onClick={scan}>{busy?'Scanning…':'Scan 2,001 periods'}</button>
 <button disabled={busy} aria-pressed={revealed} onClick={()=>reveal(!revealed)}>{revealed?'Return to fit':'Test unseen readings'}</button></div>
 <svg viewBox="0 0 640 212" role="img" aria-label="Brightness change in percent against time from predicted transit">
 <rect width="640" height="212" rx="12" fill="#040915"/><rect x={338-19} width={38} y={10} height={168} fill="#ebae5b19"/>
 {[0,-.5,-1,-1.5].map(y=><g key={y}><path d={'M48 '+(39-y*80)+'h575'} stroke="#91afda2e"/><text x={4} y={43-y*80} fill="#afc9df" fontSize={12}>{y}%</text></g>)}
 {sample.map(([t,f])=>{const x=phase(t,p,epoch);return Math.abs(x)<=.48?<circle key={t} cx={338+600*x} cy={Math.min(180,Math.max(12,39-f*80))} r="1.9" fill={revealed?'#ffc58b':'#94e8ff'} opacity=".84"/>:null})}
 <text x="335" y="201" textAnchor="middle" fill="#b5c9dd" fontSize="13">−11.5 h　　　　　Predicted centre　　　　　+11.5 h</text></svg>
 <label>Period · {p.toFixed(3)} days<input type="range" min="1" max="5" step=".001" value={p} disabled={busy} onChange={e=>{setP(+e.target.value);reveal(false)}}/></label>
 <label>Transit centre · {epoch.toFixed(4)} BKJD<input type="range" min="131" max="137" step=".0001" value={epoch} disabled={busy} onChange={e=>{setEpoch(+e.target.value);reveal(false)}}/></label>
 <p>{revealed?'Test':'Fit'} · {sample.length} quality-filtered points · median dip <b>{show(d)}</b>{d!==null&&d>0?' · radius ≈ '+(10*Math.sqrt(d)).toFixed(1)+'% of stellar radius under a simple uniform-disk model.':''}</p>
 {revealed&&<><p>NASA catalog · TrES-2 b, about 2.471 days. Your period differs by {Math.abs(p-2.470613).toFixed(4)} days. A repeating dip is evidence to investigate. Binary stars and systematics can mimic planets. This is a known planet and a classroom replication.</p>
 <button onClick={report}>Export data, settings & results</button></>}
 <details><summary>Share or replay an experiment</summary>
 <p>This code only contains the trial period and centre. Send it to a classmate to test the same prediction.</p>
 <div className="bh-row"><code>{token}</code><button onClick={async()=>{try{await navigator.clipboard.writeText(token);say('Code copied.')}catch{say('Select and copy the code above.')}}}>Copy code</button></div>
 <div className="bh-row"><input aria-label="Experiment code" placeholder="K1-…" maxLength={40} value={code} onChange={e=>type(e.target.value)}/><button disabled={busy} onClick={replay}>Replay</button></div>
 <p role="status">{note}</p></details>
 <details><summary>Method and provenance</summary><p>KIC 11446443 · {file}. Times in barycentric Julian days minus 2,454,833. Corrected flux, quality flag zero. Training median normalization. Each period is scored using a moving box of about 90 minutes. The plot clips the outer range. The result compares medians within 0.032 day and beyond 0.09 day. This is a coarse estimate without uncertainty fitting. After viewing the test set, further iterations are exploratory.</p></details>
 </div>
}