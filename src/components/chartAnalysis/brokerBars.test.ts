import {it,expect,vi} from 'vitest';
import {brokerBars} from './brokerBars';
vi.mock('../pine/pineLibrary',()=>({authInit:(v:unknown)=>v}));
vi.mock('../../utils/authClient',()=>({getStoredUser:()=>({id:'test'})}));
it('shares compact rows only within one broker, timeframe and minute',async()=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>({ok:true,json:async()=>({ok:true,bars:[[1000,2,4,1,3,12]]})}));
  vi.stubGlobal('fetch',request);
  try {
    const [a,b]=await Promise.all([brokerBars('FOREXCOM:XAUUSD','15'),brokerBars('FOREXCOM:XAUUSD','15',800)]);
    expect(a).toEqual(b);
    expect(a[0]).toMatchObject({timestamp:1000,open:2,high:4,low:1,close:3,volume:12});
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(expect.stringContaining('format=rows'),expect.anything());
    await brokerBars('OANDA:XAUUSD','15');
    await brokerBars('FOREXCOM:XAUUSD','60');
    vi.setSystemTime(Date.now()+60000);
    await brokerBars('FOREXCOM:XAUUSD','15');
    expect(request).toHaveBeenCalledTimes(4);
  } finally {vi.useRealTimers();vi.unstubAllGlobals()}
});
