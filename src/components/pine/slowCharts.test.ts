import {afterEach,expect,it,vi} from 'vitest'
import {makeTvProvider} from './pineData'
import {brokerBars} from '../chartAnalysis/brokerBars'
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it('shows same-venue candles during slow downloads then upgrades the window',async()=>{
 vi.useFakeTimers()
 let finish!:(r:Response)=>void
 const full=new Promise<Response>(r=>{finish=r})
 const response=(n:number)=>Response.json({ok:true,bars:Array.from({length:n},(_,i)=>[i+1,2,3,1,2,1])})
 const fetcher=vi.fn((url:string)=>url.includes('count=300')?Promise.resolve(response(300)):full)
 vi.stubGlobal('fetch',fetcher)
 const p=makeTvProvider(()=>'FOREXCOM:CADCHF') as any
 const lengths:number[]=[]
 const done=p.getBarsProgressive('CADCHF','60',{limit:1200},(rows:any[])=>lengths.push(rows.length))
 await vi.advanceTimersByTimeAsync(1500)
 expect(lengths).toEqual([300])
 finish(response(1200))
 await done
 expect(lengths).toEqual([300,1200])
 expect(fetcher.mock.calls.every(([url])=>url.includes('FOREXCOM%3ACADCHF'))).toBeTruthy()
})
it('recovers a replay timeout without changing broker or series',async()=>{
 const f=vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(Response.json({ok:true,bars:[[1,1,2,1,2,0]]}))
 vi.stubGlobal('fetch',f)
 expect(await brokerBars('FOREXCOM:CADJPY','15')).toHaveLength(1)
 expect(f.mock.calls[0][0]).toBe(f.mock.calls[1][0])
})
