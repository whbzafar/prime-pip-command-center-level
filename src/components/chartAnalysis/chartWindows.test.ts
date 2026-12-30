import {expect,it,vi} from 'vitest'
import {readWindow,rememberWindow} from './chartWindows'
it('shares matching charts only, with copies and bounded freshness',()=>{
 vi.useFakeTimers()
 try{
  const key='["a","FOREXCOM:XAUUSD","60"]'
  const bars=Array.from({length:500},(_,time)=>({time,open:2,high:3,low:1,close:2,volume:0}))
  rememberWindow(key,bars)
  expect(readWindow(key,300)?.bars[0].time).toBe(200)
  expect(readWindow(key,300)?.bars[0]).not.toBe(bars[200])
  for(const other of [key.replace('FOREXCOM','OANDA'),key.replace('"a"','"b"'),key.replace('60','15'),key.replace('XAU','EUR')])expect(readWindow(other,300)).toBeUndefined()
  expect(readWindow(key,501)).toBeUndefined()
  vi.advanceTimersByTime(30000)
  expect(readWindow(key,300)).toBeUndefined()
 }finally{vi.useRealTimers()}
})
