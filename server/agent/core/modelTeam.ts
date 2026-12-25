import type { ModelAdapter, ModelRequest, ModelRouter, RouteResult } from './modelRouter.js';
import type { Kv } from './persist.js';

/**
 * THE MODEL TEAM — every connected AI model gets the job it is good at, instead of the same few answering everything.
 * The order below is the starting point. After each piece of work the reviewers' marks are remembered, so a model that does a job well here moves up
 * and one that does it badly moves down. A strong model that is busy for a few seconds is waited for; it is not swapped for a weak one at once.
 */
export type Job = 'plan' | 'write' | 'code' | 'review' | 'improve' | 'quick';
export const JOBS: Record<Job, string> = { plan: 'Planning', write: 'Writing', code: 'Programming', review: 'Reviewing', improve: 'Improving', quick: 'Quick questions' };
const FIT: Record<Job, RegExp[]> = {
  plan: [/gpt-oss-1\d\db/, /gemini-[\d.]+-flash$/, /qwen/, /particle/, /glm/, /ultra/, /super-vl/],
  write: [/gemini-[\d.]+-flash$/, /glm/, /particle/, /ultra/, /gpt-oss-1\d\db/, /super-vl/, /gemma/, /qwen/],
  code: [/glm/, /particle/, /gemini-[\d.]+-flash$/, /flint/, /ultra/, /gpt-oss-1\d\db/, /super-vl/, /qwen/],
  review: [/gpt-oss-1\d\db/, /ultra/, /qwen/, /super-vl/, /gemini-[\d.]+-flash$/, /glm/, /gemma/, /particle/],
  improve: [/gemini-[\d.]+-flash$/, /glm/, /particle/, /ultra/, /gpt-oss-1\d\db/, /super-vl/, /gemma/],
  quick: [/gpt-oss-20b/, /qwen/, /flash-lite/, /gemma/, /gpt-oss-1\d\db/],
};
/** Longest answer time per job. Writing and programming arrive piece by piece, so a slow model may finish. */
const TIME: Record<Job, number> = { plan: 45_000, write: 200_000, code: 280_000, review: 75_000, improve: 220_000, quick: 25_000 };
export interface Reply extends RouteResult { maker: string }
type Marks = Record<string, { n: number; sum: number }>;
export const makerOf = (a: { maker?: string; provider: string }) => a.maker || a.provider;

export class ModelTeam {
  private marks: Marks | null = null; private dirty = false;
  constructor(readonly router: ModelRouter, private kv?: () => Kv, private wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {}
  async ready() { if (this.marks) return; this.marks = {}; try { this.marks = (await this.kv?.().get<Marks>('model-marks')) ?? {}; } catch { /* starts empty */ } }
  /** A reviewer's mark (0 to 10) for work that this model did. */
  mark(job: Job, model: string, score: number) { if (!this.marks || !Number.isFinite(score)) return; const k = `${job}|${model}`; const m = this.marks[k] ?? { n: 0, sum: 0 }; const n = Math.min(m.n, 30); this.marks[k] = { n: n + 1, sum: (m.n ? (m.sum / m.n) * n : 0) + Math.max(0, Math.min(10, score)) }; this.dirty = true; }
  async save() { if (!this.dirty || !this.marks) return; this.dirty = false; await this.kv?.().set('model-marks', this.marks).catch(() => undefined); }
  average(job: Job, model: string) { const m = this.marks?.[`${job}|${model}`]; return m && m.n >= 3 ? m.sum / m.n : null; }
  private place(job: Job, a: ModelAdapter) { const i = FIT[job].findIndex((re) => re.test(a.id)); const seat = i < 0 ? FIT[job].length + (3 - a.tier) : i; const avg = this.average(job, a.id); return seat - (avg === null ? 0 : (avg - 6) * 0.8); }
  /** Every model that could take this work, best first, resting ones included. */
  order(job: Job, req: ModelRequest, avoid: string[] = []): ModelAdapter[] {
    const all = this.router.able(req).filter((a) => a.local || job === 'quick' || a.tier > 1 || FIT[job].some((re) => re.test(a.id))); const other = all.filter((a) => !avoid.includes(makerOf(a)));
    return (other.length ? other : all).sort((x, y) => this.place(job, x) - this.place(job, y) || x.tier - y.tier);
  }
  /** Different companies that can be asked now or soon. */
  makers(job: Job, req: ModelRequest) { return [...new Set(this.order(job, req).filter((a) => this.router.restLeft(a.id) < 60_000).map(makerOf))]; }

  /** Gives the work to the best free model. `avoid` keeps reviewers independent of the writers (other companies, when there are any). */
  async ask(job: Job, req: ModelRequest, o: { avoid?: string[]; signal?: AbortSignal; patience?: number } = {}): Promise<Reply> {
    await this.ready(); const full: ModelRequest = { difficulty: job === 'quick' ? 'easy' : 'hard', maxMs: TIME[job], ...req }; let left = o.patience ?? 70_000; const errors: string[] = []; const tried = new Map<string, number>();
    for (let round = 0; round < 12; round++) {
      if (o.signal?.aborted) throw new Error('stopped'); const list = this.order(job, full, o.avoid).filter((a) => (tried.get(a.id) ?? 0) < 2); if (!list.length) break;
      const top = list.slice(0, 4); const now = top.find((a) => !this.router.restLeft(a.id)); let pick = now;
      if (!pick) { // the good ones are all resting: wait when it is short, otherwise take what is free
        const soon = [...top].sort((x, y) => this.router.restLeft(x.id) - this.router.restLeft(y.id))[0]; const ms = this.router.restLeft(soon.id) + 300; const other = list.find((a) => !this.router.restLeft(a.id));
        if (ms <= Math.min(left, other ? 25_000 : 65_000)) { left -= ms; await this.wait(ms); continue; } if (!other) break; pick = other;
      }
      tried.set(pick.id, (tried.get(pick.id) ?? 0) + 1);
      try { const r = await this.router.route({ ...full, only: [pick.id] }); return { ...r, maker: makerOf(pick) }; } catch (e: any) { errors.push(String(e?.message || e).replace(/^All models failed: /, '').slice(0, 160)); }
    }
    throw new Error(errors.length ? `No AI model could do this now (${errors.slice(-3).join(' | ')})` : 'No AI model is free at the moment.');
  }
  /** What each model does here, for the owner's models page. */
  report() { const ids = this.router.capabilities().map((c) => c.id); return ids.map((id) => ({ id, jobs: (Object.keys(FIT) as Job[]).map((j) => ({ job: j, seat: FIT[j].findIndex((re) => re.test(id)) })).filter((x) => x.seat >= 0 && x.seat < 3).sort((a, b) => a.seat - b.seat).slice(0, 3).map((x) => JOBS[x.job]), marks: (Object.keys(FIT) as Job[]).flatMap((j) => { const a = this.average(j, id); return a === null ? [] : [{ job: JOBS[j], average: Math.round(a * 10) / 10, works: this.marks![`${j}|${id}`].n }]; }) })); }
}
