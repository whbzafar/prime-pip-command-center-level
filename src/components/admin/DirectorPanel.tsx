import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Download, ShieldCheck, Wand2, Wrench } from 'lucide-react';
import { getStoredToken } from '../../utils/authClient';

/* AI Director (admin): plan a video scene by scene, edit every decision, preview platform safe zones, and run quality control on the rendered file. */
const api = async (path: string, init: RequestInit & { json?: unknown } = {}): Promise<any> => {
  const t = getStoredToken(); const { json, ...rest } = init;
  const r = await fetch(`/api/admin/director${path}`, { credentials: 'include', ...rest, headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: json !== undefined ? JSON.stringify(json) : rest.body });
  if (r.headers.get('content-type')?.includes('video/')) return r.blob();
  const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.error || `Request failed (${r.status})`); return j;
};
const box = 'rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100';
const btn = 'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-60';
const ROLE_COLOR: Record<string, string> = { hook: 'bg-rose-500', intro: 'bg-orange-400', explain: 'bg-sky-500', data: 'bg-emerald-500', proof: 'bg-teal-500', conclusion: 'bg-violet-500', cta: 'bg-fuchsia-500', brand: 'bg-amber-400' };
const KINDS = ['screen', 'chart', 'infographic', 'broll', 'kinetic-text'];
const SFX = ['none', 'hit', 'pop', 'whoosh'];
const STATUS = { pass: 'text-emerald-300', warn: 'text-amber-300', fail: 'text-rose-300' } as const;
const DECISION: Record<string, { label: string; cls: string; text: string }> = {
  approve: { label: 'APPROVE', cls: 'bg-emerald-500/20 text-emerald-300', text: 'Eligible to publish. A person still decides.' },
  review: { label: 'NEEDS REVIEW', cls: 'bg-amber-500/20 text-amber-300', text: 'A person must watch it before publishing.' },
  blocked: { label: 'BLOCKED', cls: 'bg-rose-500/20 text-rose-300', text: 'Critical problem: fix it before publishing.' },
};

export const DirectorPanel: React.FC = () => {
  const [cat, setCat] = useState<any>(null); const [script, setScript] = useState(''); const [platform, setPlatform] = useState('reels'); const [style, setStyle] = useState('auto'); const [useAi, setUseAi] = useState(true);
  useEffect(() => { const f = (e: Event) => { const d = (e as CustomEvent).detail || {}; if (d.script) setScript(String(d.script)); if (d.platform) setPlatform(String(d.platform)); }; window.addEventListener('ppfx-director-script', f); return () => window.removeEventListener('ppfx-director-script', f); }, []);
  const [plan, setPlan] = useState<any>(null); const [rec, setRec] = useState<any>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const [report, setReport] = useState<any>(null); const [file, setFile] = useState<File | null>(null); const [fixedUrl, setFixedUrl] = useState(''); const [jobs, setJobs] = useState<any[]>([]);
  const fileBlob = useRef<Blob | null>(null);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 7000); };
  useEffect(() => { api('/catalog').then(setCat).catch((e) => flash(String(e.message))); }, []);
  const refreshJobs = () => api('/jobs').then((j) => setJobs(j.jobs)).catch(() => {});
  useEffect(() => { void refreshJobs(); }, []);
  const preset = useMemo(() => cat?.platforms.find((p: any) => p.id === platform), [cat, platform]);

  const makePlan = async () => {
    setBusy('plan'); setReport(null);
    try { const j = await api('/plan', { method: 'POST', json: { script, platform, style, useAi } }); setPlan(j.plan); setRec(j.recommendation); setNote(j.aiNote); void refreshJobs(); } catch (e: any) { flash(e.message); } finally { setBusy(''); }
  };
  const edit = (i: number, patch: any) => setPlan((p: any) => { const scenes = p.scenes.map((s: any, k: number) => (k === i ? { ...s, ...patch } : s)); return { ...p, scenes }; });
  const setDur = (i: number, d: number) => setPlan((p: any) => { let t = 0; const scenes = p.scenes.map((s: any, k: number) => { const dur = k === i ? Math.max(1, d) : s.end - s.start; const o = { ...s, start: Math.round(t * 100) / 100, end: Math.round((t + dur) * 100) / 100 }; t = o.end; return o; }); return { ...p, scenes, durationSec: t }; });
  const removeScene = (i: number) => setPlan((p: any) => ({ ...p, scenes: p.scenes.filter((_: any, k: number) => k !== i) }));
  const recheck = async () => { setBusy('check'); try { const j = await api('/plan/validate', { method: 'POST', json: { plan } }); setPlan(j.plan); flash(j.fixes.length ? `Fixed: ${j.fixes.join('; ')}` : 'Plan is valid. Nothing needed fixing.'); } catch (e: any) { flash(e.message); } finally { setBusy(''); } };
  const download = (data: BlobPart, name: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

  const runQc = async (blob: Blob) => {
    setBusy('qc'); setReport(null);
    try {
      let planId = ''; if (plan) planId = (await api('/qc/plan', { method: 'POST', json: { plan } })).planId;
      const j = await api(`/qc?platform=${platform}${planId ? `&planId=${planId}` : ''}`, { method: 'POST', body: blob }); setReport(j.report); void refreshJobs();
    } catch (e: any) { flash(e.message); } finally { setBusy(''); }
  };
  const repair = async () => {
    if (!fileBlob.current) return; setBusy('repair');
    try { const out: Blob = await api('/qc/repair', { method: 'POST', body: fileBlob.current }); fileBlob.current = out; if (fixedUrl) URL.revokeObjectURL(fixedUrl); setFixedUrl(URL.createObjectURL(out)); flash('Audio repaired. Checking the repaired file again…'); await runQc(out); }
    catch (e: any) { flash(e.message); setBusy(''); }
  };
  const canRepair = report?.checks?.some((c: any) => c.repair && c.status !== 'pass');

  return (
    <div className="space-y-4 rounded-2xl border border-cyan-400/30 bg-cyan-500/5 p-4" data-testid="director-panel">
      <div className="flex items-center gap-2"><Clapperboard className="h-5 w-5 text-cyan-300" /><h3 className="text-base font-bold text-white">AI Director — scene plan, editing styles, quality control</h3></div>
      {msg && <p className="text-xs text-cyan-200" role="status">{msg}</p>}
      <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        <textarea className={`${box} min-h-[120px]`} placeholder="Paste the narration script. The Director splits it into scenes by speaking time and chooses visuals, emphasis, transitions and sound for each one." value={script} onChange={(e) => setScript(e.target.value)} />
        <div className="space-y-2">
          <select className={`${box} w-full`} value={platform} onChange={(e) => setPlatform(e.target.value)}>{cat?.platforms.map((p: any) => <option key={p.id} value={p.id}>{p.name} · {p.aspect.join(':')}</option>)}</select>
          <select className={`${box} w-full`} value={style} onChange={(e) => setStyle(e.target.value)}><option value="auto">Style: recommend automatically</option>{cat?.styles.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />Let the free AI choose visuals ({cat?.ai ? 'connected' : 'not connected: rules only'})</label>
          <button className={`${btn} w-full justify-center bg-cyan-500 text-slate-950`} disabled={busy === 'plan' || script.trim().length < 20} onClick={makePlan}><Wand2 className="h-4 w-4" />{busy === 'plan' ? 'Directing…' : 'Create scene plan'}</button>
        </div>
      </div>
      {rec && <p className="text-xs text-slate-300">Recommended style: <b className="text-cyan-200">{cat?.styles.find((s: any) => s.id === rec.id)?.name}</b>{rec.reasons.length ? ` (matched: ${rec.reasons.slice(0, 4).join(', ')})` : ''}. {note}</p>}

      {plan && (<>
        <div className="flex h-6 overflow-hidden rounded-lg border border-slate-700" aria-label="Timeline">{plan.scenes.map((s: any) => <div key={s.id} title={`${s.role} ${s.start}–${s.end}s`} className={`${ROLE_COLOR[s.role]} border-r border-slate-950/60 text-center text-[10px] font-bold leading-6 text-slate-950`} style={{ width: `${((s.end - s.start) / plan.durationSec) * 100}%` }}>{s.role}</div>)}</div>
        <p className="text-xs text-slate-400">{plan.scenes.length} scenes · {plan.durationSec.toFixed(1)} s · timing {plan.timing} (from word count until the real voiceover length is known) · {plan.rtl ? 'right-to-left captions' : 'left-to-right captions'} · source: {plan.source}</p>
        <div className="grid gap-3 xl:grid-cols-[1fr_190px]">
          <div className="space-y-2">
            {plan.scenes.map((s: any, i: number) => (
              <div key={s.id} className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-2 text-xs">
                <div className="flex flex-wrap items-center gap-2"><span className={`rounded px-1.5 py-0.5 font-bold text-slate-950 ${ROLE_COLOR[s.role]}`}>{s.role}</span><span className="text-slate-400">{s.start.toFixed(1)}–{s.end.toFixed(1)} s</span>
                  <label className="flex items-center gap-1 text-slate-400">len<input className={`${box} w-16`} type="number" min={1} step={0.1} value={Number((s.end - s.start).toFixed(2))} onChange={(e) => setDur(i, Number(e.target.value))} /></label>
                  {s.role !== 'brand' && <select className={box} value={s.visual.kind} onChange={(e) => edit(i, { visual: { ...s.visual, kind: e.target.value } })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>}
                  <input className={`${box} w-36`} value={s.visual.query} placeholder="visual topic" onChange={(e) => edit(i, { visual: { ...s.visual, query: e.target.value } })} />
                  {i < plan.scenes.length - 1 && <span className="text-slate-400">→ {s.transitionOut.type}{s.transitionOut.ms ? ` ${s.transitionOut.ms}ms` : ''}</span>}
                  <select className={box} value={s.sfx} onChange={(e) => edit(i, { sfx: e.target.value })}>{SFX.map((k) => <option key={k}>{k}</option>)}</select>
                  {s.role !== 'brand' && <button className="ml-auto text-rose-300" onClick={() => removeScene(i)}>remove</button>}</div>
                {s.text && <p className="mt-1.5 text-slate-200" dir={plan.rtl ? 'rtl' : 'ltr'}>{s.text}</p>}
                <p className="mt-1 text-[11px] text-slate-500">{s.emphasis.length ? `Emphasis: ${s.emphasis.join(', ')} · ` : ''}zoom {s.motion.zoomFrom}→{s.motion.zoomTo}{s.visual.dataPolicy === 'real-source-only' ? ' · chart uses real data only' : ''}{s.visual.license === 'licensed-or-generated' ? ' · licensed or generated footage only' : ''} · {s.reason}</p>
              </div>))}
            <div className="flex flex-wrap gap-2"><button className={`${btn} bg-slate-700 text-white`} disabled={busy === 'check'} onClick={recheck}><ShieldCheck className="h-4 w-4" />Check and fix plan</button><button className={`${btn} bg-slate-700 text-white`} onClick={() => download(JSON.stringify(plan, null, 2), 'edit-plan.json', 'application/json')}><Download className="h-4 w-4" />Download plan (JSON)</button></div>
          </div>
          {preset && (<div className="space-y-1 text-center"><div className="relative mx-auto overflow-hidden rounded-lg border border-slate-600 bg-slate-800" style={{ width: 170, aspectRatio: `${preset.aspect[0]} / ${preset.aspect[1]}` }} aria-label="Safe zone preview">
            <div className="absolute inset-x-0 top-0 bg-rose-500/25" style={{ height: `${preset.safe.top * 100}%` }} /><div className="absolute inset-x-0 bottom-0 bg-rose-500/25" style={{ height: `${preset.safe.bottom * 100}%` }} /><div className="absolute inset-y-0 left-0 bg-rose-500/25" style={{ width: `${preset.safe.left * 100}%` }} /><div className="absolute inset-y-0 right-0 bg-rose-500/25" style={{ width: `${preset.safe.right * 100}%` }} />
            <div className="absolute inset-x-[10%] -translate-y-1/2 rounded bg-yellow-300/90 py-0.5 text-[9px] font-bold text-slate-900" style={{ top: `${plan.captionY * 100}%` }}>caption</div></div>
            <p className="text-[11px] text-slate-400">{preset.name}: red = keep clear of text. Defaults, confirm against the platform's current rules.</p></div>)}
        </div>
      </>)}

      <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
        <h4 className="mb-2 text-sm font-bold text-white">Quality control (before publishing)</h4>
        <div className="flex flex-wrap items-center gap-2"><input type="file" accept="video/*" className="text-xs text-slate-300" onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); fileBlob.current = f; setReport(null); setFixedUrl(''); }} />
          <button className={`${btn} bg-emerald-500 text-slate-950`} disabled={!file || busy === 'qc'} onClick={() => file && runQc(fileBlob.current || file)}>{busy === 'qc' ? 'Checking…' : 'Check this video'}</button>
          {canRepair && <button className={`${btn} bg-amber-400 text-slate-950`} disabled={busy === 'repair' || busy === 'qc'} onClick={repair}><Wrench className="h-4 w-4" />Repair audio and re-check</button>}
          {fixedUrl && <a className={`${btn} bg-slate-700 text-white`} href={fixedUrl} download="repaired.mp4"><Download className="h-4 w-4" />Repaired video</a>}</div>
        <p className="mt-1 text-[11px] text-slate-500">Files up to 25 MB. {plan ? 'Checked against the plan above.' : 'No plan loaded: only the video itself is measured.'}</p>
        {report && (<div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-3"><span className="text-3xl font-black text-white">{report.score}<span className="text-sm text-slate-400">/100</span></span><span className={`rounded-lg px-2 py-1 text-xs font-bold ${DECISION[report.decision].cls}`}>{DECISION[report.decision].label}</span><span className="text-xs text-slate-300">{DECISION[report.decision].text} Threshold {report.threshold}; scale covered {report.coverage}%.</span></div>
          {report.blockers.length > 0 && <ul className="list-disc pl-5 text-xs text-rose-300">{report.blockers.map((b: string) => <li key={b}>{b}</li>)}</ul>}
          <div className="grid gap-1.5 sm:grid-cols-2">{Object.entries(report.categories).map(([k, v]: any) => <div key={k} className="text-xs text-slate-300"><div className="flex justify-between"><span className="capitalize">{k} <span className="text-slate-500">({v.weight})</span></span><span>{v.measured ? v.score : 'not measured'}</span></div><div className="h-1.5 rounded bg-slate-800"><div className={`h-1.5 rounded ${v.measured ? 'bg-cyan-400' : 'bg-slate-700'}`} style={{ width: `${v.measured ? v.score : 0}%` }} /></div></div>)}</div>
          <ul className="space-y-0.5 text-xs">{report.checks.map((c: any) => <li key={c.id} className="flex gap-2"><span className={`w-9 shrink-0 font-bold uppercase ${STATUS[c.status as keyof typeof STATUS]}`}>{c.status}</span><span className="text-slate-200">{c.label}: <span className="text-slate-400">{c.detail}</span></span></li>)}</ul>
          <p className="text-[11px] text-slate-500">{report.note}</p></div>)}
      </div>
      {jobs.length > 0 && <details className="text-xs text-slate-400"><summary className="cursor-pointer">Job history ({jobs.length})</summary><ul className="mt-1 space-y-0.5">{jobs.slice(0, 15).map((j) => <li key={j.id}>{j.startedAt.slice(11, 19)} · {j.kind} · {j.status}{j.ms !== undefined ? ` · ${j.ms} ms` : ''}{j.detail ? ` · ${j.detail}` : ''}</li>)}</ul></details>}
    </div>
  );
};
