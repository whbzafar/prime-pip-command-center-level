import React, { useEffect, useState } from 'react';

/** Jobs: every automatic update in the app — what it refreshes, from where, how often, and whether the last run worked. */
type Job = { id: string; name: string; what: string; source: string; every: string; lastRun?: number; lastOk?: number; lastMs?: number; ok?: boolean; detail?: string; runs: number; fails: number; running?: boolean };
const ago = (t?: number) => { if (!t) return 'not yet'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
export const AutoUpdateJobsView: React.FC = () => {
  const [jobs, setJobs] = useState<Job[]>([]); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const load = () => fetch('/api/jobs', { cache: 'no-store' }).then((r) => r.json()).then((j) => { setJobs(j.jobs || []); setErr(''); }).catch(() => setErr('Could not reach the server.'));
  useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load(); }, 15_000); return () => clearInterval(t); }, []);
  const run = async (id: string) => { const j = await fetch(`/api/jobs/${id}/run`, { method: 'POST' }).then((r) => r.json()).catch(() => null); setNote(j?.started ? 'Started — refresh in a few seconds.' : j?.info || j?.error || 'Could not start.'); setTimeout(load, 3000); };
  return (
    <div className="space-y-3" data-testid="jobs-view">
      <div className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4 sm:p-5"><h2 className="text-lg font-bold text-slate-100">⚙️ Jobs — what updates by itself</h2><p className="mt-1 text-xs text-slate-400">These jobs run on the server all day, with nobody pressing a button. A green dot means the last run worked; if a free data source is down, the app keeps the last good reading and tries again on schedule. Press “Run now” to force a refresh.</p>{note && <p className="mt-2 text-xs text-cyan-300">{note}</p>}{err && <p className="mt-2 text-xs text-rose-300">{err}</p>}</div>
      <div className="grid gap-3 md:grid-cols-2">
        {jobs.length === 0 && !err && <p className="text-sm text-slate-400">The jobs start a minute or two after the server wakes up…</p>}
        {jobs.map((j) => <div key={j.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${j.running ? 'bg-amber-400 animate-pulse' : j.ok === undefined ? 'bg-slate-500' : j.ok ? 'bg-emerald-400' : 'bg-rose-400'}`} /><b className="text-slate-100">{j.name}</b><button onClick={() => void run(j.id)} disabled={j.running} className="ml-auto rounded-lg border border-slate-600 px-2 py-0.5 text-xs text-slate-200 hover:border-cyan-400 disabled:opacity-40">{j.running ? 'Running…' : 'Run now'}</button></div>
          <p className="mt-1 text-xs text-slate-300">{j.what}</p>
          <p className="mt-1 text-[11px] text-slate-500">Source: {j.source}</p><p className="text-[11px] text-slate-500">Schedule: {j.every}</p>
          <p className="mt-1 text-[11px] text-slate-400">Last run {ago(j.lastRun)}{j.lastMs ? ` (${Math.round(j.lastMs / 1000)}s)` : ''} · last success {ago(j.lastOk)} · {j.runs} runs, {j.fails} failed</p>
          {j.detail && <p className={`text-[11px] ${j.ok === false ? 'text-rose-300' : 'text-slate-500'}`}>{j.detail}</p>}
        </div>)}
      </div>
    </div>
  );
};
export default AutoUpdateJobsView;
