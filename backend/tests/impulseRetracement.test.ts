import { describe, it, expect } from 'vitest';
import { impulseSegmentColors, IMPULSE_UP, IMPULSE_DOWN } from '../../src/components/FreehandWorkspace';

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
