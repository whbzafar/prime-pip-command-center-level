import {it,expect,vi} from 'vitest';

it('drops superseded requests while queued and releases the next live request',async()=>{
  vi.useFakeTimers();
  const orig=vi.fn(async()=>new Response('ok'));
  vi.stubGlobal('fetch',orig);
  vi.stubGlobal('__ppfxFetchGate',false);
  try {
    await import('./fetchGate');
    const run=(id:number,signal?:AbortSignal)=>fetch('https://feed.test/'+id,{signal});
    const controller=new AbortController();
    const work=[run(1),run(2)];
    const queued=run(3,controller.signal);
    work.push(run(4));
    controller.abort();
    await expect(queued).rejects.toMatchObject({name:'AbortError'});
    await vi.runAllTimersAsync();
    await Promise.all(work);
    expect(orig.mock.calls).toHaveLength(3);
    expect(orig).not.toHaveBeenCalledWith('https://feed.test/3',expect.anything());
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
