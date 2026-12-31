import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepFresh } from './keepFresh';
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); }); afterEach(() => vi.useRealTimers());
it('asks once for many visitors, serves an older result at once and refreshes behind it', async () => {
  let n = 0; let free: () => void = () => {}; const get = keepFresh(async () => { const v = ++n; if (v > 1) await new Promise<void>((r) => (free = r)); return v; }, { freshMs: 60_000, keepMs: 600_000 });
  expect(await Promise.all([get(), get(), get()])).toEqual([1, 1, 1]); vi.setSystemTime(Date.now() + 61_000); expect(await get()).toBe(1); expect(await get()).toBe(1); expect(n).toBe(2); free(); await vi.advanceTimersByTimeAsync(0); expect(await get()).toBe(2);
});
it('keeps the earlier result when a refresh fails or is empty, but not for ever', async () => {
  let mode = 'ok'; const get = keepFresh(async () => { if (mode === 'fail') throw new Error('down'); return mode === 'empty' ? [] : [1]; }, { freshMs: 1000, keepMs: 10_000, usable: (v) => v.length > 0 });
  expect(await get()).toEqual([1]); mode = 'fail'; vi.setSystemTime(Date.now() + 2000); expect(await get()).toEqual([1]); await vi.advanceTimersByTimeAsync(0); mode = 'empty'; expect(await get()).toEqual([1]); await vi.advanceTimersByTimeAsync(0); expect(await get()).toEqual([1]); await vi.advanceTimersByTimeAsync(0); vi.setSystemTime(Date.now() + 20_000); mode = 'fail'; await expect(get()).rejects.toThrow('down');
});
it('does not let every visitor wait again for sources that are all silent', async () => {
  let n = 0; const get = keepFresh(async () => { n++; return [] as number[]; }, { freshMs: 60_000, keepMs: 600_000, usable: (v) => v.length > 0 }); expect(await get()).toEqual([]); expect(await get()).toEqual([]); expect(n).toBe(1); vi.setSystemTime(Date.now() + 61_000); await get(); expect(n).toBe(2);
});
