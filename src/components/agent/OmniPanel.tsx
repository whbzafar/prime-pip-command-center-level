import React, { useState } from 'react';

/** OMNI — one request box that checks what this server can really do, builds and tests small tools when it can, and states exact blockers when it cannot. */
const j = (url: string, body?: unknown) => fetch(url, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then((r) => r.json());
const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
const badge: Record<string, string> = { ready_tested: 'bg-emerald-500/20 text-emerald-300', available_not_validated: 'bg-sky-500/20 text-sky-300', requires_authorization: 'bg-amber-500/20 text-amber-300', requires_external_compute: 'bg-orange-500/20 text-orange-300', experimental: 'bg-purple-500/20 text-purple-300', unavailable: 'bg-rose-500/20 text-rose-300', deprecated: 'bg-slate-500/20 text-slate-300' };

export const OmniPanel: React.FC = () => {
  const [open, setOpen] = useState(false); const [entries, setEntries] = useState<any[] | null>(null); const [msg, setMsg] = useState(''); const [inp, setInp] = useState(''); const [rep, setRep] = useState<any>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [info, setInfo] = useState(''); const [pkg, setPkg] = useState(''); const [pkgs, setPkgs] = useState<any[]>([]); const [tools, setTools] = useState<any[]>([]); const [srcs, setSrcs] = useState<any[]>([]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e?.message || 'Failed.'); } setBusy(false); };
  const refresh = () => run(async () => { const [r, p, t, d] = await Promise.all([j('/api/agent/core/registry'), j('/api/agent/core/packages'), j('/api/agent/core/gentools'), j('/api/agent/core/discover/sources')]); if (!r.ok) throw new Error(r.error); setEntries(r.entries); setPkgs(p.packages || []); setTools(t.tools || []); setSrcs(d.sources || []); });
  const verify = () => run(async () => { setInfo('Contacting each source for real. This takes about a minute…'); const r = await j('/api/agent/core/discover/verify', {}); if (!r.ok) throw new Error(r.error); setSrcs(r.sources || []); setInfo('Live check finished. Only sources that answered with well-formed results are marked verified.'); });
  const toggle = () => { const o = !open; setOpen(o); if (o && !entries) void refresh(); };
  const go = () => run(async () => { let input: unknown; if (inp.trim()) { try { input = JSON.parse(inp); } catch { throw new Error('The sample input must be valid JSON, e.g. {"from": 80, "to": 100}.'); } } const r = await j('/api/agent/core/genesis', { message: msg, input }); if (!r.ok) throw new Error(r.error); setRep(r.report); void refresh(); });
  const approve = (name: string) => run(async () => { const r = await j(`/api/agent/core/gentools/${name}/approve`, {}); if (!r.ok) throw new Error(r.error); setInfo(`Approved ${name}. It still only runs inside the sandbox.`); void refresh(); });
  const importPkg = () => run(async () => { const r = await j('/api/agent/core/packages/import', { files: { 'SKILL.md': pkg } }); if (!r.ok) throw new Error(r.error); setInfo(`Imported "${r.name}" as untrusted and DISABLED.${r.flags.length ? ' Flags: ' + r.flags.join('; ') : ''}`); setPkg(''); void refresh(); });
  const pkgAct = (n: string, a: string) => run(async () => { const r = await j(`/api/agent/core/packages/${n}/${a}`, {}); if (!r.ok) throw new Error(r.error); void refresh(); });
  return (
    <div className={card} data-testid="omni-panel">
      <button type="button" onClick={toggle} className="flex w-full items-center justify-between text-left"><span className="font-semibold">🌐 OMNI <span className="text-xs font-normal text-slate-400">— capability registry and “build what is missing” engine</span></span><span className="text-slate-400">{open ? '–' : '+'}</span></button>
      {open && (
        <div className="mt-3 space-y-4 text-sm">
          <div className="space-y-2">
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ask for anything, e.g. “calculate the percent change between two numbers” or “write and sing a song”. I will check what this server can really do first." className="min-h-[70px] w-full rounded bg-slate-900 p-2" />
            <input value={inp} onChange={(e) => setInp(e.target.value)} placeholder='Optional sample input as JSON, e.g. {"from": 80, "to": 100}' className="w-full rounded bg-slate-900 px-3 py-2 font-mono text-xs" />
            <button disabled={busy || !msg.trim()} onClick={go} className="rounded-full bg-cyan-500 px-4 py-1.5 font-semibold text-black disabled:opacity-40">{busy ? 'Working…' : 'Run the genesis engine'}</button>
          </div>
          {err && <div className="rounded-lg bg-rose-500/10 p-2 text-rose-300">{err}</div>}{info && <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-300">{info}</div>}
          {rep && (
            <div className="space-y-2 rounded-lg border border-white/10 p-3">
              <div className="font-semibold">Result: {String(rep.status).replace(/_/g, ' ')}</div><div className="text-slate-300">{rep.note}</div>
              {rep.blockers.map((b: any, i: number) => <div key={i} className="rounded bg-orange-500/10 p-2"><b>{b.need}</b>: {b.reason}{b.alternatives?.length > 0 && <ul className="ml-4 list-disc text-slate-300">{b.alternatives.map((a: string, k: number) => <li key={k}>{a}</li>)}</ul>}</div>)}
              {rep.candidate && <div className="rounded bg-white/5 p-2">Candidate tool <b>{rep.candidate.name}</b>: {rep.candidate.passed}/{rep.candidate.total} sandbox tests · {rep.candidate.alternativesCompared} alternative(s) compared · {rep.candidate.state}{rep.candidate.state === 'sandbox_passed' && <button onClick={() => approve(rep.candidate.name)} className="ml-3 rounded-full bg-emerald-500 px-3 py-0.5 text-xs font-semibold text-black">Approve</button>}{rep.candidate.reason && <div className="text-xs text-slate-400">{rep.candidate.reason}</div>}</div>}
              {rep.result && <div className="rounded bg-white/5 p-2">Result: <code>{JSON.stringify(rep.result.value)}</code><div className="text-xs text-amber-300">{rep.result.note}</div></div>}
              {rep.discovered.length > 0 && <div><div className="font-semibold">Possible technologies (unreviewed, nothing installed)</div><ul className="space-y-1">{rep.discovered.map((d: any, i: number) => <li key={i}><a className="text-cyan-300 underline" href={d.url} target="_blank" rel="noreferrer">{d.name}</a> · licence {d.license} · score {d.score}{d.flags.length > 0 && <span className="text-xs text-amber-300"> · {d.flags[0]}</span>}</li>)}</ul></div>}
              <details><summary className="cursor-pointer text-slate-400">The 17 steps</summary><ol className="mt-1 space-y-0.5 text-xs">{rep.steps.map((s: any) => <li key={s.n}><span className={s.state === 'done' ? 'text-emerald-300' : s.state === 'blocked' ? 'text-rose-300' : 'text-slate-500'}>{s.state}</span> · {s.n}. {s.name} — {s.detail}</li>)}</ol></details>
            </div>
          )}
          <div><div className="mb-1 flex items-center justify-between"><b>What this server can do right now</b><button onClick={refresh} className="text-xs text-cyan-300 underline">re-check</button></div>
            {entries?.map((e) => <div key={e.id} className="mb-1 rounded border border-white/10 p-2"><div className="flex flex-wrap items-center gap-2"><b>{e.id}</b><span className={`rounded-full px-2 py-0.5 text-xs ${badge[e.status] || ''}`}>{e.status.replace(/_/g, ' ')}</span><span className="text-xs text-slate-500">{e.hardware} · {e.cost}</span></div><div className="text-slate-300">{e.description}</div><div className="text-xs text-slate-400">{e.reason}</div></div>)}</div>
          {srcs.length > 0 && (
            <div data-testid="discovery-sources"><div className="mb-1 flex items-center justify-between"><b>Where I can search for technology</b><button disabled={busy} onClick={verify} className="text-xs text-cyan-300 underline disabled:opacity-40">run live check</button></div>
              {srcs.map((x) => <div key={x.id} className="mb-1 flex flex-wrap items-center gap-2 rounded border border-white/10 p-2"><b>{x.label}</b><span className={`rounded-full px-2 py-0.5 text-xs ${x.status === 'live_verified' ? 'bg-emerald-500/20 text-emerald-300' : x.status === 'never_tested' ? 'bg-slate-500/20 text-slate-300' : 'bg-orange-500/20 text-orange-300'}`}>{x.status.replace(/_/g, ' ')}</span>{x.lastTest && <span className="text-xs text-slate-500">{new Date(x.lastTest.at).toLocaleString()} · {x.lastTest.detail}</span>}</div>)}
              <div className="text-xs text-slate-500">“Verified” means a real request just succeeded. Anything else is not counted as working.</div></div>
          )}
          {tools.length > 0 && <div><b>Tools built by the engine</b>{tools.map((t) => <div key={t.name} className="text-xs text-slate-300">{t.name} v{t.version} · {t.state}{t.lastRun ? ` · ${t.lastRun.passed}/${t.lastRun.total} tests` : ''}</div>)}</div>}
          <div className="space-y-2"><b>Import an Agent Skills package</b><textarea value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder={'Paste a SKILL.md (with --- name / description --- header). It is stored untrusted and disabled; scripts are never executed.'} className="min-h-[80px] w-full rounded bg-slate-900 p-2 font-mono text-xs" /><button disabled={busy || !pkg.trim()} onClick={importPkg} className="rounded-full border border-white/20 px-3 py-1 disabled:opacity-40">Import (disabled)</button>
            {pkgs.map((p) => <div key={p.name} className="flex items-center gap-2 text-xs"><span>{p.name} · {p.enabled ? 'enabled' : 'disabled'} · {p.trust}</span><button className="text-cyan-300 underline" onClick={() => pkgAct(p.name, p.enabled ? 'disable' : 'enable')}>{p.enabled ? 'disable' : 'enable after review'}</button><button className="text-rose-300 underline" onClick={() => pkgAct(p.name, 'delete')}>delete</button></div>)}</div>
        </div>
      )}
    </div>
  );
};
