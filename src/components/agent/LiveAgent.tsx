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

/**
 * Floating Prime Agent on every category. Off → a launcher pill. On → a compact call card with the
 * conversation and a typing box. Students (active subscription) get the student agent; staff get the owner agent.
 */
export const LiveDock: React.FC<{ hidden?: boolean; onOpen?: () => void; onNavigate?: (tab: MainNavTab) => void; role: 'owner' | 'student'; userName?: string; locked?: boolean; onLocked?: () => void }> = ({ hidden, onOpen, onNavigate, role, userName, locked, onLocked }) => {
  const s = useLiveSession();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [catalog, setCatalog] = useState<{ status: string; price: number | null; expiryDate: string | null } | null>(null);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'agent'; text: string }>>([]);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length, messages.length, open]);
  if (hidden) return null;
  const idle = s.state === 'off' || s.state === 'error';
  const send = async (value = typed) => {
    const message = value.trim(); if (!message || busy) return;
    setTyped(''); setMessages((items) => [...items, { role: 'user', text: message }]); setBusy(true);
    try {
      const response = await fetch('/api/agent/assistant', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || `Assistant unavailable (${response.status})`);
      setMessages((items) => [...items, { role: 'agent', text: result.reply || 'I could not form an answer.' }]);
      if (result.navigateTo && onNavigate) {
        onNavigate(result.navigateTo as MainNavTab);
        setMessages((items) => [...items, { role: 'agent', text: 'I tried opening that section. If it did not appear, this account may not have access to it. Use the glowing Ask Prime button to come back.' }]);
      }
    } catch (error: any) { setMessages((items) => [...items, { role: 'agent', text: error?.message || 'Could not reach Prime right now. Please try again.' }]); }
    finally { setBusy(false); }
  };
  const quick = ['Find Freehand Canvas', 'What features come with my plan?', 'Explain Backtesting', 'Open Meta 5'];
  if (!open) {
    return createPortal(
      <button data-testid="agent-launcher" aria-label="Ask Prime Agent" onClick={() => locked ? onLocked?.() : (setOpen(true), void fetch('/api/agent/catalog', { credentials: 'include' }).then((r) => r.json()).then((j) => { if (j.ok) setCatalog(j.plan); }).catch(() => undefined))}
        className="fixed bottom-24 right-4 z-[9990] flex h-14 w-14 items-center justify-center rounded-full border border-cyan-300/80 bg-[#07111f] text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,.75),0_0_30px_rgba(168,85,247,.55)] transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-cyan-200">
        <span className="absolute inset-1 rounded-full border border-fuchsia-400/80 shadow-[0_0_14px_rgba(217,70,239,.55)]" />
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-600/60 to-cyan-500/70"><Mic size={18} strokeWidth={2.3} /><Sparkles className="absolute -right-1 -top-1 text-fuchsia-200" size={11} /></span>
        {s.state === 'live' && <span className="absolute right-0 top-0 h-3 w-3 animate-pulse rounded-full border border-slate-950 bg-emerald-400" />}
      </button>,
      document.body,
    );
  }
  return createPortal(
    <>
    <button aria-label="Close Ask Prime overlay" onClick={() => setOpen(false)} className="fixed inset-0 z-[9993] bg-slate-950/40 sm:hidden" />
    <section className="fixed bottom-5 right-5 z-[9995] flex h-[min(660px,78dvh)] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-[22px] border border-cyan-300/80 bg-gradient-to-br from-fuchsia-500 via-cyan-400 to-blue-500 p-[1.5px] text-white shadow-[0_0_28px_rgba(34,211,238,.25),0_0_45px_rgba(168,85,247,.2)] max-sm:bottom-0 max-sm:right-0 max-sm:h-[min(82dvh,700px)] max-sm:w-full max-sm:rounded-b-none" data-testid="live-dock">
      <div className="flex min-h-0 flex-1 flex-col rounded-[20px] bg-[#050b18]/[.98] backdrop-blur-xl">
        <header className="flex items-center gap-2.5 border-b border-white/10 bg-slate-950/80 px-4 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500/30 to-cyan-400/25 text-cyan-100"><Sparkles size={22} /></span>
          <span className="mr-auto leading-tight"><b className="block text-sm">Ask Prime</b><small className="text-[11px] text-slate-400">Your AI Market Assistant</small></span>
          {onOpen && <button onClick={onOpen} className="rounded-md border border-white/15 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10">Studio</button>}
          <button disabled={s.state === 'connecting'} title={s.state === 'live' ? 'Mute microphone' : s.state === 'connecting' ? 'Voice is connecting' : 'Start voice session'} aria-label={s.state === 'live' ? 'Mute microphone' : 'Start voice session'} onClick={() => s.state === 'live' ? liveSession.toggleMute() : s.state === 'off' || s.state === 'error' ? void liveSession.start(role, userName) : undefined} className="rounded-md p-2 text-cyan-200 hover:bg-white/10 disabled:opacity-40"><Mic size={17} /></button>
          <button title="Minimize" aria-label="Minimize Ask Prime" onClick={() => setOpen(false)} className="rounded-md p-2 text-slate-300 hover:bg-white/10"><Minus size={17} /></button>
          <button title="Close" aria-label="Close Ask Prime" onClick={() => { if (s.state === 'live' || s.state === 'connecting') liveSession.stop(); setOpen(false); }} className="rounded-md p-2 text-slate-300 hover:bg-white/10"><X size={17} /></button>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3" aria-live="polite">
          <div className="mr-8 rounded-xl rounded-tl-sm border border-white/10 bg-indigo-500/15 px-3 py-2.5 text-[13px] leading-relaxed text-slate-100">Hi{userName ? ` ${userName.split(' ')[0]}` : ''}! 👋<br />Ask about your plan, find a feature, or ask how a tool works.{catalog && <span className="mt-1 block text-[10px] text-slate-400">Plan: {catalog.status}{catalog.expiryDate ? ` · until ${catalog.expiryDate.slice(0, 10)}` : ''}</span>}</div>
          {!messages.length && s.state !== 'live' && <div className="flex flex-wrap justify-center gap-2 py-1">{quick.map((q) => <button key={q} onClick={() => void send(q)} className="rounded-full border border-indigo-300/30 bg-slate-900/80 px-3 py-2 text-[11px] text-slate-200 transition hover:border-cyan-300/70 hover:text-white">{q}</button>)}</div>}
          {messages.map((m, i) => <div key={i} dir="auto" className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 text-[13px] leading-relaxed ${m.role === 'user' ? 'ml-auto rounded-tr-sm bg-gradient-to-r from-indigo-500/30 to-cyan-500/20' : 'mr-auto rounded-tl-sm border border-white/10 bg-slate-900/90 text-slate-100'}`}>{m.text}</div>)}
          {s.state === 'live' && s.lines.slice(-12).map((l, i) => <div key={`live-${i}`} dir="auto" className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 text-[12px] ${l.who === 'you' ? 'ml-auto bg-cyan-950/70' : 'mr-auto bg-emerald-950/60 text-emerald-100'}`}>{l.text}</div>)}
          {(busy || s.state === 'connecting') && <p className="text-center text-xs text-cyan-200">{busy ? 'Prime is thinking…' : 'Connecting voice…'}</p>}
          {s.err && <p className="text-xs text-rose-300">{s.err}</p>}
          <div ref={bottom} />
        </div>
        <div className="border-t border-white/10 px-3 pb-2 pt-2">
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-center gap-2 rounded-full border border-cyan-400/70 bg-slate-900/90 p-1 shadow-[0_0_12px_rgba(34,211,238,.15)]">
            <Sparkles className="ml-2 shrink-0 text-fuchsia-300" size={16} /><input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your question…" aria-label="Type your question" className="min-w-0 flex-1 bg-transparent py-2 text-[13px] text-white outline-none placeholder:text-slate-500" />
            <button disabled={busy || !typed.trim()} aria-label="Send message" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 text-white disabled:opacity-40"><ArrowUp size={19} /></button>
          </form>
          <p className="pt-2 text-center text-[10px] text-slate-500">ⓘ Educational only. No financial advice or trades are placed.</p>
          {s.state === 'live' && <div className="mt-1 flex justify-center gap-3 text-[10px] text-slate-400"><button onClick={() => void liveSession.toggleScreen()} className="underline">{s.screen ? 'Stop screen share' : 'Share screen'}</button><button onClick={() => liveSession.stop()} className="underline">End voice session</button></div>}
        </div>
      </div>
    </section>
    </>,
    document.body,
  );
};
export default LiveAgent;
