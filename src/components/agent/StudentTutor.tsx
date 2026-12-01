import React, { useEffect, useRef, useState } from 'react';
import { agentApi } from '../../utils/agentCloud';
import { LANGS, langName, listenOnce, speak, stopSpeaking } from '../../utils/agentVoice';
import { JournalCoach } from './JournalCoach';
import { PlaybookView } from './PlaybookView';

/**
 * Prime Tutor (students): ask Wahab's AI teaching assistant by voice or text, in Urdu or English (and more).
 * Answers come only from Wahab's own lessons. Also: his published playbook and a personal journal coach.
 */
interface Msg { role: 'user' | 'tutor'; text: string; sources?: string[]; covered?: boolean; followUp?: string }
const LKEY = 'primepip_tutor_lang';

export const StudentTutor: React.FC<{ preview?: boolean }> = ({ preview = false }) => {
  const [status, setStatus] = useState<{ on: boolean; lessons: number; playbook: { title: string; chapters: string[] } | null } | null>(null);
  const [tab, setTab] = useState<'ask' | 'book' | 'coach'>('ask');
  const [lang, setLang] = useState(() => { try { return localStorage.getItem(LKEY) || 'ur-PK'; } catch { return 'ur-PK'; } });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(true);
  const [listening, setListening] = useState(false);
  const [talking, setTalking] = useState(false);
  const [err, setErr] = useState('');
  const [book, setBook] = useState<any>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const bottom = useRef<HTMLDivElement | null>(null);

  useEffect(() => { fetch('/api/agent/tutor/status').then((r) => r.json()).then(setStatus).catch(() => setStatus({ on: false, lessons: 0, playbook: null })); }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, busy]);
  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => { if (tab === 'book' && !book) agentApi('/tutor/playbook').then((j) => setBook(j.playbook)).catch((e) => setErr(e.message)); }, [tab, book]);

  const ask = async (q: string) => {
    const t = q.trim(); if (!t || busy) return;
    setMsgs((m) => [...m, { role: 'user', text: t }]); setInput(''); setBusy(true); setErr(''); stopSpeaking();
    try {
      const j = await agentApi('/tutor/ask', { question: t, lang: langName(lang), history: msgs.slice(-6).map((m) => ({ role: m.role, text: m.text })) });
      setMsgs((m) => [...m, { role: 'tutor', text: j.answer, sources: j.sources, covered: j.covered, followUp: j.followUp }]);
      if (voice) void speak(`${j.answer} ${j.followUp || ''}`, lang, setTalking);
    } catch (e: any) { setErr(e?.message || 'The tutor could not answer.'); }
    setBusy(false);
  };
  const mic = async () => {
    if (listening) { stopRef.current(); return; }
    stopSpeaking(); setListening(true); setErr('');
    try { const l = listenOnce(lang, setInput); stopRef.current = l.stop; const heard = await l.promise; setListening(false); if (heard) void ask(heard); }
    catch (e: any) { setListening(false); setErr(e?.message || 'Voice input failed.'); }
  };

  const ur = lang.startsWith('ur');
  const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  if (status && !status.on && !preview) return (
    <div className={`${card} mx-auto max-w-2xl text-center text-white`}><div className="text-3xl">🎓</div><h2 className="mt-2 text-lg font-bold">Prime Tutor is coming soon</h2><p className="mt-1 text-sm text-slate-400">Wahab is still teaching the tutor. When he opens it, you can ask questions about his method by voice in Urdu or English.</p></div>
  );
  return (
    <div className="mx-auto max-w-4xl space-y-3 p-3 text-white" data-testid="student-tutor">
      {!preview && <div><h1 className="text-xl font-bold">🎓 Prime Tutor <span className="ml-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">Wahab's AI teaching assistant</span></h1>
        <p className="mt-1 text-sm text-slate-400">Ask anything about Wahab's method by voice or text. Answers come only from his own lessons ({status?.lessons ?? 0} so far). It never gives signals.</p></div>}
      <div className="flex flex-wrap items-center gap-2">
        {([['ask', ur ? '💬 سوال پوچھیں' : '💬 Ask'], ['book', '📘 Playbook'], ['coach', ur ? '🎯 میری ٹریڈز کا جائزہ' : '🎯 Review my trades']] as const).map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={`rounded-full px-4 py-1.5 text-sm ${tab === id ? 'bg-emerald-400 font-bold text-black' : 'border border-white/15 text-slate-300'}`}>{l}</button>)}
        <select value={lang} onChange={(e) => { setLang(e.target.value); try { localStorage.setItem(LKEY, e.target.value); localStorage.setItem('primepip_agent_lang', e.target.value); } catch { /* */ } }} className="ml-auto rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm">{LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
      </div>
      {err && <p className="text-sm text-rose-300">{err}</p>}

      {tab === 'ask' && (
        <div className={card}>
          <div className="max-h-[440px] min-h-[220px] space-y-3 overflow-y-auto rounded-xl bg-black/20 p-3">
            {msgs.length === 0 && <div className="text-sm text-slate-400" dir="auto">{ur ? 'مثال: "لندن بریک آؤٹ کب لیتے ہیں؟" یا "اسٹاپ لاس کہاں لگائیں؟" — مائیک دبا کر بولیں۔' : 'Try: "When do we take the London breakout?" or "Where does the stop go?" Tap the mic and speak.'}
              {status?.playbook && <div className="mt-2 flex flex-wrap gap-1.5">{status.playbook.chapters.slice(0, 6).map((c) => <button key={c} onClick={() => ask(ur ? `${c} سمجھائیں` : `Explain: ${c}`)} className="rounded-full border border-emerald-400/30 px-2.5 py-1 text-xs text-emerald-200">{c}</button>)}</div>}</div>}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
                <div dir="auto" className={`inline-block max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-left text-sm ${m.role === 'user' ? 'bg-emerald-500/15' : m.covered === false ? 'border border-amber-400/30 bg-amber-500/10' : 'bg-white/[0.06]'}`}>
                  {m.text}{m.followUp && <div className="mt-2 text-emerald-200">❓ {m.followUp}</div>}
                </div>
                {m.sources && m.sources.length > 0 && <div className="mt-1 text-[11px] text-slate-500">from Wahab's lessons: {m.sources.join(' · ')}</div>}
              </div>
            ))}
            {busy && <div className="text-sm text-slate-400">{ur ? 'سوچ رہا ہے…' : 'thinking…'}</div>}
            <div ref={bottom} />
          </div>
          <div className="mt-2 flex items-end gap-2">
            <button onClick={mic} className={`h-11 w-11 shrink-0 rounded-full text-lg ${listening ? 'animate-pulse bg-rose-500' : 'bg-emerald-400 text-black'}`} aria-label="Speak">{listening ? '■' : '🎤'}</button>
            <textarea dir="auto" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(input); } }} rows={2} placeholder={ur ? 'یہاں لکھیں یا مائیک دبا کر بولیں…' : 'Type, or tap the mic and speak…'} className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none focus:border-emerald-400/60" />
            <button disabled={busy || !input.trim()} onClick={() => ask(input)} className="h-11 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-black disabled:opacity-40">{ur ? 'بھیجیں' : 'Send'}</button>
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-400">
            <label className="flex items-center gap-1"><input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); if (!e.target.checked) stopSpeaking(); }} />{ur ? 'جواب آواز میں سنیں' : 'Speak answers'}</label>
            {talking && <button onClick={() => { stopSpeaking(); setTalking(false); }} className="text-rose-300 underline">✋ stop</button>}
            <span className="ml-auto">Education only, not financial advice.</span>
          </div>
        </div>
      )}
      {tab === 'book' && <div className={card}>{book ? <PlaybookView book={book} lang={lang} /> : <p className="text-sm text-slate-400">{err ? '' : 'Loading the playbook…'}</p>}</div>}
      {tab === 'coach' && <div className={card}><JournalCoach student /></div>}
    </div>
  );
};
export default StudentTutor;
