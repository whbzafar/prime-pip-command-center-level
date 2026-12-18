import {it,expect} from 'vitest'
import {plan,confirmed,priority} from './position'
import {diffEvents,toState} from './levelEvents'
import {candidate} from './m5Alerts'
import {marketEnabled,update,decode} from '../whatsappPreferences'
import {setupCaption} from '../whatsapp'
const zone={top:1.087,bottom:1.084,modelReady:true}
const frame={dir:1,level1:null,level2:null,time:0,shift:false}
const context={Weekly:frame,Daily:frame,H4:frame}
const bar={time:3600000,open:1.087,high:1.088,low:1.084,close:1.085}
const meta={symbol:'EURUSD',display:'EUR/USD',market:'forex',side:1 as const,score:25}
const scan={ok:true,context,trend:1,dir:1,digits:5,pip:0.0001,lastCandle:bar.time,barData:bar,lastHigh:bar.high,lastLow:bar.low,signals:[{time:bar.time,price:bar.close,level:1,dir:1,pd:1.0832,zoneTop:zone.top,zoneBottom:zone.bottom,models:['SBT 7A']}]}
it('recomputes risk from the PD edge in integer ticks for either side',()=>{
 expect(plan(1,1.085,1.0832,.0001,5,zone)).toMatchObject({stop:1.083,target:1.089})
 expect(plan(-1,1.085,1.088,.0001,5,zone)).toMatchObject({stop:1.0882,target:1.0786})
 expect(plan(1,1.085,undefined,.0001,5,zone)).toBeNull()
 expect(plan(-1,1.085,1.086,.0001,5,zone)).toBeNull()
})
it('shares a verified closed-candle plan between announcement and caption',()=>{
 const event={...diffEvents({},[toState(meta,scan)])[0],feed:'FOREXCOM:EURUSD'}
 expect(confirmed(event)).toBe(true)
 for(const text of [event.text,setupCaption(event)])expect(text).toContain('Entry 1.08500 | SL 1.08300 | TP 1.08900 | 1:2')
 expect(confirmed({...event,frame:'M5'})).toBe(false)
 expect(confirmed({...event,target:1.09})).toBe(false)
 expect(confirmed({...event,feed:'BINANCE:BTCUSDT'})).toBe(false)
 expect(confirmed({...event,kind:'TOUCHED'})).toBe(false)
})
it('skips missing arrays, opposing weekly touches and returning longs',()=>{
 for(const extra of [{suppressLong:true},{signals:[{...scan.signals[0],pd:undefined,stop:1.08,target:1.095}]},{context:{...context,Weekly:{...frame,dir:-1,level1:zone}}}])
 expect(toState(meta,{...scan,...extra}).hit).toBeNull()
 expect(priority({...context,Weekly:{...frame,level1:zone},Daily:{...frame,dir:-1,level1:zone}},1.085,1.084)).toBe(1)
})
it('allows any positive gap for M5 but rejects contact with H1',()=>{
 const p={...toState(meta,scan),context:{...context,H4:{...frame,dir:-1,level1:{...zone,pd:1.088}}}}
 expect(candidate({...p,level1:{...zone,top:1.084,bottom:1.08}},1.085)).toBeUndefined()
 expect(candidate({...p,level1:{...zone,top:1.08399,bottom:1.08}},1.085)?.side).toBe(-1)
})
it('keeps recipient switches intact and enforces both market gates',()=>{
 const p={...decode(null),students:false}
 const off=update(p,[],{revision:p.revision,target:'market',channel:'whatsapp',symbol:'EURUSD',enabled:false})
 expect(marketEnabled(off,'EURUSD',true)).toBe(false)
 expect(marketEnabled(off,'EURUSD')).toBe(true)
 expect(marketEnabled(off,'BTCUSDT',true)).toBe(true)
 const all=update(off,[],{revision:off.revision,target:'market',channel:'announce',symbol:'BTCUSDT',enabled:false})
 expect(marketEnabled(all,'BTCUSDT',true)).toBe(false)
 expect(marketEnabled(all,'BTCUSDT')).toBe(false)
 expect(all.students).toBe(false)
 expect(all.overrides).toEqual(p.overrides)
})
