import { describe, it, expect } from 'vitest';
import { DEFAULT_FIB_LEVELS, defaultFibConfig, fibLevelY, fibLevelPrice, fibLabel, normalizeFibLevels, fibVerticalExtent } from '../../src/utils/fibonacci';

describe('Fibonacci Retracement maths (TradingView convention)', () => {
  it('level 0 is on the end point and level 1 on the start point', () => {
    expect(fibLevelY(100, 300, 0)).toBe(300); // start y=100, end y=300
    expect(fibLevelY(100, 300, 1)).toBe(100);
    expect(fibLevelY(100, 300, 0.5)).toBe(200);
  });
  it('levels above 1 continue past the start point, negatives past the end point', () => {
    expect(fibLevelY(100, 300, 1.618)).toBeCloseTo(300 - 200 * 1.618, 6);
    expect(fibLevelY(100, 300, -0.5)).toBe(400);
  });
  it('reverse swaps the two ends', () => {
    expect(fibLevelY(100, 300, 0, true)).toBe(100);
    expect(fibLevelY(100, 300, 1, true)).toBe(300);
  });
  it('prices follow the same rule and are undefined until both prices are given', () => {
    expect(fibLevelPrice(3800, 3700, 0)).toBe(3700);
    expect(fibLevelPrice(3800, 3700, 1)).toBe(3800);
    expect(fibLevelPrice(3800, 3700, 0.5)).toBe(3750);
    expect(fibLevelPrice(3800, 3700, 1.618)).toBeCloseTo(3700 + 100 * 1.618, 6);
    expect(fibLevelPrice(undefined, 3700, 0.5)).toBeUndefined();
  });
  it('labels look like TradingView: "0.618 (3,721.16)"', () => {
    expect(fibLabel(0.618, 3721.16, true, true)).toBe('0.618 (3,721.16)');
    expect(fibLabel(0.5, undefined, true, true)).toBe('0.5');
    expect(fibLabel(2, 3648.5, false, true)).toBe('3,648.50');
    expect(fibLabel(0.236, 1, false, false)).toBe('');
  });
  it('ships the TradingView default level set including 4.618', () => {
    const v = DEFAULT_FIB_LEVELS.map((l) => l.value);
    for (const x of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.414, 1.618, 2, 2.414, 3, 3.272, 4, 4.272, 4.618]) expect(v).toContain(x);
  });
  it('custom levels: invalid and duplicate values are dropped, the rest sorted', () => {
    const out = normalizeFibLevels([
      { value: 2, color: '#fff', visible: true }, { value: NaN, color: '#fff', visible: true },
      { value: 0.5, color: '#000', visible: true }, { value: 2, color: '#111', visible: true }, { value: -0.272, color: '#222', visible: false },
    ]);
    expect(out.map((l) => l.value)).toEqual([-0.272, 0.5, 2]);
  });
  it('vertical extent covers every visible level (used for hit testing)', () => {
    const cfg = defaultFibConfig();
    const e = fibVerticalExtent(100, 200, cfg);
    expect(e.minY).toBeLessThan(100 - 100 * 3); // 4.618 is far above the start point
    expect(e.maxY).toBe(200);
  });
});
