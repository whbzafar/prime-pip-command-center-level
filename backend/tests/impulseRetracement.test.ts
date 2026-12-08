import { describe, it, expect } from 'vitest';
import { impulseCandles, impulseSegmentColors, IMPULSE_UP, IMPULSE_DOWN } from '../../src/components/FreehandWorkspace';

const pts = (ys: number[]) => ys.map((y, i) => ({ x: i * 10, y }));
describe('Impulse-Retracement colours', () => {
  it('bottom to top is green, then the pullback down is red', () => {
    const c = impulseSegmentColors(pts([100, 80, 60, 40, 55, 70]));
    expect(c.slice(0, 3)).toEqual([IMPULSE_UP, IMPULSE_UP, IMPULSE_UP]); expect(c.slice(3)).toEqual([IMPULSE_DOWN, IMPULSE_DOWN]);
  });
  it('top to bottom is red, then the pullback up is green', () => {
    const c = impulseSegmentColors(pts([40, 60, 80, 100, 85, 70]));
    expect(c.slice(0, 3)).toEqual([IMPULSE_DOWN, IMPULSE_DOWN, IMPULSE_DOWN]); expect(c.slice(3)).toEqual([IMPULSE_UP, IMPULSE_UP]);
  });
  it('ignores tiny jitter inside a leg', () => {
    const c = impulseSegmentColors(pts([100, 90, 91, 80, 81, 70]));
    expect(new Set(c)).toEqual(new Set([IMPULSE_UP]));
  });
  it('returns one colour per segment and handles very short strokes', () => {
    expect(impulseSegmentColors(pts([100, 70, 60, 75, 50])).length).toBe(4); expect(impulseSegmentColors([])).toEqual([]); expect(impulseSegmentColors(pts([5]))).toEqual([]);
  });
});
describe('Impulse-Retracement candles', () => {
  const run = (ys: number[]) => impulseCandles(ys.map((y, i) => ({ x: i * 12, y })));
  it('starting from the bottom: the impulse candles are green, the pullback candles red', () => {
    const c = run([200, 180, 160, 140, 120, 100, 80, 100, 120, 140, 160]);
    expect(c[0].up).toBe(true); expect(c[c.length - 1].up).toBe(false); expect(c.some((x) => x.up) && c.some((x) => !x.up)).toBe(true);
  });
  it('starting from the top: the impulse candles are red, the pullback candles green', () => {
    const c = run([80, 100, 120, 140, 160, 180, 200, 180, 160, 140, 120]);
    expect(c[0].up).toBe(false); expect(c[c.length - 1].up).toBe(true);
  });
  it('every candle body stays inside the drawn price range and has positive width', () => {
    const ys = [200, 150, 100, 130, 170]; for (const c of run(ys)) { expect(c.top).toBeGreaterThanOrEqual(Math.min(...ys)); expect(c.bottom).toBeLessThanOrEqual(Math.max(...ys)); expect(c.w).toBeGreaterThan(0); }
  });
  it('leaves a visible gap between neighbouring candles', () => {
    const c = impulseCandles(Array.from({ length: 40 }, (_, i) => ({ x: i * 6, y: 300 - i * 5 })), 28);
    expect(c.length).toBeGreaterThan(3);
    for (let i = 1; i < c.length; i++) expect(c[i].cx - c[i].w / 2 - (c[i - 1].cx + c[i - 1].w / 2)).toBeGreaterThan(4);
  });
  it('a stroke made of only two far-apart points still gives many small, evenly spaced candles', () => {
    const c = impulseCandles([{ x: 0, y: 200 }, { x: 200, y: 20 }], 28);
    expect(c.length).toBeGreaterThan(5);
    for (const k of c) expect(k.bottom - k.top).toBeLessThan(40); // 200px across, 180px up: about 25px of rise per candle
    expect(c.every((k) => k.up)).toBe(true);
  });
  it('returns nothing for a single point', () => { expect(impulseCandles([{ x: 0, y: 0 }])).toEqual([]); });
});
