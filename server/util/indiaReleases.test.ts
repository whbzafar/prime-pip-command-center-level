import {expect,it} from 'vitest'
import {indiaReleases} from '../indiaFundamentals'
const now=Date.parse('2026-12-30')
const row={country:'IN',date:'2026-12-04',title:'RBI Interest Rate Decision',unit:'%',previous:5.5,actual:6}
it('uses the latest released actual and never the forecast',()=>{
 expect(indiaReleases([row,{...row,date:'2027-01-01',actual:9}],now)[0]).toMatchObject({id:'policy',value:6,prev:5.5})
 expect(indiaReleases([{...row,actual:null,forecast:6}],now)).toEqual([])
})
it('rejects conflicting, obsolete, foreign and malformed observations',()=>{
 expect(indiaReleases([row,{...row,actual:7}],now)).toEqual([])
 for(const patch of [{date:'2023-01-01'},{title:'Core Inflation Rate YoY'},{country:'US'},{unit:'bps'},{actual:Infinity}])
  expect(indiaReleases([{...row,...patch}],now)).toEqual([])
})
