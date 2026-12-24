import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * MY COMPUTER — Prime Agent working on the owner's own computer through Prime Companion.
 * Tell it what to do in plain words; it shows the exact steps first. Reading and listing run straight away;
 * every change (write, move, delete, open, browser, screenshot, command) is asked on the computer itself.
 */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => { try { return { status: r.status, ...(await r.json()) }; } catch { return { status: r.status, ok: false, error: `HTTP ${r.status}` }; } });
const short = (a: any) => Object.entries(a || {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? (v.length > 80 ? `${v.slice(0, 78)}…` : v) : JSON.stringify(v).slice(0, 80)}`).join(' · ');

const Result: React.FC<{ c: any }> = ({ c }) => {
  const r = c.result; if (c.state === 'declined') return <p className="text-xs text-orange-300">You declined this on the computer.</p>;
  if (c.state === 'failed' || c.state === 'expired') return <p className="text-xs text-rose-300">{c.error}</p>; if (!r) return <p className="text-xs text-sky-300">{c.state === 'sent' ? 'On the computer — waiting for it (or for your “y”)…' : 'Queued…'}</p>;
  if (r.entries) return <ul className="max-h-48 overflow-auto text-xs" data-testid="pc-entries">{r.entries.map((e: any) => <li key={e.name}>{e.type === 'folder' ? '📁' : '📄'} {e.name} {e.size != null && e.type === 'file' && <span className="text-slate-500">({e.size} B)</span>}</li>)}</ul>;
  if (r.matches) return <ul className="max-h-48 overflow-auto text-xs">{r.matches.length ? r.matches.map((m: any) => <li key={m.path} className="break-all">{m.type === 'folder' ? '📁' : '📄'} {m.path}</li>) : <li>No matches.</li>}</ul>;
  if (r.encoding === 'utf8') return <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-2 text-xs" data-testid="pc-file">{r.content.slice(0, 20_000)}</pre>;
  if (r.base64 || r.screenshot) { const s = r.screenshot || r; return <div>{r.title && <p className="text-xs">{r.title} — {r.url}</p>}{r.steps?.filter((x: any) => x.text).map((x: any, i: number) => <pre key={i} className="max-h-40 overflow-auto whitespace-pre-wrap text-xs">{x.text.slice(0, 4000)}</pre>)}<img alt="Captured from your computer" className="mt-1 max-h-64 rounded border border-white/10" src={`data:${s.mime};base64,${s.base64}`} /></div>; }
  if (r.stdout !== undefined) return <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-2 text-xs">$ {r.command}{'\n'}{r.stdout}{r.stderr ? `\n[stderr]\n${r.stderr}` : ''}{'\n'}[exit {r.exitCode}]</pre>;
  return <p className="break-all text-xs text-emerald-300">Done. {short(r)}</p>;
};

export const PrimeComputer: React.FC = () => {
  const [open, setOpen] = useState(false); const [state, setState] = useState<'loading' | 'ok' | 'staff-only'>('loading'); const [devices, setDevices] = useState<any[]>([]);
  const [pair, setPair] = useState<{ code: string } | null>(null); const [dev, setDev] = useState(''); const [text, setText] = useState(''); const [plan, setPlan] = useState<any>(null);
  const [runs, setRuns] = useState<any[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const t = useRef<any>(null); const runsRef = useRef<any[]>([]);
  const load = useCallback(async () => { const r = await j('/api/agent/core/companion/devices'); if (r.status === 401 || r.status === 403) { setState('staff-only'); return; } if (r.ok) { setDevices(r.devices); setState('ok'); if (r.devices.length && !r.devices.some((d: any) => d.id === dev)) setDev(r.devices[0].id); } }, [dev]);
  useEffect(() => { if (open) void load(); }, [open, load]);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail || {}; if (d.target !== 'computer') return; setOpen(true); setText(String(d.text || '')); setPlan(null); }; window.addEventListener('prime-ask', on); return () => window.removeEventListener('prime-ask', on); }, []);
  useEffect(() => { clearInterval(t.current); if (open && (pair || runsRef.current.some((x) => x.state === 'queued' || x.state === 'sent'))) t.current = setInterval(async () => {
    if (pair) await load();
    const live = runsRef.current.filter((x) => x.state === 'queued' || x.state === 'sent'); if (!live.length) return;
    const upd = await Promise.all(live.map((x) => j(`/api/agent/core/companion/command/${x.id}`))); const next = runsRef.current.map((x) => upd.find((u) => u.ok && u.command.id === x.id)?.command || x); runsRef.current = next; setRuns(next);
  }, 1500); return () => clearInterval(t.current); }, [open, pair, runs, load]);
  useEffect(() => { if (pair && devices.length) setPair(null); }, [devices, pair]);
  const makePlan = async () => { setErr(''); setPlan(null); setBusy(true); const r = await j('/api/agent/core/companion/plan', 'POST', { deviceId: dev, instruction: text }); setBusy(false); if (r.ok) setPlan(r); else setErr(r.error || 'Could not plan that.'); };
  const send = async () => {
    setErr(''); const added: any[] = [];
    for (const s of plan.steps.filter((x: any) => x.valid)) { const r = await j('/api/agent/core/companion/command', 'POST', { deviceId: dev, action: s.action, args: s.args }); if (r.ok) added.push({ id: r.id, action: s.action, args: s.args, why: s.why, state: 'queued', asks: r.needsConfirmation }); else { setErr(r.error || 'Could not send.'); break; } }
    runsRef.current = [...added, ...runsRef.current].slice(0, 30); setRuns(runsRef.current); setPlan(null);
  };
  const revoke = async (id: string) => { if (!window.confirm('Disconnect this computer? Prime Agent will lose access immediately.')) return; await j(`/api/agent/core/companion/devices/${id}/revoke`, 'POST'); await load(); };
  const d = devices.find((x) => x.id === dev); const cmd = pair ? `node prime-companion.mjs --server ${window.location.origin} --code ${pair.code} --allow "${navigator.platform.startsWith('Win') ? 'C:\\Users\\YOU\\Documents\\Prime' : '~/Prime'}"` : '';

  return (
    <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.06] to-transparent p-4" data-testid="prime-computer">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><b className="text-cyan-200">My Computer</b> <span className="text-sm text-slate-400">— let Prime work on your own laptop, inside folders you allow</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && state === 'staff-only' && <p className="mt-3 text-sm text-slate-400">Computer control is available to the owner and staff accounts.</p>}
      {open && state === 'ok' && (
        <div className="mt-3 space-y-3 text-sm">
          {!devices.length && !pair && <p className="text-slate-300">No computer is paired yet. Pair one in about a minute: you run a small program on your laptop, and it only works inside the folders you choose. It asks you before changing anything.</p>}
          {devices.map((x) => (
            <div key={x.id} className={`rounded-xl border p-3 ${x.id === dev ? 'border-cyan-400/50' : 'border-white/10'}`} data-testid="pc-device">
              <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2"><input type="radio" name="pc-dev" checked={x.id === dev} onChange={() => setDev(x.id)} /><b>{x.name}</b></label><span className={`rounded-full px-2 text-xs ${x.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-500/20 text-slate-300'}`} data-testid="pc-online">{x.online ? 'online' : 'offline'}</span><span className="text-xs text-slate-500">{x.platform} · v{x.version}</span><button type="button" className="ml-auto text-xs text-rose-300 underline" onClick={() => revoke(x.id)}>Disconnect</button></div>
              <p className="mt-1 break-all text-xs text-slate-400">Allowed folders: {x.roots.join(', ') || '—'} · Can: {x.capabilities.join(', ')}</p>
            </div>
          ))}
          {pair ? (
            <div className="rounded-xl border border-cyan-400/30 p-3" data-testid="pc-pair">
              <p>Pairing code <b className="font-mono text-lg tracking-widest text-cyan-200" data-testid="pc-code">{pair.code}</b> <span className="text-xs text-slate-400">(valid 10 minutes, works once)</span></p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-300">
                <li>Install <a className="text-cyan-300 underline" href="https://nodejs.org" target="_blank" rel="noopener noreferrer">Node.js</a> (version 18 or newer) if you do not have it.</li>
                <li>Download <a className="text-cyan-300 underline" href="/companion/prime-companion.mjs" download>prime-companion.mjs</a> into a folder. To let Prime use your screen, mouse and keyboard (Windows), also put <a className="text-cyan-300 underline" href="/companion/prime-drive.mjs" download>prime-drive.mjs</a> and <a className="text-cyan-300 underline" href="/companion/prime-hands.ps1" download>prime-hands.ps1</a> in the same folder.</li>
                <li>Open a terminal in that folder and run (change the folder after --allow to the one Prime may use):</li>
              </ol>
              <pre className="mt-2 overflow-x-auto rounded bg-black/50 p-2 text-xs" data-testid="pc-cmd">{cmd}</pre>
              <button type="button" className="mt-1 rounded bg-white/10 px-3 py-1 text-xs" onClick={() => navigator.clipboard?.writeText(cmd)}>Copy command</button>
              <p className="mt-2 text-xs text-slate-400">Optional: add <code>--allow-shell</code> to let Prime run terminal commands (each one still asks you), and run <code>npm install playwright-core</code> in that folder to let it control a browser.</p>
            </div>
          ) : <button type="button" className="rounded-xl bg-cyan-400 px-4 py-2 font-bold text-black" data-testid="pc-pair-btn" onClick={async () => { const r = await j('/api/agent/core/companion/pair', 'POST'); if (r.ok) setPair(r); else setErr(r.error || 'Could not create a code.'); }}>{devices.length ? 'Pair another computer' : 'Pair a computer'}</button>}
          {d && (
            <div className="space-y-2">
              <label className="block font-semibold" htmlFor="pc-text">Tell Prime what to do on {d.name}</label>
              <textarea id="pc-text" data-testid="pc-input" className="h-20 w-full rounded-xl border border-white/10 bg-black/30 p-2" value={text} onChange={(e) => setText(e.target.value)} placeholder={`e.g. “List my Prime folder”, “Read ${d.roots[0] || '~'}/notes.txt and save a summary next to it”, “Open https://primepipfx.site”`} />
              <button type="button" disabled={busy || text.trim().length < 3 || !d.online} className="rounded-xl bg-white/10 px-4 py-2 disabled:opacity-50" onClick={makePlan} data-testid="pc-plan">{busy ? 'Planning…' : d.online ? 'Show me the steps' : 'Computer is offline'}</button>
              {plan && (
                <div className="rounded-xl border border-white/10 p-3" data-testid="pc-plan-box">
                  <p className="mb-1 text-xs text-slate-400">Planned by {plan.engine}. Nothing runs until you press Send. Steps marked “asks you” wait for a “y” on the computer.</p>
                  <ol className="list-decimal space-y-1 pl-5">{plan.steps.map((s: any, i: number) => <li key={i} className={s.valid ? '' : 'text-rose-300'}><b>{s.action}</b> <span className="break-all text-xs text-slate-400">{short(s.args)}</span>{s.asksOnComputer && <span className="ml-1 rounded bg-orange-500/20 px-1 text-xs text-orange-200">asks you</span>}<div className="text-xs text-slate-500">{s.valid ? s.why : s.problem}</div></li>)}</ol>
                  <button type="button" className="mt-2 rounded-xl bg-cyan-400 px-4 py-1.5 font-bold text-black" onClick={send} data-testid="pc-send" disabled={!plan.steps.some((s: any) => s.valid)}>Send to computer</button>
                </div>
              )}
            </div>
          )}
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert">{err}</p>}
          {runs.length > 0 && <ul className="space-y-2" data-testid="pc-runs">{runs.map((c) => <li key={c.id} className="rounded-xl border border-white/10 p-2"><div className="text-xs"><b>{c.action}</b> <span className="break-all text-slate-400">{short(c.args)}</span> <span className="ml-1 text-slate-500">[{c.state}]</span></div><Result c={c} /></li>)}</ul>}
        </div>
      )}
    </section>
  );
};
