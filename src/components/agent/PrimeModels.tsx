import React, { useCallback, useEffect, useState } from 'react';

/** PRIME MODELS — which free AI models Prime can use, connecting the free keys, and asking several models at once. Owner only. */
interface Model { id: string; name: string; maker: string; good: string; repo?: string; state: 'ready' | 'needs_key' | 'not_offered'; version: string; vision: boolean; answered: number; failed: number; avgMs: number | null; needs: string; jobs?: string[]; marks?: { job: string; average: number; works: number }[]; restsFor?: number; lastProblem?: string | null }
interface Provider { id: string; label: string; source: 'page' | 'server' | null; signup: string; limit: string; canAdd: boolean; unlocks: string[] }
interface Report { ready: number; total: number; connected: number; models: Model[]; standIns?: Model[]; providers: Provider[] }
interface Council { text: string; agreement: 'all' | 'most' | 'split' | 'single' | 'not_compared'; differences: string[]; voices: { model: string; maker: string; text?: string; error?: string; ms: number }[]; writer: string; ms: number }

const call = async (url: string, method = 'GET', body?: unknown, ms = 30_000) => {
  const r = await fetch(`/api/agent/core${url}`, { method, credentials: 'include', signal: AbortSignal.timeout(ms), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'The server did not answer. Please try again.'); return j;
};
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const VERDICT: Record<Council['agreement'], string> = { all: 'All models agreed.', most: 'Most models agreed.', split: 'The models disagreed. Read the differences before you rely on this.', single: 'Only one model answered, so nothing checked this answer.', not_compared: 'The answers could not be compared. This is the first one; read the others below.' };

const Connect: React.FC<{ p: Provider; onDone: (r: Report, note: string) => void }> = ({ p, onDone }) => {
  const [key, setKey] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const save = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { const r = await call('/models/key', 'POST', { provider: p.id, key: key.trim() }); setKey(''); onDone(r, r.note); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } };
  return <form onSubmit={save} className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.05] p-3" data-testid={`connect-${p.id}`}>
    <p className="font-semibold text-slate-100">Connect {p.label} to add {p.unlocks.length} models</p>
    <p className="mt-0.5 text-xs text-slate-300">{p.unlocks.join(', ')}. {p.limit}</p>
    <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-xs text-slate-300"><li><a href={p.signup} target="_blank" rel="noreferrer" className="text-cyan-300 underline">Open {p.label}</a>, sign in and create a key.</li><li>Paste it here. It is stored encrypted on your server and never shown again.</li></ol>
    <div className="mt-2 flex flex-wrap gap-2">
      <label className="min-w-[180px] flex-1"><span className="sr-only">{p.label} key</span><input type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} placeholder={`${p.label} key`} className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm outline-none focus:border-cyan-400" /></label>
      <button disabled={busy || key.trim().length < 16} className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">{busy ? 'Checking…' : 'Connect'}</button>
    </div>
    {err && <p role="alert" className="mt-2 text-xs text-rose-200">{err}</p>}
  </form>;
};

const AskAll: React.FC<{ ready: number }> = ({ ready }) => {
  const [q, setQ] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [a, setA] = useState<Council | null>(null);
  const ask = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); setA(null); try { setA(await call('/council', 'POST', { question: q }, 170_000)); } catch (x: any) { setErr(x.name === 'TimeoutError' ? 'The models took too long. Please try again.' : x.message); } finally { setBusy(false); } };
  return <form onSubmit={ask} className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="council">
    <p className="font-semibold text-slate-100">Ask several models at once</p>
    <p className="text-xs text-slate-400">Up to four companies’ models answer separately. Prime compares them, writes one answer and shows where they disagreed.</p>
    <label><span className="sr-only">Your question</span><textarea value={q} onChange={e => setQ(e.target.value)} rows={2} maxLength={6000} placeholder="Ask something important" className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm outline-none focus:border-cyan-400" /></label>
    <button disabled={busy || q.trim().length < 3 || !ready} className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">{busy ? 'The models are answering…' : 'Ask all'}</button>
    {err && <p role="alert" className="text-xs text-rose-200">{err}</p>}
    {a && <div className="space-y-2" data-testid="council-answer">
      <p className={`text-xs font-semibold ${a.agreement === 'all' || a.agreement === 'most' ? 'text-emerald-300' : 'text-amber-200'}`}>{VERDICT[a.agreement]}</p>
      <p className="whitespace-pre-wrap leading-relaxed text-slate-100">{a.text}</p>
      {a.differences.length > 0 && <div><p className="text-xs font-semibold text-slate-300">Where they disagreed</p><ul className="list-disc pl-5 text-xs text-slate-300">{a.differences.map((d, i) => <li key={i}>{d}</li>)}</ul></div>}
      {a.voices.map(v => <details key={v.model} className="rounded-lg border border-white/10 px-3 py-2 text-xs"><summary className="cursor-pointer text-slate-300">{v.model} · {v.maker} · {v.error ? 'did not answer' : secs(v.ms)}</summary><p className="mt-2 whitespace-pre-wrap text-slate-300">{v.text || v.error}</p></details>)}
    </div>}
  </form>;
};

export const PrimeModels: React.FC = () => {
  const [open, setOpen] = useState(false); const [r, setR] = useState<Report | null>(null); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [tests, setTests] = useState<Record<string, string>>({});
  const load = useCallback(async () => { try { setR(await call('/models')); setErr(''); } catch (e: any) { setErr(e.message); } }, []);
  useEffect(() => { void load(); }, [load]);
  const test = async (m: Model) => { setTests(t => ({ ...t, [m.id]: 'Testing…' })); try { const x = await call('/models/test', 'POST', { id: m.id }, 70_000); setTests(t => ({ ...t, [m.id]: x.works ? `Works, answered in ${secs(x.ms)}` : x.why || 'It answered, but wrongly.' })); } catch (e: any) { setTests(t => ({ ...t, [m.id]: e.message })); } };
  const remove = async (p: Provider) => { try { setR(await call(`/models/key/${p.id}`, 'DELETE')); setNote(`${p.label} was disconnected.`); } catch (e: any) { setErr(e.message); } };
  return <section className="rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/[0.06] to-transparent p-4" data-testid="prime-models">
    <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="models-toggle">
      <span><b className="text-emerald-200">Prime Models</b> <span className="text-sm text-slate-400">— {r ? `${r.ready} of ${r.total} free AI models ready` : 'the free AI models Prime can use'}</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="mt-3 space-y-3 text-sm">
      {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
      {note && <p role="status" className="rounded bg-emerald-500/15 p-2 text-emerald-100">{note}</p>}
      {!r && !err && <p className="text-slate-400">Loading…</p>}
      {r && <>
        {r.providers.filter(p => !p.source && p.canAdd).map(p => <Connect key={p.id} p={p} onDone={(x, n) => { setR(x); setNote(n); }} />)}
        {[r.models, r.standIns ?? []].map((list, k) => !!list.length && <React.Fragment key={k}>{k === 1 && <h4 className="pt-1 font-semibold text-slate-200">Stand-ins with a free allowance of their own</h4>}
        <ul className="divide-y divide-white/10 rounded-xl border border-white/10">{list.map(m => <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${m.state === 'ready' ? 'bg-emerald-400' : m.state === 'not_offered' ? 'bg-amber-400' : 'bg-slate-600'}`} />
          <span className="min-w-0 flex-1"><span className="font-semibold text-slate-100">{m.repo ? <a href={m.repo} target="_blank" rel="noreferrer" className="hover:underline">{m.name}</a> : m.name}</span> <span className="text-xs text-slate-400">{m.maker}</span><span className="block text-xs text-slate-300">{m.good}</span>
            {m.state === 'ready' && !!m.jobs?.length && <span className="block text-xs text-slate-400">Its job: {m.jobs.join(', ').toLowerCase()}{m.marks?.length ? ` · average mark ${m.marks.map(x => `${x.average} for ${x.job.toLowerCase()} (${x.works} works)`).join(', ')}` : ''}</span>}
            {!!m.restsFor && <span className="block text-xs text-amber-200">Resting for {m.restsFor > 90 ? `${Math.ceil(m.restsFor / 60)} minutes` : `${m.restsFor} seconds`}: it is busy or its free limit is used up.</span>}
            {m.state === 'ready' && m.lastProblem && <span className="block break-words text-xs text-slate-400">Last problem: {m.lastProblem}</span>}
            {tests[m.id] && <span role="status" className="block text-xs text-cyan-200">{tests[m.id]}</span>}</span>
          {m.state === 'ready' ? <button type="button" onClick={() => void test(m)} disabled={tests[m.id] === 'Testing…'} className="rounded-lg border border-white/15 px-3 py-1 text-xs hover:border-emerald-300">Test</button>
            : <span className="text-xs text-slate-400">{m.state === 'not_offered' ? 'Not free at the moment' : `Needs ${m.needs === 'google' ? 'a Google' : m.needs === 'groq' ? 'a Groq' : 'an OpenRouter'} key`}</span>}
        </li>)}</ul></React.Fragment>)}
        <AskAll ready={r.connected} />
        <div className="space-y-1 text-xs text-slate-400">{r.providers.filter(p => p.source).map(p => <p key={p.id}>{p.label}: {p.limit}{p.source === 'page' && <> <button type="button" onClick={() => void remove(p)} className="text-rose-300 underline">Disconnect</button></>}</p>)}<p>When one model reaches its limit, Prime moves to the next by himself.</p></div>
      </>}
    </div>}
  </section>;
};
