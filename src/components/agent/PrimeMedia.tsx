import React, { useEffect, useRef, useState } from 'react';

/**
 * PRIME MEDIA — real files made on the server:
 *  • 3D object → GLB (apps/games/AR/Blender), STL (3D printing), OBJ, interactive viewer; checked by loading it in three.js.
 *  • Video → MP4 (H.264/AAC) with animated scenes, charts, captions and original music; checked with ffprobe and frame samples.
 * Every check shown is the server's real result.
 */
const j = (url: string, method = 'GET', body?: unknown) => fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }).then(async (r) => { try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; } });
const file = (id?: string, dl = false) => (id ? `/api/agent/core/artifacts/${id}/file${dl ? '?download=1' : ''}` : '');
type Tab = 'model' | 'video' | 'image' | 'music';
const LABEL: Record<Tab, string> = { model: '3D object', video: 'Video', image: 'Image', music: 'Music' };
const IDEAS: Record<Tab, string[]> = { image: ['YouTube thumbnail: Gold breaks 2700, what next?', 'logo for PrimePipFX', 'Instagram post: Risk only 1% per trade', 'TikTok story: سونا آج کہاں جائے گا'], music: ['upbeat motivational intro for a trading channel', 'chill lofi study beat', 'epic cinematic trailer music', 'calm ambient background for a lesson'], model: ['a red sports car', 'a wooden dining table with four legs', 'a friendly robot', 'a rocket on a launch pad'], video: ['A 30-second explainer on position sizing for gold traders: risk 1% per trade, stop loss first, size from stop distance.', 'Top 5 rules of trading discipline, for beginners', 'Why the US dollar moves gold: interest rates, real yields and safe-haven demand'] };

const warm = (profile: 'plain' | 'webgl') => { void fetch('/api/agent/core/warm', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }) }).catch(() => undefined); };
export const PrimeMedia: React.FC = () => {
  const [open, setOpen] = useState(false); const [tab, setTab] = useState<Tab>('model'); const [size, setSize] = useState(''); const [vocals, setVocals] = useState(false); const [text, setText] = useState(''); const [secs, setSecs] = useState(30); const [aspect, setAspect] = useState('16:9');
  const [busy, setBusy] = useState(false); const [steps, setSteps] = useState<any[]>([]); const [res, setRes] = useState<any>(null); const [err, setErr] = useState(''); const t = useRef<any>(null);
  useEffect(() => () => clearInterval(t.current), []);
  useEffect(() => { if (open) warm(tab === 'model' ? 'webgl' : 'plain'); }, [open, tab]); // start the browser while the person types
  const pending = useRef<string | null>(null);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent).detail || {}; if (d.target !== 'media' || !['model', 'video', 'image', 'music'].includes(d.mode)) return; setOpen(true); setTab(d.mode); setRes(null); setErr(''); setSteps([]); setText(String(d.text || '')); setVocals(!!d.vocals); pending.current = d.autostart ? String(d.text || '') : null; }; window.addEventListener('prime-ask', on); return () => window.removeEventListener('prime-ask', on); }, []);
  const go = async () => {
    setErr(''); setRes(null); setSteps([]); setBusy(true);
    const r = await j(`/api/agent/core/media/${tab}`, 'POST', tab === 'video' ? { request: text, seconds: secs, aspect } : tab === 'music' ? { request: text, seconds: secs, vocals } : tab === 'image' ? { request: text, size: size || undefined } : { request: text }); if (!r.ok) { setBusy(false); setErr(r.error || 'Could not start.'); return; }
    clearInterval(t.current); t.current = setInterval(async () => { const s = await j(`/api/agent/core/media/${r.taskId}`); if (!s.ok) { clearInterval(t.current); setBusy(false); setErr(s.error || 'Lost track of the task.'); return; } setSteps(s.steps || []); if (s.state !== 'running') { clearInterval(t.current); setBusy(false); if (s.state === 'done') setRes({ ...s.result, kind: tab }); else setErr(s.error || 'It failed.'); } }, 1500);
  };
  useEffect(() => { if (open && pending.current !== null && text === pending.current) { pending.current = null; void go(); } }, [open, tab, text]); // eslint-disable-line react-hooks/exhaustive-deps
  const Checks = ({ c }: { c: any[] }) => <ul className="space-y-0.5 text-xs" data-testid="pm-checks">{c.map((x, i) => <li key={i}><span className={x.ok ? 'text-emerald-300' : 'text-rose-300'}>{x.ok ? 'PASS' : 'FAIL'}</span> {x.name} <span className="text-slate-500">({x.detail})</span></li>)}</ul>;
  const A = res?.artifacts || {};
  return (
    <section className="rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-fuchsia-500/[0.06] to-transparent p-4" data-testid="prime-media">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span><b className="text-fuchsia-200">Prime Media</b> <span className="text-sm text-slate-400">— real 3D model files and MP4 videos, made and checked on the server</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="flex flex-wrap gap-2" role="tablist">{(['model', 'video', 'image', 'music'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} type="button" className={`rounded-full px-3 py-1 ${tab === k ? 'bg-fuchsia-400 text-black' : 'bg-white/10'}`} onClick={() => { setTab(k); setRes(null); setErr(''); setSteps([]); }}>{LABEL[k]}</button>)}</div>
          <textarea aria-label={{ model: 'Describe the 3D object', video: 'Describe the video or paste a script', image: 'Describe the image', music: 'Describe the music' }[tab]} data-testid="pm-input" className="h-20 w-full rounded-xl border border-white/10 bg-black/30 p-2" value={text} onChange={(e) => setText(e.target.value)} placeholder={{ model: 'e.g. a wooden chair with a tall back', video: 'A topic, or paste your own script; each sentence becomes part of a scene.', image: 'e.g. YouTube thumbnail: Gold breaks 2700, what next?', music: 'e.g. upbeat motivational intro, 30 seconds' }[tab]} />
          <div className="flex flex-wrap gap-2">{IDEAS[tab].map((x) => <button key={x} type="button" className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300" onClick={() => setText(x)}>{x.length > 48 ? `${x.slice(0, 46)}…` : x}</button>)}</div>
          {tab === 'image' && <label className="flex items-center gap-2">Size <select aria-label="Image size" className="rounded bg-black/40 p-1" value={size} onChange={(e) => setSize(e.target.value)}><option value="">Pick from my words</option><option value="thumbnail">YouTube thumbnail 1280×720</option><option value="square">Instagram post 1080×1080</option><option value="story">Story / Reel 1080×1920</option><option value="poster">Poster 1080×1350</option><option value="banner">Banner 1500×500</option><option value="logo">Logo 1024×1024</option></select></label>}
          {tab === 'music' && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={vocals} onChange={(e) => setVocals(e.target.checked)} data-testid="pm-vocals" /> Sing it: add a sung vocal (a robotic synthetic voice, in tune and on time). Put the lyrics after a colon, e.g. “song about discipline: plan the trade, trade the plan”.</label>}
          {tab === 'music' && <label className="flex items-center gap-2">Length <select aria-label="Music length" className="rounded bg-black/40 p-1" value={secs} onChange={(e) => setSecs(+e.target.value)}>{[15, 30, 45, 60, 90, 120].map((x) => <option key={x} value={x}>{x} s</option>)}</select></label>}
          {tab === 'video' && <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2">Length <select aria-label="Video length" className="rounded bg-black/40 p-1" value={secs} onChange={(e) => setSecs(+e.target.value)}>{[15, 30, 45, 60, 90].map((s) => <option key={s} value={s}>{s} s</option>)}</select></label><label className="flex items-center gap-2">Shape <select aria-label="Video shape" className="rounded bg-black/40 p-1" value={aspect} onChange={(e) => setAspect(e.target.value)}><option value="16:9">16:9 YouTube</option><option value="9:16">9:16 TikTok / Reels / Shorts</option><option value="1:1">1:1 Instagram</option></select></label></div>}
          <button type="button" data-testid="pm-go" disabled={busy || text.trim().length < 3} onClick={go} className="rounded-xl bg-fuchsia-400 px-5 py-2 font-bold text-black disabled:opacity-50">{busy ? 'Making…' : { model: 'Make 3D model', video: 'Make video', image: 'Make image', music: 'Make music' }[tab]}</button>
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert">{err}</p>}
          {steps.length > 0 && <ol className="space-y-0.5 text-xs text-slate-300" data-testid="pm-steps">{steps.map((s, i) => <li key={i}>✓ <b>{s.name}</b> — {s.detail}</li>)}{busy && <li className="text-sky-300">… working</li>}</ol>}
          {res && (
            <div className="space-y-2" data-testid="pm-result">
              <div className="flex flex-wrap items-center gap-2"><b className="text-base">{res.title}</b><span className={`rounded-full px-2 text-xs ${res.ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`}>{res.checks.filter((c: any) => c.ok).length}/{res.checks.length} checks passed</span><span className="text-xs text-slate-500">engine: {res.engine}</span></div>
              {res.kind === 'model' && A.png && <img alt={`Server render of ${res.title}`} src={file(A.png)} className="max-h-60 rounded-xl border border-white/10" data-testid="pm-render" />}
              {res.kind === 'model' && <iframe title={`3D view of ${res.title}`} sandbox="allow-scripts" srcDoc={res.viewer} className="h-[380px] w-full rounded-xl border border-white/10" data-testid="pm-viewer" />}
              {res.kind === 'video' && <video controls playsInline className="max-h-[480px] w-full rounded-xl border border-white/10 bg-black" src={file(A.mp4)} poster={file(A.png)} data-testid="pm-video" />}
              {res.kind === 'image' && A.png && <img alt={res.title} src={file(A.png)} className="max-h-[480px] max-w-full rounded-xl border border-white/10" data-testid="pm-image" />}
              {res.kind === 'image' && <p className="text-xs text-slate-400">{res.width}×{res.height} ({res.size}){res.rounds ? ` · fixed after ${res.rounds} repair round(s)` : ''}{res.removed?.length ? ` · removed for safety: ${[...new Set(res.removed)].join(', ')}` : ''}</p>}
              {res.kind === 'music' && A.mp3 && <audio controls className="w-full" src={file(A.mp3)} data-testid="pm-audio" />}
              {res.kind === 'music' && res.vocals && <details className="text-xs text-slate-300" open data-testid="pm-lyrics"><summary>Lyrics ({res.engine}) · voice: {res.voice}</summary><p className="whitespace-pre-wrap">{res.lyrics.join('\n')}</p></details>}
              {res.kind === 'music' && <p className="text-xs text-slate-400">{res.seconds} s · {res.bpm} BPM · {res.mode} · {res.sections.join(' → ')}</p>}
              {res.kind === 'video' && <p className="text-xs text-slate-400">{res.width}×{res.height}, {res.seconds} s, {res.scenes} scenes · narration: {res.narration}</p>}
              <Checks c={res.checks} />
              <div className="flex flex-wrap gap-2">{Object.entries(A).map(([k, id]) => <a key={k} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs" href={file(String(id), true)} data-testid={`pm-dl-${k}`}>Download {k.toUpperCase()}</a>)}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
