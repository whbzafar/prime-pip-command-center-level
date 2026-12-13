import path from 'path';
import { createRequire } from 'module';
import type { ModelRouter } from './modelRouter.js';
import type { Schema } from './schema.js';
import { chromiumPath } from './pdfEngine.js';
import { vendorFile } from './buildEngine.js';
import { sceneParts, type Part } from '../../../src/utils/sceneParts.js';

/**
 * 3D MODEL MAKER — description → real 3D files (GLB for apps/engines/AR, STL for 3D printing, OBJ for editors)
 * plus an interactive viewer page. Uses the SAME part format and validator as the existing 3D Studio (sceneParts), so
 * a model made in either place is identical. Every GLB is re-parsed here AND loaded by three.js's GLTFLoader in a
 * headless browser (an independent parser) before it is delivered; the preview image is that render.
 */
export type { Part };
interface Mesh { pos: number[]; nor: number[]; idx: number[] }

// ---- unit geometries matching three.js defaults used by the 3D Studio ----
function box(): Mesh { const m: Mesh = { pos: [], nor: [], idx: [] }; const faces: Array<[number[], number[], number[]]> = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, v] of faces) { const b = m.pos.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { m.pos.push(0.5 * (n[0] + a * u[0] + c * v[0]), 0.5 * (n[1] + a * u[1] + c * v[1]), 0.5 * (n[2] + a * u[2] + c * v[2])); m.nor.push(...n); } m.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } return m; }
function sphere(r = 0.5, ws = 32, hs = 18): Mesh { const m: Mesh = { pos: [], nor: [], idx: [] };
  for (let y = 0; y <= hs; y++) for (let x = 0; x <= ws; x++) { const u = x / ws, v = y / hs; const nx = -Math.cos(u * 2 * Math.PI) * Math.sin(v * Math.PI), ny = Math.cos(v * Math.PI), nz = Math.sin(u * 2 * Math.PI) * Math.sin(v * Math.PI); m.pos.push(r * nx, r * ny, r * nz); m.nor.push(nx, ny, nz); }
  for (let y = 0; y < hs; y++) for (let x = 0; x < ws; x++) { const a = y * (ws + 1) + x + 1, b = y * (ws + 1) + x, c = (y + 1) * (ws + 1) + x, d = (y + 1) * (ws + 1) + x + 1; if (y !== 0) m.idx.push(a, b, d); if (y !== hs - 1) m.idx.push(b, c, d); } return m; }
function cylinder(rt: number, rb: number, h = 1, seg = 32): Mesh { const m: Mesh = { pos: [], nor: [], idx: [] }; const slope = (rb - rt) / h;
  for (let y = 0; y <= 1; y++) for (let x = 0; x <= seg; x++) { const t = (x / seg) * 2 * Math.PI, r = y ? rb : rt, s = Math.sin(t), c = Math.cos(t); m.pos.push(r * s, h / 2 - y * h, r * c); const l = Math.hypot(1, slope); m.nor.push(s / l, slope / l, c / l); }
  for (let x = 0; x < seg; x++) { const a = x, b = seg + 1 + x, c = seg + 2 + x, d = x + 1; m.idx.push(a, b, d, b, c, d); }
  for (const top of [true, false]) { const r = top ? rt : rb; if (r <= 0) continue; const y = top ? h / 2 : -h / 2, ny = top ? 1 : -1, ctr = m.pos.length / 3; m.pos.push(0, y, 0); m.nor.push(0, ny, 0); for (let x = 0; x <= seg; x++) { const t = (x / seg) * 2 * Math.PI; m.pos.push(r * Math.sin(t), y, r * Math.cos(t)); m.nor.push(0, ny, 0); } for (let x = 0; x < seg; x++) top ? m.idx.push(ctr, ctr + 1 + x, ctr + 2 + x) : m.idx.push(ctr, ctr + 2 + x, ctr + 1 + x); }
  return m; }
function torus(R = 0.4, r = 0.1, rs = 12, ts = 48): Mesh { const m: Mesh = { pos: [], nor: [], idx: [] };
  for (let j = 0; j <= rs; j++) for (let i = 0; i <= ts; i++) { const u = (i / ts) * Math.PI * 2, v = (j / rs) * Math.PI * 2; const cx = R * Math.cos(u), cy = R * Math.sin(u); const x = (R + r * Math.cos(v)) * Math.cos(u), y = (R + r * Math.cos(v)) * Math.sin(u), z = r * Math.sin(v); m.pos.push(x, y, z); const n = [x - cx, y - cy, z]; const l = Math.hypot(...n) || 1; m.nor.push(n[0] / l, n[1] / l, n[2] / l); }
  for (let j = 1; j <= rs; j++) for (let i = 1; i <= ts; i++) { const a = (ts + 1) * j + i - 1, b = (ts + 1) * (j - 1) + i - 1, c = (ts + 1) * (j - 1) + i, d = (ts + 1) * j + i; m.idx.push(a, b, d, b, c, d); } return m; }
const unit = (k: string): Mesh => (k === 'box' ? box() : k === 'cone' ? cylinder(0, 0.5) : k === 'cylinder' ? cylinder(0.5, 0.5) : k === 'ring' ? torus() : sphere());

/** Bakes scale → rotation (degrees, Euler XYZ as three.js) → translation into the vertices. */
export function bake(p: Part): Mesh {
  const m = unit(p.kind); const [rx, ry, rz] = p.rotation.map((d) => (d * Math.PI) / 180); const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const R = [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
  const mul = (v: number[]) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
  const out: Mesh = { pos: [], nor: [], idx: m.idx.slice() };
  for (let i = 0; i < m.pos.length; i += 3) { const v = mul([m.pos[i] * p.size[0], m.pos[i + 1] * p.size[1], m.pos[i + 2] * p.size[2]]); out.pos.push(v[0] + p.at[0], v[1] + p.at[1], v[2] + p.at[2]); const n = mul([m.nor[i] / p.size[0], m.nor[i + 1] / p.size[1], m.nor[i + 2] / p.size[2]]); const l = Math.hypot(...n) || 1; out.nor.push(n[0] / l, n[1] / l, n[2] / l); }
  return out;
}
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function toGLB(parts: Part[], name = 'model'): Buffer {
  const meshes = parts.map(bake); const bin: Buffer[] = []; let off = 0; const bufferViews: any[] = [], accessors: any[] = [], gMeshes: any[] = [], materials: any[] = [], nodes: any[] = [];
  const push = (b: Buffer, target: number) => { const pad = (4 - (b.length % 4)) % 4; bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); bin.push(b, Buffer.alloc(pad)); off += b.length + pad; return bufferViews.length - 1; };
  meshes.forEach((m, i) => {
    const P = Buffer.from(new Float32Array(m.pos).buffer), N = Buffer.from(new Float32Array(m.nor).buffer), I = Buffer.from(new Uint32Array(m.idx).buffer);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < m.pos.length; k++) { mn[k % 3] = Math.min(mn[k % 3], m.pos[k]); mx[k % 3] = Math.max(mx[k % 3], m.pos[k]); }
    accessors.push({ bufferView: push(P, 34962), componentType: 5126, count: m.pos.length / 3, type: 'VEC3', min: mn, max: mx }, { bufferView: push(N, 34962), componentType: 5126, count: m.nor.length / 3, type: 'VEC3' }, { bufferView: push(I, 34963), componentType: 5125, count: m.idx.length, type: 'SCALAR' });
    const [r, g, b] = rgb(parts[i].color); materials.push({ name: `${parts[i].kind}-${i}`, pbrMetallicRoughness: { baseColorFactor: [lin(r), lin(g), lin(b), 1], metallicFactor: 0.3, roughnessFactor: 0.4 } });
    gMeshes.push({ name: `${parts[i].kind}-${i}`, primitives: [{ attributes: { POSITION: i * 3, NORMAL: i * 3 + 1 }, indices: i * 3 + 2, material: i }] }); nodes.push({ mesh: i, name: `${parts[i].kind}-${i}` });
  });
  const binBuf = Buffer.concat(bin);
  const json = { asset: { version: '2.0', generator: 'Prime Agent 3D Model Maker' }, scene: 0, scenes: [{ name, nodes: nodes.map((_, i) => i) }], nodes, meshes: gMeshes, materials, accessors, bufferViews, buffers: [{ byteLength: binBuf.length }] };
  let js = Buffer.from(JSON.stringify(json), 'utf8'); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12); header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + js.length + 8 + binBuf.length, 8);
  const c0 = Buffer.alloc(8); c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4e4f534a, 4); const c1 = Buffer.alloc(8); c1.writeUInt32LE(binBuf.length, 0); c1.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, c0, js, c1, binBuf]);
}
export function toSTL(parts: Part[]): Buffer {
  const ms = parts.map(bake); const tris = ms.reduce((s, m) => s + m.idx.length / 3, 0); const b = Buffer.alloc(84 + tris * 50); b.write('Prime Agent 3D Model Maker (binary STL)'.padEnd(80, ' '), 0, 'ascii'); b.writeUInt32LE(tris, 80); let o = 84;
  for (const m of ms) for (let i = 0; i < m.idx.length; i += 3) { const v = [0, 1, 2].map((k) => m.pos.slice(m.idx[i + k] * 3, m.idx[i + k] * 3 + 3)); const u = [0, 1, 2].map((k) => v[1][k] - v[0][k]), w = [0, 1, 2].map((k) => v[2][k] - v[0][k]); const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1;
    for (const x of [...n.map((q) => q / l), ...v[0], ...v[1], ...v[2]]) { b.writeFloatLE(x, o); o += 4; } b.writeUInt16LE(0, o); o += 2; }
  return b;
}
export function toOBJ(parts: Part[]): string {
  const lines = ['# Prime Agent 3D Model Maker — vertex colours follow each "v x y z r g b" line']; let base = 1;
  parts.forEach((p, i) => { const m = bake(p); const [r, g, b] = rgb(p.color); lines.push(`o ${p.kind}_${i}`); for (let k = 0; k < m.pos.length; k += 3) lines.push(`v ${m.pos[k].toFixed(5)} ${m.pos[k + 1].toFixed(5)} ${m.pos[k + 2].toFixed(5)} ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`); for (let k = 0; k < m.nor.length; k += 3) lines.push(`vn ${m.nor[k].toFixed(4)} ${m.nor[k + 1].toFixed(4)} ${m.nor[k + 2].toFixed(4)}`); for (let k = 0; k < m.idx.length; k += 3) { const [a, c, d] = [m.idx[k] + base, m.idx[k + 1] + base, m.idx[k + 2] + base]; lines.push(`f ${a}//${a} ${c}//${c} ${d}//${d}`); } base += m.pos.length / 3; });
  return lines.join('\n') + '\n';
}
/** Structural re-parse of a GLB: magic, chunk sizes, accessor/buffer bounds, index ranges. */
export function checkGLB(b: Buffer): { ok: boolean; problems: string[]; triangles: number; meshes: number } {
  const pr: string[] = []; let tri = 0, meshes = 0;
  try { if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length) pr.push('bad GLB header');
    const jl = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')); const bl = b.readUInt32LE(20 + jl); const bin = b.subarray(28 + jl, 28 + jl + bl); meshes = j.meshes.length;
    for (const a of j.accessors) { const bv = j.bufferViews[a.bufferView]; const size = (a.type === 'VEC3' ? 12 : 4) * a.count; if (bv.byteOffset + bv.byteLength > bin.length || size > bv.byteLength) pr.push('accessor outside the binary buffer'); }
    for (const m of j.meshes) for (const p of m.primitives) { const ia = j.accessors[p.indices], pa = j.accessors[p.attributes.POSITION]; const bv = j.bufferViews[ia.bufferView]; const idx = new Uint32Array(bin.buffer.slice(bin.byteOffset + bv.byteOffset, bin.byteOffset + bv.byteOffset + bv.byteLength)); if (idx.some((x) => x >= pa.count)) pr.push('index out of range'); tri += ia.count / 3; }
  } catch (e: any) { pr.push(`unparseable: ${String(e?.message || e).slice(0, 80)}`); }
  return { ok: !pr.length, problems: pr, triangles: tri, meshes };
}

/** Interactive viewer page: the GLB embedded, three.js from the CDN, orbit controls. Opens in any modern browser. */
export function viewerHtml(glb: Buffer, title: string) {
  const t = title.replace(/[<>&"]/g, '');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><style>html,body{margin:0;height:100%;background:#141c2c;color:#dfe6f5;font:14px system-ui,sans-serif}#c{width:100%;height:100%;display:block}p{position:fixed;left:12px;bottom:8px;margin:0;opacity:.75}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script></head><body><canvas id="c" aria-label="${t} 3D view"></canvas><p>${t} — drag to rotate, scroll to zoom</p>
<script type="module">import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
const b64='${glb.toString('base64')}';const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const cv=document.getElementById('c');const r=new T.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true});r.setPixelRatio(Math.min(devicePixelRatio,2));
const s=new T.Scene();s.background=new T.Color('#141c2c');s.add(new T.HemisphereLight('#ffffff','#334',1.6));const dl=new T.DirectionalLight('#fff',2.2);dl.position.set(4,8,6);s.add(dl);const cam=new T.PerspectiveCamera(40,1,.01,500);const ctl=new OrbitControls(cam,cv);ctl.enableDamping=true;
new GLTFLoader().parse(bytes.buffer,'',g=>{s.add(g.scene);const bx=new T.Box3().setFromObject(g.scene),c=bx.getCenter(new T.Vector3()),z=bx.getSize(new T.Vector3()).length()||1;cam.position.copy(c).add(new T.Vector3(z*1.05,z*.6,z*1.2));ctl.target.copy(c);cam.near=z/100;cam.far=z*20;cam.updateProjectionMatrix();let tri=0;g.scene.traverse(o=>{if(o.isMesh)tri+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3});window.__loaded={meshes:g.scene.children.length,triangles:tri};},e=>{window.__loadError=String(e&&e.message||e)});
function size(){const w=innerWidth,h=innerHeight;r.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}addEventListener('resize',size);size();(function loop(){ctl.update();r.render(s,cam);requestAnimationFrame(loop)})();</script></body></html>`;
}

const nodeReq = () => (typeof require === 'function' ? require : createRequire(path.join(process.cwd(), 'package.json')));
/** Loads the viewer in headless Chromium (three.js served from the local package), proves GLTFLoader parses it, and returns a PNG render. */
export async function renderPreview(html: string): Promise<{ ok: boolean; png?: Buffer; loaded?: { meshes: number; triangles: number }; error?: string }> {
  const bin = chromiumPath(); if (!bin) return { ok: false, error: 'no Chromium on this host' }; let browser: any;
  try {
    const { chromium } = nodeReq()('playwright-core'); browser = await chromium.launch({ executablePath: bin, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], timeout: 30_000 });
    const ctx = await browser.newContext({ viewport: { width: 960, height: 640 } }); const page = await ctx.newPage(); const errs: string[] = []; page.on('pageerror', (e: any) => errs.push(String(e?.message || e)));
    await ctx.route('**/*', async (r: any) => { const u = r.request().url(); if (u === 'http://model.local/') return r.fulfill({ status: 200, body: html, headers: { 'content-type': 'text/html; charset=utf-8' } }); const v = vendorFile(u); if (v !== null) return r.fulfill({ status: 200, body: v, headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' } }); return r.abort(); });
    await page.goto('http://model.local/', { waitUntil: 'load', timeout: 30_000 });
    const st = await page.waitForFunction(() => (window as any).__loaded || (window as any).__loadError, null, { timeout: 30_000 }).then((h: any) => h.jsonValue()).catch(() => null);
    await page.waitForTimeout(400); const png: Buffer = await page.screenshot({ type: 'png' });
    const loaded = await page.evaluate(() => (window as any).__loaded || null); const le = await page.evaluate(() => (window as any).__loadError || null);
    if (!loaded) return { ok: false, png, error: le || errs[0] || (st ? 'not loaded' : 'timed out waiting for GLTFLoader') }; return { ok: true, png, loaded };
  } catch (e: any) { return { ok: false, error: String(e?.message || e).split('\n')[0].slice(0, 200) }; } finally { try { await browser?.close(); } catch { /* closed */ } }
}

// ---- templates (no model) ----
const P = (kind: string, color: string, size: number[], at: number[], rotation = [0, 0, 0]): Part => ({ kind, color, size, at, rotation });
export const TEMPLATES: Record<string, Part[]> = {
  table: [P('box', '#8b5a2b', [2, 0.1, 1], [0, 1, 0]), ...[[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]].map(([x, z]) => P('cylinder', '#6b4423', [0.08, 0.95, 0.08], [x, 0.475, z]))],
  chair: [P('box', '#a0522d', [0.6, 0.08, 0.6], [0, 0.5, 0]), P('box', '#a0522d', [0.6, 0.7, 0.08], [0, 0.88, -0.26]), ...[[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]].map(([x, z]) => P('box', '#6b3a1f', [0.06, 0.5, 0.06], [x, 0.25, z]))],
  house: [P('box', '#e8dcc0', [3, 2, 2.4], [0, 1, 0]), P('cone', '#b23a2b', [4.4, 1.4, 3.6], [0, 2.7, 0], [0, 45, 0]), P('box', '#6b4423', [0.6, 1.1, 0.05], [0, 0.55, 1.21]), P('box', '#9fd3ff', [0.5, 0.5, 0.05], [-0.9, 1.3, 1.21]), P('box', '#9fd3ff', [0.5, 0.5, 0.05], [0.9, 1.3, 1.21]), P('box', '#7a7a7a', [0.3, 0.8, 0.3], [0.9, 3, -0.4])],
  tree: [P('cylinder', '#6b4423', [0.3, 1.6, 0.3], [0, 0.8, 0]), P('cone', '#2e8b57', [1.8, 1.6, 1.8], [0, 2, 0]), P('cone', '#3cb371', [1.4, 1.3, 1.4], [0, 2.7, 0]), P('cone', '#66cdaa', [1, 1, 1], [0, 3.3, 0])],
  rocket: [P('cylinder', '#e6e6e6', [0.6, 2.4, 0.6], [0, 1.6, 0]), P('cone', '#d7263d', [0.6, 0.8, 0.6], [0, 3.2, 0]), P('sphere', '#4ea8de', [0.28, 0.28, 0.1], [0, 2.1, 0.29]), ...[0, 120, 240].map((a) => P('box', '#d7263d', [0.05, 0.7, 0.45], [0.35 * Math.sin((a * Math.PI) / 180), 0.55, 0.35 * Math.cos((a * Math.PI) / 180)], [0, a, 0])), P('cone', '#ffb703', [0.4, 0.5, 0.4], [0, 0.15, 0], [180, 0, 0])],
  car: [P('box', '#c1121f', [3.2, 0.6, 1.5], [0, 0.6, 0]), P('box', '#c1121f', [1.7, 0.55, 1.35], [-0.2, 1.15, 0]), P('box', '#9fd3ff', [1.6, 0.45, 1.38], [-0.2, 1.15, 0]), ...[[-1, -0.75], [1, -0.75], [-1, 0.75], [1, 0.75]].map(([x, z]) => P('cylinder', '#1b1b1b', [0.6, 0.3, 0.6], [x, 0.35, z], [90, 0, 0])), P('box', '#ffe066', [0.05, 0.15, 0.3], [1.6, 0.7, 0.45]), P('box', '#ffe066', [0.05, 0.15, 0.3], [1.6, 0.7, -0.45])],
  robot: [P('box', '#9aa5b1', [1.2, 1.4, 0.7], [0, 1.6, 0]), P('box', '#cbd2d9', [0.8, 0.7, 0.6], [0, 2.7, 0]), P('sphere', '#22d3ee', [0.15, 0.15, 0.05], [-0.18, 2.75, 0.31]), P('sphere', '#22d3ee', [0.15, 0.15, 0.05], [0.18, 2.75, 0.31]), P('cylinder', '#cbd2d9', [0.04, 0.4, 0.04], [0, 3.2, 0]), P('sphere', '#f43f5e', [0.12, 0.12, 0.12], [0, 3.45, 0]), P('box', '#7b8794', [0.3, 1.1, 0.3], [-0.8, 1.6, 0]), P('box', '#7b8794', [0.3, 1.1, 0.3], [0.8, 1.6, 0]), P('box', '#52606d', [0.35, 0.9, 0.35], [-0.3, 0.45, 0]), P('box', '#52606d', [0.35, 0.9, 0.35], [0.3, 0.45, 0])],
};
export function templateModel(text: string): { name: string; parts: Part[] } {
  const k = Object.keys(TEMPLATES).find((n) => new RegExp(`\\b${n}s?\\b`, 'i').test(text)) || (/\b(vehicle|automobile)\b/i.test(text) ? 'car' : /\b(home|building|cabin)\b/i.test(text) ? 'house' : /\b(spaceship|missile)\b/i.test(text) ? 'rocket' : /\b(plant|pine)\b/i.test(text) ? 'tree' : /\b(desk)\b/i.test(text) ? 'table' : 'robot');
  return { name: k, parts: TEMPLATES[k] };
}

const MODEL_SCHEMA: Schema = { type: 'object', required: ['title', 'parts'], properties: { title: { type: 'string', maxLength: 80 }, parts: { type: 'array', maxItems: 80, items: { type: 'object', required: ['kind', 'color', 'size', 'at', 'rotation'], properties: { kind: { type: 'string', enum: ['box', 'sphere', 'cone', 'cylinder', 'ring'] }, color: { type: 'string' }, size: { type: 'array', items: { type: 'number' } }, at: { type: 'array', items: { type: 'number' } }, rotation: { type: 'array', items: { type: 'number' } } } } } } };
const MODEL_SYSTEM = 'You are a precise 3D modeller. Build the requested object from primitives. Units are metres, +Y is up, the object stands on y=0. Unit shapes (before scaling): box 1×1×1 centred; sphere radius 0.5; cylinder radius 0.5 height 1 (axis Y); cone radius 0.5 height 1 (axis Y, tip up); ring = torus radius 0.4 tube 0.1 in the XY plane. Each part: {"kind","color":"#rrggbb","size":[sx,sy,sz] (0.001–20),"at":[x,y,z] (−20–20),"rotation":[rx,ry,rz] degrees}. Parts must touch or overlap so the object is one connected whole, with correct proportions and recognisable details (6–60 parts). Output JSON {"title","parts":[...]}.';

export interface ModelResult { title: string; parts: Part[]; engine: string; glb: Buffer; stl: Buffer; obj: string; viewer: string; preview?: Buffer; checks: Array<{ name: string; ok: boolean; detail: string }> }
export async function makeModel(request: string, o: { router?: ModelRouter | null; render?: typeof renderPreview } = {}): Promise<ModelResult> {
  const req = request.trim().slice(0, 2000); if (req.length < 3) throw new Error('Describe the object.'); let parts: Part[] | null = null; let title = ''; let engine = '';
  if (o.router && o.router.candidates({ prompt: req }).length) { try { const r = await o.router.route({ prompt: req, system: MODEL_SYSTEM, schema: MODEL_SCHEMA, difficulty: 'hard' }); const j = r.json as any; parts = sceneParts(JSON.stringify(j.parts)); title = String(j.title || req).slice(0, 80); engine = r.model; } catch (e: any) { engine = `built-in template (the AI model did not answer: ${String(e?.message || e).slice(0, 100)})`; } }
  if (!parts) { const t = templateModel(req); parts = t.parts; title = title || `${t.name[0].toUpperCase()}${t.name.slice(1)}`; engine = engine || 'built-in template (no AI model configured)'; }
  const glb = toGLB(parts, title); const stl = toSTL(parts); const obj = toOBJ(parts); const viewer = viewerHtml(glb, title); const g = checkGLB(glb);
  const checks = [{ name: 'GLB structure is valid (header, chunks, accessors, indices)', ok: g.ok, detail: g.ok ? `${g.meshes} meshes, ${g.triangles} triangles` : g.problems.join('; ') }, { name: 'STL triangle count matches', ok: stl.readUInt32LE(80) === g.triangles && stl.length === 84 + g.triangles * 50, detail: `${stl.readUInt32LE(80)} triangles, ${stl.length} bytes` }];
  const r = await (o.render || renderPreview)(viewer); checks.push({ name: 'three.js GLTFLoader loads and renders it', ok: r.ok && r.loaded?.triangles === g.triangles, detail: r.ok ? `${r.loaded!.meshes} meshes, ${r.loaded!.triangles} triangles rendered` : r.error || 'failed' });
  return { title, parts, engine, glb, stl, obj, viewer, preview: r.png, checks };
}
