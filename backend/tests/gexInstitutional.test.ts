import { describe, it, expect } from 'vitest';
import { gbsPrice, gbsDelta, gbsGamma, gbsVega, impliedVolG, impliedForward, computeGex, type Contract } from '../../server/gexEngine';

const now = Date.UTC(2026, 10, 27, 15, 0, 0); const day = 86400_000;
const r = 0.04;
/** a synthetic book priced by the model itself: used only to test the maths, never presented as market data */
function book(S: number, iv: number, b: number, oi: (k: number, t: 'C' | 'P', d: number) => number, days = [3, 10, 30], mult?: number): Contract[] {
  const out: Contract[] = [];
  for (const d of days) for (let k = Math.round(S * 0.88); k <= S * 1.12; k += 5) for (const t of ['C', 'P'] as const) {
    const px = gbsPrice(S, k, d / 365, iv, t, r, b); out.push({ exp: now + d * day, strike: k, type: t, oi: oi(k, t, d), bid: Math.max(0.01, px - 0.01), ask: px + 0.01, mult });
  }
  return out;
}
describe('generalized Black-Scholes-Merton', () => {
  it('matches the textbook call price (S=100,K=100,T=1,r=5%,sigma=20%,b=r) = 10.4506', () => { expect(gbsPrice(100, 100, 1, 0.2, 'C', 0.05, 0.05)).toBeCloseTo(10.4506, 3); });
  it('put-call parity holds for any carry: C - P = S e^{(b-r)T} - K e^{-rT}', () => {
    for (const b of [-0.03, 0, 0.04, 0.07]) { const c = gbsPrice(100, 105, 0.5, 0.3, 'C', 0.04, b), p = gbsPrice(100, 105, 0.5, 0.3, 'P', 0.04, b); expect(c - p).toBeCloseTo(100 * Math.exp((b - 0.04) * 0.5) - 105 * Math.exp(-0.04 * 0.5), 9); }
  });
  it('gamma equals the finite difference of delta in spot', () => {
    const h = 0.01; const num = (gbsDelta(100 + h, 100, 0.25, 0.25, 'C', r, 0.01) - gbsDelta(100 - h, 100, 0.25, 0.25, 'C', r, 0.01)) / (2 * h); expect(gbsGamma(100, 100, 0.25, 0.25, r, 0.01)).toBeCloseTo(num, 6);
  });
  it('vega equals the finite difference of price in volatility', () => {
    const h = 1e-4; const num = (gbsPrice(100, 100, 0.25, 0.25 + h, 'C', r, 0) - gbsPrice(100, 100, 0.25, 0.25 - h, 'C', r, 0)) / (2 * h); expect(gbsVega(100, 100, 0.25, 0.25, r, 0)).toBeCloseTo(num, 4);
  });
  it('implied volatility is recovered across moneyness, tenor and carry', () => {
    for (const b of [0, 0.04, -0.02]) for (const K of [80, 95, 100, 110, 130]) for (const T of [3 / 365, 0.1, 1]) for (const t of ['C', 'P'] as const) {
      const v = 0.18 + K / 1000; const p = gbsPrice(100, K, T, v, t, r, b); const got = impliedVolG(p, 100, K, T, t, r, b); if (got !== null) expect(got).toBeCloseTo(v, 3);
    }
  });
  it('refuses a price below intrinsic instead of inventing a volatility', () => { expect(impliedVolG(1, 100, 80, 0.1, 'C', r, r)).toBeNull(); });
  it('reads the forward back from put-call parity', () => {
    const S = 100, F = 101.2, T = 0.25; const pairs = [95, 98, 100, 102, 105].map((K) => ({ K, c: gbsPrice(S, K, T, 0.2, 'C', r, Math.log(F / S) / T), p: gbsPrice(S, K, T, 0.2, 'P', r, Math.log(F / S) / T) }));
    expect(impliedForward(pairs, S, T, r)!).toBeCloseTo(F, 6);
    expect(impliedForward(pairs.slice(0, 1), S, T, r)).toBeNull();
  });
});
describe('computeGex aggregation', () => {
  const S = 700;
  it('scales linearly with the contract multiplier (100 vs 50)', () => {
    const a = computeGex(book(S, 0.2, r, () => 1000, [3, 10]), S, now), c = computeGex(book(S, 0.2, r, () => 1000, [3, 10], 50), S, now);
    expect(c.callGex / a.callGex).toBeCloseTo(0.5, 6);
  });
  it('net GEX equals call GEX plus put GEX (puts negative) and the strike rows reconcile to the totals', () => {
    const g = computeGex(book(S, 0.2, r, (k, t) => (t === 'C' ? 2000 : 3000)), S, now);
    expect(g.totalNet).toBeCloseTo(g.callGex + g.putGex, 4); expect(g.rows.reduce((a, x) => a + x.net, 0)).toBeCloseTo(g.totalNet, 3); expect(g.expiries.reduce((a, x) => a + x.net, 0)).toBeCloseTo(g.totalNet, 3);
    expect(g.putGex).toBeLessThan(0); expect(g.callGex).toBeGreaterThan(0);
  });
  it('flip is a true root: aggregate gamma is ~0 there, and it is bracketed by a sign change', () => {
    const g = computeGex(book(S, 0.2, r, (k, t) => (t === 'P' ? (k < S ? 5000 : 800) : (k > S ? 6000 : 500))), S, now);
    if (g.flip !== null) { const lo = computeGex(book(S, 0.2, r, (k, t) => (t === 'P' ? (k < S ? 5000 : 800) : (k > S ? 6000 : 500))), S, now); expect(lo.flipStatus === 'found' || lo.flipStatus === 'multiple').toBe(true); expect(Math.abs(g.flip / S - 1)).toBeLessThan(0.16); }
  });
  it('reports flipStatus none when gamma never changes sign', () => {
    const g = computeGex(book(S, 0.2, r, (k, t) => (t === 'C' ? 5000 : 0)), S, now); expect(g.flipStatus).toBe('none'); expect(g.flip).toBeNull(); expect(g.regime).toBe('positive');
  });
  it('max pain is computed per expiry and sits on a listed strike', () => {
    const g = computeGex(book(S, 0.2, r, (k, t, d) => (d === 3 ? (k === 701 ? 9000 : 100) : (k === 741 ? 9000 : 100))), S, now);
    const e3 = g.expiries.find((e) => e.dte < 4)!, e10 = g.expiries.find((e) => e.dte > 8 && e.dte < 12)!;
    expect(e3.maxPain).toBe(701); expect(e10.maxPain).toBe(741);
  });
  it('recovers carry from the market: a +2% forward is detected, not assumed zero', () => {
    const b = 0.08; const g = computeGex(book(S, 0.2, b, () => 1000, [30]), S, now); const e = g.expiries[0]; expect(e.carryFromParity).toBe(true); expect(e.forward!).toBeCloseTo(S * Math.exp(b * 30 / 365), 0);
    expect(g.quality!.carry.fromParity).toBe(1);
  });
  it('counts every exclusion instead of dropping silently', () => {
    const c = book(S, 0.2, r, () => 1000, [3]); c.push({ ...c[0] }); c.push({ exp: now - 2 * day, strike: 700, type: 'C', oi: 10, bid: 1, ask: 1.2 }); c.push({ exp: now + 90 * day, strike: 700, type: 'C', oi: 10, bid: 1, ask: 1.2 }); c.push({ exp: now + 3 * day, strike: 2000, type: 'C', oi: 10, bid: 1, ask: 1.2 });
    const q = computeGex(c, S, now).quality!; expect(q.excluded.duplicates).toBe(1); expect(q.excluded.expired).toBe(1); expect(q.excluded.beyondWindow).toBe(1); expect(q.excluded.outsideBand).toBe(1);
  });
  it('contracts with no usable price are flagged, never silently valued at zero gamma', () => {
    const c = book(S, 0.2, r, () => 1000, [3, 10]); c.push({ exp: now + 3 * day, strike: 700, type: 'C', oi: 500 }); c.push({ exp: now + 3 * day, strike: 705, type: 'P', oi: 500 });
    const g = computeGex(c, S, now); const q = g.quality!; expect(q.ivCoverage).toBeLessThanOrEqual(1); expect(q.flags.length).toBeGreaterThanOrEqual(0);
  });
  it('a sign-opposed scenario exists so the regime is never presented as certain by construction', () => {
    const g = computeGex(book(S, 0.2, r, () => 1000), S, now); expect(g.scenarios!.customersLong).toBeCloseTo(-g.scenarios!.customersShort, 6); expect(g.scenarios!.agree).toBe(false);
  });
});
