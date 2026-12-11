import { validate, type Schema } from './schema.js';
import { scanInjection } from './guard.js';

export type Scope = 'read' | 'write' | 'network' | 'exec' | 'money' | 'publish' | 'delete' | 'trade';
/** Scopes that always need an explicit human approval for the individual call. */
export const CONSEQUENTIAL: Scope[] = ['money', 'publish', 'delete', 'trade'];

export interface ToolSpec {
  name: string; description: string;
  input: Schema; output: Schema;
  scopes: Scope[]; sideEffects: string; credentials: string[];
  rateLimitPerMin: number; costUsd: number; errors: string[];
  run: (input: any, ctx: CallContext) => Promise<unknown> | unknown;
}
export interface CallContext { userId: string; grants: Scope[]; approval?: { by: string; tool: string; at: number } }
export type ToolStatus = 'pending_review' | 'approved' | 'rejected';
export interface AuditEntry { at: number; tool: string; userId: string; outcome: 'ok' | 'denied' | 'error'; reason?: string }

export class ToolRegistry {
  private tools = new Map<string, { spec: ToolSpec; status: ToolStatus; reviewer?: string }>();
  private hits = new Map<string, number[]>();
  readonly audit: AuditEntry[] = [];
  /** Live trading stays off unless a deployer turns it on in code; the optimiser cannot reach this. */
  liveTradingEnabled = false;

  register(spec: ToolSpec) {
    if (!/^[a-z][a-z0-9_.-]{1,48}$/.test(spec.name)) throw new Error('Invalid tool name');
    if (this.tools.has(spec.name)) throw new Error(`Tool already registered: ${spec.name}`);
    if (!spec.description || !spec.scopes.length || !spec.sideEffects) throw new Error('Tool must declare description, scopes and side effects');
    this.tools.set(spec.name, { spec, status: 'pending_review' });
  }
  /** A new tool cannot execute until a reviewer approves it. */
  review(name: string, reviewer: string, approve: boolean) {
    const t = this.tools.get(name); if (!t) throw new Error('Unknown tool');
    t.status = approve ? 'approved' : 'rejected'; t.reviewer = reviewer;
  }
  list() { return [...this.tools.values()].map(({ spec, status, reviewer }) => ({ name: spec.name, description: spec.description, scopes: spec.scopes, sideEffects: spec.sideEffects, credentials: spec.credentials, rateLimitPerMin: spec.rateLimitPerMin, costUsd: spec.costUsd, errors: spec.errors, status, reviewer })); }

  private deny(tool: string, userId: string, reason: string): never {
    this.audit.push({ at: Date.now(), tool, userId, outcome: 'denied', reason });
    throw new Error(`Denied: ${reason}`);
  }

  async call(name: string, input: unknown, ctx: CallContext): Promise<unknown> {
    const t = this.tools.get(name);
    if (!t) return this.deny(name, ctx.userId, 'unknown tool');
    if (t.status !== 'approved') return this.deny(name, ctx.userId, `tool is ${t.status}`);
    const bad = validate(t.spec.input, input);
    if (bad.length) return this.deny(name, ctx.userId, `invalid input: ${bad.slice(0, 3).join('; ')}`);
    for (const s of t.spec.scopes) if (!ctx.grants.includes(s)) return this.deny(name, ctx.userId, `missing scope "${s}"`);
    for (const s of t.spec.scopes) {
      if (!CONSEQUENTIAL.includes(s)) continue;
      if (!ctx.approval || ctx.approval.tool !== name || Date.now() - ctx.approval.at > 5 * 60_000) return this.deny(name, ctx.userId, `scope "${s}" needs a fresh human approval`);
    }
    if (t.spec.scopes.includes('trade') && !this.liveTradingEnabled) return this.deny(name, ctx.userId, 'live trading is disabled');
    const key = `${ctx.userId}:${name}`, now = Date.now();
    const recent = (this.hits.get(key) || []).filter((x) => now - x < 60_000);
    if (recent.length >= t.spec.rateLimitPerMin) return this.deny(name, ctx.userId, 'rate limit');
    recent.push(now); this.hits.set(key, recent);
    try {
      const out = await t.spec.run(input, ctx);
      const badOut = validate(t.spec.output, out);
      if (badOut.length) throw new Error(`tool returned invalid output: ${badOut[0]}`);
      this.audit.push({ at: Date.now(), tool: name, userId: ctx.userId, outcome: 'ok' });
      return out;
    } catch (e: any) {
      this.audit.push({ at: Date.now(), tool: name, userId: ctx.userId, outcome: 'error', reason: String(e?.message || e).slice(0, 200) });
      throw e;
    }
  }

  /** Inspect a tool result for instruction-like text before a model sees it. */
  static screenResult(result: unknown) { return scanInjection(typeof result === 'string' ? result : JSON.stringify(result ?? '')); }
}
