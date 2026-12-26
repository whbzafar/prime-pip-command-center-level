import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const env=vi.hoisted(()=>({dir:''}))
vi.mock('../dataPath.js',()=>({getDataDir:()=>env.dir}))
let offline=false, requests=0
let db=new Map<string,string>()
const old={id:'a',passwordHash:'fixture-A',role:'member'}
const edited={...old,passwordHash:'fixture-B'}
let users=[old]
async function boot(){
  vi.resetModules()
  const store=await import('../durableStore.js')
  const save=(rows:any[])=>{users=rows;store.persistUsers(rows)}
  const refresh=()=>store.hydrateUsers(()=>users,save,0)
  return {store,save,refresh}
}
beforeEach(()=>{
  vi.useFakeTimers()
  vi.stubEnv('KV_REST_API_URL','https://example.invalid')
  vi.stubEnv('KV_REST_API_TOKEN','test-only-value-not-real')
  vi.stubEnv('VERCEL','')
  env.dir=fs.mkdtempSync(path.join(os.tmpdir(),'quota-fixture-'))
  const exists=fs.existsSync
  vi.spyOn(fs,'existsSync').mockImplementation(p=>p==='/proc/self/mountinfo'||exists(p))
  const read=fs.readFileSync
  vi.spyOn(fs,'readFileSync').mockImplementation(((p:any,...args:any[])=>p==='/proc/self/mountinfo'?'a b c d '+path.join(process.cwd(),'data').replaceAll(' ','\\040'):(read as any)(p,...args)) as any)
  requests=0;offline=false;users=[old];db=new Map([['a',JSON.stringify(old)]])
  vi.stubGlobal('fetch',vi.fn(async (url:string,opt:any)=>{
    expect(url).toBe('https://example.invalid')
    requests++
    if(offline)return Response.json({error:'ERR max requests limit exceeded'})
    const [op,...args]=JSON.parse(opt.body)
    if(op==='HGETALL')return Response.json({result:[...db.entries()].flat()})
    if(op==='EVAL'){
      const vals=args.slice(3)
      for(let i=0;i<vals.length;i+=3)if((db.get(vals[i])||'')!==vals[i+1])return Response.json({result:0})
      for(let i=0;i<vals.length;i+=3)if(vals[i+2])db.set(vals[i],vals[i+2]);else db.delete(vals[i])
      return Response.json({result:1})
    }
    return Response.json({result:[]})
  }))
})
afterEach(()=>{
  vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();vi.useRealTimers()
  for(const name of fs.readdirSync(env.dir))fs.unlinkSync(path.join(env.dir,name))
  fs.rmdirSync(env.dir)
})
describe('account sync outage',()=>{
  it('backs off, keeps edits and retries without resetting credentials',async()=>{
    const {store,save,refresh}=await boot()
    await refresh();offline=true;save([edited]);await store.flushDurable()
    expect(store.durableStatus().pendingAccounts).toBe(1)
    for(let i=0;i<40;i++)await refresh()
    expect(requests).toBe(2)
    expect(users).toEqual([edited]);expect(db.get('a')).toBe(JSON.stringify(old))
    offline=false;await vi.advanceTimersByTimeAsync(901000);await refresh();await store.flushDurable() // the store also retries by itself every minute
    expect(db.get('a')).toBe(JSON.stringify(edited));expect(store.durableStatus().pendingAccounts).toBe(0)
  })
  it('keeps both copies on a concurrent change',async()=>{
    const {store,save,refresh}=await boot()
    await refresh();db.set('a',JSON.stringify({...old,passwordHash:'remote'}))
    save([edited]);await store.flushDurable();await refresh();await store.flushDurable()
    expect(users).toEqual([edited]);expect(JSON.parse(db.get('a')!).passwordHash).toBe('remote')
    expect(store.durableStatus().lastError).toContain('Conflicting')
  })
  it('does not write accounts before reading the remote state',async()=>{
    const {store,save,refresh}=await boot()
    offline=true;await refresh();save([old,{...old,id:'b'}])
    expect(requests).toBe(1);expect(db.size).toBe(1)
    offline=false;vi.advanceTimersByTime(901000);await refresh();await store.flushDurable()
    expect(db.size).toBe(2)
  })
  it('never interprets missing local records after restart as remote deletions',async()=>{
    const a=await boot();await a.refresh();offline=true;a.save([edited]);await a.store.flushDurable()
    users=[];offline=false
    const b=await boot();await b.refresh();await b.store.flushDurable()
    expect(b.store.durableStatus().lastError).toContain('backup')
    expect(db.get('a')).toBe(JSON.stringify(old))
  })
  it('rejects a damaged remote hash without touching the local store',async()=>{
    db.set('a','invalid')
    const {store,refresh}=await boot();await refresh();await store.flushDurable()
    expect(users).toEqual([old]);expect(db.get('a')).toEqual('invalid')
    expect(store.durableStatus().lastError).toContain('unavailable')
  })
  it('restores protected pending edits and login history across restart',async()=>{
    const a=await boot();await a.refresh();offline=true;a.save([edited]);a.store.logLogin({at:'test',userId:'a'})
    await a.store.flushDurable()
    const b=await boot();offline=false;await b.refresh();await b.store.flushDurable()
    expect(b.store.mountedData).toBe(true)
    expect(await b.store.recentLogins()).toHaveLength(1)
    expect(db.get('a')).toBe(JSON.stringify(edited))
    for(const name of fs.readdirSync(env.dir))expect(fs.readFileSync(path.join(env.dir,name),'utf8')).not.toContain('fixture-')
  })
})