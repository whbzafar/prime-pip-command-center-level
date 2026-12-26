import { expect, it, vi } from 'vitest';
import { RouteHealth, chatOrder, clientOrder } from './routeHealth';
import { ModelRouter, type ModelAdapter } from './modelRouter';
import { makeModel } from './model3d';

const adapter = (id: string, complete: ModelAdapter['complete']): ModelAdapter => ({
  id, provider: 'test', tier: 3, local: false, contextTokens: 8000, vision: true, json: true, costPer1kUsd: 0, complete,
});

it('rotates clients without skipping or duplicating even-sized pools', () => {
  for (let count = 1; count <= 8; count++) {
    for (let i = 0; i < count; i++) {
      const ids = clientOrder(count,i);
      expect(ids[0]).toBe(i);
      expect(new Set(ids).size).toBe(count);
    }
  }
});

it('routes short technical requests differently from greetings and recovers after cooldown', () => {
  vi.useFakeTimers();
  try {
    const h = new RouteHealth();
    const route = (text:string, screen=false) => chatOrder(['full','lite'], [{parts:[{text},screen?{inlineData:{}}:{}]}], h, true);
    expect(route('hi').order[0]).toBe('lite');
    const task = route('build an indicator');
    expect(task.order[0]).toBe('full');
    h.record(task.group,'full',false,50);
    expect(route('build an indicator').order[0]).toBe('lite');
    expect(route('hi',true).order[0]).toBe('full');
    vi.advanceTimersByTime(300001);
    expect(route('build an indicator').order[0]).toBe('full');
  } finally { vi.useRealTimers(); }
});

it('rejects schema-valid but impossible geometry and learns to skip the bad first draft', async () => {
  const router = new ModelRouter();
  const calls:string[] = [];
  for (const id of ['bad','good']) router.register(adapter(id, async req => {
    calls.push(id);
    if (id === 'good' && calls.length === 2) expect(req.system).toContain('application validation');
    return JSON.stringify({title:'Box',parts:[{kind:'box',color:'#eeeeee',size:[id==='bad'?-1:1,1,1],at:[0,0.5,0],rotation:[0,0,0]}]});
  }));
  for(let i=0;i<2;i++){
    const result = await makeModel('a silver box', {router, render:async()=>({ok:true,loaded:{meshes:1,triangles:12}})});
    expect(result.engine).toBe('good');
    expect(result.checks.every(c=>c.ok)).toBe(true);
  }
  expect(calls).toEqual(['bad','good','good']);
  expect(router.candidates({prompt:'hi'})[0].id).toBe('bad');
});

it('filters unsupported JSON and recovers from malformed responses without forwarding rejected data', async () => {
  const r = new ModelRouter();
  r.register({...adapter('text', async()=>''),json:false});
  r.register(adapter('broken', async()=>'PRIVATE INVALID RESPONSE'));
  r.register(adapter('ok', async req=>{
    expect(req.system).toContain('failed parsing');
    expect(req.system).not.toContain('PRIVATE');
    return '{"count":3}';
  }));
  const out = await r.route({prompt:'count',schema:{type:'object',required:['count']}});
  expect(out.attempts.map(a=>a.model)).toEqual(['broken','ok']);
  expect(out.json).toEqual({count:3});
});

it('retains aggregate model preferences across restarts only for matching tasks',()=>{
  const h=new RouteHealth();
  const request=(text:string,health:RouteHealth)=>chatOrder(['alpha','beta'],[{parts:[{text}]}],health,false);
  const {group}=request('build a trading indicator',h);
  for(let i=0;i<5;i++){h.record(group,'alpha',false,0);h.record(group,'beta',true,1400)}
  const saved=h.snapshot();
  expect(JSON.stringify(saved)).not.toContain('build a trading indicator');
  const restored=new RouteHealth();
  restored.restore(saved);
  expect(request('build a trading indicator',restored).order[0]).toBe('beta');
  expect(request('build a website',restored).order[0]).toBe('alpha');
});
