import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { chromiumPath } from './pdfEngine.js';
import { templateFor } from './buildTemplates.js';

/**
 * UNIVERSAL BUILD ENGINE — turns a request into a working project, not an explanation.
 *   plan + write (model, or a deterministic template when no model is configured)
 *   → load it in a real headless browser with the network OFF
 *   → engine checks (no JS errors, not blank, no sideways scroll on a phone, has a title)
 *   + behaviour checks that click/type through the app
 *   → on any failure, feed the exact errors back and repair (up to 3 rounds)
 *   → deliver the files, a single-file preview, screenshots and the full check report.
 * Generated code only ever runs inside the headless browser: offline, its own origin, every outside request aborted.
 */
export interface ProjectFile { path: string; content: string }
export interface Check { name: string; js: string }
export interface Project { title: string; kind: string; summary: string; files: ProjectFile[]; checks: Check[] }
export interface CheckResult { name: string; ok: boolean; detail: string; source: 'engine' | 'author' }
export interface Verification { ok: boolean; results: CheckResult[]; errors: string[]; desktop?: Buffer; mobile?: Buffer; ms: number }
export interface BuildResult { project: Project; bundled: string; verification: Verification; rounds: number; engine: string; history: Array<{ round: number; failed: string[] }> }

const ALLOWED_EXT = /\.(html|css|js|json|svg|txt|md)$/i;
const MAX_FILE = 400_000, MAX_TOTAL = 1_500_000, MAX_FILES = 30;
const MIME: Record<string, string> = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8' };
const ORIGIN = 'http://build.local';

/** Rejects unsafe or unusable output before anything runs. */
export function checkProject(p: Project): string[] {
  const e: string[] = []; if (!p || !Array.isArray(p.files)) return ['no files'];
  if (!p.files.some((f) => f.path === 'index.html')) e.push('index.html is missing');
  if (p.files.length > MAX_FILES) e.push(`too many files (${p.files.length} > ${MAX_FILES})`);
  let total = 0; const seen = new Set<string>();
  for (const f of p.files) {
    const ok = typeof f.path === 'string' && /^[A-Za-z0-9_\-][A-Za-z0-9_\-./]*$/.test(f.path) && !f.path.includes('..') && !f.path.startsWith('/') && ALLOWED_EXT.test(f.path);
    if (!ok) e.push(`unsafe or unsupported file path: ${String(f.path).slice(0, 60)}`); if (seen.has(f.path)) e.push(`duplicate file: ${f.path}`); seen.add(f.path);
    const n = Buffer.byteLength(String(f.content ?? '')); total += n; if (n > MAX_FILE) e.push(`${f.path} is too large`);
  }
  if (total > MAX_TOTAL) e.push('project is too large');
  return e;
}

/** Inlines local stylesheets and classic scripts so the whole project previews as one sandboxed HTML document. */
export function bundle(p: Project): string {
  const by = new Map(p.files.map((f) => [f.path.replace(/^\.\//, ''), f.content]));
  let html = by.get('index.html') || '';
  html = html.replace(/<link\b[^>]*\brel=["']?stylesheet["']?[^>]*>/gi, (tag) => { const m = tag.match(/\bhref=["']([^"']+)["']/i); const css = m && !/^[a-z]+:|^\/\//i.test(m[1]) ? by.get(m[1].replace(/^\.\//, '')) : undefined; return css === undefined ? tag : `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`; });
  html = html.replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, a, src, b) => { if (/^[a-z]+:|^\/\//i.test(src)) return tag; const js = by.get(src.replace(/^\.\//, '')); return js === undefined ? tag : `<script${a}${b}>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`; });
  return html;
}

// ---- headless verification ----
const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));
const VENDOR = /^https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@[^/]+\/(.+)$/;
let threeDir: string | null | undefined;
function threeRoot(): string | null {
  if (threeDir !== undefined) return threeDir; threeDir = null;
  try { let d = path.dirname(nodeReq().resolve('three')); for (let i = 0; i < 4; i++) { const pj = path.join(d, 'package.json'); if (fs.existsSync(pj) && JSON.parse(fs.readFileSync(pj, 'utf8')).name === 'three') { threeDir = d; break; } d = path.dirname(d); } } catch { /* not installed */ }
  if (!threeDir) { const d = path.join(process.cwd(), 'node_modules', 'three'); if (fs.existsSync(path.join(d, 'build'))) threeDir = d; }
  return threeDir;
}
export function vendorFile(url: string): string | null {
  const m = url.match(VENDOR); if (!m || m[1].includes('..')) return null;
  try { const root = threeRoot(); if (!root) return null; const f = path.join(root, m[1].split('?')[0]); return f.startsWith(root) && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; } catch { return null; }
}
function pngStats(buf: Buffer) {
  try { const { PNG } = nodeReq()('pngjs'); const png = PNG.sync.read(buf); const colors = new Set<number>(); let sum = 0, sq = 0, n = 0;
    for (let y = 0; y < png.height; y += 8) for (let x = 0; x < png.width; x += 8) { const i = (y * png.width + x) * 4; const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2]; colors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)); const l = 0.299 * r + 0.587 * g + 0.114 * b; sum += l; sq += l * l; n++; }
    const mean = sum / n; return { colors: colors.size, std: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
  } catch { return { colors: 99, std: 99 }; }
}
let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>) => { const r = chain.then(fn, fn); chain = r.catch(() => undefined); return r; };

export async function verifyProject(p: Project, opts: { timeoutMs?: number } = {}): Promise<Verification> {
  return serial(async () => {
    const t0 = Date.now(); const results: CheckResult[] = []; const errors: string[] = []; const bin = chromiumPath();
    if (!bin) return { ok: false, results: [{ name: 'browser available', ok: false, detail: 'no Chromium on this host', source: 'engine' }], errors: ['no Chromium on this host'], ms: 0 };
    const files = new Map(p.files.map((f) => [f.path.replace(/^\.\//, ''), f.content])); let browser: any;
    try {
      const { chromium } = nodeReq()('playwright-core'); browser = await chromium.launch({ executablePath: bin, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'], timeout: 30_000 });
      const run = async (viewport: { width: number; height: number }, withChecks: boolean) => {
        const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: viewport.width < 600, serviceWorkers: 'block', acceptDownloads: false });
        const page = await ctx.newPage(); const local: string[] = [];
        page.on('pageerror', (e: any) => local.push(`page error: ${String(e?.message || e).slice(0, 200)}`));
        page.on('console', (m: any) => { if (m.type() === 'error' && !/favicon/i.test(m.text())) local.push(`console error: ${m.text().slice(0, 200)}`); });
        page.on('dialog', (d: any) => d.dismiss().catch(() => undefined));
        await ctx.route('**/*', async (r: any) => {
          const u = r.request().url(); if (u.startsWith(`${ORIGIN}/`)) { const key = decodeURIComponent(new URL(u).pathname.slice(1) || 'index.html'); const body = files.get(key); if (body === undefined) return r.fulfill({ status: 404, body: 'not found' }); return r.fulfill({ status: 200, body, headers: { 'content-type': MIME[key.split('.').pop()!.toLowerCase()] || 'text/plain' } }); }
          const v = vendorFile(u); if (v !== null) return r.fulfill({ status: 200, body: v, headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' } });
          if (u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); return r.abort();
        });
        await page.goto(`${ORIGIN}/index.html`, { waitUntil: 'load', timeout: opts.timeoutMs ?? 20_000 }); await page.waitForTimeout(700);
        const shot: Buffer = await page.screenshot({ type: 'png', fullPage: false });
        const info = await page.evaluate(() => ({ title: document.title, sw: document.documentElement.scrollWidth, iw: window.innerWidth, text: (document.body?.innerText || '').trim().length, canvases: document.querySelectorAll('canvas').length }));
        const checks: CheckResult[] = [];
        if (withChecks) for (const c of p.checks.slice(0, 12)) {
          try { const v = await Promise.race([page.evaluate(`(async () => { ${c.js} \n})()`), new Promise((_, rej) => setTimeout(() => rej(new Error('check timed out after 6 s')), 6000))]); checks.push({ name: c.name, ok: !!v, detail: v ? 'passed' : `returned ${JSON.stringify(v)?.slice(0, 60)}`, source: 'author' }); }
          catch (e: any) { checks.push({ name: c.name, ok: false, detail: String(e?.message || e).split('\n')[0].slice(0, 200), source: 'author' }); }
        }
        await ctx.close(); return { shot, info, checks, errs: local };
      };
      const d = await run({ width: 1280, height: 800 }, true); const m = await run({ width: 390, height: 844 }, false);
      errors.push(...new Set([...d.errs, ...m.errs]));
      const st = pngStats(d.shot); const blank = st.colors < 4 && st.std < 3 && d.info.text < 5;
      results.push({ name: 'loads without JavaScript errors', ok: errors.length === 0, detail: errors.length ? errors.slice(0, 3).join(' | ') : 'no page or console errors on desktop or phone', source: 'engine' });
      results.push({ name: 'shows something (not a blank screen)', ok: !blank, detail: `${st.colors} colour groups, contrast ${st.std.toFixed(1)}, ${d.info.text} characters of text, ${d.info.canvases} canvas`, source: 'engine' });
      results.push({ name: 'fits a phone screen (no sideways scroll at 390 px)', ok: m.info.sw <= m.info.iw + 1, detail: `content width ${m.info.sw}px in a ${m.info.iw}px screen`, source: 'engine' });
      results.push({ name: 'has a page title', ok: !!d.info.title.trim(), detail: d.info.title.trim().slice(0, 60) || 'empty <title>', source: 'engine' });
      results.push(...d.checks);
      return { ok: results.every((r) => r.ok), results, errors, desktop: d.shot, mobile: m.shot, ms: Date.now() - t0 };
    } catch (e: any) {
      const msg = String(e?.message || e).split('\n')[0].slice(0, 200); return { ok: false, results: [...results, { name: 'page loads', ok: false, detail: msg, source: 'engine' }], errors: [...errors, msg], ms: Date.now() - t0 };
    } finally { try { await browser?.close(); } catch { /* closed */ } }
  });
}

// ---- generation ----
export const PROJECT_SCHEMA: Schema = { type: 'object', required: ['title', 'kind', 'summary', 'files', 'checks'], properties: {
  title: { type: 'string', maxLength: 120 }, kind: { type: 'string', maxLength: 40 }, summary: { type: 'string', maxLength: 2000 },
  files: { type: 'array', maxItems: MAX_FILES, items: { type: 'object', required: ['path', 'content'], properties: { path: { type: 'string', maxLength: 120 }, content: { type: 'string' } } } },
  checks: { type: 'array', maxItems: 12, items: { type: 'object', required: ['name', 'js'], properties: { name: { type: 'string', maxLength: 140 }, js: { type: 'string', maxLength: 4000 } } } } } };

export const BUILD_SYSTEM = `You are Prime Agent's build engine: a senior product engineer and designer who ships complete, working, polished software on the first attempt.
Deliver the actual thing the user asked for, fully working, never a mock-up, outline or explanation.
FILES: "index.html" is the entry. Optional style.css, app.js and other .js/.css/.svg/.json files. Relative paths only. Load your own scripts with classic <script src="..."></script> tags (no ES-module imports between your own files).
NETWORK: the result must work offline. No external images, fonts, APIs or CDNs, except three.js for 3D via <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script> and a <script type="module"> inline in index.html. Draw graphics with CSS, SVG or canvas.
QUALITY: real, specific content tailored to the request (no lorem ipsum, no "coming soon", no placeholder buttons). Every visible control works. Responsive from 360px to 1440px with NO horizontal scrolling. A distinctive, coherent visual design (palette, spacing, system font stack). Accessible: labels on inputs, buttons with text or aria-label, visible focus. Wrap localStorage in try/catch. No alert/confirm/prompt dialogs.
GAMES: start screen, keyboard AND touch controls, score, difficulty that rises, game over and restart, requestAnimationFrame loop, pause when the tab is hidden.
APPS/TOOLS: input validation with clear messages, empty states, correct maths.
CHECKS: write 3 to 8 behaviour checks. Each "js" is the BODY of an async function that runs in the page after load and returns true only if a core feature really works, by interacting: set input values and dispatch 'input'/'change' events, call element.click(), await new Promise(r => setTimeout(r, 150)), then assert on the DOM or state. Never return true unconditionally.
Output JSON only: {"title","kind","summary","files":[{"path","content"}],"checks":[{"name","js"}]}.`;

const repairPrompt = (req: string, p: Project, v: Verification) => `ORIGINAL REQUEST:\n${req}\n\nYour previous build FAILED these checks in a real browser:\n${v.results.filter((r) => !r.ok).map((r) => `- ${r.name}: ${r.detail}`).join('\n')}\n${v.errors.length ? `Errors:\n${v.errors.slice(0, 8).map((e) => `- ${e}`).join('\n')}\n` : ''}\nCURRENT FILES:\n${p.files.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n\n').slice(0, 120_000)}\n\nFix the root cause (do not weaken or delete a check to make it pass; only correct a check if it is genuinely wrong). Return the COMPLETE corrected project as the same JSON shape.`;

export interface BuildOpts { router?: ModelRouter | null; base?: Project; lessons?: string[]; exemplar?: { request: string; index: string; files: Array<{ path: string; bytes: number }> } | null; maxRepairs?: number; onStep?: (name: string, detail: string) => void; verify?: typeof verifyProject }
export async function buildProject(request: string, o: BuildOpts = {}): Promise<BuildResult> {
  const say = o.onStep || (() => undefined); const verify = o.verify || verifyProject; const history: BuildResult['history'] = [];
  const req = request.trim().slice(0, 6000); if (req.length < 4) throw new Error('Describe what to build.');
  const hasModel = !!o.router && o.router.candidates({ prompt: req }).length > 0;
  let project: Project | null = null; let engine = ''; let modelUsable = hasModel;
  const system = BUILD_SYSTEM + (o.lessons?.length ? `\nLESSONS FROM YOUR OWN PAST BUILDS (each one fixed a real failure):\n${o.lessons.map((l) => `- ${l}`).join('\n')}` : '') + (o.exemplar ? `\nREFERENCE: a similar earlier request ("${o.exemplar.request.slice(0, 160)}") passed every check with files ${o.exemplar.files.map((f) => f.path).join(', ')}. Its index.html began:\n${o.exemplar.index.slice(0, 2500)}\nUse it only as a structural reference; build what THIS request asks.` : '');
  if (hasModel) {
    say('Plan and write', o.base ? 'asking the model to change the existing project' : 'asking the model for a complete project');
    const prompt = o.base ? `Here is an existing working project:\n${o.base.files.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n\n').slice(0, 120_000)}\n\nExisting behaviour checks (keep them passing unless the change makes one obsolete):\n${JSON.stringify(o.base.checks).slice(0, 8000)}\n\nApply this change and return the COMPLETE updated project:\n${req}` : `Build this:\n${req}`;
    try { const r = await o.router!.route({ prompt, system, schema: PROJECT_SCHEMA, difficulty: 'hard', needs: ['long'] }); project = r.json as Project; engine = r.model; }
    catch (e: any) { modelUsable = false; const why = String(e?.message || e).replace(/\s+/g, ' ').slice(0, 220); history.push({ round: 0, failed: [`AI model unavailable: ${why}`] }); say('Plan and write', `no AI model answered (${why.slice(0, 120)}); switching to the built-in engine`); }
  }
  if (!project) {
    if (o.base) throw new Error('Changing an existing build needs a working AI model, and none answered. Add any free key (GEMINI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY or OPENROUTER_API_KEY) on the server; the Prime Builder panel lists each sign-up link.');
    project = templateFor(req); engine = hasModel ? 'built-in template (the AI model did not answer)' : 'built-in template (no AI model configured)'; say('Plan and write', `built-in ${project.kind} template used`);
  }
  let problems = checkProject(project); if (problems.length) throw new Error(`The generated project is unsafe or incomplete: ${problems.slice(0, 3).join('; ')}`);
  let v = await verify(project); let round = 0; history.push({ round, failed: v.results.filter((r) => !r.ok).map((r) => r.name) }); say('Test in a real browser', `${v.results.filter((r) => r.ok).length}/${v.results.length} checks passed`);
  const max = o.maxRepairs ?? 3;
  while (!v.ok && modelUsable && round < max) {
    round++; say('Repair', `round ${round}: fixing ${v.results.filter((r) => !r.ok).length} failing check(s)`);
    try {
      const r = await o.router!.route({ prompt: repairPrompt(req, project, v), system, schema: PROJECT_SCHEMA, difficulty: 'hard', needs: ['long'] });
      const next = r.json as Project; problems = checkProject(next); if (problems.length) { history.push({ round, failed: problems }); continue; }
      // a repair may not silently drop the behaviour checks it was asked to satisfy
      if (next.checks.length < Math.min(3, project.checks.length)) next.checks = project.checks;
      const nv = await verify(next); history.push({ round, failed: nv.results.filter((x) => !x.ok).map((x) => x.name) });
      if (nv.results.filter((x) => x.ok).length >= v.results.filter((x) => x.ok).length) { project = next; v = nv; engine = r.model; }
      say('Test in a real browser', `${v.results.filter((x) => x.ok).length}/${v.results.length} checks passed`);
    } catch (e: any) { history.push({ round, failed: [`repair request failed: ${String(e?.message || e).slice(0, 120)}`] }); }
  }
  return { project, bundled: bundle(project), verification: v, rounds: round, engine, history };
}
