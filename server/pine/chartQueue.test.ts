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

it('interrupts only abandoned active work and frees the slot for a switch',async()=>{
  const enqueue=chartQueue(1,()=>-1);
  const a=new AbortController(), b=new AbortController();
  const stopped=vi.fn();
  const job=enqueue('60',signal=>new Promise<number>(resolve=>{
    signal.addEventListener('abort',()=>{stopped();resolve(0)});
  }),a.signal);
  await Promise.resolve();
  const other=enqueue('60',async()=>3,b.signal);
  a.abort();
  expect(await job).toBe(-1);
  expect(stopped).not.toHaveBeenCalled();
  b.abort();
  expect(await other).toBe(-1);
  expect(await enqueue('240',async()=>4)).toBe(4);
  expect(stopped).toHaveBeenCalledOnce();
});
