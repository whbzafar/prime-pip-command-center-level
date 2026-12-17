import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * PRIME OPERATOR — give a goal in words or by voice; Prime works step by step with its tools while you watch.
 * You can send a new instruction at any moment, stop at any moment, and every action that changes something waits for your approval.
 */
const api = async (path: string, method = 'GET', body?: unknown) => { try { const r = await fetch(`/api/agent/core${path}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json().catch(() => ({})); return r.ok ? j : { ok: false, error: j.error || `Error ${r.status}` }; } catch { return { ok: false, error: 'Could not reach the Prime server.' }; } };
const KIND: Record<string, { label: string; cls: string }> = { think: { label: 'thinking', cls: 'text-slate-400' }, tool: { label: 'doing', cls: 'text-sky-300' }, observe: { label: 'result', cls: 'text-slate-200' }, steer: { label: 'you', cls: 'text-fuchsia-300' }, approval: { label: 'asking you', cls: 'text-amber-300' }, final: { label: 'answer', cls: 'text-emerald-300' }, error: { label: 'problem', cls: 'text-rose-300' } };
const LIVE = ['running', 'awaiting_approval'];

export const PrimeOperator: React.FC = () => {
  const [open, setOpen] = useState(false); const [status, setStatus] = useState<any>(null); const [goal, setGoal] = useState(''); const [useComputer, setUseComputer] = useState(false); const [run, setRun] = useState<any>(null);
  const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [listening, setListening] = useState(false); const [speak, setSpeak] = useState(false);
  const rec = useRef<any>(null); const spoken = useRef(''); const box = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open && !status) void api('/operator/status').then((s) => setStatus(s.ok ? s : { ok: false, model: false })); }, [open, status]);
  const poll = useCallback(async (id: string) => { const r = await api(`/operator/${id}`); if (r.ok) setRun(r.run); return r.ok ? r.run : null; }, []);
  useEffect(() => { if (!run?.id || !LIVE.includes(run.status)) return; const t = setInterval(() => void poll(run.id), 900); return () => clearInterval(t); }, [run?.id, run?.status, poll]);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [run?.steps?.length]);
  useEffect(() => { if (speak && run?.status === 'done' && run.answer && spoken.current !== run.id) { spoken.current = run.id; try { const u = new SpeechSynthesisUtterance(String(run.answer).slice(0, 600)); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch { /* none */ } } }, [run?.status, run?.answer, run?.id, speak]);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); rec.current?.stop(); } catch { /* none */ } }, []);

  const start = async () => { setErr(''); setBusy(true); const r = await api('/operator/start', 'POST', { goal, useComputer }); setBusy(false); if (!r.ok) { setErr(r.error); return; } setRun(r.run); };
  const steer = async () => { if (!run || !note.trim()) return; const r = await api(`/operator/${run.id}/steer`, 'POST', { text: note }); if (!r.ok) { setErr(r.error); return; } setNote(''); setRun(r.run); };
  const stop = async () => { if (!run) return; const r = await api(`/operator/${run.id}/stop`, 'POST'); if (r.ok) setRun(r.run); };
  const decide = async (approve: boolean) => { if (!run) return; const r = await api(`/operator/${run.id}/approve`, 'POST', { approve }); if (!r.ok) setErr(r.error); else setRun(r.run); };
  const talk = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) { setErr('Voice needs Chrome or Edge. Please type.'); return; }
    if (listening) { try { rec.current?.stop(); } catch { /* ignore */ } setListening(false); return; } const r = new SR(); r.continuous = false; r.interimResults = false; r.lang = 'en-US';
    r.onresult = (e: any) => { const t = String(e.results?.[0]?.[0]?.transcript || '').trim(); if (t) { if (run && LIVE.includes(run.status)) setNote(t); else setGoal((g) => `${g}${g ? ' ' : ''}${t}`); } }; r.onend = () => setListening(false); r.onerror = () => setListening(false); rec.current = r; try { r.start(); setListening(true); } catch { setListening(false); }
  };
  const live = run && LIVE.includes(run.status);

  return (
    <section className="rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-500/[0.06] to-transparent p-4" data-testid="prime-operator">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="op-toggle">
        <span><b className="text-violet-200">Prime Operator</b> <span className="text-sm text-slate-400">— give it a goal; it works step by step while you watch, and you can steer or stop it</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="rounded-xl border border-violet-400/20 bg-black/20 p-3 text-xs text-slate-300" data-testid="op-honest">
            Tools: {(status?.tools || []).map((t: any) => t.name).join(', ') || '…'}. It reads public web pages, looks things up, calculates and writes documents. At most 14 actions and 5 minutes per task. <b>Anything that changes something waits for your approval.</b> Web pages cannot give it orders. It can be wrong: read its answer and its steps, and check important facts. Tasks end if the server restarts.
            {status && !status.model && <b className="mt-1 block text-amber-200" data-testid="op-nomodel">No AI model is available on this server right now, so Operator cannot plan steps. Add a free model key, or use the other panels.</b>}
          </p>
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert" data-testid="op-error">{err}</p>}
          <div className="flex flex-wrap items-start gap-2">
            <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} maxLength={2000} placeholder="e.g. Find three recent papers on volume spread analysis and write me a one-page summary with links" className="min-w-[16rem] flex-1 rounded-lg border border-white/10 bg-black/30 p-2" data-testid="op-goal" dir="auto" disabled={!!live} />
            <div className="flex flex-col gap-2">
              <button type="button" className="rounded-lg bg-violet-500/80 px-3 py-2 font-semibold text-black disabled:opacity-50" disabled={busy || !!live || goal.trim().length < 3} onClick={start} data-testid="op-start">{busy ? 'Starting…' : 'Start'}</button>
              <button type="button" className={`rounded-lg border px-3 py-2 ${listening ? 'border-rose-400 text-rose-200' : 'border-white/15'}`} onClick={talk} data-testid="op-mic">{listening ? '● Listening…' : '🎤 Voice'}</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="flex items-center gap-1"><input type="checkbox" checked={useComputer} onChange={(e) => setUseComputer(e.target.checked)} disabled={!!live} data-testid="op-computer" /> Let it use my paired computer (owner only; each change asks you here and on the computer)</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} data-testid="op-speak" /> Speak the answer</label>
          </div>
          {run && (
            <div className="space-y-2" data-testid="op-run">
              <div className="flex items-center justify-between text-xs"><span data-testid="op-status" className={run.status === 'done' ? 'text-emerald-300' : run.status === 'running' ? 'text-sky-300' : run.status === 'awaiting_approval' ? 'text-amber-300' : 'text-rose-300'}>{run.status === 'awaiting_approval' ? 'waiting for your approval' : run.status} · {run.toolCalls}/{run.maxSteps} actions</span>{live && <button type="button" className="rounded border border-rose-400/50 px-2 py-1 text-rose-200" onClick={stop} data-testid="op-stop">Stop</button>}</div>
              <div ref={box} className="max-h-72 space-y-1 overflow-auto rounded-lg bg-black/40 p-2" data-testid="op-steps">
                {run.steps.map((s: any) => <p key={s.n} className="break-words text-xs" dir="auto"><b className={KIND[s.kind]?.cls}>{KIND[s.kind]?.label || s.kind}</b> {s.text}</p>)}
              </div>
              {run.pending && (
                <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3" data-testid="op-pending">
                  <p className="text-amber-100"><b>Approve this action?</b> <code className="break-all">{run.pending.tool}</code> <code className="break-all text-xs">{JSON.stringify(run.pending.args).slice(0, 400)}</code></p>
                  <div className="mt-2 flex gap-2"><button type="button" className="rounded bg-emerald-500/80 px-3 py-1 font-semibold text-black" onClick={() => decide(true)} data-testid="op-approve">Approve</button><button type="button" className="rounded border border-white/20 px-3 py-1" onClick={() => decide(false)} data-testid="op-decline">Decline</button></div>
                </div>
              )}
              {live && <div className="flex gap-2"><input value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void steer(); }} placeholder="Change direction: type a new instruction…" className="flex-1 rounded-lg border border-white/10 bg-black/30 p-2" data-testid="op-steer" dir="auto" maxLength={1000} /><button type="button" className="rounded-lg border border-white/20 px-3" onClick={steer} disabled={!note.trim()} data-testid="op-steer-send">Send</button></div>}
              {run.answer && <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 whitespace-pre-wrap" data-testid="op-answer" dir="auto">{run.answer}</div>}
              {run.error && run.status !== 'done' && <p className="rounded bg-rose-500/10 p-2 text-rose-200" data-testid="op-ended">{run.error}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
