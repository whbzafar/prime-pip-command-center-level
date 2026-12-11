import { describe, it, expect } from 'vitest';
import { MemKv } from './persist.js';
import { KnowledgeBase } from './knowledge.js';
import { SkillVault, userScope } from './skillVault.js';
import { SkillLibrary } from './skillLibrary.js';
import type { Genome } from './genome.js';
import { ImprovementService, classifyFailure, assertOptimizerSafe, mutations } from './improvement.js';

// Intended skill: "largest value". The stored procedure wrongly uses mean (same ports, so an operator swap can fix it).
const buggy: Genome = { id: 'big', version: 1, goal: 'largest', output: 'm', provenance: 'test', permissions: [], nodes: [{ id: 'm', op: 'mean', args: { values: '$in.values' } }] };
const tests = (heldOut = true) => [
  { input: { values: [1, 5, 3] }, expected: 5 }, { input: { values: [10, 2] }, expected: 10 }, { input: { values: [7, 7, 1] }, expected: 7 },
  ...(heldOut ? [{ input: { values: [4, 9, 2, 1] }, expected: 9, heldOut: true }, { input: { values: [100, 3] }, expected: 100, heldOut: true }] : []),
];
async function setup(heldOut = true) {
  const kv = new MemKv(); const vault = new SkillVault(kv); const kb = new KnowledgeBase(kv); const lib = new SkillLibrary();
  lib.add({ id: 'big', name: 'Largest', domain: 'maths', description: 'largest value', objectives: [], inputs: {}, outputs: 'number', preconditions: [], dependencies: [], procedure: buggy, exceptions: [], failureConditions: [], permissions: [], sources: ['t'], tests: tests(heldOut) });
  ['learned', 'practiced'].forEach((s) => lib.transition('big', s as any)); await vault.save(userScope('u1'), lib.get('big')!, 'u1', 'seed');
  return { svc: new ImprovementService(kv, kb, vault), vault, kb };
}

describe('failure analysis', () => {
  it('classifies', () => { expect(classifyFailure('No validated skill found')).toBe('capability-gap'); expect(classifyFailure('x: expected number')).toBe('bad-input'); expect(classifyFailure('cost budget exceeded')).toBe('budget'); expect(classifyFailure('blocked: needs approval')).toBe('safety-block'); expect(classifyFailure('weird')).toBe('unknown'); });
  it('summarises repeated failures and gives advice', async () => {
    const { svc } = await setup(); for (let i = 0; i < 3; i++) await svc.record('u1', { task: 't' + i, ok: false, error: 'No validated skill for task 12', skills: [] }); await svc.record('u1', { task: 'ok', ok: true, skills: ['a'] });
    const a = await svc.analyze('u1'); expect(a.failures).toBe(3); expect(a.byKind['capability-gap']).toBe(3); expect(a.repeated[0].count).toBe(3); expect(a.advice.join(' ')).toMatch(/Teach or study/);
    expect((await svc.analyze('u2')).total).toBe(0);
  });
  it('distills a workflow only after enough repeats', async () => {
    const { svc, kb } = await setup(); for (let i = 0; i < 2; i++) await svc.record('u1', { task: 'size ' + i, ok: true, skills: ['risk', 'lot'] }); expect((await svc.distillWorkflows('u1')).workflows).toEqual([]);
    await svc.record('u1', { task: 'size 3', ok: true, skills: ['risk', 'lot'] }); const w = await svc.distillWorkflows('u1'); expect(w.workflows.length).toBe(1); expect(kb.search('u1', 'risk lot workflow').length).toBeGreaterThan(0);
  });
});

describe('controlled improvement', () => {
  it('proposes a held-out-verified fix, never applies it by itself, then applies on approval and can roll back', async () => {
    const { svc, vault } = await setup(); const r = await svc.propose('u1', userScope('u1'), 'big'); expect(r.proposal).toBeTruthy(); const p = r.proposal!;
    expect(p.change).toMatch(/mean → max/); expect(p.evidence.candidate.heldAcc).toBe(1); expect(p.evidence.baseline.heldAcc).toBe(0); expect(p.status).toBe('pending');
    expect((await vault.load('u1')).get('big')!.procedure.nodes[0].op).toBe('mean'); // untouched until approval
    const done = await svc.approve('u1', p.id, 'owner'); expect(done.applied).toBe(true); expect(done.state).toBe('validated');
    const lib = await vault.load('u1'); expect(lib.get('big')!.procedure.nodes[0].op).toBe('max'); expect(lib.get('big')!.version).toBe(2);
    await expect(svc.approve('u1', p.id, 'owner')).rejects.toThrow(/applied/);
    await vault.rollback(userScope('u1'), 'big', 1, 'owner'); expect((await vault.load('u1')).get('big')!.procedure.nodes[0].op).toBe('mean');
  });
  it('replays stored failures against the new version', async () => {
    const { svc } = await setup(); await svc.record('u1', { task: 'biggest of 3', ok: false, error: 'wrong answer', skills: ['big'], skillId: 'big', input: { values: [1, 8, 2] }, expected: 8 });
    expect((await svc.replay('u1', userScope('u1'), 'big')).nowPassing).toBe(0); const p = (await svc.propose('u1', userScope('u1'), 'big')).proposal!; await svc.approve('u1', p.id, 'owner');
    const r = await svc.replay('u1', userScope('u1'), 'big'); expect(r.replayed).toBe(1); expect(r.nowPassing).toBe(1);
  });
  it('refuses to optimise on thin evidence', async () => { const { svc } = await setup(false); const r = await svc.propose('u1', userScope('u1'), 'big'); expect(r.proposal).toBeUndefined(); expect(r.reason).toMatch(/Not enough evidence/); });
  it('does not propose when nothing is better, and does not touch other users', async () => {
    const { svc, vault } = await setup(); const p = (await svc.propose('u1', userScope('u1'), 'big')).proposal!; await svc.approve('u1', p.id, 'owner');
    expect((await svc.propose('u1', userScope('u1'), 'big')).proposal).toBeUndefined(); await expect(svc.propose('u2', userScope('u2'), 'big')).rejects.toThrow(/not found/); void vault;
  });
  it('a stale proposal cannot be applied', async () => {
    const { svc, vault } = await setup(); const p = (await svc.propose('u1', userScope('u1'), 'big')).proposal!; const lib = await vault.load('u1'); lib.update('big', { ...buggy, version: 5 }, 'manual edit'); await vault.save(userScope('u1'), lib.get('big')!, 'u1', 'edit');
    await expect(svc.approve('u1', p.id, 'owner')).rejects.toThrow(/changed since/);
  });
  it('the safety guard blocks permission widening, side-effect operators and bloat', async () => {
    const { vault } = await setup(); const sk = (await vault.load('u1')).get('big')!;
    expect(assertOptimizerSafe(sk, { ...buggy, nodes: [{ id: 'm', op: 'max', args: { values: '$in.values' } }], permissions: ['trade'] }).join()).toMatch(/new permissions/);
    expect(assertOptimizerSafe(sk, { ...buggy, nodes: [{ id: 'm', op: 'shellExec', args: {} }] }).join()).toMatch(/unknown operator/);
    expect(assertOptimizerSafe(sk, { ...buggy, nodes: [{ id: 'm', op: 'max', args: { values: '$in.values' } }] })).toEqual([]);
    for (const m of mutations(sk.procedure)) expect(m.genome.permissions).toEqual(sk.procedure.permissions);
  });
});
