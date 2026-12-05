/**
 * AUTOMATIC UPDATE JOBS — every background refresh (market data, options, India, ...) reports here so the app can show,
 * in plain words, what updates by itself, when it last ran, whether it worked, and when it runs next.
 */
import type { Express } from 'express';

export interface JobInfo { id: string; name: string; what: string; source: string; every: string; lastRun?: number; lastOk?: number; lastMs?: number; ok?: boolean; detail?: string; runs: number; fails: number; running?: boolean }
const jobs = new Map<string, JobInfo>(); const runners = new Map<string, () => Promise<unknown>>();

export function defineJob(id: string, name: string, what: string, source: string, every: string, run?: () => Promise<unknown>) {
  if (!jobs.has(id)) jobs.set(id, { id, name, what, source, every, runs: 0, fails: 0 });
  if (run) runners.set(id, run);
}
/** Runs fn and records the outcome. Never throws. */
export async function trackJob<T>(id: string, fn: () => Promise<T>, okDetail?: (r: T) => string): Promise<T | undefined> {
  const j = jobs.get(id); const t0 = Date.now(); if (j) { j.running = true; }
  try { const r = await fn(); if (j) { j.ok = true; j.lastOk = Date.now(); j.detail = okDetail ? okDetail(r) : 'Updated'; } return r; }
  catch (e: any) { if (j) { j.ok = false; j.fails++; j.detail = String(e?.message || e).slice(0, 160); } return undefined; }
  finally { if (j) { j.running = false; j.runs++; j.lastRun = Date.now(); j.lastMs = Date.now() - t0; } }
}
export function registerJobRoutes(app: Express) {
  app.get('/api/jobs', (_req, res) => { res.set('Cache-Control', 'no-store'); res.json({ ok: true, now: Date.now(), jobs: [...jobs.values()] }); });
  app.post('/api/jobs/:id/run', async (req, res) => {
    const run = runners.get(req.params.id); const j = jobs.get(req.params.id); if (!run || !j) return res.status(404).json({ ok: false, error: 'Unknown job' });
    if (j.running) return res.json({ ok: true, started: false, info: 'Already running' });
    if (j.lastRun && Date.now() - j.lastRun < 60_000) return res.json({ ok: true, started: false, info: 'Ran less than a minute ago' });
    void trackJob(j.id, run); res.json({ ok: true, started: true });
  });
}
