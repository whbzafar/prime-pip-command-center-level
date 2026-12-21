import {it,expect,vi} from 'vitest';
import {chartQueue} from './chartQueue';

it('drops superseded requests and shares active work across tabs',async()=>{
  const enqueue = chartQueue(1,()=>-1);
  let release!: (n:number)=>void;
  const first = enqueue('active',()=>new Promise<number>(r=>{release=r}));
  const old = new AbortController();
  const stale = vi.fn(async()=>0);
  const abandoned = enqueue('old',stale,old.signal);
  old.abort();
  expect(await abandoned).toBe(-1);
  const shared = vi.fn(async()=>2);
  const tab = new AbortController();
  const a=enqueue('new',shared,tab.signal);
  const b=enqueue('new',shared,new AbortController().signal);
  tab.abort();
  release(1);
  expect(await Promise.all([first,a,b])).toEqual([1,-1,2]);
  expect(stale).not.toHaveBeenCalled();
  expect(shared).toHaveBeenCalledTimes(1);
});

it('prioritizes first paints without starving older full calculations',async()=>{
  const enqueue=chartQueue(1,()=>-1);
  const order:number[]=[];
  const submit=(n:number)=>enqueue(String(n),async()=>{order.push(n);return n},undefined,n>1);
  await Promise.all([0,1,2,3,4].map(submit));
  expect(order).toEqual([0,2,3,1,4]);
});
