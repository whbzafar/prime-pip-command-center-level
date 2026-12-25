import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getAllTrades } from '../../utils/db';
import { RichText } from './RichText';

/** PRIME'S TEAM — a specialist for every field. Write what you need; Prime chooses who does it, two versions are written, reviewers mark them and the best one is improved. Owner only. */
interface Agent { id: string; group: string; expert: boolean; name: string; does: string; example: string; basedOn: { name: string; url: string; licence: string }; computer: boolean; needsTrades: boolean; minutes: number }
interface Step { n: number; kind: string; text: string; tool?: string; ok?: boolean }
interface Run { id: string; goal: string; status: 'running' | 'awaiting_approval' | 'done' | 'stopped' | 'failed' | 'budget'; steps: Step[]; pending: { tool: string; args: any; why: string } | null; answer: string | null; note: string | null; error: string | null; files?: { id: string; name: string }[]; toolCalls: number; maxSteps: number; agent: { id: string; name: string } | null }

const call = async (url: string, method = 'GET', body?: unknown) => {
  const r = await fetch(`/api/agent/core${url}`, { method, credentials: 'include', signal: AbortSignal.timeout(30_000), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'The server did not answer. Please try again.'); return j;
};
/** Only what the counting needs leaves the browser, and it stays in memory for this one task. */
export const tradesForTeam = async () => (await getAllTrades().catch(() => [])).filter(t => t.status !== 'OPEN').slice(-3000).map(t => ({ d: t.date, t: t.time, i: t.instrument, dir: t.direction, s: t.session, st: t.sbtModel || t.strategy, pl: t.profitLoss, r: t.rMultiple, emo: t.preEmotion }));
const LIVE = ['running', 'awaiting_approval'];
const STATUS: Record<Run['status'], string> = { running: 'Working', awaiting_approval: 'Waiting for you', done: 'Finished', stopped: 'Stopped', failed: 'Could not finish', budget: 'Ran out of time or steps' };
const DOING: Record<string, string> = { web_search: 'Searching the web', read_url: 'Reading a page', page_links: 'Looking for the right link', news_headlines: 'Reading headlines', calendar_events: 'Checking the calendar', market_view: 'Reading the market', fundamentals: 'Checking fundamentals', debate: 'Buyer, seller and risk manager are arguing', backtest_strategy: 'Testing on real candles', write_pine: 'Writing Pine code', check_pine: 'Checking the code', save_code: 'Saving the code', query_trades: 'Counting your trades', see_terminal: 'Looking at the terminal', check_service: 'Testing a service', models_status: 'Checking the AI models', ask_teammate: 'Asking a teammate', propose_plan: 'Making a plan', search_sources: 'Searching research', wikipedia_search: 'Checking Wikipedia', make_document: 'Writing a document', calculate: 'Calculating', computer_look: 'Looking at your computer', computer_do: 'Working on your computer' };

/** Where a hand-over to the studios goes when the request is an app, a picture, a film or music. */
const STUDIO: Record<string, string> = { build: 'Prime Builder', model: 'Prime Media (3D)', video: 'Prime Media (video)', image: 'Prime Media (picture)', music: 'Prime Media (music)' };
const toStudio = (kind: string, text: string) => window.dispatchEvent(new CustomEvent('prime-ask', { detail: kind === 'build' ? { target: 'builder', text, autostart: true } : { target: 'media', mode: kind, text, autostart: true } }));
const FORMATS: [string, string][] = [['pdf', 'PDF'], ['docx', 'Word'], ['pptx', 'PowerPoint'], ['xlsx', 'Excel']];
interface Work { at: number; who: string; title: string; goal: string; text?: string; note?: string }

/** The finished piece: shown properly, copied or saved as a file exactly as it stands. */
const Finished: React.FC<{ text: string; note?: string | null; files?: { id: string; name: string }[]; save: string }> = ({ text, note, files, save }) => {
  const [said, setSaid] = useState(''); const [made, setMade] = useState<{ id: string; name: string }[]>([]); const [busy, setBusy] = useState('');
  const store = async (f: string) => { setBusy(f); setSaid(''); try { const r = await call(save, 'POST', { format: f }); setMade(m => [...m.filter(x => x.id !== r.file.id), r.file]); } catch (e: any) { setSaid(e.message); } finally { setBusy(''); } };
  return <div className="space-y-2">
    <div className="rounded-xl bg-black/30 p-4" data-testid="team-answer"><RichText text={text} /></div>
    {note && <p className="text-xs text-slate-300" data-testid="team-note">{note}</p>}
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button type="button" className="rounded-lg border border-white/15 px-3 py-1.5 hover:border-amber-300" onClick={() => { void navigator.clipboard?.writeText(text).then(() => setSaid('Copied.'), () => setSaid('Copying was not allowed by the browser.')); }}>Copy text</button>
      {FORMATS.map(([f, n]) => <button key={f} type="button" disabled={!!busy} className="rounded-lg border border-white/15 px-3 py-1.5 hover:border-amber-300 disabled:opacity-50" onClick={() => void store(f)}>{busy === f ? 'Saving…' : `Save as ${n}`}</button>)}
      {[...(files ?? []), ...made].map(f => <a key={f.id} href={`/api/agent/core/artifacts/${f.id}/file?download=1`} className="rounded-lg bg-emerald-400/15 px-3 py-1.5 font-semibold text-emerald-200" download>Download {f.name}</a>)}
      {said && <span role="status" className="text-slate-300">{said}</span>}
    </div>
  </div>;
};

export const PrimeTeam: React.FC = () => {
  const [open, setOpen] = useState(false); const [agents, setAgents] = useState<Agent[]>([]); const [groups, setGroups] = useState<string[]>([]); const [model, setModel] = useState(true); const [pick, setPick] = useState('auto'); const [goal, setGoal] = useState('');
  const [run, setRun] = useState<Run | null>(null); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [works, setWorks] = useState<Work[]>([]); const [old, setOld] = useState<Work | null>(null); const box = useRef<HTMLElement>(null);
  const load = useCallback(async () => { try { const r = await call('/team'); setAgents(r.agents); setGroups(r.groups); setModel(r.model); setErr(''); return r; } catch (e: any) { setErr(e.message); return null; } }, []);
  const past = useCallback(() => call('/team/works').then(r => setWorks(r.works)).catch(() => undefined), []);
  // Coming back to the page: work that is still going on is shown again.
  useEffect(() => { if (!open || agents.length) return; void load().then(r => { const on = r?.runs?.find((x: Run) => LIVE.includes(x.status)); if (on) void call(`/operator/${on.id}`).then(x => setRun(c => c ?? x.run)).catch(() => undefined); }); void past(); }, [open, agents.length, load, past]);
  const show = () => setTimeout(() => box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  // Started by voice or chat: show that task here.
  useEffect(() => { const on = (e: Event) => { const r = (e as CustomEvent).detail as Run; if (!r?.id) return; setOpen(true); setOld(null); setRun(r); if (r.agent) setPick(r.agent.id); show(); }; window.addEventListener('ppfx-prime-team', on); return () => window.removeEventListener('ppfx-prime-team', on); }, []);
  const live = !!run && LIVE.includes(run.status);
  useEffect(() => { if (!run || !live) return; const t = setInterval(async () => { try { const r = (await call(`/operator/${run.id}`)).run as Run; setRun(r); if (!LIVE.includes(r.status)) void past(); } catch (e: any) { if (/not found/i.test(e.message)) { setErr('The server restarted, so this task ended. Start it again.'); setRun(null); } } }, 1300); return () => clearInterval(t); }, [run?.id, live, past]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = agents.find(a => a.id === pick);
  const begin = useCallback(async (text: string, agent: string) => {
    setBusy(true); setErr(''); setOld(null);
    try { const trades = agent === 'auto' || agent === 'data' || agent === 'manager' ? await tradesForTeam() : undefined; const r = await call('/team/start', 'POST', { agent, goal: text, trades }); if (r.studio) { setRun(null); setErr(`This is made in ${STUDIO[r.studio] ?? 'its own studio'}. It has started there.`); toStudio(r.studio, text); } else setRun(r.run); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  }, []);
  // Handed over by the Ask Prime box.
  useEffect(() => { const on = (e: Event) => { const t = String((e as CustomEvent).detail || '').trim(); if (t.length < 3) return; setOpen(true); setGoal(t); setPick('auto'); show(); void begin(t, 'auto'); }; window.addEventListener('ppfx-prime-work', on); return () => window.removeEventListener('ppfx-prime-work', on); }, [begin]);
  const act = async (path: string, body?: unknown) => { if (!run) return; try { setRun((await call(`/operator/${run.id}/${path}`, 'POST', body ?? {})).run); setNote(''); setErr(''); } catch (e: any) { setErr(e.message); } };
  const reopen = async (at: number) => { try { setOld((await call(`/team/works/${at}`)).work); if (!live) setRun(null); setErr(''); show(); } catch (e: any) { setErr(e.message); } };
  const last = run?.steps.filter(s => s.kind === 'tool' || s.kind === 'work').at(-1); const done = run?.steps.filter(s => s.kind === 'work') ?? []; const now = last?.kind === 'work' ? last.text.split(':')[0] : last?.tool ? DOING[last.tool] ?? last.tool : '';
  return <section ref={box} className="scroll-mt-24 rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/[0.06] to-transparent p-4" data-testid="prime-team">
    <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="team-toggle">
      <span><b className="text-amber-200">Prime’s Team</b> <span className="text-sm text-slate-400">— an expert for every field: written twice, reviewed, improved</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="mt-3 space-y-3 text-sm">
      {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
      {!model && <p className="rounded bg-amber-500/15 p-2 text-amber-100">No AI model is connected, so the experts cannot think yet. Connect one under Prime Models below.</p>}
      <form onSubmit={e => { e.preventDefault(); void begin(goal, pick); }} className="space-y-2">
        <label><span className="mb-1 block font-semibold text-slate-100">What do you need?</span><textarea value={goal} onChange={e => setGoal(e.target.value)} rows={4} maxLength={6000} disabled={live} placeholder={who?.example ?? 'For example: a 90-day plan to grow my YouTube channel from 300 to 5,000 subscribers, no budget, I work alone'} dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-base outline-none focus:border-amber-300 sm:text-sm" data-testid="team-goal" /></label>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 items-center gap-2"><span className="text-slate-300">Who does it</span><select value={pick} onChange={e => setPick(e.target.value)} disabled={live} className="min-w-0 max-w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-amber-300" data-testid="team-pick">
            <option value="auto">Let Prime choose</option>{groups.map(g => <optgroup key={g} label={g}>{agents.filter(a => a.group === g).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</optgroup>)}</select></label>
          <button disabled={busy || live || goal.trim().length < 3 || !model} className="rounded-lg bg-amber-400 px-5 py-2 font-bold text-slate-950 disabled:opacity-40" data-testid="team-start">{busy ? 'Starting…' : 'Start'}</button>
          {who && !goal && !live && <button type="button" onClick={() => setGoal(who.example)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 hover:border-amber-300">Use the example</button>}
        </div>
        <p className="text-xs text-slate-400">{who ? <>{who.does}. {who.computer ? 'Every change on your computer asks you first. ' : ''}</> : 'The more you say about your situation, the better the work: who it is for, what you have, what it must contain. '}Usually 1 to 6 minutes; you can go on using the terminal.</p>
      </form>
      {run && <div className="space-y-3 rounded-xl border border-white/10 p-3" data-testid="team-run">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-slate-100">{run.agent?.name}</b><span role="status" className={run.status === 'done' ? 'text-emerald-300' : live ? 'text-amber-200' : 'text-rose-300'}>{STATUS[run.status]}{run.status === 'running' && now ? ` · ${now}` : ''}</span>
          {live && <button type="button" onClick={() => void act('stop')} className="ml-auto rounded-lg border border-rose-400/50 px-3 py-1 text-xs text-rose-200">Stop</button>}</div>
        <p className="line-clamp-3 text-xs text-slate-400" dir="auto">{run.goal}</p>
        {done.length > 0 && <ol className="space-y-1" data-testid="team-progress">{done.map(s => { const i = s.text.indexOf(':'); return <li key={s.n} className="flex gap-2 text-slate-300"><span aria-hidden className="text-emerald-300">✓</span><span className="min-w-0 break-words"><b className="font-semibold text-slate-100">{s.text.slice(0, i)}</b>{s.text.slice(i)}</span></li>; })}</ol>}
        {run.pending && <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3" data-testid="team-pending">
          {run.pending.tool === 'propose_plan' ? <><p className="font-semibold text-amber-100">The Manager’s plan</p><ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-200">{(run.pending.args?.steps ?? []).map((s: any, i: number) => <li key={i} dir="auto"><b>{agents.find(a => a.id === s?.who)?.name ?? String(s?.who)}</b>: {String(s?.task ?? '')}</li>)}</ol></>
            : <><p className="font-semibold text-amber-100">Allow this action?</p><p className="mt-1 text-slate-200">{run.pending.why}</p><code className="mt-1 block break-all text-xs text-slate-300">{JSON.stringify(run.pending.args).slice(0, 500)}</code></>}
          <div className="mt-2 flex gap-2"><button type="button" onClick={() => void act('approve', { approve: true })} className="rounded-lg bg-emerald-400 px-4 py-1.5 font-bold text-slate-950">{run.pending.tool === 'propose_plan' ? 'Start this plan' : 'Allow'}</button><button type="button" onClick={() => void act('approve', { approve: false })} className="rounded-lg border border-white/20 px-4 py-1.5">Decline</button></div>
        </div>}
        {live && <form onSubmit={e => { e.preventDefault(); if (note.trim()) void act('steer', { text: note }); }} className="flex gap-2"><label className="flex-1"><span className="sr-only">New instruction</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="Add something: write a wish or a correction" dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 outline-none focus:border-amber-300" /></label><button className="rounded-lg border border-white/20 px-4" disabled={!note.trim()}>Send</button></form>}
        {run.answer && <Finished key={run.id} text={run.answer} note={run.note} files={run.files} save={`/operator/${run.id}/save`} />}
        {run.error && run.status !== 'done' && <p className="text-rose-200">{run.error}</p>}
        {run.steps.some(s => s.kind !== 'work' && s.kind !== 'final') && <details className="text-xs text-slate-400"><summary className="cursor-pointer">Show every step</summary><ol className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">{run.steps.filter(s => s.kind !== 'work').map(s => <li key={s.n} className="break-words" dir="auto"><b className={s.kind === 'error' || s.ok === false ? 'text-rose-300' : 'text-slate-300'}>{s.kind === 'tool' ? DOING[s.tool ?? ''] ?? s.tool : s.kind === 'think' ? 'Thinking' : s.kind === 'observe' ? 'Result' : s.kind === 'steer' ? 'You' : s.kind === 'approval' ? 'Asked you' : s.kind === 'final' ? 'Answer' : 'Problem'}</b> {s.text.slice(0, 600)}</li>)}</ol></details>}
      </div>}
      {old?.text && <div className="space-y-3 rounded-xl border border-white/10 p-3" data-testid="team-old"><div className="flex flex-wrap items-center gap-2"><b className="text-slate-100">{old.title}</b><span className="text-xs text-slate-400">{old.who}, {new Date(old.at).toLocaleString()}</span><button type="button" onClick={() => setOld(null)} className="ml-auto rounded-lg border border-white/15 px-3 py-1 text-xs">Close</button></div><Finished key={old.at} text={old.text} note={old.note} save={`/team/works/${old.at}/save`} /></div>}
      {works.length > 0 && <details className="text-sm" data-testid="team-works"><summary className="cursor-pointer text-slate-300">Finished work ({works.length})</summary><ul className="mt-2 divide-y divide-white/10 rounded-lg border border-white/10">{works.map(w => <li key={w.at}><button type="button" onClick={() => void reopen(w.at)} className="flex w-full flex-wrap items-baseline gap-x-3 px-3 py-2 text-left hover:bg-white/5"><span className="min-w-0 flex-1 truncate text-slate-100" dir="auto">{w.title}</span><span className="text-xs text-slate-400">{w.who}, {new Date(w.at).toLocaleDateString()}</span></button></li>)}</ul></details>}
      <p className="text-xs text-slate-500">The experts follow about 200 working methods: Prime’s own, and those of <a href="https://github.com/affaan-m/ecc" target="_blank" rel="noreferrer" className="underline">ECC</a> (MIT, some parts Apache-2.0).</p>
    </div>}
  </section>;
};
