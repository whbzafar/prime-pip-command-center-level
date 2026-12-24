import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getAllTrades } from '../../utils/db';

/** PRIME'S TEAM — ten specialists. Pick one, give it a goal, watch it work, change direction or stop it. The Manager can use the others. Owner only. */
interface Agent { id: string; name: string; does: string; example: string; basedOn: { name: string; url: string; licence: string }; computer: boolean; needsTrades: boolean; minutes: number }
interface Step { n: number; kind: string; text: string; tool?: string; ok?: boolean }
interface Run { id: string; goal: string; status: 'running' | 'awaiting_approval' | 'done' | 'stopped' | 'failed' | 'budget'; steps: Step[]; pending: { tool: string; args: any; why: string } | null; answer: string | null; error: string | null; toolCalls: number; maxSteps: number; agent: { id: string; name: string } | null }

const call = async (url: string, method = 'GET', body?: unknown) => {
  const r = await fetch(`/api/agent/core${url}`, { method, credentials: 'include', signal: AbortSignal.timeout(30_000), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'The server did not answer. Please try again.'); return j;
};
/** Only what the counting needs leaves the browser, and it stays in memory for this one task. */
export const tradesForTeam = async () => (await getAllTrades().catch(() => [])).filter(t => t.status !== 'OPEN').slice(-3000).map(t => ({ d: t.date, t: t.time, i: t.instrument, dir: t.direction, s: t.session, st: t.sbtModel || t.strategy, pl: t.profitLoss, r: t.rMultiple, emo: t.preEmotion }));
const LIVE = ['running', 'awaiting_approval'];
const STATUS: Record<Run['status'], string> = { running: 'Working', awaiting_approval: 'Waiting for you', done: 'Finished', stopped: 'Stopped', failed: 'Could not finish', budget: 'Ran out of time or steps' };
const DOING: Record<string, string> = { web_search: 'Searching the web', read_url: 'Reading a page', page_links: 'Looking for the right link', news_headlines: 'Reading headlines', calendar_events: 'Checking the calendar', market_view: 'Reading the market', fundamentals: 'Checking fundamentals', debate: 'Buyer, seller and risk manager are arguing', backtest_strategy: 'Testing on real candles', write_pine: 'Writing Pine code', check_pine: 'Checking the code', save_code: 'Saving the code', query_trades: 'Counting your trades', see_terminal: 'Looking at the terminal', check_service: 'Testing a service', models_status: 'Checking the AI models', ask_teammate: 'Asking a teammate', propose_plan: 'Making a plan', search_sources: 'Searching research', wikipedia_search: 'Checking Wikipedia', make_document: 'Writing a document', calculate: 'Calculating', computer_look: 'Looking at your computer', computer_do: 'Working on your computer' };

/** Plain text with working links; nothing from an answer is ever treated as page code. */
const Linked: React.FC<{ text: string }> = ({ text }) => <>{text.split(/(https:\/\/[^\s)\]>"']+)/g).map((p, i) => p.startsWith('https://') ? <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="break-all text-cyan-300 underline">{p.length > 60 ? `${p.slice(0, 57)}…` : p}</a> : <React.Fragment key={i}>{p}</React.Fragment>)}</>;

export const PrimeTeam: React.FC = () => {
  const [open, setOpen] = useState(false); const [agents, setAgents] = useState<Agent[]>([]); const [model, setModel] = useState(true); const [pick, setPick] = useState('manager'); const [goal, setGoal] = useState('');
  const [run, setRun] = useState<Run | null>(null); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const box = useRef<HTMLElement>(null);
  const load = useCallback(async () => { try { const r = await call('/team'); setAgents(r.agents); setModel(r.model); setErr(''); return r; } catch (e: any) { setErr(e.message); return null; } }, []);
  useEffect(() => { if (open && !agents.length) void load(); }, [open, agents.length, load]);
  // Started by voice: show that task here.
  useEffect(() => { const on = (e: Event) => { const r = (e as CustomEvent).detail as Run; if (!r?.id) return; setOpen(true); setRun(r); if (r.agent) setPick(r.agent.id); setTimeout(() => box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }; window.addEventListener('ppfx-prime-team', on); return () => window.removeEventListener('ppfx-prime-team', on); }, []);
  const live = !!run && LIVE.includes(run.status);
  useEffect(() => { if (!run || !live) return; const t = setInterval(async () => { try { setRun((await call(`/operator/${run.id}`)).run); } catch (e: any) { if (/not found/i.test(e.message)) { setErr('The server restarted, so this task ended. Start it again.'); setRun(null); } } }, 1100); return () => clearInterval(t); }, [run?.id, live]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = agents.find(a => a.id === pick);
  const start = async (e: React.FormEvent) => { e.preventDefault(); if (!who) return; setBusy(true); setErr(''); try { const trades = who.needsTrades || who.id === 'manager' ? await tradesForTeam() : undefined; setRun((await call('/team/start', 'POST', { agent: who.id, goal, trades })).run); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } };
  const act = async (path: string, body?: unknown) => { if (!run) return; try { setRun((await call(`/operator/${run.id}/${path}`, 'POST', body ?? {})).run); setNote(''); setErr(''); } catch (e: any) { setErr(e.message); } };
  const last = run?.steps.filter(s => s.kind === 'tool').at(-1);
  return <section ref={box} className="scroll-mt-24 rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/[0.06] to-transparent p-4" data-testid="prime-team">
    <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="team-toggle">
      <span><b className="text-amber-200">Prime’s Team</b> <span className="text-sm text-slate-400">— ten specialist agents; give a goal to one, or let the Manager use them all</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="mt-3 space-y-3 text-sm">
      {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
      {!model && <p className="rounded bg-amber-500/15 p-2 text-amber-100">No AI model is connected, so the agents cannot think yet. Connect one under Prime Models below.</p>}
      <div className="grid gap-3 md:grid-cols-[230px_1fr]">
        <div role="radiogroup" aria-label="Agent" className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">{agents.map(a => <button key={a.id} type="button" role="radio" aria-checked={pick === a.id} disabled={live} onClick={() => setPick(a.id)}
          className={`shrink-0 rounded-lg px-3 py-2 text-left text-[13px] font-semibold transition-colors disabled:opacity-50 ${pick === a.id ? 'bg-amber-400/15 text-amber-100' : 'text-slate-300 hover:bg-white/5'}`}>{a.name}</button>)}</div>
        {who && <form onSubmit={start} className="min-w-0 space-y-2">
          <p className="text-slate-100">{who.does}.</p>
          <label><span className="sr-only">Goal for {who.name}</span><textarea value={goal} onChange={e => setGoal(e.target.value)} rows={3} maxLength={2000} disabled={live} placeholder={who.example} dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 outline-none focus:border-amber-300" data-testid="team-goal" /></label>
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={busy || live || goal.trim().length < 3 || !model} className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-slate-950 disabled:opacity-40" data-testid="team-start">{busy ? 'Starting…' : `Give it to ${who.name}`}</button>
            {!goal && !live && <button type="button" onClick={() => setGoal(who.example)} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 hover:border-amber-300">Use the example</button>}
          </div>
          <p className="text-xs text-slate-400">Up to {who.minutes} minutes. {who.computer ? 'Every change on your computer asks you first. ' : 'It can only read and calculate. '}Works the way of <a href={who.basedOn.url} target="_blank" rel="noreferrer" className="underline">{who.basedOn.name}</a> ({who.basedOn.licence}).</p>
        </form>}
      </div>
      {run && <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="team-run">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-slate-100">{run.agent?.name}</b><span role="status" className={run.status === 'done' ? 'text-emerald-300' : live ? 'text-amber-200' : 'text-rose-300'}>{STATUS[run.status]}{run.status === 'running' && last?.tool ? ` · ${DOING[last.tool] ?? last.tool}` : ''}</span><span className="text-xs text-slate-400">{run.toolCalls} of {run.maxSteps} steps</span>
          {live && <button type="button" onClick={() => void act('stop')} className="ml-auto rounded-lg border border-rose-400/50 px-3 py-1 text-xs text-rose-200">Stop</button>}</div>
        <p className="text-xs text-slate-400" dir="auto">{run.goal}</p>
        {run.pending && <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3" data-testid="team-pending">
          {run.pending.tool === 'propose_plan' ? <><p className="font-semibold text-amber-100">The Manager’s plan</p><ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-200">{(run.pending.args?.steps ?? []).map((s: any, i: number) => <li key={i} dir="auto"><b>{agents.find(a => a.id === s?.who)?.name ?? String(s?.who)}</b>: {String(s?.task ?? '')}</li>)}</ol></>
            : <><p className="font-semibold text-amber-100">Allow this action?</p><p className="mt-1 text-slate-200">{run.pending.why}</p><code className="mt-1 block break-all text-xs text-slate-300">{JSON.stringify(run.pending.args).slice(0, 500)}</code></>}
          <div className="mt-2 flex gap-2"><button type="button" onClick={() => void act('approve', { approve: true })} className="rounded-lg bg-emerald-400 px-4 py-1.5 font-bold text-slate-950">{run.pending.tool === 'propose_plan' ? 'Start this plan' : 'Allow'}</button><button type="button" onClick={() => void act('approve', { approve: false })} className="rounded-lg border border-white/20 px-4 py-1.5">Decline</button></div>
        </div>}
        {live && <form onSubmit={e => { e.preventDefault(); if (note.trim()) void act('steer', { text: note }); }} className="flex gap-2"><label className="flex-1"><span className="sr-only">New instruction</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="Change direction: write a new instruction" dir="auto" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 outline-none focus:border-amber-300" /></label><button className="rounded-lg border border-white/20 px-4" disabled={!note.trim()}>Send</button></form>}
        {run.answer && <div className="whitespace-pre-wrap rounded-xl bg-black/30 p-3 leading-relaxed text-slate-100" dir="auto" data-testid="team-answer"><Linked text={run.answer} /></div>}
        {run.error && run.status !== 'done' && <p className="text-rose-200">{run.error}</p>}
        <details className="text-xs text-slate-400"><summary className="cursor-pointer">Show every step</summary><ol className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">{run.steps.map(s => <li key={s.n} className="break-words" dir="auto"><b className={s.kind === 'error' || s.ok === false ? 'text-rose-300' : 'text-slate-300'}>{s.kind === 'tool' ? DOING[s.tool ?? ''] ?? s.tool : s.kind === 'think' ? 'Thinking' : s.kind === 'observe' ? 'Result' : s.kind === 'steer' ? 'You' : s.kind === 'approval' ? 'Asked you' : s.kind === 'final' ? 'Answer' : 'Problem'}</b> {s.text.slice(0, 600)}</li>)}</ol></details>
      </div>}
    </div>}
  </section>;
};
