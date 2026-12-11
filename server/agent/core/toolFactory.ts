import { Worker } from 'worker_threads';
import { VersionedStore, type Kv } from './persist.js';
import { validate, type Schema } from './schema.js';
import { scanInjection } from './guard.js';

/**
 * TOOL FACTORY — builds small PURE JavaScript tools on demand and runs them only inside a restricted sandbox.
 * Sandbox = worker thread (no env, memory-capped, killed on timeout) + a vm context with no require/process/fetch/fs/timers.
 * This is defence in depth, not a proof of isolation: that is why only pure functions are accepted (no permissions, no
 * dependencies, no side effects) and why a human must approve a tool before it is marked production.
 * Generated tools cannot widen their own privileges: anything beyond "pure" is rejected here, not negotiated.
 */
export type ToolState = 'candidate' | 'sandbox_passed' | 'approved' | 'failed' | 'deprecated';
export interface GenTool {
  name: string; purpose: string; version: number; source: string;
  inputSchema: Schema; outputSchema: Schema; dependencies: string[]; permissions: string[]; sideEffects: string;
  limits: { timeoutMs: number; memoryMb: number }; errors: string[];
  tests: Array<{ input: unknown; expected: unknown }>; provenance: { by: string; origin: string; at: number };
  state: ToolState; lastRun?: { at: number; passed: number; total: number; ms: number; failures: string[] }; approvedBy?: string; userId: string;
}
export type ToolDraft = Omit<GenTool, 'version' | 'state' | 'lastRun' | 'approvedBy' | 'limits'> & { limits?: Partial<GenTool['limits']> };

const BANNED = /\b(require|import|process|eval|Function|globalThis|global|window|self|fetch|XMLHttpRequest|WebSocket|child_process|Worker|Buffer|setTimeout|setInterval|setImmediate|Atomics|SharedArrayBuffer|WebAssembly|Reflect|Proxy)\b|constructor|__proto__|prototype|\bthis\b|\bwith\b\s*\(/;
export function staticCheck(src: string): string[] {
  const errs: string[] = []; const code = src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/gs, '""');
  if (src.length > 20_000) errs.push('source is larger than 20 KB');
  const m = BANNED.exec(code); if (m) errs.push(`forbidden construct "${m[0]}"`);
  if (!/function\s+run\s*\(/.test(code) && !/\brun\s*=\s*(?:\(|function|\w+\s*=>)/.test(code)) errs.push('must define function run(input)');
  if (scanInjection(src).length) errs.push('source contains text that looks like instructions to an AI');
  return errs;
}

const WORKER = `
const { parentPort, workerData } = require('worker_threads'); const vm = require('vm');
const { source, input } = workerData;
try {
  const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(source + '\\n;this.__run = typeof run === "function" ? run : undefined;', ctx, { timeout: 1000 });
  if (typeof ctx.__run !== 'function') throw new Error('run is not a function');
  ctx.__in = JSON.stringify(input);
  const out = vm.runInContext('JSON.stringify(__run(JSON.parse(__in)))', ctx, { timeout: workerData.timeoutMs });
  parentPort.postMessage({ ok: true, out: out === undefined ? 'null' : out });
} catch (e) { parentPort.postMessage({ ok: false, error: String(e && e.message || e).slice(0, 300) }); }
`;
export function runSandboxed(source: string, input: unknown, limits: GenTool['limits']): Promise<{ ok: boolean; value?: unknown; error?: string; ms: number }> {
  const t0 = Date.now();
  return new Promise((resolve) => {
    let done = false; const fin = (r: { ok: boolean; value?: unknown; error?: string }) => { if (done) return; done = true; clearTimeout(kill); w.terminate().catch(() => undefined); resolve({ ...r, ms: Date.now() - t0 }); };
    const w = new Worker(WORKER, { eval: true, env: {}, stdout: true, stderr: true, workerData: { source, input, timeoutMs: limits.timeoutMs }, resourceLimits: { maxOldGenerationSizeMb: limits.memoryMb, maxYoungGenerationSizeMb: 16, stackSizeMb: 2 } });
    const kill = setTimeout(() => fin({ ok: false, error: 'time limit exceeded' }), limits.timeoutMs + 800);
    w.on('message', (m: any) => { if (!m.ok) return fin({ ok: false, error: m.error }); try { const out = String(m.out); if (out.length > 200_000) return fin({ ok: false, error: 'output too large' }); fin({ ok: true, value: JSON.parse(out) }); } catch { fin({ ok: false, error: 'output is not JSON' }); } });
    w.on('error', (e: any) => fin({ ok: false, error: /memory|heap/i.test(String(e?.message)) || e?.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'memory limit exceeded' : String(e?.message || e).slice(0, 200) }));
    w.on('exit', () => fin({ ok: false, error: 'sandbox exited without a result' }));
  });
}
const same = (a: unknown, b: unknown) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b);

export class ToolFactory {
  private store: VersionedStore<GenTool>;
  constructor(kv: Kv) { this.store = new VersionedStore<GenTool>(kv, 'gentool'); }
  private id(userId: string, name: string) { return `${userId.replace(/[^A-Za-z0-9_-]/g, '_')}:${name}`; }
  /** Validates a draft, runs ALL its tests in the sandbox and stores the result. Never grants production use. */
  async build(userId: string, d: ToolDraft): Promise<GenTool> {
    const errs: string[] = [];
    if (!/^[a-z][a-z0-9_]{2,40}$/.test(d.name)) errs.push('name must be snake_case, 3-41 chars');
    if (!d.purpose || d.purpose.length < 8) errs.push('purpose is required');
    if (d.dependencies.length) errs.push('dependencies are not allowed in the sandbox (pure functions only)');
    if (d.permissions.length) errs.push('permissions are not allowed: generated tools are pure and cannot request privileges');
    if (!/^none$/i.test(d.sideEffects.trim())) errs.push('side effects must be "none"');
    if (d.tests.length < 3) errs.push('at least 3 automated tests are required');
    errs.push(...staticCheck(d.source));
    const limits = { timeoutMs: Math.min(2000, d.limits?.timeoutMs ?? 500), memoryMb: Math.min(64, d.limits?.memoryMb ?? 32) };
    const prev = (await this.store.get(this.id(userId, d.name)))?.value;
    const base: GenTool = { ...d, limits, version: (prev?.version ?? 0) + 1, state: 'candidate', userId, approvedBy: undefined };
    if (errs.length) { base.state = 'failed'; base.lastRun = { at: Date.now(), passed: 0, total: d.tests.length, ms: 0, failures: errs.slice(0, 6) }; await this.store.put(this.id(userId, d.name), base, { by: userId, reason: 'rejected before running' }); return base; }
    const failures: string[] = []; let passed = 0; let ms = 0;
    for (const [i, t] of d.tests.entries()) {
      const bad = validate(d.inputSchema, t.input); if (bad.length) { failures.push(`test ${i + 1}: input does not match the declared schema (${bad[0]})`); continue; }
      const r = await runSandboxed(d.source, t.input, limits); ms += r.ms;
      if (!r.ok) { failures.push(`test ${i + 1}: ${r.error}`); continue; }
      const o = validate(d.outputSchema, r.value); if (o.length) { failures.push(`test ${i + 1}: output breaks the declared schema (${o[0]})`); continue; }
      if (!same(r.value, t.expected)) { failures.push(`test ${i + 1}: expected ${JSON.stringify(t.expected).slice(0, 60)} but got ${JSON.stringify(r.value).slice(0, 60)}`); continue; }
      passed++;
    }
    base.lastRun = { at: Date.now(), passed, total: d.tests.length, ms, failures: failures.slice(0, 6) }; base.state = passed === d.tests.length ? 'sandbox_passed' : 'failed';
    await this.store.put(this.id(userId, d.name), base, { by: userId, reason: `built v${base.version}: ${passed}/${d.tests.length}`, source: d.provenance.origin }); return base;
  }
  async get(userId: string, name: string) { return (await this.store.get(this.id(userId, name)))?.value; }
  async list(userId: string) { return (await this.store.all()).map((x) => x.rec.value).filter((t) => t.userId === userId).map(({ source, tests, ...t }) => ({ ...t, tests: tests.length })); }
  /** Human decision. Only a tool that passed its sandbox tests can be approved. */
  async approve(userId: string, name: string, approver: string) { const t = await this.get(userId, name); if (!t) throw new Error('Tool not found.'); if (t.state !== 'sandbox_passed') throw new Error(`Tool is ${t.state}; only sandbox-passed tools can be approved.`); t.state = 'approved'; t.approvedBy = approver; await this.store.put(this.id(userId, name), t, { by: approver, reason: 'approved' }); return t; }
  async deprecate(userId: string, name: string, by: string) { const t = await this.get(userId, name); if (!t) throw new Error('Tool not found.'); t.state = 'deprecated'; await this.store.put(this.id(userId, name), t, { by, reason: 'deprecated' }); return t; }
  /** Approved tools only, always inside the sandbox, input and output re-validated. */
  async run(userId: string, name: string, input: unknown) {
    const t = await this.get(userId, name); if (!t) throw new Error('Tool not found.'); if (t.state !== 'approved') throw new Error(`Tool is ${t.state}; it must be approved before use.`);
    const bad = validate(t.inputSchema, input); if (bad.length) throw new Error(`Input rejected: ${bad[0]}`);
    const r = await runSandboxed(t.source, input, t.limits); if (!r.ok) throw new Error(r.error || 'tool failed'); const o = validate(t.outputSchema, r.value); if (o.length) throw new Error(`Tool output broke its schema: ${o[0]}`); return r.value;
  }
}
