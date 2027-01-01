import {studioRoute} from '../../utils/studioRoute'
import {speechRate} from './SpeechSpeed'
import {spokenLanguage} from '../../utils/primeVisual'
import {Volume2,VolumeX} from 'lucide-react'
import {PrimeVisual} from './PrimeVisual'
import {wantsVisual,createDiagram,languagePrompt,prefix,diagram} from '../../utils/primeVisual'
import {PrimeStarters,PrimeControls} from './LiveAgent'
import {cards,titles,warmTool} from './PrimeCatalog'
import {Mic,ArrowLeft,Maximize2,Radio,MonitorUp,Paperclip,SendHorizontal,Info} from 'lucide-react'
import {openLauncher,launchers} from '../../utils/creatorIntent';
import '../TerminalThemes.css';
import { GuestCall, guestFile, type GuestFile } from './GuestCall';
import { agentApi } from '../../utils/agentCloud';
import { youtubeId } from '../../utils/primeVideo';
import { courseCommand } from '../../utils/courseMap';

import React, { lazy, Suspense, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORY_SUMMARIES } from '../../data/categorySummaries';
import { findCategory } from '../../utils/primeGuide';
import { getStoredUser } from '../../utils/authClient';
import { makeWish } from '../../utils/makeWish';
import { creatorIntent } from '../../utils/creatorIntent';
import { startMusic, stopMusic } from '../../utils/primeMusic';
import './PrimeWorkspace.css';
import './Creator.css';
const CourseMap = lazy(() => import('./CourseMap').then((m) => ({ default: m.CourseMap })));
const Projects = lazy(() => import('./PrimeProjects'));
const Music = lazy(() => import('./PrimePlayer'));
const Car = lazy(() => import('./MotorStudio'));
const entries = Object.entries(CATEGORY_SUMMARIES).filter(
  ([id, c]) => !['ADMIN', 'EVOLUTION','PRIME_AGENT'].includes(id) && !/(admin|developer|owner)/i.test(c.roleRequired || ''),
);
const tabs = ['Chat', 'Guide', 'Lessons', 'Projects', 'Music', '3D studio', 'Launch','Video Lab'] as const;
type Tab = (typeof tabs)[number];
export default function GuestPrime() {
  const [open, show] = useState(false),
    [page, select] = useState<Tab>('Chat'),
    [query, set] = useState(''),
    [brief, assign] = useState(''),
    [answer, respond] = useState(''),
    [id, detail] = useState('');
  useEffect(() => () => stopMusic(), []);
  function go(p: Tab, b = '') {
    if(p!=='Chat')stopScreen();
    menu(false);
    list(false);
    stopMusic();
    assign(b);
    select(p);
  }
  const [tools, menu] = useState(false),
    [history, list] = useState(false),
    [wide, expand] = useState(false);
  type Conversation = { id: string; title: string; lines: string[] };
  const [saved, store] = useState<Conversation[]>(() => {
    try {
      const a = JSON.parse(sessionStorage.getItem('prime:guest:v1') || '[]');
      return Array.isArray(a)
        ? a.filter(
            (c) =>
              typeof c?.title === 'string' &&
              Array.isArray(c.lines) &&
              c.lines.every((x: unknown) => typeof x === 'string'),
          )
        : [];
    } catch {
      return [];
    }
  });
  const [active, setActiveChat] = useState(() => saved[0]?.id || crypto.randomUUID());
  const end = React.useRef<HTMLDivElement>(null);
  const [thread, chat] = useState<string[]>(() => saved[0]?.lines || []),
    [busy, wait] = useState(false);
  const [file, attach] = useState<GuestFile | null>(null),
    [reading, readFile] = useState(false);
  const [sharing, share] = useState(false);
  const screen = React.useRef<HTMLVideoElement | null>(null);
  const attempt = React.useRef(0);
  useEffect(() => {
    if (thread.length && !busy && thread.length%2===0) setSaved();
    function setSaved() {
      store((a) => [
        { id: active, title: a.find((c) => c.id === active)?.title || thread[0].slice(0, 60), lines: thread },
        ...a.filter((c) => c.id !== active),
      ]);
    }
  }, [thread, busy]);
  useEffect(() => {
    try {
      sessionStorage.setItem('prime:guest:v1', JSON.stringify(saved));
    } catch {
      respond('Tab storage full. Export or clear a conversation.');
    }
  }, [saved]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [open, page, thread, busy, history]);
  function resume(c?: Conversation) {
    if (busy || reading || calling) return;
    stopScreen();
    attach(null);
    setActiveChat(c?.id || crypto.randomUUID());
    chat(c?.lines || []);
    set('');
    detail('');
    respond('');
    list(false);
    menu(false);
    go('Chat');
  }
  function stopScreen() {
    attempt.current++;
    const video = screen.current;
    screen.current = null;
    if (video) {
      (video.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
    share(false);
  }
  useEffect(() => {
    if (!open || page !== 'Chat' || history) stopScreen();
    return () => stopScreen();
  }, [open, page, history]);
  async function startScreen() {
    if(!window.confirm('Each spoken or typed question sends an image of the shared window to AI. Keep private information off screen. Continue?'))return;
    const current = ++attempt.current;
    respond('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (attempt.current !== current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const v = document.createElement('video');
      screen.current = v;
      v.muted = true;
      v.playsInline = true;
      v.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (screen.current === v) stopScreen();
      };
      await v.play();
      if (screen.current === v) share(true);
    } catch {
      if (attempt.current === current) {
        stopScreen();
        respond('Screen sharing was cancelled or unavailable in this browser.');
      }
    }
  }
  function frame(): GuestFile {
    const video = screen.current;
    if (!video?.videoWidth || video.readyState < 2)
      throw Error('Screen unavailable. Try sharing the window again.');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1440 / video.videoWidth, 960 / video.videoHeight);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Screen capture unavailable.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.77).split(',')[1];
    if (!data || data.length > 1400000) throw Error('Choose a smaller window.');
    return { data, mimeType: 'image/jpeg', name: 'Shared screen' };
  }
  const [readAloud,readReplies]=useState(false)
  const [calling,setCalling]=useState(false)
  async function submitText(t:string){
    if(calling)return
    window.speechSynthesis?.cancel()
    const answer=await ask(t)
    if(readAloud&&answer&&window.speechSynthesis&&mounted.current){
      const line=new SpeechSynthesisUtterance(answer)
      line.lang=spokenLanguage(answer);line.rate=speechRate();window.speechSynthesis.speak(line)
    }
  }
  const mounted=React.useRef(false)
  useEffect(()=>{mounted.current=open&&!history&&page==='Chat'&&!tools
    return ()=>{mounted.current=false;if(readAloud)window.speechSynthesis?.cancel()}
  },[open,history,page,tools,readAloud])
  async function ask(t: string): Promise<string | undefined> {
    if (reading) return;
    t = t.trim().slice(0, 2400);
    if (!t) return;
    if (busy) return;
    let shared = page === 'Chat' ? file : null;
    if (!shared && sharing && page === 'Chat') {
      try {
        shared = frame();
      } catch (e: any) {
        respond(e.message);
        return;
      }
    }
    // Prime knows the whole terminal and explains every part of it. He opens parts for members with a subscription only.
    let about = '';
    if (!shared) {
      const wish = makeWish(t);
      if (wish) {
        const told = `For members with an active subscription I make a ${wish.what} like this in the background and open it on their main screen. Here I can explain the terminal, teach you and build small projects.`;
        set(''); detail(''); respond('');
        chat((old) => [...old, t, told]);
        return told;
      }
      wait(true);
      try {
        const k = await import('../../utils/terminalKnowledge');
        const person = getStoredUser();
        const target = k.openTarget(t);
        const words = k.privateLine(t, person) || (target && await k.planOpening(target, person).then((open) => open?.())) || await k.answerDirectly(t, person);
        if (words) {
          const told = words.replace(/\*\*/g, '');
          set(''); detail(''); respond('');
          chat((old) => [...old, t, told]);
          return told;
        }
        const facts = await k.terminalFacts(t, person);
        if (facts) about = k.withFacts(facts, person);
      } catch { /* not loaded: the answer comes without it */ } finally {
        wait(false);
      }
    }
    if (/\b(admin(istrator)?|owner panel|developer panel)\b/i.test(t)) {
      respond('Administrator tools are private.');
      return;
    }
    if (/\b(open|launch|enter|access)\b.*\bterminal\b/i.test(t)) {
      respond('Sign in with an active subscription to open the terminal. I can explain its features here.');
      return;
    }
    const route=!shared?studioRoute(t):null
    if(route?.page==='video'){go('Video Lab',t);return}
    if(route?.page==='car'){
      set('');detail('');respond('')
      go('3D studio',t)
      return
    }
    if (!shared && !wantsVisual(t)) {
      set('');
      detail('');
      respond('');
      if(courseCommand(t)){go('Lessons',t);return}
      const cmd = creatorIntent(t);
      if (cmd?.kind === 'private') {
        respond('Administration is unavailable here.');
        return;
      }
      if (cmd?.kind === 'play') {
        go('Music');
        void startMusic(cmd.track);
        return;
      }
      if (cmd?.kind === 'workspace') {
        if(cmd.request.page==='launch'&&cmd.request.query){
          const name=cmd.request.query as keyof typeof launchers
          if(Object.hasOwn(launchers,name)){
            respond(openLauncher(name)?'Opened '+name+' in a new tab.':'Open '+name+' here — '+launchers[name])
            return
          }
        }
        if (cmd.request.page === 'music') {
          go('Music', cmd.request.query);
          return;
        }
        if (cmd.request.page === 'projects') {
          go('Projects', t);
          return;
        }
        if (cmd.request.page === 'car') {
          go('3D studio', t);
          return;
        }
      }
      const match = about ? null : findCategory(t);
      if (match && entries.some(([k]) => k === match)) {
        detail(match);
        return;
      }
    }
    wait(true);
    set('');
    detail('');
    respond('');

    const text = shared?.mimeType.startsWith('text/');
    const question = JSON.stringify({
      language:languagePrompt(),
      dialogue: thread.slice(-10).join('\n').slice(-6000),
      question: t,
      terminal: about || undefined,
      document: text ? shared?.data : undefined,
    });
    chat((old) => [...old, shared ? t + ' · ' + shared.name : t]);
    try {
      if(wantsVisual(t)){
        const result=await createDiagram(t,question.slice(-4500),shared&&!text?{mimeType:shared.mimeType,data:shared.data}:undefined);if(shared)attach(null)
        chat(old=>[...old,result])
        return result.startsWith(prefix)?diagram(result)?.title:result
      }
      const r = await agentApi('/course-bench', {
        mode: 'ask',
        question,
        attachment: shared && !text ? { mimeType: shared.mimeType, data: shared.data } : undefined,
      });
      chat((old) => [...old, r.text]);
      if (shared) attach(null);
      return r.text;
    } catch (e: any) {
      chat((old) => [...old, e.message || 'Please retry.']);
      set(t);
    } finally {
      wait(false);
    }
  }
  const destinations:Record<typeof cards[number][0],Tab>={video:'Video Lab',projects:'Projects',launch:'Launch',music:'Music',car:'3D studio',access:'Guide'}
  function dismiss(close:boolean){
    stopScreen();stopMusic();if(close)attach(null);show(false)
  }
  const info = entries.find(([key]) => key === id)?.[1];
  return createPortal(
    !open ? (
      <button
        type="button"
        onClick={() => show(true)}
        aria-label="Ask Prime"
        className="prime-launcher" style={{zIndex:2147483600}}
      ><Mic size={20} fill="currentColor"/></button>
    ) : (
      <section className={'prime-dock prime-guest '+(page==='Projects'?'pa-projects':'')}
        role="dialog" aria-label="Ask Prime" onKeyDown={e=>{if(e.key==='Escape')dismiss(false)}}
        style={{zIndex:2147483601,...(wide||page!=='Chat'||tools?{width:'min(calc(100vw - 24px),'+(wide||page==='Projects'?'1160px':'650px')+')',height:wide?'calc(100dvh - 24px)':'min(705px,calc(100dvh - 24px))'}:{})}}>
        <PrimeControls status={busy?'Working...':sharing?'Sharing your screen':'Your AI Market Assistant'} busy={busy||reading||calling}
          history={history} onCall={calling} toolsOpen={tools} onNew={()=>resume()} onHistory={()=>{go('Chat');list(!history)}}
          dismiss={dismiss} onTools={()=>{if(!tools)stopScreen();menu(!tools);list(false)}} onMusic={()=>go('Music')} duck={busy||sharing||calling}/>
        {(tools||page!=='Chat')&&<div className="pa-actions px-3 py-2">
          <button onClick={()=>go('Chat')}><ArrowLeft size={14}/> Chat</button>
          <strong>{tools?'Tools':page}</strong>
          <button title="Expand or restore" onClick={()=>expand(!wide)}><Maximize2 size={14}/></button>
        </div>}
        {tools&&<div className="pa-body" style={{flex:1,overflowY:'auto'}}>
          <div className="pa-grid">{cards.map(([key,Icon,desc])=><button key={key} onFocus={()=>warmTool(key)} onPointerEnter={()=>warmTool(key)} onClick={()=>{
            go(destinations[key])
          }}><Icon/><b>{titles[key]}</b><small>{key==='access'?'Explore features. Sign in with a subscription to open them.':key==='launch'?'Open a web app in a new tab.':desc}</small></button>)}
          </div>
        </div>}
        {history ? (
          <div className="pa-body">
            <p>Chat history · this tab only</p>
            {saved.map((c) => (
              <div className="pa-actions my-2" key={c.id}>
                <button className="flex-1" onClick={() => resume(c)}>
                  {c.title}
                </button>
                <button
                  onClick={() => {
                    const title = prompt('Chat title', c.title)?.trim().slice(0, 100);
                    if (title) store((a) => a.map((x) => (x.id === c.id ? { ...x, title } : x)));
                  }}
                >
                  Rename
                </button>
                <button
                  onClick={() => {
                    if (confirm('Delete this chat?')) {
                      store((a) => a.filter((x) => x.id !== c.id));
                      if (active === c.id) resume();
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
            <button
              onClick={() => {
                if (confirm('Clear guest history in this tab?')) {
                  store([]);
                  resume();
                }
              }}
            >
              Clear history
            </button>
          </div>
        ) : (
          <>
            <div className={page==="Chat"?"prime-thread":"pa-body"} style={{ flex: 1, minHeight:0, overflowY:"auto", display:tools?"none":undefined }}>
              <Suspense fallback={<p>Opening…</p>}>
                {page === 'Guide' || page === 'Chat' ? (
                  <>
                    {page === 'Guide' ? (
                      <p>Explore terminal features. Opening a category requires a subscription.</p>
                    ) : (
                      <div aria-live="polite">
                        {!thread.length && (
                          <article className="prime-bubble prime-greeting">
                            Hi! 👋
                            <br />
                            How can I help you today?
                          </article>
                        )}
                        {!thread.length&&<PrimeStarters busy={busy||reading} ask={q=>{
                          if(q.startsWith('What features'))go('Guide')
                          else respond('Sign in with an active subscription to use terminal categories. You can still ask for a diagram here.')
                        }}/>}
                        {thread.map((x, i) => (
                          <article key={i} className={'prime-bubble '+(i%2?'prime-agent':'prime-you')} dir="auto" style={{whiteSpace:'pre-wrap'}}>
                            {i%2?<PrimeVisual text={x}/>:x}
                          </article>
                        ))}
                        {busy && <p role="status">Thinking…</p>}
                      </div>
                    )}
                    {answer && <p role="status">{answer}</p>}
                    {info && (
                      <article aria-live="polite">
                        <h3>{info.name}</h3>
                        <p>{info.overview}</p>
                        {info.keyFeatures.map((x) => (
                          <p key={x}>· {x}</p>
                        ))}
                      </article>
                    )}
                    {page === 'Guide' && (
                      <div className="pa-grid">
                        {entries.map(([key, c]) => (
                          <button
                            key={key}
                            onClick={(e) => {
                              detail(key);
                              respond('');
                              e.currentTarget.closest('.pa-body')?.scrollTo(0, 0);
                            }}
                          >
                            <b>{c.name}</b>
                            <small>{c.shortDesc}</small>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : page==='Launch'?(
                  <div className="pa-grid">{Object.entries(launchers).map(([name,url])=><a key={name} href={url} target="_blank" rel="noreferrer">{name}</a>)}</div>
                ) : page==='Video Lab'?(
                  <CourseMap guest lecture source={studioRoute(brief)?.source} query={studioRoute(brief)?.query}/>

                ) : page === 'Lessons' ? (
                  <CourseMap
                    guest guestChat={thread.map((x,i)=>(i%2?'Prime: ':'Teacher: ')+x).join('\n')}
                    source={courseCommand(brief)?.source}
                    query={courseCommand(brief)?.query || brief}
                  />
                ) : page === 'Projects' ? (
                  <Projects
                    guest
                    request={{ page: 'projects', query: brief, mode: brief ? 'new' : undefined }}
                  />
                ) : page === '3D studio' ? (
                  <Car initial={brief} />

                ) : (
                  <Music query={brief} />
                )}
              </Suspense>
              <div ref={end} />
            </div>
            {page === 'Chat' && (
              <div className="pa-body prime-foot" style={{ display:tools?"none":undefined,padding: 10, maxHeight: '44%', flexShrink: 0 }}>
                {page === 'Chat' && (
                  <div className="prime-controls">
                    {!tools&&<GuestCall onCall={setCalling} send={ask} busy={busy || reading} />}
                    <button aria-label="Read replies aloud" title="Read replies aloud" aria-pressed={readAloud} onClick={()=>readReplies(!readAloud)}>{readAloud?<Volume2/>:<VolumeX/>}</button>
                    <button
                      type="button"
                      aria-pressed={sharing}
                      onClick={() => (sharing ? stopScreen() : void startScreen())}
                    >
                      <MonitorUp/>{sharing ? 'Stop sharing' : 'Share screen'}
                    </button>
                    <button type="button" onClick={()=>expand(!wide)} title="Expand or restore"><Maximize2 size={14}/></button>
                    {sharing&&<small>Each question sends a screenshot unless a file is attached.</small>}
                    {file && (
                      <button disabled={busy} onClick={() => attach(null)}>
                        Remove {file.name} ×
                      </button>
                    )}
                  </div>
                )}
                <form
                  className="prime-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitText(query.trim()||'Describe this attachment.');
                  }}
                >
                    <label className="prime-attach" title="Attach an image, PDF or document" style={{cursor:"pointer"}}><Paperclip size={17}/>
                      <input
                        type="file"
                        hidden
                        aria-label="Attach file"
                        accept=".pdf,.jpg,.jpeg,.png,.txt,.csv"
                        disabled={reading || busy}
                        onChange={async (e) => {
                          const chosen = e.target.files?.[0];
                          e.target.value = '';
                          if (!chosen) return;
                          readFile(true);
                          attach(null);
                          respond('');
                          try {
                            attach(await guestFile(chosen));
                          } catch (err: any) {
                            respond(err.message);
                          } finally {
                            readFile(false);
                          }
                        }}
                      />
                    </label>
                  <input dir="auto"
                    className="flex-1 min-w-0 rounded-full px-3 bg-indigo-950/60 border border-indigo-400/50"
                    aria-label="Message Prime Agent"

                    value={query}
                    maxLength={2400}
                    onChange={(e) => set(e.target.value)}
                  />
                  <button
                    disabled={busy || reading || calling || (!query.trim()&&!file)}
                    aria-label="Send message"
                    className="rounded-full bg-sky-800 p-2"
                  >
                    <SendHorizontal size={16}/>
                  </button>
                </form>
                <small className="prime-note"><Info size={11}/>Not financial advice. Trade responsibly.</small>
              </div>
            )}
          </>
        )}
      </section>
    ),
    document.body,
  );
}
