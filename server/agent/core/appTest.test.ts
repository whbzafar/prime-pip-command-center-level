import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { AppTestDesk, testPage, toVerification } from './appTest';
import { buildProject, readFiles, type Project, checkBody } from './buildEngine';
import { ModelTeam } from './modelTeam';
import { ModelRouter, type ModelRequest } from './modelRouter';
import { MethodLibrary } from './methods';
import { chromiumPath } from './pdfEngine';

const page = (js: string, body = '<h1>Lot size</h1><label>Risk <input id="risk" value="1"></label><button id="go">Work it out</button><output id="out"></output>') => `<!doctype html><html><head><title>Lot size</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="style.css"></head><body>${body}<script src="app.js"></script></body></html>`;
const project = (js: string, checks = [{ name: 'calculates', js: "document.getElementById('go').click(); await new Promise(r => setTimeout(r, 50)); return document.getElementById('out').textContent === '2';" }]): Project => ({ title: 'Lot size', kind: 'tool', summary: 's', files: [{ path: 'index.html', content: page(js) }, { path: 'style.css', content: 'body{margin:0}' }, { path: 'app.js', content: js }], checks });
const GOOD = "document.getElementById('go').onclick = () => { document.getElementById('out').textContent = String(Number(document.getElementById('risk').value) * 2); };";

describe('reading the files of an answer', () => {
  it('reads plain files, also when a model wraps them in code marks, and knows when something is missing', () => {
    const a = readFiles('Here you are\n=== index.html ===\n```html\n<!doctype html><html></html>\n```\n**=== app.js ===**\nconst a = "=== not a file ===";\n=== checks.json ===\n[{"name":"x","js":"return true"}]\n=== end ==='); expect(a.files.map((f) => f.path)).toEqual(['index.html', 'app.js']); expect(a.files[0].content).toBe('<!doctype html><html></html>\n'); expect(a.files[1].content).toContain('=== not a file ==='); expect(a.checks).toEqual([{ name: 'x', js: 'return true' }]); expect(a.complete).toBe(true);
    expect(readFiles('=== index.html ===\n<!doctype html><html><body>and then it stop')).toMatchObject({ complete: false, checks: null }); expect(readFiles('```html\n<!doctype html><html></html>\n```').files[0].path).toBe('index.html'); expect(readFiles('{"files":[{"path":"index.html","content":"x"}],"checks":[]}').files).toHaveLength(1); expect(readFiles('sorry').files).toEqual([]);
  });
});

describe('testing an app in the person\'s own browser', () => {
  const frame = (more = {}) => ({ errors: [], title: 'T', sw: 390, iw: 390, text: 50, drawn: 0, ...more });
  it('hands the app out once, takes the result only for that job, and gives up quickly when no page is open', async () => {
    const desk = new AppTestDesk(40, 500); const wait = desk.test('u', project(GOOD)); expect(desk.next('someone')).toBeNull(); const job = desk.next('u')!; expect(desk.next('u')).toBeNull(); expect(job.html).toMatch(/Content-Security-Policy" content="default-src 'none'/); expect(desk.finish('someone', job.id, {})).toBe(false); expect(desk.finish('u', 'wrong', {})).toBe(false);
    expect(desk.finish('u', job.id, { desktop: frame({ checks: [{ ok: true, detail: 'passed', name: '<b>' }] }), phone: frame({ sw: 500 }) })).toBe(true); const v = (await wait)!; expect(v.ok).toBe(false); expect(v.results.map((r) => [r.name.slice(0, 11), r.ok])).toEqual([['loads witho', true], ['shows somet', true], ['fits a phon', false], ['has a page ', true], ['calculates', true]]);
    expect(await desk.test('u', project(GOOD))).toBeNull(); const lost = desk.test('u', project(GOOD)); const again = desk.next('u')!; desk.finish('u', again.id, { nonsense: 1 }); expect(await lost).toBeNull(); expect(toVerification({ desktop: frame({ errors: ['page error: x'] }) as any, phone: frame() as any }, 1).ok).toBe(false);
  });
  it('runs a check in whatever form the model wrote it', async () => {
    const F = Object.getPrototypeOf(async () => undefined).constructor; const run = (js: string) => new F(checkBody(js))();
    for (const js of ['return 1 === 1', 'async () => { return true; }', 'async () => {\n return true;\n};', '() => true', 'function () { return true; }', 'async function check() { return true; }', '(async () => { return true; })()', '(async () => { return true; })();', '(() => { return true; })', 'await (async () => true)()', '1 === 1', "if (1 !== 1) throw new Error('no');", 'const a = (() => 2)();\nreturn a === 2;', 'return (async () => true)();']) expect(await run(js), js).toBe(true);
    for (const js of ['async () => { return false; }', '() => 1 === 2', '(async () => false)()', '1 === 2']) expect(await run(js), js).toBe(false); await expect(run("if (1 === 1) throw new Error('really broken');")).rejects.toThrow(/really broken/); expect(await run('const a = 1; a === 1;')).toBeUndefined();
  });
  const bin = chromiumPath() || process.env.CHROME_PATH; (bin && fs.existsSync(bin) ? it : it.skip)('really runs it: finds errors, tries the checks, presses the buttons, and the app cannot reach the site or the network', async () => {
    const { build } = await import('esbuild'); const js = (await build({ stdin: { contents: "import { runAppTest } from './src/components/agent/appTester'; window.run = runAppTest;", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'iife', platform: 'browser', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' })).outputFiles[0].text;
    const { chromium } = await import('playwright-core'); const b = await chromium.launch({ executablePath: bin, args: ['--no-sandbox'] }); try {
      const p = await b.newPage(); await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Terminal</title><p>secret</p>' })); await p.goto('http://terminal.local/'); await p.addScriptTag({ content: js });
      const run = async (x: Project) => toVerification(await p.evaluate((j: any) => (window as any).run(j), { id: '1', html: testPage(x), checks: x.checks }) as any, 1);
      const good = await run(project(GOOD)); expect(good.results.filter((r) => !r.ok)).toEqual([]); expect(good.results[0].detail).toMatch(/1 buttons pressed/);
      const broken = await run(project("document.getElementById('nope').onclick = 1;")); expect(broken.ok).toBe(false); expect(broken.errors.join()).toMatch(/null/); expect(broken.results.at(-1)!.ok).toBe(false);
      const press = await run(project("document.getElementById('go').onclick = () => { missing(); };", [])); expect(press.errors.join()).toMatch(/missing is not defined/);
      const spy = await run(project(GOOD, [{ name: 'reads the site', js: "try { return !!parent.document.body.innerText; } catch { return false; }" }, { name: 'reads cookies', js: "try { return document.cookie !== undefined; } catch { return false; }" }, { name: 'reaches the network', js: "try { await fetch('http://terminal.local/api'); return true; } catch { return false; }" }])); expect(spy.results.slice(4).map((r) => r.ok)).toEqual([false, false, false]);
      const saves = await run(project("localStorage.setItem('n', '1'); document.getElementById('go').onclick = () => { if (confirm('Delete?')) localStorage.removeItem('n'); };", [{ name: 'saves and deletes', js: checkBody("async () => { const was = localStorage.getItem('n'); document.getElementById('go').click(); return was === '1' && localStorage.getItem('n') === null && localStorage.length === 0; }") }])); expect(saves.results.at(-1)).toMatchObject({ ok: true }); expect(saves.errors).toEqual([]);
      const silent = await run(project(GOOD, [{ name: 'says nothing', js: 'document.title;' }])); expect(silent.results.at(-1)!.detail).toMatch(/returned nothing/);
      expect(await p.evaluate(() => document.querySelectorAll('iframe').length)).toBe(0);
    } finally { await b.close(); }
  }, 90_000);
});

describe('building with the whole team', () => {
  const files = (js: string, checks = '[{"name":"calculates","js":"return true"}]') => `=== index.html ===\n${page('')}\n=== style.css ===\nbody{margin:0}\n=== app.js ===\n${js}\n=== checks.json ===\n${checks}\n=== end ===`;
  const team = (play: { code: (q: ModelRequest, n: number) => string; review: (q: ModelRequest, n: number) => any }) => { const log: string[] = []; const n = { code: 0, review: 0 }; const r = new ModelRouter(); for (const [id, maker] of [['openrouter:z-ai/glm-5.3:free', 'Z.ai'], ['groq:openai/gpt-oss-120b', 'OpenAI'], ['gemini:gemini-3.8-flash', 'Google']]) r.register({ id, provider: maker, maker, tier: 3, local: false, contextTokens: 200_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => { const kind = /^You plan a small product/.test(q.system!) ? 'plan' : /accepts finished web apps/.test(q.system!) ? 'review' : 'code'; log.push(`${kind}:${maker}`); if (kind === 'plan') return JSON.stringify({ title: 'Lot size', kind: 'tool', summary: 'Works out lots.', features: [{ name: 'Calculate', works_when: 'typing 1 shows 2' }], methods: ['risk-and-position-size'] }); return kind === 'review' ? JSON.stringify(play.review(q, ++n.review)) : play.code(q, ++n.code); } }); return { team: new ModelTeam(r, undefined, async () => undefined), router: r, log }; };
  const fine = { ok: true, results: [{ name: 'a', ok: true, detail: '', source: 'engine' as const }], errors: [], ms: 1 }; const bad = { ok: false, results: [{ name: 'calculates', ok: false, detail: 'returned false', source: 'author' as const }], errors: ['page error: boom'], ms: 1 };
  it('plans, writes files, has another company review them, and repairs only the file that is wrong', async () => {
    const t = team({ code: (q, n) => { if (n === 1) return files('let a = 1; // first'); expect(q.prompt).toContain('page error: boom'); expect(q.prompt).toContain('Use the broker step'); return '=== app.js ===\nlet a = 2; // repaired\n=== end ==='; }, review: (_q, n) => (n === 1 ? { mark: 6, faults: [{ where: 'app.js', what: 'Rounding.', fix: 'Use the broker step', must: true }] } : { mark: 9, faults: [] }) }); let v = 0;
    const r = await buildProject('A lot size calculator for gold', { router: t.router, team: t.team, methods: new MethodLibrary('data'), verify: async () => (v++ ? fine : bad) }); expect(r.verification.ok).toBe(true); expect(r.rounds).toBe(1); expect(r.project.files.map((f) => f.path)).toEqual(['index.html', 'style.css', 'app.js']); expect(r.project.files[2].content).toContain('repaired'); expect(r.bundled).toContain('repaired'); expect(r.review).toEqual({ first: 2, final: 9, left: [] });
    expect(t.log.find((x) => x.startsWith('code'))).toBe('code:Z.ai'); expect(t.log.filter((x) => x.startsWith('review')).every((x) => x !== 'review:Z.ai')).toBe(true);
  });
  it('a change to an existing app hands over only what changes; broken code goes to another model', async () => {
    const t = team({ code: (_q, n) => (n === 1 ? 'Sorry, here is an explanation.' : '=== style.css ===\nbody{background:navy}\n=== end ==='), review: () => ({ mark: 9, faults: [] }) }); const base = project(GOOD); const r = await buildProject('Make it dark blue', { router: t.router, team: t.team, base, verify: async () => fine }); expect(r.project.files.find((f) => f.path === 'style.css')!.content).toContain('navy'); expect(r.project.files.find((f) => f.path === 'app.js')!.content).toBe(GOOD); expect(r.project.checks).toEqual(base.checks); expect(new Set(t.log.filter((x) => x.startsWith('code'))).size).toBe(2);
  });
});
