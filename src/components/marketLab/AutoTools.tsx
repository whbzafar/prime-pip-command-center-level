import React, { useEffect, useMemo, useState } from 'react';
import { learnBriefs } from '../../data/briefs';
import { onTool, takeTool } from '../../utils/openTool';
import { fetchJsonSafe, peekJson } from '../fundamentalAnalysis/ui';
import { CategoryBriefButton } from '../shell/CategoryBrief';
import { AUTO_GROUPS, cell, type AutoColumn, type AutoFile, type AutoRow } from './auto';

const URL_ = '/api/market-lab/auto', SLOT = 'AUTO';
const day = (t: string) => cell(t, { id: '', name: '', kind: 'date' });
const right = (c: AutoColumn) => c.kind !== 'text' && c.kind !== 'reading' && c.kind !== 'date';
const tone = (side?: number) => (side === 1 ? 'text-emerald-300' : side === -1 ? 'text-rose-300' : 'text-slate-200');
/** One value. A reading says its direction with a sign as well, so it does not depend on the colour. */
const Value: React.FC<{ row: AutoRow; c: AutoColumn }> = ({ row, c }) => {
  const text = cell(row[c.id], c); if (c.kind === 'reading') return <span className={`whitespace-nowrap ${tone(row.side)}`}>{row.side === 1 ? '▲ ' : row.side === -1 ? '▼ ' : ''}{text}</span>;
  if (c.kind === 'score' && typeof row[c.id] === 'number') return <span className={tone(Math.sign(row[c.id] as number))}>{text}</span>; return <>{text}</>;
};

/** The tools the Pro Evolution Engine has built from today's data: a question on the left, the answer with source and date on the right. */
export default function AutoTools({revision=0}:{revision?:number}) {
  const [data, setData] = useState<AutoFile | null>(() => peekJson<AutoFile>(URL_, 5 * 60_000)); const [error, setError] = useState(''); const [pick, setPick] = useState(() => { try { return sessionStorage.getItem(`ppfx:tool:${SLOT}`) || ''; } catch { return ''; } });
  useEffect(() => { let live = true; const load = () => fetchJsonSafe<any>(URL_).then((j) => { if (j?.ok === false) throw new Error(j.error); if (live) { setData(j); setError(''); } }).catch((e) => { if (live) setError(e?.message || 'Could not load'); }); const check = () => { if (!document.hidden) void load(); };
    check();
    const t = window.setInterval(check,60000);
    window.addEventListener('online',check);
    document.addEventListener('visibilitychange',check);
    return () => { live = false; window.clearInterval(t); window.removeEventListener('online',check); document.removeEventListener('visibilitychange',check); };
  }, [revision]);
  const tools = useMemo(() => { const l = data?.tools ?? []; learnBriefs(l); return AUTO_GROUPS.flatMap((g) => l.filter((t) => t.group === g.id)); }, [data]); const ids = useMemo(() => tools.map((t) => t.id), [tools]);
  useEffect(() => { if (ids.length) { const v = takeTool(SLOT, ids); if (v) setPick(v); } return onTool(SLOT, ids, setPick); }, [ids]);
  const tool = tools.find((t) => t.id === pick) ?? tools[0];
  if (!tool) return <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 text-sm text-slate-300">{error ? 'The tools cannot be shown right now. The page tries again by itself.' : data ? 'No answer is complete at the moment. New tools appear here as soon as the data allows it.' : 'Loading…'}</div>;
  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      {error && <p role="status" className="col-span-full text-amber-300">Refresh failed. Showing saved tools.</p>}
      <label className="block lg:hidden"><span className="sr-only">Question</span><select value={tool.id} onChange={(e) => setPick(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100">{AUTO_GROUPS.map((g) => { const l = tools.filter((t) => t.group === g.id); return l.length ? <optgroup key={g.id} label={g.name}>{l.map((t) => <option key={t.id} value={t.id}>{t.name[0]}</option>)}</optgroup> : null; })}</select></label>
      <nav aria-label="Questions" className="hidden max-h-[640px] space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-[#0b1220] p-2 lg:block">
        {AUTO_GROUPS.map((g) => { const l = tools.filter((t) => t.group === g.id); return l.length ? <div key={g.id}><h3 className="px-2.5 pb-1 text-xs text-slate-400">{g.name}</h3>{l.map((t) => <button key={t.id} type="button" aria-pressed={t.id === tool.id} onClick={() => setPick(t.id)} className={`block w-full cursor-pointer rounded-lg px-2.5 py-2 text-left text-[13px] leading-snug ${t.id === tool.id ? 'bg-cyan-500/15 font-semibold text-slate-50' : 'text-slate-300 hover:bg-white/5'}`}>{t.name[0]}</button>)}</div> : null; })}
      </nav>
      <section aria-live="polite" className="min-w-0 rounded-2xl border border-slate-800 bg-[#0b1220] p-4" data-testid={`auto-${tool.id}`}>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0"><h3 className="text-base font-bold text-slate-100">{tool.name[0]}</h3><p className="mt-0.5 text-sm text-slate-300">{tool.question[0]}</p></div><CategoryBriefButton id={`AUTO/${tool.id}`} /></div>
        <div className="max-h-[560px] overflow-auto"><table className="w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#0b1220] text-slate-400"><tr>{tool.columns.map((c) => <th key={c.id} className={`whitespace-nowrap py-1.5 pr-4 font-medium last:pr-0 ${right(c) ? 'text-right' : 'text-left'}`}>{c.name}</th>)}</tr></thead>
          <tbody>{tool.rows.map((r, i) => <tr key={i} className="border-t border-slate-800 text-slate-200">{tool.columns.map((c, k) => <td key={c.id} className={`py-2 pr-4 align-top last:pr-0 ${right(c) ? 'whitespace-nowrap text-right tabular-nums' : c.kind === 'text' ? (String(r[c.id] ?? '').length > 34 ? 'min-w-[210px]' : 'min-w-[96px]') : ''} ${k === 0 ? 'min-w-[130px] font-medium text-slate-100' : ''}`}><Value row={r} c={c} /></td>)}</tr>)}</tbody>
        </table></div>
        <p className="mt-3 text-xs text-slate-400">Source: {tool.source}. Newest value: {day(tool.asOf)}. Built by the terminal, checked every ten minutes.</p>
      </section>
    </div>
  );
}
