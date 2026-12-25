import { RichText } from './RichText';
import { useAppTester } from './appTester';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { tradesForTeam } from './PrimeTeam';

/** PRIME MISSION — a whole job for Prime himself: he plans, works with every module he has, and shows the evidence for each requirement. Admin only. */
type Status = 'planning' | 'running' | 'paused' | 'awaiting_input' | 'interrupted' | 'succeeded' | 'incomplete' | 'failed' | 'stopped';
interface Requirement { id: string; text: string; status: 'open' | 'met' | 'unmet' | 'unknown'; evidence: string[]; why: string }
interface Step { id: string; title: string; uses: string[]; after: string[]; status: 'waiting' | 'running' | 'done' | 'failed' | 'skipped'; result: string; actions: number }
interface Mission { id: string; goal: string; status: Status; requirements: Requirement[]; steps: Step[]; evidence: { id: string; step: string; tool: string; asked: string; text: string }[]; log: { at: number; text: string }[]; question: string | null; actions: number; answer: string | null; error: string | null; files: { id: string; name: string }[]; pending: { step: string; run: string; at: number; tool: string; args: any; why: string }[]; now: { step: string; tool: string }[]; limits: { actions: number; minutes: number; plans: number } }
interface Module { id: string; name: string; does: string; ready: boolean }
interface Row { id: string; goal: string; status: Status; startedAt: number; met: number; of: number }

const call = async (path: string, method = 'GET', body?: unknown) => {
  const r = await fetch(`/api/agent/core/mission${path}`, { method, credentials: 'include', signal: AbortSignal.timeout(30_000), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'The server did not answer. Please try again.'); return j;
};
const LIVE: Status[] = ['planning', 'running', 'paused', 'awaiting_input'];
const STATUS: Record<Status, string> = { planning: 'Making a plan', running: 'Working', paused: 'Paused', awaiting_input: 'Prime has a question', interrupted: 'Interrupted by a restart', succeeded: 'Finished, everything proven', incomplete: 'Finished, something is still open', failed: 'Could not finish', stopped: 'Stopped' };
const tone = (s: Status) => (s === 'succeeded' ? 'text-emerald-300' : LIVE.includes(s) ? 'text-cyan-200' : s === 'incomplete' || s === 'interrupted' ? 'text-amber-200' : 'text-rose-300');
const MARK: Record<Requirement['status'], [string, string, string]> = { met: ['✓', 'Proven', 'text-emerald-300'], unmet: ['✕', 'Not met', 'text-rose-300'], unknown: ['?', 'Not proven', 'text-amber-200'], open: ['○', 'Open', 'text-slate-400'] };
const STEP: Record<Step['status'], [string, string]> = { waiting: ['Waiting', 'text-slate-400'], running: ['Working', 'text-cyan-200'], done: ['Done', 'text-emerald-300'], failed: ['Did not work', 'text-rose-300'], skipped: ['Not needed', 'text-slate-500'] };
const words = (tool: string) => tool.replace(/_/g, ' ');
const EXAMPLE = 'Find out what moves gold this week, test an EMA 20/50 cross on H1, and make me a one-page PDF with both, sources included';
/** Plain text with working links; nothing from an answer is ever treated as page code. */
const Linked: React.FC<{ text: string }> = ({ text }) => <>{text.split(/(https:\/\/[^\s)\]>"']+)/g).map((p, i) => p.startsWith('https://') ? <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="break-all text-cyan-300 underline">{p.length > 60 ? `${p.slice(0, 57)}…` : p}</a> : <React.Fragment key={i}>{p}</React.Fragment>)}</>;

export const PrimeMission: React.FC = () => {
  const [open, setOpen] = useState(false); const [modules, setModules] = useState<Module[]>([]); const [rows, setRows] = useState<Row[]>([]); const [model, setModel] = useState(true); const [goal, setGoal] = useState('');
  const [m, setM] = useState<Mission | null>(null); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const box = useRef<HTMLElement>(null);
  const live = !!m && LIVE.includes(m.status); useAppTester(live); const running = live || rows.some(r => LIVE.includes(r.status));
  const load = useCallback(async () => { try { const has = (await tradesForTeam()).length > 0; const r = await call(has ? '?trades=1' : ''); setModules(r.modules); setRows(r.missions); setModel(r.model); return r.missions as Row[]; } catch (e: any) { setErr(e.message); return []; } }, []);
  const show = useCallback(async (id: string) => { try { setM((await call(`/${id}`)).mission); setErr(''); } catch (e: any) { setErr(e.message); } }, []);
  useEffect(() => { if (!open) return; void load().then(list => { const on = list.find(r => LIVE.includes(r.status) || r.status === 'interrupted'); if (on) void show(on.id); }); }, [open, load, show]);
  // Started by voice or in the chat: show that mission here.
  useEffect(() => { const on = (e: Event) => { const x = (e as CustomEvent).detail as Mission; if (!x?.id) return; setOpen(true); setM(x); setTimeout(() => box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }; window.addEventListener('ppfx-prime-mission', on); return () => window.removeEventListener('ppfx-prime-mission', on); }, []);
  useEffect(() => { if (!m || !live) return; const t = setInterval(() => { void call(`/${m.id}`).then(r => { setM(r.mission); if (!LIVE.includes(r.mission.status)) void load(); }).catch(() => undefined); }, 1500); return () => clearInterval(t); }, [m?.id, live, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { setM((await call('/start', 'POST', { goal, trades: await tradesForTeam() })).mission); setGoal(''); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } };
  const act = async (path: string, body?: unknown) => { if (!m) return; try { setM((await call(`/${m.id}/${path}`, 'POST', body ?? {})).mission); setErr(''); if (path === 'say') setNote(''); } catch (x: any) { setErr(x.message); } };
  const remove = async (id: string) => { try { await call(`/${id}`, 'DELETE'); if (m?.id === id) setM(null); void load(); } catch (x: any) { setErr(x.message); } };
  const off = modules.filter(x => !x.ready); const nameOf = (id: string) => modules.find(x => x.id === id)?.name ?? id;
  return <section ref={box} className="scroll-mt-24 rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/[0.07] to-transparent p-4" data-testid="prime-mission">
    <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="mission-toggle">
      <span><b className="text-cyan-200">Prime Mission</b> <span className="text-sm text-slate-400">— give Prime a whole job; he does it himself with all his tools and proves the result</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="mt-3 space-y-3 text-sm">
      {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
      {!model && <p className="rounded bg-amber-500/15 p-2 text-amber-100">No AI model is connected, so Prime cannot plan yet. Connect one under Prime Models below.</p>}
      {!live && <form onSubmit={start} className="space-y-2">
        <label><span className="sr-only">Goal for Prime</span><textarea value={goal} onChange={e => setGoal(e.target.value)} rows={3} maxLength={3000} placeholder={EXAMPLE} dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 outline-none focus:border-cyan-300" data-testid="mission-goal" /></label>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={busy || running || goal.trim().length < 5 || !model} className="rounded-lg bg-cyan-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-40" data-testid="mission-start">{busy ? 'Starting…' : 'Start the mission'}</button>
          {!goal && <button type="button" onClick={() => setGoal(EXAMPLE)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 hover:border-cyan-300">Use the example</button>}
        </div>
        {modules.length > 0 && <p className="text-xs leading-relaxed text-slate-400" data-testid="mission-modules">He can use: {modules.filter(x => x.ready).map(x => x.name).join(', ')}.{off.length > 0 && ` Not ready now: ${off.map(x => x.name).join(', ')}.`}{off.some(x => x.id === 'files' || x.id === 'screen') && ' Start Prime Companion on your computer to add it.'} Anything that changes something on your computer waits for your yes.</p>}
      </form>}
      {m && <div className="space-y-3 rounded-xl border border-white/10 p-3" data-testid="mission-run">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span role="status" className={`font-semibold ${tone(m.status)}`} data-testid="mission-status">{STATUS[m.status]}</span><span className="text-xs text-slate-400">{m.actions} of at most {m.limits.actions} actions</span>
          <span className="ml-auto flex gap-2">{(m.status === 'running' || m.status === 'planning') && <button type="button" onClick={() => void act('pause')} className="rounded-lg border border-white/20 px-3 py-1 text-xs">Pause</button>}
            {(m.status === 'paused' || m.status === 'interrupted') && <button type="button" onClick={() => void tradesForTeam().then(trades => act('resume', { trades }))} className="rounded-lg bg-cyan-400 px-3 py-1 text-xs font-bold text-slate-950">Go on</button>}
            {live && <button type="button" onClick={() => void act('stop')} className="rounded-lg border border-rose-400/50 px-3 py-1 text-xs text-rose-200">Stop</button>}
            {!live && <button type="button" onClick={() => setM(null)} className="rounded-lg border border-white/20 px-3 py-1 text-xs">Close</button>}</span></div>
        <p className="text-slate-300" dir="auto">{m.goal}</p>
        {m.pending.map(p => <div key={p.run} className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3" data-testid="mission-pending">
          <p className="font-semibold text-amber-100">Allow this action?</p><p className="mt-1 text-slate-200" dir="auto">{p.why}</p><p className="mt-1 text-xs text-slate-300">{words(p.tool)}</p><code className="mt-1 block max-h-40 overflow-y-auto whitespace-pre-wrap break-all text-xs text-slate-300">{JSON.stringify(p.args, null, 1).slice(0, 3000)}</code>
          <div className="mt-2 flex gap-2"><button type="button" onClick={() => void act('approve', { run: p.run, at: p.at, approve: true })} className="rounded-lg bg-emerald-400 px-4 py-1.5 font-bold text-slate-950">Allow this once</button><button type="button" onClick={() => void act('approve', { run: p.run, at: p.at, approve: false })} className="rounded-lg border border-white/20 px-4 py-1.5">Decline</button></div>
        </div>)}
        {m.question && <p className="rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3 font-semibold text-cyan-50" dir="auto" data-testid="mission-question">{m.question}</p>}
        {live && <form onSubmit={e => { e.preventDefault(); if (note.trim()) void act('say', { text: note }); }} className="flex gap-2"><label className="flex-1"><span className="sr-only">{m.question ? 'Your answer' : 'New instruction'}</span><input value={note} onChange={e => setNote(e.target.value)} placeholder={m.question ? 'Write your answer' : 'Change direction: write a new instruction'} dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 outline-none focus:border-cyan-300" data-testid="mission-note" /></label><button className="rounded-lg border border-white/20 px-4 disabled:opacity-40" disabled={!note.trim()}>Send</button></form>}
        {m.answer && <div className="rounded-xl bg-black/30 p-4" data-testid="mission-answer"><RichText text={m.answer} /></div>}
        {m.error && <p className="text-rose-200">{m.error}</p>}
        {m.files.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="Files">{m.files.map(f => <li key={f.id}><a href={`/api/agent/core/artifacts/${f.id}/file?download=1`} className="inline-block rounded-lg border border-emerald-400/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:border-emerald-300">Download {f.name}</a></li>)}</ul>}
        {m.requirements.length > 0 && <div><h4 className="text-xs font-bold text-slate-300">What must be true at the end</h4><ul className="mt-1.5 space-y-1.5">{m.requirements.map(r => <li key={r.id} className="flex gap-2" dir="auto"><span aria-hidden className={`w-4 shrink-0 text-center font-bold ${MARK[r.status][2]}`}>{MARK[r.status][0]}</span><span className="min-w-0"><span className="text-slate-100">{r.text}</span> <span className={`text-xs ${MARK[r.status][2]}`}>{MARK[r.status][1]}</span>{r.why && <span className="block text-xs text-slate-400">{r.why}{r.evidence.length > 0 && ` (${r.evidence.join(', ')})`}</span>}</span></li>)}</ul></div>}
        {m.steps.length > 0 && <div><h4 className="text-xs font-bold text-slate-300">Steps</h4><ol className="mt-1.5 space-y-2">{m.steps.map(s => { const now = m.now.find(x => x.step === s.id); return <li key={s.id} className="border-l-2 border-white/10 pl-3" dir="auto"><span className="text-slate-100"><b className="text-slate-400">{s.id}</b> {s.title}</span><span className="block text-xs text-slate-400"><span className={STEP[s.status][1]}>{STEP[s.status][0]}</span>{now?.tool ? `: ${words(now.tool)}` : ''} · {s.uses.map(nameOf).join(', ')}{s.after.length > 0 && ` · after ${s.after.join(', ')}`}</span>
          {s.result && <details className="mt-1 text-xs"><summary className="cursor-pointer text-slate-400">Result of this step</summary><div className="mt-1 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/30 p-2 text-slate-200"><Linked text={s.result} /></div></details>}</li>; })}</ol></div>}
        {(m.evidence.length > 0 || m.log.length > 0) && <details className="text-xs text-slate-400"><summary className="cursor-pointer">Evidence and log ({m.evidence.length} results)</summary><ol className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">{m.evidence.map(e => <li key={e.id} className="break-words" dir="auto"><b className="text-slate-300">{e.id} · {e.step} · {words(e.tool)}</b> {e.text}</li>)}</ol><ol className="mt-2 max-h-52 space-y-1 overflow-y-auto border-t border-white/10 pt-2">{m.log.map((x, i) => <li key={i} dir="auto"><time className="text-slate-500">{new Date(x.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time> {x.text}</li>)}</ol></details>}
      </div>}
      {rows.filter(r => r.id !== m?.id).length > 0 && <details className="text-xs text-slate-400"><summary className="cursor-pointer">Earlier missions</summary><ul className="mt-2 divide-y divide-white/10">{rows.filter(r => r.id !== m?.id).map(r => <li key={r.id} className="flex items-center gap-3 py-2"><button type="button" onClick={() => void show(r.id)} className="min-w-0 flex-1 text-left hover:text-white" dir="auto"><span className="block truncate text-slate-200">{r.goal}</span><span className={tone(r.status)}>{STATUS[r.status]}</span>{r.of > 0 && ` · ${r.met} of ${r.of} proven`} · {new Date(r.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</button>{!LIVE.includes(r.status) && <button type="button" onClick={() => void remove(r.id)} className="rounded border border-white/15 px-2 py-1 hover:border-rose-300">Delete</button>}</li>)}</ul></details>}
      <p className="text-xs text-slate-500">Prime plans, works and checks the way of <a href="https://github.com/NVIDIA/NOCA" target="_blank" rel="noreferrer" className="underline">NVIDIA NOCA</a> (Apache-2.0), rebuilt on Prime’s own engine.</p>
    </div>}
  </section>;
};
