import {expect,it,vi} from 'vitest';
import {brokerContext} from './brokerContext';

it('keeps the selected venue, timeframe and chart key and never substitutes missing series',async()=>{
  const read=vi.fn(async (_feed:string,tf:string,_count:number)=>{
    if(tf==='D')throw Error('offline');
    return [{time:42,open:3,high:5,low:1,close:4,volume:9}];
  });
  const needs=['W','240','D'].map(timeframe=>({symbol:'$SYM',timeframe}));
  const series=await brokerContext('FOREXCOM:NAS100','US100',needs,{'US100|W':[[1]]},read);
  expect(read.mock.calls).toEqual([['FOREXCOM:NAS100','240',1500],['FOREXCOM:NAS100','D',1500]]);
  expect(series).toEqual({'US100|W':[[1]],'US100|240':[[42,3,5,1,4,9]]});
});
