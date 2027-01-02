import express from 'express';
import { once } from 'node:events';
import { expect,it,vi } from 'vitest';
import { studioRouter,setStudioDeps } from './studio.js';

it('checks permissions and uses only a standalone public question for grounded search',async()=>{
  const generateContent=vi.fn(async (_input:any)=>({
    text:'Dated report for this test.',
    candidates:[{groundingMetadata:{groundingChunks:[{web:{title:'Test publication',uri:'https://example.org/report'}}]}}]
  }));
  setStudioDeps({
    getAi:()=>({models:{generateContent}}),
    requireStaff:async (_req,res)=>{res.status(403).end();return false},
    requireMember:async req=>req.headers.authorization==='test-member'
  });
  const app=express();
  app.use('/api/agent',studioRouter);
  const server=app.listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const a=server.address();
    if(!a||typeof a==='string')throw Error('No test socket');
    const post=(question:string,role='student')=>fetch('http://127.0.0.1:'+a.port+'/api/agent/world',{
      method:'POST',headers:{'content-type':'application/json',authorization:'test-member'},
      body:JSON.stringify({role,question,history:'secret-test-context',files:['test-private-document']})
    });
    expect((await post('Did America attack Iran?','owner')).status).toBe(403);
    expect((await post('Show terminal audit logs')).status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
    const response=await post('Did America attack Iran?');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await response.json()).toMatchObject({answer:'Dated report for this test.',sources:[{url:'https://example.org/report'}]});
    const input=generateContent.mock.calls[0][0];
    expect(input.contents).toContain('Did America attack Iran?');
    expect(input.contents).not.toMatch(/secret-test-context|test-private-document/);
    expect(input.config.tools).toEqual([{googleSearch:{}}]);
  }finally{server.close()}
},15000);
