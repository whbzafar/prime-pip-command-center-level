import {InkTools} from './LessonInk'
import type {Pen} from '../../utils/lessonInk'
import LiveLayout,{landscape} from './LiveLayout';
import {agentApi} from '../../utils/agentCloud';

import React,{useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Check,Code2,Download,History,Lightbulb,LoaderCircle,Maximize2,Monitor,Play,Sparkles,Upload} from 'lucide-react';
import {getStoredUser} from '../../utils/authClient';
import {chooseFormat,formats,ideas,simpleEdit,template,type Format} from '../../utils/projectTemplates';
import {parseApp,checkFile,customProject,historyFor,previewDocument,previewSandbox,saveFile,videoNotes,type ProjectFile,type SavedFile} from '../../utils/projectFiles';
import type {StudioRequest} from '../../utils/primeIntent';
import {youtubeId} from '../../utils/primeVideo';

const localLabel='Local starting point. Use Build with AI to implement your full brief.';
const defaults={Website:'Build a website for a creative studio called “Studio North”',Game:'Build a space arcade game called “Orbit Run”',Planner:'Create a task board called “Launch board”'};
const Movie=React.lazy(()=>import('./PrimeMotion'));
export default function PrimeProjects({request,guest=false}:{request:StudioRequest;guest?:boolean}){
  const [movie,setMovie]=useState(/\b(video|movie|reel|trailer)\b/i.test(request.query||'')&&!request.source);
  const [brief,setBrief]=useState(request.query||'');
  const [url,setUrl]=useState(request.source||'');
  const [notes,setNotes]=useState('');
  const [pen,choose]=useState<Pen|null>(null)
  const [file,setFile]=useState<ProjectFile|null>(null);
  const [code,setCode]=useState('');
  const [busy,setBusy]=useState('');
  const [msg,tell]=useState('');
  const [error,fail]=useState('');
  const [mode,view]=useState<'Preview'|'Live'|'Code'|'Versions'|'Ideas'>(request.mode==='ideas'?'Ideas':request.mode==='library'?'Versions':'Preview');
  const [versions,setVersions]=useState<SavedFile[]>([]);
  const [wide,full]=useState(false);
  const [revision,bump]=useState(0);
  const [workingOnRevision,setRevision]=useState(request.mode==='edit');
  const input=useRef<HTMLInputElement>(null);
  const user=useRef(guest?'':getStoredUser()?.id||'');
  const epoch=useRef(0);
  const usable=(job:number)=>epoch.current===job&&(guest||user.current===getStoredUser()?.id);
  const dirty=!!file&&file.html!==code;
  const show=(next:ProjectFile)=>{
    checkFile(next.html);
    setFile(next);setCode(next.html);view('Preview');bump(x=>x+1);fail('');
  };
  async function keep(next:ProjectFile){
    if(guest){setVersions(v=>[{...next,id:crypto.randomUUID(),user:'guest',at:Date.now()},...v].slice(0,40));return;}
    if(!user.current)return;
    try{
      const saved=await saveFile(user.current,next);
      setVersions(v=>[saved,...v].slice(0,40));
    }catch{fail('Could not save locally. Download the project to keep it.');}
  }
  async function build(task:string,base:ProjectFile|null=null,job=++epoch.current){
    if(!task.trim()||dirty||busy)return;
    if(!url&&!base&&/\b(video|movie|reel|trailer)\b/i.test(task)){setMovie(true);return}
    if(/\b(?:wipe|erase|delete|destroy|uninstall|admin(?:istrator)?|passwords?|access tokens?)\b/i.test(task)){fail('Project generation cannot operate on admin tools, credentials or destructive commands.');return;}
    setBusy('Designing the project…');fail('');tell('');
    try{
      let source=notes;
      if(url&&!source){
        if(!youtubeId(url))throw Error('Provide one public YouTube video or use the notes field.');
        setBusy('Reading the video…');
        source=await videoNotes(url,task);
        if(!usable(job))return;
        setNotes(source);
      }
      setBusy(base?'Revising a copy…':'Writing the application…');
      const next=guest?parseApp((await agentApi('/guest-project',{brief:task,html:base?.html})).text):await customProject(task,base?.html,source);
      if(!usable(job))return;
      if(base)await keep(base);
      if(!usable(job))return;
      show(next);await keep(next);tell('AI draft ready. Check it in Preview before use.');setRevision(true);setBrief('');
    }catch(e:any){if(usable(job))fail((e.message||'The AI service did not respond.')+' The local editor is still available.');}
    finally{if(usable(job))setBusy('');}
  }
  const starter=(f:Format,task:string)=>{
    const next=template(f,task||defaults[f]);
    show(next);tell(guest?"Local starter. Download to keep it.":localLabel);setRevision(false);
    return next;
  };
  useEffect(()=>{
    const job=++epoch.current;
    void (async()=>{
      const rows=guest?[]:await historyFor(user.current).catch(()=>[] as SavedFile[]);
      if(!usable(job))return;
      setVersions(rows);
      if(request.html){
        try{show({title:request.title||'Imported project',html:request.html});choose(request.pen||null);view('Live');setRevision(true);tell('Editing a copy. Save a version to keep it.');}
        catch(e:any){fail(e.message);}
      } else if(request.mode==='edit'){
        if(!rows[0]){view('Versions');tell('Open an HTML file or create a project first.');return;}
        show(rows[0]);
        const next=simpleEdit(rows[0].html,rows[0].title,brief);
        if(next.html!==rows[0].html){show(next);await keep(next);tell('Updated the last project. The previous version is still saved.');setBrief('');}
        else tell('Review the previous project, then choose Revise with AI to share this copy and apply the change.');
      }else if(request.mode==='new'&&!movie){
        const f=chooseFormat(brief);
        const start=starter(f,brief);
        if(!url&&/^(?:build|create|make|design|develop) (?:me )?(?:a |an )?(?:simple |basic |space |arcade )?(?:game|website|task board|kanban|planner)(?: (?:named|called) .*)?[.!]?$/i.test(brief)){
          await keep(start);tell('Created locally. Select Code to edit it or describe a revision.');setRevision(true);setBrief('');
        }else{
          await build(brief,null,job);
        }
      }
    })();
    return ()=>{epoch.current++;};
  },[]);
  const importFile=async(f:File)=>{
    if(f.size>500000){fail('Choose an HTML file under 500 KB.');return;}
    try{
      const next={title:f.name.replace(/\.html?$/i,''),html:await f.text()};
      show(next);tell('Opened a local copy. The original file stays untouched.');setRevision(true);
    }catch(e:any){fail(e.message);}
  };
  const commit=async()=>{
    if(!file)return;
    try{
      const next={...file,html:code};show(next);await keep(next);setRevision(true);tell('Preview updated. Download to keep a copy.');
    }catch(e:any){fail(e.message);}
  };
  const download=()=>{
    if(!file)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([previewDocument(file.html)],{type:'text/html'}));
    a.download=(file.title.replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,70)||'Prime')+'.html';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  };
  const locked=!!busy||dirty;
  if(movie)return <><div className="pa-actions"><button onClick={()=>setMovie(false)}>Back to projects</button></div><React.Suspense fallback={<p>Opening video…</p>}><Movie title={brief}/></React.Suspense></>;
  return <div className={'pc-workbench'+(wide?' pc-expanded':'')}>
    {!wide&&<div className="pc-design">
      <small className="pc-kicker">01 / DESIGN BRIEF</small><div className="pa-actions"><button disabled={!!busy} onClick={()=>setMovie(true)}>Create a video</button></div>
      <label>What should Prime build or change?<textarea rows={4} maxLength={1400} value={brief} disabled={!!busy} placeholder="A learning game with timed challenges and a score board…" onChange={e=>setBrief(e.target.value)}/></label>
      <div className="pa-actions">
        <button disabled={locked||!brief.trim()} onClick={()=>void build(brief)}><Sparkles/>Build with AI</button>
        {file&&<button disabled={locked||!brief.trim()} aria-pressed={workingOnRevision} onClick={()=>void build(brief,file)}>Revise with AI</button>}
        <button disabled={locked} onClick={()=>view('Ideas')}><Lightbulb/>Ideas</button>
        {busy&&<button onClick={()=>{epoch.current++;setBusy('');tell('Stopped waiting. Your preview is unchanged.');}}>Cancel</button>}
      </div>
      {!guest&&<details open={!!request.source||!!notes}><summary>Reference video or notes</summary>
        <label>Public YouTube video<input value={url} disabled={!!busy} onChange={e=>{setUrl(e.target.value);}} placeholder="https://youtu.be/…"/></label>
        <label>Reference notes<textarea rows={5} disabled={!!busy} value={notes} onChange={e=>setNotes(e.target.value)} maxLength={10000}/></label>
        <p>Notes take priority. Clear them to analyze a new video.</p>
      </details>}
      {guest?<p>Guest AI receives the brief and any code you choose to revise. Keep secrets out. Download before leaving Projects.</p>:<p>AI uses your brief, reference and, for revisions, current code. Keep secrets out. Local tools work without an AI request.</p>}
      <small className="pc-kicker">02 / LOCAL STARTERS</small>
      <div className="pc-templates">{formats.map((f,i)=><button key={f} disabled={locked} onClick={()=>{const next=starter(f,brief);void keep(next);}}><span>{['◒','✧','▥'][i]}</span>{f}</button>)}</div>
      <input ref={input} hidden type="file" accept=".html,.htm,text/html" onChange={e=>{const f=e.target.files?.[0];if(f)void importFile(f);e.target.value='';}}/>
      <div className="pa-actions">
        <button disabled={locked} onClick={()=>{show(landscape);view("Live");}}>Moon & mountain</button>
        <button disabled={locked} onClick={()=>input.current?.click()}><Upload/>Open HTML</button>
        <button disabled={locked} onClick={()=>view('Versions')}><History/>Versions</button>
      </div>
      {busy&&<p role="status"><LoaderCircle className="animate-spin" size={16}/>{busy}</p>}
      {msg&&<p>{msg}</p>}
      {error&&<p role="alert">{error}</p>}
    </div>}
    <div className="pc-preview">
      <div className="pa-actions">
        <button disabled={!file||dirty} aria-pressed={mode==='Preview'} onClick={()=>view('Preview')}><Monitor/>Preview</button>
        <button disabled={!file||locked} aria-pressed={mode==="Live"} onClick={()=>{choose(null);view("Live")}}>Live edit</button>
        <InkTools disabled={locked} tool={mode==='Live'?pen:null} choose={p=>{
          if(!file)show({title:'Candle lesson',html:'<!doctype html><html><head><title>Candle lesson</title><style>body{margin:0;background-color:#101b30;background-image:linear-gradient(#ffffff10 1px, transparent 1px),linear-gradient(90deg,#ffffff10 1px,transparent 1px);background-size:32px 32px}</style></head><body></body></html>'})
          choose(p);view('Live')
        }}/>
        <button disabled={!file} aria-pressed={mode==='Code'} onClick={()=>view('Code')}><Code2/>Code</button>
        {file&&<>
          <button disabled={!!busy} onClick={()=>{if(mode==="Live"&&file){void keep(file);tell(guest?"Temporary version. Download to keep it.":"Saving a local version.");}else void commit();}}>{dirty?<><Play/>Run & save</>:<><Check/>Save version</>}</button>
          <button aria-label="Download HTML" title="Download HTML" disabled={dirty} onClick={download}><Download/></button>
          <button aria-label={wide?'Show project controls':'Expand preview'} onClick={()=>full(!wide)}><Maximize2/>{wide?'Back':''}</button>
        </>}
      </div>
      {mode==='Ideas'?<div className="pc-options"><h3>Four directions</h3><p>Choose a brief to customize. Choose Build to get started.</p>
        {ideas(brief).map(x=><button key={x.label} onClick={()=>{setBrief(x.brief);view('Preview');}}><ArrowUpRight size={17}/><b>{x.label}</b>{x.brief}</button>)}</div>:
       mode==='Versions'?<div className="pc-options"><h3>Your versions</h3><p>{guest?'Temporary versions in this view. Download to keep them.':'Most recent 40 saves on this account in this browser.'}</p>
         {!versions.length&&<p>No saved work yet. Import HTML or choose a starter.</p>}
         {versions.map(item=><button key={item.id} onClick={()=>{show(item);setRevision(true);tell('Opened a saved version. Edits are saved as new copies.');}}><ArrowUpRight size={17}/><b>{item.title}</b>{new Date(item.at).toLocaleString()}</button>)}</div>:
       mode==='Code'?<textarea aria-label="Project code" className="pc-source" spellCheck={false} disabled={!!busy} value={code} onChange={e=>setCode(e.target.value)}/>:
       mode==="Live"&&file&&!busy?<LiveLayout tool={pen} key={revision} html={file.html} change={html=>{checkFile(html);setFile({...file,html});setCode(html);fail("");}} revise={(text,now)=>{full(false);setBrief(text);if(now){void build(text,file);return}setRevision(true);tell("Review your instruction, then choose Revise with AI.");}}/>:
       file?<iframe title="Project preview" key={revision} sandbox={previewSandbox} referrerPolicy="no-referrer" srcDoc={previewDocument(file.html)}/>:
       <div className="pc-blank"><div>✧</div><h3>From an idea to a working preview</h3><p>Describe your project, import a file or try a starter.</p></div>}
       {wide&&error&&<p role="alert">{error}</p>}
    </div>
  </div>;
}
