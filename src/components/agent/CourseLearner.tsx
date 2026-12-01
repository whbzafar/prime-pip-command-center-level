import React, { useState } from 'react';
import { agentApi, queuePush } from '../../utils/agentCloud';
import { loadNotes, saveNotes, type Note } from '../../utils/agentMemory';

/**
 * Course learner: give the agent a whole course, class by class. YouTube links (one per line = Class 1, Class 2, …),
 * class pages, PDFs/slides/audio/short videos, or pasted transcripts. It studies each one and stores the lessons in memory.
 */
interface ClassResult { label: string; ok: boolean; error?: string; classTitle?: string; summary?: string; notes?: Note[]; setups?: any[]; openQuestions?: string[]; saved?: boolean }

export const CourseLearner: React.FC = () => {
  const [links, setLinks] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [results, setResults] = useState<ClassResult[]>([]);
  const [autoSave, setAutoSave] = useState(true);

  const save = (r: ClassResult) => {
    if (!r.notes?.length) return;
    const existing = loadNotes(); const all = [...r.notes, ...existing.filter((n) => !r.notes!.some((x) => x.id === n.id))];
    saveNotes(all); queuePush({ notes: all }); window.dispatchEvent(new Event('ppfx-notes-changed'));
    r.saved = true;
  };
  const study = async (body: any, label: string): Promise<ClassResult> => {
    try { const j = await agentApi('/course/ingest', { ...body, label }); const r: ClassResult = { label, ok: true, ...j }; if (autoSave) save(r); return r; }
    catch (e: any) { return { label, ok: false, error: e?.message || 'failed' }; }
  };
  const runLinks = async () => {
    const list = links.split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x)).slice(0, 30);
    for (let i = 0; i < list.length; i++) {
      setBusy(`Studying class ${i + 1} of ${list.length}… (a video can take up to 2 minutes)`);
      const r = await study({ url: list[i] }, `Class ${i + 1}: ${list[i]}`);
      setResults((x) => [r, ...x]);
    }
    setBusy('');
  };
  const runText = async () => { setBusy('Studying your notes…'); const r = await study({ text }, 'Pasted class text'); setResults((x) => [r, ...x]); setBusy(''); };
  const runFile = async (f: File) => {
    if (f.size > 20 * 1024 * 1024) { setResults((x) => [{ label: f.name, ok: false, error: 'Files up to 20 MB. For long videos use a YouTube link (unlisted works) or paste the transcript.' }, ...x]); return; }
    setBusy(`Studying ${f.name}…`);
    const b64 = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = bad; r.readAsDataURL(f); });
    const r = await study({ fileB64: b64, mime: f.type || (f.name.endsWith('.txt') ? 'text/plain' : ''), fileName: f.name }, f.name);
    setResults((x) => [r, ...x]); setBusy('');
  };

  const total = results.reduce((s, r) => s + (r.saved ? r.notes?.length || 0 : 0), 0);
  return (
    <div data-testid="course-learner">
      <p className="mb-3 text-sm text-slate-400">Teach the agent a whole course. It studies each class, stores the lessons in its memory (synced to your account), lists the setups it found and the questions the class left open. Then say to the Realtime Agent: "build a rule from the course setup and backtest it".</p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="mb-1 text-sm font-semibold">🎬 Class links (one per line, in order)</div>
          <textarea value={links} onChange={(e) => setLinks(e.target.value)} rows={5} placeholder={'https://youtu.be/... (Class 1)\nhttps://youtu.be/... (Class 2)\nhttps://course-site.com/lesson-3'} className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-sm outline-none" />
          <button disabled={!!busy || !links.trim()} onClick={runLinks} className="mt-2 rounded-xl bg-gradient-to-r from-violet-400 to-cyan-400 px-4 py-1.5 text-sm font-bold text-black disabled:opacity-40">Study all classes</button>
          <p className="mt-1 text-[11px] text-slate-500">YouTube (public or unlisted) is watched directly. Pages behind a course login can't be opened by the server: upload the class file or paste its text.</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="mb-1 text-sm font-semibold">📄 Paste a transcript / notes, or upload a file</div>
          <textarea dir="auto" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Paste the class transcript or your notes (any language)…" className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-sm outline-none" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button disabled={!!busy || text.trim().length < 30} onClick={runText} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm disabled:opacity-40">Study text</button>
            <label className="cursor-pointer rounded-xl border border-white/15 px-3 py-1.5 text-sm">⬆ Upload PDF / slides / audio / video<input type="file" accept=".pdf,.txt,.md,image/*,audio/*,video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void runFile(f); e.target.value = ''; }} /></label>
            <label className="flex items-center gap-1 text-xs text-slate-400"><input type="checkbox" checked={autoSave} onChange={(e) => setAutoSave(e.target.checked)} />save lessons automatically</label>
          </div>
        </div>
      </div>
      {busy && <p className="mt-3 text-sm text-amber-200">◌ {busy}</p>}
      {total > 0 && <p className="mt-3 text-sm text-emerald-300">💾 {total} lessons added to the agent's memory.</p>}
      <div className="mt-3 space-y-2">
        {results.map((r, i) => (
          <div key={i} className={`rounded-xl border p-3 text-sm ${r.ok ? 'border-white/10' : 'border-rose-400/30 bg-rose-500/5'}`}>
            <div className="flex flex-wrap items-center gap-2"><b className="mr-auto">{r.classTitle || r.label}</b>{r.ok && !r.saved && <button onClick={() => { save(r); setResults((x) => [...x]); }} className="text-xs text-cyan-300 underline">Save {r.notes?.length} lessons</button>}{r.saved && <span className="text-xs text-emerald-300">saved {r.notes?.length} lessons</span>}</div>
            {!r.ok && <p className="text-rose-300">{r.error}</p>}
            {r.summary && <p className="mt-1 text-slate-300">{r.summary}</p>}
            {r.setups && r.setups.length > 0 && <div className="mt-2"><div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">Setups found</div>{r.setups.map((s: any, k: number) => <div key={k} className="text-[12.5px]"><b>{s.name}</b> ({s.direction}): {(s.conditions || []).join(' · ')}{s.stop ? ` · stop: ${s.stop}` : ''}{s.target ? ` · target: ${s.target}` : ''}</div>)}</div>}
            {r.openQuestions && r.openQuestions.length > 0 && <div className="mt-2 text-[12px] text-slate-400">Not clear in this class: {r.openQuestions.join(' · ')}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
export default CourseLearner;
