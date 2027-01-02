import {HistoryLink} from './SbtHistory'
import {LensControls,LiveLens} from './LiveLens';
import { DeviceSession } from './DeviceSession';
import {requestDevice} from '../../utils/deviceActions';
import {LanguagePicker,PrimeVisual} from './PrimeVisual'
import {prefix,language} from '../../utils/primeVisual'
import {resetToolLearning} from '../../utils/primeToolSearch'
import {SpeechSpeed} from './SpeechSpeed';
import {stopMusic} from '../../utils/primeMusic';
import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Music2 } from 'lucide-react';
import type { StudioRequest } from '../../utils/primeIntent';
import { soundtrack, tracks } from './primeAudio';
import { createPortal } from 'react-dom';
import { AudioLines, ChartNoAxesCombined, ChevronLeft, History, Info, LockKeyhole, Maximize2, Mic, MicOff, Minus, Paperclip, MonitorUp, Newspaper, Pencil, Plus, SendHorizontal, Sparkles, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import './PrimeDock.css';
import { liveSession, LIVE_VOICES, STARTERS, type Attachment, type Handlers, type Snapshot } from '../../utils/liveSession';
import { ACCEPT, MAX_FILES, readAttachment } from '../../utils/chatFiles';
import type { MainNavTab } from '../Header';
import { forPerson, mainScreen } from '../../utils/mainScreen';

/**
 * Prime Agent · REALTIME panel. The call itself lives in liveSession (app-wide), so leaving this page,
 * opening Freehand Canvas, the Journal or MT5 keeps the conversation, the microphone and the screen share running.
 */
function PineOutput({text}:{text:string}){
  const [status,setStatus]=useState('Copy Pine Script')
  const code=text.slice(text.indexOf('\n\n')+2)
  return <div><button type="button" className="prime-expand" onClick={async()=>{
    try{await navigator.clipboard.writeText(code);setStatus('Copied')}
    catch{setStatus('Select the code below and copy manually')}
  }}>{status}</button><pre dir="ltr" style={{overflow:'auto',maxHeight:360,userSelect:'text',whiteSpace:'pre'}}><code>{code}</code></pre></div>
}
export function useLiveSession(): Snapshot { const [s, setS] = useState<Snapshot>(liveSession.snap); useEffect(() => liveSession.subscribe(setS), []); return s; }

export const LiveAgent: React.FC<Handlers> = ({ onRule, onRunBacktest, onPage, onPreview }) => {
  const s = useLiveSession();
  const [typed, setTyped] = useState('');
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => liveSession.setHandlers({ onRule, onRunBacktest, onPage, onPreview }), [onRule, onRunBacktest, onPage, onPreview]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length]);


  const live = s.state === 'live', idle = s.state === 'off' || s.state === 'error';
  return (
    <div className="rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/[0.07] via-slate-950 to-cyan-500/[0.06] p-4" data-testid="live-agent">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">⚡ Realtime Agent <span className="ml-1 text-xs font-normal text-slate-400">instant voice · sees your screen · acts while it talks · stays on when you change category</span></h2>
        <LanguagePicker disabled={!idle}/><select value={s.voice} disabled={!idle} onChange={(e) => liveSession.setVoice(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm">{LIVE_VOICES.map((v) => <option key={v}>{v}</option>)}</select>
        {!idle && <LensControls s={s}/>}
        {!idle && <button onClick={() => liveSession.toggleMute()} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm">{s.muted ? '🔇 Unmute mic' : '🎙 Mute mic'}</button>}
        <button data-testid="live-toggle" onClick={() => (idle ? void liveSession.start() : liveSession.stop())} className={`rounded-xl px-5 py-2 text-sm font-black ${idle ? 'bg-gradient-to-r from-fuchsia-400 to-cyan-400 text-black' : 'bg-rose-500 text-white'}`}>
          {idle ? '🎙 Start realtime call' : s.state === 'connecting' ? 'Connecting… (tap to cancel)' : '■ End call'}
        </button>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
        <span className={`rounded-full px-3 py-1 font-bold ${live ? (s.speaking ? 'bg-cyan-400/20 text-cyan-200' : s.hearing ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/10 text-slate-200') : 'bg-white/5 text-slate-400'}`}>
          {live ? (s.speaking ? '🔊 Speaking (just talk to interrupt)' : s.hearing ? '👂 Hearing you…' : s.muted ? '🔇 Mic muted' : '● Live, listening') : s.state === 'connecting' ? '◌ Connecting…' : 'Off'}</span>
        {s.speaking && <button onClick={() => liveSession.interrupt()} className="rounded-lg border border-rose-400/50 px-2 py-0.5 text-rose-100">✋ Stop talking</button>}
        

      </div>
      {s.err && <p className="mb-2 text-sm text-rose-300">{s.err}</p>}
      {s.screen&&<LiveLens s={s}/>}
      <div className="max-h-72 min-h-[90px] space-y-1.5 overflow-y-auto rounded-xl bg-black/25 p-3 text-sm">
        {s.lines.length === 0 && <p className="text-slate-500">Press <b>Start realtime call</b> and just talk, in any language. Teach, share your canvas or MT5, move to any category — the call stays on. Try: "what do you see?", "read the market", "build this rule and show it on the chart", "send it to MT5", "put it on TradingView", "open Freehand Canvas".</p>}
        {s.lines.map((l, i) => <div key={i} dir="auto" className={l.who === 'you' ? 'text-cyan-100' : l.who === 'tool' ? 'text-xs text-emerald-300' : 'text-slate-100'}><span className="mr-1 text-[10px] uppercase tracking-wider text-slate-500">{l.who === 'you' ? 'You' : l.who === 'tool' ? 'Action' : 'Agent'}</span>{l.who==='tool'&&/^(Pine copied|Copy Pine manually):/.test(l.text)?<PineOutput text={l.text}/>:l.who!=='you'&&l.text.startsWith(prefix)?<PrimeVisual text={l.text}/>:l.text}{l.who!=='you'&&<><HistoryLink text={l.text}/><LessonLink text={l.text}/></>}</div>)}
        <div ref={bottom} />
      </div>
      {live && <div className="mt-2 flex gap-2"><input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { liveSession.sendText(typed); setTyped(''); } }} placeholder="…or type here while on the call" className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" /><button onClick={() => { liveSession.sendText(typed); setTyped(''); }} className="rounded-xl bg-cyan-500 px-3 text-sm font-bold text-black">Send</button></div>}
      <p className="mt-2 text-[11px] text-slate-500">Prime Agent realtime engine. Your voice and shared screen are only processed while the call is on. Works in Chrome or Edge; screen sharing needs a PC.</p>
    </div>
  );
};

/** Tiny safe formatter: **bold**, `code`, line breaks. */
/** Web addresses become links; nothing else in an answer is ever treated as page code. */
const linked = (t: string) => t.split(/(https?:\/\/[^\s)\]>"']+)/g).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noreferrer noopener" className="break-all underline">{/\/artifacts\/[^/]+\/file/.test(x) ? 'Download' : x.length > 60 ? `${x.slice(0, 57)}…` : x}</a> : x);
const Fmt: React.FC<{ t: string }> = ({ t }) => <>{t.split('\n').map((ln, i) => <React.Fragment key={i}>{i > 0 && <br />}{ln.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, k) => seg.startsWith('**') && seg.endsWith('**') ? <b key={k}>{seg.slice(2, -2)}</b> : seg.startsWith('`') && seg.endsWith('`') ? <code key={k} className="rounded bg-white/10 px-1">{seg.slice(1, -1)}</code> : <React.Fragment key={k}>{linked(seg)}</React.Fragment>)}</React.Fragment>)}</>;

/**
 * Floating Prime Agent on every category. Launcher → panel with the user's own conversation (saved to their
 * account only), a typing box that always works (fast chat, scales to many users), dictation, spoken replies,
 * and a one-tap realtime voice call with screen sharing.
 */
const PrimeWorkspace = React.lazy(()=>import('./PrimeWorkspace'));

function Soundscape({duck}:{duck:boolean}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [track,setTrack] = useState(-1);
  const [error,setError] = useState(false);
  const stop = () => {
    const a = audio.current;
    if(a){a.pause();URL.revokeObjectURL(a.src);audio.current=null;}
  };
  useEffect(()=>stop,[]);
  useEffect(()=>{if(audio.current) audio.current.volume=duck ? .055 : .27;},[duck]);
  const change = (i:number) => {
    stop();setTrack(i);setError(false);
    if(i<0) return;
    const a=new Audio(URL.createObjectURL(soundtrack(i)));
    audio.current=a;a.loop=true;a.volume=duck ? .055 : .27;
    void a.play().catch(()=>{if(audio.current===a){stop();setError(true);setTrack(-1);}});
  };
  return <label className="pa-sound" title="Optional ambient music"><Music2 size={13}/><select aria-label="Ambient sound" value={track} onChange={e=>change(Number(e.target.value))}>
    <option value={-1}>{error?'Audio unavailable':'Sound off'}</option>
    {tracks.map((t,i)=><option key={t} value={i}>{t}</option>)}
  </select></label>;
}

const LiveDockInner: React.FC<{ hidden?: boolean; onOpen?: () => void; role: 'owner' | 'student'; userId?: string; userName?: string; locked?: boolean; onLocked?: () => void }> = ({ hidden, onOpen, role, userId, userName, locked, onLocked }) => {
  const s = useLiveSession();
  const [open, setOpen] = useState(false);
  const [wide,expand]=useState(false);
  const [workspace,setWorkspace] = useState<StudioRequest|null>(null);
  const closeWorkspace = () => setWorkspace(null);
  useEffect(()=>{if(!workspace||locked)stopMusic();},[workspace,locked]);
  useEffect(()=>()=>stopMusic(),[userId]);
  useEffect(()=>{
    setWorkspace(null);setFiles([]);setFileErr('');
    if(locked || !userId) return;
    const show = (e:Event) => {
      const r=(e as CustomEvent<StudioRequest>).detail;
      if(!r || typeof r.page!=='string') return;
      setWorkspace(r);setOpen(true);setHistory(false);
    };
    const revealBuild=()=>{if(matchMedia('(max-width: 900px)').matches) setOpen(false);};
    window.addEventListener('ppfx-prime-workspace',show);
    window.addEventListener('ppfx-build',revealBuild);
    return ()=>{window.removeEventListener('ppfx-prime-workspace',show);window.removeEventListener('ppfx-build',revealBuild);};
  },[userId,role,locked]);
  const [typed, setTyped] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [fileErr, setFileErr] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const recognition = useRef<any>(null);
  const [dictating, setDictating] = useState(false);
  const [dictError, setDictError] = useState('');
  useEffect(() => () => {
    if (recognition.current) { recognition.current.onend = null; recognition.current.onresult = null; recognition.current.abort(); recognition.current = null; }
  }, [userId, locked, open, s.chatId]);
  useEffect(() => { setDictating(false); setDictError(''); }, [userId, locked, open, s.chatId]);
  function dictate() {
    if (dictating) { recognition.current?.stop(); return; }
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Speech) { setDictError('Dictation is unavailable in this browser. You can type or start a voice call.'); return; }
    const r = new Speech(); recognition.current = r;
    r.lang = language()==='auto'?navigator.language:language(); r.interimResults = true;
    let final = '';
    r.onresult = (e: any) => {
      const words = Array.from(e.results, (result: any) => result[0].transcript).join(' ');
      setTyped(words); if (e.results[e.results.length - 1].isFinal) final = words;
    };
    r.onerror = () => setDictError('Dictation stopped. Check microphone permission or type your message.');
    r.onend = () => { setDictating(false); if (final.trim() && !liveSession.snap.thinking && !liveSession.snap.managing) { liveSession.sendText(final.trim()); setTyped(''); } };
    try { r.start(); setDictating(true); setDictError(''); } catch { setDictError('The microphone could not start.'); }
  }
  async function pick(list: FileList | null) {
    if (!list?.length) return; setFileErr('');
    const room = MAX_FILES - files.length; const next: Attachment[] = [];
    for (const f of Array.from(list).slice(0, Math.max(0, room))) { try { next.push(await readAttachment(f)); } catch (e: any) { setFileErr(e.message); } }
    if (list.length > room) setFileErr(`You can attach up to ${MAX_FILES} files at a time.`);
    if (next.length) setFiles((x) => [...x, ...next]);
    if (picker.current) picker.current.value = '';
  }
  function submit() { if ((!typed.trim() && !files.length) || s.thinking || s.managing) return; liveSession.sendText(typed.trim(), files); setTyped(''); setFiles([]); setFileErr(''); }
  const [query,filterChats]=useState('');
  const [editing,editTitle]=useState('');
  const [draft,setDraft]=useState('');
  const [history, setHistory] = useState(false);
  const [learningNotice,setLearningNotice]=useState('')
  const [deleting, setDeleting] = useState('');
  const [speak, setSpeak] = useState(() => { try { return localStorage.getItem('ppfx_agent_speak') === '1'; } catch { return false; } });
  const scroller = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const onCall = s.state === 'live' || s.state === 'connecting';
  const busy = s.thinking || s.managing || onCall;
  useEffect(() => {
    setTyped(''); setHistory(false); setDeleting(''); setOpen(false);
    void liveSession.setUser(locked ? '' : userId || '', role, userName || '');
  }, [userId, role, locked]);
  useEffect(() => { liveSession.userName = userName || ''; }, [userName]);
  useEffect(() => { liveSession.speakReplies = speak; try { localStorage.setItem('ppfx_agent_speak', speak ? '1' : '0'); } catch { /* unavailable */ } }, [speak]);
  useEffect(() => { const f = (e: Event) => liveSession.setMemories((e as CustomEvent).detail); window.addEventListener('ppfx-memories', f); return () => window.removeEventListener('ppfx-memories', f); }, []);
  useEffect(() => { if (onCall && !hidden) setOpen(true); }, [onCall]);
  // Panel opened (or about to): fetch the voice token now so "Voice call" connects instantly. Skipped for locked users.
  useEffect(() => { if (open && !hidden && !locked) { liveSession.prewarm(role); const t = setInterval(() => liveSession.prewarm(role), 50_000); return () => clearInterval(t); } }, [open, hidden, locked, role]);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [s.lines, history, open, s.thinking]);
  function dismiss(end: boolean) {
    if (end && onCall) liveSession.stop();
    else if(s.camera||s.requestingVideo)liveSession.stopVideo();
    setOpen(false); setHistory(false); setDeleting(''); setWorkspace(null);
    requestAnimationFrame(() => launcher.current?.focus());
  }
  async function manage(action: 'new' | 'open' | 'delete', id?: string) {
    if (await liveSession.manageChat(action, id)) {
      setTyped(''); setDeleting(''); setHistory(action === 'delete');
      if (action !== 'delete') requestAnimationFrame(() => composer.current?.focus());
    }
  }
  const studio = !locked && userId && workspace && createPortal(
    <React.Suspense fallback={<div className="pa-pending" role="status">Opening Prime tools…</div>}>
      <PrimeWorkspace key={userId+JSON.stringify(workspace)} request={workspace} owner={role==='owner'} close={closeWorkspace}/>
    </React.Suspense>,document.body);
  if (hidden) return studio || null;
  if (!open || locked) return createPortal(
    <button ref={launcher} type="button" className="prime-launcher" data-testid="agent-launcher" aria-label={role === 'owner' ? 'Ask Prime Agent' : 'Ask Prime'} title={role === 'owner' ? 'Ask Prime Agent' : 'Ask Prime'} aria-expanded={false}
      onClick={() => {
        if (locked) { onLocked?.(); return; }
        setOpen(true);
      }}><Mic size={20} fill="currentColor" />{locked && <LockKeyhole size={12} className="prime-lock" />}</button>, document.body);
  const status = onCall ? (s.state === 'connecting' ? 'Connecting voice…' : s.camera ? 'Sharing camera' : s.screen ? 'Sharing your screen' : s.speaking ? 'Speaking' : s.muted ? 'Microphone muted' : 'Listening') : s.thinking ? 'Working…' : 'Your AI Market Assistant';

  return <>{studio}{createPortal(
    <section className="prime-dock" style={wide?{width:"min(720px,calc(100vw - 24px))",height:"calc(100dvh - 24px)"}:undefined} role="dialog" aria-label="Ask Prime" data-testid="live-dock" onKeyDown={e => { if (e.key === 'Escape') dismiss(false); }}>
      <PrimeControls status={status} busy={busy||dictating} history={history} onCall={onCall} toolsOpen={!!workspace}
        onNew={()=>void manage('new')} onHistory={()=>{if(s.camera||s.requestingVideo)liveSession.stopVideo();setHistory(!history);setDeleting('');if(!history)void liveSession.loadChats()}}
        dismiss={dismiss} onTools={()=>{if(s.camera||s.requestingVideo)liveSession.stopVideo();setWorkspace(workspace?null:{page:'tools'})}}
        onMusic={()=>setWorkspace({page:'music'})} duck={s.speaking||onCall||dictating||speak}/>
      {(s.err || dictError) && <p role="alert" className="prime-error">{s.err || dictError}</p>}
      {history ? <div className="prime-history">
        <div className="prime-history-title"><h3>Chat history</h3><button onClick={() => setHistory(false)}><ChevronLeft size={15}/> Back</button></div>
        {s.userId&&<details className="text-xs text-slate-300 my-2"><summary>Tool preferences</summary>
          <p>Prime learns which tools and sequences work for each task type on this device. Ranking never runs a tool by itself. These scores contain no chat or file contents.</p>
          <button type="button" className="my-2 underline" onClick={()=>setLearningNotice(resetToolLearning(s.userId)?'Preferences reset for the next request.':'Storage unavailable.')}>Reset learned preferences</button>
          <p role="status">{learningNotice}</p>
        </details>}
        {s.chats.length === 0 && <p>Your saved conversations will appear here.</p>}
        <input type="search" value={query} placeholder="Find a chat by title" aria-label="Search chat titles" onChange={e=>filterChats(e.target.value)} className="w-full rounded-lg bg-white/10 p-2 text-sm"/>
        {!!s.chats.length&&<button disabled={busy} className="my-2 text-xs text-rose-300" onClick={()=>{if(window.confirm('Clear all saved Prime chats for this account? This cannot be undone. Learned notes are kept.'))void liveSession.manageChat('clear').then(ok=>{if(ok){filterChats('');editTitle('');setHistory(false)}})}}>Clear all chats</button>}
        {s.chats.filter(c=>c.title.toLowerCase().includes(query.trim().toLowerCase())).map(c => <div className="prime-history-row" key={c.id}>
          {editing===c.id?<form className="flex w-full items-center gap-2" onSubmit={e=>{e.preventDefault();if(draft.trim())void liveSession.manageChat('rename',c.id,draft).then(ok=>{if(ok){editTitle('');filterChats('')}})}}><input autoFocus aria-label="Chat title" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)} className="min-w-0 flex-1 rounded-lg bg-white/10 p-2"/><button disabled={busy||!draft.trim()}>Save</button><button type="button" onClick={()=>editTitle('')}>Cancel</button></form>:<>
          <button className="prime-chat-title" disabled={busy} onClick={() => void manage('open', c.id)}><b>{c.title}</b><small>{new Date(c.updated).toLocaleDateString()} {c.id === s.chatId ? ' · Current' : ''}</small></button>
          <button disabled={busy} aria-label={'Rename '+c.title} onClick={()=>{setDraft(c.title);editTitle(c.id);setDeleting('')}}>Edit</button></>}
          {editing!==c.id&&(deleting === c.id ? <><button disabled={busy} onClick={() => void manage('delete', c.id)}>Delete</button><button aria-label="Cancel deletion" onClick={() => setDeleting('')}><X size={15}/></button></> :
            <button disabled={busy} title="Delete conversation" aria-label={'Delete ' + c.title} onClick={() => setDeleting(c.id)}><Trash2 size={16}/></button>)}
        </div>)}
      </div> : <>
        {s.screen&&<LiveLens s={s}/>}
        <div ref={scroller} className="prime-thread">
          <div className="prime-bubble prime-greeting">Hi! <span aria-hidden="true">👋</span><br/>How can I help you today?</div>
          {!s.lines.length&&<PrimeStarters busy={s.thinking||s.managing} ask={q=>liveSession.sendText(q)}/>}
          <div role="log" aria-live="polite" aria-relevant="additions text">{s.lines.map((l,i) => <div key={i} dir="auto" className={'prime-bubble prime-' + l.who}>{l.who==='tool'&&/^(Pine copied|Copy Pine manually):/.test(l.text)?<PineOutput text={l.text}/>:l.who!=='you'&&l.text.startsWith(prefix)?<PrimeVisual text={l.text}/>:<Fmt t={l.text}/>}{l.who!=='you'&&<><HistoryLink text={l.text}/><LessonLink text={l.text}/></>}</div>)}</div>
          {s.thinking && <div className="prime-thinking" role="status">Working…</div>}
        </div>
        <footer className="prime-foot">
          <div className="prime-controls">
            <button type="button" onClick={()=>requestDevice("connect device")}>Device</button>
            <LanguagePicker disabled={onCall||dictating}/><button disabled={dictating || s.managing || (!onCall && s.thinking)} onClick={() => onCall ? liveSession.stop() : void liveSession.start(role, userName)}>{onCall ? <Square/> : <Mic/>}{onCall ? 'End call' : 'Voice call'}</button>
            {s.state === 'live' && <><button aria-label={s.muted ? 'Unmute microphone' : 'Mute microphone'} onClick={() => liveSession.toggleMute()}>{s.muted ? <MicOff/> : <AudioLines/>}</button>
            <LensControls s={s}/></>}
            {s.speaking && <button aria-label="Interrupt reply" title="Interrupt reply" onClick={() => liveSession.interrupt()}><Square/></button>}
            {!onCall && <button disabled={s.thinking || s.managing} aria-label="Dictate a message" title="Dictate a message" aria-pressed={dictating} onClick={dictate}><AudioLines/></button>}
            <button aria-label="Read replies aloud" title="Read replies aloud" aria-pressed={speak} onClick={() => setSpeak(!speak)}>{speak ? <Volume2/> : <VolumeX/>}</button>
            {!onCall&&<button onClick={()=>setWorkspace({page:'teach'})} title="Share a screen for study"><MonitorUp/>Share screen</button>}
            <button type="button" onClick={()=>expand(!wide)} title="Expand or restore"><Maximize2/></button>
            {onOpen && <button aria-label="Open Prime Agent workspace" title="Open workspace" onClick={onOpen}><Maximize2/></button>}
          </div>
          {(files.length > 0 || fileErr) && <div className="prime-files">{files.map((f, i) => <span key={i} className="prime-file">📎 {f.name}<button type="button" aria-label={'Remove ' + f.name} onClick={() => setFiles(files.filter((_, k) => k !== i))}>×</button></span>)}{fileErr && <em role="alert">{fileErr}</em>}</div>}
          <form className="prime-composer" onSubmit={e => { e.preventDefault(); submit(); }}>
            <input ref={picker} type="file" multiple accept={ACCEPT} hidden onChange={e => void pick(e.target.files)} />
            <button type="button" className="prime-attach" aria-label="Attach an image, PDF or document" title="Attach image, PDF or document" disabled={s.thinking || s.managing || files.length >= MAX_FILES} onClick={() => picker.current?.click()}><Paperclip size={17}/></button>
            <input ref={composer} dir="auto" aria-label="Message Prime Agent"  value={typed} onChange={e => setTyped(e.target.value)} onPaste={e => { const f: File[] = Array.from(e.clipboardData.files) as File[]; if (f.length) { e.preventDefault(); const dt = new DataTransfer(); f.forEach(x => dt.items.add(x)); void pick(dt.files); } }} />
            <button aria-label="Send message" disabled={(!typed.trim() && !files.length) || s.thinking || s.managing}><SendHorizontal size={16}/></button>
          </form>
          <small className="prime-note"><Info size={11}/>Not financial advice. Trade responsibly.</small>
        </footer>
      </>}
    </section>, document.body)}</>;
};
export default LiveAgent;

export function PrimeControls({status,busy,history,onCall,toolsOpen,onNew,onHistory,dismiss,onTools,onMusic,duck}:{
  status:string;busy:boolean;history:boolean;onCall:boolean;toolsOpen:boolean;duck:boolean
  onNew:()=>void;onHistory:()=>void;dismiss:(close:boolean)=>void;onTools:()=>void;onMusic:()=>void
}){
  return <>
      <header className="prime-head">
        <span className="prime-mark"><Sparkles size={27} /></span>
        <div className="prime-heading"><strong>Ask Prime</strong><small aria-live="polite">{status}</small></div>
        <button title="New chat" aria-label="New chat" disabled={busy} onClick={onNew}><Plus /></button>
        <button title="Chat history" aria-label="Chat history" aria-pressed={history} onClick={onHistory}><History /></button>
        <button title="Minimize" aria-label="Minimize" onClick={() => dismiss(false)}><Minus /></button>
        <button title={onCall ? 'Close and end call' : 'Close'} aria-label={onCall ? 'Close and end call' : 'Close'} onClick={() => dismiss(true)}><X /></button>
      </header>
      <div className="pa-shelf">
        <button aria-expanded={toolsOpen} onClick={onTools}><SlidersHorizontal size={14}/>Tools</button>
        <button aria-label="Music player" title="Music player" onClick={onMusic}><Music2 size={15}/></button>
        <SpeechSpeed/><Soundscape duck={duck}/>
      </div>
  </>
}

export function PrimeStarters({busy,ask}:{busy:boolean;ask:(q:string)=>void}){
 const icons=[ChartNoAxesCombined,Pencil,Newspaper,Info]
 return <div className="prime-starters">{STARTERS.map((q,i)=>{
  const Icon=icons[i]
  return <button key={q} disabled={busy} onClick={()=>ask(q)}><Icon size={15}/>{q}</button>
 })}</div>
}

/** What Prime makes opens on the main screen, whatever page is open. Loaded when there is something to show. */
const MainScreen = React.lazy(() => import('./MainScreen'));
const OnMainScreen: React.FC<{ person: string; owner: boolean }> = ({ person, owner }) => {
  useEffect(() => { forPerson(person, owner); }, [person, owner]); useEffect(() => () => forPerson('', false), []);
  const on = React.useSyncExternalStore(mainScreen.subscribe, () => !!mainScreen.get(), () => false); return on ? <React.Suspense fallback={null}><MainScreen/></React.Suspense> : null;
};
export const LiveDock: React.FC<React.ComponentProps<typeof LiveDockInner>> = props => <><LiveDockInner {...props}/><OnMainScreen person={props.locked ? '' : props.userId || ''} owner={props.role === 'owner'}/>{!props.locked && props.userId && <React.Fragment key={props.userId}><DeviceSession owner={props.role==="owner"} ask={text=>{if(liveSession.snap.thinking||liveSession.snap.managing)return "Prime is busy. Try again when the current answer finishes.";liveSession.sendText(text);return "Sent to Ask Prime. Check the chat for the answer."}}/></React.Fragment>}</>;

const CourseReplay=React.lazy(()=>import('./ModelLesson'))
function LessonLink({text}:{text:string}){
 const id=text.match(/(?:^|\n)SBT Model (10|[1-9])\n/)?.[1]
 const [active,start]=React.useState(false)
 if(!id)return null
 return <div><button className="my-2 rounded-lg bg-cyan-900 px-3 py-2 text-cyan-100" onClick={()=>start(!active)}>{active?'Close':'Open'} interactive replay · Model {id}</button>
 {active&&<React.Suspense fallback="Opening lesson…"><CourseReplay key={id} number={+id}/></React.Suspense>}</div>
}
