import { agentApi } from '../../utils/agentCloud';
import React, { useState, useEffect, useRef } from 'react';
import { request } from './projectFlowEngine';
import { profiles, experiment, localChallenge } from '../../../server/agent/core/discoveryLab';
import { FlaskConical } from 'lucide-react';
const list = profiles;
type Plan = ReturnType<typeof experiment>;
const select = 'min-w-0 rounded-lg bg-slate-950 border border-white/15 p-2 text-sm';
const button =
  'rounded-lg bg-cyan-300/10 border border-cyan-300/25 p-2 text-xs text-cyan-100 disabled:opacity-40';
export function DiscoveryLab({ initial, build, guest=false }: { guest?:boolean; initial: string; build: (text: string) => void }) {
  const [goal, write] = useState(initial.slice(0, 800)),
    [id, pick] = useState(0),
    [plan, show] = useState<Plan>(),
    [detail, explain] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false);
  const [notes,record]=useState(''),[ideas,collect]=useState<Plan[]>([]);
  const [batch,shuffle]=useState(()=>Math.floor(Date.now()/86400000))
  const sparks=[
    'Detect sensor drift by comparing a low-cost sensor with a reference during temperature changes',
    'Recover unfinished orders with a checkout that resumes at the first incomplete step',
    'Test whether a volatility filter reduces false breakouts after costs on unseen weeks',
    'Teach a difficult skill using error-specific practice cards that fade as recall improves',
    'Predict the next chart selection and load just the visible data on slow networks',
    'Let players teach a companion by demonstrating movements instead of opening menus',
    'Reveal hidden parts of an assembly by moving a virtual cut plane through the model',
    'Automatically slow an animation when a viewer repeatedly rewinds the same segment',
    'Increase dialogue clarity by ducking only the music frequencies that mask speech',
    'Schedule power-intensive household tasks around locally measured solar output'
  ]
  const ctrl = useRef<AbortController | null>(null);
  const [generated,suggest]=useState<{topic:string;profile:number}[]>([])
  async function propose(){
    ctrl.current?.abort()
    const c=ctrl.current=new AbortController()
    const start=Math.floor(id/10)*10
    const question='Propose three different, practical, low-cost prototype ideas in '+list[id].field+
      '. Each line should specify a mechanism and measurable test in under 180 characters. One idea per line, no numbering, no guarantees or claims of novelty. Use these lenses respectively: '+
      [0,1,2].map(i=>list[start+((id+i)%10)].method).join(', ')
    wait(true);warn('')
    try{
      const r=guest?await agentApi('/course-bench',{mode:'ask',question}):await request('brain/ask',c.signal,{check:false,question})
      if(c.signal.aborted)return
      const topics=String(r?.text||'').split(/\n+/).map(v=>v.replace(/^[*#\d.\s-]+/,'').trim()).filter(v=>v.length>=20&&v.length<=320&&!/^error/i.test(v))
      if(topics.length<3) throw Error()
      suggest(topics.slice(0,3).map((topic,i)=>({topic,profile:start+((id+i)%10)})))
    }catch{if(!c.signal.aborted)warn('AI proposals unavailable. You can still explore the daily ideas.')}
    finally{if(!c.signal.aborted)wait(false)}
  }
  async function run(mode: 'plan' | 'review', index = id, topic=goal) {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    wait(true);
    warn('');
    try {
      if (mode === 'plan') {
        const data = {plan:experiment(topic,index)};
        pick(index);
        show(data.plan);
        collect(old=>[data.plan,...old.filter(p=>p.hypothesis!==data.plan.hypothesis)].slice(0,10));
        explain('');
      }
      if (mode === 'review' && plan) {
        const review = {
          check: false,
          question:
            'Treat the following observations as user reports, check for confounders and design a falsification test: '+notes.slice(0,600)+'\nAct as a skeptical design reviewer. Given this hypothesis and test design, propose three concrete, distinct implementations specific to the goal. Give a failure case and measurable test for each, identify prior art search terms, then select the cheapest falsifiable experiment. Do not claim novelty or invented results. Limit to 250 words. ' +
            JSON.stringify(plan),
        };
        const r=guest?await agentApi('/course-bench',{mode:'ask',question:review.question}):await request('brain/ask',c.signal,review);
        if (typeof r?.text !== 'string' || !r.text.trim()) throw Error('Empty review');
        if (!c.signal.aborted) explain(r.text);
      }
    } catch {
      if (c.signal.aborted) return;
      if (mode === 'review' && plan) explain(localChallenge(plan));
      else warn('Enter a goal of 4 to 800 characters and choose a subject.');
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    return () => ctrl.current?.abort();
  }, []);
  function reset(n: number) {
    warn('');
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
      <section className="space-y-2">
        <div className="flex items-center justify-between"><b>Ideas to test</b><button disabled={busy} className={button} onClick={()=>shuffle(v=>v+1)}>New ideas</button></div>
        {[0,1,2].map(i=>{
          const field=(batch*3+i)%sparks.length
          const index=field*10+((batch+i)%10)
          const idea=sparks[field]
          return <button key={index} disabled={busy} className={button+' block w-full text-left'} onClick={()=>{write(idea);void run('plan',index,idea)}}>
            <strong>{list[index].field} · {list[index].method}</strong><br/>{idea}
          </button>
        })}
        <button disabled={busy} className={button} onClick={()=>void propose()}>Generate ideas for {list[id].field}</button>
        {generated.map(({topic,profile})=><button key={profile} disabled={busy} className={button+' block text-left'} onClick={()=>{write(topic);void run('plan',profile,topic)}}>{list[profile].field} · {topic}</button>)}
      </section>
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
        disabled={busy || goal.trim().length < 4}
        onClick={() => void run('plan')}
      >
        {busy ? 'Working…' : 'Design experiment'}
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
          {detail && <p role="status" className="whitespace-pre-wrap">{detail}</p>}
        </>
      )}
    </div>
  );
}
