import { describe, expect, it } from 'vitest';
import { hideSecrets, LIMITS, MissionControl, planProblems, waitForFacts, type Mission } from './mission.js';
import { Operator, type OperatorTool } from './operator.js';
import { MemKv, type Kv } from './persist.js';

const plan = (steps: any[], requirements: any[] = [{ id: 'R1', text: 'The gold price is given' }]) => ({ requirements, steps });
const met = (evidence: string[], more = {}) => ({ requirements: [{ id: 'R1', status: 'met', evidence, why: 'It is there.' }], answer: 'Gold is at 4,120.', ...more });
type Script = { plan: any[]; act: (sys: string, prompt: string) => any; judge: any[] };
function rig(x: Script, extra: Record<string, Partial<OperatorTool>> = {}, kv: Kv = new MemKv(), answerMs = 2000) {
  const seen: { plan: string[]; judge: string[] } = { plan: [], judge: [] }; const calls: string[] = [];
  const router: any = { route: async (q: any) => {
    if (/^You are Prime\. You plan/.test(q.system)) { seen.plan.push(q.prompt); const p = x.plan.shift(); if (!p) throw new Error('no plan left'); return { json: p, model: 'm' }; }
    if (/^You are an independent judge/.test(q.system)) { seen.judge.push(q.prompt); return { json: x.judge.length > 1 ? x.judge.shift() : x.judge[0], model: 'm' }; }
    return { json: x.act(q.system, q.prompt), model: 'm' };
  } };
  const tool = (name: string, run: OperatorTool['run'], more: Partial<OperatorTool> = {}): OperatorTool => ({ name, description: name, args: '{}', risk: 'read', run: async (a, c) => { calls.push(name); return run(a, c); }, ...more });
  const tools: Record<string, OperatorTool> = { market_view: tool('market_view', () => 'XAUUSD 4120'), calculate: tool('calculate', () => '42'), web_search: tool('web_search', () => 'found'), computer_do: tool('computer_do', () => 'moved', { risk: 'change' }) };
  for (const [k, v] of Object.entries(extra)) tools[k] = { ...(tools[k] ?? tool(k, () => 'ok')), ...v };
  const op: Operator = new Operator({ router: () => router, tools: (_u, _f, run) => run.memo.toolbox() });
  const mc = new MissionControl({ router: () => router, operator: () => op, kv: () => kv, tools: async () => tools, answerMs }); return { mc, op, seen, calls, kv, tools };
}
/** One tool call, then a final answer citing whatever evidence number came back. */
const once = (tool: string, answer = 'Gold is at 4,120') => (_s: string, p: string) => { const e = /\[(E\d+)\]/.exec(p.slice(p.indexOf('STEPS SO FAR'))); return e ? { thought: 'done', final: { answer: `${answer} [${e[1]}]` } } : { thought: 'look', action: { tool, args: {} } }; };
const until = async (f: () => Promise<boolean> | boolean) => { for (let i = 0; i < 400; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 5)); } throw new Error('it never happened'); };

describe('plan check', () => {
  const step = (id: string, after: string[] = [], uses = ['market']) => ({ id, title: `Do the work of ${id}`, uses, after });
  it('refuses unknown modules, unknown steps, circles and empty plans', () => {
    expect(planProblems(plan([step('S1'), step('S2', ['S1'])]), ['market'], [], true)).toEqual([]);
    expect(planProblems(plan([step('S1', ['S2']), step('S2', ['S3']), step('S3', ['S1']), step('S4')]), ['market'], [], true).join()).toMatch(/circle: S1, S2, S3/);
    expect(planProblems(plan([step('S1', ['S9'])]), ['market'], [], true).join()).toMatch(/"S9", which does not exist/); expect(planProblems(plan([step('S1', ['S9'])]), ['market'], ['S9'], false)).toEqual([]);
    expect(planProblems(plan([step('S1', [], ['screen'])]), ['market'], [], true).join()).toMatch(/not available now/); expect(planProblems(plan([step('S1', [], ['nuke'])]), ['market'], [], true).join()).toMatch(/no module "nuke"/);
    expect(planProblems({ steps: [] }, ['market'], [], true)).toHaveLength(2); expect(planProblems(plan([step('S1'), step('S1')]), ['market'], [], true).join()).toMatch(/own id/);
  });
});

describe('facts first', () => {
  const step = (id: string, uses: string[], after: string[] = []) => ({ id, title: `Do the work of ${id}`, uses, after });
  it('lets writing and making steps wait for the facts when the plan forgot to say so', () => {
    expect(waitForFacts([step('S1', ['market']), step('S2', ['market', 'web']), step('S3', ['think']), step('S4', ['create'], ['S3']), step('S5', ['web'])]).map((s) => s.after.join())).toEqual(['', '', 'S1,S2', 'S3', '']);
    expect(waitForFacts([step('S1', ['think']), step('S2', ['create'])]).map((s) => s.after)).toEqual([[], []]);
  });
  it('gives a step every result that is known by then', async () => {
    const seen: string[] = []; const act = (sys: string, p: string) => { if (/GOAL \(from the person\): Write the summary/.test(p)) { seen.push(p); return { thought: 'x', final: { answer: 'Gold is at 4,120.' } }; } return once('market_view')(sys, p); };
    const t = rig({ plan: [plan([{ id: 'a', title: 'Read the live gold price', uses: ['market'] }, { id: 'b', title: 'Write the summary', uses: ['think'] }])], act, judge: [met(['E1'])] }); const { id } = await t.mc.start('wahab', 'Gold price in one sentence'); await t.mc.finished(id);
    expect((await t.mc.get('wahab', id)).steps[1].after).toEqual(['S1']); expect(seen[0]).toMatch(/ALREADY KNOWN[\s\S]*S1 Read the live gold price[\s\S]*4,120 \[E1\]/); expect(seen[0]).not.toMatch(/- ask_person/);
  });
});

describe('mission', () => {
  it('plans, works, keeps evidence and succeeds only when the judge can point at it', async () => {
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Read the live gold price', uses: ['market'] }])], act: once('market_view'), judge: [met(['E1'])] });
    const { id } = await t.mc.start('wahab', 'What is the gold price?'); await t.mc.finished(id); const m = await t.mc.get('wahab', id);
    expect(m).toMatchObject({ status: 'succeeded', answer: 'Gold is at 4,120.', plans: 1, actions: 1 }); expect(m.requirements[0]).toMatchObject({ status: 'met', evidence: ['E1'] }); expect(m.steps[0]).toMatchObject({ status: 'done', cites: ['E1'] }); expect(m.evidence[0]).toMatchObject({ id: 'E1', tool: 'market_view', text: 'XAUUSD 4120' });
    await expect(t.mc.get('ali', id)).rejects.toThrow('not found'); expect((await t.mc.list('ali'))).toEqual([]); expect((await t.mc.list('wahab'))[0]).toMatchObject({ met: 1, of: 1 });
  });
  it('does not believe a judge that names evidence which does not exist', async () => {
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Read the live gold price', uses: ['market'] }]), plan([{ id: 'X', title: 'Read it again another way', uses: ['market'] }]), plan([{ id: 'X', title: 'Read it a third time please', uses: ['market'] }])], act: once('market_view'), judge: [met(['E77'])] });
    const { id } = await t.mc.start('wahab', 'What is the gold price?'); await t.mc.finished(id); const m = await t.mc.get('wahab', id);
    expect(m.status).toBe('incomplete'); expect(m.requirements[0].status).toBe('unknown'); expect(m.answer).toMatch(/Still open:\n- The gold price is given: No evidence was named/); expect(m.plans).toBe(LIMITS.plans); expect(t.seen.judge[1]).toMatch(/no existing evidence is named/);
  });
  it('makes a new plan after a failed step, keeps finished work and gives new steps new ids', async () => {
    let brief = ''; const act = (s: string, p: string) => { if (!brief) brief = s; return (/GOAL \(from the person\): Search for the reason/.test(p) ? { thought: 'x', action: { tool: 'nothing', args: { n: Math.random() } } } : once(/uses the calculator/.test(p) ? 'calculate' : 'market_view')(s, p)); };
    const t = rig({ plan: [plan([{ id: 'a', title: 'Read the live gold price', uses: ['market'] }, { id: 'b', title: 'Search for the reason', uses: ['web'], after: ['a'] }, { id: 'c', title: 'Write it all down', uses: ['think'], after: ['b'] }]), plan([{ id: 'a', title: 'This one uses the calculator', uses: ['think'], after: ['S1'] }])], act, judge: [met(['E1', 'E2'])] });
    const { id } = await t.mc.start('wahab', 'Gold price and why'); await t.mc.finished(id); const m = await t.mc.get('wahab', id);
    expect(m.steps.map((s) => [s.id, s.status, s.after.join()])).toEqual([['S1', 'done', ''], ['S2', 'failed', 'S1'], ['S3', 'skipped', 'S2'], ['S4', 'done', 'S1']]); expect(m.status).toBe('succeeded'); expect(t.calls.filter((c) => c === 'market_view')).toHaveLength(1);
    expect(brief).toMatch(/other steps are done separately[^\n]*S2 Search for the reason; S3 Write it all down/);
    expect(t.seen.plan[1]).toMatch(/WHY A NEW PLAN IS NEEDED[\s\S]*Step S2 did not work/); expect(t.seen.plan[1]).toMatch(/THE REQUIREMENTS STAY AS THEY ARE/);
  });
  it('waits for a yes to exactly the action that was shown', async () => {
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Move the report into the folder', uses: ['files'] }])], act: once('computer_do', 'Moved'), judge: [met(['E1'])] });
    const { id } = await t.mc.start('wahab', 'Move my report'); await until(async () => (await t.mc.get('wahab', id)).pending.length === 1); const p = (await t.mc.get('wahab', id)).pending[0]; expect(p).toMatchObject({ step: 'S1', tool: 'computer_do' }); expect(t.calls).toEqual([]);
    expect(() => t.mc.approve('wahab', id, p.run, p.at - 1, true)).toThrow('no longer open'); expect(() => t.mc.approve('ali', id, p.run, p.at, true)).toThrow('not running'); expect(t.calls).toEqual([]);
    t.mc.approve('wahab', id, p.run, p.at, true); await t.mc.finished(id); expect(t.calls).toEqual(['computer_do']); expect((await t.mc.get('wahab', id)).status).toBe('succeeded');
  });
  it('asks when a detail is missing and goes on with the answer', async () => {
    const t = rig({ plan: [{ question: 'Which pair?', steps: [] }, plan([{ id: 'S1', title: 'Read the live price', uses: ['market'] }])], act: once('market_view'), judge: [met(['E1'])] });
    const { id } = await t.mc.start('wahab', 'Give me the price'); await until(async () => (await t.mc.get('wahab', id)).status === 'awaiting_input'); expect((await t.mc.get('wahab', id)).question).toBe('Which pair?');
    t.mc.say('wahab', id, 'Gold'); await t.mc.finished(id); expect((await t.mc.get('wahab', id)).status).toBe('succeeded'); expect(t.seen.plan[1]).toMatch(/the person answered: Gold/);
  });
  it('can ask in the middle of a step, and stops asking after three questions', async () => {
    const act = (_s: string, p: string) => (/Buy side/.test(p) ? once('market_view')(_s, p) : { thought: 'ask', action: { tool: 'ask_person', args: { question: 'Which side?' } } });
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Read the live price', uses: ['market'] }])], act, judge: [met(['E1'])] });
    const { id } = await t.mc.start('wahab', 'Give me the price'); await until(async () => (await t.mc.get('wahab', id)).question === 'Which side?'); t.mc.say('wahab', id, 'Buy side'); await t.mc.finished(id); const m = await t.mc.get('wahab', id); expect(m.status).toBe('succeeded'); expect(m.asked).toBe(1);
  });
  it('pauses between steps, goes on, and stops at once', async () => {
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Read the live gold price', uses: ['market'] }, { id: 'S2', title: 'Read the price once more', uses: ['market'], after: ['S1'] }])], act: once('market_view'), judge: [met(['E1'])] }, { market_view: { run: async () => { await new Promise((r) => setTimeout(r, 30)); return 'XAUUSD 4120'; } } });
    const { id } = await t.mc.start('wahab', 'Two prices please'); await until(async () => (await t.mc.get('wahab', id)).steps[0]?.status === 'running'); t.mc.pause('wahab', id); await until(async () => (await t.mc.get('wahab', id)).steps[0].status === 'done'); await new Promise((r) => setTimeout(r, 60));
    let m = await t.mc.get('wahab', id); expect([m.status, m.steps[1].status]).toEqual(['paused', 'waiting']); await expect(t.mc.start('wahab', 'Something else')).rejects.toThrow('already on a mission');
    await t.mc.resume('wahab', id); await until(async () => (await t.mc.get('wahab', id)).steps[1].status === 'running'); t.mc.stop('wahab', id); await t.mc.finished(id); m = await t.mc.get('wahab', id); expect([m.status, m.steps[1].status, m.error]).toEqual(['stopped', 'skipped', 'Stopped by you.']);
  });
  it('after a restart keeps finished steps, and never blindly repeats a change that was cut off', async () => {
    const kv = new MemKv(); const at = Date.now(); const saved: Mission = { id: '11111111-1111-4111-8111-111111111111', userId: 'wahab', goal: 'Move my report', status: 'running', requirements: [{ id: 'R1', text: 'The report is in the folder', status: 'open', evidence: [], why: '' }], evidence: [{ id: 'E1', step: 'S1', tool: 'market_view', asked: '{}', text: 'x', at }], log: [], notes: [], question: null, asked: 0, plans: 1, actions: 3, workMs: 1000, answer: null, error: null, files: [], startedAt: at, endedAt: null, replanFor: null,
      steps: [{ id: 'S1', title: 'Look first', uses: ['market'], after: [], status: 'done', result: 'ok [E1]', cites: ['E1'], actions: 1, plan: 1, doing: null }, { id: 'S2', title: 'Move the report', uses: ['files'], after: ['S1'], status: 'running', result: '', cites: [], actions: 0, plan: 1, doing: 'computer_do {"action":"move"}' }] };
    await kv.set(`mission:wahab:${saved.id}`, saved); const t = rig({ plan: [plan([{ id: 'n', title: 'Look whether the report is there', uses: ['market'], after: ['S1'] }])], act: once('market_view'), judge: [met(['E2'])] }, {}, kv);
    expect((await t.mc.get('wahab', saved.id)).status).toBe('interrupted'); await t.mc.resume('wahab', saved.id); await t.mc.finished(saved.id); const m = await t.mc.get('wahab', saved.id);
    expect(m.steps.map((s) => s.status)).toEqual(['done', 'failed', 'done']); expect(m.steps[1].result).toMatch(/may or may not have happened/); expect(t.calls).toEqual(['market_view']); expect(m.actions).toBe(4); expect(m.status).toBe('succeeded'); expect(t.seen.plan[0]).toMatch(/restarted in the middle/);
  });
  it('ends honestly when no workable plan can be made or no model is there', async () => {
    const bad = plan([{ id: 'S1', title: 'Use the owner\'s screen', uses: ['screen'] }]); const t = rig({ plan: [bad, bad, bad], act: once('market_view'), judge: [met(['E1'])] }); const { id } = await t.mc.start('wahab', 'Click something'); await t.mc.finished(id);
    const m = await t.mc.get('wahab', id); expect(m.status).toBe('failed'); expect(m.error).toMatch(/not available now/); expect(t.seen.plan[1]).toMatch(/YOUR LAST PLAN HAD PROBLEMS/); await t.mc.remove('wahab', id); await expect(t.mc.get('wahab', id)).rejects.toThrow('not found');
    const none = new MissionControl({ router: () => null, operator: () => t.op, kv: () => new MemKv(), tools: async () => ({}) }); await expect(none.start('wahab', 'Anything at all')).rejects.toThrow('No AI model');
  });
  it('shows the judge what a saved document contains, so it is not made a second time', async () => {
    const text = `Saved Gold.pdf (40000 bytes, 1 page) to the person's files (id a1). The file contains:\n# Gold\n${'Filler text. '.repeat(60)}Price 4,120.`;
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Make the PDF', uses: ['create'] }])], act: once('make_document'), judge: [met(['E1'])] }, { make_document: { run: () => text } });
    const { id } = await t.mc.start('wahab', 'Make a one-page PDF with the gold price'); await t.mc.finished(id); expect(t.seen.judge[0]).toContain('1 page'); expect(t.seen.judge[0]).toContain('Price 4,120.');
  });
  it('keeps keys and passwords out of the evidence', async () => {
    const t = rig({ plan: [plan([{ id: 'S1', title: 'Read the live gold price', uses: ['market'] }])], act: once('market_view'), judge: [met(['E1'])] }, { market_view: { run: () => `key ${'gsk_'}abcdefghijkl123 and password: hunter2x` } });
    const { id } = await t.mc.start('wahab', 'What is the gold price?'); await t.mc.finished(id); const all = JSON.stringify(await t.mc.get('wahab', id)); expect(all).not.toMatch(/abcdefghijkl123|hunter2x/); expect(hideSecrets('Gold token: rising. Password required')).toBe('Gold token: rising. Password required');
  });
});
