import { describe, it, expect } from 'vitest';
import { LearningLoop, PATTERNS } from './learning';
import { MemKv } from './persist';
import type { BuildResult } from './buildEngine';

const result = (firstFails: string[], errors: string[] = [], ok = true, rounds = firstFails.length ? 1 : 0, req = 'snake game'): BuildResult => ({
  project: { title: req, kind: 'game', summary: '', files: [{ path: 'index.html', content: `<title>${req}</title>` }], checks: [] }, bundled: '', rounds, engine: 'm',
  verification: { ok, results: [], errors, ms: 1 }, history: [{ round: 0, failed: firstFails }],
});
describe('learning loop', () => {
  it('turns a failure seen twice into an active lesson, and measures it before and after', async () => {
    const L = new LearningLoop(new MemKv()); const phone = PATTERNS.find((p) => p.id === 'phone-overflow')!.guidance;
    await L.record('a', result(['fits a phone screen (no sideways scroll at 390 px)']), []); expect((await L.adviceFor('x')).lessons).toEqual([]);
    await L.record('b', result(['fits a phone screen (no sideways scroll at 390 px)']), []); const adv = await L.adviceFor('x'); expect(adv.lessons).toContain(phone);
    await L.record('c', result([]), adv.lessons); await L.record('d', result([]), adv.lessons);
    const s = await L.stats(); const l = s.lessons.find((x) => x.id === 'phone-overflow')!; expect(l).toMatchObject({ active: true, seen: 2, failRateBefore: 100, failRateAfter: 0, runsAfter: 2 });
    expect(s).toMatchObject({ builds: 4, firstTryPassRate: 50, finalPassRate: 100 }); expect(s.topFirstTryFailures[0].count).toBe(2);
  });
  it('recognises null-element errors from the real browser error text', async () => {
    const L = new LearningLoop(new MemKv()); for (const k of [1, 2]) await L.record(`r${k}`, result(['loads without JavaScript errors'], ["page error: Cannot read properties of null (reading 'addEventListener')"]), []);
    expect((await L.activeLessons()).map((l) => l.id)).toEqual(expect.arrayContaining(['null-element', 'js-errors']));
  });
  it('keeps passing builds as exemplars and retrieves the most similar one', async () => {
    const L = new LearningLoop(new MemKv()); await L.record('a neon snake game with levels', result([], [], true, 0, 'Neon snake'), []); await L.record('expense tracker for trading costs', result([], [], true, 0, 'Expenses'), []); await L.record('broken thing', result(['x'], [], false), []);
    expect((await L.adviceFor('make a snake game with touch controls')).exemplar?.title).toBe('Neon snake'); expect((await L.adviceFor('weather dashboard')).exemplar).toBeNull(); expect((await L.stats()).exemplars).toBe(2);
  });
});

it('pauses repeatedly failing guidance and requires a fresh observation to retry',async()=>{
 let now=100
 const loop=new LearningLoop(new MemKv(),()=>now)
 const failed=result(['fits a phone screen (no sideways scroll at 390 px)'])
 for(let i=0;i<10;i++)await loop.record('test',failed,(await loop.adviceFor('test')).lessons)
 expect((await loop.adviceFor('test')).lessons).toEqual([])
 now+=86400001
 await loop.record('test',failed,[])
 expect((await loop.adviceFor('test')).lessons).toHaveLength(1)
})
