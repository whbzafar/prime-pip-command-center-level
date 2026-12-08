import { describe, it, expect } from 'vitest';
import { backtest, type Snap } from '../../server/gexSnapshots';
import { briefOf } from '../../src/utils/gexBrief';

const snap = (d: string, spot: number, o: Partial<Snap> = {}): Snap => ({ d, spot, flip: null, callWall: spot * 1.01, putWall: spot * 0.99, magnet: null, maxPain: null, net: 1, regime: 'positive', uncertain: false, expMovePct: 0.01, ...o });
describe('forward test', () => {
  it('reports insufficient data honestly and never claims significance', () => {
    const r = backtest('X', [snap('2026-12-01', 100), snap('2026-12-02', 100.5), snap('2026-12-03', 99.8)]);
    expect(r.sufficient).toBe(false); expect(r.pairs).toBe(2); expect(r.notes.join(' ')).toMatch(/not a 3-5 year/);
  });
  it('compares each day only with the next recorded close (no look-ahead)', () => {
    const r = backtest('X', [snap('2026-12-01', 100), snap('2026-12-02', 100.5), snap('2026-12-03', 103)], 1);
    expect(r.wallHold).toEqual({ n: 2, held: 1, rate: 0.5 }); expect(r.expectedMove.inside).toBe(1);
  });
  it('skips pairs separated by long gaps and empty input', () => {
    expect(backtest('X', [snap('2026-12-01', 100), snap('2026-12-20', 101)]).pairs).toBe(0); expect(backtest('X', []).snapshots).toBe(0);
  });
  it('excludes unstable-regime days from the regime comparison', () => {
    const r = backtest('X', [snap('2026-12-01', 100, { uncertain: true }), snap('2026-12-02', 101)], 1); expect(r.regime.posN).toBe(0);
  });
});
describe('bilingual brief', () => {
  const g = { regime: 'negative' as const, uncertain: false, flip: 101, flipStatus: 'found' as const, callWall: 110, putWall: 95, maxPain: 100, expectedMove: { pct: 0.012, dte: 3 } };
  const b = briefOf(g, 'pts', (n) => n, 'DELAYED');
  it('has the same number of English and Urdu lines and contains the validated levels', () => {
    expect(b.en.length).toBe(b.ur.length); expect(b.en.join(' ')).toContain('110.00'); expect(b.ur.join(' ')).toContain('110.00'); expect(b.ur.join(' ')).toMatch(/[؀-ۿ]/);
  });
  it('says unstable when the regime sign is uncertain, and states when no flip exists', () => {
    const u = briefOf({ ...g, uncertain: true, flip: null, flipStatus: 'none' }, 'pts', (n) => n, 'STALE'); expect(u.en.join(' ')).toMatch(/unstable/); expect(u.en.join(' ')).toMatch(/No gamma flip/);
  });
  it('never calls delayed data real time', () => { expect(b.en[0]).toMatch(/not real time/); expect(b.en.join(' ')).not.toMatch(/\bLIVE\b/); });
});
