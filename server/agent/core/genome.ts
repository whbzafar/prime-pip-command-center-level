import { evaluate } from './expr.js';
import { scanRule } from '../scan.js';
import { validateRule } from '../rule.js';

/**
 * Dynamic Cognitive Genome (EXPERIMENTAL): a task is solved by a versioned graph of typed operators.
 * Candidate graphs are compared on identical cases using success, step cost and time.
 */
export type PortType = 'number' | 'string' | 'boolean' | 'array' | 'object' | 'any';
export interface Operator { name: string; inputs: Record<string, PortType>; output: PortType; cost: number; run: (a: any) => unknown }
const arr = (x: unknown): number[] => { if (!Array.isArray(x) || x.some((v) => typeof v !== 'number' || !Number.isFinite(v))) throw new Error('expected number array'); return x as number[]; };

export const OPERATORS: Record<string, Operator> = {
  const: { name: 'const', inputs: { value: 'any' }, output: 'any', cost: 1, run: (a) => a.value },
  calc: { name: 'calc', inputs: { expr: 'string', vars: 'object' }, output: 'number', cost: 2, run: (a) => evaluate(a.expr, a.vars || {}) },
  sum: { name: 'sum', inputs: { values: 'array' }, output: 'number', cost: 1, run: (a) => arr(a.values).reduce((s, v) => s + v, 0) },
  mean: { name: 'mean', inputs: { values: 'array' }, output: 'number', cost: 1, run: (a) => { const v = arr(a.values); if (!v.length) throw new Error('empty'); return v.reduce((s, x) => s + x, 0) / v.length; } },
  max: { name: 'max', inputs: { values: 'array' }, output: 'number', cost: 1, run: (a) => Math.max(...arr(a.values)) },
  min: { name: 'min', inputs: { values: 'array' }, output: 'number', cost: 1, run: (a) => Math.min(...arr(a.values)) },
  count: { name: 'count', inputs: { values: 'array' }, output: 'number', cost: 1, run: (a) => { if (!Array.isArray(a.values)) throw new Error('expected array'); return a.values.length; } },
  filterGt: { name: 'filterGt', inputs: { values: 'array', limit: 'number' }, output: 'array', cost: 1, run: (a) => arr(a.values).filter((v) => v > a.limit) },
  sort: { name: 'sort', inputs: { values: 'array' }, output: 'array', cost: 2, run: (a) => [...arr(a.values)].sort((x, y) => x - y) },
  compare: { name: 'compare', inputs: { a: 'number', b: 'number', op: 'string' }, output: 'boolean', cost: 1, run: (x) => ({ '>': x.a > x.b, '<': x.a < x.b, '>=': x.a >= x.b, '<=': x.a <= x.b, '==': x.a === x.b } as Record<string, boolean>)[x.op] ?? (() => { throw new Error('bad op'); })() },
  ifElse: { name: 'ifElse', inputs: { cond: 'boolean', then: 'any', else: 'any' }, output: 'any', cost: 1, run: (a) => (a.cond ? a.then : a.else) },
  /** Evaluates a taught trading rule on a closed bar (uses only bars up to `index`, so it cannot look ahead). */
  ruleSignal: { name: 'ruleSignal', inputs: { rule: 'object', bars: 'array', index: 'number' }, output: 'boolean', cost: 5, run: (a) => { const v = validateRule(a.rule); if (!('rule' in v)) throw new Error('invalid rule'); if (!Number.isInteger(a.index) || a.index < 0 || a.index >= a.bars.length) throw new Error('index out of range'); return scanRule(v.rule, a.bars.slice(0, a.index + 1), a.index).ready; } },
  pick: { name: 'pick', inputs: { obj: 'object', key: 'string' }, output: 'any', cost: 1, run: (a) => a.obj?.[a.key] },
};

/** An argument is a literal, "$in.name" (graph input) or "@nodeId" (another node's output). */
export interface GenomeNode { id: string; op: string; args: Record<string, unknown>; budget?: number }
export interface Genome { id: string; version: number; goal: string; nodes: GenomeNode[]; output: string; provenance: string; permissions: string[] }
export interface RunResult { ok: boolean; value?: unknown; error?: string; steps: number; cost: number; ms: number; trace: Array<{ node: string; op: string }> }

const refOf = (v: unknown): { kind: 'in' | 'node'; name: string } | null => typeof v === 'string' ? (v.startsWith('$in.') ? { kind: 'in', name: v.slice(4) } : v.startsWith('@') ? { kind: 'node', name: v.slice(1) } : null) : null;

/** All references inside an argument value, including nested objects and arrays. */
function refsIn(v: unknown): Array<{ kind: 'in' | 'node'; name: string }> {
  const r = refOf(v); if (r) return [r];
  if (Array.isArray(v)) return v.flatMap(refsIn);
  if (v && typeof v === 'object') return Object.values(v).flatMap(refsIn);
  return [];
}
/** Structural checks: known operators, no cycles, references resolve, declared ports present. */
export function checkGenome(g: Genome): string[] {
  const errs: string[] = []; const ids = new Set<string>();
  for (const n of g.nodes) { if (ids.has(n.id)) errs.push(`duplicate node ${n.id}`); ids.add(n.id); if (!OPERATORS[n.op]) errs.push(`unknown operator ${n.op}`); }
  for (const n of g.nodes) {
    const op = OPERATORS[n.op]; if (!op) continue;
    for (const port of Object.keys(op.inputs)) if (!(port in n.args)) errs.push(`${n.id}: missing input "${port}"`);
    for (const r of refsIn(n.args)) if (r.kind === 'node' && !ids.has(r.name)) errs.push(`${n.id}: unknown reference @${r.name}`);
  }
  if (!ids.has(g.output)) errs.push(`output node ${g.output} missing`);
  if (!errs.length) { try { order(g); } catch (e: any) { errs.push(e.message); } }
  return errs;
}
function order(g: Genome): GenomeNode[] {
  const byId = new Map(g.nodes.map((n) => [n.id, n])); const seen = new Set<string>(), stack = new Set<string>(); const out: GenomeNode[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return; if (stack.has(id)) throw new Error(`cycle at ${id}`); stack.add(id);
    const n = byId.get(id)!; for (const r of refsIn(n.args)) if (r.kind === 'node') visit(r.name);
    stack.delete(id); seen.add(id); out.push(n);
  };
  g.nodes.forEach((n) => visit(n.id)); return out;
}
const typeOk = (t: PortType, v: unknown) => t === 'any' || (t === 'array' ? Array.isArray(v) : t === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : typeof v === t);

export function runGenome(g: Genome, input: Record<string, unknown>, limits = { maxCost: 200, maxMs: 2000 }): RunResult {
  const t0 = Date.now(); const trace: RunResult['trace'] = []; let cost = 0;
  const bad = checkGenome(g); if (bad.length) return { ok: false, error: bad[0], steps: 0, cost: 0, ms: 0, trace };
  const vals = new Map<string, unknown>();
  try {
    for (const n of order(g)) {
      const op = OPERATORS[n.op]; const args: Record<string, unknown> = {};
      const resolve = (v: unknown): unknown => { const r = refOf(v); if (r) return r.kind === 'in' ? input[r.name] : vals.get(r.name); if (Array.isArray(v)) return v.map(resolve); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)])); return v; };
      for (const [k, v] of Object.entries(n.args)) args[k] = resolve(v);
      for (const [port, t] of Object.entries(op.inputs)) if (!typeOk(t, args[port])) throw new Error(`${n.id}.${port}: expected ${t}`);
      cost += op.cost; if (cost > limits.maxCost) throw new Error('cost budget exceeded');
      if (Date.now() - t0 > limits.maxMs) throw new Error('time budget exceeded');
      vals.set(n.id, op.run(args)); trace.push({ node: n.id, op: n.op });
    }
    return { ok: true, value: vals.get(g.output), steps: trace.length, cost, ms: Date.now() - t0, trace };
  } catch (e: any) { return { ok: false, error: String(e?.message || e), steps: trace.length, cost, ms: Date.now() - t0, trace }; }
}

export interface Case { input: Record<string, unknown>; expected: unknown }
export interface Score { id: string; accuracy: number; avgCost: number; avgMs: number; robust: number; failures: string[] }
const same = (a: unknown, b: unknown) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);

/** Compare candidates on identical cases. `robust` = fraction of cases that ran without any error (even when wrong). */
export function compareGenomes(cands: Genome[], cases: Case[]): Score[] {
  return cands.map((g) => {
    let ok = 0, ran = 0, cost = 0, ms = 0; const failures: string[] = [];
    for (const c of cases) { const r = runGenome(g, c.input); cost += r.cost; ms += r.ms; if (r.ok) { ran++; if (same(r.value, c.expected)) ok++; else failures.push('wrong answer'); } else failures.push(r.error || 'error'); }
    const n = Math.max(1, cases.length);
    return { id: `${g.id}@v${g.version}`, accuracy: ok / n, avgCost: cost / n, avgMs: ms / n, robust: ran / n, failures: [...new Set(failures)].slice(0, 5) };
  }).sort((a, b) => b.accuracy - a.accuracy || a.avgCost - b.avgCost);
}

/** Architecture library: keeps only configurations that were validated on held-out cases. */
export class GenomeLibrary {
  private items = new Map<string, { genome: Genome; score: Score }>();
  retain(g: Genome, trainCases: Case[], heldOut: Case[], minAccuracy = 1): boolean {
    if (!heldOut.length) return false;
    const [train] = compareGenomes([g], trainCases); const [held] = compareGenomes([g], heldOut);
    if (train.accuracy < minAccuracy || held.accuracy < minAccuracy) return false;
    this.items.set(g.id, { genome: g, score: held }); return true;
  }
  get(id: string) { return this.items.get(id); }
  list() { return [...this.items.values()].map((x) => ({ id: x.genome.id, goal: x.genome.goal, version: x.genome.version, score: x.score })); }
}
