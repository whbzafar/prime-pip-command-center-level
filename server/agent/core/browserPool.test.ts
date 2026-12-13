import { describe, it, expect, afterAll } from 'vitest';
import { withContext, leaseContext, poolStats, closeAll } from './browserPool';
import { chromiumPath } from './pdfEngine';

describe.skipIf(!chromiumPath())('shared browser pool', () => {
  afterAll(() => closeAll());
  it('reuses one warm browser and gives every job its own isolated context', async () => {
    await closeAll(); const before = poolStats().plain.launches;
    const a = await withContext('plain', {}, async (ctx) => { const p = await ctx.newPage(); await p.goto('data:text/html,<p>a</p>'); await p.evaluate(() => { (window as any).secret = 42; }); return ctx.pages().length; });
    const b = await withContext('plain', {}, async (ctx) => { const p = await ctx.newPage(); await p.goto('data:text/html,<p>b</p>'); return p.evaluate(() => (window as any).secret ?? null); });
    expect(a).toBe(1); expect(b).toBeNull(); const s = poolStats().plain; expect(s.launches - before).toBe(1); expect(s.reuses).toBeGreaterThanOrEqual(1); expect(s.activeJobs).toBe(0);
  }, 60_000);
  it('runs jobs in parallel on the same browser and always closes their contexts', async () => {
    const leases = await Promise.all([leaseContext('plain', {}), leaseContext('plain', {})]); expect(leases[0].browser).toBe(leases[1].browser); expect(poolStats().plain.activeJobs).toBe(2);
    const n = leases[0].browser.contexts().length; await Promise.all(leases.map((l) => l.release())); await leases[0].release(); expect(leases[0].browser.contexts().length).toBe(n - 2); expect(poolStats().plain.activeJobs).toBe(0);
    await expect(withContext('plain', {}, async () => { throw new Error('job failed'); })).rejects.toThrow('job failed'); expect(poolStats().plain.activeJobs).toBe(0);
  }, 60_000);
  it('recovers when the browser crashes, and closes itself after the idle period', async () => {
    const l = await leaseContext('plain', {}); await l.release(); await l.browser.close(); expect(poolStats().plain.running).toBe(false);
    const ok = await withContext('plain', {}, async (ctx) => { const p = await ctx.newPage(); await p.goto('data:text/html,<b>x</b>'); return p.textContent('b'); }); expect(ok).toBe('x');
    process.env.PRIME_BROWSER_IDLE_MS = '5000'; await withContext('plain', {}, async () => undefined); await new Promise((r) => setTimeout(r, 5600)); expect(poolStats().plain.running).toBe(false); delete process.env.PRIME_BROWSER_IDLE_MS;
  }, 60_000);
});
