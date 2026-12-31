import React, { useState } from 'react';
import { getStoredToken } from '../../utils/authClient';
import { openAutoTool } from '../../utils/openTool';
import type { BuildEvent, BuildRow, BuildState } from '../../../server/evolution/builder';

export interface BuilderReport { at: number; checked: number; board: BuildRow[]; log: BuildEvent[]; days: number }
const GROUPS: { state: BuildState; title: string; about: string }[] = [
  { state: 'live', title: 'Built and on the page', about: 'Members see these in Market Lab under “Built for today”, each with its Brief in English and Urdu.' },
  { state: 'retired', title: 'Taken away', about: 'These were on the page. Their data is no longer complete or young enough, so they come back by themselves when it is.' },
  { state: 'waiting', title: 'Waiting for data', about: 'Ideas that were tried just now. The reason says what is missing.' },
  { state: 'off', title: 'Switched off by you', about: 'Not shown to members until you switch them on again.' },
];
const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What the engine has built by itself, what waits and why, and a switch for the owner. */
export default function ToolBuilder({ report, onChange }: { report?: BuilderReport; onChange: (r: BuilderReport) => void }) {
  const [busy, setBusy] = useState(''); const [error, setError] = useState('');
  if (!report?.at) return <p role="status" className="text-sm text-slate-300">The builder starts with the next scan.</p>;
  const n = (s: BuildState) => report.board.filter((b) => b.state === s).length;
  const flip = async (b: BuildRow) => {
    setBusy(b.id); setError('');
    try { const token = getStoredToken(); const r = await fetch('/api/admin/command-center/tool', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ id: b.id, on: b.state === 'off' }) }); const j = await r.json(); if (!r.ok || !j.ok) throw new Error(); onChange(j.builder); }
    catch { setError(`“${b.name}” could not be changed. Try again.`); } finally { setBusy(''); }
  };
  return <div className="space-y-6">
    <p className="max-w-3xl text-sm text-slate-200">With every scan the engine tries {report.checked} ideas against the data that is really there. {n('live')} gave a complete answer and are on the page, {n('waiting') + n('retired')} wait for data{n('off') ? `, ${n('off')} are switched off by you` : ''}. Nothing is estimated or filled in.</p>
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    {GROUPS.map((g) => { const list = report.board.filter((b) => b.state === g.state); return list.length ? <section key={g.state}>
      <h3 className="font-bold text-slate-100">{g.title} <span className="font-normal text-slate-400">({list.length})</span></h3><p className="mb-2 text-xs text-slate-400">{g.about}</p>
      <ul className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/60">{list.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm">
        <div className="min-w-[220px] flex-1"><div className="font-medium text-slate-100">{b.name}</div><div className="text-xs text-slate-400">{b.state === 'live' ? `${b.rows} lines, data of ${b.asOf}, ${b.source}` : b.reason ?? b.question}</div>{b.state === 'live' && b.reason && <div className="text-xs text-amber-300">{b.reason}</div>}</div>
        {b.state === 'live' && <button type="button" onClick={() => openAutoTool(b.id)} className="cursor-pointer text-xs text-cyan-200 hover:underline">Open</button>}
        {(b.state === 'live' || b.state === 'off') && <button type="button" disabled={busy === b.id} onClick={() => void flip(b)} className="cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-500 disabled:opacity-60">{b.state === 'off' ? 'Switch on' : 'Switch off'}</button>}
      </li>)}</ul></section> : null; })}
    <section><h3 className="mb-2 font-bold text-slate-100">What the engine did</h3>{report.log.length ? <ul className="space-y-1 text-sm text-slate-300">{report.log.map((l, i) => <li key={i} className="grid gap-x-4 sm:grid-cols-[110px_100px_1fr]"><time className="text-slate-400">{when(l.at)}</time><span className={l.what === 'retired' ? 'text-amber-300' : 'text-slate-200'}>{l.what}</span><span><b className="font-medium text-slate-100">{l.name}</b>. {l.reason}</span></li>)}</ul> : <p className="text-sm text-slate-400">Nothing has changed yet.</p>}</section>
  </div>;
}
