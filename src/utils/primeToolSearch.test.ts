import {it,expect,vi} from 'vitest'
import {toolSession} from './primeToolSearch'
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
