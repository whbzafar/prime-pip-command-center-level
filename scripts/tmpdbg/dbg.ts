import { buildProject, verifyProject } from '../../server/agent/core/buildEngine';
const r = await buildProject('create an expense tracker', { router: null });
console.log(JSON.stringify(r.verification.results.filter((x) => !x.ok)), r.verification.errors);
const v = await verifyProject({ title: 't', kind: 'x', summary: '', files: [{ path: 'index.html', content: '<!doctype html><title>3d</title><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"}}</script><script type="module">import * as T from "three"; window.__rev=T.REVISION;</script>' }], checks: [{ name: 'three', js: 'await new Promise(r=>setTimeout(r,300)); return window.__rev;' }] });
console.log(JSON.stringify(v.results), v.errors);
