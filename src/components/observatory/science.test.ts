import {it,expect} from 'vitest'
import {angle,myJournal,observations} from './science'
it('returns to its starting angle and travels half an orbit',()=>{
 expect(angle(365.256,365.256)).toBe(0)
 expect(angle(343.49,686.98)).toBe(180)
})
it('excludes unknown or unrelated journal owners',()=>{
 const rows:any=[{date:'2020-01-01',userId:'a'},{date:'2020-01-01',userId:'b'},{date:'2020-01-01'}]
 expect(myJournal('b',rows)).toEqual([rows[1]])
 expect(myJournal(undefined,rows)).toEqual([])
})
it('ignores invalid, inactive, old and future measurements',()=>{
 const r={active:true,overall_quality:0,time_tag:'2026-01-02T00:00:00',source:'ACE',proton_speed:400,proton_density:4}
 expect(observations([r,{...r,active:false},{...r,overall_quality:1},{...r,proton_speed:null},{...r,time_tag:'2026-01-03'},{...r,time_tag:'2025-01-01'}],Date.parse('2026-01-02T01:00:00Z'))).toHaveLength(1)
})