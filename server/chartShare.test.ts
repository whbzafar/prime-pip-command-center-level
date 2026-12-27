import {it, expect, vi} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
let dir:string;
vi.mock('./dataPath.js',()=>({getDataDir:()=>dir}));
import express from 'express';
import type {AddressInfo} from 'node:net';
import {registerChartShareRoutes} from './chartShare';

vi.mock('./durableStore.js',()=>({
  durableEnabled:false,privateListGet:async()=>null,
  privateListUpdate:async()=>{throw Error('no store')}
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
