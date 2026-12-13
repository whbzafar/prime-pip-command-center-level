import path from 'path';
import { createRequire } from 'module';
import { chromiumPath } from './pdfEngine.js';

/**
 * SHARED HEADLESS BROWSER — on a slow server, starting Chromium costs far more than the work itself. Every engine
 * (PDF, build verification, 3D preview, video, image) borrows one warm browser per profile and opens its OWN fresh
 * context, which it closes when done, so jobs stay isolated. The browser closes itself after a quiet period to give
 * the memory back (1 GB servers). If it crashes, the next job starts a new one.
 */
export type Profile = 'plain' | 'webgl';
const ARGS: Record<Profile, string[]> = {
  plain: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none'],
  webgl: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
};
interface Slot { browser: any | null; launching: Promise<any> | null; active: number; timer: NodeJS.Timeout | null; launches: number; lastLaunchMs: number; reuses: number }
const slots: Record<Profile, Slot> = { plain: blank(), webgl: blank() };
function blank(): Slot { return { browser: null, launching: null, active: 0, timer: null, launches: 0, lastLaunchMs: 0, reuses: 0 }; }
const idleMs = () => Math.max(5_000, Number(process.env.PRIME_BROWSER_IDLE_MS) || 90_000);
const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));

async function acquire(p: Profile): Promise<any> {
  const s = slots[p]; if (s.timer) { clearTimeout(s.timer); s.timer = null; }
  if (s.browser && s.browser.isConnected()) { s.reuses++; return s.browser; }
  if (!s.launching) {
    const bin = chromiumPath(); if (!bin) throw new Error('This server has no Chromium. The production container includes it.');
    const t0 = Date.now(); const { chromium } = nodeReq()('playwright-core');
    s.launching = chromium.launch({ executablePath: bin, headless: true, args: ARGS[p], timeout: 60_000 }).then((b: any) => { s.browser = b; s.launches++; s.lastLaunchMs = Date.now() - t0; b.on('disconnected', () => { if (s.browser === b) s.browser = null; }); return b; }).finally(() => { s.launching = null; });
  }
  return s.launching;
}
function release(p: Profile) {
  const s = slots[p]; s.active = Math.max(0, s.active - 1); if (s.active || s.timer) return;
  s.timer = setTimeout(() => { s.timer = null; if (s.active) return; const b = s.browser; s.browser = null; b?.close().catch(() => undefined); }, idleMs()); s.timer.unref?.();
}
/** Runs fn with a warm shared browser. fn must open its own context and close it. */
export async function withBrowser<T>(p: Profile, fn: (browser: any) => Promise<T>): Promise<T> {
  slots[p].active++; let b: any;
  try { b = await acquire(p); } catch (e) { release(p); throw e; }
  try { return await fn(b); } finally { release(p); }
}
/** Opens an isolated context on the shared browser and always closes it, even on failure. */
export async function withContext<T>(p: Profile, options: Record<string, unknown>, fn: (ctx: any, browser: any) => Promise<T>): Promise<T> {
  return withBrowser(p, async (b) => { const ctx = await b.newContext(options); try { return await fn(ctx, b); } finally { await ctx.close().catch(() => undefined); } });
}
export function poolStats() { return Object.fromEntries((Object.keys(slots) as Profile[]).map((p) => { const s = slots[p]; return [p, { running: !!(s.browser && s.browser.isConnected()), activeJobs: s.active, launches: s.launches, reuses: s.reuses, lastLaunchMs: s.lastLaunchMs, idleCloseAfterMs: idleMs() }]; })); }
/** For tests and shutdown. */
export async function closeAll() { for (const p of Object.keys(slots) as Profile[]) { const s = slots[p]; if (s.timer) clearTimeout(s.timer); s.timer = null; const b = s.browser; s.browser = null; await b?.close().catch(() => undefined); } }
/** Borrow an isolated context; call release() in a finally block. Releasing twice is harmless. */
export async function leaseContext(p: Profile, options: Record<string, unknown>): Promise<{ ctx: any; browser: any; release: () => Promise<void> }> {
  slots[p].active++;
  try { const b = await acquire(p); const ctx = await b.newContext(options); let done = false; return { ctx, browser: b, release: async () => { if (done) return; done = true; await ctx.close().catch(() => undefined); release(p); } }; }
  catch (e) { release(p); throw e; }
}
