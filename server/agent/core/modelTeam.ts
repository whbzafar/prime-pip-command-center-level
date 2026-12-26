import type { ModelAdapter, ModelRequest, ModelRouter, RouteResult } from './modelRouter.js';
import type { Kv } from './persist.js';

/**
 * THE MODEL TEAM — every connected AI model gets the job it is good at, instead of the same few answering everything.
 * The order below is the starting point. After each piece of work the reviewers' marks are remembered, so a model that does a job well here moves up
 * and one that does it badly moves down. A strong model that is busy for a few seconds is waited for; it is not swapped for a weak one at once.
 */
export type Job = 'plan' | 'write' | 'code' | 'review' | 'improve' | 'quick';
export const JOBS: Record<Job, string> = { plan: 'Planning', write: 'Writing', code: 'Programming', review: 'Reviewing', improve: 'Improving', quick: 'Quick questions' };
const TOP = /gemini-(?:helium|4-hydrogen)$/, BIG = /gemini-[\d.]+-flash$/, LITE = /flash-lite/, GEMMA = /gemma/, OSS = /gpt-oss-1\d\db/, QWEN = /qwen/, GLM = /glm/, PARTICLE = /particle/, ULTRA = /ultra/, VL = /super-vl/, FLINT = /flint/;
/** The big Google models have few free answers a day: they write and improve, and the fast ones with many answers plan and review. */
const FIT: Record<Job, RegExp[]> = {
  plan: [OSS, QWEN, LITE, GEMMA, BIG, TOP, GLM, PARTICLE, ULTRA, VL],
  write: [TOP, BIG, GLM, GEMMA, PARTICLE, ULTRA, OSS, LITE, VL, QWEN],
  code: [TOP, GLM, BIG, PARTICLE, FLINT, OSS, ULTRA, GEMMA, VL, QWEN, LITE],
  review: [OSS, ULTRA, GEMMA, QWEN, VL, LITE, GLM, BIG, TOP, PARTICLE],
  improve: [TOP, BIG, GLM, GEMMA, OSS, PARTICLE, ULTRA, VL, LITE],
  quick: [/gpt-oss-20b/, QWEN, LITE, GEMMA, OSS],
};
/** Longest answer time per job. Writing and programming arrive piece by piece, so a slow model may finish. */
const TIME: Record<Job, number> = { plan: 35_000, write: 200_000, code: 280_000, review: 55_000, improve: 220_000, quick: 25_000 };
/** When no further model is tried. The one that is working then may finish. */
const WITHIN: Record<Job, number> = { plan: 60_000, write: 240_000, code: 300_000, review: 100_000, improve: 200_000, quick: 40_000 };
/** After this long without an answer a second model starts beside the first. */
const HEDGE: Record<Job, number> = { plan: 12_000, write: 60_000, code: 110_000, review: 20_000, improve: 60_000, quick: 8_000 };
export interface AskOptions { avoid?: string[]; /** Models that must not do this, for example the one that wrote the text. */ not?: string[]; signal?: AbortSignal; patience?: number; /** No further model is asked after this time. */ within?: number; hedge?: number }
export interface Reply extends RouteResult { maker: string }
type Marks = Record<string, { n: number; sum: number }>;
export const makerOf = (a: { maker?: string; provider: string }) => a.maker || a.provider;

export class ModelTeam {
  private marks: Marks | null = null; private dirty = false; /** Models that let long work down in the last half hour. */ private trouble = new Map<string, { n: number; at: number }>();
  constructor(readonly router: ModelRouter, private kv?: () => Kv, private wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {}
  async ready() { if (this.marks) return; this.marks = {}; try { this.marks = (await this.kv?.().get<Marks>('model-marks')) ?? {}; } catch { /* starts empty */ } }
  /** A reviewer's mark (0 to 10) for work that this model did. */
  mark(job: Job, model: string, score: number) { if (!this.marks || !Number.isFinite(score)) return; const k = `${job}|${model}`; const m = this.marks[k] ?? { n: 0, sum: 0 }; const n = Math.min(m.n, 30); this.marks[k] = { n: n + 1, sum: (m.n ? (m.sum / m.n) * n : 0) + Math.max(0, Math.min(10, score)) }; this.dirty = true; }
  async save() { if (!this.dirty || !this.marks) return; this.dirty = false; await this.kv?.().set('model-marks', this.marks).catch(() => undefined); }
  average(job: Job, model: string) { const m = this.marks?.[`${job}|${model}`]; return m && m.n >= 3 ? m.sum / m.n : null; }
  private place(job: Job, a: ModelAdapter) { const i = FIT[job].findIndex((re) => re.test(a.id)); const seat = i < 0 ? FIT[job].length + (3 - a.tier) : i; const avg = this.average(job, a.id); const t = this.trouble.get(`${job}|${a.id}`); const down = t && Date.now() - t.at < 30 * 60_000 ? Math.min(6, t.n * 2.5) : 0; return seat - (avg === null ? 0 : (avg - 6) * 0.8) + down; }
  /** Every model that could take this work, best first, resting ones included. Companies in `avoid` come later, models in `not` never. */
  order(job: Job, req: ModelRequest, avoid: string[] = [], not: string[] = []): ModelAdapter[] {
    const seat = (a: ModelAdapter) => this.place(job, a) + (avoid.includes(makerOf(a)) ? 4 : 0);
    return this.router.able(req).filter((a) => !not.includes(a.id) && (a.local || job === 'quick' || a.tier > 1 || FIT[job].some((re) => re.test(a.id)))).sort((x, y) => seat(x) - seat(y) || x.tier - y.tier);
  }
  /** Different companies that can be asked now or soon. */
  makers(job: Job, req: ModelRequest) { return [...new Set(this.order(job, req).filter((a) => this.router.restLeft(a.id) < 60_000).map(makerOf))]; }

  /**
   * Gives the work to the best free model. When it is slow, a second one starts beside it and the first good answer counts, so one silent service
   * cannot hold up the work. `avoid` names companies whose models should rather not do it (a reviewer should not come from the writer's company).
   */
  async ask(job: Job, req: ModelRequest, o: AskOptions = {}): Promise<Reply> {
    await this.ready(); const full: ModelRequest = { difficulty: job === 'quick' ? 'easy' : 'hard', maxMs: TIME[job], ...(['write', 'improve'].includes(job) ? { think: 'low' as const } : job === 'code' ? { think: 'medium' as const } : { trim: true }), ...req };
    let left = o.patience ?? 70_000; const errors: string[] = []; const tried = new Map<string, number>(); const began = Date.now(); const within = o.within ?? WITHIN[job]; const slow = o.hedge ?? HEDGE[job]; let started = 0;
    type End = { a: ModelAdapter; r?: RouteResult; e?: any }; const live = new Map<string, Promise<End>>();
    /** The next model to ask, a pause until one is free again, or nothing any more. */
    const next = (): ModelAdapter | number | null => {
      const list = this.order(job, full, o.avoid, o.not).filter((a) => (tried.get(a.id) ?? 0) < 2 && !live.has(a.id)); if (!list.length) return null; const free = (a: ModelAdapter) => !this.router.restLeft(a.id);
      const first = new Map<string, ModelAdapter>(); for (const a of list) { const m = makerOf(a); const has = first.get(m); if (!has || (!free(has) && free(a))) first.set(m, a); } const top = list.filter((a) => first.get(makerOf(a)) === a).slice(0, 4); const now = top.find(free); if (now) return now;
      const soon = [...top].sort((x, y) => this.router.restLeft(x.id) - this.router.restLeft(y.id))[0]; const ms = this.router.restLeft(soon.id) + 300; const other = list.find(free); if (live.size) return other ?? null; if (ms <= Math.min(left, other ? 25_000 : 65_000)) return ms; return other ?? null;
    };
    for (let round = 0; round < 40; round++) {
      if (o.signal?.aborted) throw new Error('stopped'); const since = Date.now() - started;
      if (!live.size || (live.size < 2 && since >= slow)) {
        const pick = errors.length && Date.now() - began > within ? null : next();
        if (typeof pick === 'number') { left -= pick; await this.wait(pick); continue; }
        if (pick) { tried.set(pick.id, (tried.get(pick.id) ?? 0) + 1); started = Date.now(); live.set(pick.id, this.router.route({ ...full, only: [pick.id] }).then((r) => ({ a: pick, r }), (e) => ({ a: pick, e }))); }
        else if (!live.size) break;
      }
      let timer: ReturnType<typeof setTimeout> | undefined; const more = live.size < 2 ? new Promise<null>((res) => { timer = setTimeout(() => res(null), Math.max(50, slow - (Date.now() - started))); }) : new Promise<null>(() => undefined);
      const end = await Promise.race([...live.values(), more]); clearTimeout(timer); if (!end) { if (live.size === 1 && Date.now() - started >= slow && next() === null) { const last = await [...live.values()][0]; live.clear(); if (last.r) return { ...last.r, maker: makerOf(last.a) }; this.failed(job, last.a, last.e, tried, errors); } continue; }
      live.delete(end.a.id); if (end.r) { this.trouble.delete(`${job}|${end.a.id}`); return { ...end.r, maker: makerOf(end.a) }; } this.failed(job, end.a, end.e, tried, errors);
    }
    throw new Error(errors.length ? `No AI model could do this now (${errors.slice(-3).join(' | ')})` : 'No AI model is free at the moment.');
  }
  /** A model that was busy for a moment may be asked once more; one that failed or went silent stays out of this piece of work and moves down for a while. */
  private failed(job: Job, a: ModelAdapter, e: any, tried: Map<string, number>, errors: string[]) {
    const rest = this.router.restLeft(a.id); const key = `${job}|${a.id}`; if (/request too large/i.test(String(e?.message))) tried.set(a.id, 2); else if (!rest || rest > 60_000) { tried.set(a.id, 2); const was = this.trouble.get(key); this.trouble.set(key, { n: (was && Date.now() - was.at < 30 * 60_000 ? was.n : 0) + 1, at: Date.now() }); }
    errors.push(String(e?.message || e).replace(/^All models failed: /, '').slice(0, 160));
  }
  /** What each model does here, for the owner's models page. */
  report() { const ids = this.router.capabilities().map((c) => c.id); return ids.map((id) => ({ id, jobs: (Object.keys(FIT) as Job[]).map((j) => ({ job: j, seat: FIT[j].findIndex((re) => re.test(id)) })).filter((x) => x.seat >= 0 && x.seat < 3).sort((a, b) => a.seat - b.seat).slice(0, 3).map((x) => JOBS[x.job]), marks: (Object.keys(FIT) as Job[]).flatMap((j) => { const a = this.average(j, id); return a === null ? [] : [{ job: JOBS[j], average: Math.round(a * 10) / 10, works: this.marks![`${j}|${id}`].n }]; }) })); }
}
