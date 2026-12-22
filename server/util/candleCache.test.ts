import {it,expect} from 'vitest';
import {CandleCache} from './candleCache';
it('keeps hot candles while bounding mixed-size history and replacing prior entries',()=>{
  const cache=new CandleCache<number>(8,3);
  const add=(k:string,n:number)=>cache.set(k,{at:10,bars:Array(n).fill(1)});
  add('A',4);add('B',4);
  cache.get('A',100,20);add('C',2);
  expect(cache.get('B',100,20)).toBeUndefined();
  expect(cache.count).toBe(6);
  add('A',1);expect(cache.count).toBe(3);
  add('D',9);expect(cache.count).toBe(3);
  add('E',1);add('F',1);expect(cache.size).toBe(3);
});
it('isolates timeframes, brokers and freshness when serving smaller windows',()=>{
  const c=new CandleCache<number>(20);
  for(const [i,k] of ['FX:X|1|3','FX:X|1|4','FX:X|15|5','OTHER:X|1|6'].entries())
    c.set(k,{at:i,bars:Array(i+3).fill(i)});
  expect(c.covering('FX:X|1|',3,10,5)?.at).toBe(1);
  expect(c.covering('FX:X|1|',5,10,5)).toBeUndefined();
  expect(c.covering('FX:X|1|',3,4,5)).toBeUndefined();
  expect(c.get('FX:X|1|4',100,5)?.at).toBe(1);
});
it('bounds a rotation of 300 large requests on the Micro',()=>{
  const c=new CandleCache<number>(180000);
  for(let i=0;i<300;i++) c.set(String(i),{at:i,bars:Array(5000).fill(i)});
  expect(c.count).toBe(180000);
  expect(c.size).toBe(36);
});
