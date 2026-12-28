import {it,expect} from 'vitest'
import {aaa} from "./yieldSeed"
import {euroMonths,bondHistory,seedPoints,validPoints} from './bondHistory'
it('contains genuine dated history for all eight currencies',()=>{
 for(const c of ['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF']){
   const rows=seedPoints(c)
   expect(rows.length).toBeGreaterThan(400)
   expect(validPoints(rows,Date.UTC(2026,11,28),true)).toEqual(rows)
   expect(rows.at(-1)?.date).toBe(c==='EUR'?'2026-01-01':'2026-11-01')
 }
})
it('rejects impossible and future dates but preserves zero and negative yields',()=>{
 const input=['2026-02-30','2026-04-01','2026-01-01','2026-02-01'].map((date,i)=>({date,value:i-3}))
 expect(validPoints(input,Date.UTC(2026,2,1),true).map(r=>r.value)).toEqual([-1,0])
 expect(bondHistory('__proto__')).toBeNull()
})
it('keeps ECB AAA distinct and excludes incomplete months',()=>{
 expect(aaa.at(-1)?.[0]).toBe('2026-11-01')
 const days=new Map<string,number>()
 for(let i=10;i<=29;i++)for(const m of ['10','11'])days.set('2026-'+m+'-'+i,3)
 expect(euroMonths(days,Date.UTC(2026,10,30))).toEqual([{date:'2026-10-01',value:3}])
})
