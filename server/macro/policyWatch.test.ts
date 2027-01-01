import {expect,it} from 'vitest'
import {policyBoard,pattern,parseArchive} from './policyWatch'
import type {TvEvent} from './sources/tvCalendar'
const now=Date.UTC(2026,5,5),day=86400000
function event(country:string,key:string,actual:number|null,days=-1,forecast:number|null=null){
 return {country,key,actual,timestamp:now+days*day,forecast} as TvEvent
}
it('separates ECB rates, accepts 0 and excludes future actuals',()=>{
 const banks=policyBoard([event('EU','deposit facility rate',2),event('EU','ecb interest rate decision',2.15),event('CH','snb interest rate decision',0),event('US','interest rate',4,1)],undefined,now)
 expect(banks).toHaveLength(8)
 expect(banks[1].rows.map(x=>x.rate)).toEqual([2])
 expect(banks[7].rows[0].rate).toBe(0)
 expect(banks[0].rows).toEqual([])
})
it('uses only the first scheduled decision and suppresses stale estimates',()=>{
 const events=[event('GB','interest rate',4),event('GB','interest rate',null,7,3.75),event('GB','interest rate',null,40,3.5)]
 expect(policyBoard(events,undefined,now)[2].forecast).toBe(3.75)
 expect(policyBoard(events,undefined,now+8*day)[2].forecast).toBeNull()
 expect(policyBoard([event('GB','interest rate',4,-120)],undefined,now)[2].stale).toBe(true)
})
it('counts subsequent decisions only after matching moves, skipping long gaps',()=>{
 const rows=[4,3,3,2,1].map((rate,i)=>({rate,date:new Date(now-i*day*40).toISOString().slice(0,10)}))
 expect(pattern(rows)).toEqual([0,1,1])
 rows[4].date='2019-01-01'
 expect(pattern(rows)).toEqual([0,1,0])
})
it('rejects malformed archives',()=>{
 expect(()=>parseArchive('bad',{},now)).toThrow()
})

it('separates concurrent Canadian headline and seasonally adjusted CPI, rejecting genuine contradictions',()=>{
 const rate=event('CA','interest rate',2.75)
 const headline={...event('CA','inflation rate yoy',2.4),title:'Inflation Rate YoY'}
 const adjusted={...headline,title:'Inflation Rate YoY s.a',actual:2.48}
 for(const events of [[headline,adjusted],[adjusted,headline]]){
   expect(policyBoard([rate,...events],undefined,now)[4].cpi?.value).toBe(2.4)
 }
 expect(policyBoard([rate,headline,{...headline,actual:2.5}],undefined,now)[4].cpi).toBeNull()
 expect(policyBoard([rate,adjusted],undefined,now)[4].cpi).toBeNull()
})
