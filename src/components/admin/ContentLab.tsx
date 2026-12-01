import React, { useState } from 'react';
import { getStoredToken } from '../../utils/authClient';

/**
 * Social Agent · Content Lab: research → hooks & script → posting pack → AI Director.
 * Research is live Google-grounded with the real sources shown; nothing is invented.
 */
const api = async (path: string, body: unknown) => {
  const t = getStoredToken();
  const r = await fetch(`/api/admin/director/lab${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ ok: false, error: `Server answered ${r.status}` }));
  if (!r.ok || !j.ok) throw new Error(j.error || 'Request failed'); return j;
};
const PLATFORMS = ['YouTube', 'TikTok', 'Instagram', 'Facebook', 'X', 'LinkedIn'];
const copy = (t: string) => { try { void navigator.clipboard.writeText(t); } catch { /* */ } };

export const ContentLab: React.FC = () => {
  const [topic, setTopic] = useState('');
  const [lang, setLang] = useState('Roman Urdu');
  const [platform, setPlatform] = useState('reels');
  const [seconds, setSeconds] = useState(45);
  const [plats, setPlats] = useState<string[]>(PLATFORMS.slice(0, 5));
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [res, setRes] = useState<any>(null);
  const [scr, setScr] = useState<any>(null);
  const [pack, setPack] = useState<any>(null);
  const [script, setScript] = useState('');

  const research = async () => { setBusy('Researching live on Google (YouTube, TikTok, Instagram, news)…'); setErr(''); try { setRes(await api('/research', { topic, platforms: plats, lang: lang === 'Roman Urdu' ? 'English' : lang })); } catch (e: any) { setErr(e.message); } setBusy(''); };
  const write = async () => { setBusy('Writing 5 hooks and the full script…'); setErr(''); try { const j = await api('/script', { topic, research: res?.research, platform, seconds, lang }); setScr(j); setScript(j.script); } catch (e: any) { setErr(e.message); } setBusy(''); };
  const makePack = async () => { setBusy('Writing titles, captions and hashtags for every platform…'); setErr(''); try { setPack(await api('/pack', { script, topic, lang: lang === 'Roman Urdu' ? 'English' : lang })); } catch (e: any) { setErr(e.message); } setBusy(''); };
  const toDirector = () => { window.dispatchEvent(new CustomEvent('ppfx-director-script', { detail: { script, platform } })); document.querySelector('[data-testid="director-panel"]')?.scrollIntoView({ behavior: 'smooth' }); };
  const useHook = (h: string) => { const rest = script.split(/(?<=[.!?۔؟])\s+/).slice(1).join(' '); setScript(`${h} ${rest}`.trim()); };

  const R = res?.research;
  return (
    <div className="rounded-2xl border border-pink-400/30 bg-slate-950/60 p-4 text-slate-100" data-testid="content-lab">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold">🔬 Content Lab <span className="ml-1 text-xs font-normal text-slate-400">live research → hooks & script → posting pack → AI Director</span></h2>
      </div>
      <div className="grid gap-2 md:grid-cols-[1fr_auto_auto_auto]">
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic, e.g. 'Gold before NFP: how to avoid the fake breakout'" className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm outline-none" />
        <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-2 text-sm">{['Roman Urdu', 'Urdu', 'English', 'Hindi', 'Arabic'].map((l) => <option key={l}>{l}</option>)}</select>
        <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-2 text-sm">{[['reels', 'Reels'], ['shorts', 'YouTube Shorts'], ['tiktok', 'TikTok'], ['youtube', 'YouTube long'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <label className="flex items-center gap-1 text-xs text-slate-400"><input type="number" min={15} max={600} value={seconds} onChange={(e) => setSeconds(+e.target.value)} className="w-16 rounded border border-white/10 bg-slate-900 px-1 py-1 text-white" />sec</label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {PLATFORMS.map((p) => <label key={p} className="flex items-center gap-1 text-slate-300"><input type="checkbox" checked={plats.includes(p)} onChange={(e) => setPlats(e.target.checked ? [...plats, p] : plats.filter((x) => x !== p))} />{p}</label>)}
        <button disabled={!topic.trim() || !!busy} onClick={research} className="ml-auto rounded-lg bg-pink-500 px-3 py-1.5 font-bold text-white disabled:opacity-40">1 · Research live</button>
        <button disabled={!topic.trim() || !!busy} onClick={write} className="rounded-lg bg-violet-500 px-3 py-1.5 font-bold text-white disabled:opacity-40">2 · Hooks + script</button>
        <button disabled={script.length < 40 || !!busy} onClick={makePack} className="rounded-lg bg-cyan-500 px-3 py-1.5 font-bold text-black disabled:opacity-40">3 · Posting pack</button>
        <button disabled={script.length < 40} onClick={toDirector} className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-black disabled:opacity-40">4 · Send to AI Director →</button>
      </div>
      {busy && <p className="mt-2 text-sm text-amber-200">◌ {busy}</p>}
      {err && <p className="mt-2 text-sm text-rose-300">{err}</p>}

      {R && (
        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/20 p-3 text-[13px]">
          <p className="text-slate-200">{R.summary}</p>
          <div className="grid gap-2 md:grid-cols-2">
            {[['🔥 Angles working now', (R.trendingAngles || []).map((a: any) => `${a.angle} — ${a.why}`)], ['❓ What people ask', R.audienceQuestions], ['🚫 Misconceptions to bust', R.misconceptions], ['🕳 Gaps nobody covers', R.contentGaps], ['📰 News hooks', (R.newsHooks || []).map((n: any) => `${n.headline}${n.date ? ` (${n.date})` : ''}`)], ['💡 Video ideas', (R.videoIdeas || []).map((v: any) => `${v.title} [${v.format}] — hook: ${v.hook}`)]].map(([t, list]: any) => list?.length ? (
              <div key={t}><div className="text-xs font-bold text-pink-300">{t}</div><ul className="list-disc pl-5 text-slate-300">{list.slice(0, 6).map((x: string, i: number) => <li key={i} dir="auto">{x}</li>)}</ul></div>) : null)}
          </div>
          {(R.keywords?.length || R.hashtags?.length) && <p className="text-xs text-slate-400">Keywords: {(R.keywords || []).join(', ')} · {(R.hashtags || []).join(' ')}</p>}
          {res.sources?.length > 0 && <div className="text-xs text-slate-500">Sources Google used: {res.sources.map((s: any, i: number) => <a key={i} href={s.url} target="_blank" rel="noreferrer" className="mr-2 text-cyan-300 underline">{s.title || 'source'}</a>)}</div>}
        </div>
      )}

      {scr && (
        <div className="mt-3 space-y-2 rounded-xl border border-violet-400/30 bg-black/20 p-3 text-[13px]">
          <div className="text-xs font-bold text-violet-300">Hooks (tap to use)</div>
          <ul className="space-y-1">{scr.hooks.map((h: any, i: number) => <li key={i} className="flex items-start gap-2"><span className={`mt-0.5 rounded px-1.5 text-[11px] font-bold ${h.score >= 8 ? 'bg-emerald-500/30 text-emerald-200' : 'bg-white/10 text-slate-300'}`}>{h.score}/10</span><button onClick={() => useHook(h.text)} className="text-left hover:text-white" dir="auto"><b>{h.text}</b> <span className="text-xs text-slate-500">{h.type} · {h.why}</span></button></li>)}</ul>
          <div className="text-xs font-bold text-violet-300">Script (edit freely — this is what the Director and voice-over use)</div>
          <textarea dir="auto" value={script} onChange={(e) => setScript(e.target.value)} rows={7} className="w-full rounded-lg border border-white/10 bg-black/30 p-2 text-sm outline-none" />
          <p className="text-xs text-slate-400">≈ {Math.round(script.split(/\s+/).filter(Boolean).length / 2.4)} s spoken · Title: <b>{scr.title}</b> · Thumbnail: <b>{scr.thumbnailText}</b> · CTA: {scr.cta}</p>
          {scr.scenes?.length > 0 && <details><summary className="cursor-pointer text-xs text-slate-400">Scene beats ({scr.scenes.length})</summary><ol className="mt-1 list-decimal pl-5 text-xs text-slate-300">{scr.scenes.map((s: any, i: number) => <li key={i} dir="auto">{s.line} <span className="text-slate-500">· text: {s.onScreenText} · visual: {s.visual} · {s.seconds}s</span></li>)}</ol></details>}
        </div>
      )}

      {pack && (
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {pack.platforms.map((p: any) => (
            <div key={p.platform} className="rounded-xl border border-cyan-400/20 bg-black/20 p-3 text-[12.5px]" dir="auto">
              <div className="mb-1 flex items-center gap-2"><b className="mr-auto text-cyan-200">{p.platform}</b><span className="text-[11px] text-slate-500">{p.recommendedLength}</span><button onClick={() => copy(`${p.title}\n\n${p.caption}\n\n${p.hashtags.join(' ')}`)} className="text-[11px] text-cyan-300 underline">copy</button></div>
              {p.title && <div className="font-semibold">{p.title}</div>}
              <p className="whitespace-pre-wrap text-slate-300">{p.caption}</p>
              <p className="mt-1 text-slate-400">{p.hashtags.join(' ')}</p>
              {p.thumbnailText && <p className="mt-1 text-xs text-amber-200">Thumbnail: {p.thumbnailText}</p>}
              {p.firstComment && <p className="mt-1 text-xs text-slate-500">First comment: {p.firstComment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default ContentLab;
