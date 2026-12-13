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
 async function ask(t:string){
   if(busy)return;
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
   if(match&&entries.some(([k])=>k===match))detail(match);
   else {
     wait(true);chat(old=>[...old,t]);
     try{
       const r=await agentApi('/course-bench',{mode:'ask',question:JSON.stringify({dialogue:thread.slice(-10).join('\n').slice(-9000),question:t})});
       chat(old=>[...old,r.text])
     }catch(e:any){chat(old=>[...old,e.message||'Please retry.'])}finally{wait(false)}
   }
 }
 const info=entries.find(([key])=>key===id)?.[1];
 return createPortal(!open?<button type="button" onClick={()=>show(true)} aria-label="Ask Prime Agent" style={{position:'fixed',right:18,bottom:18,zIndex:2147483600,borderRadius:32,border:'1px solid #67e8f9',background:'linear-gradient(120deg,#2c1767,#06334c)',padding:'13px 18px',color:'#fff',fontWeight:600,boxShadow:'0 4px 30px #6324db60'}}>✦ Ask Prime</button>:
 <section className={'pa-workspace '+(page==='Projects'?'pa-projects':'')} role="dialog" aria-label="Ask Prime Agent" style={{zIndex:2147483601,right:12,left:'auto',bottom:12,width:'min(calc(100vw - 24px),'+(page==='Projects'?'1160px':'530px')+')',maxHeight:'calc(100dvh - 24px)'}}>
 <header><div><small>PRIME AGENT · GUEST</small><h2>{page}</h2></div><button aria-label="Close Prime" onClick={()=>{stopMusic();show(false)}}>✕</button></header>
 <div className="pa-actions" style={{padding:'10px 14px'}}>{tabs.map(t=><button key={t} aria-pressed={page===t} onClick={()=>go(t)}>{t}</button>)}</div>
 <div className="pa-body"><Suspense fallback={<p>Opening…</p>}>
 {page==='Guide'||page==='Chat'?<>
 {page==='Guide'?<p>Explore terminal features. Opening a category requires a subscription.</p>:<div aria-live="polite">
   {!thread.length&&<p>How can I help? Discuss a task, create something or share a window to teach me.</p>}
   {thread.map((x,i)=><article key={i} style={{margin:'10px 0',borderRadius:14,padding:12,whiteSpace:'pre-wrap',background:i%2?'#15263d':'#282455'}}><small>{i%2?'PRIME':'YOU'}</small><p>{x}</p></article>)}
   {busy&&<p role="status">Thinking…</p>}</div>}
 <form onSubmit={e=>{e.preventDefault();if(query.trim())ask(query.trim())}}><label>How can I help?<input value={query} maxLength={2400} disabled={busy} onChange={e=>set(e.target.value)} placeholder="Share my screen, discuss a task or build a game"/></label><div className="pa-actions"><button>Ask Prime</button></div></form>
 {page==='Chat'&&<div className="pa-actions"><button onClick={()=>go('Lessons')}>Share screen & teach</button><button onClick={()=>go('Lessons','What have you learned so far?')}>Review lessons</button></div>}
 {answer&&<p role="status">{answer}</p>}
 {info&&<article aria-live="polite"><h3>{info.name}</h3><p>{info.overview}</p>{info.keyFeatures.map(x=><p key={x}>· {x}</p>)}</article>}
 {page==='Guide'&&<div className="pa-grid">{entries.map(([key,c])=><button key={key} onClick={e=>{detail(key);respond('');e.currentTarget.closest('.pa-body')?.scrollTo(0,0)}}><b>{c.name}</b><small>{c.shortDesc}</small></button>)}</div>}</>:page==='Lessons'?<CourseMap guest source={courseCommand(brief)?.source} query={courseCommand(brief)?.query||brief}/>:page==='Projects'?<Projects guest request={{page:'projects',query:brief,mode:brief?'new':undefined}}/>:page==='3D studio'?<Car initial={brief}/>:page==='Motion'?<Motion title={brief}/>:<Music query={brief}/>}
 </Suspense></div></section>,document.body)
}
