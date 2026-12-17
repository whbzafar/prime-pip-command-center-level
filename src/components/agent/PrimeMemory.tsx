import React, { useEffect, useRef, useState } from 'react';

/**
 * PRIME MEMORY STUDIO — your own photos and words become a short film you can recognise and correct.
 *  • It is a RECONSTRUCTION, not mind-reading: nothing is read from your brain. Every scene shows one of your photos with your own words.
 *  • No faces are generated. If a scene has no photo it is a text card.
 *  • Private by default: no AI is used unless you switch it on for that memory. Photos go to a vision model only with a second opt-in.
 *  • Nothing is kept until you watch the film and approve it; drafts are deleted after 24 hours; you can delete one or all at any time.
 */
const api = (url: string, method = 'GET', body?: unknown) => fetch(`/api/agent/core/memory${url}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => { try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; } });
const pollTask = (id: string, onStep: (s: any[]) => void): Promise<any> => new Promise((resolve) => {
  const tick = async () => { const s = await fetch(`/api/agent/core/media/${id}`, { credentials: 'include' }).then((r) => r.json()).catch(() => ({ ok: false, error: 'Lost track of the task.' })); if (!s.ok) return resolve({ ok: false, error: s.error || 'Lost track of the task.' }); onStep(s.steps || []); if (s.state === 'running') return void setTimeout(tick, 1500); resolve(s.state === 'done' ? { ok: true, result: s.result } : { ok: false, error: s.error || 'Failed.' }); };
  void tick();
});
const pct = (n: number) => `${Math.round((n || 0) * 100)}%`;
const toB64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Could not read that file.')); r.readAsDataURL(f); });
const MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'still'];
const MOODS = ['warm', 'tender', 'calm', 'bright', 'sombre'];
const MARKS: Array<[string, string]> = [['right', 'This is right'], ['partly', 'Partly right'], ['wrong', 'Wrong'], ['missing', 'Something is missing']];
const isRtl = (s: string) => /[\u0600-\u06FF]/.test(s);

export const PrimeMemory: React.FC = () => {
  const [open, setOpen] = useState(false); const [status, setStatus] = useState<any>(null); const [list, setList] = useState<any[]>([]);
  const [mem, setMem] = useState<any>(null); const [script, setScript] = useState<any>(null); const [dirty, setDirty] = useState(false);
  const [story, setStory] = useState(''); const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(''); const [steps, setSteps] = useState<any[]>([]); const [err, setErr] = useState(''); const [info, setInfo] = useState('');
  const [own, setOwn] = useState(false); const [useAi, setUseAi] = useState(false); const [aiOk, setAiOk] = useState(false); const [photosAi, setPhotosAi] = useState(false);
  const [narrate, setNarrate] = useState(false); const [listening, setListening] = useState(false); const [lang, setLang] = useState('en-US'); const [filmKey, setFilmKey] = useState(0);
  const [recSid, setRecSid] = useState(''); const mrec = useRef<any>(null); const rec = useRef<any>(null); const fileRef = useRef<HTMLInputElement | null>(null);

  const refreshList = async () => { const r = await api('/list'); if (r.ok) setList(r.memories || []); };
  useEffect(() => { if (!open || status) return; void api('/status').then((s) => { setStatus(s); }); void refreshList(); }, [open, status]);
  useEffect(() => () => { try { rec.current?.stop(); } catch { /* ignore */ } }, []);
  const load = (m: any) => { setMem(m); setScript(m?.script ? JSON.parse(JSON.stringify(m.script)) : null); setDirty(false); setStory(m?.story || ''); const a: Record<string, string> = {}; for (const x of m?.answers || []) a[x.q] = x.a; setAnswers(a); };
  const fail = (r: any, fallback = 'Something went wrong.') => { setBusy(''); setErr(r?.error || fallback); };
  const reload = async (id = mem?.id) => { const r = await api(`/${id}`); if (r.ok) load(r.memory); else fail(r); return r; };

  const create = async () => {
    setErr(''); setInfo(''); setBusy('new'); const r = await api('/new', 'POST', { consentOwn: own, mode: useAi ? 'ai' : 'private', consentAi: useAi && aiOk, consentPhotosToAi: useAi && aiOk && photosAi });
    if (!r.ok) return fail(r); setBusy(''); await reload(r.id); void refreshList();
  };
  const openMemory = async (id: string) => { setErr(''); setInfo(''); setSteps([]); await reload(id); };
  const del = async (id: string) => { if (!window.confirm('Delete this memory and everything in it (photos, words, film)? This cannot be undone.')) return; const r = await api(`/${id}`, 'DELETE'); if (!r.ok) return fail(r); if (mem?.id === id) { setMem(null); setScript(null); } void refreshList(); setInfo('Deleted.'); };
  const delAll = async () => { if (!window.confirm('Delete ALL your memories from Memory Studio? This cannot be undone.')) return; const r = await api('?confirm=delete-all-my-memories', 'DELETE'); if (!r.ok) return fail(r); setMem(null); setScript(null); void refreshList(); setInfo(`Deleted ${r.deleted} memor${r.deleted === 1 ? 'y' : 'ies'}.`); };

  const addPhotos = async (files: FileList | null) => {
    if (!files || !mem) return; setErr(''); setBusy('photo');
    for (const f of Array.from(files)) { try { const data = await toB64(f); const r = await api(`/${mem.id}/photo`, 'POST', { dataBase64: data, label: '' }); if (!r.ok) { setErr(r.error || 'A photo could not be added.'); break; } } catch (e: any) { setErr(e.message); break; } }
    if (fileRef.current) fileRef.current.value = ''; await reload(); setBusy('');
  };
  const labelPhoto = async (pid: string, label: string) => { const r = await api(`/${mem.id}/photo/${pid}`, 'PUT', { label }); if (!r.ok) setErr(r.error || 'Could not save the label.'); };
  const removePhoto = async (pid: string) => { const r = await api(`/${mem.id}/photo/${pid}`, 'DELETE'); if (!r.ok) return fail(r); await reload(); };

  const talk = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) { setErr('Voice typing needs Chrome or Edge. Please type instead.'); return; }
    if (listening) { try { rec.current?.stop(); } catch { /* ignore */ } setListening(false); return; }
    const r = new SR(); r.continuous = true; r.interimResults = false; r.lang = lang;
    r.onresult = (e: any) => { let t = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += `${e.results[i][0].transcript} `; if (t) setStory((s) => `${s}${s && !s.endsWith(' ') ? ' ' : ''}${t}`.trim()); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false); rec.current = r; try { r.start(); setListening(true); } catch { setListening(false); }
  };

  const understand = async (withAnswers = false) => {
    if (!mem) return; setErr(''); setInfo(''); setBusy('interview'); try { rec.current?.stop(); } catch { /* ignore */ } setListening(false);
    const merged = withAnswers ? (mem.questions || []).map((q: string) => ({ q, a: answers[q] || '' })).filter((x: any) => x.a.trim()) : undefined;
    const prev = (mem.answers || []).filter((x: any) => !(merged || []).some((m: any) => m.q === x.q));
    const s = await api(`/${mem.id}/story`, 'PUT', { story, answers: merged ? [...prev, ...merged] : undefined }); if (!s.ok) return fail(s);
    const r = await api(`/${mem.id}/interview`, 'POST', { useAi: !!mem.consent?.ai, sendPhotos: !!mem.consent?.photosToAi }); if (!r.ok) return fail(r); load(r.memory); setBusy('');
    setInfo(r.usedAi ? 'Drafted with AI help. Every line was checked against your own words.' : 'Drafted privately on this server. No AI was used and nothing left it.');
  };
  const setS = (fn: (s: any) => void) => { setScript((cur: any) => { const n = JSON.parse(JSON.stringify(cur)); fn(n); return n; }); setDirty(true); };
  const saveScript = async (quiet = false) => {
    if (!mem || !script) return true; setErr(''); const r = await api(`/${mem.id}/script`, 'PUT', { script }); if (!r.ok) { setErr(r.error || 'The script could not be saved.'); return false; } load(r.memory); if (!quiet) setInfo(r.notes?.length ? r.notes.join(' ') : 'Saved.'); return true;
  };
  const runFilm = async (url: string, body: any) => {
    setErr(''); setInfo(''); setSteps([]); setBusy('film'); const r = await api(url, 'POST', body); if (!r.ok) return fail(r);
    const done = await pollTask(r.taskId, setSteps); if (!done.ok) return fail(done, 'The film could not be made.'); await reload(); setFilmKey((k) => k + 1); setBusy('');
    const sk = done.result?.scenesSkipped || []; setInfo(sk.length ? `Film ready. ${sk.length} scene(s) were left out: ${sk.map((x: any) => x.why).join('; ')}.` : 'Film ready. Watch it, then tell me what is right and wrong.');
  };
  const makeFilm = async () => { if (dirty && !(await saveScript(true))) return; await runFilm(`/${mem.id}/film`, { narrate }); };
  const mark = async (sid: string, m: string, note?: string) => { const next = { ...(mem.review || {}), [sid]: { mark: m, note: note ?? mem.review?.[sid]?.note } }; setMem({ ...mem, review: next }); await api(`/${mem.id}/review`, 'PUT', { review: next }); };
  const retake = async (sid: string, body: any = {}) => { if (dirty && !(await saveScript(true))) return; await runFilm(`/${mem.id}/scene/${sid}/regenerate`, body); };
  const approve = async () => { setErr(''); const r = await api(`/${mem.id}/approve`, 'POST', { confirm: true }); if (!r.ok) return fail(r); load(r.memory); void refreshList(); setInfo('Kept. It stays private to you until you delete it.'); };

  const sendVoice = async (sid: string, blob: Blob) => {
    setErr(''); setBusy('voice'); if (dirty && !(await saveScript(true))) { setBusy(''); return; } const data = await toB64(new File([blob], 'v')); const r = await api(`/${mem.id}/scene/${sid}/voice`, 'POST', { dataBase64: data }); if (!r.ok) return fail(r, 'That recording could not be used.'); load(r.memory); setBusy(''); setInfo(`Your recording was added (${r.seconds} s). Make the film again to hear it.`);
  };
  const recordVoice = async (sid: string) => {
    if (recSid === sid) { try { mrec.current?.stop(); } catch { /* ignore */ } return; }
    if (!navigator.mediaDevices?.getUserMedia || !(window as any).MediaRecorder) { setErr('This browser cannot record audio. You can upload a recording instead.'); return; }
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks: BlobPart[] = []; const mr = new (window as any).MediaRecorder(st); mrec.current = mr; mr.ondataavailable = (e: any) => e.data?.size && chunks.push(e.data);
      mr.onstop = () => { st.getTracks().forEach((t) => t.stop()); setRecSid(''); void sendVoice(sid, new Blob(chunks, { type: mr.mimeType || 'audio/webm' })); }; mr.start(); setRecSid(sid); setTimeout(() => { try { if (mr.state === 'recording') mr.stop(); } catch { /* ignore */ } }, 20_000);
    } catch { setErr('The microphone was blocked or is not available. You can upload a recording instead.'); }
  };
  const removeVoice = async (sid: string) => { const r = await api(`/${mem.id}/scene/${sid}/voice`, 'DELETE'); if (!r.ok) return fail(r); load(r.memory); };
  const photoUrl = (pid: string) => `/api/agent/core/memory/${mem.id}/photo/${pid}`;
  const rtlStory = isRtl(story); const draft = mem?.draft; const hasScript = !!script; const film = mem?.film;
  const hoursLeft = mem?.expiresAt ? Math.max(0, Math.round((mem.expiresAt - Date.now()) / 3600_000)) : null;

  return (
    <section className="rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-fuchsia-500/[0.06] to-transparent p-4" data-testid="prime-memory">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(!open)} aria-expanded={open} data-testid="pm-toggle">
        <span><b className="text-fuchsia-200">Memory Studio</b> <span className="text-sm text-slate-400">— turn your photos and words about a memory into a short film you can correct</span></span><span className="text-slate-400">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="rounded-xl border border-fuchsia-400/20 bg-black/20 p-3 text-xs text-slate-200" data-testid="pm-honest">
            <p><b>What this is.</b> A <b>reconstruction</b> made from the photos and words <i>you</i> give it. It does <b>not</b> read your mind or your brain, and it does not invent faces: every picture you see is one of your own photos. Every film says <i>“Reconstruction · not a recording”</i> on screen.</p>
            <p className="mt-1 text-slate-400">Some memories are about people we have lost, or about hard times. Go at your own pace, stop whenever you like, and delete anything with one click. This cannot bring anyone back; it can only let you see your own photos and words in motion.</p>
            <p className="mt-1 text-slate-400">Nothing is kept until you watch the film and approve it. Unapproved drafts are deleted after 24 hours. Files are encrypted on the server (AES-256-GCM, not end-to-end). Nothing is used to train any model.</p>
          </div>
          {status && (!status.ffmpeg || !status.chromium) && <p className="rounded bg-amber-500/10 p-2 text-xs text-amber-200" data-testid="pm-noengine">Film making is not available on this server ({!status.ffmpeg ? 'ffmpeg' : 'Chromium'} is missing). The production container includes both.</p>}
          {err && <p className="rounded bg-rose-500/15 p-2 text-rose-200" role="alert" data-testid="pm-error">{err}</p>}
          {info && <p className="rounded bg-emerald-500/10 p-2 text-emerald-200" role="status" data-testid="pm-info">{info}</p>}

          {!mem && (
            <div className="space-y-3">
              <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="pm-new">
                <b>Start a new memory</b>
                <label className="flex items-start gap-2 text-xs"><input type="checkbox" data-testid="pm-own" checked={own} onChange={(e) => setOwn(e.target.checked)} className="mt-0.5" /><span>These photos and words are mine to use, or I have permission from the people in them.</span></label>
                <div className="space-y-1 rounded border border-white/10 p-2 text-xs">
                  <label className="flex items-start gap-2"><input type="radio" name="pm-mode" data-testid="pm-private" checked={!useAi} onChange={() => { setUseAi(false); setAiOk(false); setPhotosAi(false); }} className="mt-0.5" /><span><b>Private (recommended).</b> Simple rules on this server. No AI is called; nothing leaves the server.</span></label>
                  <label className="flex items-start gap-2"><input type="radio" name="pm-mode" data-testid="pm-ai" checked={useAi} disabled={status && !status.ai} onChange={() => setUseAi(true)} className="mt-0.5" /><span><b>With AI help.</b> Smarter drafting and questions.{status && !status.ai ? ' (No AI model is configured on this server.)' : ''}</span></label>
                  {useAi && <div className="ml-5 space-y-1"><label className="flex items-start gap-2"><input type="checkbox" data-testid="pm-ai-consent" checked={aiOk} onChange={(e) => { setAiOk(e.target.checked); if (!e.target.checked) setPhotosAi(false); }} className="mt-0.5" /><span>I agree that my <b>words</b> are sent to the AI provider this server uses. Each AI line is still checked against my own words.</span></label>
                    {status?.vision && <label className="flex items-start gap-2"><input type="checkbox" data-testid="pm-photos-consent" disabled={!aiOk} checked={photosAi} onChange={(e) => setPhotosAi(e.target.checked)} className="mt-0.5" /><span>Also let the AI <b>look at my photos</b> (up to 4) to suggest which photo fits which scene. It will never name anyone from a face.</span></label>}</div>}
                </div>
                <button type="button" data-testid="pm-create" disabled={!own || (useAi && !aiOk) || busy === 'new'} onClick={create} className="rounded-xl bg-fuchsia-400 px-5 py-2 font-bold text-black disabled:opacity-50">{busy === 'new' ? 'Creating…' : 'Start'}</button>
              </div>
              {list.length > 0 && (
                <div className="space-y-1" data-testid="pm-list">
                  <b>Your memories</b>
                  <ul className="space-y-1">{list.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-2 rounded border border-white/10 p-2"><span className="font-medium">{m.title}</span><span className="rounded-full bg-white/10 px-2 text-xs">{m.draft ? `draft · deleted in ~${Math.max(0, Math.round((m.expiresAt - Date.now()) / 3600_000))} h` : 'kept'}</span><span className="text-xs text-slate-400">{m.photos} photo(s){m.hasFilm ? ' · film ready' : ''}</span><span className="ml-auto flex gap-2"><button type="button" className="rounded bg-white/10 px-2 py-0.5 text-xs" onClick={() => openMemory(m.id)} data-testid="pm-open">Open</button><button type="button" className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-200" onClick={() => del(m.id)} data-testid="pm-delete-one">Delete</button></span></li>)}</ul>
                  <button type="button" className="text-xs text-rose-300 underline" onClick={delAll} data-testid="pm-delete-all">Delete all my memories</button>
                </div>
              )}
            </div>
          )}

          {mem && (
            <div className="space-y-4" data-testid="pm-editor">
              <div className="flex flex-wrap items-center gap-2"><button type="button" className="rounded bg-white/10 px-2 py-1 text-xs" data-testid="pm-back" onClick={() => { setMem(null); setScript(null); void refreshList(); }}>← All memories</button><b>{mem.title}</b>
                <span className={`rounded-full px-2 text-xs ${draft ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-emerald-300'}`} data-testid="pm-state">{draft ? `draft · auto-deleted in ~${hoursLeft} h unless you approve` : 'kept'}</span>
                <span className="rounded-full bg-white/10 px-2 text-xs">{mem.consent?.ai ? (mem.consent.photosToAi ? 'AI help: words + photos' : 'AI help: words only') : 'private: no AI'}</span>
                <button type="button" className="ml-auto rounded bg-rose-500/20 px-2 py-1 text-xs text-rose-200" onClick={() => del(mem.id)} data-testid="pm-delete">Delete this memory</button></div>

              <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="pm-step-photos">
                <b>1 · Your photos</b> <span className="text-xs text-slate-400">(up to {status?.limits?.photos || 12}; JPEG, PNG or WebP. Location and camera data are removed.)</span>
                <div className="flex flex-wrap gap-3" data-testid="pm-photos">{(mem.photos || []).map((p: any) => <figure key={p.id} className="w-36 space-y-1"><img alt={p.label || 'Your photo'} src={photoUrl(p.id)} className="h-24 w-36 rounded border border-white/10 object-cover" /><input aria-label="Who or what is in this photo, and roughly when" className="w-full rounded border border-white/10 bg-black/40 p-1 text-xs" defaultValue={p.label} placeholder="Who / what / when?" onBlur={(e) => labelPhoto(p.id, e.target.value)} data-testid="pm-photo-label" /><button type="button" className="text-xs text-rose-300 underline" onClick={() => removePhoto(p.id)}>Remove</button></figure>)}</div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple data-testid="pm-file" aria-label="Add photos" onChange={(e) => addPhotos(e.target.files)} className="text-xs" />{busy === 'photo' && <span className="ml-2 text-xs text-sky-300">adding…</span>}
              </div>

              <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="pm-step-story">
                <b>2 · Tell it in your own words</b> <span className="text-xs text-slate-400">Who was there, where, what happened, what you heard or smelled, how it felt. Hedges like “I think” lower how sharp that part looks.</span>
                <textarea aria-label="Your memory in your own words" data-testid="pm-story" dir={rtlStory ? 'rtl' : 'ltr'} className="h-32 w-full rounded-xl border border-white/10 bg-black/30 p-2" value={story} onChange={(e) => setStory(e.target.value)} maxLength={8000} placeholder="e.g. My mother used to make tea in the courtyard every evening. I was about eight…  (Urdu, Hindi-Urdu and English all work.)" />
                <div className="flex flex-wrap items-center gap-2"><select aria-label="Voice language" className="rounded bg-black/40 p-1 text-xs" value={lang} onChange={(e) => setLang(e.target.value)}><option value="en-US">English</option><option value="ur-PK">اردو (Urdu)</option><option value="hi-IN">Hindi</option><option value="ar-SA">Arabic</option></select>
                  <button type="button" className={`rounded px-3 py-1 text-xs ${listening ? 'bg-rose-500/30 text-rose-100' : 'bg-white/10'}`} onClick={talk} data-testid="pm-voice">{listening ? '■ Stop listening' : '🎙 Speak it'}</button><span className="text-xs text-slate-500">voice typing uses your browser's speech service</span>
                  <button type="button" data-testid="pm-understand" disabled={!!busy || story.trim().length < 12} onClick={() => understand(false)} className="ml-auto rounded-xl bg-fuchsia-400 px-4 py-2 font-bold text-black disabled:opacity-50">{busy === 'interview' ? 'Reading…' : hasScript ? 'Draft the script again' : 'Understand my memory'}</button></div>
                {hasScript && <p className="text-xs text-amber-200">Drafting again replaces the script below, including your edits to it.</p>}
              </div>

              {(mem.questions || []).length > 0 && (
                <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="pm-questions">
                  <b>3 · A few questions</b> <span className="text-xs text-slate-400">Answer any you like; skip the rest. “I'm not sure” is a good answer.</span>
                  {(mem.questions as string[]).map((q) => <label key={q} className="block space-y-0.5"><span className="text-xs text-slate-200">{q}</span><input data-testid="pm-answer" dir={isRtl(q) ? 'rtl' : 'ltr'} className="w-full rounded border border-white/10 bg-black/40 p-1" value={answers[q] || ''} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} maxLength={1200} /></label>)}
                  <button type="button" data-testid="pm-answer-go" disabled={!!busy || !(mem.questions as string[]).some((q) => (answers[q] || '').trim())} onClick={() => understand(true)} className="rounded bg-white/10 px-3 py-1 text-xs disabled:opacity-50">Add my answers and update the script</button>
                </div>
              )}

              {hasScript && (
                <div className="space-y-3 rounded-xl border border-fuchsia-400/20 bg-black/20 p-3" data-testid="pm-script">
                  <div className="flex flex-wrap items-center gap-2"><b>4 · The memory script</b><span className="text-xs text-slate-400">engine: {mem.engine || '—'}. This is what the film is made from. Fix anything that is wrong.</span></div>
                  {(mem.notes || []).length > 0 && <ul className="list-disc pl-5 text-xs text-amber-200" data-testid="pm-notes">{(mem.notes as string[]).map((n, i) => <li key={i}>{n}</li>)}</ul>}
                  <div className="grid gap-2 sm:grid-cols-4">
                    <label className="text-xs sm:col-span-2">Title<input data-testid="pm-title" className="mt-0.5 w-full rounded border border-white/10 bg-black/40 p-1" value={script.title} onChange={(e) => setS((s) => { s.title = e.target.value.slice(0, 80); })} /></label>
                    <label className="text-xs">Mood<select className="mt-0.5 w-full rounded bg-black/40 p-1" value={script.mood} onChange={(e) => setS((s) => { s.mood = e.target.value; })}>{MOODS.map((m) => <option key={m}>{m}</option>)}</select></label>
                    <label className="text-xs">Place · time<span className="mt-0.5 flex gap-1"><input aria-label="Place" className="w-1/2 rounded border border-white/10 bg-black/40 p-1" value={script.place?.text || ''} onChange={(e) => setS((s) => { s.place = e.target.value ? { text: e.target.value.slice(0, 80), confidence: s.place?.confidence ?? 0.7 } : undefined; })} /><input aria-label="Time" className="w-1/2 rounded border border-white/10 bg-black/40 p-1" value={script.time?.text || ''} onChange={(e) => setS((s) => { s.time = e.target.value ? { text: e.target.value.slice(0, 80), confidence: s.time?.confidence ?? 0.7 } : undefined; })} /></span></label>
                  </div>
                  {script.people?.length > 0 && <p className="text-xs text-slate-300" data-testid="pm-people"><b>People you mentioned:</b> {script.people.map((p: any) => [p.name, p.relation].filter(Boolean).join(' — ')).join(' · ')}. <span className="text-slate-500">Names and roles come only from your words, never from a face.</span></p>}

                  <details open className="rounded border border-white/10 p-2"><summary className="cursor-pointer text-xs font-semibold">Details ({script.details.length}) — who said each one</summary>
                    <ul className="mt-2 space-y-1" data-testid="pm-details">{script.details.map((d: any, i: number) => <li key={d.id} className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded-full px-2 ${d.source === 'you' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-orange-500/20 text-orange-300'}`} data-testid={d.source === 'you' ? 'pm-from-you' : 'pm-suggested'}>{d.source === 'you' ? 'from you' : 'suggested, not from you'}</span><span dir={isRtl(d.text) ? 'rtl' : 'ltr'} className="min-w-[8rem] flex-1">{d.text}</span><span className="text-slate-500">{pct(d.confidence)}</span>
                      {d.source !== 'you' && <button type="button" className="rounded bg-white/10 px-2 py-0.5" data-testid="pm-accept" onClick={() => setS((s) => { s.details[i].source = 'you'; })}>That's right, include it</button>}<button type="button" className="rounded bg-white/10 px-2 py-0.5" onClick={() => setS((s) => { s.details.splice(i, 1); for (const sc of s.scenes) sc.detailIds = sc.detailIds.filter((x: string) => x !== d.id); })}>Remove</button></li>)}</ul></details>

                  <div className="space-y-2" data-testid="pm-scenes"><b className="text-xs">Scenes ({script.scenes.length}, up to 12)</b>
                    {script.scenes.map((sc: any, i: number) => <div key={sc.id} className="space-y-1 rounded border border-white/10 p-2" data-testid="pm-scene">
                      <div className="flex flex-wrap items-center gap-2 text-xs"><b>Scene {i + 1}</b><span className="text-slate-500">looks {sc.confidence >= 0.75 ? 'sharp' : sc.confidence >= 0.5 ? 'slightly soft' : 'partly remembered (veiled)'}</span>
                        <button type="button" aria-label="Move scene up" disabled={i === 0} className="rounded bg-white/10 px-1 disabled:opacity-30" onClick={() => setS((s) => { [s.scenes[i - 1], s.scenes[i]] = [s.scenes[i], s.scenes[i - 1]]; })}>↑</button><button type="button" aria-label="Move scene down" disabled={i === script.scenes.length - 1} className="rounded bg-white/10 px-1 disabled:opacity-30" onClick={() => setS((s) => { [s.scenes[i + 1], s.scenes[i]] = [s.scenes[i], s.scenes[i + 1]]; })}>↓</button>
                        <button type="button" className="ml-auto text-rose-300 underline" onClick={() => setS((s) => { s.scenes.splice(i, 1); })}>Remove scene</button></div>
                      <div className="flex gap-2">{sc.photoId && (mem.photos || []).some((p: any) => p.id === sc.photoId) ? <div className="relative h-16 shrink-0 cursor-crosshair" title="Click where the camera should look (a face, an object)" data-testid="pm-focus-box" onClick={(e) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)); setS((n) => { n.scenes[i].focus = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 }; }); }}><img alt="Scene photo" src={photoUrl(sc.photoId)} className="h-16 w-auto max-w-[8rem] rounded border border-white/10" draggable={false} />{sc.focus && <span data-testid="pm-focus-dot" className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fuchsia-300 bg-fuchsia-500/40" style={{ left: `${sc.focus.x * 100}%`, top: `${sc.focus.y * 100}%` }} />}</div> : <div className="flex h-16 w-24 items-center justify-center rounded border border-dashed border-white/20 text-center text-[10px] text-slate-500">text card (no photo)</div>}
                        <textarea aria-label={`Caption for scene ${i + 1}`} data-testid="pm-caption" dir={isRtl(sc.caption) ? 'rtl' : 'ltr'} className="h-16 flex-1 rounded border border-white/10 bg-black/40 p-1 text-xs" value={sc.caption} maxLength={160} onChange={(e) => setS((s) => { s.scenes[i].caption = e.target.value; })} /></div>
                      <div className="flex flex-wrap items-center gap-2 text-xs"><label>Photo <select className="rounded bg-black/40 p-1" value={sc.photoId || ''} onChange={(e) => setS((s) => { if (e.target.value) s.scenes[i].photoId = e.target.value; else delete s.scenes[i].photoId; })}><option value="">none (text card)</option>{(mem.photos || []).map((p: any, k: number) => <option key={p.id} value={p.id}>Photo {k + 1}{p.label ? ` — ${p.label.slice(0, 24)}` : ''}</option>)}</select></label>
                        <label>Seconds <input type="number" min={3} max={12} className="w-14 rounded bg-black/40 p-1" value={sc.seconds} onChange={(e) => setS((s) => { s.scenes[i].seconds = Math.min(12, Math.max(3, Number(e.target.value) || 5)); })} /></label>
                        <label>Camera <select className="rounded bg-black/40 p-1" value={sc.motion} onChange={(e) => setS((s) => { s.scenes[i].motion = e.target.value; })}>{MOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
                        <label>How sure am I? <input type="range" min={0} max={1} step={0.05} value={sc.confidence} onChange={(e) => setS((s) => { s.scenes[i].confidence = Number(e.target.value); })} /> {pct(sc.confidence)}</label>{sc.photoId && <span className="text-slate-400">{sc.focus ? <>camera aims at your point · <button type="button" className="underline" onClick={() => setS((n) => { delete n.scenes[i].focus; })}>reset</button></> : 'tip: click the photo to aim the camera'}</span>}</div>
                      <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="pm-voice-row"><b>Voice</b>
                        {mem.voices?.[sc.id] ? <><audio controls preload="none" className="h-8" src={`/api/agent/core/memory/${mem.id}/voice/${sc.id}?k=${mem.voices[sc.id].seconds}`} data-testid="pm-voice-audio" /><span className="text-emerald-300">your recording, {mem.voices[sc.id].seconds} s</span><button type="button" className="text-rose-300 underline" onClick={() => removeVoice(sc.id)}>remove</button></> : <span className="text-slate-500">none</span>}
                        <button type="button" data-testid="pm-record" disabled={busy === 'voice' || (!!recSid && recSid !== sc.id)} className={`rounded px-2 py-0.5 ${recSid === sc.id ? 'bg-rose-500/30 text-rose-100' : 'bg-white/10'}`} onClick={() => recordVoice(sc.id)}>{recSid === sc.id ? '■ Stop (max 20 s)' : '🎙 Record your voice'}</button>
                        <label className="cursor-pointer rounded bg-white/10 px-2 py-0.5">Upload a recording<input type="file" accept="audio/*" className="hidden" data-testid="pm-voice-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendVoice(sc.id, f); e.target.value = ''; }} /></label>
                        <span className="text-slate-500">Your own voice, or a recording you have the right to use. Voices are never cloned or synthesised.</span></div>
                    </div>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-2"><button type="button" data-testid="pm-save-script" disabled={!dirty || !!busy} onClick={() => saveScript()} className="rounded bg-white/10 px-3 py-1 text-xs disabled:opacity-40">Save my edits</button>{dirty && <span className="text-xs text-amber-200">Unsaved edits</span>}</div>
                </div>
              )}

              {hasScript && (
                <div className="space-y-2 rounded-xl border border-white/10 p-3" data-testid="pm-step-film">
                  <b>5 · Make the film</b> <span className="text-xs text-slate-400">Your photos with slow camera moves and your own captions. About a minute on this server.</span>
                  {status?.narration && <label className="flex items-center gap-2 text-xs"><input type="checkbox" data-testid="pm-narrate" checked={narrate} onChange={(e) => setNarrate(e.target.checked)} />Scenes without your own recording: read the captions with a <b>synthetic robotic voice</b> (not a real person)</label>}
                  <button type="button" data-testid="pm-film" disabled={!!busy || !status?.ffmpeg || !status?.chromium} onClick={makeFilm} className="rounded-xl bg-fuchsia-400 px-5 py-2 font-bold text-black disabled:opacity-50">{busy === 'film' ? 'Making the film…' : film ? 'Make it again' : 'Make the film'}</button>
                  {steps.length > 0 && <ol className="space-y-0.5 text-xs text-slate-300" data-testid="pm-steps">{steps.slice(-6).map((s, i) => <li key={i}>✓ <b>{s.name}</b> — {s.detail}</li>)}{busy === 'film' && <li className="text-sky-300">… working</li>}</ol>}
                </div>
              )}

              {mem.hasFilm && film && (
                <div className="space-y-3 rounded-xl border border-emerald-400/20 bg-black/20 p-3" data-testid="pm-result">
                  <b>6 · Watch, then tell me what is right and wrong</b>
                  <video key={filmKey} data-testid="pm-video" controls playsInline preload="metadata" poster={`/api/agent/core/memory/${mem.id}/thumb?k=${filmKey}`} src={`/api/agent/core/memory/${mem.id}/film?k=${filmKey}`} className="w-full max-w-2xl rounded-xl border border-white/10 bg-black" />
                  <div className="flex flex-wrap gap-2 text-xs"><a className="rounded bg-white/10 px-3 py-1" href={`/api/agent/core/memory/${mem.id}/film?download=1`} data-testid="pm-dl-film">Download film</a><a className="rounded bg-white/10 px-3 py-1" href={`/api/agent/core/memory/${mem.id}/srt?download=1`}>Captions (.srt)</a><a className="rounded bg-white/10 px-3 py-1" href={`/api/agent/core/memory/${mem.id}/provenance?download=1`} data-testid="pm-dl-prov">What came from where (.json)</a><span className="text-slate-400">{film.seconds} s · {film.narrated ? 'synthetic voice' : 'music only'}</span></div>
                  <ul className="grid gap-x-4 text-xs sm:grid-cols-2" data-testid="pm-checks">{(film.checks || []).map((c: any, i: number) => <li key={i} className={c.ok ? 'text-emerald-300' : 'text-rose-300'}>{c.ok ? '✓' : '✗'} {c.name} <span className="text-slate-500">— {c.detail}</span></li>)}</ul>
                  {(film.scenesSkipped || []).length > 0 && <p className="text-xs text-amber-200" data-testid="pm-skipped">Left out: {(film.scenesSkipped as any[]).map((x) => `${x.id} (${x.why})`).join('; ')}</p>}
                  <div className="space-y-2" data-testid="pm-review">
                    {(script?.scenes || []).filter((sc: any) => (film.scenesUsed || []).includes(sc.id)).map((sc: any, i: number) => { const rv = mem.review?.[sc.id]; return <div key={sc.id} className="space-y-1 rounded border border-white/10 p-2" data-testid="pm-review-scene">
                      <p className="text-xs"><b>Scene {i + 1}:</b> <span dir={isRtl(sc.caption) ? 'rtl' : 'ltr'}>{sc.caption}</span></p>
                      <div className="flex flex-wrap items-center gap-1">{MARKS.map(([k, l]) => <button key={k} type="button" data-testid={`pm-mark-${k}`} onClick={() => mark(sc.id, k)} className={`rounded-full border px-2 py-0.5 text-xs ${rv?.mark === k ? 'border-fuchsia-300 bg-fuchsia-400/20 text-fuchsia-100' : 'border-white/10'}`}>{l}</button>)}
                        <button type="button" data-testid="pm-retake" disabled={!!busy} onClick={() => retake(sc.id)} className="ml-auto rounded bg-white/10 px-2 py-0.5 text-xs disabled:opacity-40">Another take of this scene</button></div>
                      {rv && (rv.mark === 'wrong' || rv.mark === 'missing' || rv.mark === 'partly') && <p className="text-xs text-slate-400">Fix it in step 4 above (caption, photo, how sure you are), then press “Make it again”. Or swap its photo: <select aria-label="Use a different photo for this scene" className="rounded bg-black/40 p-1" defaultValue="" onChange={(e) => { if (e.target.value) void retake(sc.id, { photoId: e.target.value }); }}><option value="">choose…</option>{(mem.photos || []).map((p: any, k: number) => <option key={p.id} value={p.id}>Photo {k + 1}</option>)}</select></p>}
                    </div>; })}
                  </div>
                  {draft ? (
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2"><button type="button" data-testid="pm-approve" onClick={approve} className="rounded-xl bg-emerald-400 px-5 py-2 font-bold text-black">Keep this memory</button><span className="text-xs text-slate-400">Until you keep it, it is deleted automatically in about {hoursLeft} h.</span></div>
                  ) : <p className="text-xs text-emerald-300" data-testid="pm-kept">Kept. Private to you; delete it any time.</p>}
                </div>
              )}
            </div>
          )}
          <p className="text-[11px] text-slate-500">Track B (decoding images from brain activity) is research, not a product, and is not part of this tool. This studio is the honest first step: you supply the memory, it gives it motion.</p>
        </div>
      )}
    </section>
  );
};
