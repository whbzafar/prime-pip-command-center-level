import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import WebSocket, { WebSocketServer } from 'ws';
import { describe, expect, it } from 'vitest';
import { areaOf, KEEP, PrimeSight, sightMiddleware, startSight, stolenShare } from './primeSight';

const calm = { loop: 20, cpu: 5, freeMb: 600, totalMb: 1000, rssMb: 200 };
describe('Prime Sight', () => {
  it('names terminal parts', () => {
    expect(areaOf('/api/pine/run')).toBe('SBT and Premium chart'); expect(areaOf('/api/agent/chat')).toBe('Prime Agent'); expect(areaOf('/')).toBe('Website pages'); expect(areaOf('/api/zzz')).toBe('Other features');
  });
  it('claims nothing before it has seen anything, and nothing wrong when all is well', () => {
    const s = new PrimeSight(Date.now, () => calm); expect(s.report().ready).toBe(false); expect(s.report().findings).toEqual([]);
    s.roll(); expect(s.report().summary).toMatch(/No visitor traffic/);
    for (let i = 0; i < 9; i++) s.request('Market data', 50, 200); s.roll(); expect(s.report().summary).toMatch(/normally/);
  });
  it('separates an outside failure, a slow path and an overloaded server', () => {
    const s = new PrimeSight(Date.now, () => calm);
    for (let i = 0; i < 6; i++) { s.request('Market data', 5000, 200); s.outbound('Market data', 'data.tradingview.com', 4500, true); s.outbound('Fundamentals', 'api.example.org', 10, i > 3); }
    s.roll(); const f = s.findings();
    expect(f.find(x => x.part === 'api.example.org')?.what).toBe('4 of 6 calls to api.example.org failed.');
    expect(f.find(x => x.part === 'Market data')?.why).toMatch(/TradingView prices/);
    expect(s.trace('Market data').steps[0]).toMatchObject({ label: 'TradingView prices', calls: 6 });
    const o = new PrimeSight(Date.now, () => ({ ...calm, loop: 9000, freeMb: 30 }));
    for (let i = 0; i < 5; i++) o.request('SBT and Premium chart', 15000, 0, true); o.roll();
    expect(o.findings().map(x => x.part)).toEqual(['Server', 'Server', 'SBT and Premium chart']); expect(o.findings()[2].why).toMatch(/overloaded/);
  });
  it('keeps one day and a bounded number of names', () => {
    const s = new PrimeSight(Date.now, () => calm); for (let i = 0; i < KEEP + 20; i++) s.roll(); expect(s.history.length).toBe(KEEP);
    for (let i = 0; i < 500; i++) s.outbound('x', `h${i}.com`, 1, true); expect(s.report().links.length).toBeLessThanOrEqual(80);
  });
  it('watches real requests, follows them to the service they call, and stores no address details', async () => {
    const sight = new PrimeSight(Date.now, () => calm); const stop = startSight(sight);
    const up = http.createServer((q, r) => { r.statusCode = q.url!.includes('bad') ? 503 : 200; r.end('ok'); }); const wss = new WebSocketServer({ server: up }); wss.on('connection', c => c.close());
    await new Promise<void>(r => up.listen(0, () => r())); const port = (up.address() as AddressInfo).port; const local = `http://127.0.0.1:${port}`;
    const seen: string[] = []; const orig = sight.outbound.bind(sight); sight.outbound = (a, h, ms, ok) => { seen.push(`${a}>${h}>${ok}`); orig(a, h.replace('127.0.0.1', 'price.example.com'), ms, ok); };
    const app = express(); app.use(sightMiddleware(sight));
    app.get('/api/tv/bars', async (_q, r) => { await (await fetch(`${local}/ok?token=SECRET`)).text(); await fetch(`${local}/bad`).then(x => x.text()); await new Promise<void>(d => { const w = new WebSocket(`ws://127.0.0.1:${port}/`); w.on('close', () => d()); }); r.json({ ok: true }); });
    app.get('/api/news/x', () => { /* never answers */ });
    const srv = app.listen(0); await new Promise(r => srv.once('listening', r)); const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    await new Promise<void>(d => http.get(`${base}/api/tv/bars?user=wahab`, r => { r.resume(); r.on('end', () => d()); }));
    await new Promise<void>(d => { const q = http.get(`${base}/api/news/x`, () => undefined); q.on('error', () => d()); setTimeout(() => q.destroy(new Error('gave up')), 60); });
    await new Promise(r => setTimeout(r, 80)); sight.roll(); const rep = sight.report();
    const area = 'SBT and Premium chart>127.0.0.1>';
    expect(seen.filter(x => x === `${area}true`).length).toBe(2); expect(seen.filter(x => x === `${area}false`).length).toBe(1);
    expect(rep.areas.find(a => a.name === 'SBT and Premium chart')).toMatchObject({ calls: 1, failed: 0, unanswered: 0 });
    expect(rep.areas.find(a => a.name === 'News and calendar')).toMatchObject({ unanswered: 1 });
    expect(JSON.stringify(rep) + JSON.stringify(sight.history)).not.toMatch(/SECRET|wahab|token|bars/);
    stop(); srv.closeAllConnections?.(); srv.close(); wss.close(); up.closeAllConnections?.(); up.close();
  });
  it('measures how fast the page feels to real visitors, names the slow section, and ignores nonsense', () => {
    let now = 1e12; const s = new PrimeSight(() => now, () => calm);
    for (const bad of [null, 'x', {}, { load: -1 }, { load: 1e9 }, { tap: 'fast' }]) s.visit(bad); expect(s.visitors().visits).toBe(0);
    for (let i = 0; i < 8; i++) s.visit({ load: 1000 + i * 100, tap: 80, screen: 'DASHBOARD', email: 'a@b.c' });
    expect(s.visitors()).toMatchObject({ visits: 8, loadMs: 1500, tapMs: 80 }); expect(s.findings()).toEqual([]); expect(JSON.stringify(s.report())).not.toMatch(/a@b/);
    for (let i = 0; i < 6; i++) s.visit({ load: 9000, tap: 900, screen: 'PRO_TRADING' }); s.visit({ tap: 5, screen: '<script>' });
    expect(s.findings().map(f => f.part)).toEqual(['First screen', 'Pro trading']); expect(s.visitors().screens.map(x => x.screen)).toContain('OTHER');
    for (let i = 0; i < 600; i++) s.visit({ load: 1 }); expect(s.visitors().visits).toBe(500);
    now += 86_400_001; expect(s.visitors()).toMatchObject({ visits: 0, loadMs: null, tapMs: null });
  });
  it('names what the server was busy with when it stood still', () => {
    const now = Date.UTC(2026, 11, 25, 10); const s = new PrimeSight(() => now, () => ({ loop: 31_000, cpu: 42, freeMb: 400, totalMb: 1000, rssMb: 200 })); s.freeze({ at: now - 60_000, ms: 31_000, where: ['parseArchive', 'warmHistory'] }); s.roll();
    const f = s.report(); expect(f.freezes[0].where).toEqual(['parseArchive', 'warmHistory']); expect(f.findings[0].why).toMatch(/It was busy with: parseArchive, called by warmHistory\./);
  });
  it('says so when the provider holds the processor back', () => {
    const s = new PrimeSight(Date.now, () => ({ loop: 24_000, cpu: 30, freeMb: 400, totalMb: 1000, rssMb: 200, stolen: 61 })); s.roll(); expect(s.report().server).toMatchObject({ heldBackPercent: 61 }); expect(s.report().findings[0].why).toMatch(/provider held back 61%/);
    expect([stolenShare([0, 0], [70, 100]), stolenShare([70, 100], [70, 100]), stolenShare(null, [1, 2])]).toEqual([70, 0, 0]);
  });
});
