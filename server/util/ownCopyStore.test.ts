import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const env = vi.hoisted(() => ({ dir: '' }));
vi.mock('../dataPath.js', () => ({ getDataDir: () => env.dir }));
let limited = false; let log: string[] = []; let text = new Map<string, string>(), members = new Map<string, string>(); let users: any[] = []; let past: string[] = [];
const ann = { id: 'a', username: 'ann', passwordHash: 'fixture-hash-A' }, bob = { id: 'b', username: 'bob', passwordHash: 'fixture-hash-B' };
async function boot() { vi.resetModules(); const store = await import('../durableStore.js'); return { store, save: (u: any[]) => { users = u; store.persistUsers(u); }, refresh: () => store.hydrateUsers(() => users, (u) => { users = u; store.persistUsers(u); }, 0) }; }
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-27T10:00:00Z') }); vi.stubEnv('KV_REST_API_URL', 'https://example.invalid'); vi.stubEnv('KV_REST_API_TOKEN', 'test-only-value-not-real'); vi.stubEnv('VERCEL', '');
  env.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-store-')); const exists = fs.existsSync, read = fs.readFileSync;
  vi.spyOn(fs, 'existsSync').mockImplementation((p) => p === '/proc/self/mountinfo' || exists(p)); vi.spyOn(fs, 'readFileSync').mockImplementation(((p: any, ...a: any[]) => (p === '/proc/self/mountinfo' ? `a b c d ${path.join(process.cwd(), 'data').replaceAll(' ', '\\040')}` : (read as any)(p, ...a))) as any);
  limited = false; past = []; log = []; users = [ann]; members = new Map([['a', JSON.stringify(ann)]]); text = new Map([['ppfx:removed_members', '{"ids":["gone"],"usernames":[]}'], ['ppfx:wa:delivery:v1', '{"revision":"r1","students":false,"overrides":{},"markets":{"EURUSD":{"announce":false,"whatsapp":false}}}']]);
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o: any) => {
    const [op, k, ...a] = JSON.parse(o.body); log.push(`${op} ${op === 'EVAL' ? a[1] : k}`); if (limited) return Response.json({ error: 'ERR max requests limit exceeded. Limit: 500000' });
    if (op === 'HGETALL' && k === 'ppfx:users') return Response.json({ result: [...members].flat() }); if (op === 'GET') return Response.json({ result: text.get(k) ?? null }); if (op === 'SET') { text.set(k, a[0]); return Response.json({ result: 'OK' }); }
    if (op === 'EVAL') { const v = a.slice(2); for (let i = 0; i < v.length; i += 3) if ((members.get(v[i]) || '') !== v[i + 1]) return Response.json({ result: 0 }); for (let i = 0; i < v.length; i += 3) members.set(v[i], v[i + 2]); return Response.json({ result: 1 }); }
    if (op === 'LRANGE') return Response.json({ result: past.slice(0, Number(a[1]) + 1) });
    return Response.json({ result: op.startsWith('H') ? [] : 1 });
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); fs.rmSync(env.dir, { recursive: true, force: true }); });

const at = (d: string) => `2026-12-${d}T10:00:00.000Z`; const person = (x: object) => ({ id: 'a', username: 'ann', passwordHash: 'fixture-hash-A', salt: 's', updatedAt: at('20'), lastLoginAt: at('20'), loginCount: 3, ...x });
describe('after the outage', () => {
  const back = async (here: any, cloud: any) => { users = [here]; members = cloud ? new Map([['a', JSON.stringify(cloud)]]) : new Map(); const b = await boot(); await b.refresh(); await b.store.flushDurable(); await b.refresh(); await b.store.flushDurable(); return { s: b.store.durableStatus(), here: users[0], cloud: members.has('a') ? JSON.parse(members.get('a')!) : null }; };
  it('a password changed on this server stays, and the cloud gets it', async () => {
    const mine = person({ passwordHash: 'fixture-hash-NEW', updatedAt: at('25') }); const r = await back(mine, person({})); expect(r.here).toEqual(mine); expect(r.cloud).toEqual(mine); expect(r.s).toMatchObject({ pendingAccounts: 0, lastError: '' }); expect(fs.existsSync(path.join(env.dir, '.account-sync-replaced'))).toBe(true); expect(fs.readFileSync(path.join(env.dir, '.account-sync-replaced'), 'utf8')).not.toContain('fixture');
  });
  it('whatever is unclear is left alone on both sides', async () => {
    for (const [mine, cloud] of [[person({ passwordHash: 'fixture-hash-X', updatedAt: at('25') }), person({ lastLoginAt: at('26') })], [person({ passwordHash: 'fixture-hash-X', updatedAt: at('25') }), person({ loginCount: 9 })]]) { const r = await back(mine, cloud); expect(r.here).toEqual(mine); expect(r.cloud).toEqual(cloud); expect(r.s.lastError).toMatch(/Conflicting/); }
  });
  it('judges only by times that are really there', async () => {
    const { store } = await boot(); const j = JSON.stringify; expect(store.isLater(j(person({ updatedAt: at('21') })), j(person({})))).toBe(true); expect(store.isLater(j(person({ lastLoginAt: at('22'), loginCount: 4 })), j(person({})))).toBe(true); expect(store.isLater(j(person({})), undefined)).toBe(true);
    for (const [a, b] of [[person({}), person({ updatedAt: at('21') })], [person({ passwordHash: 'other' }), person({})], [person({ updatedAt: undefined }), person({})], [person({ updatedAt: 'soon' }), person({})], [person({ id: 'z', updatedAt: at('25') }), person({})]]) expect(store.isLater(j(a), j(b))).toBe(false); expect(store.isLater(undefined, j(person({})))).toBe(false); expect(store.isLater('{', j(person({})))).toBe(false);
  });
});
describe('the cloud store at its monthly limit', () => {
  it('members and their passwords stay as they are, before, during and after', async () => {
    const { store, save, refresh } = await boot(); await refresh(); limited = true; save([ann, bob]); await store.flushDurable(); expect(store.durableStatus()).toMatchObject({ pendingAccounts: 1, mountedData: true });
    await store.updateShared<any>('last_logins', {}, (m) => ({ ...m, b: { at: 'now', count: 1 } })); await store.updateShared<any>('sbt_indicator_grants', { ids: [] }, (g) => ({ ids: [...g.ids, 'b'] })); expect(users).toEqual([ann, bob]);
    limited = false; vi.setSystemTime(Date.now() + 16 * 60_000); await refresh(); await store.flushDurable(); expect(users).toEqual([ann, bob]); expect([...members.values()].map((x) => JSON.parse(x))).toEqual([ann, bob]); expect(store.durableStatus()).toMatchObject({ pendingAccounts: 0, lastError: '' });
    for (const f of fs.readdirSync(env.dir, { recursive: true }) as string[]) if (fs.statSync(path.join(env.dir, f)).isFile()) expect(fs.readFileSync(path.join(env.dir, f), 'utf8')).not.toContain('fixture-hash');
  });
  it('a list that cannot be read is not replaced by an empty one', async () => {
    limited = true; const { store } = await boot(); const removed = await store.updateShared<any>('removed_members', { ids: [], usernames: [] }, (r) => r); expect(removed.ids).toEqual([]); await expect(store.privateListUpdate('partner_program_sales', (l) => [...l, 1])).rejects.toThrow(/unavailable/);
    limited = false; vi.setSystemTime(Date.now() + 16 * 60_000); expect(await store.getShared('removed_members', { ids: [] }, 0)).toEqual({ ids: ['gone'], usernames: [] }); expect(text.get('ppfx:removed_members')).toContain('gone'); expect(await store.privateListUpdate('partner_program_sales', (l) => [...l, 1])).toEqual([1]);
  });
  it('settings once read keep working through an outage and a restart, without requests', async () => {
    const a = await boot(); expect(await a.store.getShared('removed_members', null, 0)).toMatchObject({ ids: ['gone'] }); expect(await a.store.privateListUpdate('security_warnings', (l) => [...l, 'x'])).toEqual(['x']); const n = log.length; limited = true; const b = await boot();
    for (let i = 0; i < 200; i++) expect(await b.store.getShared('removed_members', null, 0)).toMatchObject({ ids: ['gone'] }); expect(await b.store.privateListUpdate('security_warnings', (l) => [...l, 'y'])).toEqual(['x', 'y']); expect(log).toHaveLength(n);
  });
  it('the levels are shown again, but nothing is sent with unknown settings; the real ones count as soon as they can be read', async () => {
    limited = true; const { store } = await boot(); const p = await import('../whatsappPreferences.js'); const shown = await p.readBoardMarkets(); expect(p.marketEnabled(shown, 'EURUSD')).toBe(true); expect(shown.students).toBe(false); await expect(p.readDelivery()).rejects.toThrow(); await expect(p.saveDelivery([], { revision: 'unknown', target: 'students', enabled: true })).rejects.toThrow();
    const back = vi.fn(); store.onCloudBack(back); limited = false; vi.setSystemTime(Date.now() + 16 * 60_000); expect((await p.readDelivery()).revision).toBe('r1'); expect(back).toHaveBeenCalledTimes(1); expect(p.marketEnabled(await p.readBoardMarkets(), 'EURUSD')).toBe(false); await store.getShared('x', null, 0); expect(back).toHaveBeenCalledTimes(1);
  });
});
describe('the login list', () => {
  const names = (l: any[]) => l.map((x) => x.username).join();
  it('shows new logins at the limit, says that the earlier ones are missing, and never loses them again', async () => {
    past = [{ at: at('24'), userId: 'b', username: 'bob', kind: 'login' }, { at: at('20'), userId: 'a', username: 'ann', kind: 'signup' }].map((x) => JSON.stringify(x)); limited = true;
    let b = await boot(); await b.refresh(); b.store.logLogin({ at: at('27'), userId: 'a', username: 'ann', kind: 'login' }); await b.store.flushDurable(); expect(names(await b.store.recentLogins())).toBe('ann'); expect(b.store.loginHistoryRead()).toBe(false);
    limited = false; b = await boot(); await b.refresh(); expect(names(await b.store.recentLogins())).toBe('ann,bob,ann'); expect(b.store.loginHistoryRead()).toBe(true);
    limited = true; b = await boot(); await b.refresh(); expect(names(await b.store.recentLogins())).toBe('ann,bob,ann'); expect(b.store.loginHistoryRead()).toBe(true); expect(users).toEqual([ann]);
  });
  it('where a sign-in came from is kept at the limit too', async () => {
    limited = true; const { store, refresh } = await boot(); await refresh(); expect(await store.privateListGet('login_geo')).toEqual([]); expect(await store.privateListGet('security_warnings')).toBeNull(); expect(store.recordComplete('private:list_login_geo')).toBe(false);
    await store.privateListUpdate('login_geo', (l) => [{ id: '1', at: at('27') }, ...l]); expect(await store.privateListGet('login_geo')).toHaveLength(1); await expect(store.privateListUpdate('security_warnings', (l) => l)).rejects.toThrow(/unavailable/);
  });
  it('a file of its own never disturbs the accounts', async () => {
    const { store, refresh } = await boot(); await refresh(); const f = store.ownFile('visits'); expect(f.read()).toBeNull(); f.write([{ username: 'ann' }]); const file = path.join(env.dir, '.account-sync-visits'); expect(f.read()).toEqual([{ username: 'ann' }]); expect(fs.readFileSync(file, 'utf8')).not.toContain('ann');
    fs.writeFileSync(file, 'damaged'); expect(f.read()).toBeNull(); expect(store.durableStatus().lastError).toBe('');
  });
});
