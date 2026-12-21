import {it, expect, vi} from 'vitest';
import express from 'express';
import type {AddressInfo} from 'node:net';
import {registerChartShareRoutes} from './chartShare';

vi.mock('./durableStore.js',()=>({
  durableEnabled:false,privateListGet:async()=>null,
  privateListUpdate:async()=>{throw Error('no store')}
}));
it('round trips marked broker charts and rejects missing captures',async()=>{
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
      const result=await (await fetch(base+'/api/public/charts/'+id)).json();
      expect(result).toMatchObject({image,engine,interval:'60',state:null});
      if(engine==='pro')expect(result).toMatchObject({feed:doc.feed,drawings:doc.drawings});
    }
  } finally {server.close()}
});
