import {WindowsSetup} from './WindowsSetup';
import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * PRIME DRIVE — say or type what you want; Prime looks at your screen and uses your mouse and keyboard.
 * The computer asks first, checks every step itself, and stops as soon as you move the mouse or press a key.
 */
interface Step { t: number; kind: 'say' | 'plan' | 'act' | 'problem'; text: string }
interface Run { id: string; goal: string; mode: 'drive' | 'show'; state: 'asking' | 'working' | 'done' | 'stopped' | 'failed'; steps: Step[]; answer: string }
interface Device { id: string; name: string; online: boolean; ready: boolean }
const call = async (path: string, body?: unknown) => { try { return await fetch(`/api/agent/core/drive${path}`, { method: body ? 'POST' : 'GET', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json()); } catch { return { ok: false, error: 'The server did not answer. Try again in a moment.' }; } };
const STATE: Record<Run['state'], string> = { asking: 'Press y in the Prime Companion window on your computer', working: 'Working. Move the mouse or press a key to stop', done: 'Done', stopped: 'Stopped', failed: 'Could not finish' };
const LOOK: Record<Step['kind'], string> = { say: 'text-cyan-200', plan: 'text-violet-200', act: 'text-emerald-300', problem: 'text-amber-200' };
const LANGS = [['en-US', 'English'], ['ur-PK', 'اردو'], ['hi-IN', 'हिन्दी'], ['pa-Guru-IN', 'ਪੰਜਾਬੀ']] as const;
const live = (r: Run | null) => !!r && (r.state === 'asking' || r.state === 'working');

export const PrimeDrive: React.FC<{initialGoal?:string;onBusy?:(busy:boolean)=>void}> = ({initialGoal,onBusy}) => {
  const [open, setOpen] = useState(initialGoal!==undefined); const [info, setInfo] = useState<{ devices: Device[]; seesPictures: boolean } | null>(null); const [device, setDevice] = useState(''); const [goal, setGoal] = useState(initialGoal||'');
  const [run, setRun] = useState<Run | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [hearing, setHearing] = useState(false); const [lang, setLang] = useState<string>('en-US'); const rec = useRef<any>(null);
  useEffect(()=>onBusy?.(busy||live(run)),[busy,run?.state,onBusy]);
  const load = useCallback(async () => { const r = await call('/devices'); if (!r.ok) { setErr(r.error || 'Only the owner can use Prime Drive.'); return; } setInfo(r); setErr(''); setDevice((d) => r.devices.some((x:Device)=>x.id===d) ? d : (r.devices.find((x: Device) => x.online && x.ready) || r.devices[0])?.id || ''); }, []);
  useEffect(() => { if (!open) return; void load(); const t = setInterval(() => { if (!document.hidden) void load(); }, 5000); return () => clearInterval(t); }, [open, load]);
  useEffect(() => { const on = (e: Event) => { setOpen(true); setRun((e as CustomEvent).detail); }; window.addEventListener('ppfx-prime-drive', on); return () => { window.removeEventListener('ppfx-prime-drive', on); try { rec.current?.abort(); } catch { /* none */ } }; }, []);
  useEffect(() => { if (!live(run)) return; const t = setInterval(async () => { const r = await call(`/${run!.id}`); if (r.ok) setRun((prev)=>prev?.id===r.run.id&&live(prev)?r.run:prev); }, 1000); return () => clearInterval(t); }, [run?.id, run?.state]);
  const start = async (mode: 'drive' | 'show', text = goal) => { if (text.trim().length < 3) return; setErr(''); setBusy(true); const r = await call('/start', { goal: text, deviceId: device || undefined, mode }); setBusy(false); if (r.ok) setRun(r.run); else setErr(r.error); };
  const stop = async () => { if (!run) return; const r = await call(`/${run.id}/stop`, {}); if (r.ok) setRun(r.run); else setErr(r.error); };
  const talk = () => {
    if (hearing) { rec.current?.stop(); return; } const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) { setErr('Voice needs Chrome or Edge. Please type.'); return; }
    const r = new SR(); rec.current = r; r.lang = lang; r.interimResults = true; r.onresult = (e: any) => setGoal(Array.from(e.results as ArrayLike<any>).map((x) => x[0].transcript).join(' ').trim()); r.onend = () => setHearing(false); r.onerror = (e: any) => { setHearing(false); if (e.error === 'not-allowed') setErr('Allow the microphone in your browser, or type.'); }; setHearing(true); r.start();
  };
  const chosen = info?.devices.find((d) => d.id === device);
  return (
    <section className="rounded-2xl border border-cyan-400/25 bg-gradient-to-br from-cyan-500/[0.08] to-transparent p-4" data-testid="prime-drive">
      <button type="button" className="flex w-full items-center justify-between text-left" disabled={busy||live(run)||initialGoal!==undefined} onClick={() => setOpen(!open)} aria-expanded={open} data-testid="drive-toggle">
        <span><b className="text-cyan-200">Prime Drive</b> <span className="text-sm text-slate-400">— talk to Prime; he sees your screen and uses your mouse and keyboard</span></span><span className="text-slate-400">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="rounded-xl border border-cyan-400/20 bg-black/20 p-3 text-xs text-slate-300">While Prime works, pictures of your main screen go to your server and its AI model. Close private things first. Your computer asks before each session and before sending, deleting or submitting. Prime never types passwords, pays, or places trades. <b>Move the mouse or press any key to stop.</b></p>
          {err && <p role="alert" className="rounded bg-rose-500/15 p-2 text-rose-200">{err}</p>}
          {/^open (?:google )?chrome$/i.test(goal)&&<p className="rounded-lg bg-cyan-900/30 p-3 text-sm">To launch the installed browser, use the latest Windows ZIP below and approve the task on your PC. <a className="underline text-cyan-200" href="https://www.google.com/" target="_blank" rel="noreferrer">Open Google in this browser instead ↗</a></p>}
          {info && <WindowsSetup/>}
          {chosen && (!chosen.online || !chosen.ready) && <p className="text-amber-200">{!chosen.online ? `${chosen.name} is offline. Start Prime Companion on it.` : `${chosen.name} needs the new files. Download the updated ZIP, extract it and restart.`}</p>}
          {info && !info.seesPictures && <p className="text-amber-200">No AI model that can see pictures is set up on the server, so only instant commands work, such as "scroll down" or "next tab".</p>}
          <div className="flex flex-wrap gap-2">
            {info && info.devices.length > 1 && <label className="text-xs text-slate-400">Computer<select className="ml-2 rounded border border-white/10 bg-black/40 px-2 py-1 text-white" value={device} onChange={(e) => setDevice(e.target.value)}>{info.devices.map((d) => <option key={d.id} value={d.id}>{d.name}{d.online ? '' : ' (offline)'}</option>)}</select></label>}
            <label className="text-xs text-slate-400">Voice language<select className="ml-2 rounded border border-white/10 bg-black/40 px-2 py-1 text-white" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <textarea aria-label="What should Prime do on your computer?" value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} maxLength={300} dir="auto" placeholder="e.g. Open Notepad and write my trading plan headings" className="min-w-0 w-full flex-1 rounded-lg border border-white/10 bg-black/30 p-2" data-testid="drive-goal" />
            <button type="button" onClick={talk} className={`rounded-lg border px-3 py-2 ${hearing ? 'border-rose-400 text-rose-200' : 'border-white/15'}`} aria-pressed={hearing}>{hearing ? '● Listening…' : '🎤 Speak'}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {live(run) ? <button type="button" onClick={() => void stop()} className="rounded-lg bg-rose-500 px-4 py-2 font-semibold text-white" data-testid="drive-stop">Stop now</button> : <>
              <button type="button" disabled={busy || !chosen?.online || !chosen.ready || goal.trim().length < 3} onClick={() => void start('drive')} className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-black disabled:opacity-40" data-testid="drive-start">Allow task</button>
              <button type="button" disabled={busy || !chosen?.online || !chosen.ready || goal.trim().length < 3} onClick={() => void start('show')} className="rounded-lg border border-white/15 px-4 py-2 disabled:opacity-40">Show me the first steps only</button></>}
            {!live(run) && ['scroll down', 'scroll up', 'next tab', 'go back'].map((q) => <button key={q} type="button" disabled={busy||!chosen?.online||!chosen.ready} onClick={() => void start('drive', q)} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{q}</button>)}
          </div>
          {run && <div className="rounded-xl border border-white/10 bg-black/30 p-3" data-testid="drive-run"><p role="status" className="font-semibold">{STATE[run.state]}</p><p className="text-xs text-slate-400" dir="auto">{run.goal}</p>
            <ol className="mt-2 max-h-64 space-y-1 overflow-auto">{run.steps.map((s, i) => <li key={i} dir="auto" className={LOOK[s.kind]}>{s.kind === 'act' ? '✓ ' : s.kind === 'problem' ? '! ' : ''}{s.text}</li>)}</ol>
            {!live(run) && run.answer && <p className="mt-2" dir="auto">{run.answer}</p>}</div>}
        </div>
      )}
    </section>
  );
};
