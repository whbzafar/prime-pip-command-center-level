import {it,expect} from 'vitest'
import {policyBoard,parseArchive} from '../../server/macro/policyWatch'
import {buildUrduSummary,validBoard,validOdds} from './PolicyWatch'
import type {TvEvent} from '../../server/macro/sources/tvCalendar'

const now=Date.UTC(2026,4,12),day=86400000
const iso=(t:number)=>new Date(t).toISOString().slice(0,10)
const event=(country:string,key:string,actual:number|null,offset=-1,forecast:number|null=null)=>
 ({country,key,actual,previous:null,forecast,timestamp:now+offset*day} as TvEvent)
const rows=['US','EU','GB','JP','CA','AU','NZ','CH'].flatMap((c,i)=>{
 const key=i===1?'deposit facility rate':'interest rate'
 return [event(c,key,1,-40),event(c,key,i%3),event(c,key,null,20)]
})
const board=()=>policyBoard(rows,undefined,now)
it('covers eight decisions including zero, with dates, direction and no invented forecast',()=>{
 const banks=board()
 expect(banks).toHaveLength(8)
 for(const [i,b] of banks.entries()){
   const [decision,outlook]=buildUrduSummary(b)
   expect(decision).toContain(['کی کمی کی','برقرار رکھی','کا اضافہ کیا'][i%3])
   expect(decision).toContain((i%3).toFixed(2)+'%')
   expect(outlook).toContain('تخمینہ دستیاب نہیں')
   expect(outlook).toContain('2026')
 }
 const d={banks,checked:now,archiveAsOf:null,delayed:true,calendarAt:now}
 expect(validBoard(d,now)).toBe(true)
 expect(validBoard({...d,banks:banks.map(()=>banks[0])},now)).toBe(false)
 expect(validBoard(d,now+day)).toBe(false)
})
it('distinguishes core CPI and core PCE',()=>{
 const [b]=policyBoard([...rows,event('US','core inflation rate yoy',3.6),event('US','core pce price index yoy',2.9)],undefined,now)
 expect(b.core?.value).toBe(3.6)
 expect(buildUrduSummary(b).join(' ')).toContain('2.90%')
 expect(buildUrduSummary(b).join(' ')).not.toContain('3.60%')
})
it('suppresses contradictory rates and meeting forecasts',()=>{
 const [b]=policyBoard([...rows,event('US','interest rate',4)],undefined,now)
 expect(b.conflict).toBe(true)
 expect(buildUrduSummary(b)).toHaveLength(1)
 const ids=['fed','ecb','boe','boj','boc','rba','rbnz','snb']
 const archive=parseArchive('bank,bank_name,time_utc,date,rate,change_bp\n'+ids.map(id=>[id,'',iso(now-40*day),iso(now-40*day),1,0].join(',')).join('\n'),{asOf:iso(now-40*day),rates:ids.map(bank=>({bank,rate:1,nextDecision:iso(now+10*day)}))},now)
 const [a]=policyBoard([...rows,event('US','interest rate',null,15,3)],archive,now)
 expect(a.next).toBeNull()
 expect(a.forecast).toBeNull()
 expect(a.scheduleConflict).toBe(true)
})
it('withholds stale, delayed and malformed futures estimates',()=>{
 const o={date:iso(now+20*day),day:iso(now),asOf:now,cut:0,hold:0.2,hike:0.8,delayed:false}
 expect(validOdds(o,now)).toBe(true)
 expect(validOdds(o,now+3*3600000)).toBe(false)
 expect(validOdds({...o,delayed:true},now)).toBe(false)
 expect(validOdds({...o,cut:0.8},now)).toBe(false)
})
it('identifies forecasts as estimates and includes the change direction',()=>{
 const [,b]=policyBoard([...rows,event('EU','deposit facility rate',null,12,0.75)],undefined,now)
 expect(buildUrduSummary(b)[1]).toContain('شرح میں کمی')
 expect(buildUrduSummary(b)[1]).toContain('0.75%')
})

import {validYields} from './BondHistory'
it('requires matching quote dates for spreads and rejects corrupt history',()=>{
 const ten={date:'2025-10-01',value:2},two={...ten,value:1}
 const d={code:'USD',ten,two,spread:100,rows:[ten]} as any
 expect(validYields(d,'USD')).toBe(true)
 expect(validYields(d,'JPY')).toBe(false)
 expect(validYields({...d,rows:[ten,ten]},'USD')).toBe(false)
 expect(validYields({...d,two:{...two,date:'2025-09-30'}},'USD')).toBe(false)
 expect(validYields({...d,ten:{...ten,value:NaN}},'USD')).toBe(false)
})
