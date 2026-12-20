import { describe, it, expect, afterEach, vi } from 'vitest';
import { scoreAsset, type EngineContext } from './scoring.js';
import { GLOBAL_STOCK_SPECS, BASKET_SPECS, applyBasketConfidence, explainStockCoverage } from './globalStocks.js';
import { __setSnapshotForTest, type YahooRec } from './sources/snapshot.js';
import { issuerQuarter } from './sources/issuerReports.js';

const now=Date.parse('2026-12-20T10:00Z');
const context=(): EngineContext => ({ now, events:[], results:new Map(), policy:new Map() });
function score(symbol:string, ctx=context()) {
  const spec=[...GLOBAL_STOCK_SPECS,...BASKET_SPECS].find(s=>s.symbol===symbol)!;
  const result=scoreAsset(spec,ctx);
  ctx.results.set(symbol,result);
  return result;
}
function feed(stocks:Record<string,YahooRec>){
  vi.setSystemTime(now);
  __setSnapshotForTest({generatedAt:new Date(now).toISOString(),version:1,count:Object.keys(stocks).length,stocks,edgar:{},unavailable:[]});
}
afterEach(()=>{__setSnapshotForTest(null);vi.useRealTimers();});
describe('issuer statements',()=>{
  it.each([
    ['ENGROH',188091332000,146640327000,17983545000],
    ['HUBC',22108608000,17397174000,14623490000],
    ['AVN',4835177000,2166212000,-825381000],
  ] as const)('uses signed, single-quarter PKR values and links to %s', (symbol,rev,prior,net)=>{
    const a=score(symbol);
    const obs=a.pillars.flatMap(p=>p.indicators).filter(i=>i.observation);
    const value=(k:string)=>obs.find(i=>i.id===symbol+'_'+k)!.observation!;
    expect(value('rev')).toMatchObject({actual:rev,previous:prior,unit:'PKR'});
    expect(value('ni').actual).toBe(net);
    expect(value('op').sourceUrl).toMatch(/\.pdf#page=/);
    expect(value('op').releasedAt).toMatch(/^2026-10-/);
    expect(a.confidence).toBeGreaterThanOrEqual(40);
    expect(a.confidence).toBeLessThan(50);
    expect(a.score).not.toBeNull();
  });
  it('does not backfill before approval, after expiry, for an unknown company or over a later quarter',()=>{
    expect(issuerQuarter('HUBC',null,Date.parse('2026-10-27'))).toBeNull();
    expect(issuerQuarter('TRG',null,Date.parse('2027-03-01'))).toBeNull();
    expect(issuerQuarter('KEL',null,now)).toBeNull();
    const r=issuerQuarter('AVN',null,now)!.record;
    r.ts.quarterlyNetIncome.push(['2026-12-31',5000000]);
    expect(issuerQuarter('AVN',r,Date.parse('2027-02-10'))).toBeNull();
  });
  it('omits sales-based ratios for TRG and respects the minimum coverage threshold',()=>{
    const r=issuerQuarter('TRG',null,now)!.record;
    expect(score('TRG').score).toBeNull();
    r.ts.annualNetIncome=[['2026-06-30',-6781153000]];
    r.ts.annualStockholdersEquity=[['2026-06-30',27586360000]];
    r.ts.annualTotalRevenue=[['2026-06-30',743000]];
    delete r.ts.quarterlyNetIncome;
    feed({TRG:r});
    const a=score('TRG');
    const inds=a.pillars.flatMap(p=>p.indicators);
    expect(inds.find(i=>i.id==='TRG_nm')!.score).toBeNull();
    expect(inds.find(i=>i.id==='TRG_ni')!.observation?.actual).toBe(2754629000);
    expect(a.score).not.toBeNull();
  });
  it('names the last period for a stale report without manufacturing a score',()=>{
    const r=issuerQuarter('HUBC',null,now)!.record;
    r.ts={annualNetIncome:[['2023-06-30',1]]};
    feed({KEL:r});
    const ctx=context();
    const a=score('KEL',ctx);
    explainStockCoverage(ctx.results,now);
    expect(a.score).toBeNull();
    expect(a.summary).toContain('2023-06-30');
  });
  it('requires two distinct, adequately covered companies for the technology basket',()=>{
    feed({});
    const ctx=context();
    const avn=score('AVN',ctx);
    expect(score('PK-TECH',ctx).score).toBeNull();
    ctx.results.set('SYS',{...avn,symbol:'SYS',confidence:80,score:10});
    const b=score('PK-TECH',ctx);
    applyBasketConfidence(ctx.results);
    expect(b.score).not.toBeNull();
    expect(b.meta?.covered).toBe(2);
  });
});
