import { describe, it, expect } from 'vitest';
import { classifyEvent, evaluate, newsImpact, topAssets } from './newsImpact';

const dir = (i: ReturnType<typeof newsImpact>, s: string) => i.assets.find((a) => a.symbol === s)?.dir;

describe('newsImpact', () => {
  it('classifies common events', () => {
    expect(classifyEvent('Core CPI m/m')).toBe('INFLATION');
    expect(classifyEvent('Non-Farm Employment Change')).toBe('JOBS');
    expect(classifyEvent('Federal Funds Rate')).toBe('RATES');
    expect(classifyEvent('ISM Manufacturing PMI')).toBe('GROWTH');
    expect(classifyEvent('Crude Oil Inventories')).toBe('OIL');
    expect(classifyEvent('FOMC Meeting Minutes')).toBe('SPEECH');
    expect(classifyEvent('Something unusual')).toBe('OTHER');
  });
  it('hot US inflation: dollar up, gold down, EURUSD down, USDJPY up, indices down', () => {
    const i = newsImpact({ currency: 'USD', eventName: 'CPI y/y', importance: 'HIGH', actual: '3.5%', forecast: '3.2%', previous: '3.1%' });
    expect(i.state).toBe('RELEASED'); expect(i.currencyView).toBe('STRONGER');
    expect(dir(i, 'EURUSD')).toBe('DOWN'); expect(dir(i, 'USDJPY')).toBe('UP'); expect(dir(i, 'XAUUSD')).toBe('DOWN');
    expect(dir(i, 'DXY')).toBe('UP'); expect(dir(i, 'US500')).toBe('DOWN');
  });
  it('weak US jobs: dollar down, gold up, AUDUSD up', () => {
    const i = newsImpact({ currency: 'USD', eventName: 'Non-Farm Payrolls', importance: 'HIGH', actual: '120K', forecast: '180K' });
    expect(i.currencyView).toBe('WEAKER'); expect(dir(i, 'XAUUSD')).toBe('UP'); expect(dir(i, 'AUDUSD')).toBe('UP'); expect(dir(i, 'US500')).toBe('MIXED');
  });
  it('respects inverse indicators (unemployment rate higher = worse)', () => {
    expect(evaluate({ currency: 'USD', eventName: 'Unemployment Rate', actual: '4.5', forecast: '4.2', isInverseIndicator: true }).result).toBe('WORSE');
  });
  it('EUR data: base-currency pairs follow EUR, DAX reacts', () => {
    const i = newsImpact({ currency: 'EUR', eventName: 'German GDP q/q', importance: 'MEDIUM', actual: '0.5', forecast: '0.2' });
    expect(dir(i, 'EURUSD')).toBe('UP'); expect(dir(i, 'EURJPY')).toBe('UP'); expect(dir(i, 'GER40')).toBe('UP');
  });
  it('stronger yen weighs on the Nikkei and lifts gold slightly', () => {
    const i = newsImpact({ currency: 'JPY', eventName: 'BOJ Interest Rate Decision', importance: 'HIGH', actual: '0.5%', forecast: '0.25%' });
    expect(dir(i, 'USDJPY')).toBe('DOWN'); expect(dir(i, 'JP225')).toBe('DOWN'); expect(dir(i, 'XAUUSD')).toBe('UP');
  });
  it('pending events return both scenarios and no assets', () => {
    const i = newsImpact({ currency: 'GBP', eventName: 'CPI y/y', importance: 'HIGH', forecast: '2.1%' });
    expect(i.state).toBe('PENDING'); expect(i.assets).toHaveLength(0); expect(i.scenarios).not.toBeNull();
    expect(i.scenarios!.better.assets.find((a) => a.symbol === 'GBPUSD')?.dir).toBe('UP');
    expect(i.scenarios!.worse.assets.find((a) => a.symbol === 'GBPUSD')?.dir).toBe('DOWN');
  });
  it('in line = muted, oil build = oil down and USDCAD up', () => {
    expect(newsImpact({ currency: 'USD', eventName: 'CPI m/m', actual: '0.3%', forecast: '0.3%' }).headline).toMatch(/muted/);
    const o = newsImpact({ currency: 'USD', eventName: 'Crude Oil Inventories', importance: 'MEDIUM', actual: '4.2M', forecast: '1.0M' });
    expect(dir(o, 'USOIL')).toBe('DOWN'); expect(dir(o, 'USDCAD')).toBe('UP');
  });
  it('never throws on odd input and caps strength to 1..3', () => {
    const i = newsImpact({ currency: '', eventName: '', actual: '—', forecast: '—' });
    expect(i.assets).toEqual([]);
    const j = newsImpact({ currency: 'USD', eventName: 'CPI', importance: 'HIGH', actual: '9', forecast: '1' });
    expect(j.assets.every((a) => a.strength >= 1 && a.strength <= 3)).toBe(true);
    expect(topAssets(j, 3).length).toBeLessThanOrEqual(3);
  });
});
