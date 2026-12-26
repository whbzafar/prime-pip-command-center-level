import {it,expect} from 'vitest'
import {parseMeeting} from './meetingOdds'
const now=Date.parse('2026-12-26T14:00:00Z')
const data={meeting:{date:'2027-01-27'},asOf:new Date(now).toISOString(),basis:'per_meeting',series:['CUT-25','HOLD','HIKE-25'].map((outcome,i)=>({day:'2026-12-26',outcome,venue:'futures',probability:[0,.14,.86][i],source:'live'}))}
it('uses only futures from one day and accepts real zeroes',()=>{
 expect(parseMeeting({...data,series:[...data.series,{...data.series[0],venue:'kalshi'}]},now)).toMatchObject({cut:0,hold:.14,hike:.86})
})
it.each([{day:'2026-12-25'},{probability:null},{probability:.2},{source:'history'},{day:'2026-12-27'}])('rejects invalid or incomplete prices %j',patch=>{
 expect(()=>parseMeeting({...data,series:[{...data.series[0],...patch},...data.series.slice(1)]},now)).toThrow()
})
it('rejects a passed meeting',()=>expect(()=>parseMeeting(data,Date.parse('2027-01-28'))).toThrow())
