import {it,expect} from 'vitest'
import {calculate,extraStudies} from './replayStudies'
const bars=[2,3,5,4,7].map((close,i)=>({timestamp:i*3600000,open:close,high:close+1,low:close-1,close,volume:i+1}))
it('does not use future bars in replay',()=>{
 for(const name of Object.keys(extraStudies)){
   expect(calculate(name,bars,3).slice(0,4)).toEqual(calculate(name,bars.slice(0,4),3))
 }
})
it('uses true ranges and rolling windows',()=>{
 expect(calculate('ATR',bars,3)[2].value).toBeCloseTo(7/3)
 expect(calculate('WMA',bars,3)[2].value).toBeCloseTo(23/6)
 expect(calculate('DC',bars,3)[3]).toEqual({upper:6,middle:4,lower:2})
 expect(calculate('CMO',bars,3)[3].value).toBe(50)
 expect(calculate('AROON',bars,3)[3].up).toBeCloseTo(200/3)
})
it('resets daily VWAP and does not invent missing volume',()=>{
 const next=[...bars,{...bars[0],timestamp:86400000}]
 expect(calculate('VWAP',next,1)[5].value).toBe(2)
 expect(calculate('VWMA',bars.map(b=>({...b,volume:0})),3)[4]).toEqual({})
 expect(calculate('CMF',bars,3)[4].value).toBe(0)
})
