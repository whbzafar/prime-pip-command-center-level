import {expect,it} from 'vitest'
import {splitRows,urduLines} from './RateDrivers'
const row=(id:string,date:string|null,impact=3)=>({id,name:id.toUpperCase(),impact,sign:1,why:'',perYear:12,note:'',usual:'',slot:1,next:date?{date,at:null,basis:'official'}:null,last:null,moved:null,year:[]}) as any
const d={decision:row('decision','2027-01-27'),rows:[row('gdp','2027-01-28'),row('cpi','2027-01-13'),row('jobs','2027-01-08'),row('open',null),row('same-day','2027-01-27')],gauges:[{lean:1},{lean:-2},{lean:0}]} as any
it('puts the reports in order, with the decision between them',()=>{
 const {before,after}=splitRows(d)
 expect(before.map(r=>r.id)).toEqual(['jobs','cpi','same-day'])
 expect(after.map(r=>r.id)).toEqual(['gdp','open'])
})
it('says the same in Urdu',()=>{
 const lines=urduLines(d)
 expect(lines).toHaveLength(3)
 expect(lines[0]).toContain('27')
 expect(lines[0]).toContain('3 رپورٹیں')
 expect(lines[1]).toContain('JOBS')
 expect(lines[2]).toContain('1 اشارے شرح بڑھنے')
})
