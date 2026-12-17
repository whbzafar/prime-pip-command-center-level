import {vi,it,expect,afterEach} from 'vitest'
const session=vi.hoisted(()=>({id:'student'}))
vi.mock('../utils/authClient',()=>({getStoredUser:()=>session}))
import {pushRemote,flushRemote,drawingKey} from './drawingSync'
afterEach(()=>{session.id='student';vi.useRealTimers();vi.unstubAllGlobals()})
it('coalesces moves, retries failed writes with the original timestamp and respects logout',async()=>{
 vi.useFakeTimers()
 vi.stubGlobal('window',globalThis)
 const send=vi.fn().mockResolvedValueOnce({ok:false}).mockResolvedValue({ok:true,json:async()=>({ok:true})})
 vi.stubGlobal('fetch',send)
 pushRemote('EURUSD','{"a":1}',100)
 pushRemote('EURUSD','{"a":2}',101)
 await vi.advanceTimersByTimeAsync(450)
 expect(send).toHaveBeenCalledTimes(1)
 await vi.advanceTimersByTimeAsync(4000)
 expect(send).toHaveBeenCalledTimes(2)
 expect(JSON.parse(send.mock.calls[1][1].body)).toEqual({doc:{a:2},at:101})
 const key=drawingKey('EURUSD')
 pushRemote('EURUSD','{"a":3}',102)
 session.id='other'
 expect(drawingKey('EURUSD')).not.toEqual(key)
 flushRemote()
 expect(send).toHaveBeenCalledTimes(2)
})
