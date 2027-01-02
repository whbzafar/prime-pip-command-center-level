import {it, expect, vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
let dir:string;
vi.mock('./dataPath.js',()=>({getDataDir:()=>dir}));
import express from 'express';
import type {AddressInfo} from 'node:net';
import {registerChartShareRoutes,registerDrawingSyncRoutes} from './chartShare';

vi.mock('./durableStore.js',()=>({
  durableEnabled:false,privateListGet:async(k:string)=>records.get(k)||[],
  privateListUpdate:async(k:string,fn:any)=>{const v=fn(records.get(k)||[]);records.set(k,v);return v}
}));
it('round trips marked broker charts and rejects missing captures',async()=>{
  dir=mkdtempSync(join(tmpdir(),'chart-links-'));
  const app=express();
  app.use(express.json());
  registerChartShareRoutes(app,(_req,_res,next)=>next());
  const server=app.listen(0);
  try {
    const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
    const send=(body:unknown)=>fetch(base+'/api/charts/share',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    for(const engine of ['pro','tv']){
      const doc={version:4,engine,symbol:'EURUSD',feed:'FOREXCOM:EURUSD',interval:'60',drawings:{drawings:[{type:'line'}]},state:{source:'private'}};
      expect((await send(doc)).status).toBe(400);
      const image='data:image/jpeg;base64,/9j/2Q==';
      const {id}=await (await send({...doc,image})).json();
      expect(id).toMatch(/^[a-f0-9]{16}$/);
      vi.resetModules();
      const reader=express();
      (await import('./chartShare')).registerChartShareRoutes(reader,(_req,_res,next)=>next());
      const restarted=reader.listen(0);
      let result;
      try {
        result=await (await fetch('http://127.0.0.1:'+(restarted.address() as AddressInfo).port+'/api/public/charts/'+id)).json();
      } finally { restarted.close(); }
      expect(result).toMatchObject({image,engine,feed:doc.feed,interval:'60',state:null});
      if(engine==='pro')expect(result).toMatchObject({feed:doc.feed,drawings:doc.drawings});
    }
  } finally {server.close();rmSync(dir,{recursive:true,force:true})}
});

const records=new Map<string,any[]>()
it('retains older drawings after crossing 2MB and isolates users',async()=>{
 const app=express()
 app.use(express.json({limit:'500kb'}))
 let user='student-A'
 registerDrawingSyncRoutes(app,(req:any,_res,next)=>{req.currentUser={id:user};next()})
 const server=app.listen(0)
 try{
 const url='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/charts/drawings'
 const save=(i:number,at:number)=>fetch(url+'/EURUSD'+i,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({doc:{lines:'x'.repeat(310000)},at})})
 for(let i=0;i<8;i++)expect((await save(i,100)).ok).toBe(true)
 expect((await save(0,50)).status).toBe(409)
 const read=async()=> (await (await fetch(url+'?ticker=EURUSD0')).json()).docs
 expect((await read()).EURUSD0.doc.lines.length).toBe(310000)
 user='student-B'
 expect(await read()).toEqual({})
 }finally{server.close()}
})
