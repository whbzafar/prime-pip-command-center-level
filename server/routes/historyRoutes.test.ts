import { it, expect, vi } from 'vitest';
import express from 'express';
import { once } from 'node:events';
import { historyRouter } from './historyRoutes';
import { dukaBefore } from '../history/historyService';

vi.mock('../history/historyService', () => ({
  TF_LIST:['h1'], dukaBefore:vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve,50));
    return {candles:[{timestamp:1,open:1,high:2,low:1,close:2}],reachedStart:false};
  })
}));
vi.mock('../history/forexcom',()=>({forexcomBefore:async()=>null}));
vi.mock('../history/oanda',()=>({oandaBefore:async()=>null}));
it('shares identical live downloads while isolating symbols and replay dates',async()=>{
  const app=express();
  app.use('/history',historyRouter);
  const server=app.listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const address=server.address();
    if (!address || typeof address==='string') throw Error('Missing port');
    const read=async(id:string,before:number)=> (await fetch('http://127.0.0.1:'+address.port+'/history/candles?src=duka&tf=h1&id='+id+'&before='+before)).json();
    const t=Date.now()+30000;
    const [a,b,c,d]=await Promise.all([read('eurusd',t),read('eurusd',t+1),read('xauusd',t),read('eurusd',t-60000)]);
    expect(a.ok).toBe(true);
    expect(b).toEqual(a);
    expect(c.id).toBe('xauusd');
    expect(d.ok).toBe(true);
    expect(dukaBefore).toHaveBeenCalledTimes(3);
  } finally { server.close(); }
});
