import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import fs from 'fs';
import os from 'os';
import path from 'path';

const SRC = `//@version=5
indicator("Secret Indicator", overlay=true)
mySecretFactor = 0.777
plot(ta.sma(close, 10) * mySecretFactor / mySecretFactor)`;

const granted = new Set<string>();
const memGrants = {
  has: async (id: string) => granted.has(id),
  list: async () => [...granted],
  set: async (id: string, on: boolean) => { if (on) granted.add(id); else granted.delete(id); return [...granted]; },
};
let base = '';
let server: any;
let signupExpiry = 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pine-'));

beforeAll(async () => {
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SECRET_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.chdir(tmp);
  const { createPineRouter } = await import('../routes/pineRoutes');
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.use('/api/pine', createPineRouter(async (req) => {
    const who = req.headers['x-test-user'];
    if (who === 'admin') return { id: 'a1', username: 'boss', role: 'ADMIN' };
    if (who === 'student') return { id: 's1', username: 'kid', role: 'CUSTOMER', subscriptionStatus:'ACTIVE' };
    if (who === 'student2') return { id: 's2', username: 'kid2', role: 'CUSTOMER' };
    if (who === 'signup') return { id: 's3', role: 'CUSTOMER', subscriptionStatus: 'PAYMENT_REQUIRED', trialEndsAt: new Date(signupExpiry).toISOString() };
    if (who === 'suspended') return { id:'s4', subscriptionStatus:'SUSPENDED' };
    if (who === 'converted') return { id:'s3', subscriptionStatus:'ACTIVE' };
    if (who === 'subscriber') return { id: 's4', sbtFullActivatedAt: new Date().toISOString(), role: 'CUSTOMER', subscriptionStatus: 'ACTIVE' };
    return null;
  }, memGrants));
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

const call = (who: string, method: string, url: string, body?: any) =>
  fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(who ? { 'x-test-user': who } : {}) }, body: body ? JSON.stringify(body) : undefined });

describe('private Pine indicators', () => {
  let id = '';
  const bars = Array.from({ length: 300 }, (_, i) => ({ time: 1.7e12 + i * 36e5, open: 1, high: 1.1, low: 0.9, close: 1 + Math.sin(i / 9) / 50 }));

  it('requires sign-in', async () => {
    expect((await call('', 'GET', '/api/pine/scripts')).status).toBe(401);
  });
  it('only the admin can save', async () => {
    expect((await call('student', 'PUT', '/api/pine/scripts', { source: SRC, published: true })).status).toBe(403);
    const r = await call('admin', 'PUT', '/api/pine/scripts', { source: SRC, published: true });
    const j = await r.json(); expect(j.ok).toBe(true); id = j.script.id;
  });
  it('students list published scripts without source', async () => {
    const text = await (await call('student', 'GET', '/api/pine/scripts')).text();
    expect(text).toContain('Secret Indicator');
    expect(text).not.toContain('mySecretFactor');
    expect(text).not.toContain('ta.sma');
  });
  it('admin gets the source', async () => {
    expect(await (await call('admin', 'GET', '/api/pine/scripts')).text()).toContain('mySecretFactor');
  });
  it('prepare and run return output only', async () => {
    const p = await (await call('student', 'POST', '/api/pine/prepare', { id })).text();
    expect(p).not.toContain('mySecretFactor');
    const r = await call('student', 'POST', '/api/pine/run', { id, market: { symbol: 'EURUSD', timeframe: '60' }, bars });
    const t = await r.text();
    if (r.status !== 200) console.log('RUN BODY', t.slice(0, 400));
    expect(r.status).toBe(200);
    expect(t).not.toContain('mySecretFactor');
    expect(JSON.parse(t).model.series.length).toBeGreaterThan(0);
  });
  it('unpublished scripts are invisible to students', async () => {
    await call('admin', 'PUT', '/api/pine/scripts', { id, source: SRC, published: false });
    const j = await (await call('student', 'GET', '/api/pine/scripts')).json();
    expect(j.scripts.length).toBe(0);
    expect((await call('student', 'POST', '/api/pine/run', { id, market: { symbol: 'EURUSD', timeframe: '60' }, bars })).status).toBe(404);
  });

  it('an unpublished SBT indicator reaches only the student the admin switched it on for — never its source', async () => {
    await call('admin', 'PUT', '/api/pine/scripts', { id, source: SRC.replace('Secret Indicator', 'Prime Pip SBT Pro'), published: false });
    const none = await (await call('student', 'GET', '/api/pine/scripts')).json();
    expect(none.scripts.length).toBe(0);
    expect((await (await call('student','GET','/api/pine/scripts?prepare=sbt')).json()).sbtSchema).toBeUndefined();
    expect((await call('student', 'PUT', '/api/pine/grants/s1', { granted: true })).status).toBe(403); // students cannot self-activate
    expect((await call('admin', 'PUT', '/api/pine/grants/s1', { granted: true })).status).toBe(200);
    const t = await (await call('student', 'GET', '/api/pine/scripts')).text();
    expect(t).toContain('Prime Pip SBT Pro');
    expect(t).not.toContain('mySecretFactor');
    expect(t).not.toContain('ta.sma');
    expect((await call('student','POST','/api/pine/prepare',{id})).status).toBe(200);
    const ready = await (await call('student','GET','/api/pine/scripts?prepare=sbt')).json();
    expect(ready.sbtSchema.id).toBe(id);
    expect(ready.sbtSchema.prepared.token).toBeUndefined();
    expect(JSON.stringify(ready)).not.toMatch(/mySecretFactor|ta\.sma/);
    expect(JSON.parse(await (await call('student2', 'GET', '/api/pine/scripts')).text()).scripts.length).toBe(0); // other students still see nothing
    expect((await call('student2', 'POST', '/api/pine/run', { id, market: { symbol: 'EURUSD', timeframe: '60' }, bars })).status).toBe(404);
    const run = await call('student', 'POST', '/api/pine/run', { id, market: { symbol: 'EURUSD', timeframe: '60' }, bars: bars.map((b) => [b.time, b.open, b.high, b.low, b.close, 0]) });
    expect(run.status).toBe(200);
    expect(await run.text()).not.toContain('mySecretFactor');
    const stream = await call('student','POST','/api/pine/run',{
      id, market:{symbol:'XAUUSD',timeframe:'W'},preview:true,stream:true,
      bars:Array.from({length:480},(_,i)=>({...bars[i%300],time:1.6e12+i*604800000}))
    });
    expect(stream.headers.get('content-type')).toContain('application/x-ndjson');
    const payload = await stream.text();
    expect(payload).not.toMatch(/mySecretFactor|ta\.sma/);
    const frames = payload.trim().split('\n').map(line=>JSON.parse(line));
    expect(frames).toHaveLength(2);
    expect(frames[0].previewBars).toBe(240);
    expect(frames[1].previewBars).toBeUndefined();
    expect(frames[1].model).toBeTruthy();
    // A prepared gold result is written before the calculation, only for someone who has access.
    const { readyResults } = await import('./sbtSnapshots');
    const find = vi.spyOn(readyResults, 'find').mockReturnValue({ at: 1, barTimes: [1, 2], model: { title: 'prepared' } });
    const goldRun = { id, market: { symbol: 'TRADINGVIEW:XAUUSD', timeframe: '60' }, brokerFeed: 'FOREXCOM:XAUUSD', stream: true, preview: true, bars };
    const prepared = await call('student', 'POST', '/api/pine/run', goldRun);
    const parts = (await prepared.text()).trim().split('\n').map(line => JSON.parse(line));
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatchObject({ ok: true, ready: true, model: { title: 'prepared' } });
    expect(parts[1].ready).toBeUndefined();
    expect(parts[1].model.series.length).toBeGreaterThan(0);
    expect((await call('student2', 'POST', '/api/pine/run', goldRun)).status).toBe(404);
    find.mockRestore();
    await call('admin', 'PUT', '/api/pine/grants/s1', { granted: false });
    expect((await call('student', 'POST', '/api/pine/run', { id, market: { symbol: 'EURUSD', timeframe: '60' }, bars })).status).toBe(404);
  });
  it('starts once on Premium entry and enforces the signup and subscriber deadlines',async()=>{
    const admin = await (await call('admin','GET','/api/pine/scripts')).json();
    expect(admin.scripts[0].source).toBeUndefined();
    signupExpiry = Date.now()+1800000;
    const start = async (who:string) => (await call(who,'POST','/api/pine/scripts/trial?prepare=sbt')).json();
    for(const who of ['signup','subscriber']){
      expect((await (await call(who,'GET','/api/pine/scripts')).json()).scripts).toHaveLength(0);
      expect((await call(who,'POST','/api/pine/prepare',{id})).status).toBe(404);
    }
    const first = await start('signup');
    expect(first.sbtTrialEndsAt).toBe(signupExpiry);
    expect((await start('converted')).sbtTrialEndsAt).toBe(signupExpiry);
    const before = Date.now();
    const [a,b] = await Promise.all([start('subscriber'),start('subscriber')]);
    expect(a.sbtTrialEndsAt).toBe(b.sbtTrialEndsAt);
    expect(a.sbtTrialEndsAt).toBeGreaterThanOrEqual(before + 1800000);
    expect(a.sbtTrialEndsAt).toBeLessThanOrEqual(Date.now() + 1800000);
    expect((await start('suspended')).scripts).toHaveLength(0);
    expect((await start('admin')).sbtTrialEndsAt).toBeNull();
    for (const who of ['signup','subscriber']) {
      const active = await start(who);
      expect(active.scripts[0].id).toBe(id);
      expect(JSON.stringify(active)).not.toMatch(/mySecretFactor|ta\.sma/);
      expect((await call(who,'POST','/api/pine/prepare',{id})).status).toBe(200);
      expect((await call(who,'POST','/api/pine/run',{id,market:{symbol:'EURUSD',timeframe:'60'},bars})).status).toBe(200);
    }
    const clock = vi.spyOn(Date, 'now').mockReturnValue(a.sbtTrialEndsAt);
    try {
      for (const who of ['signup','converted','subscriber']) {
        expect((await start(who)).scripts).toHaveLength(0);
        expect((await (await call(who,'GET','/api/pine/scripts')).json()).scripts).toHaveLength(0);
        expect((await call(who,'POST','/api/pine/prepare',{id})).status).toBe(404);
        expect((await call(who,'POST','/api/pine/run',{id,market:{symbol:'EURUSD',timeframe:'60'},bars})).status).toBe(404);
      }
      await call('admin','PUT','/api/pine/grants/s4',{granted:true});
      const paid = await start('subscriber');
      expect(paid.sbtTrialEndsAt).toBeNull();
      expect(paid.scripts[0].id).toBe(id);
    } finally { clock.mockRestore(); }
  });
});

it('discovers fixed same-market timeframes before the first chart evaluation',async()=>{
  const {needsFor}=await import('./pineRunner');
  const sample = ['"D"', '"240"', '"D"', 'interval'].map(tf=>'request.security(syminfo.tickerid, '+tf+', close)').join('\n');
  expect(needsFor(sample)).toEqual([{symbol:'$SYM',timeframe:'D'},{symbol:'$SYM',timeframe:'240'}]);
});

it('keeps the chart-only SBT private and leaves the scanner record intact',async()=>{
  const {upsertScript,getScript}=await import('./pineStore');
  const chartId='ppfx_sbt_chart', scannerId='ppfx_sbt_levels';
  await upsertScript({id:scannerId,name:'SBT scanner',source:SRC,published:false},'admin');
  await upsertScript({id:chartId,name:'SBT chart',source:SRC,published:false},'admin');
  const library=async(who:string)=>(await (await call(who,'GET','/api/pine/scripts')).json()).scripts;
  await memGrants.set('s1',true);
  const scripts=await library('student');
  expect(scripts.some((s:any)=>s.id===chartId&&!s.source)).toBe(true);
  expect(scripts.some((s:any)=>s.id===scannerId)).toBe(false);
  expect((await library('suspended')).some((s:any)=>s.id===chartId)).toBe(false);
  expect((await call('student','POST','/api/pine/prepare',{id:scannerId})).status).toBe(404);
  expect((await getScript(scannerId))?.source).toBe(SRC);
});
