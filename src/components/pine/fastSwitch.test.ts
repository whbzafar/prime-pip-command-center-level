import { expect, it, vi } from 'vitest';
import { executeSbt, markSubmittedBar } from './sbtPreview';
import { fetchLiveChartCandles } from '../../services/liveChartDataService';

vi.mock('../../utils/authClient', () => ({ getStoredUser: () => ({id:'student'}) }));

it('reuses the submitted candle on a later visit without mixing live ticks or markets', async () => {
  const bar = {time:1,open:2,high:4,low:1,close:3,volume:10};
  const market = {symbol:'FOREXCOM:EURUSD',timeframe:'60'};
  let emit: any;
  const show = vi.fn();
  const open = () => executeSbt(((_req: any, handlers: any) => {
    emit = handlers.onModel;
    return { stop() {} };
  }) as any, {market:{...market}, bars:[bar]} as any, {onModel:show} as any,
    {scope:'example', instanceId:'active'});
  const session = open();
  const model = {id:'first'};
  markSubmittedBar(model, [1,2,4,1,3,10]);
  bar.close = 4;
  emit(model);
  session.stop();
  show.mockClear();
  open();
  await Promise.resolve();
  expect(show).not.toHaveBeenCalled();
  bar.close = 3;
  market.timeframe = '15';
  open();
  await Promise.resolve();
  expect(show).not.toHaveBeenCalled();
  market.timeframe = '60';
  open();
  await Promise.resolve();
  expect(show).toHaveBeenCalledWith({id:'active'});
});

it('shares simultaneous Unlimited Chart reads only for the same date range', async () => {
  const request = vi.fn(async () => ({ok:true,json:async()=>({ok:true,candles:[{time:1}],source:'test'})}));
  vi.stubGlobal('fetch',request);
  try {
    const read = (period2:number) => fetchLiveChartCandles('TESTUSD','H1',100,{period2});
    await Promise.all([read(10),read(10)]);
    expect(request).toHaveBeenCalledTimes(1);
    await read(20);
    expect(request).toHaveBeenCalledTimes(2);
  } finally { vi.unstubAllGlobals(); }
});
