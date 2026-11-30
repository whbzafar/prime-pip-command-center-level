import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadNotes, saveNotes, retrieve, parseCommand, type Note } from '../utils/agentMemory';

type Mode = 'learn' | 'ask' | 'act';
interface Msg { role: 'user' | 'agent'; text: string; mode: Mode; questions?: string[]; used?: string[]; confidence?: string | null; model?: string; frame?: boolean }
interface Props { onRule: (rule: any) => void; onRunBacktest: () => void }

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'learn', label: 'Learn', hint: 'Teach it. It restates, asks questions and stores notes.' },
  { id: 'ask', label: 'Exam', hint: 'Test it. It answers only from what you taught and admits gaps.' },
  { id: 'act', label: 'Act', hint: 'Tell it to build: a rule to backtest, or a web page.' },
];
const AUTO_EVERY_MS = 45_000;
const AUTO_MAX = 30;

export const PrimeAgentChat: React.FC<Props> = ({ onRule, onRunBacktest }) => {
  const [mode, setMode] = useState<Mode>('learn');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [brain, setBrain] = useState<{ ok: boolean; hint?: string | null } | null>(null);
  const [page, setPage] = useState<{ title: string; html: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [watch, setWatch] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [autoCount, setAutoCount] = useState(0);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<any>(null);
  const heard = useRef('');           // speech heard since the last send
  const bottom = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);

  useEffect(() => { fetch('/api/agent/status').then((r) => r.json()).then((j) => setBrain({ ok: !!j.brain, hint: j.hint || j.error })).catch(() => setBrain({ ok: false, hint: 'Could not reach the server.' })); }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); try { rec.current?.stop(); } catch { /* */ } window.speechSynthesis?.cancel(); }, []);

  const persist = (n: Note[]) => { setNotes(n); if (!saveNotes(n)) setMsgs((m) => [...m, { role: 'agent', mode: 'learn', text: 'Warning: this browser refused to store more notes (storage full). Export your notes and delete old ones.' }]); };

  const grab = (): string | undefined => {
    const v = video.current; if (!v || !v.videoWidth) return undefined;
    const w = Math.min(1280, v.videoWidth), h = Math.round((v.videoHeight * w) / v.videoWidth);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(v, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.6);
  };

  const send = useCallback(async (text: string, opts: { auto?: boolean; forceMode?: Mode } = {}) => {
    const t = text.trim(); if (!t || busyRef.current) return;
    let m = opts.forceMode ?? mode;
    const cmd = opts.auto ? null : parseCommand(t);
    if (cmd) { setMode(cmd); m = cmd; }
    const image = sharing ? grab() : undefined;
    setMsgs((x) => [...x, { role: 'user', text: opts.auto ? `(watching your screen) ${t}` : t, mode: m, frame: !!image }]);
    setInput(''); busyRef.current = true; setBusy(true); heard.current = '';
    try {
      const memory = retrieve(notes, `${t} ${msgs.slice(-2).map((x) => x.text).join(' ')}`, 6).map((n) => ({ id: n.id, title: n.title, text: n.text }));
      const history = msgs.slice(-8).map((x) => ({ role: x.role, text: x.text }));
      const j = await fetch('/api/agent/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: m, message: cmd ? (cmd === 'act' ? 'Start now: perform what we discussed.' : cmd === 'learn' ? 'Keep learning; just absorb what I show you.' : 'Test me on what I taught you.') : t, memory, history, image }) }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error || 'The agent could not answer.');
      let reply: string = (j.notice ? `ℹ ${j.notice}\n\n` : '') + (j.reply || '');
      const saved: Note[] = [];
      for (const a of j.actions || []) {
        if (a.type === 'save_lesson') saved.push({ id: `${Date.now()}-${saved.length}`, title: a.title, text: a.text, tags: a.tags || [], at: Date.now(), source: image ? 'screen' : 'taught' });
        else if (a.type === 'make_rule') { onRule(a.rule); reply += `\n\n✔ Rule “${a.rule.name}” loaded in the Rule lab.`; }
        else if (a.type === 'run_backtest') { onRunBacktest(); reply += '\n✔ Backtest started in the Rule lab.'; }
        else if (a.type === 'build_page') { setPage({ title: a.title, html: a.html }); reply += `\n\n✔ Built “${a.title}” — preview below.`; }
      }
      if (saved.length) { persist([...saved, ...notes]); reply += `\n\n💾 Stored ${saved.length} note${saved.length > 1 ? 's' : ''}: ${saved.map((s) => s.title).join(' · ')}`; }
      setMsgs((x) => [...x, { role: 'agent', mode: m, text: reply, questions: j.questions, used: j.usedNotes, confidence: j.confidence, model: j.model }]);
      if (speak && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(reply.replace(/[✔💾]/g, '').slice(0, 600)); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); }
    } catch (e: any) {
      setMsgs((x) => [...x, { role: 'agent', mode: m, text: `⚠ ${e?.message || 'Something failed.'} Nothing was changed.` }]);
    }
    busyRef.current = false; setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, notes, msgs, sharing, speak, onRule, onRunBacktest]);

  // Live watching: only while sharing + learn mode, and only when you have actually said something (saves the free quota).
  const sendRef = useRef(send); sendRef.current = send;
  useEffect(() => {
    if (!watch || !sharing || mode !== 'learn') return;
    const id = setInterval(() => {
      if (busyRef.current || !heard.current.trim() || autoCount >= AUTO_MAX) return;
      setAutoCount((c) => c + 1); sendRef.current(heard.current, { auto: true });
    }, AUTO_EVERY_MS);
    return () => clearInterval(id);
  }, [watch, sharing, mode, autoCount]);

  const toggleShare = async () => {
    if (sharing) { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setSharing(false); setWatch(false); return; }
    try {
      const s = await (navigator.mediaDevices as any).getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      stream.current = s; s.getVideoTracks()[0].addEventListener('ended', () => { setSharing(false); setWatch(false); stream.current = null; });
      setSharing(true); setTimeout(() => { if (video.current) { video.current.srcObject = s; video.current.play().catch(() => undefined); } }, 50);
    } catch { setMsgs((x) => [...x, { role: 'agent', mode, text: 'Screen sharing was not started (permission declined or not supported on this device). On phones, screen sharing from the browser is usually unavailable — use a laptop.' }]); }
  };

  const toggleMic = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setMsgs((x) => [...x, { role: 'agent', mode, text: 'Voice input needs Chrome or Edge. Typing works everywhere.' }]); return; }
    if (listening) { try { rec.current?.stop(); } catch { /* */ } setListening(false); return; }
    const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = 'en-US';
    let finalText = '';
    r.onresult = (e: any) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const tr = e.results[i][0].transcript; if (e.results[i].isFinal) { finalText += tr + ' '; heard.current += tr + ' '; } else interim += tr; }
      setInput((finalText + interim).trim());
    };
    r.onend = () => setListening(false);
    r.start(); rec.current = r; setListening(true);
  };

  const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  const btn = 'rounded-xl border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5';
  const lastAgent = [...msgs].reverse().find((x) => x.role === 'agent');

  return (
    <div className="space-y-4">
      {brain && (!brain.ok || brain.hint) && <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-200">{brain.ok ? '' : 'The agent brain is not connected yet. '}{brain.hint}</div>}

      <div className={card}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {MODES.map((x) => <button key={x.id} onClick={() => setMode(x.id)} title={x.hint} className={`rounded-full px-3 py-1 text-sm ${mode === x.id ? 'bg-cyan-500 font-semibold text-black' : 'border border-white/15 text-slate-300'}`}>{x.label}</button>)}
          <span className="text-xs text-slate-500">{MODES.find((x) => x.id === mode)!.hint} Say “start” to act, “keep learning” to learn, “quiz me” for the exam.</span>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <button className={btn} onClick={toggleShare}>{sharing ? '■ Stop sharing screen' : '🖥 Share screen'}</button>
          <label className={`flex items-center gap-1 text-xs ${sharing && mode === 'learn' ? 'text-slate-300' : 'text-slate-600'}`}><input type="checkbox" disabled={!sharing || mode !== 'learn'} checked={watch} onChange={(e) => setWatch(e.target.checked)} />Watch live (looks every 45 s while you speak)</label>
          <button className={btn} onClick={toggleMic}>{listening ? '■ Stop mic' : '🎤 Voice'}</button>
          <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} />Speak replies</label>
          {sharing && <span className="text-xs text-emerald-300">● screen is being shared with the agent — one frame goes to the AI only when you send a message{watch ? ' or on live watch' : ''}.</span>}
        </div>
        {sharing && <video ref={video} muted playsInline className="mb-2 max-h-40 rounded-lg border border-white/10" />}

        <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-xl bg-black/20 p-3">
          {msgs.length === 0 && <p className="text-sm text-slate-500">Start teaching. For example: “Let me teach you how I read gold at the London open…” The agent will restate it, ask questions, and store what it learned. Open your Freehand Canvas or MT5 on the shared screen and talk while you draw.</p>}
          {msgs.map((x, i) => (
            <div key={i} className={x.role === 'user' ? 'text-right' : ''}>
              <div className={`inline-block max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-left text-sm ${x.role === 'user' ? 'bg-cyan-500/15 text-cyan-50' : 'bg-white/[0.06] text-slate-100'}`}>
                {x.text}
                {x.frame && <span className="ml-1 text-xs text-slate-400">📷</span>}
                {x.questions && x.questions.length > 0 && <ul className="mt-2 list-disc pl-5 text-amber-200">{x.questions.map((q, k) => <li key={k}>{q}</li>)}</ul>}
              </div>
              {x.role === 'agent' && (x.confidence || (x.used && x.used.length > 0)) && (
                <div className="mt-1 text-xs text-slate-500">{x.confidence && <>confidence: <b>{x.confidence}</b></>}{x.used && x.used.length > 0 && <> · based on: {x.used.map((id) => notes.find((n) => n.id === id)?.title || 'a note').join(', ')}</>}</div>
              )}
            </div>
          ))}
          {busy && <div className="text-sm text-slate-400">thinking…</div>}
          <div ref={bottom} />
        </div>

        <div className="mt-2 flex gap-2">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} rows={2} className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/60" placeholder={mode === 'learn' ? 'Teach something…' : mode === 'ask' ? 'Ask it a question about what you taught…' : 'Tell it what to build…'} />
          <button disabled={busy || !input.trim()} onClick={() => send(input)} className="rounded-xl bg-cyan-500 px-4 text-sm font-semibold text-black disabled:opacity-40">Send</button>
        </div>
        {lastAgent?.model && <p className="mt-1 text-xs text-slate-600">answered by {lastAgent.model} (free tier). Lessons and screenshots you send are processed by that AI provider.</p>}
      </div>

      {page && (
        <div className={card}>
          <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">{page.title}</h3>
            <span className="space-x-3 text-xs"><button className="text-cyan-300 underline" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([page.html], { type: 'text/html' })); a.download = `${page.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'page'}.html`; a.click(); }}>Download .html</button><button className="text-slate-400 underline" onClick={() => setPage(null)}>Close</button></span></div>
          <iframe title="Built page preview" sandbox="allow-scripts" srcDoc={page.html} className="h-[420px] w-full rounded-lg bg-white" />
          <p className="mt-1 text-xs text-slate-500">Runs in an isolated sandbox. Review the code before publishing it anywhere.</p>
        </div>
      )}

      <div className={card}>
        <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">What the agent knows · {notes.length} notes</h3>
          <span className="space-x-3 text-xs">
            {notes.length > 0 && <button className="text-cyan-300 underline" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' })); a.download = 'prime-agent-memory.json'; a.click(); }}>Export</button>}
            {notes.length > 0 && <button className="text-rose-300 underline" onClick={() => { if (window.confirm('Delete ALL notes the agent has learned? This cannot be undone.')) persist([]); }}>Forget everything</button>}
          </span></div>
        {notes.length === 0 ? <p className="text-sm text-slate-500">Nothing learned yet. Notes live only in this browser — you can read, edit, export or delete every one.</p> : (
          <ul className="space-y-2">{notes.slice(0, 60).map((n) => (
            <li key={n.id} className="rounded-lg border border-white/10 p-2 text-sm">
              <div className="flex items-start justify-between gap-2"><b>{n.title}</b><button className="text-xs text-rose-300" onClick={() => persist(notes.filter((x) => x.id !== n.id))}>Delete</button></div>
              <p className="mt-1 whitespace-pre-wrap text-slate-300">{n.text}</p>
              <p className="mt-1 text-xs text-slate-500">{n.source === 'screen' ? '📷 from screen · ' : ''}{new Date(n.at).toLocaleString()} {n.tags.length ? `· ${n.tags.join(', ')}` : ''}</p>
            </li>))}</ul>)}
      </div>
    </div>
  );
};
export default PrimeAgentChat;
