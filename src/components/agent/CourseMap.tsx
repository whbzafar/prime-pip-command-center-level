import {changedFrame,followFrames} from '../../utils/lessonWatch';
import {youtubeId} from '../../utils/primeVideo';
import React,{useEffect,useRef,useState} from 'react';
import {agentApi} from '../../utils/agentCloud';
import {getStoredUser} from '../../utils/authClient';
import {approvedRules,parseLessons,type Lesson} from '../../utils/courseMap';
import {parseApp,previewDocument,previewSandbox} from '../../utils/projectFiles';
import './CourseMap.css';

const Movie=React.lazy(()=>import('./PrimeMotion'));
const Voice=React.lazy(()=>import('./TeachingStudio').then(m=>({default:m.TeachingStudio})));
const Docs=React.lazy(()=>import('./CourseStudio').then(m=>({default:m.CourseStudio})));

function download(name:string,text:string){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function load(key:string){
  try{return parseLessons(JSON.parse(sessionStorage.getItem(key)||'[]'))}catch{return []}
}
export function CourseMap({guest=false,source='',query=''}:{guest?:boolean;source?:string;query?:string}){
  const key='prime-lessons-v1:'+(guest?'guest':getStoredUser()?.id||'visitor');
  return <Notebook key={key} storage={key} source={source} query={query}/>;
}
function Notebook({storage,source,query}:{key?:string;storage:string;source:string;query:string}){
  const [items,change]=useState(()=>load(storage)),[tab,select]=useState(query==='recap'?'Review':query&&!source&&!/screen|teach|course map/i.test(query)?(/build|create|make/i.test(query)?'Build':'Discuss'):'Teach');
  const [notes,write]=useState(''),[url,link]=useState(source),[rights,allow]=useState(false);
  const [minutes,duration]=useState(0);
  const pause=useRef(false);
  const [task,assign]=useState(/build|create|make/i.test(query)?query.replace(source,''):'');
  const [question,ask]=useState(query==='recap'?'':query),[discussion,reply]=useState<string[]>([]);
  const [busy,setBusy]=useState(''),[error,warn]=useState(''),[storageError,storageWarn]=useState(false);
  const [movie,film]=useState(false);
  const [draft,result]=useState<{code:string;app:boolean;bot:boolean;mt5:boolean}|null>(null);
  const [live,share]=useState(false),[auto,watch]=useState(false);
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),active=useRef(false);
  const last=useRef<Uint8ClampedArray|null>(null),pending=useRef(false);
  const count=items.filter(x=>x.approved).length;
  useEffect(()=>{try{sessionStorage.setItem(storage,JSON.stringify(items));storageWarn(false)}catch{storageWarn(true)}},[items,storage]);
  function stop(){
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
    if(video.current)video.current.srcObject=null;
    last.current=null;share(false);watch(false);
  }
  useEffect(()=>{active.current=true;return ()=>{active.current=false;stop()}},[]);
  function add(source:string,text:string){
    if(!text.trim()||text.length>8000||items.length>=300)throw Error('Use up to 8,000 characters per note and 300 lessons per map.');
    change(old=>[...old,{source,notes:text.trim(),approved:false}]);result(null);
  }
  async function run(label:string,fn:()=>Promise<void>){
    if(pending.current)return;
    pending.current=true;setBusy(label);warn('');
    try{await fn()}catch(e:any){warn(e.message||'Please retry.');watch(false)}
    finally{pending.current=false;setBusy('')}
  }
  const request=(body:any)=>agentApi('/course-bench',body);
  async function capture(force=true){
    const v=video.current,s=stream.current;
    if(!s||!v?.videoWidth||pending.current||items.length>=300)return false;
    const canvas=document.createElement('canvas');canvas.width=Math.min(1280,v.videoWidth);canvas.height=Math.min(1000,Math.round(canvas.width*v.videoHeight/v.videoWidth));
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(v,0,0,canvas.width,canvas.height);
    ctx.fillStyle='#080c16';ctx.fillRect(0,0,canvas.width,canvas.height*.09);ctx.fillRect(0,canvas.height*.94,canvas.width,canvas.height*.06);
    const thumb=document.createElement('canvas');thumb.width=96;thumb.height=54;
    const small=thumb.getContext('2d',{willReadFrequently:true})!;
    small.drawImage(canvas,0,0,96,54);
    const sample=small.getImageData(0,0,96,54).data;
    if(!force&&!changedFrame(last.current,sample))return false;
    const image=canvas.toDataURL('image/jpeg',.8);
    await run('Reading the shared frame…',async()=>{
      const r=await request({mode:'study',image,question:'Identify only the current step and visible parameters. Do not infer hidden settings. Explain what changed relative to these prior observations, which are context only: '+items.slice(-2).map(x=>x.notes).join(' ').slice(-1500)});
      if(stream.current===s){add('Screen · '+new Date().toLocaleTimeString(),r.text);last.current=sample}
    });
    return true;
  }
  const latestCapture=useRef(capture);latestCapture.current=capture;
  async function start(){
    warn('');
    try{
      if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Screen sharing requires a supported desktop browser. Use lesson notes here.');
      const s=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
      if(!active.current||!video.current||stream.current){s.getTracks().forEach(t=>t.stop());return}
      stream.current=s;share(true);s.getVideoTracks()[0].onended=()=>{if(stream.current===s)stop()};
      video.current.srcObject=s;await video.current.play();
      if(stream.current===s){if(video.current.videoWidth)void capture();else video.current.onloadeddata=()=>{if(stream.current===s)void capture()}}
    }catch(e:any){stop();warn(e.message)}
  }
  useEffect(()=>{
    if(!auto||!live)return;
    return followFrames(()=>latestCapture.current(false),Date.now,2500);
  },[auto,live]);
  function edit(i:number,patch:Partial<Lesson>){
    result(null);change(old=>old.map((x,j)=>j===i?{...x,...patch}:x));
  }
  function build(app:boolean,bot=false,visual=false,mt5=false){
    void run('Checking approved lessons and drafting…',async()=>{
      result(null);approvedRules(items);
      const r=await request({mode:mt5?'mt5':app?'app':bot?'bot':'pine',question:visual?'Visualize these approved rules as an interactive step-by-step SVG diagram with labels and a separate example for each rule. No invented prices. '+task:task,lessons:items.map(x=>({...x,notes:x.approved?x.notes:'',source:''}))});
      if(r.question)throw Error('Please clarify — '+r.question);
      result({app,bot,mt5,code:app?parseApp(r.text).html:r.text});
    });
  }
  function transfer(text:string){
    try{
      if(!text.trim()||text.length>8000||items.length>=300)throw Error('Choose a shorter lesson or paste the key rules in notes.');
      stop();add('Course studio',text);select('Review');warn('');
    }catch(e:any){warn(e.message)}
  }
  const initial=useRef(false);
  const chatForm=useRef<HTMLFormElement>(null);
  useEffect(()=>{
    if(tab==='Discuss'&&query&&question===query&&!initial.current){
      initial.current=true;chatForm.current?.requestSubmit();
    }
  },[]);
  return <div className="pcm">
    <div className="pcm-banner"><small>PRIME / COURSE MAP</small>
    <h3>{count} approved · {items.length-count} to review</h3>
    <progress max={items.length||1} value={count} aria-label="Lessons approved"/>
    <p>Notes stay in this browser tab. Export before closing or switching accounts. Only share material you may send to AI. Keep private data off screen.</p>
    <div className="pa-actions">{['Teach','Review','Discuss','Build'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{if(t!=='Teach'&&t!=='Discuss')watch(false);select(t);warn('')}}>{t}</button>)}</div></div>
    {live&&tab!=='Teach'&&<div className="pa-actions"><span>Screen shared · {auto?'following changes':'study paused'}</span><button onClick={stop}>Stop sharing</button></div>}
    {storageError&&<p role="alert">Tab storage unavailable. Export your map before leaving.</p>}
    {busy&&<p role="status">{busy}</p>}{error&&<p role="alert">{error}</p>}
    <div hidden={tab!=='Teach'}>
      <p>Teach a rule by sharing one window. Prime reads the first frame, then use Follow changes for ongoing study. Review the notes, approve accurate lessons and choose Build. Top and bottom edges are masked. No audio is recorded. Add spoken rules as written notes.</p>
      <video ref={video} hidden={!live} playsInline muted style={{width:'100%',maxHeight:200}}/>
      <div className="pa-actions">{live?<><button onClick={stop}>Stop sharing</button><button disabled={!!busy} onClick={()=>void capture()}>Study frame</button><button aria-pressed={auto} onClick={()=>watch(!auto)}>{auto?'Pause automatic study':'Follow changes · 2.5s'}</button></>:<button disabled={!!busy} onClick={()=>void start()}>Share screen & study</button>}</div>
      {items.length>0&&<article aria-live="polite"><small>Latest · L{items.length}</small><p>{items.at(-1)?.notes}</p></article>}
      <p>1. Add a lecture or share your screen. 2. Review and approve each rule. 3. Open Build to create editable source.</p>
      <details><summary>Course website or Drive · import transcript</summary>
      <p>Export the authorized captions or transcript as TXT, SRT or VTT. This imports the text, without audio or video.</p>
      <input type="file" accept=".txt,.srt,.vtt" disabled={!!busy} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(!f)return;void run('Importing transcript…',async()=>{
      if(f.size>2400000)throw Error('Split into smaller transcripts of up to 2.4 MB.');
      const raw=(await f.text()).trim();if(!raw)throw Error('Empty transcript.');
      const chunks=[];let pos=0;while(pos<raw.length){let n=Math.min(raw.length,pos+7800);if(n<raw.length){const line=raw.lastIndexOf('\n',n);if(line>pos+3900)n=line+1}
      chunks.push({source:f.name.slice(0,100)+' · '+(chunks.length+1),notes:raw.slice(pos,n),approved:false});pos=n}
      change(parseLessons([...items,...chunks]));result(null);select('Review')
      })}}/></details>
      <label>Lecture length in minutes · optional<input type="number" min="0" max="720" step="1" value={minutes||''} disabled={!!busy} onChange={e=>duration(Number(e.target.value))} placeholder="360 for six hours"/></label>
      <small>For a long public video, enter its length. Prime requests 20-minute sections and saves each draft in this tab. Reuse the same link and length to resume. Check coverage against the recording before approval.</small>
      {busy.startsWith('Studying section')&&<button type="button" onClick={()=>{pause.current=true;setBusy('Pausing after this section…')}}>Pause after section</button>}
      <label>Public YouTube lessons<textarea rows={2} disabled={!!busy} value={url} onChange={e=>{link(e.target.value);allow(false)}} placeholder="One public video URL per line, up to 10"/></label>
      <label><input type="checkbox" checked={rights} onChange={e=>allow(e.target.checked)}/> I have permission to analyze this video.</label>
      <div className="pa-actions"><button disabled={!rights||!url.trim()||!!busy} onClick={()=>run('Studying the video…',async()=>{
        const videos=url.trim().split(/\s+/);
        if(videos.length>10||videos.length+items.length>300||videos.some(v=>!youtubeId(v)))throw Error('Use up to 10 public video links. For a private course or playlist use authorized lesson transcripts.');
        if(minutes){
          if(!Number.isInteger(minutes)||minutes<1||minutes>720||videos.length!==1)throw Error('Choose one video and enter 1–720 minutes.');
          const id=youtubeId(videos[0]),length=minutes*60;
          const sections=Array.from({length:Math.ceil(minutes/20)},(_,i)=>{
            const start=i*1200,end=Math.min(length,start+1200);
            return {start,end,label:'YouTube '+id+' · '+start/60+'–'+end/60+' min'};
          }).filter(c=>!items.some(x=>x.source===c.label&&x.notes.trim()));
          if(sections.length+items.length>300)throw Error('Export your notes and start a fresh map before continuing.');
          pause.current=false;
          for(const {start,end,label} of sections){
            if(!active.current||pause.current)return;
            setBusy('Studying section '+(start/1200+1)+' of '+Math.ceil(minutes/20)+'…');
            const r=await request({mode:'study',url:videos[0],rights,segment:{start,end},question:'Analyze only seconds '+start+' to '+end+'. Check spoken and visual steps. Provide timestamped evidence, conditions, exceptions and gaps in under 1000 characters. If the segment cannot be accessed return UNAVAILABLE.'});
            if(!active.current)return;
            add(label,r.text);
          }
          link('');allow(false);select('Review');return;
        }
        for(const [i,videoUrl] of videos.entries()){
          if(!active.current)return;
          setBusy('Studying video '+(i+1)+' of '+videos.length+'…');
          const r=await request({mode:'study',url:videoUrl,rights,question:'Study this whole lesson, including demonstrations. Include evidence from beginning, middle and end with timestamps. Identify skipped or unclear steps.'});
          if(!active.current)return;
          add(r.source||videoUrl.split('&')[0].slice(0,180),r.text);link(videos.slice(i+1).join('\n'));
        }
        allow(false)
      })}>Study videos</button></div>
      {storage!=='prime-lessons-v1:guest'&&<div className="pa-actions"><button disabled={!!busy||!!notes} onClick={()=>run('Reading the current chat…',async()=>{
        const {liveSession}=await import('../../utils/liveSession');
        const {userId,lines}=liveSession.snap;
        if(!userId||userId!==getStoredUser()?.id)throw Error('Open a member chat first.');
        const transcript=lines.filter(x=>x.who!=='tool').map(x=>x.who+' — '+x.text).join('\n');
        if(!transcript)throw Error('This conversation has no transcript yet.');
        if(transcript.length>24000)throw Error('Copy a shorter section of the conversation into notes.');
        write(transcript);
      })}>Copy current call or chat into notes</button></div>}
      <label>Lesson notes or transcript<textarea rows={4} maxLength={24000} disabled={!!busy} value={notes} onChange={e=>write(e.target.value)} placeholder="Include the exact settings, triggers and exceptions."/></label>
      <div className="pa-actions"><button disabled={!notes.trim()||!!busy} onClick={()=>run('Adding…',async()=>{add('Teacher',notes);write('')})}>Keep verbatim</button>
      <button disabled={!notes.trim()||!!busy} onClick={()=>run('Extracting rules…',async()=>{const r=await request({mode:'study',question:notes});add('Transcript summary',r.text);write('')})}>Extract rules</button></div>
    </div>
    {storage!=='prime-lessons-v1:guest'&&tab==='Teach'&&!live&&<React.Suspense fallback={<p>Opening tools…</p>}><Voice onMap={transfer}/><Docs onMap={transfer}/></React.Suspense>}
    {tab==='Review'&&<>
      <h3>What I’ve learned so far</h3><p>Check the evidence and correct each lesson before approval. Any edit resets approval.</p>
      <div className="pa-actions"><button disabled={!items.length} onClick={()=>download('course.json',JSON.stringify(items,null,2))}>Export map</button>
      <label>Append map<input type="file" accept=".json" disabled={!!busy} onChange={e=>{const file=e.target.files?.[0];if(file)void run('Reading…',async()=>{
        if(file.size>10000000)throw Error('File too large.');
        const incoming=parseLessons(JSON.parse(await file.text()));
        change(parseLessons([...items,...incoming.map(x=>({source:x.source,notes:x.notes,approved:false}))]));result(null)
      });e.target.value=''}}/></label></div>
      {!items.length&&<p>No lessons yet. Use Teach to add a screen, video or written rule.</p>}
      <div className="pa-actions">{items.map((x,i)=><button key={i} title={x.notes.slice(0,70)} aria-pressed={x.approved} onClick={()=>document.getElementById('pcm-'+i)?.scrollIntoView({block:'center'})}>{x.approved?'✓ ':''}L{i+1}</button>)}</div>
      {items.map((x,i)=><article id={'pcm-'+i} key={i} data-approved={x.approved}><small>L{i+1} · {x.source}</small>
        <textarea aria-label={'Lesson '+(i+1)} rows={Math.min(14,Math.ceil(x.notes.length/55)+2)} value={x.notes} maxLength={8000} disabled={!!busy} onChange={e=>edit(i,{notes:e.target.value,approved:false})}/>
        <div className="pa-actions"><button aria-pressed={x.approved} disabled={!!busy||!x.notes.trim()} onClick={()=>edit(i,{approved:!x.approved})}>{x.approved?'✓ Approved':'Approve lesson'}</button></div>
      </article>)}
    </>}
    {tab==='Discuss'&&<>
      <p>Discuss a project or ask about your notes. The latest six exchanges (up to 8,000 characters) and the latest 12,000 characters of notes provide context.</p>
      {discussion.map((x,i)=><article key={i}><small>{i%2?'Prime':'You'}</small><p>{x}</p></article>)}
      <form ref={chatForm} onSubmit={e=>{e.preventDefault();if(/what (have you|did you) learn/i.test(question)){select('Review');ask('');return}
        void run('Thinking…',async()=>{
          const context=items.map((x,i)=>'L'+(i+1)+(x.approved?' approved ':' draft ')+x.notes).join('\n').slice(-12000);
          const r=await request({mode:'ask',question:'Notes\n'+context+'\nDiscussion\n'+discussion.slice(-12).join('\n').slice(-8000)+'\nQuestion\n'+question});
          reply(old=>[...old,question,r.text]);ask('');
        })}}>
        <textarea aria-label="Discuss a task" value={question} maxLength={2000} disabled={!!busy} onChange={e=>ask(e.target.value)}/>
        <div className="pa-actions"><button disabled={!question.trim()||!!busy}>Ask Prime</button></div>
      </form>
    </>}
    {tab==='Build'&&<>
      <p>Only approved lessons are used. Check every reference and test output independently before use. Pine drafts are uncompiled and never place orders.</p>
      <label>Build goal<textarea value={task} disabled={!!busy} maxLength={1600} onChange={e=>{assign(e.target.value);result(null)}} placeholder="Turn the approved rules into an overlay"/></label>
      <div className="pa-actions"><button disabled={!count||!!busy} onClick={()=>build(false)}>Indicator Builder · Pine</button><button disabled={!count||!!busy} onClick={()=>build(true)}>Website Builder</button>
      <button disabled={!count||!!busy} onClick={()=>build(true,false,true)}>Visualize lessons</button>
      <button disabled={!count||!!busy} onClick={()=>build(false,true)}>Backtest bot · Pine</button>
      <button disabled={!count||!!busy} onClick={()=>build(false,true,false,true)}>Bot Builder · MT5 Tester</button>
      <button disabled={!count||!!busy} onClick={()=>film(!movie)}>Lesson video</button></div>
      {movie&&count>0&&<React.Suspense fallback={<p>Opening…</p>}><Movie title={items.filter(x=>x.approved).map(x=>x.notes).join('\n').slice(0,3000)}/></React.Suspense>}
      {draft&&<><h3>Review draft</h3>
        {draft.app&&<iframe title="Course app preview" sandbox={previewSandbox} referrerPolicy="no-referrer" srcDoc={previewDocument(draft.code)} style={{width:'100%',height:370,background:'#fff'}}/>}
        {items.map((x,i)=>x.approved&&<details key={i}><summary>L{i+1} · {x.notes.slice(0,50)}</summary><p>{x.notes}</p><pre>{draft.code.split('\n').filter(l=>l.includes('[L'+(i+1)+']')).join('\n')}</pre></details>)}
        {draft.mt5&&<p>Uncompiled MQL5 for Strategy Tester. Review and compile in MetaEditor. Do not attach to a live account.</p>}
        <textarea onChange={e=>result({...draft,code:e.target.value})} rows={12} aria-label="Generated source" value={draft.code}/><div className="pa-actions"><button onClick={()=>download(draft.mt5?'lesson.mq5':draft.app?'course.html':draft.bot?'strategy.pine':'indicator.pine',draft.code)}>Download draft</button><button onClick={async()=>{try{await navigator.clipboard.writeText(draft.code);warn('Source copied.')}catch{warn('Select the source and copy manually.')}}}>Copy code</button>
        {!draft.app&&!draft.bot&&storage!=='prime-lessons-v1:guest'&&<button onClick={()=>run('Opening chart…',async()=>{
          const {pineLib,setDraft}=await import('../pine/pineLibrary');
          if(!pineLib.get().isAdmin)throw Error('Private Pine drafts on this chart require editor privileges. Download for TradingView instead.');
          let accepted=false;
          window.dispatchEvent(new CustomEvent('ppfx-open-tab',{detail:{tab:'PRO_TRADING',result:(v:boolean)=>{accepted=v}}}));
          if(!accepted)throw Error('Premium Trading is unavailable.');
          setDraft(draft.code,'Prime lesson indicator');
        })}>Preview on Premium · editor access</button>}</div></>}
    </>}
  </div>
}
