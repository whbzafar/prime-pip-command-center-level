import crypto from 'crypto';
import { VersionedStore, type Kv } from './persist.js';
import type { KnowledgeBase } from './knowledge.js';
import { SkillVault, userScope, type Scope } from './skillVault.js';
import { OPERATORS, checkGenome, compareGenomes, runGenome, type Genome, type GenomeNode, type Case } from './genome.js';
import type { Skill } from './skillLibrary.js';

/**
 * CONTROLLED IMPROVEMENT — experience replay, failure analysis, reusable workflows, and a skill optimiser that can only PROPOSE.
 *
 * Safety contract (enforced in code, tested):
 *  - The optimiser edits only a skill's procedure graph. It cannot touch security policy, permissions, test cases, evaluation,
 *    spending limits or approvals: `assertOptimizerSafe` rejects any candidate whose permissions or declared operators widen.
 *  - A candidate is judged on cases it never saw while being generated (held-out). It must not be worse anywhere and must be
 *    strictly better on held-out accuracy, or equally accurate and meaningfully cheaper. Thin evidence = no proposal.
 *  - Nothing is promoted automatically. `approve` is a separate, human-triggered call; it re-runs the check, keeps the old
 *    version in history, and the vault can roll back.
 */
export type FailureKind = 'capability-gap' | 'bad-input' | 'budget' | 'logic-error' | 'external' | 'safety-block' | 'unknown';
export function classifyFailure(msg: string): FailureKind {
  const m = msg.toLowerCase();
  if (/no (validated )?skill|capability gap|not able to|unsupported|unknown operator/.test(m)) return 'capability-gap';
  if (/missing input|expected (number|string|array|object|boolean)|invalid|cannot read|not enough|could not read/.test(m)) return 'bad-input';
  if (/budget|timed? ?out|too many|rate limit/.test(m)) return 'budget';
  if (/blocked|approval|permission|denied|injection|not allowed/.test(m)) return 'safety-block';
  if (/no ai model|connection|econn|fetch failed|unavailable|5\d\d\b/.test(m)) return 'external';
  if (/wrong answer|mismatch|assert|division|nan|infinity/.test(m)) return 'logic-error';
  return 'unknown';
}

export interface Experience { id: string; userId: string; at: number; task: string; ok: boolean; error?: string; kind?: FailureKind; skills: string[]; skillId?: string; input?: Record<string, unknown>; expected?: unknown }
export interface Proposal { id: string; userId: string; scope: Scope; skillId: string; baseVersion: number; candidate: Genome; change: string; evidence: { baseline: Evidence; candidate: Evidence; trainCases: number; heldOutCases: number }; status: 'pending' | 'approved' | 'rejected' | 'applied' | 'stale'; createdAt: number }
interface Evidence { trainAcc: number; heldAcc: number; avgCost: number; robust: number }

export function assertOptimizerSafe(base: Skill, cand: Genome): string[] {
  const errs = checkGenome(cand);
  const extra = cand.permissions.filter((p) => !base.procedure.permissions.includes(p)); if (extra.length) errs.push(`candidate asks for new permissions: ${extra.join(', ')}`);
  if (JSON.stringify(cand.nodes).length > JSON.stringify(base.procedure.nodes).length * 2 + 400) errs.push('candidate is much larger than the original');
  const baseOps = new Set(base.procedure.nodes.map((n) => n.op)); const sw = cand.nodes.filter((n) => !baseOps.has(n.op) && /^(shell|http|fetch|write|delete|trade|order|pay)/i.test(n.op)); if (sw.length) errs.push('candidate introduces side-effect operators');
  return errs;
}

/* ── candidate generation: small, auditable edits ── */
const NUM = /(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])/g;
export function mutations(g: Genome, max = 24): Array<{ genome: Genome; change: string }> {
  const out: Array<{ genome: Genome; change: string }> = []; const clone = () => JSON.parse(JSON.stringify(g)) as Genome; const push = (genome: Genome, change: string) => { if (out.length < max) out.push({ genome: { ...genome, version: g.version + 1, provenance: `optimizer: ${change}` }, change }); };
  g.nodes.forEach((n, ni) => {
    for (const [k, v] of Object.entries(n.args)) {
      if (typeof v === 'number') for (const f of [0.9, 1.1, 1]) { const c = clone(); const nv = f === 1 ? (v as number) + 1 : +((v as number) * f).toFixed(6); if (nv === v) continue; (c.nodes[ni].args as any)[k] = nv; push(c, `${n.id}.${k}: ${v} → ${nv}`); }
      if (typeof v === 'string' && k === 'expr') { let idx = 0; for (const m of v.matchAll(NUM)) { const num = +m[1]; for (const nv of [num * 0.9, num * 1.1]) { const c = clone(); const s = String(v); const rep = s.slice(0, m.index!) + String(+nv.toFixed(6)) + s.slice(m.index! + m[0].length); (c.nodes[ni].args as any)[k] = rep; push(c, `${n.id}.expr constant ${num} → ${+nv.toFixed(6)}`); } if (++idx >= 3) break; } }
    }
    const op = OPERATORS[n.op]; if (op) for (const alt of Object.values(OPERATORS)) { if (alt.name === n.op || alt.output !== op.output) continue; const a = Object.keys(alt.inputs).sort().join(), b = Object.keys(op.inputs).sort().join(); if (a !== b || /^(const|calc|ruleSignal)$/.test(alt.name)) continue; const c = clone(); c.nodes[ni].op = alt.name; push(c, `${n.id}: operator ${n.op} → ${alt.name}`); }
  });
  const used = new Set<string>(); const text = JSON.stringify(g.nodes); for (const n of g.nodes) if (n.id === g.output || text.includes(`@${n.id}`)) used.add(n.id);
  const dead = g.nodes.filter((n) => !used.has(n.id)); if (dead.length) { const c = clone(); c.nodes = c.nodes.filter((n: GenomeNode) => used.has(n.id)); push(c, `removed unused node(s): ${dead.map((d) => d.id).join(', ')}`); }
  return out;
}

const evidence = (g: Genome, train: Case[], held: Case[]): Evidence => { const t = compareGenomes([g], train)[0], h = held.length ? compareGenomes([g], held)[0] : { accuracy: 0, avgCost: 0, robust: 0 }; const all = compareGenomes([g], [...train, ...held])[0]; return { trainAcc: t.accuracy, heldAcc: h.accuracy, avgCost: all.avgCost, robust: all.robust }; };

export class ImprovementService {
  private exp: VersionedStore<Experience>; private props: VersionedStore<Proposal>;
  constructor(kv: Kv, private kb: KnowledgeBase, private vault: SkillVault) { this.exp = new VersionedStore<Experience>(kv, 'experience'); this.props = new VersionedStore<Proposal>(kv, 'proposal'); }
  async record(userId: string, e: Omit<Experience, 'id' | 'userId' | 'at' | 'kind'>): Promise<Experience> {
    const rec: Experience = { ...e, id: `${crypto.randomBytes(5).toString('hex')}`, userId, at: Date.now(), task: e.task.slice(0, 300), error: e.error?.slice(0, 300), kind: e.ok ? undefined : classifyFailure(e.error || ''), input: e.input && JSON.stringify(e.input).length < 4000 ? e.input : undefined };
    await this.exp.put(rec.id, rec, { by: userId, reason: e.ok ? 'success' : 'failure' }); return rec;
  }
  private async mine(userId: string) { return (await this.exp.all()).map((x) => x.rec.value).filter((x) => x.userId === userId).sort((a, b) => a.at - b.at); }
  async analyze(userId: string) {
    const all = await this.mine(userId); const fails = all.filter((x) => !x.ok); const by: Record<string, number> = {}; for (const f of fails) by[f.kind || 'unknown'] = (by[f.kind || 'unknown'] || 0) + 1;
    const rep = new Map<string, number>(); for (const f of fails) { const k = `${f.kind}: ${(f.error || '').replace(/\d+/g, '#').slice(0, 80)}`; rep.set(k, (rep.get(k) || 0) + 1); }
    const advice: string[] = []; if ((by['capability-gap'] || 0) >= 2) advice.push('Several tasks needed a skill that does not exist yet. Teach or study one in the Teaching/Course Studio.'); if ((by['bad-input'] || 0) >= 2) advice.push('Inputs often arrive in the wrong shape. Tighten the skill\'s input description or add a clarifying question.'); if ((by['budget'] || 0) >= 2) advice.push('Budgets or rate limits are being hit. Reduce plan size or increase limits deliberately.');
    return { total: all.length, successes: all.length - fails.length, failures: fails.length, byKind: by, repeated: [...rep.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ pattern: k, count: n })), advice };
  }
  /** Re-runs stored failing cases against the CURRENT version of a skill. */
  async replay(userId: string, scope: Scope, skillId: string) {
    const lib = await this.vault.load(scope === 'g' ? undefined : userId); const sk = lib.get(skillId); if (!sk) throw new Error('Skill not found.');
    const cases = (await this.mine(userId)).filter((x) => !x.ok && x.skillId === skillId && x.input && x.expected !== undefined);
    const results = cases.map((c) => { const r = runGenome(sk.procedure, c.input!); const ok = r.ok && JSON.stringify(r.value) === JSON.stringify(c.expected); return { id: c.id, task: c.task, nowPasses: ok }; });
    return { skill: sk.name, version: sk.version, replayed: results.length, nowPassing: results.filter((r) => r.nowPasses).length, results };
  }
  /** Turns repeated successes with the same skill sequence into one reusable workflow note. */
  async distillWorkflows(userId: string, minRuns = 3) {
    const groups = new Map<string, Experience[]>(); for (const e of (await this.mine(userId)).filter((x) => x.ok && x.skills.length)) { const k = e.skills.join(' → '); (groups.get(k) || groups.set(k, []).get(k)!).push(e); }
    const made: string[] = []; for (const [seq, list] of groups) if (list.length >= minRuns) { const r = await this.kb.put({ userId, layer: 'procedural', key: `workflow: ${seq}`.slice(0, 120), text: `Worked ${list.length} times in a row. Typical tasks: ${list.slice(-3).map((x) => x.task).join(' | ')}`, confidence: 'verified', tags: ['workflow', 'distilled'], provenance: { source: 'experience-replay', by: 'optimizer', at: Date.now() } }); made.push(r.item.key); }
    return { workflows: made };
  }
  /** Looks for a better procedure for one skill. Returns a PENDING proposal or the reason none was made. */
  async propose(userId: string, scope: Scope, skillId: string): Promise<{ proposal?: Proposal; reason: string }> {
    const lib = await this.vault.load(scope === 'g' ? undefined : userId); const sk = lib.get(skillId); if (!sk) throw new Error('Skill not found.');
    const train = sk.tests.filter((t) => !t.heldOut), held = sk.tests.filter((t) => t.heldOut);
    if (held.length < 2 || train.length < 2) return { reason: `Not enough evidence: need at least 2 training and 2 held-out cases (have ${train.length} and ${held.length}). Nothing was changed.` };
    const base = evidence(sk.procedure, train, held); let best: { g: Genome; change: string; ev: Evidence } | null = null; let rejected = 0;
    for (const m of mutations(sk.procedure)) {
      if (assertOptimizerSafe(sk, m.genome).length) { rejected++; continue; }
      const t = compareGenomes([m.genome], train)[0]; if (t.accuracy < base.trainAcc || t.robust < base.robust) continue; // generated against training only
      const ev = evidence(m.genome, train, held); const better = ev.heldAcc > base.heldAcc || (ev.heldAcc === base.heldAcc && ev.trainAcc >= base.trainAcc && base.avgCost > 0 && ev.avgCost <= base.avgCost * 0.85);
      if (ev.heldAcc >= base.heldAcc && ev.robust >= base.robust && better && (!best || ev.heldAcc > best.ev.heldAcc || (ev.heldAcc === best.ev.heldAcc && ev.avgCost < best.ev.avgCost))) best = { g: m.genome, change: m.change, ev };
    }
    if (!best) return { reason: `No candidate beat the current version on held-out cases (${rejected} blocked by safety rules). The skill was left as it is.` };
    const p: Proposal = { id: crypto.randomBytes(6).toString('hex'), userId, scope, skillId, baseVersion: sk.version, candidate: best.g, change: best.change, evidence: { baseline: base, candidate: best.ev, trainCases: train.length, heldOutCases: held.length }, status: 'pending', createdAt: Date.now() };
    await this.props.put(p.id, p, { by: 'optimizer', reason: 'proposed' }); return { proposal: p, reason: 'Proposal ready for human approval.' };
  }
  async proposals(userId: string) { return (await this.props.all()).map((x) => x.rec.value).filter((p) => p.userId === userId).sort((a, b) => b.createdAt - a.createdAt); }
  async reject(userId: string, id: string) { const p = (await this.props.get(id))?.value; if (!p || p.userId !== userId) throw new Error('Proposal not found.'); p.status = 'rejected'; await this.props.put(id, p, { by: userId, reason: 'rejected' }); return p; }
  /** Human-triggered. Re-checks everything against the live skill, applies as a new version, rolls back if validation fails. */
  async approve(userId: string, id: string, approver: string) {
    const p = (await this.props.get(id))?.value; if (!p || p.userId !== userId) throw new Error('Proposal not found.'); if (p.status !== 'pending') throw new Error(`Proposal is ${p.status}.`);
    const lib = await this.vault.load(p.scope === 'g' ? undefined : userId); const sk = lib.get(p.skillId); if (!sk) throw new Error('Skill not found.');
    if (sk.version !== p.baseVersion) { p.status = 'stale'; await this.props.put(id, p, { by: approver, reason: 'stale' }); throw new Error('The skill changed since this was proposed. Ask for a fresh proposal.'); }
    const errs = assertOptimizerSafe(sk, p.candidate); if (errs.length) throw new Error('Safety check failed: ' + errs.join('; '));
    const before = JSON.parse(JSON.stringify(sk)) as Skill; lib.update(sk.id, p.candidate, `optimizer: ${p.change} (approved by ${approver})`); lib.transition(sk.id, 'tested'); const ev = lib.evaluate(sk.id)!;
    if (!(ev.accuracy === 1 && ev.heldOutAccuracy === 1)) { if (before.lastEvaluation && before.lastEvaluation.accuracy < 1) { /* base was already imperfect; fall through to compare */ }
      const baseEv = compareGenomes([before.procedure], before.tests)[0].accuracy; if (ev.accuracy < baseEv) throw new Error('Re-check on the live tests did not hold up; nothing was changed.'); }
    else lib.transition(sk.id, 'validated');
    await this.vault.save(p.scope, lib.get(sk.id)!, approver, `optimizer: ${p.change}`, `proposal:${id}`); p.status = 'applied'; await this.props.put(id, p, { by: approver, reason: 'applied' });
    return { applied: true, skill: sk.name, version: lib.get(sk.id)!.version, state: lib.get(sk.id)!.state, rollback: `POST /api/agent/core/skills/${sk.id}/rollback` };
  }
}
export { userScope };
