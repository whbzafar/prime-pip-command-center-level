import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadNotes, saveNotes, retrieve, parseCommand, type Note } from '../utils/agentMemory';
import { pullMemory, queuePush, markDeleted, mergeById, onSyncStatus } from '../utils/agentCloud';

type Mode = 'auto' | 'learn' | 'ask' | 'act';
interface Msg { role: 'user' | 'agent'; text: string; mode: Mode; questions?: string[]; used?: string[]; confidence?: string | null; model?: string; frame?: boolean }
interface Props { onRule: (rule: any) => void; onRunBacktest: () => void }

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Live', hint: 'Just talk. It decides: learn what you teach, answer questions, or do what you ask, right away.' },
  { id: 'learn', label: 'Learn', hint: 'Teach it. It restates, asks questions and stores notes.' },
  { id: 'ask', label: 'Exam', hint: 'Test it. It answers only from what you taught and admits gaps.' },
  { id: 'act', label: 'Act', hint: 'Tell it to build: a rule to backtest, or a web page.' },
];
const LANGS: { code: string; name: string }[] = [
  ['en-US', 'English'], ['ur-PK', 'اردو Urdu'], ['hi-IN', 'हिन्दी Hindi'], ['pa-IN', 'ਪੰਜਾਬੀ Punjabi'], ['ar-SA', 'العربية Arabic'], ['fa-IR', 'فارسی Persian'], ['bn-BD', 'বাংলা Bengali'],
  ['ta-IN', 'தமிழ் Tamil'], ['te-IN', 'తెలుగు Telugu'], ['mr-IN', 'मराठी Marathi'], ['gu-IN', 'ગુજરાતી Gujarati'], ['tr-TR', 'Türkçe Turkish'], ['es-ES', 'Español Spanish'], ['fr-FR', 'Français French'],
  ['de-DE', 'Deutsch German'], ['it-IT', 'Italiano Italian'], ['pt-BR', 'Português Portuguese'], ['ru-RU', 'Русский Russian'], ['uk-UA', 'Українська Ukrainian'], ['pl-PL', 'Polski Polish'], ['nl-NL', 'Nederlands Dutch'],
  ['id-ID', 'Indonesia Indonesian'], ['ms-MY', 'Melayu Malay'], ['vi-VN', 'Tiếng Việt Vietnamese'], ['th-TH', 'ไทย Thai'], ['zh-CN', '中文 Chinese'], ['ja-JP', '日本語 Japanese'], ['ko-KR', '한국어 Korean'],
  ['sw-KE', 'Kiswahili Swahili'], ['he-IL', 'עברית Hebrew'], ['el-GR', 'Ελληνικά Greek'], ['sv-SE', 'Svenska Swedish'], ['ro-RO', 'Română Romanian'], ['fil-PH', 'Filipino'],
].map(([code, name]) => ({ code, name }));
const LANG_KEY = 'primepip_agent_lang';
type Status = 'idle' | 'listening' | 'thinking' | 'speaking';
interface Step { at: number; icon: string; text: string }
const AUTO_EVERY_MS = 45_000;
const AUTO_MAX = 30;

export const PrimeAgentChat: React.FC<Props> = ({ onRule, onRunBacktest }) => {
  const [mode, setMode] = useState<Mode>('auto');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [brain, setBrain] = useState<{ ok: boolean; hint?: string | null } | null>(null);
  const [page, setPage] = useState<{ title: string; html: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [watch, setWatch] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [autoCount, setAutoCount] = useState(0);
  const [lang, setLang] = useState<string>(() => { try { return localStorage.getItem(LANG_KEY) || 'en-US'; } catch { return 'en-US'; } });
  const [convo, setConvo] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [steps, setSteps] = useState<Step[]>([]);
  const langRef = useRef(lang); langRef.current = lang;
  const convoRef = useRef(false);
  const silence = useRef<any>(null);
  const noVoiceWarned = useRef(false);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const speakId = useRef(0);
  const log = (icon: string, text: string) => setSteps((x) => [{ at: Date.now(), icon, text }, ...x].slice(0, 14));
  const langName = () => (LANGS.find((l) => l.code === langRef.current)?.name || 'English').replace(/^[^A-Za-z]*\s*/, '');
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<any>(null);
  const heard = useRef('');           // speech heard since the last send
  const bottom = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);

  useEffect(() => { fetch('/api/agent/status').then((r) => r.json()).then((j) => setBrain({ ok: !!j.brain, hint: j.hint || j.error })).catch(() => setBrain({ ok: false, hint: 'Could not reach the server.' })); }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); try { rec.current?.stop(); } catch { /* */ } window.speechSynthesis?.cancel(); convoRef.current = false; clearTimeout(silence.current); }, []);

  const [sync, setSync] = useState('');
  useEffect(() => onSyncStatus(setSync), []);
  useEffect(() => { const h = () => setNotes(loadNotes()); window.addEventListener('ppfx-notes-changed', h); return () => window.removeEventListener('ppfx-notes-changed', h); }, []);
  useEffect(() => { void pullMemory().then((m) => { if (!m) return; setNotes((local) => { const merged = mergeById(local, m.notes || []); saveNotes(merged); if (merged.length !== (m.notes || []).length) queuePush({ notes: merged }); return merged; }); }); }, []);
  const persist = (n: Note[]) => { const gone = notes.filter((x) => !n.some((y) => y.id === x.id)).map((x) => x.id); markDeleted('note', gone); queuePush({ notes: n }); setNotes(n); if (!saveNotes(n)) setMsgs((m) => [...m, { role: 'agent', mode: 'learn', text: 'Warning: this browser refused to store more notes (storage full). Export your notes and delete old ones.' }]); };

  const grab = (): string | undefined => {
    const v = video.current; if (!v || !v.videoWidth) return undefined;
    const w = Math.min(1280, v.videoWidth), h = Math.round((v.videoHeight * w) / v.videoWidth);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(v, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.6);
  };

  const pickVoice = (): SpeechSynthesisVoice | null => {
    const vs = window.speechSynthesis?.getVoices?.() || []; const base = langRef.current.split('-')[0].toLowerCase();
    return vs.find((v) => v.lang.toLowerCase() === langRef.current.toLowerCase()) || vs.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
  };
  /** Speak a reply out loud: the first sentence starts at once while the rest is prepared (natural server voice, device voice as backup). */
  const fetchVoice = (text: string) => fetch('/api/agent/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: langRef.current }) })
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))));
  const speakText = async (text: string) => {
    const clean = text.replace(/https?:\/\/\S+/g, '').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900);
    if (!clean) { afterTurn(); return; }
    const id = ++speakId.current;
    setStatus('speaking');
    const m = /^(.{12,220}?[.!?۔؟])\s+(.+)$/.exec(clean);
    const parts = m ? [m[1], m[2]] : [clean];
    const blobs = parts.map((p) => fetchVoice(p));
    blobs.forEach((b) => b.catch(() => undefined));
    const play = (blob: Blob) => new Promise<void>((resolve, reject) => {
      const url = URL.createObjectURL(blob); const a = audioEl.current || new Audio(); audioEl.current = a;
      a.src = url; a.onended = () => { URL.revokeObjectURL(url); resolve(); }; a.onerror = () => { URL.revokeObjectURL(url); reject(new Error('audio')); };
      a.play().catch(reject);
    });
    try {
      for (const b of blobs) { const blob = await b; if (id !== speakId.current) return; await play(blob); if (id !== speakId.current) return; }
      afterTurn();
    } catch { if (id === speakId.current) deviceSpeak(clean, id); }
  };
  const deviceSpeak = (text: string, id: number) => {
    const synth = window.speechSynthesis; const v = pickVoice();
    if (!synth || !v) { if (!noVoiceWarned.current) { noVoiceWarned.current = true; log('🔇', 'The voice service did not answer and no device voice exists for this language, so this reply is text only.'); } afterTurn(); return; }
    const u = new SpeechSynthesisUtterance(text.slice(0, 700)); u.voice = v; u.lang = v.lang;
    u.onend = () => { if (id === speakId.current) afterTurn(); }; u.onerror = () => { if (id === speakId.current) afterTurn(); };
    synth.cancel(); synth.speak(u);
  };
  /** Stop talking now (you interrupt it); in live talk it goes straight back to listening. */
  const interrupt = () => { speakId.current++; try { audioEl.current?.pause(); } catch { /* */ } window.speechSynthesis?.cancel(); afterTurn(); };
  const afterTurn = () => { if (convoRef.current) listenTurn(); else setStatus('idle'); };

  /** One spoken turn: listen until you pause, send it, speak the answer, listen again. */
  const listenTurn = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR || !convoRef.current) return;
    const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = langRef.current;
    let text = '', sent = false;
    const flush = () => { if (sent) return; sent = true; try { r.stop(); } catch { /* */ } const t = text.trim(); if (t) { setListening(false); void sendRef.current(t, { forceMode: undefined }); } };
    r.onresult = (e: any) => {
      let interim = ''; text = '';
      for (let i = 0; i < e.results.length; i++) { const tr = e.results[i][0].transcript; if (e.results[i].isFinal) text += tr + ' '; else interim += tr; }
      setInput((text + interim).trim()); clearTimeout(silence.current); silence.current = setTimeout(flush, 1800);
    };
    r.onerror = (e: any) => { if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') { convoRef.current = false; setConvo(false); setListening(false); setStatus('idle'); log('🎤', 'Microphone permission was declined.'); } };
    r.onend = () => { clearTimeout(silence.current); if (!sent && convoRef.current && !busyRef.current) setTimeout(listenTurn, 300); };
    try { r.start(); rec.current = r; setListening(true); setStatus('listening'); } catch { /* already started */ }
  };
  const toggleConvo = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (convo) { convoRef.current = false; setConvo(false); clearTimeout(silence.current); try { rec.current?.stop(); } catch { /* */ } speakId.current++; try { audioEl.current?.pause(); } catch { /* */ } window.speechSynthesis?.cancel(); setListening(false); setStatus('idle'); log('⏹', 'Live talk ended'); return; }
    if (!SR) { setMsgs((x) => [...x, { role: 'agent', mode, text: 'Live voice needs Chrome or Edge (on phone: Chrome). Typing works everywhere, in any language.' }]); return; }
    convoRef.current = true; setConvo(true); setSpeak(true); log('🎙', `Live talk started in ${langName()}`);
    window.speechSynthesis?.getVoices?.();
    // unlock audio playback inside the click so spoken replies are allowed by the browser
    try { const a = audioEl.current || new Audio(); audioEl.current = a; a.src = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRBqpAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'; void a.play().catch(() => undefined); } catch { /* */ }
    if (sharing) log('🖥', 'Your screen is shared: every question you speak includes what is on screen.');
    listenTurn();
  };

  const send = useCallback(async (text: string, opts: { auto?: boolean; forceMode?: Mode } = {}) => {
    const t = text.trim(); if (!t || busyRef.current) return;
    let m = opts.forceMode ?? mode;
    const cmd = opts.auto || m === 'auto' ? null : parseCommand(t);
    if (cmd) { setMode(cmd); m = cmd; }
    const image = sharing ? grab() : undefined;
    setMsgs((x) => [...x, { role: 'user', text: opts.auto ? `(watching your screen) ${t}` : t, mode: m, frame: !!image }]);
    setInput(''); busyRef.current = true; setBusy(true); heard.current = ''; setStatus('thinking'); log('👂', `Heard: ${t.slice(0, 90)}`);
    try {
      const memory = retrieve(notes, `${t} ${msgs.slice(-2).map((x) => x.text).join(' ')}`, 6).map((n) => ({ id: n.id, title: n.title, text: n.text }));
      const history = msgs.slice(-8).map((x) => ({ role: x.role, text: x.text }));
      const j = await fetch('/api/agent/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: m, message: cmd ? (cmd === 'act' ? 'Start now: perform what we discussed.' : cmd === 'learn' ? 'Keep learning; just absorb what I show you.' : 'Test me on what I taught you.') : t, memory, history, image, lang: langName() }) }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error || 'The agent could not answer.');
      let reply: string = (j.notice ? `ℹ ${j.notice}\n\n` : '') + (j.reply || '');
      log('🧠', `Understood (${j.model || 'AI'})`);
      const saved: Note[] = [];
      for (const a of j.actions || []) {
        if (a.type === 'save_lesson') saved.push({ id: `${Date.now()}-${saved.length}`, title: a.title, text: a.text, tags: a.tags || [], at: Date.now(), source: image ? 'screen' : 'taught' });
        else if (a.type === 'make_rule') { onRule(a.rule); log('⚙️', `Built rule: ${a.rule.name}`); reply += `\n\n✔ Rule “${a.rule.name}” loaded in the Rule lab.`; }
        else if (a.type === 'run_backtest') { onRunBacktest(); log('▶️', 'Running the backtest in the Rule lab'); reply += '\n✔ Backtest started in the Rule lab.'; }
        else if (a.type === 'start_watch') { window.dispatchEvent(new Event('ppfx-agent-watch')); log('📡', 'Started Live Market Watch'); reply += '\n\n📡 Live Market Watch started.'; }
        else if (a.type === 'build_page') { setPage({ title: a.title, html: a.html }); log('🌐', `Built page: ${a.title}`); reply += `\n\n✔ Built “${a.title}” — preview below.`; }
      }
      if (saved.length) { log('💾', `Learned: ${saved.map((s) => s.title).join(' · ')}`); persist([...saved, ...notes]); reply += `\n\n💾 Stored ${saved.length} note${saved.length > 1 ? 's' : ''}: ${saved.map((s) => s.title).join(' · ')}`; }
      setMsgs((x) => [...x, { role: 'agent', mode: m, text: reply, questions: j.questions, used: j.usedNotes, confidence: j.confidence, model: j.model }]);
      log('💬', 'Replied');
      if (speak || convoRef.current) speakText(reply.replace(/[✔💾ℹ]/g, '').replace(/\*+/g, '')); else afterTurn();
    } catch (e: any) {
      setMsgs((x) => [...x, { role: 'agent', mode: m, text: `⚠ ${e?.message || 'Something failed.'} Nothing was changed.` }]); log('⚠️', e?.message || 'Something failed'); afterTurn();
    }
    busyRef.current = false; setBusy(false); if (!convoRef.current) setStatus('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, notes, msgs, sharing, speak, onRule, onRunBacktest, lang]);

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
    const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = langRef.current;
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

        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-500/[0.06] p-2.5 text-sm">
          <button data-testid="agent-live-talk" onClick={toggleConvo} className={`rounded-xl px-4 py-2 font-bold ${convo ? 'bg-rose-500 text-white' : 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-black'}`}>{convo ? '■ End live talk' : '🎙 Start live talk'}</button>
          <label className="flex items-center gap-1.5 text-xs text-slate-300">Language
            <select data-testid="agent-lang" value={lang} onChange={(e) => { setLang(e.target.value); try { localStorage.setItem(LANG_KEY, e.target.value); } catch { /* */ } noVoiceWarned.current = false; }} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm text-white">
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select></label>
          <span data-testid="agent-status" className={`ml-auto rounded-full px-3 py-1 text-xs font-bold ${status === 'listening' ? 'bg-emerald-400/20 text-emerald-300' : status === 'thinking' ? 'bg-amber-400/20 text-amber-200' : status === 'speaking' ? 'bg-cyan-400/20 text-cyan-200' : 'bg-white/5 text-slate-400'}`}>
            {status === 'listening' ? '● Listening…' : status === 'thinking' ? '◌ Thinking…' : status === 'speaking' ? '🔊 Speaking…' : 'Ready'}</span>
          {status === 'speaking' && <button onClick={interrupt} className="rounded-lg border border-rose-400/50 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-100">✋ Interrupt</button>}
          <button disabled={busy} onClick={() => send(langRef.current.startsWith('ur') ? 'میرا ٹیسٹ لو: جو میں نے سکھایا اس پر مجھ سے ایک سوال پوچھو۔' : 'Quiz me: ask me one question about what I taught you' + (sharing ? ' or about my screen.' : '.'))} className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-100 disabled:opacity-40">🎓 Quiz me</button>
          {sharing && <button disabled={busy} onClick={() => send(langRef.current.startsWith('ur') ? 'میری اسکرین پر کیا نظر آ رہا ہے؟ مختصر بتاؤ اور پھر مجھ سے ایک سوال پوچھو۔' : 'What do you see on my screen right now? Explain briefly, then ask me one question about it.')} className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-100 disabled:opacity-40">👁 Explain my screen</button>}
          <p className="w-full text-[11.5px] text-slate-400">Talk or type in any language. It learns what you teach, answers questions and does what you ask right away. Voice needs Chrome or Edge and a voice for your language installed on the device.</p>
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <button className={btn} onClick={toggleShare}>{sharing ? '■ Stop sharing screen' : '🖥 Share screen'}</button>
          <label className={`flex items-center gap-1 text-xs ${sharing && mode === 'learn' ? 'text-slate-300' : 'text-slate-600'}`}><input type="checkbox" disabled={!sharing || mode !== 'learn'} checked={watch} onChange={(e) => setWatch(e.target.checked)} />Watch live (looks every 45 s while you speak)</label>
          <button className={btn} onClick={toggleMic}>{listening ? '■ Stop mic' : '🎤 Voice'}</button>
          <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} />Speak replies</label>
          {sharing && <span className="text-xs text-emerald-300">● screen is being shared with the agent — one frame goes to the AI only when you send a message{watch ? ' or on live watch' : ''}.</span>}
        </div>
        {sharing && <video ref={video} muted playsInline className="mb-2 max-h-40 rounded-lg border border-white/10" />}

        {steps.length > 0 && (
          <div data-testid="agent-activity" className="mb-2 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.05] p-2.5">
            <div className="mb-1 text-[11px] font-bold uppercase tracking-widest text-emerald-300">Live activity — what the agent is doing</div>
            <ul className="max-h-36 space-y-0.5 overflow-y-auto text-[12.5px] text-slate-200">
              {steps.map((st, i) => <li key={st.at + '-' + i} dir="auto"><span className="text-slate-500">{new Date(st.at).toLocaleTimeString()}</span> {st.icon} {st.text}</li>)}
            </ul>
          </div>
        )}

        <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-xl bg-black/20 p-3">
          {msgs.length === 0 && <p className="text-sm text-slate-500">Start teaching. For example: “Let me teach you how I read gold at the London open…” The agent will restate it, ask questions, and store what it learned. Open your Freehand Canvas or MT5 on the shared screen and talk while you draw.</p>}
          {msgs.map((x, i) => (
            <div key={i} className={x.role === 'user' ? 'text-right' : ''}>
              <div dir="auto" className={`inline-block max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-left text-sm ${x.role === 'user' ? 'bg-cyan-500/15 text-cyan-50' : 'bg-white/[0.06] text-slate-100'}`}>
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
          <textarea dir="auto" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} rows={2} className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/60" placeholder={mode === 'learn' ? 'Teach something…' : mode === 'ask' ? 'Ask it a question about what you taught…' : 'Tell it what to build…'} />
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
        <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">What the agent knows · {notes.length} notes <span className="ml-1 text-xs font-normal text-slate-500">☁ {sync || 'connecting…'}</span></h3>
          <span className="space-x-3 text-xs">
            {notes.length > 0 && <button className="text-cyan-300 underline" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' })); a.download = 'prime-agent-memory.json'; a.click(); }}>Export</button>}
            {notes.length > 0 && <button className="text-rose-300 underline" onClick={() => { if (window.confirm('Delete ALL notes the agent has learned? This cannot be undone.')) persist([]); }}>Forget everything</button>}
          </span></div>
        {notes.length === 0 ? <p className="text-sm text-slate-500">Nothing learned yet. Notes are saved to your account (synced across your phone and PC) with a backup in this browser. You can read, export or delete every one.</p> : (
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
