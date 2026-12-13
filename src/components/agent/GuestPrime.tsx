import {GuestCall,guestFile,type GuestFile} from './GuestCall';
import {agentApi} from '../../utils/agentCloud';
import {youtubeId} from '../../utils/primeVideo';
import {courseCommand} from '../../utils/courseMap';

import React,{lazy,Suspense,useState,useEffect} from 'react';
import {createPortal} from 'react-dom';
import {CATEGORY_SUMMARIES} from '../../data/categorySummaries';
import {findCategory} from '../../utils/primeGuide';
import {creatorIntent} from '../../utils/creatorIntent';
import {startMusic,stopMusic} from '../../utils/primeMusic';
import './PrimeWorkspace.css';
import './Creator.css';
const CourseMap=lazy(()=>import('./CourseMap').then(m=>({default:m.CourseMap})));
const Projects=lazy(()=>import('./PrimeProjects'));
const Music=lazy(()=>import('./PrimePlayer'));
const Car=lazy(()=>import('./MotorStudio'));
const Motion=lazy(()=>import('./PrimeMotion'));
const entries=Object.entries(CATEGORY_SUMMARIES).filter(([id,c])=>!['ADMIN','EVOLUTION'].includes(id)&&!/(admin|developer|owner)/i.test(c.roleRequired||''));
const tabs=['Chat','Guide','Lessons','Projects','Music','3D studio','Motion'] as const;
type Tab=typeof tabs[number];
export default function GuestPrime(){
 const [open,show]=useState(false),[page,select]=useState<Tab>('Chat'),[query,set]=useState(''),[brief,assign]=useState(''),[answer,respond]=useState(''),[id,detail]=useState('');
 useEffect(()=>()=>stopMusic(),[]);
 function go(p:Tab,b=''){stopMusic();assign(b);select(p)}
 const [thread,chat]=useState<string[]>([]),[busy,wait]=useState(false);
 const [file,attach]=useState<GuestFile|null>(null),[reading,readFile]=useState(false);
 const [sharing,share]=useState(false);
 const screen=React.useRef<HTMLVideoElement|null>(null);
 const attempt=React.useRef(0);
 function stopScreen(){
   attempt.current++;
   const video=screen.current;screen.current=null;
   if(video){
     (video.srcObject as MediaStream|null)?.getTracks().forEach(track=>track.stop());
     video.srcObject=null;
   }
   share(false);
 }
 useEffect(()=>{if(!open||page!=='Chat')stopScreen();return ()=>stopScreen()},[open,page]);
 async function startScreen(){
   const current=++attempt.current;
   respond('');
   try{
     const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
     if(attempt.current!==current){stream.getTracks().forEach(t=>t.stop());return}
     const v=document.createElement('video');screen.current=v;
     v.muted=true;v.playsInline=true;v.srcObject=stream;
     stream.getVideoTracks()[0].onended=()=>{if(screen.current===v)stopScreen()};
     await v.play();
     if(screen.current===v)share(true)
   }catch{
     if(attempt.current===current){stopScreen();respond('Screen sharing was cancelled or unavailable in this browser.')}
   }
 }
 function frame():GuestFile{
   const video=screen.current;
   if(!video?.videoWidth||video.readyState<2)throw Error('Screen unavailable. Try sharing the window again.');
   const canvas=document.createElement('canvas');
   const scale=Math.min(1,1440/video.videoWidth,960/video.videoHeight);
   canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Screen capture unavailable.');
   ctx.drawImage(video,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/jpeg',.77).split(',')[1];
   if(!data||data.length>1400000)throw Error('Choose a smaller window.');
   return {data,mimeType:'image/jpeg',name:'Shared screen'}
 }
 async function ask(t:string):Promise<string|undefined>{
   if(reading)return;
   t=t.trim().slice(0,2400);
   if(!t)return;
   if(busy)return;
   let shared=page==='Chat'?file:null;
   if(!shared&&sharing&&page==='Chat'){
     try{shared=frame()}catch(e:any){respond(e.message);return}
   }
   if(!shared){
   set('');detail('');respond('');
   if(courseCommand(t)){go('Lessons',t);return}
   if(youtubeId(t)){go('Lessons','Learn from this course '+t);return}
   if(/^(make|create|generate|build|design)\b.*\b(video|reel|movie|trailer)\b/i.test(t)){go('Motion',t);return}
   const cmd=creatorIntent(t);
   if(cmd?.kind==='private'){respond('Administration is unavailable here.');return}
   if(cmd?.kind==='play'){go('Music');void startMusic(cmd.track);return}
   if(cmd?.kind==='workspace'){
     if(cmd.request.page==='music'){go('Music',cmd.request.query);return}
     if(cmd.request.page==='projects'){go('Projects',t);return}
     if(cmd.request.page==='car'){go('3D studio',t);return}
   }
   const match=findCategory(t)||entries.find(([,v])=>v.name.toLowerCase().includes(t.toLowerCase()))?.[0];
   if(match&&entries.some(([k])=>k===match)){detail(match);return}
   }
     wait(true);set('');detail('');respond('');

     const text=shared?.mimeType.startsWith('text/');
     const question=JSON.stringify({dialogue:thread.slice(-10).join('\n').slice(-6000),question:t,document:text?shared?.data:undefined});
     chat(old=>[...old,shared?t+' · '+shared.name:t]);
     try{
       const r=await agentApi('/course-bench',{mode:'ask',question,attachment:shared&&!text?{mimeType:shared.mimeType,data:shared.data}:undefined});
       chat(old=>[...old,r.text]);if(shared)attach(null);return r.text;
     }catch(e:any){chat(old=>[...old,e.message||'Please retry.']);set(t)}
     finally{wait(false)}
 }
 const info=entries.find(([key])=>key===id)?.[1];
 return createPortal(!open?<button type="button" onClick={()=>show(true)} aria-label="Ask Prime Agent" style={{position:'fixed',right:18,bottom:18,zIndex:2147483600,borderRadius:32,border:'1px solid #67e8f9',background:'linear-gradient(120deg,#2c1767,#06334c)',padding:'13px 18px',color:'#fff',fontWeight:600,boxShadow:'0 4px 30px #6324db60'}}>✦ Ask Prime</button>:
 <section className={'pa-workspace '+(page==='Projects'?'pa-projects':'')} role="dialog" aria-label="Ask Prime Agent" style={{zIndex:2147483601,right:12,left:'auto',bottom:12,width:'min(calc(100vw - 24px),'+(page==='Projects'?'1160px':'530px')+')',maxHeight:'calc(100dvh - 24px)'}}>
 <header><div><small>PRIME AGENT · GUEST</small><h2>{page}</h2></div><button aria-label="Close Prime" onClick={()=>{stopMusic();attach(null);show(false)}}>✕</button></header>
 <div className="pa-actions" style={{padding:'10px 14px'}}>{tabs.map(t=><button key={t} aria-pressed={page===t} onClick={()=>go(t)}>{t}</button>)}</div>
 <div className="pa-body"><Suspense fallback={<p>Opening…</p>}>
 {page==='Guide'||page==='Chat'?<>
 {page==='Guide'?<p>Explore terminal features. Opening a category requires a subscription.</p>:<div aria-live="polite">
   {!thread.length&&<p>How can I help? Discuss a task, create something or share a window to teach me.</p>}
   {thread.map((x,i)=><article key={i} style={{margin:'10px 0',borderRadius:14,padding:12,whiteSpace:'pre-wrap',background:i%2?'#15263d':'#282455'}}><small>{i%2?'PRIME':'YOU'}</small><p>{x}</p></article>)}
   {busy&&<p role="status">Thinking…</p>}</div>}
 <form onSubmit={e=>{e.preventDefault();if(query.trim())ask(query.trim())}}><label>How can I help?<input value={query} maxLength={2400} disabled={busy} onChange={e=>set(e.target.value)} placeholder="Share my screen, discuss a task or build a game"/></label><div className="pa-actions"><button>Ask Prime</button></div></form>
 {page==='Chat'&&<div className="pa-actions"><GuestCall send={ask} busy={busy||reading}/>
 <button type="button" aria-pressed={sharing} onClick={()=>sharing?stopScreen():void startScreen()}>{sharing?'Stop sharing':'Share screen'}</button>
 <small className="w-full">{sharing?'Sharing · Each question sends a screenshot unless a file is attached.':'Share only a safe window. Each spoken or typed question will send a screenshot to AI. Keep passwords off screen.'}</small>
 <label className="cursor-pointer rounded-xl border border-slate-600 px-3 py-2 text-xs">Attach file<input type="file" className="sr-only" aria-label="Attach file" accept=".pdf,.jpg,.jpeg,.png,.txt,.csv" disabled={reading||busy} onChange={async e=>{
  const chosen=e.target.files?.[0];e.target.value='';if(!chosen)return;
  readFile(true);attach(null);respond('');
  try{attach(await guestFile(chosen))}catch(err:any){respond(err.message)}finally{readFile(false)}
 }}/></label>
 {file&&<button disabled={busy} onClick={()=>attach(null)}>Remove {file.name} ×</button>}
 <button onClick={()=>go('Lessons')}>Share screen & teach</button><button onClick={()=>go('Lessons','What have you learned so far?')}>Review lessons</button>
 <small className="w-full">PDF, image, TXT or CSV up to 1 MB. {reading?'Reading…':file?'The next question sends this file to the AI for analysis.':'Voice uses browser speech services.'}</small></div>}
 {answer&&<p role="status">{answer}</p>}
 {info&&<article aria-live="polite"><h3>{info.name}</h3><p>{info.overview}</p>{info.keyFeatures.map(x=><p key={x}>· {x}</p>)}</article>}
 {page==='Guide'&&<div className="pa-grid">{entries.map(([key,c])=><button key={key} onClick={e=>{detail(key);respond('');e.currentTarget.closest('.pa-body')?.scrollTo(0,0)}}><b>{c.name}</b><small>{c.shortDesc}</small></button>)}</div>}</>:page==='Lessons'?<CourseMap guest source={courseCommand(brief)?.source} query={courseCommand(brief)?.query||brief}/>:page==='Projects'?<Projects guest request={{page:'projects',query:brief,mode:brief?'new':undefined}}/>:page==='3D studio'?<Car initial={brief}/>:page==='Motion'?<Motion title={brief}/>:<Music query={brief}/>}
 </Suspense></div></section>,document.body)
}
