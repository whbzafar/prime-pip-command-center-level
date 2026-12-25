import React, { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * PRIME SIGHT — a live map of the terminal: its parts, the outside services they use, and what is slow or failing.
 * Everything shown is measured from real traffic. When there is nothing to measure yet, it says so.
 */
interface Node { name: string; calls: number; failed: number; unanswered: number; avgMs: number; maxMs: number }
interface Link extends Omit<Node, 'name'> { from: string; host: string; label: string }
interface Report {
  ready: boolean; summary: string; findings: { level: 'critical' | 'warning' | 'info'; part: string; what: string; why: string; next: string }[];
  server: { pauseMs: number; cpuPercent: number; freeMb: number; totalMb: number; usedByAppMb: number; heldBackPercent?: number } | null; freezes?: { at: number; ms: number; where: string[] }[];
  visitors?: { visits: number; loadMs: number | null; tapMs: number | null; screens: { screen: string; visits: number; tapMs: number }[] };
  areas: Node[]; links: Link[]; history: { t: number; requests: number; avgMs: number; failed: number; pauseMs: number }[];
}
const time = (ms: number) => ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
type State = 'bad' | 'slow' | 'good';
const stateOf = (n: { calls: number; failed: number; unanswered: number; avgMs: number }): State =>
  (n.failed + n.unanswered) / Math.max(1, n.calls) >= 0.2 ? 'bad' : n.avgMs > 2500 ? 'slow' : 'good';
const COLOR: Record<State, string> = { bad: '#fb7185', slow: '#fbbf24', good: '#34d399' };
const WORD: Record<State, string> = { bad: 'failing', slow: 'slow', good: 'normal' };
const cut = (s: string, n: number) => s.length > n ? `${s.slice(0, n - 1)}…` : s;

const SightMap: React.FC<{ report: Report; chosen: string; onChoose: (area: string) => void }> = ({ report, chosen, onChoose }) => {
  const areas = report.areas.slice(0, 10);
  const from = useMemo(() => [...areas.map(a => a.name), ...(report.links.some(l => l.from === 'Background jobs') ? ['Background jobs'] : [])], [report]);
  const hosts = useMemo(() => {
    const m = new Map<string, Link>();
    for (const l of report.links) { const o = m.get(l.host); if (!o) m.set(l.host, { ...l }); else { o.avgMs = Math.round((o.avgMs * o.calls + l.avgMs * l.calls) / (o.calls + l.calls)); o.calls += l.calls; o.failed += l.failed; } }
    return [...m.values()].sort((a, b) => b.calls - a.calls).slice(0, 12);
  }, [report]);
  const row = 38; const h = Math.max(from.length, hosts.length, 1) * row + 34;
  const ya = (i: number) => 44 + i * row; const byName = new Map<string, Node>(areas.map(a => [a.name, a] as [string, Node]));
  return (
    <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/30">
      <svg viewBox={`0 0 760 ${h}`} className="min-w-[640px]" role="img" aria-label="Map of terminal parts and the outside services they use">
        <text x="16" y="20" fill="#94a3b8" fontSize="12">Parts of your terminal</text><text x="744" y="20" fill="#94a3b8" fontSize="12" textAnchor="end">Outside services</text>
        {report.links.map(l => {
          const i = from.indexOf(l.from), k = hosts.findIndex(x => x.host === l.host); if (i < 0 || k < 0) return null; const s = stateOf(l); const on = !chosen || chosen === l.from;
          return <path key={`${l.from}>${l.host}`} d={`M270 ${ya(i)} C 380 ${ya(i)}, 390 ${ya(k)}, 500 ${ya(k)}`} fill="none" stroke={COLOR[s]} strokeWidth={Math.min(5, 1.2 + Math.log10(l.calls + 1))} strokeDasharray={s === 'bad' ? '5 5' : undefined} opacity={on ? 0.85 : 0.12}><title>{`${l.from} to ${l.label}: ${l.calls} calls, ${l.failed} failed, ${time(l.avgMs)} average`}</title></path>;
        })}
        {from.map((name, i) => { const a = byName.get(name); const s = a ? stateOf(a) : 'good'; return (
          <g key={name} transform={`translate(16 ${ya(i) - 15})`} onClick={() => onChoose(chosen === name ? '' : name)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChoose(chosen === name ? '' : name); } }} tabIndex={0} role="button" aria-pressed={chosen === name} aria-label={`Follow ${name}`} style={{ cursor: 'pointer' }}>
            <rect width="254" height="30" rx="8" fill={chosen === name ? '#164e63' : '#0f172a'} stroke={COLOR[s]} /><circle cx="14" cy="15" r="4" fill={COLOR[s]} />
            <text x="26" y="19" fill="#e2e8f0" fontSize="12">{cut(name, 25)}</text><text x="244" y="19" fill="#94a3b8" fontSize="11" textAnchor="end">{a ? time(a.avgMs) : ''}</text>
          </g>); })}
        {hosts.map((x, i) => { const s = stateOf(x); return (
          <g key={x.host} transform={`translate(500 ${ya(i) - 15})`}><title>{x.host}</title><rect width="244" height="30" rx="8" fill="#0f172a" stroke={COLOR[s]} /><circle cx="14" cy="15" r="4" fill={COLOR[s]} /><text x="26" y="19" fill="#e2e8f0" fontSize="12">{cut(x.label, 24)}</text><text x="234" y="19" fill="#94a3b8" fontSize="11" textAnchor="end">{time(x.avgMs)}</text></g>); })}
      </svg>
    </div>
  );
};

const History: React.FC<{ rows: Report['history'] }> = ({ rows }) => {
  if (rows.length < 3) return null; const max = Math.max(1000, ...rows.map(r => r.avgMs)); const w = 720 / rows.length;
  return (
    <div><p className="mb-1 text-xs text-slate-400">Average answer time, 5 minutes per bar (highest {time(Math.max(...rows.map(r => r.avgMs)))}). Red bars had failed or unanswered requests.</p>
      <svg viewBox="0 0 720 60" className="h-16 w-full" preserveAspectRatio="none" role="img" aria-label="Answer time history">{rows.map((r, i) => <rect key={r.t} x={i * w} y={60 - (58 * r.avgMs) / max} width={Math.max(0.8, w - 0.8)} height={(58 * r.avgMs) / max} fill={r.failed ? COLOR.bad : '#22d3ee'}><title>{`${new Date(r.t).toLocaleTimeString()}: ${time(r.avgMs)}, ${r.requests} requests, ${r.failed} failed`}</title></rect>)}</svg></div>
  );
};

export const PrimeSight: React.FC = () => {
  const [open, setOpen] = useState(false); const [report, setReport] = useState<Report | null>(null); const [err, setErr] = useState(''); const [chosen, setChosen] = useState('');
  const [check, setCheck] = useState<{ host: string; text: string } | null>(null);
  const load = useCallback(async () => {
    try { const r = await fetch('/api/agent/core/sight', { credentials: 'include', signal: AbortSignal.timeout(15_000) }).then(x => x.json()); if (!r.ok) throw new Error(r.error || 'Prime Sight is unavailable.'); setReport(r); setErr(''); }
    catch (e: any) { setErr(e?.name === 'TimeoutError' ? 'The server did not answer within 15 seconds. It is overloaded or restarting.' : e?.message || 'Prime Sight is unavailable.'); }
  }, []);
  useEffect(() => { if (!open) return; void load(); const t = setInterval(() => { if (!document.hidden) void load(); }, 20_000); return () => clearInterval(t); }, [open, load]);
  const diagnose = async (host: string, label: string) => {
    setCheck({ host, text: `Checking ${label}…` });
    try { const r = await fetch('/api/agent/core/sight/diagnose', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host }) }).then(x => x.json()); setCheck({ host, text: r.ok ? `${label}: ${r.diagnosis.kind === 'ok' ? 'the connection works right now.' : r.diagnosis.detail} ${r.diagnosis.kind === 'ok' ? '' : r.diagnosis.resolution}` : r.error }); }
    catch { setCheck({ host, text: 'The check did not finish.' }); }
  };
  const path = report && chosen ? report.links.filter(l => l.from === chosen).sort((a, b) => b.avgMs - a.avgMs) : []; const area = report?.areas.find(a => a.name === chosen);
  return (
    <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.06] to-transparent p-4" data-testid="prime-sight">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="sight-toggle">
        <span><b className="text-cyan-200">Prime Sight</b> <span className="text-sm text-slate-400">— Prime sees your whole terminal live: what is slow, what is failing, and why</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
          {!report && !err && <p className="text-slate-400">Looking…</p>}
          {report && <>
            <p className="font-semibold" data-testid="sight-summary">{report.summary}</p>
            {report.findings.length > 0 && <ul className="space-y-2">{report.findings.map((f, i) => (
              <li key={i} className={`rounded-xl border p-3 ${f.level === 'critical' ? 'border-rose-400/40 bg-rose-500/10' : 'border-amber-400/30 bg-amber-500/5'}`}><b>{f.level === 'critical' ? 'Urgent' : 'Warning'} · {f.part}</b><p>{f.what}</p><p className="text-slate-300">{f.why}</p><p className="text-slate-400">{f.next}</p></li>))}</ul>}
            {report.server && <p className="text-xs text-slate-300">Server: {report.server.freeMb} of {report.server.totalMb} MB memory free · processor {report.server.cpuPercent}% of one core · longest pause {time(report.server.pauseMs)}{(report.server.heldBackPercent ?? 0) >= 5 && ` · ${report.server.heldBackPercent}% of the processor time was held back by the hosting provider`}</p>}
            {!!report.freezes?.length && <details className="text-xs text-slate-400"><summary className="cursor-pointer">When the server stood still ({report.freezes.length})</summary><ul className="mt-1 space-y-1">{report.freezes.map(f => <li key={f.at}><time className="text-slate-500">{new Date(f.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time> {time(f.ms)} in {f.where.length ? f.where.join(' ← ') : 'an unknown part'}</li>)}</ul></details>}
            {report.visitors && (report.visitors.visits > 0
              ? <p className="text-xs text-slate-300" data-testid="sight-visitors">Your visitors, past day: {report.visitors.loadMs !== null && <>main screen in {time(report.visitors.loadMs)}</>}{report.visitors.loadMs !== null && report.visitors.tapMs !== null && ' · '}{report.visitors.tapMs !== null && <>taps react in {time(report.visitors.tapMs)}</>} <span className="text-slate-400">(3 of 4 visits are this fast or faster, from {report.visitors.visits} {report.visitors.visits === 1 ? 'visit' : 'visits'})</span></p>
              : <p className="text-xs text-slate-400">No visits measured yet since the last restart.</p>)}
            {(report.areas.length > 0 || report.links.length > 0) && <><SightMap report={report} chosen={chosen} onChoose={setChosen} /><p className="text-xs text-slate-400">Green is normal, yellow is slow, red dashed is failing. Select a part to follow its path.</p></>}
            {chosen && <div className="rounded-xl border border-white/10 p-3" data-testid="sight-path"><b>{chosen}</b>{area && <span className="text-slate-400"> · {area.calls} requests, {time(area.avgMs)} average, {WORD[stateOf(area)]}</span>}
              {path.length ? <ul className="mt-2 space-y-1">{path.map(l => <li key={l.host} className="flex flex-wrap items-center justify-between gap-2"><span>→ {l.label} <span className="text-slate-400">{l.calls} calls, {l.failed} failed, {time(l.avgMs)}</span></span><button type="button" className="rounded border border-white/15 px-2 py-0.5 text-xs" onClick={() => void diagnose(l.host, l.label)}>Check now</button></li>)}</ul> : <p className="mt-1 text-slate-400">It did not wait for any outside service.</p>}
              {check && <p className="mt-2 text-xs text-cyan-200" role="status">{check.text}</p>}</div>}
            <History rows={report.history} />
          </>}
        </div>
      )}
    </section>
  );
};
