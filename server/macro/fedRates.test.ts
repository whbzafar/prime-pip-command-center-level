import {it,expect} from 'vitest'
import {parseRates} from './fedRates'
const row={effectiveDate:'2024-02-05',type:'EFFR',percentRate:5.33,targetRateFrom:5.25,targetRateTo:5.5}
it('uses latest dated official EFFR observation and its matching target bounds',()=>{
 expect(parseRates({refRates:[row,{...row,effectiveDate:'2024-02-06',percentRate:5.32}]}).map(r=>r.effective)).toEqual([5.32,5.33])
})
it.each([{percentRate:null},{effectiveDate:'2024-02-31'},{targetRateTo:0},{type:'other'}])('rejects incomplete or inconsistent observations %j',x=>expect(()=>parseRates({refRates:[{...row,...x}]})).toThrow())
