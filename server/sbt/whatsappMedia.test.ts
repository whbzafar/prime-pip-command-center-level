import {expect,it,vi} from 'vitest';
import {prepareWAMessageMedia} from '@whiskeysockets/baileys';
import {chartMedia,chartUploadCache} from '../waChartMedia';

it('reuses a successful encrypted upload only for identical bytes on the same sender',async()=>{
  const upload=vi.fn(async()=>({mediaUrl:'https://example.invalid/chart',directPath:'/chart'}));
  const mediaCache=chartUploadCache();
  const send=(caption:string,bytes:string)=>prepareWAMessageMedia({
    image:chartMedia(Buffer.from(bytes)),caption,jpegThumbnail:Buffer.from('thumb'),width:800,height:600
  },{upload,mediaCache} as any);
  await send('first','chart A');
  const second=await send('second','chart A');
  expect(second.imageMessage?.caption).toBe('second');
  expect(upload).toHaveBeenCalledTimes(1);
  await send('third','chart B');
  expect(upload).toHaveBeenCalledTimes(2);
});
it('expires uploaded charts and isolates connections',()=>{
  vi.useFakeTimers();
  try{
    const cache=chartUploadCache();
    cache.set('a',Buffer.from([1]));
    expect(chartUploadCache().get('a')).toBeUndefined();
    vi.advanceTimersByTime(180001);
    expect(cache.get('a')).toBeUndefined();
  }finally{vi.useRealTimers()}
});
