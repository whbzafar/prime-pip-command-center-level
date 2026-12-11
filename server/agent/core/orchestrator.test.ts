import { describe, expect, it } from 'vitest';
import { orchestrate, extractInputs } from './orchestrator';
import { SkillLibrary } from './skillLibrary';
import { KnowledgeBase } from './knowledge';
import { MemKv } from './persist';
import { ModelRouter } from './modelRouter';
import type { Genome } from './genome';

const calc = (id: string, expr: string, ins: string[]): Genome => ({ id, version: 1, goal: id, output: 'r', provenance: 't', permissions: [], nodes: [{ id: 'r', op: 'calc', args: { expr, vars: Object.fromEntries(ins.map((n) => [n, `$in.${n}`])) } }] });
function lib() {
  const l = new SkillLibrary();
  const add = (id: string, name: string, desc: string, inputs: Record<string, string>, g: Genome, tests: any[]) => { l.add({ id, name, domain: 'risk', description: desc, objectives: [], inputs, outputs: 'number', preconditions: [], dependencies: [], procedure: g, exceptions: [], failureConditions: [], permissions: [], sources: ['t'], tests }); ['learned', 'practiced', 'tested'].forEach((s) => l.transition(id, s as any)); l.evaluate(id); l.transition(id, 'validated'); };
  add('risk-amount', 'Risk amount', 'risk amount in dollars from balance and risk percent', { balance: 'number', pct: 'number' }, { ...calc('ra', 'balance * pct / 100', ['balance', 'pct']), nodes: [{ id: 'r', op: 'calc', args: { expr: 'balance * pct / 100', vars: { balance: '$in.balance', pct: '$in.pct' } } }] }, [{ input: { balance: 1000, pct: 1 }, expected: 10 }, { input: { balance: 500, pct: 2 }, expected: 10, heldOut: true }]);
  add('lot-size', 'Lot size', 'lot size from risk amount and stop distance in dollars per lot', { risk: 'number', stop: 'number' }, { ...calc('ls', 'risk / stop', ['risk', 'stop']), nodes: [{ id: 'r', op: 'calc', args: { expr: 'risk / stop', vars: { risk: '$in.risk', stop: '$in.stop' } } }] }, [{ input: { risk: 10, stop: 5 }, expected: 2 }, { input: { risk: 30, stop: 6 }, expected: 5, heldOut: true }]);
  return l;
}
const kb = () => new KnowledgeBase(new MemKv());

describe('extractInputs', () => {
  it('reads named and bare numbers and lists', () => {
    const l = lib(); const s = l.get('risk-amount')!;
    expect(extractInputs(s, 'risk amount for balance=2500 pct: 2').found).toEqual({ balance: 2500, pct: 2 });
    expect(extractInputs(s, 'balance 1000 risk 1').missing.length).toBeLessThanOrEqual(2);
    expect(extractInputs(s, 'no numbers here').missing).toEqual(['balance', 'pct']);
  });
});

describe('orchestrator', () => {
  it('runs a validated skill, records the episode and preserves the workflow, then reuses it', async () => {
    const l = lib(); const k = kb();
    const o = await orchestrate({ skills: l, kb: k, userId: 'a' }, 'risk amount in dollars balance=2000 pct=1.5');
    expect(o.status).toBe('answered'); expect(o.result).toBe(30);
    expect(k.search('a', 'risk amount', { layer: 'procedural' }).length).toBe(1); expect(k.search('a', 'solved risk amount', { layer: 'episodic' }).length).toBe(1);
    const again = await orchestrate({ skills: l, kb: k, userId: 'a' }, 'risk amount in dollars balance=1000 pct=2');
    expect(again.result).toBe(20); expect(again.reusedWorkflow).toBeTruthy();
  });
  it('chains two skills through a model-written plan, validating the plan', async () => {
    const l = lib(); const router = new ModelRouter();
    router.register({ id: 'stub', provider: 'test', tier: 2, local: true, contextTokens: 8000, vision: false, json: true, costPer1kUsd: 0, complete: async () => JSON.stringify({ steps: [{ skillId: 'risk-amount' }, { skillId: 'lot-size', feedAs: 'risk' }, { skillId: 'invented-skill' }] }) });
    const o = await orchestrate({ skills: l, kb: kb(), router, userId: 'a' }, 'lot size and risk amount in dollars balance=1000 pct=1 stop=5');
    expect(o.status).toBe('answered'); expect(o.plan.map((p) => p.skillId)).toEqual(['risk-amount', 'lot-size']); expect(o.result).toBe(2);
  });
  it('asks for missing inputs instead of guessing', async () => {
    const o = await orchestrate({ skills: lib(), kb: kb(), userId: 'a' }, 'risk amount in dollars');
    expect(o.status).toBe('needs_input'); expect(o.needs!.map((n) => n.input).sort()).toEqual(['balance', 'pct']);
  });
  it('recognises a capability gap, offers acquisition routes and records it as failure memory', async () => {
    const k = kb(); const o = await orchestrate({ skills: lib(), kb: k, userId: 'a' }, 'detect a double bottom on the chart');
    expect(o.status).toBe('capability_gap'); expect(o.gap!.acquire.map((a) => a.via)).toContain('teaching_studio');
    expect(k.search('a', 'double bottom', { layer: 'failure' }).length).toBe(1);
  });
  it('reports failures honestly and repairs with an alternative skill when one fits', async () => {
    const l = lib(); const k = kb();
    const o = await orchestrate({ skills: l, kb: k, userId: 'a' }, 'lot size risk=10 stop=0');
    expect(o.status).toBe('failed'); expect(o.note).toMatch(/failed/);
    expect(k.search('a', 'lot-size failed', { layer: 'failure' }).length).toBe(1);
  });
  it('never uses another user knowledge', async () => {
    const k = kb(); await orchestrate({ skills: lib(), kb: k, userId: 'a' }, 'risk amount in dollars balance=1000 pct=1');
    const o = await orchestrate({ skills: lib(), kb: k, userId: 'b' }, 'risk amount in dollars balance=1000 pct=1');
    expect(o.reusedWorkflow).toBeUndefined();
  });
});
