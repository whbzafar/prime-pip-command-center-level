import { agentApi } from '../../utils/agentCloud';
import React, { useState, useEffect, useRef } from 'react';
import { request } from './projectFlowEngine';
import { FlaskConical } from 'lucide-react';
type Profile = { field: string; method: string; id: number };
type Plan = { goal: string; hypothesis: string; steps: string[]; prototype: string; metric: string };
const select = 'min-w-0 rounded-lg bg-slate-950 border border-white/15 p-2 text-sm';
const button =
  'rounded-lg bg-cyan-300/10 border border-cyan-300/25 p-2 text-xs text-cyan-100 disabled:opacity-40';
export function DiscoveryLab({ initial, build, guest=false }: { guest?:boolean; initial: string; build: (text: string) => void }) {
  const [goal, write] = useState(initial.slice(0, 800)),
    [list, set] = useState<Profile[]>([]),
    [id, pick] = useState(0),
    [plan, show] = useState<Plan>(),
    [detail, explain] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false);
  const [notes,record]=useState(''),[ideas,collect]=useState<Plan[]>([]);
  const ctrl = useRef<AbortController | null>(null);
  async function run(mode: 'init' | 'plan' | 'review', index = id) {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    wait(true);
    warn('');
    try {
      if (mode === 'init') {
        const data = guest?await import('../../../server/agent/core/discoveryLab'):await request('discovery-lab', c.signal);
        set(data.profiles);
      }
      if (mode === 'plan') {
        const data = guest?{plan:(await import('../../../server/agent/core/discoveryLab')).experiment(goal,index)}:await request('discovery-lab', c.signal, { goal, id: index });
        pick(index);
        show(data.plan);
        collect(old=>[data.plan,...old.filter(p=>p.hypothesis!==data.plan.hypothesis)].slice(0,10));
        explain('');
      }
      if (mode === 'review' && plan) {
        const review = {
          question:
            'Treat the following observations as user reports, check for confounders and design a falsification test: '+notes.slice(0,600)+'\nAct as a skeptical design reviewer. Given this hypothesis and test design, propose three concrete, distinct implementations specific to the goal. Give a failure case and measurable test for each, identify prior art search terms, then select the cheapest falsifiable experiment. Do not claim novelty or invented results. Limit to 250 words. ' +
            JSON.stringify(plan),
        };
        const r=guest?await agentApi('/course-bench',{mode:'ask',question:review.question}):await request('brain/ask',c.signal,review);
        explain(r.text);
      }
    } catch (e) {
      if (!c.signal.aborted) warn(String(e));
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    void run('init');
    return () => ctrl.current?.abort();
  }, []);
  function reset(n: number) {
    pick(n);
    show(undefined);
    explain('');
  }
  return (
    <div className="my-3 space-y-3 rounded-2xl border border-violet-300/30 bg-gradient-to-br from-violet-950/50 to-slate-950 p-4 text-sm text-slate-100">
      <h3 className="flex items-center gap-2 font-semibold">
        <FlaskConical size={18} /> Discovery Lab
      </h3>
      <p className="text-xs text-slate-300">
        Turn a question into a testable idea. These are hypotheses. Originality and performance need
        independent checks.
      </p>
      <textarea
        className={select + ' w-full'}
        aria-label="Discovery goal"
        value={goal}
        disabled={busy}
        placeholder="What would you like to improve or invent?"
        maxLength={800}
        onChange={(e) => {
          write(e.target.value);
          reset(id);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          disabled={busy}
          className={select}
          aria-label="Subject"
          value={Math.floor(id / 10)}
          onChange={(e) => reset(+e.target.value * 10 + (id % 10))}
        >
          {list
            .filter((x) => x.id % 10 === 0)
            .map((p) => (
              <option key={p.id} value={p.id / 10}>
                {p.field}
              </option>
            ))}
        </select>
        <select
          disabled={busy}
          className={select}
          aria-label="Method"
          value={id % 10}
          onChange={(e) => reset(id - (id % 10) + Number(e.target.value))}
        >
          {list.slice(0, 10).map((p) => (
            <option key={p.id} value={p.id}>
              {p.method}
            </option>
          ))}
        </select>
      </div>
      <button
        className={button}
        disabled={busy || (!!list.length && goal.trim().length < 4)}
        onClick={() => void run(list.length ? 'plan' : 'init')}
      >
        {busy ? 'Working…' : list.length ? 'Design experiment' : 'Reload profiles'}
      </button>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
      {plan && (
        <>
          <p className="font-semibold">{plan.hypothesis}</p>
          <p>Measure · {plan.metric}</p>
          <textarea className={select+' w-full'} placeholder="Lab notebook · baseline, measurements, surprises" aria-label="Experiment observations" maxLength={600} value={notes} onChange={e=>record(e.target.value)}/>
          <details><summary>Compare approaches ({ideas.length})</summary>
          {ideas.map(p=><article className="my-2 border-l border-cyan-400 pl-2" key={p.hypothesis}>{p.hypothesis}<p>{p.metric}</p></article>)}
          <button className={button} onClick={()=>{
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({ideas,notes,review:detail},null,2)],{type:'application/json'}));a.download='Discovery-notebook.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
          }}>Download notebook</button></details>
          <ol className="list-decimal space-y-1 pl-5">
            {plan.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={busy}
              onClick={() => void run('plan', id - (id % 10) + ((id + 1) % 10))}
            >
              Try another approach
            </button>
            <button className={button} disabled={busy} onClick={() => void run('review')}>
              Ask AI to challenge it
            </button>
            <button
              className={button}
              disabled={busy}
              onClick={() =>
                build(
                  'Build ' +
                    plan.prototype +
                    ' for ' +
                    plan.goal +
                    '. ' +
                    plan.steps[1] +
                    ' Measure ' +
                    plan.metric +
                    '. Include a baseline and a test case.',
                )
              }
            >
              Build prototype
            </button>
          </div>
          {detail && <p className="whitespace-pre-wrap">{detail}</p>}
        </>
      )}
    </div>
  );
}
