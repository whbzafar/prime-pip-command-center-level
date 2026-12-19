import {LectureSource} from './LectureSource'
import {colourPattern} from '../../utils/lessonExample'
import {LessonChart} from './LessonChart'
import {InkLayer,InkTools} from './LessonInk'
import {replayDiagram,describeInk,paintInk,type Mark,type Pen} from '../../utils/lessonInk'
import {ExternalImplementation} from './ExternalImplementation';
import {changedFrame,followFrames} from '../../utils/lessonWatch';
import {youtubeId} from '../../utils/primeVideo';
import React,{useEffect,useRef,useState} from 'react';
import {agentApi} from '../../utils/agentCloud';
import {getStoredUser,hasFullAccess} from '../../utils/authClient';
import {checkDraft,approvedRules,parseLessons,type Lesson} from '../../utils/courseMap';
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
  try{return parseLessons(JSON.parse(sessionStorage.getItem(key)||localStorage.getItem(key)||'[]'))}catch{return []}
}
export function CourseMap({lecture=false,guest=false,source='',query='',guestChat=''}:{lecture?:boolean;guest?:boolean;guestChat?:string;source?:string;query?:string}){
  const key=(lecture?'prime-lectures-v1:':'prime-lessons-v1:')+(guest?'guest':getStoredUser()?.id||'visitor');
  return <Notebook lecture={lecture} guestChat={guestChat} key={key} storage={key} source={source} query={query}/>;
}
function Notebook({lecture,storage,source,query,guestChat}:{lecture:boolean;guestChat:string;key?:string;storage:string;source:string;query:string}){
  const [items,change]=useState(()=>load(storage)),[tab,select]=useState(lecture?'Teach':query==='recap'?'Review':query&&!source&&!/screen|teach|course map/i.test(query)?(/build|create|make/i.test(query)?'Build':'Discuss'):'Teach');
  const [notes,write]=useState(''),[url,link]=useState(source),[rights,allow]=useState(false);
  const [minutes,duration]=useState(0);
  const pause=useRef(false);
  const [task,assign]=useState(/build|create|make/i.test(query)?query.replace(source,''):'');
  const [question,ask]=useState(query==='recap'?'':query),[discussion,reply]=useState<string[]>([]);
  const [busy,setBusy]=useState(''),[error,warn]=useState(''),[storageError,storageWarn]=useState(false);
  const [movie,film]=useState(false);
  const [draft,result]=useState<{code:string;app:boolean;bot:boolean;mt5:boolean}|null>(null);
  const [feedback,report]=useState<{kind:string;text:string;line?:number|null}|null>(null)
  const [applied,track]=useState('')
  useEffect(()=>{
    if(!applied||draft?.code!==applied){report(null);return}
    let stop:(()=>void)|undefined,closed=false
    void import('../pine/pineLibrary').then(({pineLib,indicatorStatus,DRAFT_ID})=>{
      if(closed)return
      const update=()=>report(pineLib.get().draft?.source===applied?indicatorStatus(DRAFT_ID):null)
      stop=pineLib.subscribe(update);update()
    })
    return ()=>{closed=true;stop?.()}
  },[applied,draft?.code])
  const [fix,correct]=useState(''),[previous,restore]=useState<typeof draft>(null)
  const [remember,rememberOn]=useState(()=>{try{return !storage.endsWith(':guest')&&!!localStorage.getItem(storage)}catch{return false}})
  const [marks,ink]=useState<Mark[]>([]),[pen,choose]=useState<Pen|null>(null)
  const [focus,point]=useState<{x:number;y:number}|null>(null)
  const [listening,listen]=useState(false),[language,lang]=useState('en-US')
  const mic=useRef<any>(null), narration=useRef('')
  const [spoken,transcript]=useState('')
  function silence(){
    const m=mic.current;mic.current=null
    if(m){m.onend=m.onresult=m.onerror=null;m.abort()}
    listen(false)
  }
  function dictate(){
    if(mic.current){silence();return}
    const Voice=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
    if(!Voice){warn('Voice recognition unavailable here. Type the explanation below.');return}
    try{
      const m=mic.current=new Voice()
      m.lang=language;m.continuous=true
      m.onresult=(event:any)=>{
        for(let i=event.resultIndex;i<event.results.length;i++){
          if(!event.results[i].isFinal)continue
          narration.current=(narration.current+' '+event.results[i][0].transcript).trim()
          transcript(narration.current)
        }
        if(narration.current.length>6000){silence();warn('Save your explanation before continuing.')}
      }
      m.onend=()=>{mic.current=null;listen(false)}
      m.onerror=()=>warn('Voice paused. Check microphone access or type your explanation.')
      m.start();listen(true)
    }catch{silence();warn('Microphone unavailable.')}
  }
  const [live,share]=useState(false),[auto,watch]=useState(false);
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),active=useRef(false);
  const last=useRef<Uint8ClampedArray|null>(null),pending=useRef(false);
  const count=items.filter(x=>x.approved).length;
  useEffect(()=>{try{const json=JSON.stringify(items);sessionStorage.setItem(storage,json);if(remember)localStorage.setItem(storage,json);else localStorage.removeItem(storage);storageWarn(false)}catch{storageWarn(true)}},[items,storage,remember]);
  function stop(){
    silence();point(null);ink([]);choose(null)
    stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
    if(video.current)video.current.srcObject=null;
    lastDiagram.current="";last.current=null;share(false);watch(false);
  }
  useEffect(()=>{active.current=true;return ()=>{active.current=false;stop()}},[]);
  function add(source:string,text:string,diagram?:Mark[]){
    if(!text.trim()||text.length>8000||items.length>=300)throw Error('Use up to 8,000 characters per note and 300 lessons per map.');
    change(old=>[...old,{source,notes:text.trim(),approved:false,diagram}]);
  }
  async function run(label:string,fn:()=>Promise<void>){
    if(pending.current)return;
    pending.current=true;setBusy(label);warn('');
    try{await fn()}catch(e:any){warn(e.message||'Please retry.');watch(false)}
    finally{pending.current=false;setBusy('')}
  }
  const request=(body:any)=>agentApi('/course-bench',body);
  const reads=useRef<number[]>([])
  function available(){
    reads.current=reads.current.filter(t=>Date.now()-t<60000)
    return reads.current.length<14
  }
  const lastRead=useRef(0),lastDiagram=useRef('')
  async function capture(force=true,explicit=false){
    const v=video.current,s=stream.current;
    if(!s||!v?.videoWidth||pending.current||items.length>=300)return false;
    const diagramKey=JSON.stringify([marks,focus])
    if((!force||explicit)&&!available())return false
    if(!force&&Date.now()-lastRead.current<(reads.current.length>=8?6000:1100))return false
    if(explicit&&lastDiagram.current===diagramKey)return false
    const thumb=document.createElement('canvas');thumb.width=192;thumb.height=108
    const small=thumb.getContext('2d',{willReadFrequently:true})!
    small.drawImage(v,0,0,192,108)
    small.clearRect(0,0,192,10);small.clearRect(0,101,192,7)
    const sample=small.getImageData(0,0,192,108).data
    const explanation=narration.current.slice(0,6000)
    if(!force&&diagramKey===lastDiagram.current&&!explanation&&!changedFrame(last.current,sample))return false
    const instruction=describeInk(marks)+(focus?' Yellow focus x,y (thousandths from top left): '+Math.round(focus.x*1000)+','+Math.round(focus.y*1000):'')
    const scale=Math.min(1,1440/v.videoWidth,1080/v.videoHeight)
    const canvas=document.createElement('canvas');canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(v,0,0,canvas.width,canvas.height);
    ctx.fillStyle='#080c16';ctx.fillRect(0,0,canvas.width,canvas.height*.09);ctx.fillRect(0,canvas.height*.94,canvas.width,canvas.height*.06);
    if(focus){
      ctx.strokeStyle='#ffcd33';ctx.lineWidth=3;ctx.beginPath()
      ctx.arc(focus.x*canvas.width,focus.y*canvas.height,22,0,Math.PI*2);ctx.stroke()
    }
    paintInk(ctx,marks)
    let image=canvas.toDataURL('image/jpeg',.82)
    if(image.length>1450000)image=canvas.toDataURL('image/jpeg',.6)
    const recall=items.map((x,i)=>x.approved?'L'+(i+1)+' '+x.notes:'').filter(Boolean)
    const context=Array.from(new Set([...recall.slice(-4),...Array.from({length:Math.min(4,recall.length)},(_,i)=>recall[((items.length*3)+i)%recall.length])])).map(x=>x.slice(0,500)).join('\n')
    lastRead.current=Date.now();reads.current.push(lastRead.current);lastDiagram.current=diagramKey
    await run('Reading the shared frame…',async()=>{
      const r=await request({mode:'study',image,question:instruction+' Separate teacher overlays from underlying chart data. Follow the stated example exactly. Teacher explanation: '+explanation+'\nApproved context: '+context+'\n'+(focus?'Focus on the marked yellow ring. ':'')+'Describe the visible drawing or chart step, direction, exact levels, timeframes, sequence and exceptions. Distinguish teacher statements from observations. Flag conflicting rules or missing information.  Do not infer hidden settings. Explain what changed relative to these prior observations, which are context only: '+items.slice(-2).map(x=>x.notes).join(' ').slice(-1500)});
      if(stream.current===s){const notes=[explanation?'Teacher: '+explanation:'',instruction,'Observations: '+r.text].filter(Boolean).join('\n')
        const source='Screen · '+new Date().toLocaleTimeString()
        if(notes.length>8000&&items.length>=299)throw Error('Export this course before adding more lessons.')
        add(source,notes.slice(0,8000),marks.length?marks:undefined)
        if(notes.length>8000)add(source+' (continued)',notes.slice(8000))
        last.current=sample;if(explanation&&narration.current.startsWith(explanation)){narration.current=narration.current.slice(explanation.length).trim();transcript(narration.current)}}
    });
    return true;
  }
  const latestCapture=useRef(capture);latestCapture.current=capture;
  // Explicit annotation changes take priority over ambient sampling. Coalesce rapid edits.
  useEffect(()=>{
    if(!live||!auto||(!marks.length&&!focus&&!lastDiagram.current))return
    let timer:ReturnType<typeof setTimeout>
    function submit(){
      if(pending.current||!available()||Date.now()-lastRead.current<700){timer=setTimeout(submit,150);return}
      void latestCapture.current(true,true)
    }
    timer=setTimeout(submit,450)
    return ()=>clearTimeout(timer)
  },[marks,focus,auto,live])
  async function start(){
    warn('');
    try{
      if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Screen sharing requires a supported desktop browser. Use lesson notes here.');
      const s=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
      if(!active.current||!video.current||stream.current){s.getTracks().forEach(t=>t.stop());return}
      stream.current=s;share(true);watch(true);s.getVideoTracks()[0].onended=()=>{if(stream.current===s)stop()};
      video.current.srcObject=s;await video.current.play();
      if(stream.current===s){if(video.current.videoWidth)void capture();else video.current.onloadeddata=()=>{if(stream.current===s)void capture()}}
    }catch(e:any){stop();warn(e.message)}
  }
  useEffect(()=>{
    if(!auto||!live)return;
    return followFrames(()=>latestCapture.current(false),Date.now,1100);
  },[auto,live]);
  function edit(i:number,patch:Partial<Lesson>){
    restore(null);result(null);change(old=>old.map((x,j)=>j===i?{...x,...patch}:x));
  }
  function projectBrief(kind:string){
    if(!kind)return ''
    const goal=kind==='AI agent'?'Build an offline rule-based chat assistant with matching, evidence references and follow-up questions. No external actions.':
      kind==='game'?'Build a playable learning game with controls, scoring, feedback and restart.':
      kind==='application'?'Build a usable interactive study app with a walkthrough and self-checks.':
      'Build a responsive teaching website with an interactive step-by-step walkthrough and original inline SVG illustrations.'
    return goal+' Cover the verified material. Keep unrelated open questions as a clearly labeled list rather than guessing. Only ask for details essential to the requested deliverable. Use accessible controls, polished typography and touch input. '
  }
  function build(app:boolean,bot=false,visual=false,mt5=false,revision=false,kind=''){
    void run('Checking approved lessons and drafting…',async()=>{
      approvedRules(items);
      const correction=revision&&draft?'Revise this draft to fix the following issue. Keep the approved rules and citations. Ask for clarification if they conflict.\n'+fix+'\nPrior source:\n'+draft.code+'\nOriginal goal:\n':''
      if(correction.length+task.length>23900)throw Error('Draft too long for a revision. Shorten the source or rebuild from approved rules.')
      const r=await request({mode:mt5?'mt5':app?'app':bot?'bot':'pine',illustrate:!mt5&&!app&&!bot,question:visual?'Visualize these approved rules as an interactive step-by-step SVG diagram with labels and a separate example for each rule. No invented prices. '+task:correction+projectBrief(kind)+task,lessons:items.map(x=>({approved:x.approved,notes:x.approved?x.notes:'',source:'',diagram:x.approved?x.diagram:undefined}))});
      if(r.question)throw Error('Please clarify — '+r.question);
      restore(draft);correct('')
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
    <div className="pcm-banner"><small>PRIME / {lecture?'VIDEO LAB':'COURSE MAP'}</small>
    <h3>{count} approved · {items.length-count} to review</h3>
    <progress max={items.length||1} value={count} aria-label="Lessons approved"/>
    <p>Notes stay in this tab unless you enable local memory. Only share material you may send to AI. Keep private data off screen.</p>
    {!storage.endsWith(':guest')&&<label><input type="checkbox" checked={remember} onChange={e=>rememberOn(e.target.checked)}/> Remember lesson notes on this device across sessions. Use only on a private device. Turn off to remove the persistent copy.</label>}
    <div className="pa-actions">{['Teach','Review','Discuss','Build'].map(t=><button key={t} disabled={lecture&&!!busy} aria-pressed={tab===t} onClick={()=>{if(t!=='Teach'){watch(false);silence()}select(t);warn('')}}>{lecture&&t==='Teach'?'Analyze':t}</button>)}</div></div>
    {live&&tab!=='Teach'&&<div className="pa-actions"><span>Screen shared · {auto?'following changes':'study paused'}</span><button onClick={stop}>Stop sharing</button></div>}
    {storageError&&<p role="alert">Tab storage unavailable. Export your map before leaving.</p>}
    {busy&&<p role="status">{busy}</p>}{error&&<p role="alert">{error}</p>}
    {lecture&&tab==='Teach'&&<LectureSource source={source} busy={!!busy} used={items.map(x=>x.source)} run={run} add={add} review={()=>select('Review')}/>}
    {!lecture&&<div hidden={tab!=='Teach'}>
      <p>Share one window to send changed frames to AI as often as every 1.1 seconds (14 automatic reads per minute). Top and bottom edges are masked. Tap to focus, or select Pencil or a candle and drag. Marks stay fixed on the screen. Clear them before moving the chart. Voice uses browser recognition and sends text with the next frame. Review before approving.</p>
      <div hidden={!live} style={{position:'relative',maxWidth:460,margin:'auto',width:'100%'}}>
        <video ref={video} playsInline muted style={{display:'block',width:'100%',height:'auto',cursor:'crosshair'}} onClick={e=>{
          const b=e.currentTarget.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
          if(y<.09||y>.94){warn('That edge is masked. Move the example toward the center.');return}
          point({x,y});last.current=null
        }}/>
        {live&&<InkLayer key={pen||'focus'} marks={marks} tool={pen} add={m=>{if(marks.length<40)ink(a=>[...a,m]);else warn('Undo or clear marks before adding more.')}}/>}
        {focus&&<span style={{position:'absolute',pointerEvents:'none',left:focus.x*100+'%',top:focus.y*100+'%',transform:'translate(-50%,-50%)',width:20,height:20,border:'2px solid gold',borderRadius:'50%'}}/>}
      </div>
      {live&&<div className="pa-actions">
        <InkTools tool={pen} disabled={marks.length>=40&&pen===null} choose={choose} undo={marks.length?()=>ink(a=>a.slice(0,-1)):undefined}/>
        <button onClick={()=>{ink([]);choose(null);point(null);last.current=null}}>Clear marks</button>
        <button onClick={()=>{point(null);last.current=null}}>Clear focus</button>
        <select aria-label="Dictation language" disabled={listening} value={language} onChange={e=>lang(e.target.value)}>{['en-US','en-PK','ur-PK','hi-IN','pa-IN'].map(l=><option key={l}>{l}</option>)}</select>
        <button aria-pressed={listening} onClick={dictate}>{listening?'Stop microphone':'Explain by voice'}</button>
      </div>}
      {(live||spoken)&&<><textarea rows={3} value={spoken} maxLength={8000} placeholder="Explain this chart step…" onChange={e=>{narration.current=e.target.value;transcript(e.target.value)}}/>
      <button disabled={!!busy||!spoken.trim()} onClick={()=>void run('Saving…',async()=>{add('Teacher explanation',spoken);narration.current='';transcript('')})}>Save explanation separately</button></>}
      <div className="pa-actions">{live?<><button onClick={stop}>Stop sharing</button><button disabled={!!busy} onClick={()=>void capture()}>Study frame</button><button aria-pressed={auto} onClick={()=>watch(!auto)}>{auto?'Pause automatic study':'Follow changes'}</button></>:<button disabled={!!busy} onClick={()=>void start()}>Share screen & study</button>}</div>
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
      {guestChat&&<button disabled={!!busy||!!notes} onClick={()=>{
        if(guestChat.length>24000){warn('Copy a shorter section of the conversation into notes.');return}
        write(guestChat)
      }}>Copy current call or chat into notes</button>}
      {!storage.endsWith(':guest')&&<div className="pa-actions"><button disabled={!!busy||!!notes} onClick={()=>run('Reading the current chat…',async()=>{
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
    </div>}
    {!lecture&&!storage.endsWith(':guest')&&tab==='Teach'&&!live&&<React.Suspense fallback={<p>Opening tools…</p>}><Voice onMap={transfer}/><Docs onMap={transfer}/></React.Suspense>}
    {tab==='Review'&&<>
      {lecture&&<p>Edit the transcript summary and approve the sections to use. Only approved sections go into your project.</p>}
      <h3>What I’ve learned so far</h3><p>Check the evidence and correct each lesson before approval. Any edit resets approval.</p>
      <div className="pa-actions"><button disabled={!items.length} onClick={()=>download('course.json',JSON.stringify(items,null,2))}>Export map</button>
      <label>Append map<input type="file" accept=".json" disabled={!!busy} onChange={e=>{const file=e.target.files?.[0];if(file)void run('Reading…',async()=>{
        if(file.size>10000000)throw Error('File too large.');
        const incoming=parseLessons(JSON.parse(await file.text()));
        change(parseLessons([...items,...incoming.map(x=>({source:x.source,notes:x.notes,approved:false,diagram:x.diagram}))]));result(null)
      });e.target.value=''}}/></label></div>
      {!items.length&&<p>No lessons yet. Add a recording or lesson before reviewing.</p>}
      <div className="pa-actions">{items.map((x,i)=><button key={i} title={x.notes.slice(0,70)} aria-pressed={x.approved} onClick={()=>document.getElementById('pcm-'+i)?.scrollIntoView({block:'center'})}>{x.approved?'✓ ':''}L{i+1}</button>)}</div>
      {items.map((x,i)=><article id={'pcm-'+i} key={i} data-approved={x.approved}><small>L{i+1} · {x.source}</small>
        {x.diagram?.length?<div style={{position:"relative",aspectRatio:"16/9",background:"#101b30"}}><InkLayer marks={x.diagram}/></div>:null}
        <textarea aria-label={'Lesson '+(i+1)} rows={Math.min(14,Math.ceil(x.notes.length/55)+2)} value={x.notes} maxLength={8000} disabled={!!busy} onChange={e=>edit(i,{notes:e.target.value,approved:false})}/>
        <div className="pa-actions"><button aria-pressed={x.approved} disabled={!!busy||!x.notes.trim()} onClick={()=>edit(i,{approved:!x.approved})}>{x.approved?'✓ Approved':'Approve lesson'}</button></div>
      </article>)}
    </>}
    {lecture&&tab==='Review'&&<button disabled={!count||!!busy} onClick={()=>select('Build')}>Choose what to build</button>}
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
      <div className="pa-actions"><button disabled={!count||!!busy} onClick={()=>build(false)}>Indicator Builder · Visual + Pine</button><button disabled={!count||!!busy} onClick={()=>build(true,false,false,false,false,lecture?'website':'')}>Website Builder</button>
      {lecture&&['application','game','AI agent'].map(kind=><button key={kind} disabled={!count||!!busy} onClick={()=>build(true,false,false,false,false,kind)}>{kind==='game'?'Game':kind==='AI agent'?'AI Agent':'App'} Builder</button>)}
      {items.some(x=>x.approved&&x.diagram?.length)&&<details open><summary>Exact replay · teacher drawings only</summary>
        <p>Rebuild the saved candles and pencil strokes. The original screen and market data are excluded.</p>
        <div className="pa-actions">{items.map((x,i)=>x.approved&&x.diagram?.length?<button key={i} disabled={!!busy} onClick={()=>{
          try{const code=replayDiagram(x.diagram!);restore(draft);result({app:true,code,bot:false,mt5:false});correct('');warn('')}
          catch(e:any){warn(e.message)}
        }}>Replay L{i+1}</button>:null)}</div>
      </details>}
      {items.map((x,i)=>x.approved&&x.diagram?.some(m=>m.tool!=='pencil')&&<button key={i} disabled={!!busy} onClick={()=>{
        try{
          const code=colourPattern(x,i)
          restore(draft);result({code,app:false,bot:false,mt5:false});correct('');warn('')
        }catch(e:any){warn(e.message)}
      }}>L{i+1} · Instant Pine (candle colours only)</button>)}
      <button disabled={!count||!!busy} onClick={()=>build(true,false,true)}>Visualize lessons with AI</button>
      <button disabled={!count||!!busy} onClick={()=>build(false,true)}>Trading strategy · Pine</button>
      <button disabled={!count||!!busy} onClick={()=>build(false,true,false,true)}>Bot Builder · MT5 Tester</button>
      <button disabled={!count||!!busy} onClick={()=>film(!movie)}>Lesson video</button></div>
      {movie&&count>0&&<React.Suspense fallback={<p>Opening…</p>}><Movie title={items.filter(x=>x.approved).map(x=>x.notes).join('\n').slice(0,3000)}/></React.Suspense>}
      <button disabled={!count||!!busy} onClick={()=>{restore(draft);result({app:false,bot:false,mt5:false,code:''});correct('');warn('Paste your existing Pine code in Generated source, then describe the correction.') }}>Paste Pine for correction</button>
      {draft&&<><h3>Review draft</h3>
        {!draft.app&&!draft.bot&&<LessonChart items={items} code={draft.code}/>}
        {feedback&&<article role="status">{feedback.text}{feedback.kind==='error'&&<button onClick={()=>correct(('Correct the chart error '+(feedback.line?'at line '+feedback.line:'')+' — '+feedback.text).slice(0,1600))}>Use chart error for correction</button>}</article>}
        <label>Correct the result<textarea disabled={!!busy} value={fix} maxLength={1600} onChange={e=>correct(e.target.value)} placeholder="Paste the compiler error or describe which rule is wrong…"/></label>
        <div className="pa-actions"><button disabled={!!busy||!fix.trim()} onClick={()=>build(draft.app,draft.bot,false,draft.mt5,true)}>Revise with approved rules</button>
        {previous&&<button disabled={!!busy} onClick={()=>{restore(draft);result(previous)}}>Compare previous draft</button>}</div>
        {draft.app&&!storage.endsWith(':guest')&&<button onClick={()=>window.dispatchEvent(new CustomEvent('ppfx-prime-workspace',{detail:{page:'projects',title:'Lesson preview',html:draft.code}}))}>Open copy in Live edit</button>}
        {draft.app&&<iframe title="Course app preview" sandbox={previewSandbox} referrerPolicy="no-referrer" srcDoc={previewDocument(draft.code)} style={{width:'100%',height:370,background:'#fff'}}/>}
        {items.map((x,i)=>x.approved&&<details key={i}><summary>L{i+1} · {x.notes.slice(0,50)}</summary><p>{x.notes}</p><pre>{draft.code.split('\n').filter(l=>l.includes('[L'+(i+1)+']')).join('\n')}</pre></details>)}
        {draft.mt5&&<p>Uncompiled MQL5 for Strategy Tester. Review and compile in MetaEditor. Do not attach to a live account.</p>}
        <textarea disabled={!!busy} onChange={e=>result({...draft,code:e.target.value})} rows={12} aria-label="Generated source" value={draft.code}/><div className="pa-actions"><button onClick={()=>download(draft.mt5?'lesson.mq5':draft.app?'course.html':draft.bot?'strategy.pine':'indicator.pine',draft.code)}>Download draft</button><button onClick={async()=>{try{await navigator.clipboard.writeText(draft.code);warn('Source copied.')}catch{warn('Select the source and copy manually.')}}}>Copy code</button>
        </div>
        {!draft.app&&<ExternalImplementation code={draft.code} mt5={draft.mt5} strategy={draft.bot} member={!!getStoredUser()?.id&&!storage.endsWith(':guest')} disabled={!!busy} correct={correct}/>}
        <div className="pa-actions">
        {!draft.app&&!draft.bot&&!storage.endsWith(':guest')&&<button onClick={()=>run('Opening chart…',async()=>{
          const {pineLib,setLessonDraft,loadLibrary}=await import('../pine/pineLibrary');
          const user=getStoredUser()
          if(!user?.id||!hasFullAccess(user))throw Error('An active terminal account is required.')
          checkDraft(draft.code,approvedRules(items).map(x=>x.id),true)
          await loadLibrary()
          if(getStoredUser()?.id!==user.id||pineLib.get().error)throw Error('Check your terminal session before applying.')
          let accepted=false;
          window.dispatchEvent(new CustomEvent('ppfx-open-tab',{detail:{tab:'PRO_TRADING',result:(v:boolean)=>{accepted=v}}}));
          if(!accepted)throw Error('Premium Trading is unavailable.');
          setLessonDraft(draft.code,user.id);track(draft.code);warn('Draft sent to Premium Trading. Check the chart for compilation results.');
        })}>Preview inside PrimePipFX</button>}</div></>}
    </>}
  </div>
}
