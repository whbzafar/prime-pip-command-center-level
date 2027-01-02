import { describe, it, expect } from 'vitest';
import { detectGaps, savedScan } from './commandCenter';

const base = { sources: [], assets: [], snapshotAgeMin: 10, unmatched: {}, levelsAgeMin: 30, storageMode: 'redis' };
describe('command center gap detection', () => {
  it('reports nothing when everything measured is healthy', () => expect(detectGaps(base)).toEqual([]));
  it('flags a down source as critical with evidence', () => {
    const f = detectGaps({ ...base, sources: [{ id: 'fred', name: 'FRED', status: 'down', lastError: 'timeout', lastSuccess: null }] });
    expect(f[0].severity).toBe('critical'); expect(f[0].evidence?.[0]).toContain('FRED');
  });
  it('flags stale level alerts, non-durable storage and unscored releases, most severe first', () => {
    const f = detectGaps({ ...base, levelsAgeMin: 400, storageMode: 'temporary', unmatched: { US: ['ADP Employment'] } });
    expect(f.map((x) => x.id)).toEqual(['levels-stale', 'storage', 'unmatched']);
  });
  it('ignores stocks when judging coverage, reports thin markets', () => {
    const f = detectGaps({ ...base, assets: [{ symbol: 'AAPL', name: 'Apple', assetClass: 'STOCKS', score: null, confidence: 0 }, { symbol: 'NZD', name: 'NZD', assetClass: 'FOREX', score: 5, confidence: 40 }] });
    expect(f).toHaveLength(1); expect(f[0].evidence).toHaveLength(1);
  });
});

describe('the history the engine keeps on the server', () => {
  const ok = { lastScan: 5, scans: 2, research: [], findings: [], history: [] };
  it('is taken over when it is whole', () => expect(savedScan(ok)).toBe(ok));
  it('is ignored when it is missing or damaged', () => { for (const x of [null, undefined, 'x', {}, { ...ok, history: null }, { ...ok, scans: 'two' }]) expect(savedScan(x)).toBeNull(); });
});

import {auditAssets} from './commandCenter'
import {EvaluationEngine} from '../evolution/evaluationEngine'
import {SelfHealthMonitor} from '../evolution/selfHealthMonitor'
it('never treats missing measurements as successful',()=>{
 expect(new EvaluationEngine().evaluateOutcome('cooldown').verdict).toBe('INCONCLUSIVE')
 expect(new SelfHealthMonitor().getSystemHealthSummary()).toMatchObject({status:'UNKNOWN',overallUptime:null,recentIncidents:[]})
 const a={symbol:'EUR',score:0,confidence:70,updatedAt:new Date().toISOString()}
 expect(auditAssets([a,{...a,symbol:'eur'},{...a,symbol:'USD',updatedAt:'bad'},{...a,symbol:'CAD',updatedAt:'2000-01-01'}])).toMatchObject({passed:0,duplicates:2,unknown:1,stale:1})
 expect(auditAssets([a])).toMatchObject({passed:1})
})
it('omits raw source errors from the feed finding',()=>{
 expect(JSON.stringify(detectGaps({...base,sources:[{id:'x',name:'Feed',status:'down',lastSuccess:null,lastError:'test-private-value'}]}))).not.toContain('test-private-value')
})
