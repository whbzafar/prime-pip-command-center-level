import { describe, it, expect } from 'vitest';
import { buildOutlook, assetHorizon, gexSymbolFor, gexOverlay, biasOf } from './outlook.js';
import { fxPairs } from './pairs.js';
import { SYMBOLS } from '../gexService.js';
import type { AssetResult, MacroSnapshot, PairResult, PillarResult } from './types.js';

const pil = (id: string, score: number | null, weight = 10): PillarResult => ({ id, name: id, description: '', weight, score, bullishPct: null, coverage: 1, indicators: [], reasoning: '' });
const asset = (symbol: string, cls: AssetResult['assetClass'], pillars: PillarResult[], score: number | null, confidence = 80): AssetResult =>
  ({ symbol, name: symbol, assetClass: cls, score, bullishPct: 50, bearishPct: 50, bias: 'NEUTRAL', confidence, pillars, summary: '', topDrivers: [], updatedAt: new Date().toISOString() });
const pair = (symbol: string, base: string, quote: string, cls: PairResult['assetClass'], score: number | null): PairResult =>
  ({ symbol, display: `${base}/${quote}`, base, quote, assetClass: cls, score, bullishPct: null, bias: 'NEUTRAL', confidence: 80, baseScore: null, quoteScore: null, explanation: '' });
const snap = (assets: AssetResult[], pairs: PairResult[]): MacroSnapshot => ({ generatedAt: new Date().toISOString(), assets, pairs, correlations: { w30: null, w90: null }, releases: [], upcoming: [], sources: [], methodologyVersion: 't' });

describe('pair identification', () => {
  it('builds exactly the 28 standard FX pairs in market convention', () => {
    const got = fxPairs().map(([b, q]) => b + q).sort();
    const want = ['EURUSD','GBPUSD','AUDUSD','NZDUSD','USDCAD','USDCHF','USDJPY','EURGBP','EURAUD','EURNZD','EURCAD','EURCHF','EURJPY','GBPAUD','GBPNZD','GBPCAD','GBPCHF','GBPJPY','AUDNZD','AUDCAD','AUDCHF','AUDJPY','NZDCAD','NZDCHF','NZDJPY','CADCHF','CADJPY','CHFJPY'].sort();
    expect(got).toEqual(want);
  });
  it('GEX symbol mapping for pairs is correct', () => {
    expect(gexSymbolFor(SYMBOLS, 'XAUUSD')).toBe('GOLD');
    expect(gexSymbolFor(SYMBOLS, 'EURUSD')).toBe('FXE');
    expect(gexSymbolFor(SYMBOLS, 'USDJPY')).toBe('FXY');
    expect(gexSymbolFor(SYMBOLS, 'GBPJPY')).toBeNull();
  });
});

describe('outlook maths', () => {
  const eur = asset('EUR', 'FOREX', [pil('monetary', 40), pil('risk', -20), pil('positioning', 10)], 20);
  const usd = asset('USD', 'FOREX', [pil('monetary', -10), pil('risk', 30), pil('positioning', 10)], 0);
  const s = snap([eur, usd], [pair('EURUSD', 'EUR', 'USD', 'FOREX', 12.5)]);
  it('long-term excludes fast pillars; pair = (base - quote)/2', () => {
    const o = buildOutlook(s, 'EURUSD')!;
    const lt = o.horizons.find((h) => h.horizon === 'long')!;
    // EUR long = (40+10)/2 = 25 ; USD long = (-10+10)/2 = 0 ; pair = 12.5
    expect(assetHorizon(eur, 'long').score).toBe(25);
    expect(lt.score).toBe(12.5);
  });
  it('this week equals the pair score shown in lists', () => { expect(buildOutlook(s, 'EURUSD')!.horizons.find((h) => h.horizon === 'short')!.score).toBe(12.5); });
  it('today double-weights fast pillars and halves positioning', () => {
    // EUR: (40*1 + -20*2 + 10*0.5)/(1+2+0.5) = 5/3.5 = 1.4286 -> 1.4
    expect(assetHorizon(eur, 'daily').score).toBe(1.4);
  });
  it('USD-priced asset uses its own score; unknown symbol is null; accepts slash', () => {
    const xau = asset('XAU', 'COMMODITIES', [pil('rates', 30), pil('dollar', 10)], 22.5);
    const s2 = snap([xau], [pair('XAUUSD', 'XAU', 'USD', 'COMMODITIES', 22.5)]);
    expect(buildOutlook(s2, 'XAU/USD')!.horizons[1].score).toBe(22.5);
    expect(buildOutlook(s2, 'NOPE')).toBeNull();
  });
  it('missing data gives no call, never a guess', () => {
    const none = asset('XAU', 'COMMODITIES', [pil('rates', null)], null);
    const o = buildOutlook(snap([none], [pair('XAUUSD', 'XAU', 'USD', 'COMMODITIES', null)]), 'XAUUSD')!;
    expect(o.horizons.every((h) => h.score === null && h.conviction === 'none')).toBe(true);
  });
  it('bias thresholds follow the engine', () => { expect(biasOf(30)).toBe('BULLISH'); expect(biasOf(0)).toBe('NEUTRAL'); });
});

describe('gex overlay', () => {
  const base = { symbol: 'GOLD', spot: 346.87, fetchedAt: Date.now(), result: { regime: 'negative', flip: 347.15, callWall: 350, putWall: 335, expectedMove: { pct: 0.012, abs: 4, dte: 3 }, totalNet: -1 } };
  it('shows unit-free % distance from price, never raw ETF-unit levels', () => {
    const l = gexOverlay(base, 'XAUUSD');
    expect(l[0].en).toContain('NEGATIVE'); expect(l[1].en).toContain('flip +0.08%'); expect(l[1].en).toContain('call wall +0.90%'); expect(l[1].en).toContain('put wall -3.42%'); expect(l[1].en).not.toContain('347.15');
  });
  it('hides levels for mirrored ETFs', () => { expect(gexOverlay({ ...base, convert: { to: 'USDJPY', inverse: true } }, 'USDJPY')[1].en).toContain('not shown'); });
});

it('does not infer a directional outlook from sparse stock inputs',()=>{
 const stock=asset('ABC','STOCKS',[pil('rates',80)],null,18);
 expect(buildOutlook(snap([stock],[]),'ABC')?.horizons.map(h=>h.score)).toEqual([null,null,null]);
});
it('keeps signed decimal values in headlines',()=>{
 const gold=asset('XAU','COMMODITIES',[pil('rates',-10.5)],-10.5);
 expect(buildOutlook(snap([gold],[]),'XAU')?.horizons.every(h=>h.headline.en.includes('-10.5'))).toBe(true);
});
