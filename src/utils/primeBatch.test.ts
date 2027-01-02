import {expect,it,vi} from 'vitest'
import {runPrimeBatch} from './primeBatch'
import {answerModel,modelQuestion} from './primeSbt'
const api=vi.hoisted(()=>vi.fn())
vi.mock('./agentCloud',()=>({agentApi:api}))
it('overlaps reads, coalesces duplicates, preserves order and isolates actions',async()=>{
 const events:string[]=[]
 const calls=['market_brief','market_news','market_brief','live_edit','live_edit','economic_calendar'].map(name=>({name}))
 const out=await runPrimeBatch(calls,async c=>{
   events.push(c.name)
   await new Promise(r=>setTimeout(r,c.name==='market_brief'?20:1))
   events.push('done '+c.name)
   return c.name
 },()=>false)
 expect(out).toEqual(calls.map(c=>c.name))
 expect(events).toEqual(['market_brief','market_news','done market_news','done market_brief','live_edit','done live_edit','live_edit','done live_edit','economic_calendar','done economic_calendar'])
})
it('stops before a dependent action after cancellation',async()=>{
 let n=0
 expect(await runPrimeBatch([{name:'market_news'},{name:'build_app'}],async()=>++n,()=>n>0)).toBeNull()
 expect(n).toBe(1)
})
it('answers an all-model question in one call and handles missing coverage',async()=>{
 const q=modelQuestion('Rank all ten SBT models by frequency on Gold H1')!
 expect(modelQuestion('Count Models 1 and 2 on Gold H1')?.kind).toBe('rank')
 expect(modelQuestion('Compare Model 1 and Model 2 on Gold H1')).toBeUndefined()
 expect(q).toMatchObject({kind:'rank',symbol:'XAUUSD',frame:'H1'})
 expect(modelQuestion('How often has SBT Model 2 appeared on Gold H1 and H4?')).toBeUndefined()
 expect(modelQuestion('How often has Model 1 appeared on Gold and Silver H1?')).toBeUndefined()
 api.mockResolvedValueOnce({count:1,counts:[1,0,3,4,1,6,2,2,9,1],bars:1000,from:100000,to:1000000})
 const result=await answerModel(q)
 expect(result.split('\n')[2]).toBe('Model 9 — 9')
 expect(api).toHaveBeenCalledTimes(1)
 api.mockResolvedValueOnce({count:null})
 expect(await answerModel(q)).toContain('No verified')
})
