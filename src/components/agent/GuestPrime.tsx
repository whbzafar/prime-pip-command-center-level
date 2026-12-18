import {PrimeControls} from './LiveAgent'
import {cards,titles} from './PrimeCatalog'
import {Mic,ArrowLeft,Maximize2,Radio,MonitorUp} from 'lucide-react'
import {openLauncher,launchers} from '../../utils/creatorIntent';
import { DiscoveryLab } from './DiscoveryLab';
import '../TerminalThemes.css';
import { GuestCall, guestFile, type GuestFile } from './GuestCall';
import { agentApi } from '../../utils/agentCloud';
import { youtubeId } from '../../utils/primeVideo';
import { courseCommand } from '../../utils/courseMap';

import React, { lazy, Suspense, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORY_SUMMARIES } from '../../data/categorySummaries';
import { findCategory } from '../../utils/primeGuide';
import { creatorIntent } from '../../utils/creatorIntent';
import { startMusic, stopMusic } from '../../utils/primeMusic';
import './PrimeWorkspace.css';
import './Creator.css';
const CourseMap = lazy(() => import('./CourseMap').then((m) => ({ default: m.CourseMap })));
const Projects = lazy(() => import('./PrimeProjects'));
const Music = lazy(() => import('./PrimePlayer'));
const Car = lazy(() => import('./MotorStudio'));
const Motion = lazy(() => import('./PrimeMotion'));
const entries = Object.entries(CATEGORY_SUMMARIES).filter(
  ([id, c]) => !['ADMIN', 'EVOLUTION','PRIME_AGENT'].includes(id) && !/(admin|developer|owner)/i.test(c.roleRequired || ''),
);
const tabs = ['Chat', 'Guide', 'Lessons', 'Projects', 'Music', '3D studio', 'Motion','Discovery Lab','Launch'] as const;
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
    if (busy || reading) return;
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
    if (/\b(admin(istrator)?|owner panel|developer panel)\b/i.test(t)) {
      respond('Administrator tools are private.');
      return;
    }
    if (/\b(open|launch|enter|access)\b.*\bterminal\b/i.test(t)) {
      respond('Sign in with an active subscription to open the terminal. I can explain its features here.');
      return;
    }
    if (!shared) {
      set('');
      detail('');
      respond('');
      if (/\b3d\b|\b4d\b/i.test(t)) {
        go('3D studio', t);
        return;
      }
      if (courseCommand(t)) {
        go('Lessons', t);
        return;
      }
      if (youtubeId(t)) {
        go('Lessons', 'Learn from this course ' + t);
        return;
      }
      if (/^(make|create|generate|build|design)\b.*\b(video|reel|movie|trailer)\b/i.test(t)) {
        go('Motion', t);
        return;
      }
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
      const match = findCategory(t);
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
      dialogue: thread.slice(-10).join('\n').slice(-6000),
      question: t,
      document: text ? shared?.data : undefined,
    });
    chat((old) => [...old, shared ? t + ' · ' + shared.name : t]);
    try {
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
  const destinations:Record<typeof cards[number][0],Tab>={discovery:'Discovery Lab',projects:'Projects',launch:'Launch',music:'Music',car:'3D studio',create:'Motion',teach:'Lessons',courses:'Chat',video:'Lessons',access:'Guide'}
  function dismiss(close:boolean){
    stopScreen();stopMusic();if(close)attach(null);show(false)
  }
  const info = entries.find(([key]) => key === id)?.[1];
  return createPortal(
    !open ? (
      <button
        type="button"
        onClick={() => show(true)}
        aria-label="Ask Prime Agent"
        className="prime-launcher" style={{zIndex:2147483600}}
      ><Mic size={20} fill="currentColor"/></button>
    ) : (
      <section className={'prime-dock prime-guest '+(page==='Projects'?'pa-projects':'')}
        role="dialog" aria-label="Ask Prime" onKeyDown={e=>{if(e.key==='Escape')dismiss(false)}}
        style={{zIndex:2147483601,...(wide||page!=='Chat'||tools?{width:'min(calc(100vw - 24px),'+(wide||page==='Projects'?'1160px':'650px')+')',height:wide?'calc(100dvh - 24px)':'min(705px,calc(100dvh - 24px))'}:{})}}>
        <PrimeControls status={busy?'Working...':sharing?'Sharing your screen':'Your AI Market Assistant'} busy={busy||reading}
          history={history} onCall={false} toolsOpen={tools} onNew={()=>resume()} onHistory={()=>{go('Chat');list(!history)}}
          dismiss={dismiss} onTools={()=>{if(!tools)stopScreen();menu(!tools);list(false)}} onMusic={()=>go('Music')} duck={busy||sharing}/>
        {(tools||page!=='Chat')&&<div className="pa-actions px-3 py-2">
          <button onClick={()=>go('Chat')}><ArrowLeft size={14}/> Chat</button>
          <strong>{tools?'Tools':page}</strong>
          <button title="Expand or restore" onClick={()=>expand(!wide)}><Maximize2 size={14}/></button>
        </div>}
        {tools&&<div className="pa-body" style={{flex:1,overflowY:'auto'}}>
          <div className="pa-grid">{cards.map(([key,Icon,desc])=><button key={key} onClick={()=>{
            go(destinations[key])
            if(key==='courses'){set('Build a quiz from the attached lesson and explain the answers.');respond('Attach your PDF or transcript and press Send.')}
          }}><Icon/><b>{titles[key]}</b><small>{key==='access'?'Explore features. Sign in with a subscription to open them.':key==='launch'?'Open a web app in a new tab.':desc}</small></button>)}
          <button onClick={()=>{go('Chat');respond('Sign in with an active subscription to use the MT5 bridge.')}}><Radio/><b>MT5 bridge</b><small>Subscription required</small></button></div>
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
            <div className="pa-body" style={{ flex: 1, minHeight:0, overflowY:"auto", display:tools?"none":undefined }}>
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
                        {thread.map((x, i) => (
                          <article key={i} className={'prime-bubble '+(i%2?'prime-agent':'prime-you')} dir="auto" style={{whiteSpace:'pre-wrap'}}>
                            {x}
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
                ) : page==='Discovery Lab'?(
                    <DiscoveryLab guest initial={brief} build={v=>go('Projects',v)}/>
                  ) : page === 'Motion' ? (
                  <Motion title={brief} />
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
                    <button type="button" onClick={()=>go('Lessons')}><MonitorUp/>Teach</button>
                    <button type="button" onClick={()=>expand(!wide)} title="Expand or restore"><Maximize2 size={14}/></button>
                    <GuestCall send={ask} busy={busy || reading} />
                    <button
                      type="button"
                      aria-pressed={sharing}
                      onClick={() => (sharing ? stopScreen() : void startScreen())}
                    >
                      {sharing ? 'Stop sharing' : 'Share screen'}
                    </button>
                    <small className="w-full">
                      {sharing
                        ? 'Sharing · Each question sends a screenshot unless a file is attached.'
                        : 'Share only a safe window. Each spoken or typed question will send a screenshot to AI. Keep passwords off screen.'}
                    </small>
                    <label className="cursor-pointer rounded-xl border border-slate-600 px-3 py-2 text-xs">
                      Attach file
                      <input
                        type="file"
                        className="sr-only"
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
                    void ask(query);
                  }}
                >
                  <input
                    className="flex-1 min-w-0 rounded-full px-3 bg-indigo-950/60 border border-indigo-400/50"
                    aria-label="Message"
                    placeholder="Ask anything…"
                    value={query}
                    maxLength={2400}
                    onChange={(e) => set(e.target.value)}
                  />
                  <button
                    disabled={busy || reading}
                    aria-label="Send"
                    className="rounded-full bg-sky-800 p-2"
                  >
                    ➤
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </section>
    ),
    document.body,
  );
}
