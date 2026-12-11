import { describe, it, expect } from 'vitest';
import { MemKv } from './persist.js';
import { CreationService, lintPine, lintMql5, studyGuide } from './creation.js';
import { extractConcepts, chunkSegments, parseTranscript } from './course.js';

// synthetic, test-only candles (random walk with volatility) — never presented as market data
const bars = (n: number) => { let p = 2000, s = 7; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 - 0.5; }; return Array.from({ length: n }, (_, i) => { const o = p; const c = o + r() * 6; p = c; return { timestamp: 1_700_000_000_000 + i * 900_000, open: o, high: Math.max(o, c) + Math.abs(r()) * 2, low: Math.min(o, c) - Math.abs(r()) * 2, close: c, volume: 100 + Math.abs(r()) * 50 }; }); };
const RULE = { name: 'Test breakout', direction: 'long', entry: [{ type: 'breakout_high', lookback: 20 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 30 };

describe('creation engine', () => {
  it('rejects incomplete rules with questions instead of guessing', async () => { await expect(new CreationService(new MemKv()).fromRule('u', { name: 'x' })).rejects.toThrow(/incomplete/); });
  it('generates Pine/MQL5/doc with independent checks and honest labels', async () => {
    const svc = new CreationService(new MemKv()); const b = await svc.fromRule('u1', RULE, bars(900));
    const by = Object.fromEntries(b.artifacts.map((a) => [a.kind, a])); expect(Object.keys(by).sort()).toEqual(['mql5', 'pine', 'strategy-doc']);
    const names = (a: any) => a.report.checks.map((c: any) => c.name);
    expect(names(by.pine)).toContain('pine: interpreter run'); expect(names(by.pine)).toContain('look-ahead');
    const la = by.pine.report.checks.find((c: any) => c.name === 'look-ahead'); expect(la.verdict).toBe('verified');
    expect(by.mql5.report.checks.find((c: any) => c.name === 'mql5: compiler').verdict).toBe('unverifiable'); expect(by.mql5.status).not.toBe('verified');
    expect(by.mql5.report.checks.filter((c: any) => c.verdict === 'refuted')).toEqual([]);
    expect(b.backtest?.costNote).toMatch(/not a forecast/);
    expect((await svc.list('u1')).length).toBe(1); await expect(svc.get('u2', b.id)).rejects.toThrow(/Not found/);
  });
  it('without candles it says unverifiable instead of pretending', async () => { const b = await new CreationService(new MemKv()).fromRule('u1', RULE, []); const p = b.artifacts.find((a) => a.kind === 'pine')!; expect(p.status).toBe('verified-static-only'); expect(p.report.checks.find((c) => c.name === 'look-ahead')!.verdict).toBe('unverifiable'); });
  it('lint catches look-ahead, forming-candle reads and unbalanced code', () => {
    expect(lintPine('//@version=5\nindicator("x")\nx = request.security(syminfo.tickerid, "D", close, lookahead=barmerge.lookahead_on)').find((c) => c.name === 'pine: no look-ahead security()')!.verdict).toBe('refuted');
    expect(lintPine('indicator("x"').some((c) => c.verdict === 'refuted')).toBe(true);
    expect(lintMql5('int OnInit(){return 0;} void OnTick(){ double c=iClose(_Symbol,PERIOD_M15,0); } // DEMO').find((c) => c.name === 'mql5: uses closed candles')!.verdict).toBe('refuted');
    expect(lintMql5('void OnTick({').find((c) => c.name === 'mql5: balanced brackets/strings')!.verdict).toBe('refuted');
  });
  it('builds a cited study guide from a course', async () => {
    const text = 'Volume spread analysis is a method that compares volume with price spread. A spring is a quick dip under support that closes back inside the range. An upthrust is a bar that pokes above resistance and closes near the low. '.repeat(1) + Array.from({ length: 10 }, () => 'Effort and result with volume and spread near support and resistance matter to the spring and the upthrust.').join(' ');
    const chunks = chunkSegments(parseTranscript(text), 30); const { concepts } = extractConcepts(chunks);
    const guide = studyGuide({ title: 'VSA', concepts, source: { kind: 'text' }, flags: [] }); expect(guide).toMatch(/# Study guide: VSA/); expect(guide).toMatch(/Cited at/);
  });
});
