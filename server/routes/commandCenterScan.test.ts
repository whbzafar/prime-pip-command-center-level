import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const release: Array<() => void> = []; const slow = <T,>(v: T) => () => new Promise<T>(r => release.push(() => r(v)));
vi.mock('../macro/macroService.js', () => ({ getSnapshot: async () => ({ generatedAt: new Date().toISOString(), assets: [{ symbol: 'EUR', name: 'Euro', assetClass: 'FOREX', score: 12, confidence: 80, updatedAt: new Date().toISOString() }], pairs: [] }), unmatchedCalendarTitles: () => ({}) }));
vi.mock('../macro/sources/http.js', () => ({ getSourceHealth: () => [{ id: 'fred', name: 'FRED', status: 'ok', lastError: null, lastSuccess: new Date().toISOString() }] }));
vi.mock('../macro/sources/tvCalendar.js', () => ({ calendarLastFetch: () => 0, getAllEvents: () => [] }));
vi.mock('../marketLab.js', () => ({ labParts: vi.fn(slow({})) }));
vi.mock('../gexService.js', () => ({ gexFor: vi.fn(slow({ fetchedAt: 5 })) }));
vi.mock('../evolution/index.js', () => ({ builderReport: () => ({}), setTool: () => true, runBuilder: vi.fn(slow([])) }));
vi.mock('./proResearch.js', () => ({ research: vi.fn(slow([{ source: 'A', checked: Date.now(), success: Date.now(), releases: [] }])) }));
vi.mock('../durableStore.js', () => ({ getShared: async (_k: string, v: unknown) => v, setShared: async () => undefined, durableEnabled: false, mountedData: false, durableStatus: () => ({ mode: 'disk' }) }));
let base = '', server: any; const real = globalThis.fetch;
beforeAll(async () => {
  vi.stubGlobal('fetch', (u: any, o: any) => String(u).startsWith('https://github.com') ? new Promise((_r, no) => release.push(() => no(new Error('offline')))) : real(u, o));
  const { commandCenterRouter } = await import('./commandCenter'); const app = express(); app.use('/c', commandCenterRouter((_q, _s, n) => n()));
  await new Promise<void>(r => { server = app.listen(0, () => r()); }); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/c`;
});
afterAll(() => { server?.close(); vi.unstubAllGlobals(); });
const ask = async (scan = false) => (await real(base + (scan ? '/scan' : ''), { method: scan ? 'POST' : 'GET' })).json();

it('answers a task at once with what is measured, and adds every slower check when it arrives', async () => {
  const t0 = Date.now(); const first = await ask(true);
  expect(Date.now() - t0).toBeLessThan(800); // none of the five outside sources has answered yet
  expect(first.running).toBe(true); expect(first.state.audit).toMatchObject({ checked: 1, passed: 1 }); expect(first.state.lastScan).toBeGreaterThan(t0 - 1);
  expect(first.steps.map((s: any) => [s.name, s.ok])).toEqual([['Market scores and feeds', true], ['Level alerts', null], ['Market Lab', null], ['Options positioning', null], ['Tool builder', null], ['Public releases', null]]);
  expect(first.state.findings.some((f: any) => f.id === 'levels-missing')).toBe(false); // not asked yet, so nothing is claimed
  for (let i = 0; i < 40; i++) { release.splice(0).forEach(f => f()); await wait(10); if (!(await ask()).running) break; }
  const last = await ask(); expect(last.running).toBe(false); expect(last.steps.every((s: any) => s.ok !== null && s.ms !== null)).toBe(true);
  expect(last.state.scans).toBe(1); expect(last.state.history).toHaveLength(1); expect(last.state.research).toHaveLength(1);
});
