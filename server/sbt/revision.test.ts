import {it,expect} from 'vitest';
import {instrument, scannerInputs} from './sbtScanner';
import {reconcileRevision,ensureRevision,matchesStrategy,selectStrategy} from './liveLevels';
import {courseInput} from '../agent/courseBench';

it('recognizes the count callback with an inline revision comment',()=>{
 const stub='f_cnt(int slot, int dir, int d) =>   // revision\n    na\n    strategy.entry(idS, strategy.long)';
 expect(instrument(stub)).toContain('PPFXOUT#');
 expect(instrument(stub.replace('=>','=> false'))).toBeNull();
});
it('retries an unavailable private library without trusting an unversioned feed',async()=>{
 selectStrategy('');
 try {
  expect(await ensureRevision(async()=>({version:null}))).toBe(false);
  expect(matchesStrategy({})).toBe(false);
  expect(await ensureRevision(async()=>({version:'v6.09'}))).toBe(true);
  expect(matchesStrategy({strategyVersion:'v6.09'})).toBe(true);
  await ensureRevision(async()=>{throw Error('unexpected retry')});
 }finally{selectStrategy('')}
});
it('drops old or unversioned batches when switching H1 strategy',()=>{
 selectStrategy('v6.09');
 try {
  expect(matchesStrategy({})).toBe(false);
  expect(matchesStrategy({strategyVersion:'v5.98'})).toBe(false);
  expect(matchesStrategy({strategyVersion:'v6.09'})).toBe(true);
 }finally{selectStrategy('')}
});
it('accepts bounded guest attachments only for questions',()=>{
 const request={mode:'ask',question:'Read this',attachment:{mimeType:'application/pdf',data:'JVBERi0xLjQ='}};
 expect(courseInput(request).parts[0].inlineData.mimeType).toBe('application/pdf');
 expect(()=>courseInput({...request,mode:'pine'})).toThrow();
 expect(()=>courseInput({...request,attachment:{mimeType:'application/pdf',data:'abcd'}})).toThrow();
});

it('enables the setup simulation without mutating chart settings',()=>{
 const inputs=scannerInputs();
 expect(inputs.trOn).toBe(true);
 inputs.trOn=false;
 expect(scannerInputs().trOn).toBe(true);
});

it('recovers the private library revision after cold start and keeps concurrent admin edits',async()=>{
  selectStrategy('startup');
  try {
    await reconcileRevision(async()=>({version:'fallback',source:'bundled'}));
    expect(matchesStrategy({strategyVersion:'startup'})).toBe(true);
    await reconcileRevision(async()=>({version:'active',source:'library'}));
    expect(matchesStrategy({strategyVersion:'active'})).toBe(true);
    await reconcileRevision(async()=>{selectStrategy('admin');return {version:'late',source:'library'}});
    expect(matchesStrategy({strategyVersion:'admin'})).toBe(true);
  } finally {selectStrategy('')}
});
