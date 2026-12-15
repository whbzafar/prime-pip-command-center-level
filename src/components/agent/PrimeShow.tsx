import React, { useEffect, useRef, useState } from 'react';

/**
 * PRIME SHOW & BUILD — show the agent something (share your screen) or just describe it, then it builds.
 *  • Screen share → a few de-duplicated frames are read by a vision model → a plan you confirm.
 *  • Strategy/indicator → Pine Script v6 you paste into TradingView (checked by Prime's own v6 linter; TradingView has not compiled it).
 *  • Optional test on YOUR uploaded price CSV (in-sample vs out-of-sample). No data is invented.
 *  • App/game/site → handed to Prime Builder.
 * Nothing leaves your browser until you press Read; frames are never stored by this panel.
 */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => { try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; } });
const file = (id?: string, dl = false) => (id ? `/api/agent/core/artifacts/${id}/file${dl ? '?download=1' : ''}` : '');
const MAX_FRAMES = 12;
const pollTask = (id: string, onStep: (s: any[]) => void): Promise<any> => new Promise((resolve) => {
  const tick = async () => { const s = await j(`/api/agent/core/media/${id}`); if (!s.ok) return resolve({ ok: false, error: s.error || 'Lost track of the task.' }); onStep(s.steps || []); if (s.state === 'running') return void setTimeout(tick, 1500); resolve(s.state === 'done' ? { ok: true, result: s.result } : { ok: false, error: s.error || 'It failed.' }); };
  void tick();
});
const pct = (n: number) => `${Math.round((n || 0) * 100)}%`;
const Stat = ({ title, s }: { title: string; s: any }) => s ? <tr><td className="pr-3">{title}</td><td className="pr-3">{s.trades}</td><td className="pr-3">{pct(s.winRate)}</td><td className="pr-3">{Number(s.avgR).toFixed(2)}</td><td className="pr-3">{Number(s.profitFactor).toFixed(2)}</td><td className="pr-3">{Number(s.totalR).toFixed(1)}</td><td>{Number(s.maxDrawdownR).toFixed(1)}</td></tr> : null;

export const PrimeShow: React.FC = () => {
  const [open, setOpen] = useState(false); const [status, setStatus] = useState<any>(null); const [templates, setTemplates] = useState<any[]>([]);
  const [goal, setGoal] = useState(''); const [narr, setNarr] = useState(''); const [want, setWant] = useState<'auto' | 'strategy' | 'indicator' | 'app'>('auto');
  const [frames, setFrames] = useState<string[]>([]); const [sharing, setSharing] = useState(false); const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(''); const [steps, setSteps] = useState<any[]>([]); const [err, setErr] = useState('');
  const [reading, setReading] = useState<any>(null); const [specText, setSpecText] = useState(''); const [pine, setPine] = useState<any>(null); const [bt, setBt] = useState<any>(null); const [cost, setCost] = useState(0);
  const [paste, setPaste] = useState(''); const [lint, setLint] = useState<any>(null); const [writeReq, setWriteReq] = useState('');
  const stream = useRef<MediaStream | null>(null); const timer = useRef<any>(null); const video = useRef<HTMLVideoElement | null>(null); const last = useRef<number[] | null>(null); const rec = useRef<any>(null);
  useEffect(() => { if (!open || status) return; void j('/api/agent/core/show/status').then(setStatus); void j('/api/agent/core/strategy/templates').then((r) => r.ok && setTemplates(r.templates || [])); }, [open, status]);
  useEffect(() => () => { clearInterval(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); try { rec.current?.stop(); } catch { /* ignore */ } }, []);

  const snap = () => {
    const v = video.current; if (!v || !v.videoWidth) return; const w = Math.min(1024, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!x) return; x.drawImage(v, 0, 0, w, h);
    const g = document.createElement('canvas'); g.width = 16; g.height = 9; const gx = g.getContext('2d'); if (!gx) return; gx.drawImage(c, 0, 0, 16, 9); const d = gx.getImageData(0, 0, 16, 9).data; const grid: number[] = []; for (let i = 0; i < d.length; i += 4) grid.push((d[i] + d[i + 1] + d[i + 2]) / 3);
    if (last.current) { const diff = grid.reduce((a, b, i) => a + Math.abs(b - last.current![i]), 0) / grid.length; if (diff < 3) return; } // unchanged screen: skip
    last.current = grid; const url = c.toDataURL('image/jpeg', 0.6);
    setFrames((f) => (f.length >= MAX_FRAMES ? f : [...f, url]));
  };
  const stopShare = () => { clearInterval(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setSharing(false); };
  const share = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getDisplayMedia) { setErr('This browser cannot share the screen. Use desktop Chrome or Edge, or just describe the idea in words below.'); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); stream.current = s; last.current = null; setFrames([]); setReading(null); setPine(null); setBt(null); setSharing(true);
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = s; video.current = v; await v.play().catch(() => undefined);
      s.getVideoTracks()[0].addEventListener('ended', stopShare); setTimeout(snap, 700); timer.current = setInterval(snap, 3000);
    } catch { setErr('Screen sharing was cancelled or blocked. You can still describe the idea in words.'); }
  };
  const talk = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) { setErr('Voice typing needs Chrome or Edge. Type the explanation instead.'); return; }
    if (listening) { try { rec.current?.stop(); } catch { /* ignore */ } setListening(false); return; }
    const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = 'en-US'; r.onresult = (e: any) => { let t = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += `${e.results[i][0].transcript} `; if (t) setNarr((n) => `${n}${n && !n.endsWith(' ') ? ' ' : ''}${t}`.trim()); }; r.onend = () => setListening(false); r.onerror = () => setListening(false); rec.current = r; r.start(); setListening(true);
  };

  const read = async () => {
    setErr(''); setReading(null); setPine(null); setBt(null); setSteps([]); setBusy('read'); stopShare();
    const r = await j('/api/agent/core/show/read', 'POST', { frames, narration: narr, goal, want });
    if (!r.ok) { setBusy(''); setErr(r.error || 'Could not start.'); return; }
    const done = await pollTask(r.taskId, setSteps); setBusy('');
    if (!done.ok) { setErr(done.error); return; } setReading(done.result); setSpecText(done.result?.spec ? JSON.stringify(done.result.spec, null, 2) : '');
  };
  const parseSpec = () => { try { return JSON.parse(specText); } catch { setErr('The rules text is not valid JSON. Fix it or press Read again.'); return null; } };
  const makePine = async (as?: 'strategy' | 'indicator', specIn?: unknown) => {
    setErr(''); const spec = specIn ?? parseSpec(); if (!spec) return; setBusy('pine'); const r = await j('/api/agent/core/strategy/pine', 'POST', { spec, as }); setBusy('');
    if (!r.ok) { setErr([r.error, ...(r.problems || [])].filter(Boolean).join(' • ')); return; } setPine(r); setBt(null);
  };
  const useTemplate = (t: any) => { setReading({ kind: 'strategy', understood: t.blurb, observations: [], assumptions: [], unclear: [], confidence: 1, framesUsed: 0, model: 'built-in template', mode: 'template', spec: t.spec }); setSpecText(JSON.stringify(t.spec, null, 2)); setPine(null); setBt(null); setErr(''); };
  const backtest = async (f: File | undefined) => {
    if (!f) return; setErr(''); const spec = parseSpec(); if (!spec) return; setBusy('bt'); const csv = await f.text(); const r = await j('/api/agent/core/strategy/backtest', 'POST', { spec, csv, costPoints: cost }); setBusy('');
    if (!r.ok) { setErr([r.error, ...(r.problems || [])].filter(Boolean).join(' • ')); return; } setBt(r);
  };
  const writeCustom = async () => {
    setErr(''); setSteps([]); setBusy('write'); const r = await j('/api/agent/core/strategy/write', 'POST', { request: writeReq, existing: paste.trim() || undefined }); if (!r.ok) { setBusy(''); setErr(r.error || 'Could not start.'); return; }
    const done = await pollTask(r.taskId, setSteps); setBusy(''); if (!done.ok) { setErr(done.error); return; } setPine({ ok: true, code: done.result.code, lint: done.result.lint, artifacts: done.result.artifacts, note: done.result.note, as: 'script' });
  };
  const checkPaste = async (upgrade: boolean) => { setErr(''); const r = await j('/api/agent/core/strategy/lint', 'POST', { code: paste, upgrade }); if (!r.ok) { setErr(r.error || 'Could not check.'); return; } setLint(r); if (upgrade && r.changes?.length) setPaste(r.code); };
  const buildApp = () => { const text = reading?.app?.buildPrompt || ''; if (!text) return; window.dispatchEvent(new CustomEvent('prime-ask', { detail: { target: 'builder', text, autostart: true } })); };
  const copy = (t: string) => void navigator.clipboard?.writeText(t).catch(() => undefined);
  const down = (name: string, text: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const canRead = !busy && (frames.length > 0 || (goal + narr).trim().length >= 12);
  const L = lint?.lint || pine?.lint;
  return (
    <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.06] to-transparent p-4" data-testid="prime-show">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><b className="text-cyan-200">Show &amp; Build</b> <span className="text-sm text-slate-400">— share your screen or describe it; get Pine Script for TradingView, a test on your data, or an app</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          {status && !status.vision && <p className="rounded bg-amber-500/10 p-2 text-xs text-amber-200" data-testid="ps-novision">Screen reading is off on this server. {status.howToEnableVision} Describing the idea in words works{status.model ? '' : ' once any AI key is added'}; the ready-made strategies below need no AI at all.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="ps-share" onClick={sharing ? stopShare : share} className={`rounded-xl px-4 py-2 font-bold ${sharing ? 'bg-rose-400 text-black' : 'bg-cyan-400 text-black'}`}>{sharing ? 'Stop sharing' : 'Share my screen'}</button>
            <button type="button" data-testid="ps-talk" onClick={talk} className={`rounded-xl px-4 py-2 ${listening ? 'bg-rose-400 text-black' : 'bg-white/10'}`}>{listening ? 'Stop listening' : 'Explain by voice'}</button>
            {frames.length > 0 && <button type="button" className="rounded-xl bg-white/10 px-3 py-2 text-xs" onClick={() => { setFrames([]); last.current = null; }}>Clear {frames.length} frame(s)</button>}
          </div>
          {sharing && <p className="text-xs text-sky-300" data-testid="ps-sharing">Sharing. Open your chart or app, do the steps slowly, and explain them. A frame is taken only when the screen changes (max {MAX_FRAMES}). Press Stop sharing when done.</p>}
          {frames.length > 0 && <div className="flex flex-wrap gap-1" data-testid="ps-frames">{frames.map((f, i) => <img key={i} alt={`Captured frame ${i + 1}`} src={f} className="h-14 rounded border border-white/10" />)}</div>}
          <textarea aria-label="What should I build from this?" data-testid="ps-goal" className="h-16 w-full rounded-xl border border-white/10 bg-black/30 p-2" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should I build? e.g. “Make this a TradingView strategy” or “Build a game like this”" />
          <textarea aria-label="Explain the logic in words" data-testid="ps-narr" className="h-24 w-full rounded-xl border border-white/10 bg-black/30 p-2" value={narr} onChange={(e) => setNarr(e.target.value)} placeholder="Explain the logic: when to buy, when to sell, where the stop goes, what to ignore. The screen shows the chart; your words give the rules." />
          <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2">Make <select aria-label="What to make" className="rounded bg-black/40 p-1" value={want} onChange={(e) => setWant(e.target.value as any)}><option value="auto">Whatever fits</option><option value="strategy">Pine strategy</option><option value="indicator">Pine indicator</option><option value="app">App / game / site</option></select></label>
            <button type="button" data-testid="ps-read" disabled={!canRead} onClick={read} className="rounded-xl bg-cyan-400 px-5 py-2 font-bold text-black disabled:opacity-50">{busy === 'read' ? 'Reading…' : 'Read it & make a plan'}</button></div>
          {templates.length > 0 && <div className="space-y-1"><p className="text-xs text-slate-400">Or start from a classic rule set (no AI needed; edit it afterwards):</p><div className="flex flex-wrap gap-2" data-testid="ps-templates">{templates.map((t) => <button key={t.id} type="button" title={t.blurb} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200" onClick={() => useTemplate(t)}>{t.title}</button>)}</div></div>}
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert" data-testid="ps-error">{err}</p>}
          {steps.length > 0 && <ol className="space-y-0.5 text-xs text-slate-300" data-testid="ps-steps">{steps.map((s, i) => <li key={i}>✓ <b>{s.name}</b> — {s.detail}</li>)}{busy && <li className="text-sky-300">… working</li>}</ol>}
          {reading && (
            <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3" data-testid="ps-reading">
              <div className="flex flex-wrap items-center gap-2"><b className="text-base">{reading.kind === 'unclear' ? 'I need more from you' : `I understood: ${reading.kind}`}</b><span className="rounded-full bg-white/10 px-2 text-xs">confidence {pct(reading.confidence)}</span><span className="text-xs text-slate-500">{reading.mode} · {reading.model}{reading.repairs ? ` · ${reading.repairs} repair round(s)` : ''}</span></div>
              {reading.understood && <p className="text-slate-200">{reading.understood}</p>}
              {reading.observations?.length > 0 && <details className="text-xs text-slate-300"><summary>What I saw ({reading.observations.length})</summary><ul className="ml-4 list-disc">{reading.observations.map((o: any, i: number) => <li key={i}>{typeof o === 'string' ? o : [o.screen, o.platform, o.symbol, o.timeframe, (o.indicators || []).map((x: any) => `${x.name}${x.settings ? ` (${x.settings})` : ''}`).join(', '), (o.markings || []).join(', '), o.notes].filter(Boolean).join(' · ')}</li>)}</ul></details>}
              {reading.assumptions?.length > 0 && <div className="text-xs text-amber-200"><b>Assumptions (check these):</b><ul className="ml-4 list-disc">{reading.assumptions.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul></div>}
              {reading.unclear?.length > 0 && <div className="text-xs text-rose-200" data-testid="ps-unclear"><b>Please tell me:</b><ul className="ml-4 list-disc">{reading.unclear.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul></div>}
              {reading.specErrors?.length > 0 && <p className="text-xs text-rose-200">Rules not valid yet: {reading.specErrors.join(' • ')}</p>}
              {reading.spec && <details open className="text-xs"><summary>Rules (editable JSON — change anything that is wrong, then make the script)</summary><textarea aria-label="Strategy rules JSON" data-testid="ps-spec" className="mt-1 h-48 w-full rounded border border-white/10 bg-black/40 p-2 font-mono" value={specText} onChange={(e) => setSpecText(e.target.value)} /></details>}
              <div className="flex flex-wrap gap-2">
                {reading.spec && <button type="button" data-testid="ps-pine" disabled={!!busy} onClick={() => makePine(reading.spec?.kind === 'indicator' ? 'indicator' : 'strategy')} className="rounded-xl bg-emerald-400 px-4 py-2 font-bold text-black disabled:opacity-50">{busy === 'pine' ? 'Making…' : 'Make Pine Script v6'}</button>}
                {reading.spec && reading.spec.kind !== 'indicator' && <button type="button" data-testid="ps-pine-ind" disabled={!!busy} onClick={() => makePine('indicator')} className="rounded-xl bg-white/10 px-4 py-2 disabled:opacity-50">As indicator only</button>}
                {reading.app?.buildPrompt && <button type="button" data-testid="ps-app" onClick={buildApp} className="rounded-xl bg-fuchsia-400 px-4 py-2 font-bold text-black">Build it in Prime Builder</button>}
              </div>
              {reading.app && <p className="text-xs text-slate-400" data-testid="ps-app-brief"><b>{reading.app.title || 'App'}</b> ({reading.app.type}){reading.app.features?.length ? ` — ${reading.app.features.join('; ')}` : ''}</p>}
            </div>
          )}
          {pine && (
            <div className="space-y-2 rounded-xl border border-emerald-400/20 bg-black/20 p-3" data-testid="ps-pine-result">
              <div className="flex flex-wrap items-center gap-2"><b>Pine Script v6</b><span className={`rounded-full px-2 text-xs ${pine.lint?.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`}>{pine.lint?.ok ? 'passes Prime v6 checks' : `${pine.lint?.errors?.length || 0} problem(s)`}</span><span className="text-xs text-slate-500">{pine.lint?.warnings?.length || 0} warning(s)</span></div>
              <p className="text-xs text-amber-200">{pine.note} In TradingView: Pine Editor → paste → Add to chart.</p>
              <div className="flex flex-wrap gap-2"><button type="button" className="rounded bg-white/10 px-3 py-1 text-xs" data-testid="ps-copy" onClick={() => copy(pine.code)}>Copy</button><button type="button" className="rounded bg-white/10 px-3 py-1 text-xs" onClick={() => down(`${(reading?.spec?.name || 'prime-script').replace(/[^\w -]/g, '')}.pine`, pine.code)}>Download .pine</button>{pine.artifacts?.pine && <a className="rounded bg-white/10 px-3 py-1 text-xs" href={file(pine.artifacts.pine, true)}>Saved in Files</a>}</div>
              <pre className="max-h-80 overflow-auto rounded bg-black/50 p-2 text-xs" data-testid="ps-code">{pine.code}</pre>
              {L && [...(L.errors || []), ...(L.warnings || [])].length > 0 && <ul className="text-xs" data-testid="ps-lint">{[...(L.errors || []).map((e: any) => ({ ...e, t: 'error' })), ...(L.warnings || []).map((e: any) => ({ ...e, t: 'warning' }))].map((e: any, i: number) => <li key={i} className={e.t === 'error' ? 'text-rose-300' : 'text-amber-200'}>{e.t} line {e.line}: {e.message}</li>)}</ul>}
              {reading?.spec && reading.spec.kind !== 'indicator' && <div className="space-y-1 border-t border-white/10 pt-2"><p className="text-xs text-slate-300"><b>Test the rules on your own prices.</b> Upload a CSV exported from TradingView or MetaTrader (time, open, high, low, close). Nothing is invented.</p><div className="flex flex-wrap items-center gap-3 text-xs"><label>Cost per trade (price points) <input type="number" min={0} step="any" aria-label="Cost per trade in price points" className="w-20 rounded bg-black/40 p-1" value={cost} onChange={(e) => setCost(Math.max(0, +e.target.value || 0))} /></label><input type="file" accept=".csv,.txt" aria-label="Upload price CSV" data-testid="ps-csv" disabled={!!busy} onChange={(e) => void backtest(e.target.files?.[0])} /></div></div>}
              {bt && (
                <div className="space-y-1" data-testid="ps-bt"><table className="text-xs"><thead><tr className="text-slate-400"><th className="pr-3 text-left">Period</th><th className="pr-3">Trades</th><th className="pr-3">Win</th><th className="pr-3">Avg R</th><th className="pr-3">PF</th><th className="pr-3">Total R</th><th>Max DD (R)</th></tr></thead><tbody><Stat title="All" s={bt.report?.all} /><Stat title="First part (in-sample)" s={bt.report?.inSample} /><Stat title="Last part (out-of-sample)" s={bt.report?.outOfSample} /></tbody></table>
                  <ul className="list-disc pl-4 text-xs text-amber-200">{(bt.report?.notes || []).map((n: string, i: number) => <li key={i}>{n}</li>)}{bt.skippedRows > 0 && <li>{bt.skippedRows} unreadable row(s) skipped.</li>}</ul><p className="text-xs text-slate-400">{bt.disclaimer}</p></div>
              )}
            </div>
          )}
          <details className="rounded-xl border border-white/10 p-3" data-testid="ps-tools">
            <summary className="cursor-pointer text-slate-200">Write or fix a Pine script by hand-off · check &amp; upgrade old Pine</summary>
            <div className="mt-2 space-y-2">
              <textarea aria-label="Pine script to check or edit" data-testid="ps-paste" className="h-32 w-full rounded border border-white/10 bg-black/40 p-2 font-mono text-xs" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste a Pine script here to check it, upgrade v4/v5 to v6, or change it." />
              <div className="flex flex-wrap gap-2"><button type="button" className="rounded bg-white/10 px-3 py-1 text-xs" data-testid="ps-check" disabled={paste.trim().length < 10} onClick={() => checkPaste(false)}>Check</button><button type="button" className="rounded bg-white/10 px-3 py-1 text-xs" disabled={paste.trim().length < 10} onClick={() => checkPaste(true)}>Upgrade to v6 &amp; check</button></div>
              {lint && <div className="text-xs" data-testid="ps-lint-paste"><p className={lint.lint.ok ? 'text-emerald-300' : 'text-rose-300'}>{lint.lint.ok ? 'No errors found by the Prime v6 checks (TradingView has not compiled it).' : `${lint.lint.errors.length} error(s)`}{lint.changes?.length ? ` · upgraded: ${lint.changes.join('; ')}` : ''}</p>{[...lint.lint.errors, ...lint.lint.warnings].map((e: any, i: number) => <p key={i} className="text-slate-300">line {e.line}: {e.message}</p>)}</div>}
              <input aria-label="Describe the script to write or the change to make" data-testid="ps-write-req" className="w-full rounded border border-white/10 bg-black/40 p-2 text-xs" value={writeReq} onChange={(e) => setWriteReq(e.target.value)} placeholder="Describe the custom indicator/strategy, or the change to the pasted script" />
              <button type="button" data-testid="ps-write" disabled={!!busy || writeReq.trim().length < 8} onClick={writeCustom} className="rounded-xl bg-cyan-400 px-4 py-2 font-bold text-black disabled:opacity-50">{busy === 'write' ? 'Writing…' : 'Write it (AI, then checked)'}</button>
            </div>
          </details>
        </div>
      )}
    </section>
  );
};
