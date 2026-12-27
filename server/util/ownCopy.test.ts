import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { NotKnownYet, ownCopy, takesNew } from '../ownCopy';

/** A small stand-in for the cloud store that counts every request and can reach its limit. */
function cloud() {
  const db = new Map<string, any>(); const log: string[] = []; let full = false, broken = false;
  const H = (k: string) => { if (!(db.get(k) instanceof Map)) db.set(k, new Map()); return db.get(k) as Map<string, string>; }; const S = (k: string) => { if (!(db.get(k) instanceof Set)) db.set(k, new Set()); return db.get(k) as Set<string>; };
  const run = async (args: (string | number)[]) => {
    const [op, k, ...a] = args.map(String); log.push(`${op} ${k}`); if (full) throw new Error('monthly limit'); if (broken) throw new Error('timeout');
    switch (op) {
      case 'GET': return db.get(k) ?? null; case 'SET': db.set(k, a[0]); return 'OK'; case 'DEL': return db.delete(k) ? 1 : 0; case 'EXPIRE': return 1;
      case 'HGETALL': return db.has(k) ? [...H(k)].flat() : []; case 'HSET': for (let i = 0; i < a.length; i += 2) H(k).set(a[i], a[i + 1]); return 1; case 'HDEL': a.forEach((f) => H(k).delete(f)); return 1;
      case 'SMEMBERS': return [...(db.get(k) ?? [])]; case 'SADD': case 'PFADD': a.forEach((m) => S(k).add(m)); return 1; case 'PFCOUNT': return new Set([k, ...a].flatMap((x) => [...(db.get(x) ?? [])])).size;
      default: return `cloud:${op}`;
    }
  };
  return { db, log, run, limit: (v: boolean) => { full = v; }, fail: (v: boolean) => { broken = v; }, get full() { return full; } };
}
let dir = ''; let c: ReturnType<typeof cloud>; let t = Date.parse('2026-12-27T10:00:00Z');
const seal = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64'), unseal = (x: string) => JSON.parse(Buffer.from(x, 'base64').toString());
const start = () => ownCopy({ cloud: c.run, paused: () => c.full, dir: () => dir, seal, unseal, now: () => t });
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-')); c = cloud(); t = Date.parse('2026-12-27T10:00:00Z'); }); afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

describe('the server keeps its own copy', () => {
  it('asks the cloud once, answers from the disk afterwards, also after a restart', async () => {
    c.db.set('ppfx:wa:delivery:v1', 'settings'); const a = start(); for (let i = 0; i < 500; i++) expect(await a.run(['GET', 'ppfx:wa:delivery:v1'])).toBe('settings'); expect(c.log).toHaveLength(1);
    c.limit(true); const b = start(); expect(await b.run(['GET', 'ppfx:wa:delivery:v1'])).toBe('settings'); expect(c.log).toHaveLength(1); // a new process during the outage
    await b.run(['SET', 'ppfx:wa:delivery:v1', 'changed']); expect(await start().run(['GET', 'ppfx:wa:delivery:v1'])).toBe('changed'); expect(c.db.get('ppfx:wa:delivery:v1')).toBe('settings');
    c.limit(false); const d = start(); expect(d.waiting()).toBe(1); expect(await d.mirror()).toBe(1); expect(c.db.get('ppfx:wa:delivery:v1')).toBe('changed'); expect(d.waiting()).toBe(0); expect(await d.mirror()).toBe(0);
  });
  it('never puts an empty or half record over one that it could not read', async () => {
    c.db.set('ppfx:private:list_partner_program_sales', '[1,2,3]'); c.db.set('ppfx:removed_members', '{"ids":["x"]}'); c.db.set('ppfx:sbt:trial:7', '100'); c.limit(true); const a = start();
    for (const cmd of [['GET', 'ppfx:private:list_partner_program_sales'], ['SET', 'ppfx:private:list_partner_program_sales', '[9]'], ['SET', 'ppfx:removed_members', '{"ids":[]}'], ['SET', 'ppfx:sbt:trial:7', '999', 'NX'], ['HGETALL', 'ppfx:push:subs'], ['HGET', 'ppfx:wa:auth', 'creds']]) await expect(a.run(cmd), cmd.join(' ')).rejects.toBeInstanceOf(NotKnownYet);
    c.limit(false); await a.mirror(); expect(c.db.get('ppfx:private:list_partner_program_sales')).toBe('[1,2,3]'); expect(c.db.get('ppfx:removed_members')).toBe('{"ids":["x"]}'); expect(await a.run(['SET', 'ppfx:sbt:trial:7', '999', 'NX'])).toBeNull(); expect(await a.run(['GET', 'ppfx:sbt:trial:7'])).toBe('100');
  });
  it('refuses the first change of a record nobody has looked at, then takes it', async () => {
    c.db.set('ppfx:cc_state', '{"ideas":[1]}'); const a = start(); await expect(a.run(['SET', 'ppfx:cc_state', '{"ideas":[]}'])).rejects.toThrow(/save again/); expect(await a.run(['GET', 'ppfx:cc_state'])).toBe('{"ideas":[1]}'); expect(await a.run(['SET', 'ppfx:cc_state', '{"ideas":[1,2]}'])).toBe('OK'); expect(await a.run(['SET', 'ppfx:private:chart_new', 'x'])).toBe('OK');
  });
  it('joins what was counted or added during the outage with what the cloud has', async () => {
    c.db.set('ppfx:an:d:20261227:tabs', new Map([['HOME', '40'], ['OLD', '2']])); c.db.set('ppfx:sbt_indicator_grants', '{"ids":["a","b"]}'); c.db.set('ppfx:last_logins', '{"m1":{"at":"2026-12-01","count":5},"m2":{"at":"2026-12-02","count":1}}'); c.db.set('ppfx:push:subs', new Map([['s1', 'one']]));
    c.limit(true); const a = start(); for (let i = 0; i < 3; i++) await a.run(['HINCRBY', 'ppfx:an:d:20261227:tabs', 'HOME', 1]); await expect(a.run(['HGETALL', 'ppfx:an:d:20261227:tabs'])).rejects.toBeInstanceOf(NotKnownYet); // no half numbers
    await a.run(['SET', 'ppfx:sbt_indicator_grants', '{"ids":["c"]}']); expect(await a.run(['GET', 'ppfx:sbt_indicator_grants'])).toBe('{"ids":["c"]}'); await a.run(['SET', 'ppfx:last_logins', '{"m1":{"at":"2026-12-27","count":1},"m3":{"at":"2026-12-27","count":1}}']); await a.run(['HSET', 'ppfx:push:subs', 's2', 'two']);
    c.limit(false); const b = start(); await b.mirror(); expect(Object.fromEntries(c.db.get('ppfx:an:d:20261227:tabs'))).toEqual({ HOME: '43', OLD: '2' }); expect(JSON.parse(c.db.get('ppfx:sbt_indicator_grants')).ids).toEqual(['a', 'b', 'c']); expect(JSON.parse(c.db.get('ppfx:last_logins'))).toEqual({ m1: { at: '2026-12-27', count: 6 }, m2: { at: '2026-12-02', count: 1 }, m3: { at: '2026-12-27', count: 1 } }); expect(Object.fromEntries(c.db.get('ppfx:push:subs'))).toEqual({ s1: 'one', s2: 'two' });
    expect(await b.run(['HGETALL', 'ppfx:push:subs'])).toEqual(['s1', 'one', 's2', 'two']);
  });
  it('keeps where new sign-ins came from, and joins the earlier ones later', async () => {
    const pack = (l: unknown) => zlib.gzipSync(Buffer.from(JSON.stringify(l), 'utf8')).toString('base64'), open = (v: string) => JSON.parse(zlib.gunzipSync(Buffer.from(v, 'base64')).toString('utf8')); const k = 'ppfx:private:list_login_geo';
    c.db.set(k, pack([{ id: '2', at: '2026-12-24' }, { id: '1', at: '2026-12-01' }])); c.limit(true); const a = start(); await expect(a.run(['GET', k])).rejects.toBeInstanceOf(NotKnownYet); expect(a.complete(k)).toBe(false);
    await a.run(['SET', k, pack([{ id: '3', at: '2026-12-27' }])]); expect(open(await a.run(['GET', k])).map((e: any) => e.id)).toEqual(['3']); expect(a.complete(k)).toBe(false);
    c.limit(false); const b = start(); expect(open(await b.run(['GET', k])).map((e: any) => e.id)).toEqual(['3', '2', '1']); expect(b.complete(k)).toBe(true); await b.mirror(); expect(open(c.db.get(k)).map((e: any) => e.id)).toEqual(['3', '2', '1']);
  });
  it('takes what customers send at the limit, and puts it together with the earlier entries once', async () => {
    const pack = (l: unknown) => zlib.gzipSync(Buffer.from(JSON.stringify(l), 'utf8')).toString('base64'), open = (v: string) => JSON.parse(zlib.gunzipSync(Buffer.from(v, 'base64')).toString('utf8')); const L = 'ppfx:private:list_';
    c.db.set(`${L}bot_reservations`, pack([{ id: 'R-1', createdAt: '2026-12-01T00:00:00Z', name: 'old' }])); c.db.set(`${L}payment_interest`, pack([{ id: 'p1', at: 5 }, { id: 'p0', at: 1 }]));
    c.db.set(`${L}hub_errors`, pack([{ key: 'x', count: 4, firstAt: '2026-12-01', lastAt: '2026-12-20' }, { key: 'y', count: 1, lastAt: '2026-12-26' }])); c.db.set(`${L}hub_usage`, pack([{ day: '2026-12-27', sections: { HOME: 5 } }, { day: '2026-12-26', sections: { HOME: 1 } }]));
    c.limit(true); const a = start(); await a.run(['SET', `${L}bot_reservations`, pack([{ id: 'R-2', createdAt: '2026-12-27T01:00:00Z', name: 'new' }])]); await a.run(['SET', `${L}payment_interest`, pack([{ id: 'p2', at: 9 }])]);
    await a.run(['SET', `${L}hub_errors`, pack([{ key: 'x', count: 2, firstAt: '2026-12-27', lastAt: '2026-12-27' }])]); await a.run(['SET', `${L}hub_usage`, pack([{ day: '2026-12-27', sections: { HOME: 2, NEWS: 1 } }])]); await expect(a.run(['SET', `${L}partner_program_sales`, 'x'])).rejects.toBeInstanceOf(NotKnownYet);
    for (const n of ['bot_reservations', 'hub_feedback', 'hub_errors', 'hub_usage', 'help_inbox', 'payment_interest', 'login_geo']) expect(takesNew(n)).toBe(true); for (const n of ['partner_program_sales', 'social_publish_cfg', 'security_warnings']) expect(takesNew(n)).toBe(false);
    c.limit(false); for (let i = 0; i < 2; i++) { const b = start(); await b.mirror(); const v = async (n: string) => open(await b.run(['GET', L + n])); // the second start must not count anything twice
      expect((await v('bot_reservations')).map((e: any) => e.name)).toEqual(['new', 'old']); expect((await v('payment_interest')).map((e: any) => e.id)).toEqual(['p2', 'p1', 'p0']); expect(await v('hub_errors')).toEqual([{ key: 'x', count: 6, firstAt: '2026-12-01', lastAt: '2026-12-27' }, { key: 'y', count: 1, lastAt: '2026-12-26' }]);
      expect(await v('hub_usage')).toEqual([{ day: '2026-12-27', sections: { HOME: 7, NEWS: 1 } }, { day: '2026-12-26', sections: { HOME: 1 } }]); expect(open(c.db.get(`${L}bot_reservations`))).toHaveLength(2); }
  });
  it('leaves a list alone that it cannot understand', async () => {
    const k = 'ppfx:private:list_help_inbox', one = zlib.gzipSync(Buffer.from('[{"id":"1","at":1}]')).toString('base64'); c.db.set(k, 'damaged'); c.limit(true); const a = start(); await a.run(['SET', k, one]); c.limit(false); const b = start(); await b.mirror(); await expect(b.run(['SET', k, one])).rejects.toThrow(); expect(c.db.get(k)).toBe('damaged'); expect(b.complete(k)).toBe(false);
  });
  it('fetches the small records once, so that the next closing is not noticed', async () => {
    c.db.set('ppfx:cc_state', '{"a":1}'); c.db.set('ppfx:wa:auth', new Map([['creds', 'c']])); const a = start(); expect(await a.fetchAll(['ppfx:cc_state', 'ppfx:none'], ['ppfx:wa:auth'])).toBe(3); expect(await a.fetchAll(['ppfx:cc_state', 'ppfx:none'], ['ppfx:wa:auth'])).toBe(0); expect(c.log).toHaveLength(3);
    c.limit(true); const b = start(); expect(await b.run(['GET', 'ppfx:cc_state'])).toBe('{"a":1}'); expect(await b.run(['HGET', 'ppfx:wa:auth', 'creds'])).toBe('c'); expect(await b.fetchAll(['ppfx:other'])).toBe(0); expect(b.complete('ppfx:none')).toBe(true); expect(await b.run(['GET', 'ppfx:none'])).toBeNull();
  });
  it('gives out what it counted itself while the rest is unknown', async () => {
    const k = 'ppfx:an:d:20261227:tabs'; c.db.set(k, new Map([['HOME', '40']])); c.limit(true); const a = start(); await a.run(['HINCRBY', k, 'HOME', 2]); await a.run(['HINCRBY', k, 'HOME', 1]); expect(a.part(k)).toEqual({ HOME: '3' }); expect(a.part('ppfx:an:d:20261201:tabs')).toEqual({}); c.limit(false); await start().mirror(); expect(c.db.get(k).get('HOME')).toBe('43');
  });
  it('leaves the member accounts and the login history alone', async () => {
    const a = start(); await a.run(['HGETALL', 'ppfx:users']); await a.run(['LPUSH', 'ppfx:logins', 'x']); expect(await a.run(['EVAL', 'account script', 1, 'ppfx:users', 'id', '', 'v'])).toBe('cloud:EVAL'); expect(c.log).toEqual(['HGETALL ppfx:users', 'LPUSH ppfx:logins', 'EVAL account script']); expect(fs.existsSync(path.join(dir, 'own-copy'))).toBe(false);
  });
  it('knows the real scripts of the WhatsApp sender', async () => {
    const wa = fs.readFileSync('server/whatsapp.ts', 'utf8'), prefs = fs.readFileSync('server/whatsappPreferences.ts', 'utf8'); const hold = /const HOLD_LEASE = `([\s\S]*?)`/.exec(wa)![1], release = /const RELEASE_LEASE = `([\s\S]*?)`/.exec(wa)![1], swap = /"(if \(redis\.call\('GET'[^"]+)"/.exec(prefs)![1];
    const a = start(); const lease = (who: string, mode: string) => a.run(['EVAL', hold, 1, 'ppfx:wa:owner', who, 90_000, mode]); expect(await lease('one', 'renew')).toBe(0); expect(await lease('one', 'acquire')).toBe(1); expect(await lease('two', 'acquire')).toBe(0); expect(await lease('one', 'renew')).toBe(1); expect(await a.run(['EVAL', release, 1, 'ppfx:wa:owner', 'two'])).toBe(0);
    t += 91_000; expect(await lease('two', 'acquire')).toBe(1); expect(await a.run(['EVAL', release, 1, 'ppfx:wa:owner', 'two'])).toBe(1); expect(await lease('one', 'acquire')).toBe(1); expect(c.log).toEqual([]);
    c.db.set('ppfx:wa:delivery:v1', 'A'); expect(await a.run(['EVAL', swap, 1, 'ppfx:wa:delivery:v1', 'X', 'B'])).toBe(0); expect(await a.run(['EVAL', swap, 1, 'ppfx:wa:delivery:v1', 'A', 'B'])).toBe(1); expect(await a.run(['GET', 'ppfx:wa:delivery:v1'])).toBe('B'); c.limit(true); await expect(start().run(['EVAL', swap, 1, 'ppfx:other', '', 'B'])).rejects.toBeInstanceOf(NotKnownYet);
  });
  it('an alert goes to a number only once, also after a restart, without a single request', async () => {
    const claim = async (s: ReturnType<typeof start>) => Number(await s.run(['SISMEMBER', 'ppfx:wa:sent:e1', '92'])) === 0 && await s.run(['SET', 'ppfx:wa:sent:e1:92:pending', 'i', 'NX', 'EX', 180]) === 'OK'; const a = start();
    expect(await claim(a)).toBe(true); expect(await claim(a)).toBe(false); await a.run(['SADD', 'ppfx:wa:sent:e1', '92']); await a.run(['EXPIRE', 'ppfx:wa:sent:e1', 259_200]); await a.run(['DEL', 'ppfx:wa:sent:e1:92:pending']); expect(await claim(a)).toBe(false); expect(await claim(start())).toBe(false); await a.mirror(); expect(c.log).toEqual([]);
    expect(await a.run(['SET', 'ppfx:wa:sent:e2:92:pending', 'i', 'NX', 'EX', 180])).toBe('OK'); t += 181_000; expect(await a.run(['SET', 'ppfx:wa:sent:e2:92:pending', 'i', 'NX', 'EX', 180])).toBe('OK');
  });
  it('a WhatsApp login made new during the outage replaces the old one as a whole', async () => {
    c.db.set('ppfx:wa:auth', new Map([['creds', 'old'], ['key-1', 'old']])); c.limit(true); const a = start(); await expect(a.run(['HEXISTS', 'ppfx:wa:auth', 'creds'])).rejects.toBeInstanceOf(NotKnownYet);
    await a.run(['DEL', 'ppfx:wa:auth']); expect(await a.run(['HGET', 'ppfx:wa:auth', 'creds'])).toBeNull(); await Promise.all(Array.from({ length: 300 }, (_, i) => a.run(['HSET', 'ppfx:wa:auth', `pre-${i}`, String(i)]))); await a.run(['HSET', 'ppfx:wa:auth', 'creds', 'new']); await a.run(['HDEL', 'ppfx:wa:auth', 'pre-0']); expect(await start().run(['HGET', 'ppfx:wa:auth', 'creds'])).toBe('new');
    c.limit(false); c.log.length = 0; const b = start(); expect(await b.mirror(false)).toBe(0); expect(await b.mirror()).toBe(1); expect(c.log.length).toBeLessThan(5); const now = c.db.get('ppfx:wa:auth'); expect(now.get('creds')).toBe('new'); expect(now.has('key-1')).toBe(false); expect(now.has('pre-0')).toBe(false); expect(now.size).toBe(300);
  });
  it('keeps changes that the cloud did not take, and a disk that does not take them is an error', async () => {
    const a = start(); await a.run(['GET', 'ppfx:cc']); await a.run(['SET', 'ppfx:cc', '1']); c.fail(true); await a.mirror(); expect(a.waiting()).toBe(1); c.fail(false); await a.mirror(); expect(c.db.get('ppfx:cc')).toBe('1');
    await a.run(['HSET', 'ppfx:push:subs', 'x', '1']); fs.unlinkSync(path.join(dir, 'own-copy', 'state')); expect(start().waiting()).toBe(1); // the list is found again from the records
    fs.rmSync(path.join(dir, 'own-copy'), { recursive: true }); fs.writeFileSync(path.join(dir, 'own-copy'), 'not a folder'); await expect(a.run(['SET', 'ppfx:cc', '2'])).rejects.toThrow();
  });
  it('counts visitors: new days here, older ones with the cloud', async () => {
    const a = start(); c.db.set('ppfx:an:d:20261226:uv', new Set(['v1', 'v2'])); await a.run(['PFADD', 'ppfx:an:d:20261227:uv', 'v2']); await a.run(['PFADD', 'ppfx:an:d:20261227:uv', 'v3']); expect(await a.run(['PFCOUNT', 'ppfx:an:d:20261227:uv', 'ppfx:an:d:20261226:uv'])).toBe(3); const n = c.log.length; for (let i = 0; i < 20; i++) await a.run(['PFCOUNT', 'ppfx:an:d:20261227:uv', 'ppfx:an:d:20261226:uv']); expect(c.log).toHaveLength(n);
    t += 86_400_000; c.limit(true); await a.run(['PFADD', 'ppfx:an:d:20261228:uv', 'v3']); await a.run(['PFADD', 'ppfx:an:d:20261228:uv', 'v4']); await a.run(['HINCRBY', 'ppfx:an:d:20261228:c', 'sessions', 1]); expect(await a.run(['PFCOUNT', 'ppfx:an:d:20261228:uv'])).toBe(2); expect(await a.run(['HGETALL', 'ppfx:an:d:20261228:c'])).toEqual(['sessions', '1']);
  });
  it('a busy day costs a few hundred requests instead of tens of thousands', async () => {
    const a = start(); c.db.set('ppfx:wa:delivery:v1', 's'); c.db.set('ppfx:sbt_indicator_grants', '{"ids":[]}'); let asked = 0; const ask = (x: (string | number)[]) => { asked++; return a.run(x); };
    for (let m = 0; m < 24 * 60; m += 5) { t += 5 * 60_000; for (let i = 0; i < 60; i++) await ask(['GET', 'ppfx:wa:delivery:v1']); for (let i = 0; i < 20; i++) { await ask(['GET', 'ppfx:sbt_indicator_grants']); await ask(['HINCRBY', `ppfx:an:d:${new Date(t).toISOString().slice(0, 10).replace(/-/g, '')}:tabs`, `T${i}`, 1]); } await a.mirror(m % 30 === 0); }
    expect(asked).toBeGreaterThan(28_000); expect(c.log.length).toBeLessThan(120);
  });
  it('writes nothing readable to the disk and cleans up old marks', async () => {
    const a = ownCopy({ cloud: c.run, paused: () => c.full, dir: () => dir, seal: (v) => Buffer.from(Buffer.from(JSON.stringify(v)).map((b) => b ^ 90)).toString("base64"), unseal: (x) => JSON.parse(Buffer.from(Buffer.from(x, 'base64').map((b) => b ^ 90)).toString()), now: () => t });
    await a.run(['SET', 'ppfx:private:list_x', 'hello-secret']); await a.run(['SADD', 'ppfx:wa:sent:e', '92']); const d = path.join(dir, 'own-copy'); for (const f of fs.readdirSync(d)) { expect(f).not.toMatch(/list|sent/); expect(fs.readFileSync(path.join(d, f), 'utf8')).not.toContain('hello-secret'); }
    const marks = () => fs.readdirSync(d).filter((f) => f.startsWith('x-')).length; expect(marks()).toBe(1); t = Date.now() + 16 * 86_400_000; a.tidy(); expect(marks()).toBe(0); expect(await a.run(['GET', 'ppfx:private:list_x'])).toBe('hello-secret');
  });
});
