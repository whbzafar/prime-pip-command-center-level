import { describe, expect, it } from 'vitest';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { FileKv, MemKv, VersionedStore } from './persist';
import { SkillVault, userScope } from './skillVault';
import { SkillLibrary } from './skillLibrary';
import { KnowledgeBase } from './knowledge';
import { PersistentJobStore } from './jobStore';
import { TaskEngine } from './taskEngine';
import type { Genome } from './genome';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aion-'));
const g: Genome = { id: 'm', version: 1, goal: 'mean', output: 'm', provenance: 't', permissions: [], nodes: [{ id: 'm', op: 'mean', args: { values: '$in.values' } }] };
const mkSkill = (id: string, name = 'Mean of numbers') => { const l = new SkillLibrary(); l.add({ id, name, domain: 'maths', description: 'mean average of a list', objectives: [], inputs: {}, outputs: 'number', preconditions: [], dependencies: [], procedure: g, exceptions: [], failureConditions: [], permissions: [], sources: ['t'], tests: [{ input: { values: [2, 4] }, expected: 3 }, { input: { values: [5] }, expected: 5, heldOut: true }] }); ['learned', 'practiced', 'tested'].forEach((s) => l.transition(id, s as any)); l.evaluate(id); l.transition(id, 'validated'); return l.get(id)!; };

describe('FileKv / VersionedStore', () => {
  it('persists across instances, ignores corrupt files, keeps history and rolls back', async () => {
    const dir = tmp(); const a = new FileKv(dir); await a.set('x/1', { n: 1 });
    fs.writeFileSync(path.join(dir, 'broken.json'), '{not json');
    const b = new FileKv(dir); expect(await b.get('x/1')).toEqual({ n: 1 }); expect((await b.list('x/')).length).toBe(1);
    const vs = new VersionedStore<{ t: string }>(b, 'ns');
    await vs.put('r', { t: 'one' }, { by: 'u', reason: 'c' }); await vs.put('r', { t: 'two' }, { by: 'u', reason: 'e' });
    expect((await vs.get('r'))!.value.t).toBe('two'); expect((await vs.history('r')).map((h) => h.version)).toEqual([1, 2]);
    await vs.rollback('r', 1, 'admin'); const head = (await vs.get('r'))!; expect(head.value.t).toBe('one'); expect(head.version).toBe(3); expect(head.meta.reason).toMatch(/rollback/);
  });
});

describe('SkillVault', () => {
  it('skills survive a restart, keep validation state, and are isolated per user', async () => {
    const dir = tmp(); const v1 = new SkillVault(new FileKv(dir));
    await v1.save('g', mkSkill('global-mean'), 'admin', 'validated', 'unit-test');
    await v1.save(userScope('alice'), mkSkill('alice-skill', 'Alice private'), 'alice', 'taught');
    const v2 = new SkillVault(new FileKv(dir)); // simulated restart
    const alice = await v2.load('alice'); const bob = await v2.load('bob');
    expect(alice.list().map((s) => s.id).sort()).toEqual(['alice-skill', 'global-mean']);
    expect(bob.list().map((s) => s.id)).toEqual(['global-mean']);
    expect(alice.get('global-mean')!.state).toBe('validated'); expect(alice.execute('global-mean', { values: [1, 2, 3] }).value).toBe(2);
    expect((await v2.history('g', 'global-mean'))[0].meta.reason).toBe('validated');
  });
});

describe('KnowledgeBase hybrid retrieval', () => {
  const prov = (source = 'chat') => ({ source, by: 'u', at: Date.now() });
  it('persists, retrieves by keyword and by fuzzy match, isolates users, packs context', async () => {
    const dir = tmp(); const kb = new KnowledgeBase(new FileKv(dir));
    await kb.put({ userId: 'a', layer: 'semantic', key: 'SBT model 3', text: 'SBT 3 forms after a liquidity sweep and a break of structure on the 5 minute chart', confidence: 'stated', provenance: prov('lesson 1') });
    await kb.put({ userId: 'a', layer: 'semantic', key: 'risk', text: 'Never risk more than one percent of the account per trade', confidence: 'verified', provenance: prov('lesson 2') });
    await kb.put({ userId: 'a', layer: 'failure', key: 'bad entry', text: 'Entering before the break of structure candle closed caused three losses', confidence: 'stated', provenance: prov('review') });
    await kb.put({ userId: 'b', layer: 'semantic', key: 'secret', text: 'bob private note about liquidity sweep', confidence: 'stated', provenance: prov() });
    const kb2 = new KnowledgeBase(new FileKv(dir)); expect(await kb2.hydrate()).toBe(4);
    expect(kb2.search('a', 'liquidity sweep')[0].item.key).toBe('SBT model 3');
    expect(kb2.search('a', 'liquidty swep')[0].item.key).toBe('SBT model 3'); // typo still finds it (trigram vectors)
    expect(kb2.search('a', 'liquidity sweep').every((r) => r.item.userId === 'a')).toBe(true);
    const ctx = kb2.selectContext('a', 'break of structure entry', 60); expect(ctx.items.length).toBeGreaterThan(0); expect(ctx.tokens).toBeLessThanOrEqual(60); expect(ctx.items[0].source).toBeTruthy();
    const dup = await kb2.put({ userId: 'a', layer: 'semantic', key: 'risk', text: 'Risk at most two percent per trade', confidence: 'stated', provenance: prov('lesson 3') });
    expect(dup.contradicts?.text).toMatch(/one percent/); expect((await kb2.history(dup.item.id)).length).toBe(2);
    expect(await kb2.forget('b', dup.item.id)).toBe(false); expect(await kb2.forget('a', dup.item.id)).toBe(true);
  });
});

describe('PersistentJobStore recovery', () => {
  it('resumes an interrupted job after a restart without re-running finished steps', async () => {
    const dir = tmp(); const calls: string[] = []; let crash = true;
    const mkEngine = (store: PersistentJobStore) => { const e = new TaskEngine(store, async () => {}); e.registerKind('a', () => { calls.push('a'); return 1; }); e.registerKind('b', () => { calls.push('b'); if (crash) throw new Error('process killed'); return 2; }); e.registerKind('c', (_i, r) => { calls.push('c'); return (r.a as number) + (r.b as number); }); return e; };
    const s1 = new PersistentJobStore(new FileKv(dir)); const e1 = mkEngine(s1);
    const job = e1.create('j', [{ id: 'a', kind: 'a' }, { id: 'b', kind: 'b', dependsOn: ['a'], maxRetries: 0 }, { id: 'c', kind: 'c', dependsOn: ['a', 'b'] }]);
    expect((await e1.run(job.id)).status).toBe('failed'); await s1.flush();
    // restart: new store + engine; the failed step is retried after we "fix" the cause, and 'a' is not repeated
    crash = false; const s2 = new PersistentJobStore(new FileKv(dir)); await s2.hydrate(); const e2 = mkEngine(s2);
    const j = s2.load(job.id)!; j.status = 'running'; j.attempts.b = 0; s2.save(j); // simulates the process dying mid-run
    expect(s2.interrupted()).toEqual([job.id]);
    const out = await s2.recover(e2); await s2.flush();
    expect(out[0]).toMatch(/done/); expect(s2.load(job.id)!.results.c).toBe(3); expect(calls.filter((x) => x === 'a')).toHaveLength(1);
    const s3 = new PersistentJobStore(new FileKv(dir)); await s3.hydrate(); expect(s3.load(job.id)!.status).toBe('done');
  });
});
