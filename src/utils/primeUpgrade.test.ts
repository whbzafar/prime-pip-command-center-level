import {it,expect,vi} from 'vitest';
import {challenge,venueFor,replayTf} from '../components/backtest/replayVenue';
import {changedFrame,followFrames} from './lessonWatch';
import {sceneParts} from './sceneParts';
import {studyLines} from './primeVideo';
import {courseInput,courseOutput} from '../../server/agent/courseBench';
it('keeps the feed, timeframe and simulation loss limits explicit',()=>{
 expect(venueFor('XAUUSD','metals')).toBe('FOREXCOM:XAUUSD');
 expect(venueFor('EURUSD','forex')).toBe('FOREXCOM:EURUSD');
 expect(venueFor('BTCUSD','crypto','BTCUSDT')).toBe('BINANCE:BTCUSDT');
 expect(['1m','1H','4H','M'].map(replayTf)).toEqual(['1','60','240','M']);
 const run=(amounts:number[])=>challenge(amounts.map((pnl,i)=>({pnl,exitTime:i*86400000})),10000).status;
 expect(run([400,400])).toBe('In progress');
 expect(run([400,400,5])).toBe('Passed');
 expect(run([-500,600,900])).toBe('Failed');
});
it('follows screen changes, skips duplicate frames, throttles and stops',async()=>{
 vi.useFakeTimers();
 try{
  let last:Uint8ClampedArray|null=null;
  const frame=new Uint8ClampedArray(64),seen:number[]=[];
  const stop=followFrames(async()=>{
    if(!changedFrame(last,frame))return false;
    seen.push(frame[0]);last=frame.slice();return true;
  });
  await vi.advanceTimersByTimeAsync(6000);
  frame.fill(110);await vi.advanceTimersByTimeAsync(500);
  frame.fill(210);await vi.advanceTimersByTimeAsync(4500);
  expect(seen).toEqual([0,110]);
  await vi.advanceTimersByTimeAsync(500);
  stop();frame.fill(0);await vi.advanceTimersByTimeAsync(9000);
  expect(seen).toEqual([0,110,210]);
 }finally{vi.useRealTimers()}
});
it('retains timestamped prose and rejects arbitrary 3D code',()=>{
 expect(studyLines('00:05 First example of a timer')).toHaveLength(1);
 expect(()=>sceneParts('[{"kind":"script"}]')).toThrow();
 expect(sceneParts('[{"kind":"cone","at":[0,0,0],"size":[1,1,1],"rotation":[0,0,0],"color":"#ffaa22"}]')).toHaveLength(1);
});
it('requires a backtest entry, exit and reference, and rejects lookahead',()=>{
 const x=courseInput({mode:'bot',lessons:[{approved:true,notes:'Test',source:'teacher'}],question:'Test'});
 const script='//@version=6\nstrategy("Test")\n// [L1]\nstrategy.entry("A",strategy.long)\nstrategy.close("A")';
 expect(courseOutput(x,script).text).toContain('[L1]');
 expect(()=>courseOutput(x,script+'\nbarmerge.lookahead_on')).toThrow();
});

it('recognizes a thin stroke while ignoring isolated pixel noise',()=>{
  const a=new Uint8ClampedArray(192*108*4),b=a.slice()
  b[4]=120
  expect(changedFrame(a,b)).toBe(false)
  for(let x=20;x<65;x++)b[x*4]=128
  expect(changedFrame(a,b)).toBe(true)
})
