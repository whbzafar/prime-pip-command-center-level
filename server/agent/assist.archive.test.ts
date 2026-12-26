import {vi,it,expect} from 'vitest'
import express from 'express'
import type {AddressInfo} from 'node:net'
import {randomUUID} from 'node:crypto'
vi.mock('../durableStore.js',()=>({mountedData:true,durableEnabled:true,sealedEnabled:false,privateListGet:async()=>null,privateListUpdate:vi.fn()}))
import {assistRouter,setAssistDeps} from './assist'
it.skipIf(Number(process.versions.node.split('.')[0])<22)('persists private chats while the remote store is unavailable',async()=>{
 const sqlite=process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
 const builtin=process.getBuiltinModule
 const hook=vi.spyOn(process,'getBuiltinModule').mockImplementation((name:string)=>name==='node:sqlite'?{DatabaseSync:class extends sqlite.DatabaseSync{constructor(){super(':memory:')}}}:builtin(name))
 setAssistDeps({getAi:()=>null as any,requireStaff:async()=>false,requireMember:async()=>true})
 const app=express()
 app.use((req:any,_res,next)=>{req.currentUser={id:req.headers['x-fixture']};next()})
 app.use(assistRouter)
 const server=app.listen(0,'127.0.0.1')
 try{
  await new Promise<void>(resolve=>server.once('listening',resolve))
  const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/me/'
  const req=async(user:string,body?:any)=>fetch(url+(body?'history':'state'),{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers:{'x-fixture':user,'Content-Type':'application/json'}}).then(r=>r.json())
  const id=randomUUID()
  const saved=await req('owner1',{id,revision:0,keep:0,lines:[{who:'you',text:'Test lesson',at:123}]})
  expect(saved.ok).toBe(true)
  expect((await req('owner1')).history[0].text).toBe('Test lesson')
  expect((await req('owner2')).history).toEqual([])
 }finally{hook.mockRestore();server.close()}
})
