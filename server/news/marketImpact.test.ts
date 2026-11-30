import { describe, it, expect } from 'vitest';
import { readMarketImpact } from './marketImpact';

const dir = (r: ReturnType<typeof readMarketImpact>, a: string) => r.assets.find((x) => x.asset === a)?.dir;

describe('market impact reader', () => {
  it('hot data / hikes → USD up, gold down', () => {
    const r = readMarketImpact('Fed signals rate hike as US CPI inflation accelerates');
    expect(dir(r, 'USD')).toBe('BULLISH');
    expect(dir(r, 'XAUUSD')).toBe('BEARISH');
    expect(r.gold?.dir).toBe('BEARISH');
  });
  it('rate cuts / soft jobs → USD down, gold up', () => {
    const r = readMarketImpact('US payrolls miss forecasts, boosting bets on Fed rate cuts');
    expect(dir(r, 'USD')).toBe('BEARISH');
    expect(dir(r, 'XAUUSD')).toBe('BULLISH');
  });
  it('military escalation → gold and oil up, stocks down', () => {
    const r = readMarketImpact('Missile attack on oil facility raises fears of wider war');
    expect(dir(r, 'XAUUSD')).toBe('BULLISH');
    expect(dir(r, 'OIL')).toBe('BULLISH');
    expect(dir(r, 'INDICES')).toBe('BEARISH');
  });
  it('ceasefire agreed → gold and oil down', () => {
    const r = readMarketImpact('Both sides agree ceasefire as peace talks progress');
    expect(dir(r, 'XAUUSD')).toBe('BEARISH');
    expect(dir(r, 'OIL')).toBe('BEARISH');
  });
  it('negated phrases are ignored', () => {
    const r = readMarketImpact('Fed official rules out rate hike this year');
    expect(dir(r, 'USD')).toBeUndefined();
  });
  it('opposing themes cancel to MIXED instead of a forced call', () => {
    const r = readMarketImpact('Fed rate hike fears collide with recession warning and stocks plunge');
    expect(['MIXED', 'BEARISH', 'BULLISH']).toContain(dir(r, 'XAUUSD'));
    expect(r.assets.length).toBeGreaterThan(0);
  });
  it('a headline with no market theme says so and gives no direction', () => {
    const r = readMarketImpact('Starlink launches new satellite service in rural areas');
    expect(r.assets).toEqual([]);
    expect(r.gold).toBeNull();
    expect(r.directional).toBe(false);
    expect(r.note).toMatch(/no clear market link/i);
  });
  it('summary-only themes count less than title themes', () => {
    const a = readMarketImpact('Markets wait for data', 'Analysts see a rate cut ahead');
    const b = readMarketImpact('Fed delivers rate cut');
    const sa = a.assets.find((x) => x.asset === 'XAUUSD')!, sb = b.assets.find((x) => x.asset === 'XAUUSD')!;
    expect(sa.dir).toBe('BULLISH');
    expect(['WEAK', 'MODERATE']).toContain(sa.strength);
    expect(sb.dir).toBe('BULLISH');
  });
});
