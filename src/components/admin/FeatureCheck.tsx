import React, { useState } from 'react';
import { ArrowUpRight, Check, Clipboard } from 'lucide-react';
import { openAutoTool } from '../../utils/openTool';
import type { CapabilityRow, CapabilityState } from '../../../server/routes/capabilities';

const LOOK: Record<CapabilityState, { label: string; tone: string }> = {
  down: { label: 'Not answering', tone: 'text-rose-300' }, old: { label: 'Data too old', tone: 'text-amber-300' }, buildable: { label: 'Missing, free data exists', tone: 'text-sky-300' },
  waiting: { label: 'Not read yet', tone: 'text-slate-300' }, licence: { label: 'Missing, needs a paid licence', tone: 'text-slate-300' }, works: { label: 'Works, data checked', tone: 'text-emerald-300' }, ready: { label: 'Page available', tone: 'text-emerald-300' },
};
const GROUPS: { title: string; states: CapabilityState[]; none?: string }[] = [
  { title: 'Needs attention', states: ['down', 'old', 'waiting'], none: 'Every feature with live data answered with young data.' },
  { title: 'Other terminals have it, this one does not yet', states: ['buildable', 'licence'] }, { title: 'In this terminal', states: ['works', 'ready'] },
];
const age = (at: number) => { const m = Math.max(0, Math.round((Date.now() - at) / 60_000)); return m < 60 ? `${m} min old` : m < 2880 ? `${Math.round(m / 60)} h old` : `${Math.round(m / 1440)} days old`; };
export const buildRequest = (r: CapabilityRow) => `Please build this missing feature for the Prime Pip Command Center: ${r.name}. Other terminals that have it: ${r.elsewhere}. Data: ${r.detail} Use only real, dated data and show its source.`;

/** What other terminals offer and whether this one really has it, tested with every scan. */
export default function FeatureCheck({ rows }: { rows?: CapabilityRow[] }) {
  const [copied, setCopied] = useState('');
  if (!rows) return <p role="status" className="text-sm text-slate-300">The feature check runs with the next scan.</p>;
  const n = (s: CapabilityState[]) => rows.filter((r) => s.includes(r.state)).length;
  return <div className="space-y-4">
    <p className="text-sm text-slate-200">{rows.length - n(['buildable', 'licence'])} of {rows.length} features that large terminals offer exist here. {n(['works'])} were just tested and their live data is young enough{n(['down', 'old', 'waiting']) ? `, ${n(['down', 'old', 'waiting'])} need attention` : ''}. {n(['buildable'])} can still be built with free data. {n(['licence'])} need paid data, so they are not imitated.</p>
    {GROUPS.map((g) => { const list = rows.filter((r) => g.states.includes(r.state)); if (!list.length && !g.none) return null; return <section key={g.title}><h3 className="mb-2 font-bold">{g.title}</h3>
      {!list.length ? <p className="text-sm text-slate-300">{g.none}</p> : <ul className="grid gap-2 md:grid-cols-2">{list.map((r) => <li key={r.id} className="flex flex-col rounded-2xl border border-slate-700/70 bg-slate-900/75 p-3 text-sm">
        <span className="flex items-baseline justify-between gap-2"><b>{r.name}</b><span className={`shrink-0 text-xs ${LOOK[r.state].tone}`}>{LOOK[r.state].label}</span></span>
        <span className="mt-1 text-xs text-slate-300">{r.at ? `${age(r.at)} · ` : ''}{r.detail}</span><span className="mt-0.5 text-xs text-slate-400">{r.elsewhere === 'only here' ? 'Only in this terminal' : `Also in: ${r.elsewhere}`}</span>
        {r.tab && <button type="button" onClick={() => (r.tool ? openAutoTool(r.tool) : window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab: r.tab } })))} className="mt-2 inline-flex w-fit cursor-pointer items-center gap-1 text-xs text-cyan-200 hover:underline">Open <ArrowUpRight size={13} /></button>}
        {r.state === 'buildable' && <button type="button" onClick={() => { void navigator.clipboard?.writeText(buildRequest(r)).then(() => setCopied(r.id)).catch(() => undefined); }} className="mt-2 inline-flex w-fit cursor-pointer items-center gap-1 text-xs text-cyan-200 hover:underline">{copied === r.id ? <Check size={13} /> : <Clipboard size={13} />}{copied === r.id ? 'Copied, send it to your developer' : 'Copy the build request'}</button>}
      </li>)}</ul>}</section>; })}
  </div>;
}
