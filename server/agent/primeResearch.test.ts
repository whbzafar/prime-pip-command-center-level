import { describe, it, expect, vi } from 'vitest';
import { closedHistory, compareRules, modelReport } from './primeResearch';
import express from 'express';
import { once } from 'node:events';
import { workspaceRouter, activeDirectory, indicatorAccess } from './primeWorkspace';
import type { StoredUser } from '../authService';
import type { PairState } from '../sbt/levelEvents';

vi.mock('../pine/sbtGrants.js',()=>({sbtGrants:{has:async (id:string)=>id==='granted'}}));
vi.mock('../pine/sbtTrial.js',()=>({readSubscriberSbtTrial:async()=>0}));
vi.mock('../sbt/liveLevels.js',()=>({getLiveLevels:()=>null}));

const h=3600000;
const user={id:'u',subscriptionStatus:'ACTIVE',username:'learner',name:'Nadia',passwordHash:'hidden',whatsapp:'secret'} as unknown as StoredUser;
describe('verified workspace access',()=>{
  it('denies private requests before touching history and handles an unavailable snapshot', async () => {
    const app = express();
    app.use(workspaceRouter(async(req,res)=>{
      if(!req.headers.authorization){res.sendStatus(401);return false;}
      (req as any).currentUser = user;
      return true;
    }, async(_req,res)=>{res.sendStatus(403);return false;}));
    const server = app.listen(0,'127.0.0.1');
    try {
      await once(server,'listening');
      const addr = server.address();
      if(!addr || typeof addr==='string') throw new Error('Listener failed');
      const post=(path:string,kind:string,authenticated=true)=>fetch('http://127.0.0.1:'+addr.port+'/workspace/'+path,{
        method:'POST',headers:{'content-type':'application/json',...(authenticated?{authorization:'mock'}:{})},
        body:JSON.stringify({kind, symbol:'INVALID', role:'ADMIN', userId:'granted'}),
      });
      expect((await post('research','models',false)).status).toBe(401);
      const privateResult=await post('subscribers','');
      expect(privateResult.status).toBe(403);
      expect(privateResult.headers.get('cache-control')).toContain('no-store');
      expect((await post('research','models')).status).toBe(403);
      expect((await post('research','other')).status).toBe(400);
      expect((await post('research','compare')).status).toBe(503);
    } finally {server.close();}
  });
  it('never starts a trial during an access check and respects suspension',async()=>{
    expect(await indicatorAccess(user)).toBe('not started');
    expect(await indicatorAccess({...user,id:'granted'})).toBe('full');
    expect(await indicatorAccess({...user,id:'granted',subscriptionStatus:'SUSPENDED'})).toBe('locked');
    expect(await indicatorAccess({...user,trialEndsAt:new Date(Date.now()+60000).toISOString()})).toBe('trial');
    expect(await indicatorAccess({...user,trialEndsAt:new Date(Date.now()-5000).toISOString()})).toBe('expired');
  });
  it('returns only the minimum directory fields, excluding staff, suspended and expired records',()=>{
    const records:StoredUser[]=[user,{...user,role:'ADMIN'},{...user,subscriptionStatus:'SUSPENDED'}, {...user,expiryDate:'2000-01-01'}];
    expect(activeDirectory(records,['u'],'NAD')).toEqual({count:1,matches:1,members:[{name:'Nadia',plan:'Active',sbt:true}]});
  });
});

const signal={time:h,level:1 as const,dir:1 as const,stop:9,price:10,target:12,zoneBottom:9,zoneTop:11,models:['Model','Model','Variant']};
const pair={symbol:'GBPUSD',ok:true,signals:[signal,signal]} as PairState;
const candle=(time:number,low=8,high=13)=>({time,open:10,low,high,close:10,volume:1});
describe('Prime H1 research',()=>{
  it('drops partial candles and duplicates',()=>{
    const rows=closedHistory([candle(3*h),candle(2*h),candle(h),candle(2*h),candle(0,21)],3*h);
    expect(rows.map(x=>x.time)).toEqual([h,2*h]);
  });
  it('never credits the setup candle or counts ambiguous bars as wins',()=>{
    expect(modelReport([pair],[candle(h)]).models[0].unresolved).toBe(1);
    const report=modelReport([pair],[candle(h),candle(2*h)]);
    expect(report.signals).toBe(1);
    expect(report.models).toHaveLength(2);
    expect(report.models[0]).toMatchObject({occurrences:1,targets:0,stops:0,ambiguous:1});
    expect(modelReport([pair],[candle(h),candle(2*h,10)]).models[0].targets).toBe(1);
    expect(modelReport([pair],[candle(h),candle(2*h,8,11)]).models[0].stops).toBe(1);
  });
  it('uses the correct side for short entries and does not mix different markets',()=>{
    const short={...pair,signals:[{...signal,dir:-1 as const,stop:11,target:8}]};
    expect(modelReport([short],[candle(h),candle(2*h,7,10)]).models[0].targets).toBe(1);
    expect(modelReport([pair,{...pair,symbol:'GBPJPY'}]).signals).toBe(2);
  });
  it('keeps model selection independent of holdout prices',()=>{
    const data=Array.from({length:1400},(_,i)=>{const p=10+Math.sin(i/7);return {...candle(i*h,p-.1,p+.1),open:p,close:p};});
    const a=compareRules(data);
    const b=compareRules(data.map((x,i)=>i<980?x:candle(x.time)));
    expect(a.candidates).toHaveLength(6);
    expect(a.selected).toBeTruthy();
    expect(a.candidates).toEqual(b.candidates);
    expect(a.selected).toEqual(b.selected);
    expect(()=>compareRules(data.slice(0,20))).toThrow(/400/);
  });
});
