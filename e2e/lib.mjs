// Shared helpers for the real-browser tests. No mocks: they drive the actual built app over HTTP.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(path.join(process.cwd(), 'package.json'));
export const { chromium } = require('playwright-core');
export const BASE = process.env.E2E_BASE_URL || 'http://localhost:3199';
export const USER = process.env.E2E_USER || 'e2e-admin';
export const PASS = process.env.E2E_PASS || (process.env.E2E_PASS_FILE ? fs.readFileSync(process.env.E2E_PASS_FILE, 'utf8').trim() : '');
export const OUT = process.env.E2E_OUT || path.join(process.cwd(), 'e2e', 'out');
export const CHROME = process.env.E2E_CHROME || '/usr/bin/google-chrome';
fs.mkdirSync(OUT, { recursive: true });

export const results = [];
export const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); return !!ok; };

export async function launch({ viewport = { width: 1280, height: 900 }, trace = true, label = 'run' } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--auto-accept-this-tab-capture', '--auto-select-desktop-capture-source=Entire screen', '--enable-usermedia-screen-capturing'] });
  const ctx = await browser.newContext({ viewport, permissions: [] });
  // Only the app under test is reachable: third-party hosts (fonts, Google sign-in, TradingView) are aborted so runs are deterministic.
  const local = new URL(BASE).host;
  await ctx.route((u) => new URL(u).host !== local, (r) => r.abort());
  if (trace) await ctx.tracing.start({ screenshots: true, snapshots: true });
  const page = await ctx.newPage();
  const problems = { pageErrors: [], serverErrors: [], apiCalls: [] };
  page.on('pageerror', (e) => problems.pageErrors.push((e.stack || e.message).slice(0, 400)));
  page.on('response', (r) => { const u = r.url().replace(BASE, ''); if (u.startsWith('/api/agent')) problems.apiCalls.push(`${r.request().method()} ${u.split('?')[0]} ${r.status()}`); if (r.status() >= 500 && u.startsWith('/api/agent')) problems.serverErrors.push(`${r.status()} ${u}`); });
  const close = async () => { if (trace) await ctx.tracing.stop({ path: path.join(OUT, `${label}.trace.zip`) }); await browser.close(); };
  return { browser, ctx, page, problems, close };
}

export async function login(page) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Enter username or email').waitFor({ timeout: 45000 });
  await page.getByPlaceholder('Enter username or email').fill(USER);
  await page.getByPlaceholder('Enter password').fill(PASS);
  await page.getByRole('button', { name: /ENTER COMMAND CENTER/i }).click();
  // The first-run wizard can appear while the app is still starting (cloud sync, account load). A click made too early
  // is undone when start-up finishes, so wait for start-up to settle, click, and confirm the menu really appears.
  const wiz = page.getByText('ACCOUNT CREATION & GUIDANCE WIZARD'); const menu = page.getByText(/MENU\s*·/i).first();
  await Promise.race([wiz.waitFor({ timeout: 45000 }), menu.waitFor({ timeout: 45000 })]).catch(() => {});
  for (let i = 0; i < 8 && await wiz.isVisible().catch(() => false); i++) {
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1500 + i * 1000);
    await page.getByText('Continue with Demo').first().click({ timeout: 5000 }).catch(() => {});
    await menu.waitFor({ timeout: 8000 }).catch(() => {});
  }
}

export async function openPrimeAgent(page) {
  await page.getByText(/MENU\s*·/i).first().waitFor({ timeout: 45000 });
  await page.getByText(/MENU\s*·/i).first().click();
  await page.getByText(/26\.\s*PRIME AGENT/i).first().click({ timeout: 20000 });
}

export const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: false });
export const finish = (extra = {}) => { const failed = results.filter((r) => !r.ok); fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, passed: results.length - failed.length, failed: failed.length, results, ...extra }, null, 2)); console.log(`\n${results.length - failed.length}/${results.length} checks passed`); return failed.length ? 1 : 0; };
