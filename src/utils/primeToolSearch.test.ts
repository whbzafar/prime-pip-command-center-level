import {it,expect,vi} from 'vitest'
import {toolSession,resetToolLearning} from './primeToolSearch'
const tools=[{name:'live_edit'},{name:'market_news'},{name:'draw_freehand',parameters:{required:['shape']}},{name:'build_indicator'},{name:'compare_backtests'}]
it('loads relevant tools, discovers others within the role and blocks unknown actions',async()=>{
 const session=toolSession(tools,'write a Pine indicator',false)
 const names=()=>session.list().map(t=>t.name)
 expect(names()).toContain('build_indicator')
 expect(names()).not.toContain('market_news')
 const execute=vi.fn()
 await session.run({name:'find_tools',args:{query:'news'}},execute)
 expect(names()).toContain('market_news')
 expect((await session.run({name:'admin'},execute)).error).toBeTruthy()
 expect(execute).not.toHaveBeenCalled()
})
it('blocks incomplete and repeated writes within a single task',async()=>{
 const s=toolSession(tools,'draw a line',true),run=vi.fn(async()=>({done:true}))
 expect((await s.run({name:'draw_freehand'},run)).error).toContain('shape')
 const call={name:'draw_freehand',args:{shape:'line'}}
 await s.run(call,run)
 expect((await s.run(call,run)).error).toContain('Duplicate')
 expect(run).toHaveBeenCalledTimes(1)
})
it('retains allowed skills on an unfamiliar language',()=>{
 expect(toolSession(tools,'تصویر',false).list()).toHaveLength(tools.length+1)
})

it('learns from outcomes per account, retains no task text and supports reset',async()=>{
 const data=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)})
 try{
  const next=(id:string)=>toolSession(tools,'draw a private example',false,id)
  const before=next('A').list()
  await next('A').run({name:'draw_freehand',args:{shape:'circle'}},async()=>({added:true}))
  expect(next('A').list()[1].name).toBe('draw_freehand')
  expect(next('B').list()).toEqual(before)
  expect([...data.values()].join('')).not.toMatch(/circle|private/)
  expect(resetToolLearning('A')).toBe(true)
  expect(next('A').list()).toEqual(before)
 }finally{vi.unstubAllGlobals()}
})

it('ranks successful next steps without replaying old actions or granting access',async()=>{
 const data=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v)})
 try{
  const next=()=>toolSession(tools,'pine strategy',false,'student')
  const run=vi.fn(async()=>({verified:true}))
  const lesson=next()
  await lesson.run({name:'build_indicator'},run)
  await lesson.run({name:'compare_backtests'},run)
  const future=next()
  expect(future.list()[1].name).toBe('build_indicator')
  await future.run({name:'build_indicator'},run)
  expect(future.list()[1].name).toBe('compare_backtests')
  expect(run).toHaveBeenCalledTimes(3)
  expect(toolSession(tools.slice(0,-1),'pine strategy',false,'student').list().map(t=>t.name)).not.toContain('compare_backtests')
 }finally{vi.unstubAllGlobals()}
})
