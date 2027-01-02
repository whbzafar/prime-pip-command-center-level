import {it,expect} from 'vitest'
import {connectHistory} from './brokerArchive'
const bar=(time:number)=>({time,open:1,high:3,low:1,close:2})
it('keeps older history only on overlap and prefers broker corrections',()=>{
 const fresh=[bar(2),bar(3)]
 expect(connectHistory([bar(1),{...bar(2),close:3}],fresh)).toEqual([bar(1),...fresh])
 expect(connectHistory([bar(1)],fresh)).toEqual(fresh)
 expect(connectHistory([{...bar(1),high:0},bar(2)],fresh)).toEqual(fresh)
})
