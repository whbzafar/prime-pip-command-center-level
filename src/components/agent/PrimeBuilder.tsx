import React, { useEffect, useRef, useState } from 'react';
import { buildEvent, type BuildFile } from './BuildStage';
import { useAppTester } from './appTester';

/**
 * PRIME BUILDER — "build anything": apps, websites, games, tools, 3D scenes.
 * Prime plans it, writes real files, has the code reviewed, tries the app out in this browser (closed frame, network off) and repairs what fails,
 * and returns the files, a preview, screenshots and every check result. Nothing here is simulated: the numbers
 * shown are the server's real test results.
 */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => { try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; } });
const EXAMPLES = [
  'A gold (XAUUSD) position-size calculator with account balance, risk %, stop-loss in pips and a lot-size result',
  'A neon snake game with levels, touch controls and a high score',
  'A landing page for a trading academy with pricing, FAQ and a contact form',
  'A 3D rotating solar system with orbit controls (three.js)',
];
const lang = (p: string): BuildFile['lang'] => (/\.html$/i.test(p) ? 'html' : /\.js$/i.test(p) ? 'js' : 'text');
const fileUrl = (id?: string) => (id ? `/api/agent/core/artifacts/${id}/file` : '');

export const PrimeBuilder: React.FC = () => {
  const [open, setOpen] = useState(false); const [text, setText] = useState(''); const [change, setChange] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [id, setId] = useState(''); const [steps, setSteps] = useState<any[]>([]); const [res, setRes] = useState<any>(null);
  const [now, setNow] = useState(''); const [draft, setDraft] = useState<{ n: number; title: string; bundled: string } | null>(null); const [brain, setBrain] = useState<any>(null); const [learn, setLearn] = useState<any>(null); const timer = useRef<any>(null);
  useEffect(() => { if (open && !brain) void j('/api/agent/core/brain/status').then((r) => r.ok && setBrain(r)); }, [open, brain]);
  useEffect(() => { if (open) void j('/api/agent/core/learning').then((r) => r.ok && setLearn(r)); }, [open, res]);
  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail || {}; if (d.target !== 'builder') return; setOpen(true); setText(String(d.text || '')); if (d.autostart) void start(String(d.text || '')); }; window.addEventListener('prime-ask', on); return () => window.removeEventListener('prime-ask', on); }); // re-binds each render so start() sees fresh state
  useAppTester(busy); // the app is tried out here, in the person's own browser
  const preview=useRef<HTMLIFrameElement>(null)
  const [failure,failed]=useState(false)
  useEffect(()=>{
    function report(e:MessageEvent){if(preview.current&&e.source===preview.current.contentWindow&&e.data==='prime-preview-error')failed(true)}
    window.addEventListener('message',report)
    return()=>window.removeEventListener('message',report)
  },[])
  const poll = (bid: string) => {
    clearInterval(timer.current); let has = 0, asking = false;
    timer.current = setInterval(async () => {
      if (asking) return; asking = true;
      const r = await j(`/api/agent/core/build/${bid}?draft=${has}`).finally(() => { asking = false; }); if (!r.ok) { clearInterval(timer.current); setBusy(false); setErr(r.error || 'Lost track of the build.'); return; }
      setSteps(r.steps || []); setNow(r.now || ''); if (r.draft) { has = r.draft.n; setDraft(r.draft); } if (r.state !== 'running') { clearInterval(timer.current); setBusy(false); if (r.state === 'done') setRes(r.result); else setErr(r.error || 'The build failed.'); }
    }, 700);
  };
  const start = async (request: string, baseBuildId?: string) => {
    failed(false);setErr(''); setRes(null); setSteps([]); setNow(''); setDraft(null); setBusy(true);
    const r = await j('/api/agent/core/build', 'POST', { request, baseBuildId }); if (!r.ok) { setBusy(false); setErr(r.error || 'Could not start the build.'); return; }
    setId(r.buildId); poll(r.buildId);
  };
  const toStudio = () => res && buildEvent({ id, title: res.title, kind: 'app', view: 'preview', preview: res.bundled, summary: [res.summary, `${res.passed}/${res.total} checks passed`], steps: steps.map((s) => ({ text: `${s.name}: ${s.detail}`, state: 'ok' as const })), files: [{ name: 'index.html (single file)', lang: 'html', content: res.bundled }, ...res.files.map((f: any) => ({ name: f.path, lang: lang(f.path), content: f.content }))] });
  const models = brain?.models?.length || 0;

  return (
    <section className="rounded-2xl border border-amber-400/20 bg-gradient-to-br from-amber-500/[0.06] to-transparent p-4" data-testid="prime-builder">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><b className="text-amber-200">Prime Builder</b> <span className="text-sm text-slate-400">— plan, code, review and a real test for every app, website, game, tool or 3D scene</span></span>
        <span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          {brain && <p className="text-xs text-slate-400" data-testid="brain-line">{models ? `${models} AI model${models > 1 ? 's' : ''} connected${brain.crossCheckPossible ? ' (answers can be cross-checked across providers)' : ''}.` : 'No AI model is connected on this server, so builds use built-in templates.'}{brain.missing?.length ? ` More free providers can be added: ${brain.missing.map((m: any) => m.provider).join(', ')}.` : ''}</p>}
          {learn && learn.builds > 0 && <p className="text-xs text-slate-400" data-testid="pb-learning">Learning from its own results: {learn.builds} build{learn.builds > 1 ? 's' : ''}, {learn.firstTryPassRate}% passed every check on the first try, {learn.finalPassRate}% after repairs · {learn.lessons.filter((l: any) => l.active).length} active lesson(s) · {learn.exemplars} worked example(s) kept.</p>}
          <label className="block text-sm font-semibold" htmlFor="pb-text">What should I build?</label>
          <textarea id="pb-text" data-testid="pb-input" className="h-24 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm" maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Describe it the way you would to a developer: what it does, who it is for, any must-have features." />
          <div className="flex flex-wrap gap-2">{EXAMPLES.map((x) => <button key={x} type="button" className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 hover:border-amber-300/50" onClick={() => setText(x)}>{x.length > 46 ? `${x.slice(0, 44)}…` : x}</button>)}</div>
          <button type="button" data-testid="pb-build" disabled={busy || text.trim().length < 4} onClick={() => start(text.trim())} className="rounded-xl bg-amber-400 px-5 py-2 font-bold text-black disabled:opacity-50">{busy ? 'Building…' : 'Build it'}</button>
          {err && <p className="rounded-lg bg-rose-500/15 p-2 text-sm text-rose-200" role="alert" data-testid="pb-error">{err}</p>}
          {(busy || steps.length > 0) && <ol className="space-y-1 text-sm" data-testid="pb-steps">{steps.map((s, i) => <li key={i} className="text-slate-300"><span className="text-emerald-300">✓</span> <b>{s.name}</b> — {s.detail}</li>)}{busy && <li className="text-sky-300">… {now || 'working'}</li>}</ol>}
          {busy && draft && !res && (
            <div className="space-y-2" data-testid="pb-draft">
              <p className="text-sm"><b>{draft.title}</b> <span className="text-slate-300">is ready to try{draft.n > 1 ? `, improved ${draft.n - 1} time${draft.n > 2 ? 's' : ''}` : ''}. The tests are still running and may replace it with a better version.</span></p>
              <iframe key={draft.n} title={`First version of ${draft.title}`} sandbox="allow-scripts allow-forms" srcDoc={previewHtml(draft.bundled)} className="h-[460px] w-full rounded-xl border border-white/10 bg-white" />
            </div>
          )}
          {res && (
            <div className="space-y-3" data-testid="pb-result">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-lg">{res.title}</b>
                <span className={`rounded-full px-2 py-0.5 text-xs ${res.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`} data-testid="pb-score">{res.passed}/{res.total} checks passed</span>
                {res.review && <span className="text-xs text-slate-300">Reviewed: {res.review.first !== null && res.review.final > res.review.first ? `${res.review.first.toFixed(1)} → ` : ''}{res.review.final.toFixed(1)} of 10</span>}
                <span className="text-xs text-slate-500">engine: {res.engine} · repairs: {res.rounds}</span>
              </div>
              {res.summary && <p className="text-sm text-slate-300">{res.summary}</p>}
              {res.review?.left?.length > 0 && <p className="text-sm text-amber-200">The reviewer would still improve: {res.review.left.join(' ')}</p>}
              {failure&&<div role="alert" className="rounded-lg bg-amber-900/40 p-3">The preview hit a runtime error. <button className="underline" onClick={()=>start('Repair the preview. Check canvas sizing, script order, initial rendering and storage restrictions. Include a visible start control and test in a sandbox.',id)}>Repair build</button></div>}
        <iframe ref={preview} title={`Preview of ${res.title}`} sandbox="allow-scripts allow-forms" srcDoc={previewHtml(res.bundled)} className="h-[460px] w-full rounded-xl border border-white/10 bg-white" data-testid="pb-preview" />
              <div className="flex flex-wrap gap-2 text-sm">
                <button type="button" className="rounded-lg bg-white/10 px-3 py-1.5" onClick={toStudio} data-testid="pb-studio">Open in Build Studio</button>
                {res.artifacts?.html && <a className="rounded-lg bg-white/10 px-3 py-1.5" href={fileUrl(res.artifacts.html)} download>Download single file</a>}
                {res.artifacts?.zip && <a className="rounded-lg bg-white/10 px-3 py-1.5" href={fileUrl(res.artifacts.zip)} download data-testid="pb-zip">Download project (.zip)</a>}
              </div>
              <details className="rounded-xl border border-white/10 p-3" open={!res.ok}>
                <summary className="cursor-pointer text-sm font-semibold">Test report ({res.checks.length} checks{res.errors?.length ? `, ${res.errors.length} errors` : ''})</summary>
                <ul className="mt-2 space-y-1 text-sm" data-testid="pb-checks">{res.checks.map((c: any, i: number) => <li key={i}><span className={c.ok ? 'text-emerald-300' : 'text-rose-300'}>{c.ok ? 'PASS' : 'FAIL'}</span> {c.name} <span className="text-xs text-slate-500">({c.source === 'engine' ? 'engine check' : 'behaviour check'}: {c.detail})</span></li>)}</ul>
                {res.errors?.length > 0 && <pre className="mt-2 whitespace-pre-wrap text-xs text-rose-200">{res.errors.join('\n')}</pre>}
              </details>
              {(res.artifacts?.desktop || res.artifacts?.mobile) && <div className="flex flex-wrap gap-3">{res.artifacts.desktop && <img alt="Desktop screenshot taken during testing" src={fileUrl(res.artifacts.desktop)} className="h-40 rounded-lg border border-white/10" />}{res.artifacts.mobile && <img alt="Phone screenshot taken during testing" src={fileUrl(res.artifacts.mobile)} className="h-40 rounded-lg border border-white/10" />}</div>}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input aria-label="Describe a change" data-testid="pb-change" className="flex-1 rounded-xl border border-white/10 bg-black/30 p-2 text-sm" value={change} onChange={(e) => setChange(e.target.value)} placeholder="Change something: “make it dark blue”, “add a reset button”…" />
                <button type="button" disabled={busy || change.trim().length < 3} className="rounded-xl bg-white/10 px-4 py-2 text-sm disabled:opacity-50" onClick={() => { const c = change.trim(); setChange(''); void start(c, id); }}>Apply change</button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

function previewHtml(html:string){
 const boot=`<script>
 function previewFailed(){parent.postMessage('prime-preview-error','*')}
 addEventListener('error',previewFailed);addEventListener('unhandledrejection',previewFailed);
 for(const key of ['localStorage','sessionStorage']){
 try{void window[key]}catch{
 const map=new Map()
 Object.defineProperty(window,key,{value:{get length(){return map.size},key(i){return Array.from(map.keys())[i]??null},getItem(k){return map.get(String(k))??null},setItem(k,v){map.set(String(k),String(v))},removeItem(k){map.delete(String(k))},clear(){map.clear()}}})
 }}
 </script>`
 return html.replace(/^(\s*(?:<!doctype[^>]*>)?)/i,m=>m+boot)
}
