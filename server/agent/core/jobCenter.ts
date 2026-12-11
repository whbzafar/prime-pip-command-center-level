import crypto from 'crypto';
import { VersionedStore, type Kv } from './persist.js';

/**
 * JOB CENTER — a persisted, append-only record of work the agent really performed.
 * Every line shown in the UI is an event written here by the code that did the work. Progress is "steps finished of steps planned" and is
 * only reported when the producer declared a step total; there are no estimated percentages or simulated activity.
 * In-process work does not survive a restart, so on boot anything still "running" is marked failed with an honest reason.
 */
export type JobStatus = 'running' | 'succeeded' | 'failed' | 'cancelled' | 'blocked';
export type EventType = 'started' | 'step' | 'info' | 'warning' | 'artifact' | 'error' | 'cancel_requested' | 'finished';
export interface JobEvent { at: number; type: EventType; message: string; step?: { n: number; name: string; state: 'done' | 'skipped' | 'blocked' | 'failed' } }
export interface JobRecord { id: string; userId: string; kind: string; title: string; status: JobStatus; createdAt: number; updatedAt: number; endedAt?: number; totalSteps?: number; events: JobEvent[]; artifactIds: string[]; cancelRequested?: boolean }
export interface JobView extends Omit<JobRecord, 'events'> { events: JobEvent[]; progress: { done: number; total: number } | null; durationMs: number }
export interface JobCtx { id: string; step(n: number, name: string, state: 'done' | 'skipped' | 'blocked' | 'failed', detail?: string): void; info(m: string): void; warn(m: string): void; artifact(id: string, label?: string): void; cancelled(): boolean; setTotal(n: number): void }
const MAX_EVENTS = 300; const MAX_JOBS_PER_USER = 200;
const clip = (s: string, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export class JobCenter {
  private store: VersionedStore<JobRecord>; private cache = new Map<string, JobRecord>(); private chain: Promise<unknown> = Promise.resolve(); private hydrated = false;
  constructor(kv: Kv, private now: () => number = Date.now) { this.store = new VersionedStore<JobRecord>(kv, 'jobcenter'); }
  private async load() { if (this.hydrated) return; for (const x of await this.store.all()) this.cache.set(x.rec.value.id, x.rec.value); this.hydrated = true; }
  private persist(j: JobRecord) { this.chain = this.chain.then(() => this.store.put(j.id, JSON.parse(JSON.stringify(j)), { by: 'job-center', reason: j.status })).catch(() => undefined); }
  flush() { return this.chain; }
  private push(j: JobRecord, e: Omit<JobEvent, 'at'>) { j.events.push({ at: this.now(), ...e, message: clip(e.message) }); if (j.events.length > MAX_EVENTS) j.events.splice(1, j.events.length - MAX_EVENTS); j.updatedAt = this.now(); }

  async start(userId: string, kind: string, title: string, totalSteps?: number): Promise<string> {
    await this.load(); const mine = [...this.cache.values()].filter((j) => j.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
    for (const old of mine.slice(0, Math.max(0, mine.length - (MAX_JOBS_PER_USER - 1)))) if (old.status !== 'running') { this.cache.delete(old.id); await this.store.remove(old.id); }
    const id = crypto.randomUUID(); const t = this.now();
    const j: JobRecord = { id, userId, kind: clip(kind, 40), title: clip(title, 120), status: 'running', createdAt: t, updatedAt: t, totalSteps, events: [], artifactIds: [] };
    this.push(j, { type: 'started', message: `${j.kind} started` }); this.cache.set(id, j); this.persist(j); return id;
  }
  private get_(id: string) { const j = this.cache.get(id); if (!j) throw new Error('Job not found.'); return j; }
  event(id: string, e: Omit<JobEvent, 'at'>) { const j = this.get_(id); if (j.status !== 'running') return; this.push(j, e); this.persist(j); }
  attachArtifact(id: string, artifactId: string, label = 'Created a file') { const j = this.get_(id); if (!j.artifactIds.includes(artifactId)) j.artifactIds.push(artifactId); this.push(j, { type: 'artifact', message: label }); this.persist(j); }
  setTotal(id: string, n: number) { const j = this.get_(id); j.totalSteps = Math.max(0, Math.floor(n)); this.persist(j); }
  finish(id: string, status: Exclude<JobStatus, 'running'>, message: string) { const j = this.get_(id); if (j.status !== 'running') return; j.status = status; j.endedAt = this.now(); this.push(j, { type: status === 'failed' ? 'error' : 'finished', message }); this.persist(j); }
  cancelRequested(id: string) { return !!this.cache.get(id)?.cancelRequested; }
  async requestCancel(userId: string, id: string) { await this.load(); const j = this.cache.get(id); if (!j || j.userId !== userId) throw new Error('Job not found.'); if (j.status !== 'running') throw new Error('Only a running job can be cancelled.'); j.cancelRequested = true; this.push(j, { type: 'cancel_requested', message: 'Cancellation requested; the job stops at its next checkpoint.' }); this.persist(j); return true; }

  /** Runs `fn` as a tracked job. Errors are recorded and re-thrown; a producer may return {blocked: reason} to record an honest "could not do this". */
  async run<T>(userId: string, kind: string, title: string, fn: (c: JobCtx) => Promise<T>, totalSteps?: number): Promise<{ jobId: string; value: T }> {
    const id = await this.start(userId, kind, title, totalSteps);
    const ctx: JobCtx = { id, step: (n, name, state, detail) => this.event(id, { type: 'step', message: `${name}${detail ? ' — ' + detail : ''}`, step: { n, name: clip(name, 80), state } }), info: (m) => this.event(id, { type: 'info', message: m }), warn: (m) => this.event(id, { type: 'warning', message: m }), artifact: (aid, l) => this.attachArtifact(id, aid, l), cancelled: () => this.cancelRequested(id), setTotal: (n) => this.setTotal(id, n) };
    try {
      const value = await fn(ctx); const blocked = (value as any)?.blocked; const cancelled = this.cancelRequested(id);
      this.finish(id, cancelled ? 'cancelled' : blocked ? 'blocked' : 'succeeded', cancelled ? 'Stopped at your request' : blocked ? `Could not complete: ${String(blocked)}` : 'Completed');
      return { jobId: id, value };
    } catch (e: any) { this.finish(id, 'failed', String(e?.message || e)); throw e; }
  }

  private view(j: JobRecord, full: boolean): JobView {
    const done = j.events.filter((e) => e.type === 'step' && e.step && (e.step.state === 'done' || e.step.state === 'skipped' || e.step.state === 'blocked')).length;
    return { ...j, events: full ? j.events : j.events.slice(-3), progress: j.totalSteps ? { done: Math.min(done, j.totalSteps), total: j.totalSteps } : null, durationMs: (j.endedAt || this.now()) - j.createdAt };
  }
  async list(userId: string, limit = 50): Promise<JobView[]> { await this.load(); return [...this.cache.values()].filter((j) => j.userId === userId).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map((j) => this.view(j, false)); }
  async get(userId: string, id: string): Promise<JobView> { await this.load(); const j = this.cache.get(id); if (!j || j.userId !== userId) throw new Error('Job not found.'); return this.view(j, true); }
  /** Call once at boot: work that was running when the process stopped did not finish. */
  async markInterrupted(): Promise<number> { await this.load(); let n = 0; for (const j of this.cache.values()) if (j.status === 'running') { j.status = 'failed'; j.endedAt = this.now(); this.push(j, { type: 'error', message: 'Interrupted: the server restarted before this job finished.' }); this.persist(j); n++; } return n; }
}
