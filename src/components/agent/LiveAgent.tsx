import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, Mic, Minus, Sparkles, X } from 'lucide-react';
import { liveSession, LIVE_VOICES, type Handlers, type Snapshot } from '../../utils/liveSession';
import type { MainNavTab } from '../Header';

/**
 * Prime Agent · REALTIME panel. The call itself lives in liveSession (app-wide), so leaving this page,
 * opening Freehand Canvas, the Journal or MT5 keeps the conversation, the microphone and the screen share running.
 */
export function useLiveSession(): Snapshot { const [s, setS] = useState<Snapshot>(liveSession.snap); useEffect(() => liveSession.subscribe(setS), []); return s; }

export const LiveAgent: React.FC<Handlers> = ({ onRule, onRunBacktest, onPage, onPreview }) => {
  const s = useLiveSession();
  const [typed, setTyped] = useState('');
  const bottom = useRef<HTMLDivElement | null>(null);
  const preview = useRef<HTMLDivElement | null>(null);
  useEffect(() => liveSession.setHandlers({ onRule, onRunBacktest, onPage, onPreview }), [onRule, onRunBacktest, onPage, onPreview]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length]);
  useEffect(() => { // show the session's own screen video here while this page is open
    const v = liveSession.video, box = preview.current;
    if (s.screen && v && box) { v.className = 'max-h-36 rounded-lg border border-white/10'; box.appendChild(v); return () => { if (v.parentElement === box) box.removeChild(v); }; }
  }, [s.screen]);

  const live = s.state === 'live', idle = s.state === 'off' || s.state === 'error';
  return (
    <div className="rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/[0.07] via-slate-950 to-cyan-500/[0.06] p-4" data-testid="live-agent">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">⚡ Realtime Agent <span className="ml-1 text-xs font-normal text-slate-400">instant voice · sees your screen · acts while it talks · stays on when you change category</span></h2>
        <select value={s.voice} disabled={!idle} onChange={(e) => liveSession.setVoice(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm">{LIVE_VOICES.map((v) => <option key={v}>{v}</option>)}</select>
        {!idle && <button onClick={() => void liveSession.toggleScreen()} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm">{s.screen ? '■ Stop screen' : '🖥 Share screen'}</button>}
        {!idle && <button onClick={() => liveSession.toggleMute()} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm">{s.muted ? '🔇 Unmute mic' : '🎙 Mute mic'}</button>}
        <button data-testid="live-toggle" onClick={() => (idle ? void liveSession.start() : liveSession.stop())} className={`rounded-xl px-5 py-2 text-sm font-black ${idle ? 'bg-gradient-to-r from-fuchsia-400 to-cyan-400 text-black' : 'bg-rose-500 text-white'}`}>
          {idle ? '🎙 Start realtime call' : s.state === 'connecting' ? 'Connecting… (tap to cancel)' : '■ End call'}
        </button>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
        <span className={`rounded-full px-3 py-1 font-bold ${live ? (s.speaking ? 'bg-cyan-400/20 text-cyan-200' : s.hearing ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/10 text-slate-200') : 'bg-white/5 text-slate-400'}`}>
          {live ? (s.speaking ? '🔊 Speaking (just talk to interrupt)' : s.hearing ? '👂 Hearing you…' : s.muted ? '🔇 Mic muted' : '● Live, listening') : s.state === 'connecting' ? '◌ Connecting…' : 'Off'}</span>
        {s.speaking && <button onClick={() => liveSession.interrupt()} className="rounded-lg border border-rose-400/50 px-2 py-0.5 text-rose-100">✋ Stop talking</button>}
        
        {s.screen && <span className="text-emerald-300">🖥 screen is shared with the agent</span>}
      </div>
      {s.err && <p className="mb-2 text-sm text-rose-300">{s.err}</p>}
      <div ref={preview} className="mb-2 empty:hidden" />
      <div className="max-h-72 min-h-[90px] space-y-1.5 overflow-y-auto rounded-xl bg-black/25 p-3 text-sm">
        {s.lines.length === 0 && <p className="text-slate-500">Press <b>Start realtime call</b> and just talk, in any language. Teach, share your canvas or MT5, move to any category — the call stays on. Try: "what do you see?", "read the market", "build this rule and show it on the chart", "send it to MT5", "put it on TradingView", "open Freehand Canvas".</p>}
        {s.lines.map((l, i) => <div key={i} dir="auto" className={l.who === 'you' ? 'text-cyan-100' : l.who === 'tool' ? 'text-xs text-emerald-300' : 'text-slate-100'}><span className="mr-1 text-[10px] uppercase tracking-wider text-slate-500">{l.who === 'you' ? 'You' : l.who === 'tool' ? 'Action' : 'Agent'}</span>{l.text}</div>)}
        <div ref={bottom} />
      </div>
      {live && <div className="mt-2 flex gap-2"><input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { liveSession.sendText(typed); setTyped(''); } }} placeholder="…or type here while on the call" className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" /><button onClick={() => { liveSession.sendText(typed); setTyped(''); }} className="rounded-xl bg-cyan-500 px-3 text-sm font-bold text-black">Send</button></div>}
      <p className="mt-2 text-[11px] text-slate-500">Prime Agent realtime engine. Your voice and shared screen are only processed while the call is on. Works in Chrome or Edge; screen sharing needs a PC.</p>
    </div>
  );
};

/** Tiny safe formatter: **bold**, `code`, line breaks. */
const Fmt: React.FC<{ t: string }> = ({ t }) => <>{t.split('\n').map((ln, i) => <React.Fragment key={i}>{i > 0 && <br />}{ln.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, k) => seg.startsWith('**') && seg.endsWith('**') ? <b key={k}>{seg.slice(2, -2)}</b> : seg.startsWith('`') && seg.endsWith('`') ? <code key={k} className="rounded bg-white/10 px-1">{seg.slice(1, -1)}</code> : <React.Fragment key={k}>{seg}</React.Fragment>)}</React.Fragment>)}</>;

/**
 * Floating Prime Agent on every category. Launcher → panel with the user's own conversation (saved to their
 * account only), a typing box that always works (fast chat, scales to many users), dictation, spoken replies,
 * and a one-tap realtime voice call with screen sharing.
 */
export const LiveDock: React.FC<{ hidden?: boolean; onOpen?: () => void; role: 'owner' | 'student'; userId?: string; userName?: string; locked?: boolean; onLocked?: () => void }> = ({ hidden, onOpen, role, userId, userName, locked, onLocked }) => {
  const s = useLiveSession();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [dict, setDict] = useState(false);
  const [speak, setSpeak] = useState(() => { try { return localStorage.getItem('ppfx_agent_speak') === '1'; } catch { return false; } });
  const bottom = useRef<HTMLDivElement | null>(null); const rec = useRef<any>(null);
  useEffect(() => { void liveSession.setUser(locked ? '' : userId || '', role, userName || ''); }, [userId, role, userName, locked]);
  useEffect(() => { liveSession.speakReplies = speak; try { localStorage.setItem('ppfx_agent_speak', speak ? '1' : '0'); } catch { /* */ } }, [speak]);
  useEffect(() => { const f = (e: Event) => liveSession.setMemories((e as CustomEvent).detail); window.addEventListener('ppfx-memories', f); return () => window.removeEventListener('ppfx-memories', f); }, []);
  useEffect(() => { if (s.state === 'live' || s.state === 'connecting') setOpen(true); }, [s.state]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length, s.lines[s.lines.length - 1]?.text, open, s.thinking]);
  if (hidden) return null;
  const onCall = s.state === 'live' || s.state === 'connecting';
  if (!open) {
    return createPortal(
      <button data-testid="agent-launcher" onClick={() => (locked ? onLocked?.() : setOpen(true))}
        className="fixed bottom-24 right-4 z-[9990] flex items-center gap-2 rounded-full border border-fuchsia-300/50 bg-gradient-to-r from-fuchsia-500 to-cyan-500 px-4 py-2.5 text-sm font-black text-white shadow-[0_0_30px_rgba(217,70,239,0.45)] hover:scale-105">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" /></span>
        {locked ? '🔒 Prime Agent' : onCall ? '🎙 Prime Agent (on call)' : '✨ Ask Prime Agent'}
      </button>,
      document.body,
    );
  }
  const send = () => { const t = typed.trim(); if (!t) return; liveSession.sendText(t); setTyped(''); };
  const dictate = () => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { liveSession.add('tool', 'Dictation needs Chrome or Edge — or press 🎙 Voice call.'); return; }
    if (dict) { rec.current?.stop(); return; }
    const r = new SR(); rec.current = r; r.interimResults = true; r.continuous = false; r.lang = /ur|hi/i.test(navigator.language) ? navigator.language : 'ur-PK';
    let final = ''; r.onresult = (e: any) => { let t = ''; for (const x of e.results) t += x[0].transcript; setTyped(t); if (e.results[e.results.length - 1].isFinal) final = t; };
    r.onend = () => { setDict(false); if (final.trim()) { liveSession.sendText(final.trim()); setTyped(''); } };
    r.onerror = () => setDict(false); setDict(true); r.start();
  };
  const status = s.state === 'live' ? (s.speaking ? 'speaking' : s.hearing ? 'hearing you' : 'on call · listening') : s.state === 'connecting' ? 'connecting voice…' : s.thinking ? 'working…' : 'ready';
  return createPortal(
    <div className="fixed bottom-3 right-3 z-[9995] flex max-h-[min(80vh,640px)] w-[min(96vw,380px)] flex-col rounded-2xl border border-fuchsia-400/40 bg-slate-950/[0.97] text-white shadow-2xl backdrop-blur" data-testid="live-dock">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2 text-xs">
        <span className={`h-2.5 w-2.5 rounded-full ${s.state === 'live' ? (s.speaking ? 'animate-pulse bg-cyan-300' : 'bg-emerald-400') : s.thinking || s.state === 'connecting' ? 'animate-pulse bg-amber-300' : 'bg-emerald-400'}`} />
        <b className="mr-auto">Prime Agent <span className="font-normal text-slate-400">· {status}</span></b>
        {s.state === 'live' && <button onClick={() => liveSession.toggleMute()} className="rounded-md border border-white/15 px-1.5 py-0.5" title="mute microphone">{s.muted ? '🔇' : '🎙'}</button>}
        {s.state === 'live' && <button onClick={() => void liveSession.toggleScreen()} className={`rounded-md border px-1.5 py-0.5 ${s.screen ? 'border-cyan-300 bg-cyan-500/20' : 'border-white/15'}`} title="share screen">🖥</button>}
        {s.speaking && <button onClick={() => liveSession.interrupt()} className="rounded-md border border-white/15 px-1.5 py-0.5" title="stop talking">✋</button>}
        <button onClick={() => setSpeak(!speak)} className={`rounded-md border px-1.5 py-0.5 ${speak ? 'border-cyan-300 bg-cyan-500/20' : 'border-white/15'}`} title="read chat replies aloud">{speak ? '🔊' : '🔈'}</button>
        {onOpen && <button onClick={onOpen} className="rounded-md border border-white/15 px-1.5 py-0.5" title="open the Prime Agent page">⤢</button>}
        <button onClick={() => { if (confirm('Clear your conversation with Prime Agent? (Your saved memories stay.)')) liveSession.clearHistory(); }} className="rounded-md border border-white/15 px-1.5 py-0.5" title="clear my conversation">🗑</button>
        <button onClick={() => setOpen(false)} className="rounded-md border border-white/15 px-1.5 py-0.5" title="minimise">▾</button>
      </div>
      {s.err && <p className="px-3 pt-2 text-[11.5px] text-amber-200">{s.err}</p>}
      <div className="min-h-[120px] flex-1 space-y-1.5 overflow-y-auto px-3 py-2 text-[13px]">
        {s.lines.length === 0 && (
          <div className="space-y-2 text-slate-400">
            <p>Assalam o Alaikum{userName ? ` ${userName.split(' ')[0]}` : ''}! Type or talk in any language. I can open any section, show real charts and patterns, give live setups, explain fundamentals, teach strategies, and build indicators, MT5 bots and apps for you — live.</p>
            <div className="flex flex-wrap gap-1">{['What features come with my plan?', 'Open EUR/USD in Pro Chart and apply RSI', 'Draw an arrow in Freehand Canvas', 'Gold fundamentals', 'Build an EMA 9/21 cross indicator', 'Teach me market structure'].map((q) => <button key={q} type="button" disabled={s.thinking} onClick={() => liveSession.sendText(q)} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-slate-200 hover:border-cyan-300 disabled:opacity-50">{q}</button>)}</div>
          </div>
        )}
        {s.lines.slice(-60).map((l, i) => (
          <div key={i} dir="auto" className={l.who === 'you' ? 'ml-8 rounded-xl rounded-br-sm bg-cyan-500/15 px-2.5 py-1.5 text-cyan-50' : l.who === 'tool' ? 'text-[11px] text-emerald-300' : 'mr-4 rounded-xl rounded-bl-sm bg-white/[0.06] px-2.5 py-1.5 text-slate-100'}>
            {l.who === 'tool' ? l.text : <Fmt t={l.text} />}
          </div>
        ))}
        {s.thinking && <div className="mr-4 w-16 rounded-xl bg-white/[0.06] px-2.5 py-1.5 text-slate-400"><span className="animate-pulse">● ● ●</span></div>}
        <div ref={bottom} />
      </div>
      <div className="border-t border-white/10 p-2">
        <div className="flex gap-1.5">
          <button onClick={dictate} className={`rounded-lg border px-2 text-sm ${dict ? 'animate-pulse border-rose-400 bg-rose-500/30' : 'border-white/15'}`} title="dictate a message">{dict ? '⏺' : '🗣'}</button>
          <input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} placeholder={s.state === 'live' ? 'Type, or just speak…' : 'Ask anything, or tell it what to build…'} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-cyan-400/60" />
          <button onClick={send} disabled={!typed.trim()} className="rounded-lg bg-cyan-500 px-3 text-sm font-bold text-black disabled:opacity-40">Send</button>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5">
          {onCall
            ? <button onClick={() => liveSession.stop()} className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-bold">End voice call</button>
            : <button onClick={() => void liveSession.start(role, userName)} className="rounded-lg bg-gradient-to-r from-fuchsia-500 to-cyan-500 px-3 py-1 text-xs font-bold">🎙 Voice call</button>}
          <span className="ml-auto text-[10px] text-slate-500">Private to you · real data · not financial advice</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
export default LiveAgent;
