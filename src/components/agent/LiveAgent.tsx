import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { liveSession, LIVE_VOICES, type Handlers, type Snapshot } from '../../utils/liveSession';
import type { AgentChat } from '../../utils/agentMemory';
import { MoreVertical, Plus, Clock3, Minimize2, Maximize2 } from 'lucide-react';

/**
 * Prime Agent · REALTIME panel. The call itself lives in liveSession (app-wide), so leaving this page,
 * opening Freehand Canvas, the Journal or MT5 keeps the conversation, the microphone and the screen share running.
 */
export function useLiveSession(): Snapshot { const [s, setS] = useState<Snapshot>(liveSession.snap); useEffect(() => liveSession.subscribe(setS), []); return s; }

export const LiveAgent: React.FC<Handlers & { userId?: string; userName?: string }> = ({ onRule, onRunBacktest, onPage, onPreview, userId = 'owner', userName = 'PrimePipFX owner' }) => {
  const s = useLiveSession();
  const [typed, setTyped] = useState('');
  const bottom = useRef<HTMLDivElement | null>(null);
  const preview = useRef<HTMLDivElement | null>(null);
  useEffect(() => { liveSession.setIdentity('owner', userId, userName); }, [userId, userName]);
  useEffect(() => liveSession.setHandlers({ onRule, onRunBacktest, onPage, onPreview }), [onRule, onRunBacktest, onPage, onPreview]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length]);
  useEffect(() => { // show the session's own screen video here while this page is open
    const v = liveSession.video, box = preview.current;
    if (s.screen && v && box) { v.className = 'max-h-36 rounded-lg border border-white/10'; box.appendChild(v); return () => { if (v.parentElement === box) box.removeChild(v); }; }
  }, [s.screen]);

  const live = s.state === 'live', idle = s.state === 'off' || s.state === 'error';
  return (
    <div className="rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/[0.07] via-slate-950 to-cyan-500/[0.06] p-3" data-testid="live-agent">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <h2 className="mr-auto text-sm font-semibold">⚡ Realtime Agent <span className="ml-1 text-[11px] font-normal text-slate-400">instant voice · screen aware · stays on across categories</span></h2>
        <select aria-label="Ask Prime chat" value={s.chatId} onChange={(e) => liveSession.selectChat(e.target.value)} className="max-w-40 rounded-lg border border-white/15 bg-slate-900 px-1.5 py-0.5 text-xs">{s.chats.map((chat) => <option key={chat.id} value={chat.id}>{chat.title}</option>)}</select>
        <button aria-label="New Chat" title="New Chat" onClick={() => liveSession.newChat()} className="rounded-lg border border-white/15 px-1.5 py-0.5 text-[11px]">New Chat</button>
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
const StudentIndicatorPreview = React.lazy(() => import('./IndicatorPreview').then((m) => ({ default: m.IndicatorPreview })));

const ChatHistoryPanel: React.FC<{
  chats: AgentChat[];
  activeId: string;
  placement: 'launcher' | 'dock';
  onClose: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}> = ({ chats, activeId, placement, onClose, onSelect, onDelete, onClear }) => {
  const history = chats.filter((chat) => chat.lines.length > 0 || chat.title !== 'New chat').slice().sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <section aria-label="Chat history" className={`fixed right-3 z-[9998] flex w-[min(92vw,340px)] flex-col overflow-hidden rounded-xl border border-white/15 bg-slate-950 text-white shadow-2xl ${placement === 'launcher' ? 'bottom-24 max-h-[65vh]' : 'bottom-[18rem] max-h-[45vh]'}`}>
      <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <b className="mr-auto text-xs">Chat history <span className="font-normal text-slate-400">({history.length})</span></b>
        <button onClick={onClear} disabled={!history.length} className="rounded border border-white/15 px-2 py-1 text-[10px] disabled:opacity-40">Clear all</button>
        <button onClick={onClose} aria-label="Close chat history" className="rounded border border-white/15 px-2 py-1 text-xs">×</button>
      </header>
      <div className="min-h-0 overflow-y-auto p-1.5">
        {!history.length && <p className="px-2 py-4 text-center text-xs text-slate-400">Your saved conversations will appear here.</p>}
        {history.map((chat) => {
          const last = chat.lines[chat.lines.length - 1];
          return (
            <article key={chat.id} className={`mb-1 flex items-start gap-1 rounded-lg border px-1.5 py-1 ${chat.id === activeId ? 'border-cyan-400/40 bg-cyan-500/10' : 'border-transparent hover:bg-white/5'}`}>
              <button onClick={() => onSelect(chat.id)} className="min-w-0 flex-1 p-1 text-left">
                <span className="block truncate text-xs font-medium">{chat.title}</span>
                <span className="block truncate text-[10px] text-slate-400">{last?.text || 'No messages yet'}</span>
                <time className="mt-0.5 block text-[9px] text-slate-500" dateTime={new Date(chat.updatedAt).toISOString()}>{new Date(chat.updatedAt).toLocaleString()}</time>
              </button>
              <button aria-label={`Delete ${chat.title}`} title="Delete chat" onClick={() => {
                if (window.confirm(`Delete "${chat.title}" and its saved messages?`)) onDelete(chat.id);
              }} className="mt-1 rounded px-1.5 py-1 text-[11px] text-slate-400 hover:bg-rose-500/20 hover:text-rose-200">Delete</button>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export const LiveDock: React.FC<{ hidden?: boolean; onOpen?: () => void; role: 'owner' | 'student'; userId?: string; userName?: string; locked?: boolean; onLocked?: () => void }> = ({ hidden, onOpen, role, userId = '', userName, locked, onLocked }) => {
  const s = useLiveSession();
  const [open, setOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [rulePreview, setRulePreview] = useState<any>(null);
  const [pagePreview, setPagePreview] = useState<{ title: string; html: string } | null>(null);
  const [previewMinimized, setPreviewMinimized] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => { liveSession.setIdentity(role, userId, userName); }, [role, userId, userName]);
  useEffect(() => {
    const show = (e: Event) => { setRulePreview((e as CustomEvent).detail || null); setPreviewMinimized(false); };
    window.addEventListener('ppfx-agent-preview', show);
    return () => window.removeEventListener('ppfx-agent-preview', show);
  }, []);
  useEffect(() => {
    const show = (e: Event) => { setPagePreview((e as CustomEvent).detail || null); setPreviewMinimized(false); };
    window.addEventListener('ppfx-agent-page', show);
    return () => window.removeEventListener('ppfx-agent-page', show);
  }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [s.lines.length, open]);
  if (hidden) return null;
  const clearHistory = () => {
    if (window.confirm('Clear all saved chats? Learned lessons and rules will remain.')) liveSession.clearChatHistory();
  };
  const idle = s.state === 'off' || s.state === 'error';
  const previewContent = (rulePreview || pagePreview) && (previewMinimized
    ? <div className="fixed bottom-4 right-4 z-[10000] flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-slate-950 p-2 text-white shadow-2xl">
        <span className="max-w-48 truncate text-xs">{pagePreview?.title || rulePreview?.name || 'Prime Agent preview'}</span>
        <button onClick={() => setPreviewMinimized(false)} aria-label="Restore preview" className="rounded-lg border border-white/15 p-1.5"><Maximize2 className="h-4 w-4" /></button>
        <button onClick={() => { setRulePreview(null); setPagePreview(null); }} aria-label="Close preview" className="rounded-lg border border-rose-400/30 p-1.5 text-rose-300"><span aria-hidden="true">×</span></button>
      </div>
    : <div className="fixed inset-3 z-[10000] overflow-y-auto rounded-2xl border border-cyan-400/40 bg-slate-950 p-3 text-white shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <b className="truncate text-sm">{pagePreview?.title || rulePreview?.name || 'Prime Agent preview'}</b>
          <div className="flex shrink-0 gap-2">
            <button onClick={() => setPreviewMinimized(true)} aria-label="Minimize preview" className="rounded-lg border border-white/15 p-1.5"><Minimize2 className="h-4 w-4" /></button>
            <button onClick={() => { setRulePreview(null); setPagePreview(null); }} aria-label="Close preview" className="rounded-lg bg-rose-500 px-3 py-1 text-sm font-bold">Close</button>
          </div>
        </div>
        {rulePreview && <React.Suspense fallback={<p className="p-8 text-sm text-slate-300">Loading indicator preview…</p>}><StudentIndicatorPreview rule={rulePreview} studentMode /></React.Suspense>}
        {pagePreview && <iframe title={`${pagePreview.title} preview`} sandbox="allow-scripts" srcDoc={pagePreview.html} className="h-[min(78vh,640px)] w-full rounded-lg bg-white" data-testid="agent-page-preview" />}
      </div>);
  if (idle && !s.err) {
    const historyPanel = historyOpen && <ChatHistoryPanel chats={s.chats} activeId={s.chatId} placement="launcher" onClose={() => setHistoryOpen(false)} onSelect={(id) => { liveSession.selectChat(id); setHistoryOpen(false); }} onDelete={(id) => liveSession.deleteChat(id)} onClear={clearHistory} />;
    return createPortal(
      <>
        <div className="fixed bottom-24 right-4 z-[9990] flex max-w-[92vw] items-center gap-1 rounded-full border border-fuchsia-300/50 bg-slate-950/95 p-1 shadow-[0_0_24px_rgba(217,70,239,0.2)]">
          <div className="relative">
            <button aria-label="Chat options" aria-expanded={chatMenuOpen} title="Chat options" onClick={() => setChatMenuOpen((value) => !value)} className="rounded-full border border-white/15 p-1.5 text-slate-300 hover:bg-white/10">
              <MoreVertical className="h-4 w-4" />
            </button>
            {chatMenuOpen && <div className="absolute bottom-full right-0 mb-2 w-56 rounded-xl border border-white/15 bg-slate-950 p-2 shadow-2xl">
              <label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-slate-400" htmlFor="ask-prime-active-chat">Active chat</label>
              <select id="ask-prime-active-chat" aria-label="Active chat" value={s.chatId} onChange={(e) => { liveSession.selectChat(e.target.value); setChatMenuOpen(false); }} className="mb-2 w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white">{s.chats.map((chat) => <option key={chat.id} value={chat.id}>{chat.title}</option>)}</select>
              <button onClick={() => { liveSession.newChat(); setChatMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10"><Plus className="h-3.5 w-3.5" />New chat</button>
              <button onClick={() => { setHistoryOpen(true); setChatMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10"><Clock3 className="h-3.5 w-3.5" />History</button>
            </div>}
          </div>
          <button data-testid="agent-launcher" onClick={() => (locked ? onLocked?.() : void liveSession.start(role, userName, userId))}
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-cyan-500 px-2.5 py-1.5 text-xs font-black text-white hover:scale-105">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-white" /></span>
            {locked ? '🔒 Prime Agent' : '🎙 Ask Prime'}
          </button>
        </div>
        {historyPanel}
        {previewContent}
      </>,
      document.body,
    );
  }
  const historyPanel = historyOpen && <ChatHistoryPanel chats={s.chats} activeId={s.chatId} placement="dock" onClose={() => setHistoryOpen(false)} onSelect={(id) => { liveSession.selectChat(id); setHistoryOpen(false); }} onDelete={(id) => liveSession.deleteChat(id)} onClear={clearHistory} />;
  const send = () => { if (typed.trim()) { liveSession.sendText(typed); setTyped(''); } };
  return createPortal(
    <div className="fixed bottom-20 right-3 z-[9995] w-[min(92vw,330px)] rounded-2xl border border-fuchsia-400/40 bg-slate-950/95 p-2.5 text-white shadow-2xl backdrop-blur" data-testid="live-dock">
      <div className="flex items-center gap-1 text-[11px]">
        <span className={`h-2 w-2 rounded-full ${s.state === 'live' ? (s.speaking ? 'bg-cyan-300 animate-pulse' : 'bg-emerald-400') : s.state === 'error' ? 'bg-rose-500' : 'bg-amber-300 animate-pulse'}`} />
        <b className="mr-auto">Prime Agent {s.state === 'live' ? (s.speaking ? 'speaking' : s.hearing ? 'hearing you' : 'listening') : s.state === 'connecting' ? 'connecting…' : ''}</b>
        {s.state === 'live' && <button onClick={() => liveSession.toggleMute()} className="rounded-md border border-white/15 px-1.5 py-0.5" title="mute microphone">{s.muted ? '🔇' : '🎙'}</button>}
        {s.state === 'live' && <button onClick={() => void liveSession.toggleScreen()} className="rounded-md border border-white/15 px-1.5 py-0.5" title="share screen">{s.screen ? '■🖥' : '🖥'}</button>}
        {s.speaking && <button onClick={() => liveSession.interrupt()} className="rounded-md border border-white/15 px-1.5 py-0.5" title="stop talking">✋</button>}
        <div className="relative">
          <button aria-label="Chat options" aria-expanded={chatMenuOpen} title="Chat options" onClick={() => setChatMenuOpen((value) => !value)} className="rounded-md border border-white/15 p-1 text-slate-300 hover:bg-white/10"><MoreVertical className="h-3.5 w-3.5" /></button>
          {chatMenuOpen && <div className="absolute right-0 top-full z-[9999] mt-1 w-56 rounded-xl border border-white/15 bg-slate-950 p-2 shadow-2xl">
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-slate-400" htmlFor="ask-prime-active-chat-dock">Active chat</label>
            <select id="ask-prime-active-chat-dock" aria-label="Active chat" value={s.chatId} onChange={(e) => { liveSession.selectChat(e.target.value); setChatMenuOpen(false); }} className="mb-2 w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white">{s.chats.map((chat) => <option key={chat.id} value={chat.id}>{chat.title}</option>)}</select>
            <button onClick={() => { liveSession.newChat(); setChatMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10"><Plus className="h-3.5 w-3.5" />New chat</button>
            <button onClick={() => { setHistoryOpen(true); setChatMenuOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10"><Clock3 className="h-3.5 w-3.5" />History</button>
          </div>}
        </div>
        <button onClick={() => setOpen(!open)} className="rounded-md border border-white/15 px-1.5 py-0.5">{open ? '▾' : '▴'}</button>
        {onOpen && <button onClick={onOpen} className="rounded-md border border-white/15 px-1.5 py-0.5">Open</button>}
        <button onClick={() => liveSession.stop()} className="rounded-md bg-rose-500 px-1.5 py-0.5 font-bold">{idle ? '✕' : 'End'}</button>
      </div>
      {previewContent}
      {historyPanel}
      {s.err && <p className="mt-1.5 text-[11.5px] text-rose-300">{s.err} {idle && <button className="underline" onClick={() => void liveSession.start(role, userName, userId)}>Try again</button>}</p>}
      {open && !idle && (
        <>
          <div className="mt-2 max-h-56 min-h-[60px] space-y-1 overflow-y-auto rounded-xl bg-black/30 p-2 text-[12.5px]">
            {s.lines.length === 0 && <p className="text-slate-400">{s.state === 'live' ? 'Just talk, in any language. Try: “gold ka H1 chart dikhao”, “show engulfing candles”, “gold setup on TradingView”, “gold fundamentals”, “open lot size”.' : 'Connecting…'}</p>}
            {s.lines.slice(-40).map((l, i) => <div key={i} dir="auto" className={l.who === 'you' ? 'text-cyan-100' : l.who === 'tool' ? 'text-[11px] text-emerald-300' : 'text-slate-100'}><span className="mr-1 text-[9.5px] uppercase tracking-wider text-slate-500">{l.who === 'you' ? 'You' : l.who === 'tool' ? '' : 'Agent'}</span>{l.text}</div>)}
            <div ref={bottom} />
          </div>
          {s.state === 'live' && <div className="mt-2 flex gap-1.5"><input dir="auto" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} placeholder="Type or just speak…" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-cyan-400/60" /><button onClick={send} className="rounded-lg bg-cyan-500 px-3 text-sm font-bold text-black">Send</button></div>}
          <p className="mt-1.5 text-[10px] text-slate-500">Real data from the Command Center. Educational, not financial advice.</p>
        </>
      )}
    </div>,
    document.body,
  );
};
export default LiveAgent;
