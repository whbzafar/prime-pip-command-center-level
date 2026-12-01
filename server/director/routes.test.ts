import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { spawnSync } from 'node:child_process';
import { readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { registerDirectorRoutes } from './routes.js';

let srv: Server; let base = '';
beforeAll(async () => { const app = express(); registerDirectorRoutes(app, (_q, _s, n) => n(), () => null); await new Promise<void>((r) => { srv = app.listen(0, () => r()); }); base = `http://127.0.0.1:${(srv.address() as any).port}/api/admin/director`; });
afterAll(() => { srv.close(); });
const post = (p: string, body: unknown) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, j: await r.json() as any }));

describe('director routes', () => {
  it('lists styles and platforms', async () => { const j: any = await (await fetch(base + '/catalog')).json(); expect(j.styles).toHaveLength(7); expect(j.platforms.map((p: any) => p.id)).toContain('reels'); });
  it('rejects a script that is too short and builds a plan otherwise (rules when no AI)', async () => {
    expect((await post('/plan', { script: 'hi' })).status).toBe(400);
    const r = await post('/plan', { script: 'Gold held support after the Fed decision. Rates stayed the same today. Manage your risk on every trade. Follow PrimePipFx for more.', platform: 'reels' });
    expect(r.status).toBe(200); expect(r.j.plan.scenes.length).toBeGreaterThan(2); expect(r.j.plan.source).toBe('rules'); expect(r.j.aiNote).toMatch(/rule/i);
  });
  it('validates an edited plan and rejects nonsense', async () => {
    const r = await post('/plan', { script: 'Gold held support after the Fed decision. Rates stayed the same today. Manage your risk on every trade.', useAi: false }); const plan = r.j.plan; plan.scenes[0].motion.zoomTo = 9;
    const v = await post('/plan/validate', { plan }); expect(v.j.plan.scenes[0].motion.zoomTo).toBeLessThan(2); expect((await post('/plan/validate', { plan: { scenes: [] } })).status).toBe(400);
  });
  const ff = spawnSync('ffmpeg', ['-version']).status === 0;
  it.skipIf(!ff)('runs quality control on an uploaded video and records the job', async () => {
    const f = join(tmpdir(), `route-qc-${Date.now()}.mp4`);
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f]);
    const buf = readFileSync(f); unlinkSync(f);
    const q: any = await (await fetch(`${base}/qc?platform=reels`, { method: 'POST', body: buf })).json();
    expect(q.ok).toBe(true); expect(q.report.decision).toBe('blocked'); expect(q.report.blockers.join(' ')).toMatch(/Aspect ratio/);
    const jobs: any = await (await fetch(base + '/jobs')).json(); expect(jobs.jobs.some((j: any) => j.kind === 'qc' && j.status === 'done')).toBe(true);
    const rep = await fetch(`${base}/qc/repair`, { method: 'POST', body: buf }); expect(rep.status).toBe(200); expect((await rep.arrayBuffer()).byteLength).toBeGreaterThan(1000);
  }, 90_000);
});
