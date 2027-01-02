import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { chromiumPath } from './pdfEngine.js';
import { templateFor } from './buildTemplates.js';
import { withContext } from './browserPool.js';
import type { ModelTeam } from './modelTeam.js';
import type { MethodLibrary } from './methods.js';
import { fairMark } from './pro.js';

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
export interface Verification { /** Nobody could try it out; that is not a fault of the app. */ untested?: boolean; ok: boolean; results: CheckResult[]; errors: string[]; desktop?: Buffer; mobile?: Buffer; ms: number }
export interface BuildResult { project: Project; bundled: string; verification: Verification; rounds: number; engine: string; history: Array<{ round: number; failed: string[] }>; /** What an independent reviewer thought of the code. */ review?: { first: number | null; final: number; left: string[] } }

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
  const deferred:string[]=[]
  html = html.replace(/<script\b([^>]*?)\ssrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag,a,src,b)=>{
    if(/^[a-z]+:|^\/\//i.test(src))return tag
    const js=by.get(src.split(/[?#]/)[0].replace(/^\.?\//,''))
    if(js===undefined)return tag
    const attrs=a+b
    const script='<script'+attrs+'>\n'+js.replace(/<\/script/gi,'<\\/script')+'\n</script>'
    if(/\sdefer\b/i.test(attrs)&&!/\btype\s*=\s*["']?module/i.test(attrs)){deferred.push(script);return ''}
    return script
  })
  if(!deferred.length)return html
  const pos=html.toLowerCase().lastIndexOf('</body>')
  return pos<0?html+deferred.join('\n'):html.slice(0,pos)+deferred.join('\n')+html.slice(pos);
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
    const files = new Map(p.files.map((f) => [f.path.replace(/^\.\//, ''), f.content]));
    try {
      const run = async (viewport: { width: number; height: number }, withChecks: boolean) => {
        return withContext('webgl', { viewport, deviceScaleFactor: 1, hasTouch: viewport.width < 600, serviceWorkers: 'block', acceptDownloads: false }, async (ctx: any) => {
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
          try { const v = await Promise.race([page.evaluate(`(async () => { ${checkBody(c.js)} \n})()`), new Promise((_, rej) => setTimeout(() => rej(new Error('check timed out after 6 s')), 6000))]); checks.push({ name: c.name, ok: !!v, detail: checkResult(v), source: 'author' }); }
          catch (e: any) { checks.push({ name: c.name, ok: false, detail: String(e?.message || e).split('\n')[0].slice(0, 200), source: 'author' }); }
        }
        return { shot, info, checks, errs: local }; });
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
    }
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

// ---- the team way: plan, write real files, review, repair only what is wrong ----
const SPEC: Schema = { type: 'object', required: ['title', 'features'], properties: { title: { type: 'string', maxLength: 100 }, kind: { type: 'string', maxLength: 40 }, summary: { type: 'string', maxLength: 600 },
  features: { type: 'array', maxItems: 12, items: { type: 'object', required: ['name', 'works_when'], properties: { name: { type: 'string', maxLength: 100 }, works_when: { type: 'string', maxLength: 300 } } } },
  screens: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 240 } }, look: { type: 'object', properties: { idea: { type: 'string', maxLength: 300 }, colours: { type: 'array', maxItems: 7, items: { type: 'string', maxLength: 60 } }, type: { type: 'string', maxLength: 160 }, detail: { type: 'string', maxLength: 240 } } },
  care: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 240 } }, methods: { type: 'array', maxItems: 3, items: { type: 'string', maxLength: 60 } } } } as any;
/**
 * A check is the body of a function that returns true. Models often write the whole function around it, or a call of it, and forget that nobody calls or
 * returns it: a correct app then failed every check. This puts those forms right; a check that reports faults by throwing passes when it throws nothing.
 */
export function checkBody(js: string): string {
  const s = js.trim().replace(/;+\s*$/, ''); const call = /\)\s*\(\s*\)$/.test(s);
  if (/^(?:async\b\s*)?function\b/.test(s) || /^(?:async\b\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>/.test(s)) return `return await (${s})();`;
  if (/^(?:await\s+)?\(\s*(?:async\b\s*)?(?:function\b|\([^()]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/.test(s)) return call ? `return ${/^await\b/.test(s) ? '' : 'await '}${s};` : /\)$/.test(s) ? `return await ${s}();` : js;
  if (!/\breturn\b/.test(s)) return /\bthrow\b|\bassert\b/.test(s) ? `${s};\nreturn true;` : /[;\n]/.test(s) ? js : `return (${s});`;
  return js;
}
export const checkResult = (v: unknown) => (v ? 'passed' : v === undefined ? 'the check returned nothing: its last statement has to be "return" with true or false' : `returned ${JSON.stringify(v)?.slice(0, 60)}`);
const FILES = `HOW TO HAND OVER: plain text, no JSON around it, no comments before or after. Every file begins with a line of exactly this form, followed by its complete content:
=== index.html ===
Use index.html, style.css and app.js (more .js files when it helps). Then the checks as a JSON list:
=== checks.json ===
[{"name": "...", "js": "document.getElementById('add').click(); await new Promise(r => setTimeout(r, 150)); return document.querySelectorAll('li').length === 1;"}]
"js" holds statements only, with no function around them, and ends with a return. It never loads the page again and never leaves it: to prove that something is saved, read localStorage.
and as the very last line:
=== end ===`;
/** Reads the files of an answer. Code does not have to be squeezed into JSON, which is where long programs used to break. */
export function readFiles(text: string): { files: ProjectFile[]; checks: Check[] | null; complete: boolean } {
  const files: ProjectFile[] = []; let checks: Check[] | null = null; const t = text.replace(/\r/g, ''); const re = /^[ \t]*(?:#+ *)?\**={3,} *`?([A-Za-z0-9_][A-Za-z0-9_\-./]*)`? *={3,}\**[ \t]*$/gm; const marks = [...t.matchAll(re)];
  marks.forEach((m, i) => { const name = m[1].replace(/^\.\//, ''); let body = t.slice(m.index! + m[0].length, marks[i + 1]?.index ?? t.length).trim(); const f = /^```[\w-]*\n([\s\S]*?)\n?```\s*$/.exec(body); if (f) body = f[1]; if (/^end$/i.test(name)) return;
    if (/checks\.json$/i.test(name)) { try { const j = JSON.parse(body); if (Array.isArray(j)) checks = j.filter((c) => c && typeof c.js === 'string' && typeof c.name === 'string').slice(0, 12).map((c) => ({ name: c.name.slice(0, 140), js: c.js.slice(0, 4000) })); } catch { /* written again on repair */ } return; }
    if (body) files.push({ path: name, content: `${body}\n` }); });
  if (!files.length) { const h = /```html\n([\s\S]*?)\n```/i.exec(t)?.[1] ?? (/^\s*<!doctype html/i.test(t) ? t : ''); if (h) files.push({ path: 'index.html', content: h }); else try { const j = JSON.parse(t.replace(/^```(?:json)?\s*|\s*```$/g, '')); if (Array.isArray(j?.files)) return { files: j.files, checks: Array.isArray(j.checks) ? j.checks : null, complete: true }; } catch { /* not that form either */ } }
  const page = files.find((f) => f.path === 'index.html'); return { files, checks, complete: marks.some((m) => /^end$/i.test(m[1])) || (!!page && /<\/html>/i.test(page.content) && checks !== null) };
}
const merge = (p: Project, next: { files: ProjectFile[]; checks: Check[] | null }): Project => { const by = new Map(p.files.map((f) => [f.path, f])); for (const f of next.files) by.set(f.path, f); return { ...p, files: [...by.values()], checks: next.checks && next.checks.length >= Math.min(3, p.checks.length) ? next.checks : p.checks }; };
const show = (p: Project, max = 90_000) => `${p.files.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n')}\n=== checks.json ===\n${JSON.stringify(p.checks)}`.slice(0, max);

async function buildWithTeam(req: string, o: BuildOpts & { team: ModelTeam }, system: string): Promise<BuildResult> {
  const say = o.onStep || (() => undefined); const now = o.onNow || (() => undefined); now(o.base ? 'Reading the project' : 'Planning'); const verify = o.verify || verifyProject; const team = o.team; const history: BuildResult['history'] = []; const lib = o.methods; const used = new Set<string>();
  // 1. plan
  const near = lib?.find(`${req} web app page`, 7).map((f) => f.method).filter((m) => ['code', 'design', 'trading', 'data', 'teaching', 'growth'].includes(m.group)) ?? []; const offer = [...new Map([...near, ...['single-page-web-app', 'frontend-design-direction', 'game-design'].map((id) => lib?.get(id)).filter((m): m is NonNullable<typeof m> => !!m)].map((m) => [m.id, m])).values()];
  let spec: any = null; if (!o.base) try { const r = await team.ask('plan', { schema: SPEC, temperature: 0.3, system: `You plan a small product that one person will use at once: a page that runs in the browser without a server. Reply with JSON. "features": what it must be able to do, each with "works_when", a test that a stranger can do by clicking and typing. Include everything asked for, and the two or three things that turn a demo into a tool (for example saving, undo, export, useful defaults). "screens": what is on them, in the order of use. "look": one clear idea that fits the subject, 4 to 6 colours as hex with their use and readable contrast, type, one memorable detail; not the usual template look. "care": wrong inputs, empty states, limits and numbers with units that must be right. "methods": at most 3 ids from the list.`, prompt: `REQUEST\n${req}\n\nMETHODS\n${offer.map((m) => `- ${m.id}: ${m.about.slice(0, 120)}`).join('\n')}` }, { hedge: 5_000, within: 26_000, patience: 8_000 }); spec = r.json; used.add(r.model); say('Plan', `${spec.features.length} features: ${spec.features.map((f: any) => f.name).join(', ').slice(0, 220)}`); } catch { say('Plan', 'going straight to the code'); }
  const ids = [...new Set([...(spec?.methods ?? []).filter((id: string) => offer.some((m) => m.id === id)), 'single-page-web-app'])].slice(0, 3) as string[]; const how = lib ? (await Promise.all(ids.map((id) => lib.excerpt(id, req, 3200)))).filter(Boolean).join('\n\n') : ''; const wanted = spec ? `\n\nTHE PLAN (carry out all of it)\n${JSON.stringify(spec, null, 1).slice(0, 7000)}` : '';
  const rules = `${system.replace(/Output JSON only:[^\n]*/, '')}\nTODAY: ${new Date().toISOString().slice(0, 10)}. Example data uses recent dates.\n${FILES}${how ? `\n\nHOW PROFESSIONALS DO THIS\n${how}` : ''}`;
  // 2. write
  let project: Project | null = o.base ?? null; let engine = ''; let writer = ''; let model = ''; now(o.base ? 'Writing the change' : 'Writing the code');
  for (let n = 0; n < 2 && !engine; n++) {
    const r = await team.ask('code', { system: rules, temperature: 0.4, prompt: o.base ? `THE EXISTING PROJECT\n${show(o.base)}\n\nCHANGE IT LIKE THIS\n${req}\n\nHand over only the files that change, each complete, and checks.json with the old checks that still apply plus one for the change.` : `BUILD THIS\n${req}${wanted}\n\nWrite the complete project now.` }, n ? { avoid: [writer], not: [model] } : {});
    writer = r.maker; model = r.model; const got = readFiles(r.text); if (o.base ? got.files.length : got.complete && got.files.some((f) => f.path === 'index.html')) { project = o.base ? merge(o.base, got) : { title: spec?.title || /<title>([^<]+)/i.exec(got.files[0].content)?.[1] || req.slice(0, 60), kind: spec?.kind || 'app', summary: spec?.summary || req.slice(0, 200), files: got.files, checks: got.checks ?? [] }; engine = model = r.model; used.add(r.model); } else say('Write', 'the code was not complete; another model writes it');
  }
  if (!project || !engine) throw new Error('No AI model delivered a complete project.'); const bad = checkProject(project); if (bad.length) throw new Error(`The generated project is unsafe or incomplete: ${bad.slice(0, 3).join('; ')}`); say('Write', `${project.files.length} files, ${Math.round(project.files.reduce((a, f) => a + f.content.length, 0) / 1024)} KB`);
  // Something to look at and use now. Everything below only makes it better.
  o.onDraft?.(project, 0); now(`Trying ${project.checks.length ? 'every feature' : 'it'} out and having the code reviewed`);
  // 3. read and test at the same time
  const read = async (p: Project): Promise<{ mark: number; faults: { where: string; what: string; fix: string; must: boolean }[] } | null> => { try {
    const r = await team.ask('review', { needs: ['long'], temperature: 0.1, maxMs: 90_000, schema: { type: 'object', required: ['mark', 'faults'], properties: { mark: { type: 'number' }, faults: { type: 'array', maxItems: 10, items: { type: 'object', required: ['what', 'fix'], properties: { where: { type: 'string', maxLength: 200 }, what: { type: 'string', maxLength: 400 }, fix: { type: 'string', maxLength: 500 }, must: { type: 'boolean' } } } } } } as any, system: `You are a senior engineer and designer who accepts finished web apps. Read the code against the request and the plan, and go through each feature as a user would. Reply with JSON: "mark" 0 to 10 (5 = a usual demo, 7 = good, 9 = people would pay for it) and "faults", most serious first: features that are missing, not connected or only pretend to work; wrong calculations (recalculate one example); inputs that break it; states nobody can leave; text that is hard to read; layout that breaks at 360 px; a look that ignores the plan. "where" names file and function or element, "fix" says exactly what to change, "must" is true when it has to be repaired. Only faults you can prove from the code.`, prompt: `REQUEST\n${req}${wanted}\n\nTHE PROJECT\n${show(p)}` }, { avoid: [writer], not: [model], within: 150_000, hedge: 45_000 }); used.add(r.model); const v = r.json as any; const faults = v.faults.map((f: any) => ({ where: String(f.where ?? ''), what: String(f.what), fix: String(f.fix), must: f.must !== false })); return { mark: fairMark(Number(v.mark) || 0, faults), faults }; } catch { return null; } };
  let [v, seen] = await Promise.all([verify(project), read(project)]); const failed = (x: Verification) => x.results.filter((y) => !y.ok); /** What does not work in the browser counts, whatever the reviewer read in the code. */ const honest = (m: number, x: Verification) => (!x.untested && x.results.length && failed(x).length ? Math.round(Math.min(m, 2 + 5 * (1 - failed(x).length / x.results.length)) * 10) / 10 : m); if (seen) seen.mark = honest(seen.mark, v); history.push({ round: 0, failed: failed(v).map((x) => x.name) }); const firstMark = seen?.mark ?? null;
  const told = () => say('Test in a real browser', v.untested ? 'not tried out: the page was closed' : `${v.results.length - failed(v).length}/${v.results.length} checks passed`); told(); if (seen) say('Review', `${seen.mark.toFixed(1)} of 10, ${seen.faults.length} thing${seen.faults.length === 1 ? '' : 's'} to improve`); if (seen) team.mark('code', model, seen.mark);
  // 4. repair what the browser and the reviewer found
  let round = 0; const max = o.maxRepairs ?? 3; let todo = seen?.faults ?? []; let mark = firstMark;
  while (round < max && ((!v.ok && !v.untested) || (round < 2 && todo.some((f) => f.must)))) {
    round++; now('Repairing what the test and the review found'); say('Repair', `round ${round}: ${failed(v).length} failed check${failed(v).length === 1 ? '' : 's'}${todo.length ? `, ${todo.length} points of the review` : ''}`);
    try {
      const r = await team.ask(round === 1 ? 'code' : 'improve', { system: rules, temperature: 0.2, maxMs: 280_000, prompt: `REQUEST\n${req}${wanted}\n\nTHE PROJECT\n${show(project)}\n\n${failed(v).length || v.errors.length ? `THESE CHECKS FAILED IN A REAL BROWSER\n${failed(v).map((x) => `- ${x.name}: ${x.detail}`).join('\n')}${v.errors.length ? `\nErrors:\n${v.errors.slice(0, 8).map((e) => `- ${e}`).join('\n')}` : ''}\nFix the cause; correct a check only when the check itself is wrong.\n\n` : ''}${todo.length ? `A REVIEWER FOUND\n${todo.map((f, i) => `${i + 1}. ${f.must ? '' : '(if possible) '}${f.where}: ${f.what} → ${f.fix}`).join('\n')}\n\n` : ''}Hand over only the files that change, each one complete, and checks.json when a check has to be added or corrected.` }); used.add(r.model);
      const got = readFiles(r.text); if (!got.files.length && !got.checks) { history.push({ round, failed: ['the repair contained no files'] }); continue; } const next = merge(project, got); const wrong = checkProject(next); if (wrong.length) { history.push({ round, failed: wrong }); continue; }
      const nv = await verify(next); history.push({ round, failed: failed(nv).map((x) => x.name) }); const good = (x: Verification) => x.results.length - failed(x).length; /** By the part that works, not by the number of faults: a test that could not even start has only one. */ const share = (x: Verification) => good(x) / Math.max(1, x.results.length);
      if (nv.ok || share(nv) >= share(v)) { project = next; v = nv; engine = r.model; o.onDraft?.(project, round); if (todo.length) { const again = round < max ? await read(next) : null; todo = again?.faults ?? []; if (again) { mark = again.mark = honest(again.mark, nv); say('Review', `now ${again.mark.toFixed(1)} of 10`); } } } else todo = [];
      told();
    } catch (e: any) { history.push({ round, failed: [`repair request failed: ${String(e?.message || e).slice(0, 120)}`] }); }
  }
  await team.save(); return { project, bundled: bundle(project), verification: v, rounds: round, engine, history, review: mark === null ? undefined : { first: firstMark, final: mark, left: todo.filter((f) => f.must).slice(0, 4).map((f) => f.what) } };
}

export interface BuildOpts { /** All connected models, each with the job it does best. */ team?: ModelTeam; methods?: MethodLibrary; router?: ModelRouter | null; base?: Project; lessons?: string[]; exemplar?: { request: string; index: string; files: Array<{ path: string; bytes: number }> } | null; maxRepairs?: number; onStep?: (name: string, detail: string) => void; /** What is being done at this moment. */ onNow?: (text: string) => void; /** A version that can be used while the rest is still going on. */ onDraft?: (p: Project, round: number) => void; verify?: typeof verifyProject }
export async function buildProject(request: string, o: BuildOpts = {}): Promise<BuildResult> {
  const say = o.onStep || (() => undefined); const verify = o.verify || verifyProject; const history: BuildResult['history'] = [];
  const req = request.trim().slice(0, 6000); if (req.length < 4) throw new Error('Describe what to build.');
  const hasModel = !!o.router && o.router.candidates({ prompt: req }).length > 0;
  let project: Project | null = null; let engine = ''; let modelUsable = hasModel;
  const system = BUILD_SYSTEM + (o.lessons?.length ? `\nLESSONS FROM YOUR OWN PAST BUILDS (each one fixed a real failure):\n${o.lessons.map((l) => `- ${l}`).join('\n')}` : '') + (o.exemplar ? `\nREFERENCE: a similar earlier request ("${o.exemplar.request.slice(0, 160)}") passed every check with files ${o.exemplar.files.map((f) => f.path).join(', ')}. Its index.html began:\n${o.exemplar.index.slice(0, 2500)}\nUse it only as a structural reference; build what THIS request asks.` : '');
  if (hasModel && o.team) try { return await buildWithTeam(req, { ...o, team: o.team }, system); } catch (e: any) { history.push({ round: 0, failed: [`the team could not finish: ${String(e?.message || e).slice(0, 160)}`] }); say('Plan and write', 'one model takes over'); }
  if (hasModel) {
    say('Plan and write', o.base ? 'asking the model to change the existing project' : 'asking the model for a complete project');
    const prompt = o.base ? `Here is an existing working project:\n${o.base.files.map((f) => `=== ${f.path} ===\n${f.content}`).join('\n\n').slice(0, 120_000)}\n\nExisting behaviour checks (keep them passing unless the change makes one obsolete):\n${JSON.stringify(o.base.checks).slice(0, 8000)}\n\nApply this change and return the COMPLETE updated project:\n${req}` : `Build this:\n${req}`;
    try { const r = await o.router!.route({ prompt, system, schema: PROJECT_SCHEMA, difficulty: 'hard', needs: ['long'], maxMs: 170_000 }); project = r.json as Project; engine = r.model; }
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
      const r = await o.router!.route({ prompt: repairPrompt(req, project, v), system, schema: PROJECT_SCHEMA, difficulty: 'hard', needs: ['long'], maxMs: 170_000 });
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
