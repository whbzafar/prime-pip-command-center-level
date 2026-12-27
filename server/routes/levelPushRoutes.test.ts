import {it, expect, vi} from 'vitest';
import express from 'express';
import type {AddressInfo} from 'node:net';
import {levelPushRouter,publicAlerts} from './levelPushRoutes';
import {acceptPublishedLevels} from '../sbt/liveLevels';
vi.mock('../sbt/liveLevels.js',()=>({matchesStrategy:()=>true,acceptPublishedLevels:vi.fn(()=>true)}));
vi.mock('../sbt/sbtScanner.js',()=>({}));
vi.mock('../durableStore.js',()=>({}));
vi.mock('../whatsappPreferences.js',()=>({readDelivery:async()=>{throw Error('offline')}}));
vi.mock('../sbt/githubOidc.js',()=>({verifyGithubOidc:async(token:string)=>({ok:token==='verified'})}));
it('distinguishes unavailable filters from an empty market',async()=>{
  expect(await publicAlerts({pairs:[{symbol:'EURUSD'}]})).toMatchObject({ok:false,pairs:[]});
});
it('only accepts a current signed workflow batch',async()=>{
  const server=express().use(express.json()).use(levelPushRouter).listen(0);
  try{
    const send=(token:string,time:number)=>fetch('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/sbt/ingest',{
      method:'POST',headers:{authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({generatedAt:new Date(time).toISOString(),pairs:[{symbol:'ETHUSDT'}],events:[],fresh:[]})
    });
    expect((await send('unknown',Date.now())).status).toBe(401);
    expect((await send('verified',0)).status).toBe(400);
    expect((await send('verified',Date.now())).status).toBe(200);
    expect(acceptPublishedLevels).toHaveBeenCalledTimes(1);
  }finally{server.close()}
});
