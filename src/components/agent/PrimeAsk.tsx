import {liveSession} from '../../utils/liveSession';
import {DiscoveryLab} from './DiscoveryLab';
import { ProjectFlow } from './ProjectFlow';
import { suggest, webTarget } from './projectFlowEngine';
import React, { useEffect, useRef, useState } from 'react';

/**
 * ASK PRIME — one box for anything. The server works out what is wanted and the right engine does it:
 * apps/websites/games → Prime Builder · 3D, video, image, music → Prime Media · documents made here · your computer →
 * My Computer (plan shown first) · Pine/MQL5 → the Agent chat · questions answered (cross-checked when 2+ providers exist)
 * and, when a tool would put the answer to work, that tool is built too.
 */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => { try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; } });
const handOff = (detail: Record<string, unknown>) => { window.dispatchEvent(new CustomEvent('prime-ask', { detail })); setTimeout(() => document.querySelector(`[data-testid="${detail.target === 'builder' ? 'prime-builder' : detail.target === 'media' ? 'prime-media' : 'prime-computer'}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120); };
const LABEL: Record<string, string> = { math: 'Calculating', build: 'Building it in Prime Builder', model: 'Making a 3D model in Prime Media', video: 'Making a video in Prime Media', image: 'Designing an image in Prime Media', music: 'Composing music in Prime Media', song: 'Writing and singing a song in Prime Media', document: 'Writing the document', computer: 'Preparing steps for your computer', trading: 'Trading code', answer: 'Answering' };
const AGREE: Record<string, [string, string]> = { agree: ['bg-emerald-500/20 text-emerald-300', 'checked by a second AI provider: they agree'], reconciled: ['bg-sky-500/20 text-sky-300', 'two providers disagreed; corrected answer shown'], single_model: ['bg-slate-500/20 text-slate-300', 'one AI model answered (not cross-checked)'] };
const autoKey = 'prime-ask-autobuild';

const warm = (profile: 'plain' | 'webgl') => { void fetch('/api/agent/core/warm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }) }).catch(() => undefined); };
export const PrimeAsk: React.FC = () => {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [route, setRoute] = useState<any>(null); const [answer, setAnswer] = useState<any>(null); const [doc, setDoc] = useState<any>(null); const [math, setMath] = useState<any>(null); const [err, setErr] = useState('');
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(autoKey) !== '0'; } catch { return true; } }); const t = useRef<any>(null);
  useEffect(() => () => clearInterval(t.current), []);
  const warmed = useRef(false); const onFocus = () => { if (!warmed.current) { warmed.current = true; warm('plain'); } };
  const setAutoP = (v: boolean) => { setAuto(v); try { localStorage.setItem(autoKey, v ? '1' : '0'); } catch { /* private mode */ } };
  const [lab,openLab]=useState(false);
  const [project,setProject]=useState<string|null>(null);
  const [web,setWeb]=useState('');
  const go = async () => {
    const clean=text.trim();
    if(busy||clean.length<2)return;
    setWeb('');setErr('');setRoute(null);setAnswer(null);setMath(null);setDoc(null);
    const url=webTarget(clean);
    if(url){setWeb(url);return}
    if(/^(?:open|visit|go to)\s/i.test(clean)&&/https?:|www\./i.test(clean)){setErr('Enter a single HTTPS website address without login details.');return}
    if(/^(?:create|make|build|generate|design|produce)\b/i.test(clean)&&/\b(?:and|plus|also)\b|[+,]/i.test(clean)&&suggest(clean).length>1&&!/\b(?:my computer|my files|delete|rename|pinescript|mql5|mt5)\b/i.test(clean)){
      if(project!==null){setErr('Finish or close the open project before starting another.');return}setProject(clean);return;
    }
    try { await execute() } catch {setBusy(false);setErr('Connection interrupted. Check Work Center before retrying.')}
  };
  useEffect(()=>{
    const lesson=(e:Event)=>{
      const text=(e as CustomEvent).detail;
      if(typeof text!=='string')return;
      if(project!==null){setErr('Close your current project before importing the lesson.');return}
      setProject(text);setTimeout(()=>document.querySelector('[data-testid=project-flow]')?.scrollIntoView({block:'start'}),100);
    };
    window.addEventListener('prime-lesson-brief',lesson);
    return ()=>window.removeEventListener('prime-lesson-brief',lesson);
  },[project]);
  const execute = async () => {
    const record=liveSession.captureExchange(text.trim());
    const q = text.trim(); if (q.length < 2 || busy) return; setBusy(true); setErr(''); setRoute(null); setAnswer(null); setDoc(null); setMath(null);
    const r = await j('/api/agent/core/route', 'POST', { text: q }); if (!r.ok) { setBusy(false); setErr(r.error || 'Could not understand that.'); return; } const rt = r.route; setRoute(rt);
    if (rt.intent === 'build') { handOff({ target: 'builder', text: q, autostart: true }); setBusy(false); return; }
    if (['model', 'video', 'image', 'music'].includes(rt.intent)) { handOff({ target: 'media', mode: rt.intent, text: q, autostart: true, vocals: !!rt.vocals }); setBusy(false); return; }
    if (rt.intent === 'computer') { handOff({ target: 'computer', text: q }); setBusy(false); return; }
    if (rt.intent === 'trading') { setBusy(false); return; }
    if (rt.intent === 'math') { const m = await j('/api/agent/core/math', 'POST', { text: q }); setBusy(false); if (m.ok) {setMath(m);record(String(m.result?.answer??m.modelAnswer??""))} else setErr(m.error || 'Could not work that out.'); return; }
    if (rt.intent === 'document') {
      const s = await j('/api/agent/core/media/document', 'POST', { request: q, format: rt.format }); if (!s.ok) { setBusy(false); setErr(s.error || 'Could not start the document.'); return; }
      clearInterval(t.current); t.current = setInterval(async () => { const p = await j(`/api/agent/core/media/${s.taskId}`); if (!p.ok || p.state !== 'running') { clearInterval(t.current); setBusy(false); if (p.ok && p.state === 'done') setDoc(p.result); else setErr(p.error || 'The document failed.'); } }, 1500); return;
    }
    const a = await j('/api/agent/core/brain/ask', 'POST', { question: q }); setBusy(false);
    if (!a.ok) { setErr(a.error || 'No AI model answered. Add a free key on the server (the Prime Builder panel lists them).'); if (rt.suggestion && auto) handOff({ target: 'builder', text: rt.suggestion, autostart: true }); return; }
    record(a.text);setAnswer(a); if (rt.suggestion && auto) handOff({ target: 'builder', text: `${rt.suggestion}. Base it on this explanation:\n${String(a.text).slice(0, 3000)}`, autostart: true });
  };
  return (
    <section className="rounded-2xl border border-amber-300/30 bg-gradient-to-br from-amber-400/[0.08] via-fuchsia-500/[0.04] to-cyan-500/[0.06] p-4" data-testid="prime-ask">
      <label htmlFor="ask-text" className="mb-1 block text-lg font-bold text-amber-100">Ask Prime anything</label>
      <p className="mb-2 text-xs text-slate-400">Ask a question, or say what to make: an app, website, game, 3D object, video, image, music, a PDF/Word/PowerPoint/Excel file, or a task on your computer.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea id="ask-text" data-testid="ask-input" onFocus={onFocus} rows={2} className="flex-1 rounded-xl border border-white/10 bg-black/30 p-3 text-sm" maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void go(); } }} placeholder="e.g. “How do I size a gold position with 1% risk?” · “Make a YouTube thumbnail: Gold breaks 2700” · “Build a trading journal app”" />
        <button type="button" data-testid="ask-go" disabled={busy || text.trim().length < 2} onClick={go} className="rounded-xl bg-amber-400 px-6 py-2 font-bold text-black disabled:opacity-50">{busy ? 'Working…' : 'Go'}</button>
      </div>
      {web&&<a className="mt-3 block break-all text-sm text-cyan-200 underline" href={web} target="_blank" rel="noopener noreferrer">Open {web} in a new tab</a>}
      <button type="button" className="mr-2 mt-3 rounded-xl border border-violet-300/40 bg-violet-300/10 px-3 py-2 text-sm font-semibold text-violet-100" aria-expanded={lab} onClick={()=>openLab(!lab)}>Discovery Lab</button>
      {lab&&<DiscoveryLab initial={text} build={v=>{if(project!==null){setErr('Close the current project before opening another.');return}setProject('Web app: '+v);openLab(false)}}/>}
      {project===null?<button type="button" disabled={busy} className="mt-3 rounded-xl border border-cyan-300/40 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-200" onClick={()=>setProject(text)}>Project mode · Build multiple outputs</button>:<ProjectFlow text={project} close={()=>setProject(null)}/>}
      <label className="mt-2 flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={auto} onChange={(e) => setAutoP(e.target.checked)} data-testid="ask-auto" /> When a question could become a tool (a calculator, tracker, planner…), build it automatically too</label>
      {err && <p className="mt-2 rounded bg-rose-500/15 p-2 text-sm text-rose-200" role="alert">{err}</p>}
      {route && <p className="mt-2 text-sm" data-testid="ask-route"><span className="rounded-full bg-white/10 px-2 py-0.5">{LABEL[route.vocals ? 'song' : route.intent] || route.intent}</span> <span className="text-xs text-slate-500">({route.reason}; decided by {route.engine})</span></p>}
      {route?.intent === 'trading' && <div className="mt-2 rounded-xl border border-white/10 p-3 text-sm" data-testid="ask-trading">Pine Script and MQL5 are written and checked by the <b>Agent chat</b> on this page (MQL5 compiles through your MT5 Bridge). Paste your request there. <button type="button" className="ml-2 rounded bg-white/10 px-2 py-0.5 text-xs" onClick={() => navigator.clipboard?.writeText(text)}>Copy request</button></div>}
      {answer && (
        <div className="mt-3 space-y-2" data-testid="ask-answer">
          <div className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded-full px-2 py-0.5 ${AGREE[answer.agreement]?.[0] || ''}`}>{AGREE[answer.agreement]?.[1] || answer.agreement}</span><span className="text-slate-500">{(answer.models || []).join(' · ')}</span></div>
          <div className="whitespace-pre-wrap rounded-xl bg-black/30 p-3 text-sm leading-relaxed">{answer.text}</div>
          {answer.issues?.length > 0 && <details className="text-xs text-slate-400"><summary>What the cross-check found</summary><ul className="list-disc pl-5">{answer.issues.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></details>}
          {route?.suggestion && <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="ask-suggestion"><span className="text-slate-300">{auto ? 'Also building:' : 'Put it to work:'} <b>{route.suggestion}</b></span>{!auto && <button type="button" className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-black" onClick={() => handOff({ target: 'builder', text: `${route.suggestion}. Base it on this explanation:\n${String(answer.text).slice(0, 3000)}`, autostart: true })}>Build it</button>}</div>}
        </div>
      )}
      {math && (
        <div className="mt-3 space-y-2 text-sm" data-testid="ask-math">
          {math.result && <div className="rounded-xl bg-black/30 p-3"><div className="text-lg font-bold text-amber-100" data-testid="ask-math-answer">{math.result.check && !math.result.check.correct ? math.result.answer : math.result.check ? math.modelAnswer : math.result.answer}</div>
            <div className="mt-1 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-emerald-300">{math.source === 'computed' ? `computed ${math.result.method === 'exact' ? 'exactly (fractions)' : math.result.method === 'symbolic' ? 'symbolically' : 'numerically'} by the maths engine` : math.result.check?.correct ? 'AI answer checked by calculation: correct' : 'AI answer was WRONG; corrected by calculation'}</span><span className="text-slate-500">{math.engine}</span></div>
            {math.result.check && !math.result.check.correct && <p className="mt-1 text-xs text-orange-200" data-testid="ask-math-corrected">The AI said “{math.modelAnswer}”. {math.result.check.detail}.</p>}
            <ul className="mt-2 list-disc pl-5 text-xs text-slate-400">{math.result.steps.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>}
          {math.source === 'model-unchecked' && <div className="rounded-xl bg-black/30 p-3"><div className="font-bold">{math.modelAnswer}</div><p className="text-xs text-orange-200">Answered by {math.engine}; this kind of question could not be checked by calculation.</p></div>}
          {math.explanation && <details className="text-xs text-slate-400"><summary>Working</summary><p className="whitespace-pre-wrap">{math.explanation}</p></details>}
        </div>
      )}
      {doc && (
        <div className="mt-3 space-y-2 text-sm" data-testid="ask-doc">
          <div className="flex flex-wrap items-center gap-2"><b>{doc.title}</b><span className={`rounded-full px-2 text-xs ${doc.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`}>{doc.checks.filter((c: any) => c.ok).length}/{doc.checks.length} checks passed</span><span className="text-xs text-slate-500">written by {doc.engine}</span></div>
          <div className="flex flex-wrap gap-2">{Object.entries(doc.artifacts || {}).map(([k, id]) => <a key={k} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs" href={`/api/agent/core/artifacts/${id}/file?download=1`} data-testid={`ask-dl-${k}`}>Download {k.toUpperCase()}</a>)}</div>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-black/30 p-2 text-xs">{doc.preview}</pre>
        </div>
      )}
    </section>
  );
};
