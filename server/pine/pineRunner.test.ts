import { describe, it, expect } from 'vitest';
import { stripStatsTables } from './pineRunner';
const tbl = (...texts: string[]) => ({ cells: [texts.map((text) => ({ text }))] });
describe('stripStatsTables', () => {
  it('drops the SBT model table and the win-rate box, keeps the status box', () => {
    const m = stripStatsTables({ tables: [tbl('Trend shift', '-'), tbl('Model', 'Bull', 'Bear', 'All'), tbl('WIN RATE', '34.1%'), tbl('Total R', '-0.52')] });
    expect(m.tables).toHaveLength(1);
    expect(m.tables[0].cells[0][0].text).toBe('Trend shift');
  });
  it('passes models without tables through', () => expect(stripStatsTables({ a: 1 })).toEqual({ a: 1 }));
});

it('keeps a short chart preview separate and prefers the full cached result',async()=>{
  const {runScript}=await import('./pineRunner');
  const input={
    source:'//@version=5\nindicator("Test", overlay=true)\nplot(close)',
    market:{symbol:'XAUUSD',timeframe:'W'},
    bars:Array.from({length:1200},(_,i)=>({time:1+i*604800000,open:1,high:3,low:1,close:2}))
  };
  expect(await runScript(input,undefined,true)).toMatchObject({ok:true,previewBars:240});
  const full=await runScript(input);
  expect(full.ok).toBe(true);
  expect(full.previewBars).toBeUndefined();
  expect(await runScript(input,undefined,true)).toEqual({...full,ms:0});
},20000);
