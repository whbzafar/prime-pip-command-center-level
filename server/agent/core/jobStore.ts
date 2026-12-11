import type { Kv } from './persist.js';
import type { JobState, Store, TaskEngine } from './taskEngine.js';

/**
 * Write-through job store: reads are synchronous from memory, every save is persisted (queued in order).
 * After a crash or redeploy, hydrate() reloads jobs and recover() resumes every interrupted job. Finished steps are
 * not re-run, because their results are checkpointed after each step.
 */
export class PersistentJobStore implements Store {
  private jobs = new Map<string, JobState>(); private chain: Promise<unknown> = Promise.resolve();
  constructor(private kv: Kv, private ns = 'jobs') {}
  async hydrate() { for (const { value } of await this.kv.list(`${this.ns}/`)) if (value?.id) this.jobs.set(value.id, value); return this.jobs.size; }
  load(id: string) { const j = this.jobs.get(id); return j ? JSON.parse(JSON.stringify(j)) as JobState : undefined; }
  save(job: JobState) {
    const copy = JSON.parse(JSON.stringify(job)) as JobState; this.jobs.set(job.id, copy);
    this.chain = this.chain.then(() => this.kv.set(`${this.ns}/${job.id}`, copy)).catch(() => undefined);
  }
  flush() { return this.chain; }
  list() { return [...this.jobs.values()].map((j) => ({ id: j.id, name: j.name, status: j.status, steps: j.steps.length, done: Object.keys(j.results).length, updatedAt: j.updatedAt })); }
  /** Jobs that were queued/running when the process stopped. */
  interrupted() { return [...this.jobs.values()].filter((j) => j.status === 'queued' || j.status === 'running').map((j) => j.id); }
  async recover(engine: TaskEngine): Promise<string[]> {
    const ids = this.interrupted(); const out: string[] = [];
    for (const id of ids) { try { const j = await engine.run(id); out.push(`${id}:${j.status}`); } catch (e: any) { out.push(`${id}:error ${String(e?.message || e).slice(0, 80)}`); } }
    return out;
  }
}
