import {expect,it,vi,afterEach} from 'vitest'
import path from 'node:path'
const files=vi.hoisted(()=>new Map<string,string>())
vi.mock('../dataPath.js',()=>({getDataDir:()=>'/fake'}))
vi.mock('node:fs',()=>({default:{
 existsSync:(p:string)=>p==='/proc/self/mountinfo'||files.has(p),
 readFileSync:(p:string)=>{
   if(p==='/proc/self/mountinfo')return '1 2 3 4 '+path.join(process.cwd(),'data').replaceAll(' ','\\040')
   if(!files.has(p))throw Object.assign(Error(),{code:'ENOENT'})
   return files.get(p)
 },
 writeFileSync:(p:string,v:string)=>files.set(p,v),
 renameSync:(p:string,q:string)=>{files.set(q,files.get(p)!);files.delete(p)}
}}))
afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetModules();files.clear()})
it('backs up nine pending changes, survives restart and retries without visitors',async()=>{
 vi.useFakeTimers()
 vi.stubEnv('VERCEL','')
 vi.stubEnv('KV_REST_API_URL','https://example.invalid')
 vi.stubEnv('KV_REST_API_TOKEN','testing-only-long-token')
 let blocked=true
 const api=vi.fn(async (_:string,req:any)=>({ok:true,json:async()=>blocked?{error:'ERR max requests limit exceeded'}:{result:JSON.parse(req.body)[0]==='HGETALL'?[]:1}}))
 vi.stubGlobal('fetch',api)
 let store=await import('../durableStore')
 let rows:any[]=[]
 const read=()=>rows
 const write=(next:any[])=>{rows=next;store.persistUsers(rows)}
 await store.hydrateUsers(read,write)
 write(Array.from({length:9},(_,i)=>({id:'member-'+i})))
 expect(store.durableStatus()).toMatchObject({pendingAccounts:9,verifiedAt:Date.now()})
 expect(files.get(path.join('/fake','.account-sync-recovery'))).not.toContain('member-')
 vi.clearAllTimers();vi.resetModules()
 store=await import('../durableStore')
 await store.hydrateUsers(read,write)
 expect(store.durableStatus().pendingAccounts).toBe(9)
 blocked=false
 await vi.advanceTimersByTimeAsync(14*60000)
 expect(api).toHaveBeenCalledTimes(2)
 await vi.advanceTimersByTimeAsync(60000)
 await store.flushDurable()
 expect(store.durableStatus().pendingAccounts).toBe(0)
 expect(rows).toHaveLength(9)
 expect(JSON.parse(api.mock.calls.at(-1)![1].body)[0]).toBe('EVAL')
})
