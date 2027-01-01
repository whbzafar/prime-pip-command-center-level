import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The real public/sw.js in a small imitation of a browser: a clock, a cache and a network that can be slow or fail. */
const ORIGIN = 'https://site.test';
function browser() {
  const stores = new Map<string, Map<string, Response>>(); const key = (r: any) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).href;
  const open = async (n: string) => { const m = stores.get(n) ?? stores.set(n, new Map()).get(n)!; return { match: async (r: any) => m.get(key(r))?.clone(), put: async (r: any, v: Response) => void m.set(key(r), v), keys: async () => [...m.keys()].map((u) => ({ url: u })), delete: async (r: any) => m.delete(key(r)) }; };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (n: string) => stores.delete(n), match: async (r: any) => { for (const m of stores.values()) { const v = m.get(key(r)); if (v) return v.clone(); } } };
  const on: Record<string, any> = {}; const net = { answer: async (_u: string): Promise<Response> => new Response('{}'), asked: [] as string[] };
  const ctx = { self: { addEventListener: (n: string, f: any) => (on[n] = f), skipWaiting() {}, clients: { claim() {} }, location: { origin: ORIGIN }, registration: {} }, caches, fetch: (r: any) => { net.asked.push(key(r)); return net.answer(key(r)); }, URL, Response, Headers, Request, AbortSignal, setTimeout, Date, Promise, Map, console };
  vm.runInNewContext(fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8'), ctx);
  const ask = (url: string, init: { accept?: string; mode?: string; method?: string; cache?: string } = {}) => { let given: Promise<Response> | undefined; const later: Promise<any>[] = []; on.fetch({ request: { url: ORIGIN + url, method: init.method ?? 'GET', mode: init.mode ?? 'cors', cache: init.cache ?? 'default', headers: new Headers({ Accept: init.accept ?? '*/*' }) }, respondWith: (p: any) => (given = Promise.resolve(p)), waitUntil: (p: any) => later.push(p) }); return { given, later }; };
  const prepare = async () => { const later: Promise<any>[] = []; const said: any[] = []; on.message({ data: { type: 'ppfx-prepare' }, ports: [{ postMessage: (v: any) => said.push(v) }], waitUntil: (p: Promise<any>) => later.push(p) }); await Promise.all(later); return said[0]; };
  return { ask, net, open, prepare };
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000); }); afterEach(() => vi.useRealTimers());

describe('service worker: known market data bridges a short pause of the server', () => {
  it('always prefers the fresh answer and keeps a copy of it', async () => {
    const b = browser(); b.net.answer = async () => json({ n: 1 }); const a = b.ask('/api/macro/overview'); expect(await (await a.given!).json()).toEqual({ n: 1 }); await Promise.all(a.later);
    b.net.answer = async () => json({ n: 2 }); expect(await (await b.ask('/api/macro/overview').given!).json()).toEqual({ n: 2 });
  });
  it('shows the copy after 2.5 seconds, and never one older than 15 minutes', async () => {
    const b = browser(); b.net.answer = async () => json({ n: 1 }); const a = b.ask('/api/gex/GOLD'); await a.given; await Promise.all(a.later);
    let free: (r: Response) => void = () => {}; b.net.answer = () => new Promise((r) => (free = r)); const slow = b.ask('/api/gex/GOLD'); let got: any; void slow.given!.then(async (r) => (got = await r.json())); await vi.advanceTimersByTimeAsync(2400); expect(got).toBeUndefined(); await vi.advanceTimersByTimeAsync(200); expect(got).toEqual({ n: 1 });
    free(json({ n: 2 })); await Promise.all(slow.later); // the late answer replaces the copy
    b.net.answer = async () => { throw new Error('offline'); }; expect(await (await b.ask('/api/gex/GOLD').given!).json()).toEqual({ n: 2 });
    vi.setSystemTime(Date.now() + 16 * 60_000); await expect(b.ask('/api/gex/GOLD').given!).rejects.toThrow('offline');
  });
  it('uses the copy while the server restarts, but passes a refusal on', async () => {
    const b = browser(); b.net.answer = async () => json({ n: 1 }); const a = b.ask('/api/news/breaking'); await a.given; await Promise.all(a.later);
    b.net.answer = async () => json({ error: 'x' }, 502); expect(await (await b.ask('/api/news/breaking').given!).json()).toEqual({ n: 1 }); b.net.answer = async () => json({ error: 'x' }, 403); expect((await b.ask('/api/news/breaking').given!).status).toBe(403);
  });
  it('leaves prices, accounts, live streams and changes alone', () => {
    const b = browser(); for (const u of ['/api/charts/price?symbol=XAUUSD', '/api/tv/bars?symbol=X', '/api/auth/me', '/api/admin/customers', '/api/customer/data', '/api/notifications', '/api/macrocosm']) expect(b.ask(u).given, u).toBeUndefined();
    expect(b.ask('/api/gex/stream', { accept: 'text/event-stream' }).given).toBeUndefined(); expect(b.ask('/api/macro/refresh', { method: 'POST' }).given).toBeUndefined();
  });
});
describe('service worker: the terminal opens although the server is busy', () => {
  const page = (n: string) => new Response(`<html><script type="module" src="/assets/index-${n}.js"></script></html>`, { headers: { 'Content-Type': 'text/html' } });
  it('opens the saved terminal after 1.5 seconds, and the fresh one when the server answers in time', async () => {
    const b = browser(); (await b.open('primepipfx-shell-v4-index-aaaaaaaa.js')).put('/', page('aaaaaaaa'));
    b.net.answer = async (u) => (u.endsWith('version.json') ? json({}, 503) : page('bbbbbbbb')); expect(await (await b.ask('/', { mode: 'navigate' }).given!).text()).toContain('bbbbbbbb');
    b.net.answer = () => new Promise(() => {}); let got = ''; void b.ask('/', { mode: 'navigate' }).given!.then(async (r) => (got = await r.text())); await vi.advanceTimersByTimeAsync(1400); expect(got).toBe(''); await vi.advanceTimersByTimeAsync(300); expect(got).toContain('aaaaaaaa');
    got = ''; void b.ask('/', { mode: 'navigate', cache: 'no-cache' }).given!.then(async (r) => (got = await r.text())); await vi.advanceTimersByTimeAsync(3300); expect(got).toBe(''); await vi.advanceTimersByTimeAsync(400); expect(got).toContain('aaaaaaaa'); // “Update now”
  });
  it('stores a new version completely before it is offered, so a slow server cannot bring the old one back', async () => {
    const b = browser(); await (await b.open('primepipfx-shell-v4-index-aaaaaaaa.js')).put('/', page('aaaaaaaa')); const js = () => new Response('x', { headers: { 'Content-Type': 'text/javascript' } });
    b.net.answer = async (u) => (u.endsWith('version.json') ? json({ build: 'b', shell: ['/assets/index-bbbbbbbb.js', '/assets/more-cccccccc.js'] }) : u.includes('/assets/') ? js() : page('bbbbbbbb')); expect(await b.prepare()).toBe(true);
    b.net.answer = () => new Promise(() => {}); let got = ''; void b.ask('/', { mode: 'navigate', cache: 'no-cache' }).given!.then(async (r) => (got = await r.text())); await vi.advanceTimersByTimeAsync(3600); expect(got).toContain('bbbbbbbb');
  });
  it('says so when the new version cannot be stored yet', async () => { const b = browser(); b.net.answer = async () => json({}, 503); expect(await b.prepare()).toBe(false); });
  it('waits for the server when nothing is saved yet', async () => { const b = browser(); let free: (r: Response) => void = () => {}; b.net.answer = (u) => (u.endsWith('version.json') ? Promise.resolve(json({}, 503)) : new Promise((r) => (free = r))); let got = ''; void b.ask('/', { mode: 'navigate' }).given!.then(async (r) => (got = await r.text())); await vi.advanceTimersByTimeAsync(3000); expect(got).toBe(''); free(page('cccccccc')); await vi.advanceTimersByTimeAsync(10); expect(got).toContain('cccccccc'); });
});
