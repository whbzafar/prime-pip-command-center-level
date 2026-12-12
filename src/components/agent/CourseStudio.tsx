import React, { useCallback, useEffect, useState } from 'react';

/** COURSE STUDIO — learn from material YOU supply. No scraping of YouTube or paid platforms; paste or upload what you are entitled to use. */
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('Could not read the file.')); r.readAsDataURL(f); });

export const CourseStudio: React.FC<{initiallyOpen?:boolean;onMap?:(text:string)=>void}> = ({initiallyOpen=false,onMap}) => {
  const [open, setOpen] = useState(initiallyOpen); const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [url, setUrl] = useState(''); const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [course, setCourse] = useState<any>(null); const [quiz, setQuiz] = useState<any[] | null>(null);
  const [ans, setAns] = useState<Record<string, number>>({}); const [res, setRes] = useState<any>(null); const [note, setNote] = useState('');
  const [saved, setSaved] = useState<{ id: string; title: string; words: number }[]>([]);
  const loadSaved = useCallback(async () => { try { const r = await fetch('/api/agent/core/courses', { credentials: 'include' }).then((x) => x.json()); if (r.ok) setSaved(r.courses || []); } catch { /* list is a convenience; the studio still works without it */ } }, []);
  useEffect(() => { if (open) void loadSaved(); }, [open, loadSaved]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e?.message || 'Failed.'); } setBusy(false); };
  const ingest = (extra: Record<string, unknown>) => run(async () => { const r = await post('/api/agent/core/course/ingest', { title: title || 'My course', rightsAck: rights, ...extra }); if (!r.ok) throw new Error(r.error); setCourse(r.course); setQuiz(null); setRes(null); setNote(''); void loadSaved(); });
  const onFile = async (f?: File) => { if (!f) return; if (/\.pdf$/i.test(f.name)) return ingest({ pdfBase64: await b64(f), name: f.name }); const t = await f.text(); const kind = /\.srt$/i.test(f.name) ? 'srt' : /\.vtt$/i.test(f.name) ? 'vtt' : 'text'; return ingest({ text: t, kind, name: f.name }); };
  const openSaved = (id: string) => run(async () => { const r = await fetch(`/api/agent/core/course/${id}`, { credentials: 'include' }).then((x) => x.json()); if (!r.ok) throw new Error(r.error); setCourse(r.course); setQuiz(null); setRes(null); setNote(''); });
  const removeSaved = (id: string) => run(async () => { const r = await fetch(`/api/agent/core/course/${id}`, { method: 'DELETE', credentials: 'include' }).then((x) => x.json()); if (!r.ok) throw new Error(r.error); if (course?.id === id) { setCourse(null); setQuiz(null); setRes(null); } await loadSaved(); });
  const startQuiz = () => run(async () => { const r = await post(`/api/agent/core/course/${course.id}/quiz`, { n: 8 }); if (!r.ok) throw new Error(r.error); setQuiz(r.questions); setAns({}); setRes(null); });
  const grade = () => run(async () => { const r = await post(`/api/agent/core/course/${course.id}/grade`, { answers: ans }); if (!r.ok) throw new Error(r.error); setRes(r); });
  const draft = (id: string) => run(async () => { const r = await post(`/api/agent/core/course/${course.id}/draft-skill`, { conceptId: id }); setNote(r.ok ? `Saved as a DRAFT note (not a validated skill). ${r.note}` : r.error); });
  return (
    <div className={card} data-testid="course-studio">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left"><span className="font-semibold">📚 Course Studio <span className="text-xs font-normal text-slate-400">— learn from transcripts, subtitles, PDFs or a public web page</span></span><span className="text-slate-400">{open ? '–' : '+'}</span></button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <p className="text-xs text-slate-400">I only use text you give me. I do not scrape YouTube or paid courses, log in for you, or get around paywalls. For a YouTube lesson, open the transcript yourself and paste it here.</p>
          {saved.length > 0 && (
            <div className="rounded-lg border border-white/10 p-2" data-testid="saved-courses"><div className="mb-1 text-xs font-semibold text-slate-300">Your saved courses</div>
              <ul className="space-y-1">{saved.map((c) => (<li key={c.id} className="flex items-center justify-between gap-2"><button onClick={() => openSaved(c.id)} className="truncate text-left text-cyan-300 underline">{c.title}</button><span className="shrink-0 text-xs text-slate-500">{c.words} words</span><button onClick={() => removeSaved(c.id)} aria-label={`Delete course ${c.title}`} className="shrink-0 text-xs text-rose-300 underline">delete</button></li>))}</ul></div>
          )}
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Course / lesson title" className="w-full rounded bg-slate-900 px-3 py-2" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a transcript or notes (timestamps like [05:12] are kept as citations)…" className="min-h-[110px] w-full rounded bg-slate-900 p-2" />
          <div className="flex flex-wrap items-center gap-2"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or a public web page link" className="min-w-[220px] flex-1 rounded bg-slate-900 px-3 py-2" /><label className="cursor-pointer rounded-full border border-white/20 px-3 py-1.5">Upload PDF / SRT / VTT / TXT<input type="file" accept=".pdf,.srt,.vtt,.txt,.md" className="hidden" disabled={!rights || busy} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
          <label className="flex gap-2"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} /> I have the right to use this material (it is mine, licensed to me, or openly licensed).</label>
          <button disabled={!rights || busy || (!text.trim() && !url.trim())} onClick={() => ingest(text.trim() ? { text } : { url })} className="rounded-full bg-cyan-500 px-4 py-1.5 font-semibold text-black disabled:opacity-40">{busy ? 'Working…' : 'Learn from this'}</button>
          {err && <div className="rounded-lg bg-rose-500/10 p-2 text-rose-300">{err}</div>}
          {course && (
            <div className="space-y-3">
              {onMap&&<button type="button" className="text-cyan-300 underline" onClick={()=>onMap(course.concepts.map((k:any)=>k.term+' — '+k.definition+' · '+k.cites.map((c:any)=>c.at||c.chunk).join(', ')).join('\n'))}>Add to course map for review</button>}
              <div className="font-semibold">{course.title} <span className="text-xs font-normal text-slate-400">· {course.words} words · {course.concepts.length} concepts{course.usedModel ? ' · AI-cleaned' : ' · rule-based extraction (no AI model used)'}</span></div>
              {course.flags?.map((f: string, i: number) => <div key={i} className="rounded-lg bg-amber-500/10 p-2 text-amber-300">{f}</div>)}
              <ul className="space-y-2">{course.concepts.map((k: any) => (<li key={k.id} className="rounded-lg border border-white/10 p-2"><div className="flex justify-between gap-2"><b>{k.term}</b><button onClick={() => draft(k.id)} className="text-xs text-cyan-300 underline">save as draft skill</button></div><div className="text-slate-300">{k.definition}</div><div className="text-xs text-slate-500">{k.kind === 'defined' ? 'defined in the text' : 'frequent term'} · cited at {k.cites.map((c: any) => c.at || c.chunk).join(', ')}</div></li>))}</ul>
              {note && <div className="text-emerald-300">{note}</div>}
              <button disabled={busy} onClick={startQuiz} className="rounded-full bg-emerald-500 px-4 py-1.5 font-semibold text-black">Quiz me</button>
              {quiz && (<div className="space-y-3">{quiz.map((q, i) => (<div key={q.id} className="rounded-lg border border-white/10 p-3"><div className="whitespace-pre-wrap">{i + 1}. {q.prompt}</div><div className="mt-1 grid gap-1">{q.options.map((o: string, j: number) => <label key={j} className="flex gap-2"><input type="radio" name={q.id} checked={ans[q.id] === j} onChange={() => setAns({ ...ans, [q.id]: j })} /> {o}</label>)}</div>{res && <div className={res.detail.find((d: any) => d.id === q.id)?.ok ? 'text-emerald-300' : 'text-rose-300'}>{res.detail.find((d: any) => d.id === q.id)?.ok ? 'Correct' : `Answer: ${res.detail.find((d: any) => d.id === q.id)?.correct}`}</div>}</div>))}{!res && <button disabled={busy} onClick={grade} className="rounded-full bg-cyan-500 px-4 py-1.5 font-semibold text-black">Check answers</button>}{res && <div className="font-semibold">Score {res.right}/{res.total}{res.weak.length ? ` · review: ${res.weak.join(', ')}` : ''}</div>}</div>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
