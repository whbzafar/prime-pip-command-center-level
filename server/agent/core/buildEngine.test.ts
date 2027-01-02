import { describe, it, expect } from 'vitest';
import { checkProject, bundle, verifyProject, buildProject, type Project } from './buildEngine';
import { templateFor } from './buildTemplates';
import { chromiumPath } from './pdfEngine';
import { ModelRouter } from './modelRouter';

const hasBrowser = !!chromiumPath();
const proj = (files: Record<string, string>, checks: Project['checks'] = []): Project => ({ title: 't', kind: 'app', summary: '', files: Object.entries(files).map(([path, content]) => ({ path, content })), checks });
const good = proj({ 'index.html': '<!doctype html><title>Counter</title><meta name=viewport content="width=device-width"><button id=b>Add</button><p id=n>0</p><script src="app.js"></script>', 'app.js': "document.getElementById('b').onclick=()=>{const n=document.getElementById('n');n.textContent=+n.textContent+1}" }, [{ name: 'click counts', js: "document.getElementById('b').click(); return document.getElementById('n').textContent==='1';" }]);
const broken = proj({ 'index.html': '<!doctype html><title>Counter</title><button id=b>Add</button><p id=n>0</p><script>document.getElementById("missing").onclick=1</script>' }, [{ name: 'click counts', js: "document.getElementById('b').click(); return document.getElementById('n').textContent==='1';" }]);

describe('project safety and bundling', () => {
  it('rejects unsafe paths, missing entry and oversize output', () => {
    expect(checkProject(proj({ '../x.js': '' }))).toEqual(expect.arrayContaining(['index.html is missing', expect.stringMatching(/unsafe/)]));
    expect(checkProject(proj({ 'index.html': '', '/etc/passwd.txt': '' })).join()).toMatch(/unsafe/); expect(checkProject(proj({ 'index.html': '', 'a.exe': '' })).join()).toMatch(/unsupported/);
    expect(checkProject(proj({ 'index.html': 'x'.repeat(500_000) })).join()).toMatch(/too large/); expect(checkProject(good)).toEqual([]);
  });
  it('inlines local CSS/JS, leaves remote ones, and escapes closing tags', () => {
    const b = bundle(proj({ 'index.html': '<link rel="stylesheet" href="s.css"><script src="./a.js"></script><script src="https://cdn.x/y.js"></script>', 's.css': 'p{}', 'a.js': 'var s="</script>"' }));
    expect(b).toContain('<style>\np{}'); expect(b).toContain('var s="<\\/script>"'); expect(b).toContain('src="https://cdn.x/y.js"');
  });
});

describe.skipIf(!hasBrowser)('real-browser verification', () => {
  it('passes a working project and records screenshots', async () => { const v = await verifyProject(good); expect(v.results.filter((r) => !r.ok)).toEqual([]); expect(v.desktop!.length).toBeGreaterThan(1000); expect(v.mobile!.length).toBeGreaterThan(1000); }, 60_000);
  it('fails a broken project with the real error and the failing behaviour', async () => {
    const v = await verifyProject(broken); expect(v.ok).toBe(false); expect(v.errors.join()).toMatch(/page error/); expect(v.results.find((r) => r.name === 'click counts')!.ok).toBe(false);
  }, 60_000);
  it('blocks every outside request and catches sideways scroll on a phone', async () => {
    const v = await verifyProject(proj({ 'index.html': '<!doctype html><title>x</title><div style="width:900px;height:50px;background:red">wide</div><img src="https://example.com/a.png">' }, [{ name: 'no network', js: "try{await fetch('https://example.com/');return false}catch(e){return true}" }]));
    expect(v.results.find((r) => /phone/.test(r.name))!.ok).toBe(false); expect(v.results.find((r) => r.name === 'no network')!.ok).toBe(true);
  }, 60_000);
  it('serves three.js from the local package when a page imports it from the CDN', async () => {
    const v = await verifyProject(proj({ 'index.html': '<!doctype html><title>3d</title><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"}}</script><script type="module">import * as T from "three"; window.__rev=T.REVISION;</script>' }, [{ name: 'three loaded', js: 'await new Promise(r=>setTimeout(r,300)); return !!window.__rev;' }]));
    expect(v.results.find((r) => r.name === 'three loaded')!.ok).toBe(true);
  }, 60_000);
  for (const req of ['build me a brick breaker game', 'make a landing page for a gold trading academy', 'create an expense tracker']) {
    it(`built-in template passes all its checks: ${req}`, async () => { const r = await buildProject(req, { router: null }); expect(r.engine).toMatch(/template/); expect(r.verification.results.filter((x) => !x.ok)).toEqual([]); expect(r.bundled).toContain('<style>'); }, 90_000);
  }
  it('falls back to the built-in engine when every model fails, and says why', async () => {
    const r = new ModelRouter(); r.register({ id: 'x:1', provider: 'x', tier: 3, local: false, contextTokens: 200_000, vision: false, json: true, costPer1kUsd: 0, complete: async () => { throw new Error('Gemini is not configured'); } });
    const out = await buildProject('make a snake game', { router: r }); expect(out.engine).toMatch(/did not answer/); expect(out.history[0].failed[0]).toMatch(/not configured/); expect(out.verification.ok).toBe(true);
    await expect(buildProject('make it blue', { router: r, base: out.project })).rejects.toThrow(/needs a working AI model/);
  }, 90_000);
  it('puts learned lessons and a worked reference into the model instructions', async () => {
    const systems: string[] = []; const r = new ModelRouter(); r.register({ id: 'f:1', provider: 'f', tier: 3, local: false, contextTokens: 200_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => { systems.push(q.system || ''); return JSON.stringify(good); } });
    await buildProject('a counter', { router: r, lessons: ['Always set a descriptive <title> in <head>.'], exemplar: { request: 'old counter', index: '<!doctype html><title>Old</title>', files: [{ path: 'index.html', bytes: 30 }] } });
    expect(systems[0]).toMatch(/LESSONS FROM YOUR OWN PAST BUILDS[\s\S]*descriptive <title>/); expect(systems[0]).toMatch(/REFERENCE: a similar earlier request/);
  }, 90_000);
  it('repairs a failing build using the real browser errors', async () => {
    const prompts: string[] = []; const r = new ModelRouter();
    r.register({ id: 'f:1', provider: 'f', tier: 3, local: false, contextTokens: 200_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => { prompts.push(q.prompt); return JSON.stringify(prompts.length === 1 ? broken : good); } });
    const out = await buildProject('a counter app', { router: r }); expect(out.rounds).toBe(1); expect(out.verification.ok).toBe(true); expect(prompts[1]).toMatch(/FAILED these checks/); expect(prompts[1]).toMatch(/page error/);
  }, 90_000);
});

it('runs deferred game files after the canvas in author order',()=>{
 const out=bundle(proj({'index.html':'<head><script defer src="/a.js?v=1"> </script><script src="./b.js" defer></script></head><body><canvas></canvas></body>','a.js':'initCanvas()','b.js':'startGame()'}))
 expect(out.indexOf('initCanvas()')).toBeGreaterThan(out.indexOf('</canvas>'))
 expect(out.indexOf('startGame()')).toBeGreaterThan(out.indexOf('initCanvas()'))
})
