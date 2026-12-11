/** Persistent, resumable job runner: dependency graph, checkpoints, retries, budgets, cancellation. */
export interface StepDef { id: string; kind: string; input?: unknown; dependsOn?: string[]; maxRetries?: number }
export interface JobState {
  id: string; name: string; status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'budget_exceeded';
  steps: StepDef[]; results: Record<string, unknown>; attempts: Record<string, number>; errors: Record<string, string>;
  budget: { maxSteps: number; maxMs: number }; usedMs: number; createdAt: number; updatedAt: number;
}
export interface Store { load(id: string): JobState | undefined; save(job: JobState): void }
export class MemoryStore implements Store { private m = new Map<string, string>(); load(id: string) { const v = this.m.get(id); return v ? JSON.parse(v) : undefined; } save(j: JobState) { this.m.set(j.id, JSON.stringify(j)); } }
export type StepFn = (input: any, results: Record<string, unknown>) => Promise<unknown> | unknown;

export class TaskEngine {
  private fns = new Map<string, StepFn>(); private cancelled = new Set<string>();
  constructor(private store: Store, private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {}
  registerKind(kind: string, fn: StepFn) { this.fns.set(kind, fn); }
  create(name: string, steps: StepDef[], budget = { maxSteps: 100, maxMs: 120_000 }): JobState {
    const ids = new Set(steps.map((s) => s.id)); if (ids.size !== steps.length) throw new Error('duplicate step id');
    for (const s of steps) { if (!this.fns.has(s.kind)) throw new Error(`unknown step kind ${s.kind}`); for (const d of s.dependsOn || []) if (!ids.has(d)) throw new Error(`step ${s.id} depends on unknown ${d}`); }
    const job: JobState = { id: `job_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, status: 'queued', steps, results: {}, attempts: {}, errors: {}, budget, usedMs: 0, createdAt: Date.now(), updatedAt: Date.now() };
    this.store.save(job); return job;
  }
  cancel(id: string) { this.cancelled.add(id); const j = this.store.load(id); if (j && (j.status === 'queued' || j.status === 'running')) { j.status = 'cancelled'; this.store.save(j); } }
  /** Safe to call again after a crash: completed steps keep their stored results and are not re-run. */
  async run(id: string): Promise<JobState> {
    const job = this.store.load(id); if (!job) throw new Error('unknown job');
    if (job.status === 'done' || job.status === 'cancelled') return job;
    job.status = 'running'; const t0 = Date.now(); const base = job.usedMs;
    const save = () => { job.usedMs = base + (Date.now() - t0); job.updatedAt = Date.now(); this.store.save(job); };
    while (true) {
      if (this.cancelled.has(id) || this.store.load(id)?.status === 'cancelled') { job.status = 'cancelled'; save(); return job; }
      const pending = job.steps.filter((s) => !(s.id in job.results));
      if (!pending.length) { job.status = 'done'; save(); return job; }
      const ready = pending.filter((s) => (s.dependsOn || []).every((d) => d in job.results));
      if (!ready.length) { job.status = 'failed'; job.errors._graph = 'no runnable step (cycle or failed dependency)'; save(); return job; }
      const step = ready[0];
      if (Object.keys(job.results).length >= job.budget.maxSteps || base + (Date.now() - t0) > job.budget.maxMs) { job.status = 'budget_exceeded'; save(); return job; }
      const max = step.maxRetries ?? 2;
      for (;;) {
        job.attempts[step.id] = (job.attempts[step.id] || 0) + 1;
        try { job.results[step.id] = await this.fns.get(step.kind)!(step.input, job.results); delete job.errors[step.id]; save(); break; }
        catch (e: any) {
          job.errors[step.id] = String(e?.message || e).slice(0, 200); save();
          if (job.attempts[step.id] > max) { job.status = 'failed'; save(); return job; }
          await this.sleep(Math.min(5000, 200 * 2 ** job.attempts[step.id]));
        }
      }
    }
  }
  /** Honest progress: completed steps / total steps, nothing animated. */
  progress(id: string) { const j = this.store.load(id); if (!j) return null; return { status: j.status, done: Object.keys(j.results).length, total: j.steps.length, errors: j.errors }; }
}
