import React, { useCallback, useEffect, useRef, useState } from 'react';

/** WORK CENTER — what the agent actually did (jobs) and the files it produced. Everything shown is read from saved server records: no estimated progress, no simulated activity. */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then((r) => r.json());
const FORMATS = ['docx', 'pptx', 'pdf', 'xlsx', 'csv', 'html', 'md', 'json'];
const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
const tone: Record<string, string> = { running: 'bg-sky-500/20 text-sky-300', succeeded: 'bg-emerald-500/20 text-emerald-300', failed: 'bg-rose-500/20 text-rose-300', cancelled: 'bg-slate-500/20 text-slate-300', blocked: 'bg-orange-500/20 text-orange-300' };
const dur = (ms: number) => (ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1_048_576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1_048_576).toFixed(1)} MB`);
const when = (t: number) => new Date(t).toLocaleString();

export const WorkCenter: React.FC = () => {
  const [open, setOpen] = useState(false); const [tab, setTab] = useState<'jobs' | 'files'>('jobs'); const [jobs, setJobs] = useState<any[] | null>(null); const [files, setFiles] = useState<any[] | null>(null); const [usage, setUsage] = useState<any>(null);
  const [sel, setSel] = useState<any>(null); const [selFiles, setSelFiles] = useState<any[]>([]); const [err, setErr] = useState(''); const [prev, setPrev] = useState<{ id: string; text?: string; meta: any } | null>(null);
  const timer = useRef<any>(null);
  const [dTitle, setDTitle] = useState(''); const [dText, setDText] = useState(''); const [dFmt, setDFmt] = useState('docx'); const [dBusy, setDBusy] = useState(false); const [dRes, setDRes] = useState<any>(null);
  const make = async () => { setDBusy(true); setDRes(null); setErr(''); try { const r = await j('/api/agent/core/documents', 'POST', { format: dFmt, title: dTitle.trim() || 'Untitled', markdown: dText }); if (!r.ok) setErr(r.error || 'Could not create the document.'); else { setDRes(r); await load(); } } catch { setErr('Could not reach the server.'); } finally { setDBusy(false); } };
  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([j('/api/agent/core/jobs'), j('/api/agent/core/artifacts')]); if (a.ok) setJobs(a.jobs); if (b.ok) { setFiles(b.artifacts); setUsage(b.usage); } if (!a.ok) setErr(a.error || 'Could not load jobs.'); else setErr(''); } catch { setErr('Could not reach the server.'); }
  }, []);
  useEffect(() => { if (!open) return; void load(); }, [open, load]);
  useEffect(() => { clearInterval(timer.current); if (open && jobs?.some((x) => x.status === 'running')) timer.current = setInterval(() => { void load(); if (sel?.id) void openJob(sel.id); }, 3000); return () => clearInterval(timer.current); }, [open, jobs, sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const openJob = async (id: string) => { const r = await j(`/api/agent/core/jobs/${id}`); if (r.ok) { setSel(r.job); setSelFiles(r.artifacts || []); } else setErr(r.error || 'Could not open the job.'); };
  const cancel = async (id: string) => { const r = await j(`/api/agent/core/jobs/${id}/cancel`, 'POST'); if (!r.ok) setErr(r.error || 'Could not cancel.'); await openJob(id); await load(); };
  const preview = async (m: any) => { setPrev(null); if (m.preview === 'text') { const t = await fetch(`/api/agent/core/artifacts/${m.id}/file`, { credentials: 'include' }).then((r) => r.text()); setPrev({ id: m.id, text: t.slice(0, 20_000), meta: m }); } else setPrev({ id: m.id, meta: m }); };
  const del = async (m: any) => { if (!window.confirm(`Delete “${m.name}”? This cannot be undone.`)) return; const r = await j(`/api/agent/core/artifacts/${m.id}`, 'DELETE'); if (!r.ok) setErr(r.error || 'Could not delete.'); setPrev(null); await load(); };
  const fileRow = (m: any) => (
    <li key={m.id} className="rounded-lg border border-white/10 p-2" data-testid="artifact-row">
      <div className="flex flex-wrap items-center gap-2"><b className="break-all">{m.name}</b><span className="text-xs text-slate-500">{size(m.size)} · {when(m.createdAt)}</span></div>
      {m.description && <div className="text-xs text-slate-400">{m.description}</div>}
      <div className="mt-1 flex flex-wrap gap-3 text-xs">
        {m.preview !== 'none' && <button className="text-cyan-300 underline" onClick={() => preview(m)}>preview</button>}
        <a className="text-cyan-300 underline" href={`/api/agent/core/artifacts/${m.id}/file?download=1`} download={m.name}>download</a>
        <button className="text-rose-300 underline" onClick={() => del(m)}>delete</button>
        <span className="text-slate-600" title={m.sha256}>sha256 {m.sha256.slice(0, 10)}…</span>
      </div>
      {prev?.id === m.id && (
        <div className="mt-2 rounded bg-black/30 p-2" data-testid="artifact-preview">
          {m.preview === 'text' && <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{prev.text}</pre>}
          {m.preview === 'image' && <img alt={m.name} className="max-h-64 max-w-full" src={`/api/agent/core/artifacts/${m.id}/file`} />}
          {m.preview === 'audio' && <audio controls className="w-full" src={`/api/agent/core/artifacts/${m.id}/file`} />}
          {m.preview === 'video' && <video controls className="max-h-64 max-w-full" src={`/api/agent/core/artifacts/${m.id}/file`} />}
          {m.preview === 'pdf' && <a className="text-cyan-300 underline" target="_blank" rel="noreferrer" href={`/api/agent/core/artifacts/${m.id}/file`}>open the PDF in a new tab</a>}
        </div>
      )}
    </li>
  );
  return (
    <div className={card} data-testid="work-center">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left"><span className="font-semibold">📦 Work Center <span className="text-xs font-normal text-slate-400">— jobs the agent ran and the files it made</span></span><span className="text-slate-400">{open ? '–' : '+'}</span></button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="flex gap-2">{(['jobs', 'files'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 ${tab === t ? 'bg-cyan-500 font-semibold text-black' : 'border border-white/20'}`}>{t === 'jobs' ? `Jobs${jobs ? ` (${jobs.length})` : ''}` : `Files${files ? ` (${files.length})` : ''}`}</button>)}<button onClick={load} className="ml-auto text-xs text-cyan-300 underline">refresh</button></div>
          <details className="rounded-lg border border-white/10 p-2" data-testid="doc-maker">
            <summary className="cursor-pointer font-semibold">Create a document (no AI needed)</summary>
            <div className="mt-2 space-y-2">
              <p className="text-xs text-slate-400">Write with # Title, ## Heading, - bullets and | tables |. I build the file, then re-open it to check it before saving it to Files.</p>
              <input value={dTitle} onChange={(e) => setDTitle(e.target.value)} placeholder="Document title" maxLength={120} className="w-full rounded-lg border border-white/15 bg-black/30 p-2" />
              <textarea value={dText} onChange={(e) => setDText(e.target.value)} placeholder={'## Summary\nYour text here\n- a point\n\n## Levels\n| Level | Price |\n|---|---|\n| Support | 2650 |'} rows={6} className="w-full rounded-lg border border-white/15 bg-black/30 p-2 font-mono text-xs" />
              <div className="flex flex-wrap items-center gap-2"><select aria-label="Document format" value={dFmt} onChange={(e) => setDFmt(e.target.value)} className="rounded-lg border border-white/15 bg-black/40 p-2">{FORMATS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}</select><button disabled={dBusy || !dText.trim()} onClick={make} className="rounded-full bg-cyan-500 px-4 py-1.5 font-semibold text-black disabled:opacity-40">{dBusy ? 'Creating…' : 'Create file'}</button></div>
              {dRes && <div className="rounded-lg bg-emerald-500/10 p-2 text-xs text-emerald-200" data-testid="doc-result"><b>{dRes.name}</b> saved ({size(dRes.bytes)}) · {dRes.checks.length} checks passed · {dRes.engine}{dRes.warnings?.map((w: string, i: number) => <div key={i} className="text-amber-300">⚠ {w}</div>)}<div><a className="text-cyan-300 underline" href={`/api/agent/core/artifacts/${dRes.id}/file?download=1`} download={dRes.name}>download</a></div></div>}
            </div>
          </details>
          {err && <div className="rounded-lg bg-rose-500/10 p-2 text-rose-300" data-testid="wc-error">{err}</div>}
          {tab === 'jobs' && (
            <div className="space-y-2">
              {jobs && jobs.length === 0 && <div className="text-slate-400">No jobs yet. Jobs appear here when you run a capability check, add a course, analyse a lesson or run a live source check.</div>}
              <ul className="space-y-2">{jobs?.map((x) => (
                <li key={x.id} className="rounded-lg border border-white/10 p-2" data-testid="job-row">
                  <button className="flex w-full flex-wrap items-center gap-2 text-left" onClick={() => (sel?.id === x.id ? setSel(null) : openJob(x.id))}><span className={`rounded-full px-2 py-0.5 text-xs ${tone[x.status] || ''}`}>{x.status}</span><b>{x.title}</b><span className="text-xs text-slate-500">{x.kind} · {when(x.createdAt)} · {dur(x.durationMs)}</span>{x.progress && <span className="text-xs text-slate-300">{x.progress.done} of {x.progress.total} steps</span>}</button>
                  {sel?.id === x.id && (
                    <div className="mt-2 space-y-2" data-testid="job-detail">
                      <ol className="space-y-0.5 text-xs">{sel.events.map((e: any, i: number) => <li key={i}><span className="text-slate-500">{new Date(e.at).toLocaleTimeString()}</span> <span className={e.type === 'error' ? 'text-rose-300' : e.type === 'warning' ? 'text-amber-300' : e.step?.state === 'blocked' ? 'text-orange-300' : ''}>{e.step ? `${e.step.n}. ` : ''}{e.message}</span></li>)}</ol>
                      {selFiles.length > 0 && <ul className="space-y-1">{selFiles.map(fileRow)}</ul>}
                      {x.status === 'running' && <button onClick={() => cancel(x.id)} className="rounded-full border border-rose-400/50 px-3 py-0.5 text-xs text-rose-300">Request cancel</button>}
                    </div>
                  )}
                </li>))}</ul>
            </div>
          )}
          {tab === 'files' && (
            <div className="space-y-2">
              {usage && <div className="text-xs text-slate-500">{usage.files} file(s) · {size(usage.bytes)} of {size(usage.limits.maxUserBytes)} used. Only you can open these. HTML and SVG files are download-only.</div>}
              {files && files.length === 0 && <div className="text-slate-400">No files yet. Files appear here when the agent creates a document, a data export or a media file for you.</div>}
              <ul className="space-y-2">{files?.map(fileRow)}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
