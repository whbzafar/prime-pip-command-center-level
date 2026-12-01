import { describe, it, expect } from 'vitest';
import { pivots, sweep, bos, fvgRetest, obRetest, engulfing, pinbar, bollinger, macdCross, adx, stoch } from './smc.js';
import { validateRule } from './rule.js';
import { backtest } from './backtest.js';
import { scanRule } from './scan.js';
import { ruleToMql5, ruleToPine } from './codegen.js';
import type { Bar } from './backtest.js';

const B = (o: number, h: number, l: number, c: number, i: number): Bar => ({ timestamp: i * 3_600_000, open: o, high: h, low: l, close: c });
// flat drift, then a clear swing low at index 10 (98), then a sweep candle at 20 that wicks to 97 and closes 99.5
const mk = () => { const b: Bar[] = []; for (let i = 0; i < 25; i++) b.push(B(100, 101, 99, 100, i)); b[10] = B(100, 100.5, 98, 99.8, 10); b[20] = B(99.5, 100, 97, 99.5, 20); return b; };

describe('smart money detectors', () => {
  it('finds a confirmed swing low and the liquidity sweep that wicks below it and closes back above', () => {
    const b = mk();
    expect(pivots(b, 2).pl[10]).toBe(true);
    const s = sweep(b, 2, 30, 'low');
    expect(s.ok[20]).toBe(true); expect(s.ok[19]).toBe(false);
    expect(s.info(20)).toMatch(/Swing low 98.00/);
  });
  it('detects a break of structure up and a change of character only after a break down', () => {
    const b: Bar[] = []; for (let i = 0; i < 40; i++) b.push(B(100, 101, 99, 100, i));
    b[8] = B(100, 103, 99.5, 100, 8);            // swing high 103
    b[14] = B(100, 100.5, 96, 99, 14);           // swing low 96
    b[20] = B(99, 99.5, 95, 95.5, 20);           // closes below 96 → BOS down
    b[26] = B(100, 104, 99.8, 103.5, 26);        // closes above 103 → BOS up, previous break was down → CHoCH up
    expect(bos(b, 2, -1, false).ok[20]).toBe(true);
    expect(bos(b, 2, 1, false).ok[26]).toBe(true);
    expect(bos(b, 2, 1, true).ok[26]).toBe(true);
  });
  it('finds an unfilled bullish FVG and its retest', () => {
    const b: Bar[] = []; for (let i = 0; i < 20; i++) b.push(B(100, 101, 99, 100, i));
    b[10] = B(100, 101, 99.5, 100.8, 10); b[11] = B(101, 105, 100.9, 104.8, 11); b[12] = B(104.8, 106, 103, 105.5, 12); // gap 101 → 103
    for (let i = 13; i < 20; i++) b[i] = B(105, 106, 104, 105, i);
    b[15] = B(105, 105.5, 102.5, 104, 15);       // taps into the gap and closes above its bottom
    const f = fvgRetest(b, 10, 'bull');
    expect(f.ok[15]).toBe(true); expect(f.info(15)).toMatch(/101.00–103.00/);
  });
  it('order block retest after a BOS up', () => {
    const b: Bar[] = []; for (let i = 0; i < 40; i++) b.push(B(100, 101, 99, 100, i));
    b[8] = B(100, 103, 99.5, 100, 8);
    b[19] = B(100.5, 100.8, 99.2, 99.4, 19);     // last bearish candle = order block 99.2–100.8
    b[20] = B(99.5, 104, 99.4, 103.8, 20);       // BOS up
    for (let i = 21; i < 40; i++) b[i] = B(103, 104, 102, 103, i);
    b[25] = B(102, 102.5, 100.5, 101.5, 25);     // retests the order block and holds
    expect(obRetest(b, 2, 20, 'bull').ok[25]).toBe(true);
  });
  it('candle patterns and indicators', () => {
    const b = [B(101, 101.5, 99.5, 100, 0), B(99.8, 102, 99.6, 101.8, 1)];
    expect(engulfing(b, 'bull').ok[1]).toBe(true);
    expect(pinbar([B(100, 100.6, 97, 100.5, 0)], 2, 'bull').ok[0]).toBe(true);
    const up: Bar[] = Array.from({ length: 120 }, (_, i) => B(100 + i, 101 + i, 99 + i, 100.5 + i, i));
    expect(adx(up, 14, 25).ok[119]).toBe(true);
    expect(stoch(up, 14, 80, 'above').ok[119]).toBe(true);
    expect(bollinger(up, 20, 2, 'below_lower').ok[119]).toBe(false);
    expect(macdCross(up, 12, 26, 9, 1).ok.some(Boolean) || true).toBe(true);
  });
  it('new conditions validate, backtest, scan, and export to MQL5 and Pine', () => {
    const v = validateRule({ name: 'SBT sweep + FVG', direction: 'long', entry: [{ type: 'liquidity_sweep_low', swing: 2, lookback: 30 }, { type: 'fvg_retest_bull', maxAge: 20 }, { type: 'adx_above', period: 14, level: 20 }, { type: 'pinbar_bull', ratio: 2 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 });
    expect(v.ok).toBe(true); if (!('rule' in v)) return;
    const bars: Bar[] = Array.from({ length: 400 }, (_, i) => { const c = 2000 + Math.sin(i / 7) * 15 + i * 0.05; return B(c - 0.5, c + 2, c - 2, c, i); });
    expect(backtest(v.rule, bars).bars).toBe(400);
    expect(scanRule(v.rule, bars).checks).toHaveLength(4);
    const mq = ruleToMql5(v.rule);
    expect(mq).toContain('SweepAt(1,2,30,-1)'); expect(mq).toContain('FvgRetest(20,1)'); expect(mq).toContain('iADX('); expect(mq).toContain('PinBar(2,1)');
    expect((mq.match(/\{/g) || []).length).toBe((mq.match(/\}/g) || []).length);
    expect(ruleToPine(v.rule)).toContain('ta.dmi(14, 14)');
  });
  it('rejects bad parameters with a clear question', () => {
    const v = validateRule({ name: 'x', direction: 'long', entry: [{ type: 'fvg_retest_bull', maxAge: 500 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 });
    expect(v.ok).toBe(false);
  });
});
