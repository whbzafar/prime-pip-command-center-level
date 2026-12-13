import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { toGLB, toSTL, toOBJ, checkGLB, bake, templateModel, makeModel, TEMPLATES } from './model3d';
import { normalisePlan, planFromText, synthMusic, makeVideo } from './videoMaker';
import { chromiumPath } from './pdfEngine';
import { ModelRouter } from './modelRouter';

const hasBrowser = !!chromiumPath(); let hasFfmpeg = true; try { execFileSync('ffmpeg', ['-version']); } catch { hasFfmpeg = false; }
const box = { kind: 'box', color: '#ff0000', size: [2, 1, 1], at: [0, 0.5, 0], rotation: [0, 0, 0] };

describe('3D model files', () => {
  it('bakes scale, rotation (degrees, XYZ) and position like three.js', () => {
    const m = bake({ ...box, rotation: [0, 90, 0] }); const xs = m.pos.filter((_, i) => i % 3 === 0), zs = m.pos.filter((_, i) => i % 3 === 2);
    expect(Math.max(...xs)).toBeCloseTo(0.5, 5); expect(Math.max(...zs)).toBeCloseTo(1, 5); expect(Math.min(...m.pos.filter((_, i) => i % 3 === 1))).toBeCloseTo(0, 5);
  });
  it('writes a structurally valid GLB, a matching binary STL and an OBJ', () => {
    const parts = TEMPLATES.car; const g = toGLB(parts); const c = checkGLB(g); expect(c.ok).toBe(true); expect(c.meshes).toBe(parts.length);
    const s = toSTL(parts); expect(s.readUInt32LE(80)).toBe(c.triangles); expect(s.length).toBe(84 + c.triangles * 50);
    const o = toOBJ(parts); expect(o.split('\n').filter((l) => l.startsWith('f ')).length).toBe(c.triangles);
    const bad = Buffer.from(g); bad.writeUInt32LE(0, 0); expect(checkGLB(bad).ok).toBe(false);
  });
  it('every template passes the shared sceneParts validator via makeModel', () => { for (const k of Object.keys(TEMPLATES)) expect(templateModel(`a ${k}`).name).toBe(k); expect(templateModel('a spaceship').name).toBe('rocket'); });
  it.skipIf(!hasBrowser)('three.js GLTFLoader loads the exported file and the triangle counts agree', async () => {
    const r = await makeModel('a wooden table', { router: null }); expect(r.checks.every((c) => c.ok)).toBe(true); expect(r.preview!.length).toBeGreaterThan(5000); expect(r.engine).toMatch(/template/);
  }, 90_000);
  it.skipIf(!hasBrowser)('uses the model when one answers, and rejects invalid parts by falling back', async () => {
    const r = new ModelRouter(); let n = 0; r.register({ id: 'f:1', provider: 'f', tier: 3, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async () => { n++; return JSON.stringify({ title: 'Cube', parts: [box] }); } });
    const ok = await makeModel('a cube', { router: r }); expect(ok.engine).toBe('f:1'); expect(ok.parts).toHaveLength(1); expect(ok.checks.every((c) => c.ok)).toBe(true);
    const bad = new ModelRouter(); bad.register({ id: 'b:1', provider: 'b', tier: 3, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async () => JSON.stringify({ title: 'X', parts: [{ ...box, color: 'red' }] }) });
    const fb = await makeModel('a chair', { router: bad }); expect(fb.engine).toMatch(/did not answer/); expect(fb.checks.every((c) => c.ok)).toBe(true);
  }, 120_000);
});

describe('video planning and music', () => {
  it('normalises a plan: clamps length, drops empty scenes, keeps charts only with data', () => {
    const p = normalisePlan({ title: 'T', scenes: [{ heading: 'A', lines: ['x'], caption: 'c', seconds: 100, visual: 'bars' }, { heading: '', lines: [], caption: '', seconds: 3, visual: 'title' }, { heading: 'B', lines: ['y'], caption: 'd', seconds: 5, visual: 'line', data: [1, 2, 3] }] }, 20);
    expect(p.scenes).toHaveLength(2); expect(p.scenes[0].visual).toBe('bullets'); expect(p.scenes[1].visual).toBe('line'); expect(p.scenes.reduce((a, s) => a + s.seconds, 0)).toBeLessThanOrEqual(22);
  });
  it('plans from plain text without inventing numbers', () => {
    const p = planFromText('Gold basics. Risk 1 percent per trade. Monthly results: 3 5 -2 4.', 20); const chart = p.scenes.find((s) => s.visual === 'bars')!;
    expect(chart.data).toEqual([3, 5, -2, 4]); expect(chart.heading).toBe('Monthly results'); expect(p.scenes[0].visual).toBe('title');
  });
  it('synthesises a valid, non-silent WAV of the requested length', () => {
    const w = synthMusic(3, 22050); expect(w.toString('ascii', 0, 4)).toBe('RIFF'); expect(w.readUInt32LE(24)).toBe(22050); expect((w.length - 44) / 2).toBe(Math.ceil(3 * 22050));
    let peak = 0; for (let i = 44; i < w.length; i += 2) peak = Math.max(peak, Math.abs(w.readInt16LE(i))); expect(peak).toBeGreaterThan(10000);
  });
  it.skipIf(!hasBrowser || !hasFfmpeg)('on a slow machine it lowers the frame rate to stay within the time budget, and says so', async () => {
    const steps: string[] = []; const r = await makeVideo('Plan the trade. Trade the plan.', { router: null, seconds: 10, fps: 24, frameBudgetMs: 200, onStep: (a, b) => steps.push(`${a}: ${b}`) });
    expect(steps.join('\n')).toMatch(/12 fps instead of 24/); expect(r.checks.filter((c) => !c.ok)).toEqual([]);
  }, 120_000);
  it.skipIf(!hasBrowser || !hasFfmpeg)('renders a real MP4 that passes every check (16:9 and 9:16)', async () => {
    for (const aspect of ['16:9', '9:16'] as const) { const r = await makeVideo('Trading discipline. Plan the trade. Trade the plan. Review every week.', { router: null, seconds: 10, aspect, fps: 12 });
      expect(r.checks.filter((c) => !c.ok)).toEqual([]); expect(r.mp4.slice(4, 8).toString()).toBe('ftyp'); expect(r.srt).toMatch(/00:00:00,000 --> /); expect([r.width, r.height]).toEqual(aspect === '16:9' ? [1280, 720] : [720, 1280]); }
  }, 240_000);
});
