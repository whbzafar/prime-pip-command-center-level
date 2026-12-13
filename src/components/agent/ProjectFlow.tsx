import { parseRecipe } from './projectFlowEngine';
import { exportProject } from './projectExport';
import React, { useEffect, useRef, useState } from 'react';
import { Boxes, Sparkles, X, Download, CheckCircle2 } from 'lucide-react';
import { getStoredUser } from '../../utils/authClient';
import {
  outputs,
  kinds,
  filesOf,
  generate,
  request,
  runLanes,
  suggest,
  verdict,
  type Output,
  type Result,
} from './projectFlowEngine';

const chip =
  'rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-40';
const primary =
  'rounded-lg bg-cyan-300 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-40';
const field =
  'w-full rounded-xl border border-white/15 bg-slate-950/70 p-3 text-sm text-white outline-none focus:border-cyan-300';
const initial = [
  { name: 'Business launch', items: ['site', 'image', 'slides'] },
  { name: 'Science lesson', items: ['app', 'pdf', 'video'] },
  { name: 'Game design', items: ['game', 'model', 'music'] },
  { name: 'Trading journal', items: ['app', 'sheet'] },
] as const;
type Job = { status: string; error?: string; result?: Result };
type Jobs = Partial<Record<Output, Job>>;
type Recipe = { items: Output[]; uses: number };
const file = (id: string) => '/api/agent/core/artifacts/' + encodeURIComponent(id) + '/file';
function Preview({ result: r }: { result: Result }) {
  const files = filesOf(r),
    a = Object.fromEntries(files);
  const [preview, show] = useState(false);
  return (
    <div className="mt-3 space-y-3">
      <p className="font-semibold">{r.title}</p>
      {r.engine && <p className="text-xs text-slate-400">{r.engine}</p>}
      {r.bundled && (
        <>
          <button type="button" className={chip} onClick={() => show(!preview)}>
            {preview ? 'Close preview' : 'Interactive preview'}
          </button>
          {preview && (
            <iframe
              title={r.title || 'Project'}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className="h-96 w-full rounded-xl bg-white"
              srcDoc={
                '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; script-src &#39;unsafe-inline&#39; blob:; style-src &#39;unsafe-inline&#39;; img-src data: blob:; media-src data: blob:; font-src data:; form-action &#39;none&#39;; base-uri &#39;none&#39;">' +
                r.bundled
              }
            />
          )}
        </>
      )}
      {a.mp4 ? (
        <video controls playsInline preload="metadata" className="max-h-80 w-full" src={file(a.mp4)} />
      ) : a.png ? (
        <img loading="lazy" className="max-h-72 rounded-xl" alt={r.title || 'Render'} src={file(a.png)} />
      ) : null}
      {(a.mp3 || a.wav) && <audio controls preload="none" className="w-full" src={file(a.mp3 || a.wav)} />}
      {r.preview && <p className="max-h-40 overflow-auto whitespace-pre-wrap text-sm">{r.preview}</p>}
      <div className="flex flex-wrap gap-2">
        {files.map(([name, id]) => (
          <a key={name} className={chip} href={file(id) + '?download=1'} download>
            <Download size={13} className="mr-1 inline" />
            {name.toUpperCase()}
          </a>
        ))}
      </div>
      {!!r.checks?.length && (
        <details>
          <summary className="cursor-pointer text-xs">
            {r.checks.filter((c) => c.ok).length} of {r.checks.length} checks passed
          </summary>
          {r.checks.map((c, i) => (
            <p key={i} className={c.ok ? 'text-emerald-200' : 'text-orange-200'}>
              {c.ok ? '✓' : '×'} {c.name} {c.detail}
            </p>
          ))}
        </details>
      )}
      {r.errors?.map((e, i) => (
        <p className="text-orange-200" key={i}>
          {e}
        </p>
      ))}
    </div>
  );
}
export function ProjectFlow({ text, close }: { text: string; close: () => void }) {
  const [brief, edit] = useState(text),
    [items, select] = useState<Output[]>(() => suggest(text).slice(0, 6)),
    [notes, setNotes] = useState('');
  const [jobs, setJobs] = useState<Jobs>({}),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const [last, setLast] = useState({ brief: '', notes: '' });
  const run = useRef<AbortController | null>(null);
  const user = getStoredUser()?.id;
  const key = user ? 'prime:flow:1:' + user : '';
  const [recipes, save] = useState<Recipe[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '[]');
      return data
        .filter(
          (r: Recipe) =>
            Array.isArray(r.items) &&
            r.items.length <= 6 &&
            r.items.every((k) => kinds.includes(k)) &&
            Number.isInteger(r.uses),
        )
        .slice(0, 4);
    } catch {
      return [];
    }
  });
  const [remember, enable] = useState(false);
  useEffect(() => () => run.current?.abort(), []);
  const lock = !!busy;
  const update = (k: Output, j: Job) => setJobs((v) => ({ ...v, [k]: j }));
  async function work(mode: 'plan' | 'build' | 'retry', retry?: Output) {
    if (run.current) return;
    const ctrl = new AbortController(),
      signal = ctrl.signal;
    run.current = ctrl;
    report('');
    setBusy(mode);
    setError('');
    try {
      if (mode === 'plan') {
        const plan = await request('brain/ask', signal, {
          question:
            'Prepare a concise build brief, at most 110 words. Define the intended user, essential facts or formulas, visual language and measurable acceptance checks. Flag missing information and uncertainty. No claims to have created files. Outputs: ' +
            items.map((k) => outputs[k]).join(', ') +
            '. User goal: ' +
            brief,
        });
        if (!plan.text) throw Error('No notes returned. Write your own notes or build directly.');
        if (!signal.aborted) setNotes(String(plan.text));
        return;
      }
      const chosen = retry ? [retry] : items;
      if (!retry) {
        setJobs({});
        setLast({ brief, notes });
      }
      chosen.forEach((k) => update(k, { status: 'Queued' }));
      let passed = 0;
      await runLanes(chosen, signal, async (k) => {
        try {
          update(k, { status: 'Starting' });
          const result = await generate(
            k,
            retry ? last.brief : brief,
            retry ? last.notes : notes,
            signal,
            (status) => {
              if (!signal.aborted) update(k, { status });
            },
          );
          if (signal.aborted) return;
          const status = verdict(result);
          if (status === 'Checks passed') passed++;
          update(k, { status, result });
        } catch (e) {
          if (!signal.aborted)
            update(k, { status: 'Interrupted', error: e instanceof Error ? e.message : 'Please retry.' });
        }
      });
      if (!retry && remember && key && !signal.aborted && passed === chosen.length) {
        const same = (r: Recipe) => r.items.join() === items.join();
        const next = [
          { items, uses: 1 + (recipes.find(same)?.uses || 0) },
          ...recipes.filter((r) => !same(r)),
        ].slice(0, 4);
        try {
          localStorage.setItem(key, JSON.stringify(next));
          save(next);
        } catch {
          setError('Browser storage is unavailable. Your outputs are still below.');
        }
      }
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      if (run.current === ctrl) {
        run.current = null;
        setBusy('');
      }
    }
  }
  const [saved, report] = useState('');
  const downloads = (Object.entries(jobs) as [Output, Job][]).flatMap(([kind, j]) =>
    j.result && filesOf(j.result).length ? [{ kind, result: j.result }] : [],
  );
  const exportFiles = async () => {
    if (run.current) return;
    const ctrl = new AbortController();
    run.current = ctrl;
    setBusy('export');
    report('');
    setError('');
    try {
      const root = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      const result = await exportProject(downloads, root, ctrl.signal);
      report('Verified ' + result.count + ' saved files in ' + result.folder);
    } catch (e) {
      if (!ctrl.signal.aborted && (e as Error).name !== 'AbortError')
        setError('Export incomplete. Check the destination folder or download files separately.');
    } finally {
      run.current = null;
      setBusy('');
    }
  };
  const importRecipe = async (file: File) => {
    try {
      if (file.size > 32000) throw Error('Recipe exceeds 32 KB.');
      const recipe = parseRecipe(await file.text());
      if (run.current) return;
      select(recipe.items);
      setNotes(recipe.notes);
      setError('Review the imported notes before building. No job has started.');
    } catch (e) {
      setError(e instanceof SyntaxError ? 'Choose a valid Prime project JSON file.' : String(e));
    }
  };
  const saveRecipe = () => {
    const json = JSON.stringify({ version: 1, outputs: items, notes }, null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = 'prime-recipe.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  const ready = brief.trim().length >= 4 && items.length > 0 && !lock;
  return (
    <section
      className="mt-4 space-y-4 rounded-2xl border border-cyan-300/25 bg-gradient-to-br from-cyan-950/70 to-slate-950 p-4 text-slate-100"
      data-testid="project-flow"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-bold">
          <Boxes className="mr-2 inline text-cyan-300" size={20} />
          Project mode
        </h3>
        <button type="button" aria-label="Close project mode" disabled={lock} onClick={close}>
          <X size={16} />
        </button>
      </div>
      <p className="text-xs text-slate-300">
        Choose up to six outputs from one brief. Files are generated separately. Review each before use.
      </p>
      <fieldset disabled={lock} className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {initial.map((r) => (
            <button type="button" className={chip} key={r.name} onClick={() => select([...r.items])}>
              {r.name}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Project brief"
          className={field}
          rows={3}
          value={brief}
          onChange={(e) => edit(e.target.value)}
          placeholder="Describe the goal, audience and constraints"
        />
        <div className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button
              type="button"
              key={k}
              className={chip + (items.includes(k) ? ' border-cyan-300 bg-cyan-300/15 text-cyan-100' : '')}
              aria-pressed={items.includes(k)}
              disabled={items.length >= 6 && !items.includes(k)}
              onClick={() => select(items.includes(k) ? items.filter((i) => i !== k) : [...items, k])}
            >
              {items.includes(k) && <CheckCircle2 size={13} className="mr-1 inline" />}
              {outputs[k]}
            </button>
          ))}
        </div>
        <button type="button" className={chip} disabled={!ready || !!notes} onClick={() => void work('plan')}>
          <Sparkles size={14} className="mr-1 inline" />
          Draft design notes
        </button>
        <textarea
          aria-label="Review design notes"
          className={field}
          rows={notes ? 5 : 2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional shared facts, visual direction and checks. Review generated notes before building."
        />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            className={chip}
            onClick={saveRecipe}
            disabled={!items.length || notes.length > 1600}
          >
            Save recipe
          </button>
          <label className={chip + ' cursor-pointer focus-within:ring-2'}>
            Load recipe
            <input
              className="sr-only"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importRecipe(f);
                e.target.value = '';
              }}
            />
          </label>
          <span className="text-slate-400">
            Recipe files contain output choices and shared notes. Exclude secrets.
          </span>
        </div>
        {key && (
          <label className="flex gap-2 text-xs">
            <input type="checkbox" checked={remember} onChange={(e) => enable(e.target.checked)} />
            Remember successful output combinations on this device. Briefs and files are excluded.
          </label>
        )}
        {recipes.map((r) => (
          <button key={r.items.join()} type="button" className={chip} onClick={() => select(r.items)}>
            Reuse {r.items.map((k) => outputs[k]).join(' + ')} · {r.uses}×
          </button>
        ))}
      </fieldset>
      {lock ? (
        <button
          type="button"
          className={chip}
          onClick={() => {
            run.current?.abort();
            setJobs((old) =>
              Object.fromEntries(
                (Object.entries(old) as [string, Job][]).map(([k, v]) => [
                  k,
                  v.result || v.error ? v : { status: 'Stopped' },
                ]),
              ),
            );
            setError(
              busy === 'export'
                ? 'Stopped export. Files already written remain in the destination.'
                : 'Stopped this queue. Already submitted jobs can finish in Work Center.',
            );
          }}
        >
          Stop queue · {busy === 'export' ? 'Saving' : busy === 'plan' ? 'Planning' : 'Building'}
        </button>
      ) : (
        <button
          type="button"
          disabled={!ready || items.length > 6}
          className={primary}
          onClick={() => void work('build')}
        >
          Build selected ({items.length})
        </button>
      )}
      {!lock && downloads.length > 0 && typeof window !== 'undefined' && 'showDirectoryPicker' in window && (
        <button type="button" className={chip + ' ml-2'} onClick={() => void exportFiles()}>
          Save files to a new folder
        </button>
      )}
      {saved && (
        <p role="status" className="text-xs text-cyan-200">
          {saved}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-amber-200">
          {error}
        </p>
      )}
      {Object.keys(jobs).length > 0 && (
        <p className="text-xs text-slate-400">
          Results for {last.brief.slice(0, 110)} · Retry uses the original brief
        </p>
      )}
      {(Object.entries(jobs) as [Output, Job][]).map(([k, j]) => (
        <article
          key={k}
          className="rounded-xl border border-white/10 bg-black/20 p-3 text-sm [overflow-wrap:anywhere]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{outputs[k]}</b>
            <span
              role="status"
              className={j.status === 'Checks passed' ? 'text-emerald-300' : 'text-amber-200'}
            >
              {j.status}
            </span>
          </div>
          {j.error && <p className="my-2 text-orange-200">{j.error}</p>}
          {j.result && <Preview result={j.result} />}
          {!lock && j.status !== 'Checks passed' && (
            <button type="button" className={chip + ' mt-2'} onClick={() => void work('retry', k)}>
              Retry {outputs[k]}
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
