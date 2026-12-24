import {it,expect,vi,afterEach} from 'vitest';
import {RemotePineEngine,readChartResult} from './remoteEngine';
import {requestCalculation} from './requestCalculation';
vi.mock('./requestCalculation',()=>({requestCalculation:vi.fn()}));
vi.mock('../../utils/authClient',()=>({getStoredUser:()=>({id:'s1'})}));
vi.mock('./pineLibrary',()=>({
  pineLib:{get:()=>({shown:['s'],scripts:[{id:'s',name:'SBT',schema:{prepared:{reactsToViewport:false}}}]})},
  authInit:(x:unknown)=>x,setIndicatorStatus:vi.fn()
}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.resetAllMocks()});
async function setup(symbol='EURUSD'){
  vi.useFakeTimers();
  vi.stubGlobal('window', new EventTarget());
  const engine=new RemotePineEngine();
  const prepared=await engine.prepare('ppfx:s','ind_s');
  expect(prepared.reactsToViewport).toBe(true);
  const bars=Array.from({length:5000},(_,i)=>({time:1700000000000+i*60000,open:1,high:3,low:1,close:2}));
  const onModel=vi.fn();
  const session=engine.execute({prepared,bars,market:{symbol,timeframe:'1'}},{onModel});
  return {session,bars,onModel};
}
it('extends history once on a deep pan and ignores subsequent viewport noise',async()=>{
  const sizes:number[]=[];
  vi.mocked(requestCalculation).mockImplementation(async init=>{
    sizes.push(JSON.parse(String(init.body)).bars.length);
    return Response.json({ok:true,model:{labels:[]}});
  });
  const {session,bars}=await setup();
  await vi.advanceTimersByTimeAsync(1);
  const range={left:bars[1400].time,right:bars[1700].time};
  session.setVisibleRange(range);
  await vi.advanceTimersByTimeAsync(200);
  session.setVisibleRange(range);
  await vi.advanceTimersByTimeAsync(200);
  expect(sizes).toEqual([1200,5000]);
  session.stop();
});
it('recovers a transient failure without another tick',async()=>{
  vi.mocked(requestCalculation).mockRejectedValueOnce(new TypeError('Offline'))
    .mockResolvedValueOnce(Response.json({ok:true,model:{lines:[]}}));
  const {session,onModel}=await setup('GBPUSD');
  await vi.advanceTimersByTimeAsync(2100);
  expect(onModel).toHaveBeenCalledTimes(1);
  session.stop();
});

it('paints a matching cached preview while a return visit refreshes',async()=>{
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,model:{labels:[]}}))
    .mockResolvedValueOnce(Response.json({ok:true,model:{labels:[]}}));
  const first=await setup('XAUUSD');
  await vi.advanceTimersByTimeAsync(5);
  first.session.stop();
  const next=await setup('XAUUSD');
  await vi.advanceTimersByTimeAsync(5);
  expect(next.onModel).toHaveBeenCalledTimes(2);
  next.session.stop();
});

it('sends the exact venue without uploading higher timeframes on broker switches',async()=>{
  vi.stubGlobal('window',new EventTarget());
  const engine = new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  prepared.token.needs=['W','D','240'].map(timeframe=>({symbol:'$SYM',timeframe}));
  const fetchSeries=vi.fn();
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,model:{lines:[]}}));
  const onModel=vi.fn();
  const session=engine.execute({prepared,market:{symbol:'TRADINGVIEW:EURCAD',timeframe:'15'},bars:[{time:1,open:1,high:2,low:0,close:1}],fetchSeries},{onModel});
  await vi.waitFor(()=>expect(onModel).toHaveBeenCalled());
  expect(fetchSeries).not.toHaveBeenCalled();
  expect(JSON.parse(String(vi.mocked(requestCalculation).mock.calls[0][0].body))).toMatchObject({brokerFeed:'FOREXCOM:EURCAD',series:{}});
  session.stop();
});

it('shows a labelled weekly preview then replaces it with the full calculation', async()=>{
  vi.useFakeTimers();
  vi.stubGlobal('window',new EventTarget());
  const status=vi.fn(), onModel=vi.fn(), onDone=vi.fn();
  const engine=new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t,status);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars=Array.from({length:1200},(_,i)=>({time:1+i*604800000,open:1,high:2,low:0,close:1}));
  const req={prepared,market:{symbol:'TRADINGVIEW:XAUUSD',timeframe:'W'},bars};
  const calls:boolean[]=[];
  vi.mocked(requestCalculation).mockImplementation(async init=>{
    const body=JSON.parse(String(init.body));
    calls.push(body.preview);
    return Response.json({ok:true,previewBars:body.preview?240:undefined,model:{title:body.preview?'short':'full'}});
  });
  const session=engine.execute(req,{onModel,onDone});
  await vi.advanceTimersByTimeAsync(5);
  expect(onModel.mock.calls[0][0].title).toBe('short');
  expect(status).toHaveBeenCalledWith(expect.stringContaining('240'));
  expect(onDone).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(150);
  expect(onModel.mock.calls[1][0].title).toBe('full');
  expect(status).toHaveBeenLastCalledWith('');
  expect(onDone).toHaveBeenCalledTimes(1);
  session.stop();
  const revisit=engine.execute(req,{onModel});
  await vi.advanceTimersByTimeAsync(10);
  expect(calls).toEqual([true,false,false]);
  revisit.stop();
});

it('paints before stream completion without a second upload',async()=>{
  let controller!:ReadableStreamDefaultController;
  const response=new Response(new ReadableStream({start(c){controller=c}}),{headers:{'content-type':'application/x-ndjson'}});
  const paint=vi.fn();
  const result=readChartResult(response,paint);
  const first=new TextEncoder().encode(JSON.stringify({ok:true,previewBars:240,model:{title:'週'}})+'\n');
  for (const b of first) controller.enqueue(Uint8Array.of(b));
  await vi.waitFor(()=>expect(paint).toHaveBeenCalledWith({title:'週'}));
  controller.enqueue(new TextEncoder().encode(JSON.stringify({ok:true,model:{title:'full'}})+'\n'));
  controller.close();
  expect((await result).model.title).toBe('full');
});
it('never treats a truncated preview as the final result',async()=>{
  const response=new Response('{"ok":true,"previewBars":240,"model":{}}\n',{headers:{'content-type':'application/x-ndjson'}});
  await expect(readChartResult(response,vi.fn())).rejects.toThrow('Incomplete chart stream');
});

it('uses a single upload for a cold streamed chart and finishes once',async()=>{
  vi.useFakeTimers();
  vi.stubGlobal('window',new EventTarget());
  const status=vi.fn(), onModel=vi.fn(), onDone=vi.fn();
  const engine=new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t,status);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars=Array.from({length:1200},(_,i)=>({time:1+i*3600000,open:1,high:2,low:0,close:1}));
  const frames=[{ok:true,previewBars:240,model:{title:'preview'}},{ok:true,model:{title:'final'}}];
  vi.mocked(requestCalculation).mockResolvedValueOnce(new Response(frames.map(f=>JSON.stringify(f)).join('\n')+'\n',{headers:{'content-type':'application/x-ndjson'}}));
  const session=engine.execute({prepared,market:{symbol:'TRADINGVIEW:GBPJPY',timeframe:'60'},bars},{onModel,onDone});
  await vi.advanceTimersByTimeAsync(500);
  expect(requestCalculation).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(vi.mocked(requestCalculation).mock.calls[0][0].body)).stream).toBe(true);
  expect(onModel.mock.calls.map(([m])=>m.title)).toEqual(['preview','final']);
  expect(onDone).toHaveBeenCalledTimes(1);
  session.stop();
});

it('starts on the first backfill even when complete never arrives',async()=>{
  vi.stubGlobal('window',new EventTarget());
  const engine=new RemotePineEngine();
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars:any[]=[];
  const onModel=vi.fn();
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,model:{labels:[]}}));
  const session=engine.execute({prepared,bars,market:{symbol:'CADJPY',timeframe:'60'},historyState:'backfill'},{onModel});
  await Promise.resolve();
  expect(requestCalculation).not.toHaveBeenCalled();
  bars.push({time:1,open:1,high:3,low:1,close:2});
  session.notifyBars('backfill');
  await vi.waitFor(()=>expect(onModel).toHaveBeenCalledOnce());
  session.stop();
});

it('labels same-candle snapshots, refreshes on the new tick and isolates other brokers',async()=>{
  vi.stubGlobal('window',new EventTarget());
  const status=vi.fn(),onModel=vi.fn(),onDone=vi.fn();
  const engine=new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t,status);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars=[{time:1,open:1,high:4,low:1,close:2}];
  const req={prepared,bars,market:{symbol:'TRADINGVIEW:GBPJPY',timeframe:'60'}};
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,model:{title:'original'}}));
  const a=engine.execute(req,{onModel,onDone});
  await vi.waitFor(()=>expect(onDone).toHaveBeenCalledOnce());
  a.stop();
  bars[0].close=3;
  onModel.mockClear(); onDone.mockClear();
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,model:{title:'new'}}));
  const b=engine.execute(req,{onModel,onDone});
  await Promise.resolve();
  expect(status).toHaveBeenCalledWith(expect.stringContaining('snapshot'));
  expect(onDone).not.toHaveBeenCalled();
  await vi.waitFor(()=>expect(onDone).toHaveBeenCalledOnce());
  expect(onModel.mock.calls.map(([m])=>m.title)).toEqual(['original','new']);
  expect(status).toHaveBeenLastCalledWith('');
  b.stop();
  const other=new RemotePineEngine('OANDA',undefined,undefined,t=>'OANDA:'+t,status);
  onModel.mockClear();
  const c=other.execute({...req,prepared:await other.prepare('ppfx:s','ind_s')},{onModel});
  await Promise.resolve();
  expect(onModel).not.toHaveBeenCalled();
  c.stop();
});

it('restores a labelled partial result when a switch interrupts refinement before bars arrive',async()=>{
  vi.useFakeTimers();
  vi.stubGlobal('window',new EventTarget());
  const status=vi.fn(),onModel=vi.fn(),onDone=vi.fn();
  const engine=new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t,status);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars=Array.from({length:1200},(_,i)=>({time:i+1,open:2,high:3,low:1,close:2}));
  const market={symbol:'TRADINGVIEW:EURCHF',timeframe:'240'};
  vi.mocked(requestCalculation).mockResolvedValueOnce(Response.json({ok:true,previewBars:240,model:{title:'short'}}))
    .mockResolvedValueOnce(Response.json({ok:true,model:{title:'full'}}));
  const a=engine.execute({prepared,bars,market},{onModel,onDone});
  await vi.advanceTimersByTimeAsync(1);
  a.stop();
  onModel.mockClear();
  const rows:any[]=[];
  const b=engine.execute({prepared,bars:rows,market},{onModel,onDone});
  await vi.advanceTimersByTimeAsync(1);
  rows.push(...bars);
  b.notifyBars('backfill');
  expect(status).toHaveBeenLastCalledWith(expect.stringContaining('Previous SBT preview'));
  expect(onModel.mock.calls[0][0].title).toBe('short');
  expect(onDone).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(onModel.mock.calls[1][0].title).toBe('full');
  expect(status).toHaveBeenLastCalledWith('');
  b.stop();
});

it('paints a prepared result first, says so, and replaces it with the live calculation',async()=>{
  vi.useFakeTimers();
  vi.stubGlobal('window',new EventTarget());
  const status=vi.fn(), onModel=vi.fn(), onDone=vi.fn();
  const engine=new RemotePineEngine('FOREXCOM',undefined,undefined,t=>'FOREXCOM:'+t,status);
  const prepared=await engine.prepare('ppfx:s','ind_s');
  const bars=Array.from({length:300},(_,i)=>({time:7+i*2592000000,open:1,high:2,low:0,close:1})); // short monthly history
  const frames=[{ok:true,ready:true,previewBars:300,model:{title:'ready'}},{ok:true,model:{title:'live'}}];
  vi.mocked(requestCalculation).mockReset();
  vi.mocked(requestCalculation).mockResolvedValueOnce(new Response(frames.map(f=>JSON.stringify(f)).join('\n')+'\n',{headers:{'content-type':'application/x-ndjson'}}));
  const session=engine.execute({prepared,market:{symbol:'TRADINGVIEW:XAUUSD',timeframe:'M'},bars},{onModel,onDone});
  await vi.advanceTimersByTimeAsync(500);
  expect(onModel.mock.calls.map(([m])=>m.title)).toEqual(['ready','live']);
  expect(status).toHaveBeenCalledWith(expect.stringContaining('SBT ready'));
  expect(status).toHaveBeenLastCalledWith('');
  session.stop();
});
