import {it,expect,vi} from 'vitest';
import {readBoardMarkets,readDelivery,saveDelivery} from '../whatsappPreferences';
const redis=vi.hoisted(()=>vi.fn());
vi.mock('../durableStore.js',()=>({redisCmd:redis,durableEnabled:true}));
it('shares board reads only, invalidates on edits and expires during outages',async()=>{
  vi.useFakeTimers();
  try {
    redis.mockResolvedValue(null);
    await Promise.all([readBoardMarkets(),readBoardMarkets()]);
    expect(redis).toHaveBeenCalledTimes(1);
    redis.mockResolvedValueOnce(null).mockResolvedValueOnce(1);
    const updated=await saveDelivery([],{revision:'initial',target:'market',symbol:'EURUSD',channel:'announce',enabled:false});
    expect(updated.markets?.EURUSD?.announce).toBe(false);
    expect((await readBoardMarkets()).markets?.EURUSD?.announce).toBe(false);
    redis.mockResolvedValue(JSON.stringify(updated));
    await vi.advanceTimersByTimeAsync(40001);
    expect(redis).toHaveBeenCalledTimes(5);
    redis.mockRejectedValue(Error('offline'));
    await vi.advanceTimersByTimeAsync(20000);
    expect((await readBoardMarkets()).markets?.EURUSD?.announce).toBe(false);
    await expect(readDelivery()).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(41000);
    await expect(readBoardMarkets()).rejects.toThrow('offline');
  }finally{vi.useRealTimers()}
});
