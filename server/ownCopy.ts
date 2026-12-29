/**
 * THE SERVER'S OWN COPY of the small records that used to live only in the cloud store (settings, saved scripts, reservations, the
 * WhatsApp login, push subscriptions, visitor counters).
 *
 * The free cloud plan allows 500,000 requests a month. Asking it for every setting every few seconds used that up, and then all of
 * these features stopped. Here they are answered from the server's permanent disk; the cloud gets the changes in one go every few
 * minutes and stays the second copy.
 *
 * Two rules keep the data safe:
 *  1. A record whose content in the cloud has never been read is "unknown". While the cloud cannot be asked, reading it fails and
 *     writing it is refused, so an empty or half list never replaces the real one. Only additions that can be merged later are kept.
 *  2. Member accounts and the login history never pass through here. They keep their own protected path in durableStore.ts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

type Arg = string | number;
/** s = text, h = fields (also used for sets), u = visitors of a day (counted in the cloud with a HyperLogLog). */
interface Entry {
  k: string; t: 's' | 'h' | 'S' | 'u'; s: string | null; h: Record<string, string>;
  /** The whole content is known. Otherwise only what was added here since. */
  full: boolean;
  exp: number; dirty: boolean;
  /** Fields to send: 1 = set, 0 = removed. */
  ch: Record<string, 0 | 1>;
  /** Counted here while the cloud's number is unknown. */
  inc: Record<string, number>;
  /** The cloud's content has to be removed first. */
  reset: boolean;
  /** The end of its life as last told to the cloud. */
  told: number;
}
export interface OwnCopyDeps {
  cloud: (args: Arg[]) => Promise<any>; paused: () => boolean; dir: () => string;
  seal: (v: unknown) => string; unseal: (t: string) => any; now?: () => number;
}
/** The cloud cannot be asked now, and this server has never read this record. */
export class NotKnownYet extends Error { code = 'CLOUD_PAUSED'; constructor() { super('Saved in the cloud, which has reached its monthly limit. It is read again automatically.'); } }

const ACCOUNTS = /^ppfx:(?:users|logins)$/;
/** Needed only while this process runs: locks and marks. The WhatsApp log has its own journal on the disk. */
const MOMENT = /^ppfx:wa:(?:owner|want|log)$|:pending$/;
/** Can be made again or matters only for hours: kept on the disk, never sent to the cloud. */
const LOCAL = /^ppfx:(?:wa:sent:|push:sent$|shock:|quantedge:|sbt:levels|motivation_cache)/;
/**
 * Records that can be put together later without losing anything. While the cloud's part is unknown, what happens here is kept
 * and joined with it as soon as it can be read: access given to students one by one, and when, and from where, each member signed in.
 */
const parsed = (f: (cloud: any, here: any) => any) => (c: string, h: string) => JSON.stringify(f(JSON.parse(c), JSON.parse(h)));
const rows = (v: string): any[] => { const l = JSON.parse(zlib.gunzipSync(Buffer.from(v, 'base64')).toString('utf8')); if (!Array.isArray(l)) throw new Error('Not a list'); return l; };
const packed = (f: (cloud: any[], here: any[]) => any[], keep: number) => (c: string, h: string) => zlib.gzipSync(Buffer.from(JSON.stringify(f(rows(c), rows(h)).slice(0, keep)), 'utf8')).toString('base64');
const when = (e: any): number => { const t = e?.at ?? e?.createdAt ?? e?.lastAt ?? e?.day; return typeof t === 'number' ? t : Date.parse(t) || 0; };
/** Every entry once, the one from here where both have it, the newest first. */
const entries = (keep: number) => packed((c, h) => [...new Map([...c, ...h].map((e) => [e.id, e])).values()].sort((a, b) => when(b) - when(a)), keep);
/** Entries that count: the same key in both is one entry with both counts. */
const tallies = (key: string, add: (c: any, h: any) => any, keep: number) => packed((c, h) => { const all = new Map(c.map((e) => [e[key], e])); for (const e of h) all.set(e[key], all.has(e[key]) ? add(all.get(e[key]), e) : e); return [...all.values()].sort((a, b) => when(b) - when(a)); }, keep);
const sums = (a: Record<string, number> = {}, b: Record<string, number> = {}) => { const o = { ...a }; for (const [k, n] of Object.entries(b)) o[k] = (Number(o[k]) || 0) + (Number(n) || 0); return o; };
const LIST = 'ppfx:private:list_';
const JOIN: Record<string, (cloud: string, here: string) => string> = {
  'ppfx:sbt_indicator_grants': parsed((c, h) => ({ ...c, ids: [...new Set([...(c?.ids ?? []), ...(h?.ids ?? [])])] })),
  'ppfx:last_logins': parsed((c, h) => { const all: Record<string, any> = { ...c }; for (const [id, x] of Object.entries<any>(h ?? {})) { const o = c?.[id]; all[id] = { ...o, ...x, ...(o ? { count: (Number(o.count) || 0) + (Number(x?.count) || 0) } : {}) }; } return all; }),
  [`${LIST}login_geo`]: entries(3000), // where each sign-in came from (Login Security)
  [`${LIST}bot_reservations`]: entries(2000), [`${LIST}hub_feedback`]: entries(1000), [`${LIST}help_inbox`]: entries(500), [`${LIST}payment_interest`]: entries(400), // what customers send
  [`${LIST}hub_errors`]: tallies('key', (c, h) => ({ ...c, ...h, count: (Number(c.count) || 1) + (Number(h.count) || 1), firstAt: c.firstAt || h.firstAt }), 300),
  [`${LIST}hub_usage`]: tallies('day', (c, h) => ({ ...c, sections: sums(c.sections, h.sections) }), 60),
};
/** New entries of this list are taken even while the earlier ones cannot be read. */
export const takesNew = (list: string) => `${LIST}${list}` in JOIN;
const COUNTERS = /^ppfx:an:d:(\d{8}):/;
const DAY = 86_400_000, MEMORY = 12_000_000;
const size = (e: Entry) => 200 + (e.s?.length ?? 0) + (e.t === 's' ? 0 : Object.keys(e.h).length * 60);

export function ownCopy(d: OwnCopyDeps) {
  const now = d.now ?? Date.now; const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  const folder = () => { const p = path.join(d.dir(), 'own-copy'); if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true, mode: 0o700 }); return p; };
  const fileOf = (k: string) => path.join(folder(), (LOCAL.test(k) ? 'x-' : 'r-') + crypto.createHash('sha256').update(k).digest('hex').slice(0, 40));
  const put = (file: string, v: unknown) => { const t = `${file}.${crypto.randomUUID()}.tmp`; fs.writeFileSync(t, d.seal(v), { mode: 0o600, flag: 'wx' }); fs.renameSync(t, file); };
  const take = (file: string) => { try { return d.unseal(fs.readFileSync(file, 'utf8')); } catch (e: any) { if (e?.code !== 'ENOENT') try { fs.renameSync(file, `${file}.damaged`); } catch { /* read again from the cloud */ } return null; } };

  // ── what this server remembers about itself: since when it keeps its own copy, and what still has to go to the cloud
  let state: { born: string; waiting: Set<string> } | null = null;
  const own = () => {
    if (state) return state; const s = take(path.join(folder(), 'state')); state = { born: String(s?.born || dayOf(now())), waiting: new Set(Array.isArray(s?.waiting) ? s.waiting : []) };
    if (!s) { for (const f of fs.readdirSync(folder())) if (/^r-[0-9a-f]+$/.test(f)) { const e = take(path.join(folder(), f)); if (e?.dirty) state.waiting.add(String(e.k)); } keepState(); } // first start, or the list was lost
    return state;
  };
  const keepState = () => put(path.join(folder(), 'state'), { born: state!.born, waiting: [...state!.waiting] });

  // ── memory and disk
  const memory = new Map<string, Entry>(); const sizes = new Map<string, number>(); let held = 0; const moment = new Map<string, { v: string; exp: number }>();
  const writes = new Map<string, { e: Entry; done: Array<(err?: unknown) => void> }>(); let planned = false;
  const hold = (e: Entry) => {
    const n = size(e); held += n - (sizes.get(e.k) ?? 0); memory.delete(e.k); memory.set(e.k, e); sizes.set(e.k, n);
    for (const k of memory.keys()) { if (held <= MEMORY) break; if (k === e.k || writes.has(k)) continue; held -= sizes.get(k) ?? 0; memory.delete(k); sizes.delete(k); }
  };
  const load = (k: string): Entry | null => {
    let e = memory.get(k) ?? writes.get(k)?.e ?? null; if (!e) { const v = take(fileOf(k)); if (v?.k === k) e = v as Entry; } if (!e) return null;
    if (e.exp && e.exp <= now() && !e.dirty) { e = { ...blank(k, e.t), full: e.full }; }
    hold(e); return e;
  };
  /** All changes of one moment are written together; the caller goes on when they are safely on the disk. */
  const keep = (e: Entry) => new Promise<void>((ok, bad) => {
    hold(e); const w = writes.get(e.k) ?? { e, done: [] }; w.e = e; w.done.push((err) => (err ? bad(err) : ok())); writes.set(e.k, w); if (planned) return; planned = true;
    setImmediate(() => {
      planned = false; const all = [...writes]; writes.clear(); let marks = false;
      for (const [k, x] of all) { let err: unknown; try { put(fileOf(k), x.e); if (x.e.dirty !== own().waiting.has(k)) { x.e.dirty ? own().waiting.add(k) : own().waiting.delete(k); marks = true; } } catch (e) { err = e; } x.done.forEach((f) => f(err)); }
      if (marks) try { keepState(); } catch { /* the marks are inside the records too */ }
    });
  });
  const blank = (k: string, t: Entry['t']): Entry => ({ k, t, s: null, h: {}, full: false, exp: 0, dirty: false, ch: {}, inc: {}, reset: false, told: 0 });
  /** A record of this name cannot exist in the cloud: it is kept only here, or belongs to a day that began after this copy did. */
  const newHere = (k: string) => { const day = COUNTERS.exec(k)?.[1]; return LOCAL.test(k) || (!!day && day > own().born); };

  // one after the other for each record
  const lines = new Map<string, Promise<unknown>>();
  const line = <T>(k: string, fn: () => Promise<T>): Promise<T> => { const p = (lines.get(k) ?? Promise.resolve()).then(fn, fn); const q = p.catch(() => undefined).then(() => { if (lines.get(k) === q) lines.delete(k); }); lines.set(k, q); return p; };

  /** The record, read from the cloud once if necessary. Null while it is unknown and the cloud cannot be asked. */
  async function known(k: string, t: Entry['t']): Promise<{ e: Entry; first: boolean } | null> {
    const have = load(k); if (have?.full) return { e: have, first: false };
    if (newHere(k)) return { e: { ...blank(k, t), full: true }, first: false };
    if (d.paused()) return null;
    let raw: any; try { raw = await d.cloud(t === 's' ? ['GET', k] : t === 'h' ? ['HGETALL', k] : ['SMEMBERS', k]); } catch (e) { if (d.paused()) return null; throw e; } const e = have ?? blank(k, t); const more = !!have && (have.s !== null || !!Object.keys(have.ch).length || !!Object.keys(have.inc).length);
    if (t === 's') {
      const c = raw === null || raw === undefined ? null : String(raw);
      if (e.s === null || !JOIN[k]) e.s = c; else if (c !== null) e.s = JOIN[k](c, e.s);
    } else {
      const h: Record<string, string> = {}; if (t === 'S') for (const m of raw || []) h[String(m)] = '1'; else if (Array.isArray(raw)) for (let i = 0; i + 1 < raw.length; i += 2) h[String(raw[i])] = String(raw[i + 1]); else if (raw && typeof raw === 'object') for (const [f, v] of Object.entries(raw)) h[f] = String(v);
      for (const [f, x] of Object.entries(e.ch)) if (x) h[f] = e.h[f]; else delete h[f];
      for (const [f, n] of Object.entries(e.inc)) { h[f] = String((Number(h[f]) || 0) + n); e.ch[f] = 1; }
      e.h = h; e.inc = {}; if (COUNTERS.test(k)) e.exp ||= now() + 40 * DAY;
    }
    e.full = true; e.dirty = more; if (e.s !== null || t !== 's' || more) await keep(e); else hold(e); return { e, first: true };
  }
  const change = (e: Entry) => { if (!LOCAL.test(e.k)) e.dirty = true; return keep(e); };
  const need = async (k: string, t: Entry['t']) => { const r = await known(k, t); if (!r) throw new NotKnownYet(); return r; };
  const ttl = (a: string[], from: number) => { for (let i = from; i < a.length; i++) { if (/^EX$/i.test(a[i])) return now() + Number(a[i + 1]) * 1000; if (/^PX$/i.test(a[i])) return now() + Number(a[i + 1]); } return 0; };

  // ── locks: only for this process, it is the only one that sends
  const lock = (k: string) => { const m = moment.get(k); if (m && m.exp && m.exp <= now()) { moment.delete(k); return null; } return m?.v ?? null; };
  function inMemory(op: string, k: string, a: string[]): any {
    if (op === 'GET') return lock(k); if (op === 'DEL') return moment.delete(k) ? 1 : 0;
    if (op === 'SET') { if (a.some((x) => /^NX$/i.test(x)) && lock(k) !== null) return null; if (moment.size > 6000) for (const x of moment.keys()) lock(x); moment.set(k, { v: a[0], exp: ttl(a, 1) }); return 'OK'; }
    return op === 'LRANGE' ? [] : 1;
  }

  async function scripted(script: string, k: string, a: string[], raw: Arg[]): Promise<any> {
    if (MOMENT.test(k)) {
      const [who, ms, mode] = a; const owner = lock(k);
      if (/'acquire'/.test(script)) { if (owner !== who && !(owner === null && mode === 'acquire')) return 0; moment.set(k, { v: who, exp: now() + Number(ms) }); return 1; }
      if (/'DEL'/.test(script)) { if (owner !== who) return 0; moment.delete(k); return 1; }
    }
    // "replace only if nobody changed it": used for the WhatsApp delivery settings
    if (/or ''\) ~= ARGV\[1\]/.test(script) && a.length === 2) return line(k, async () => { const { e } = await need(k, 's'); if ((e.s ?? '') !== a[0]) return 0; e.s = a[1]; await change(e); return 1; });
    return d.cloud(raw);
  }

  async function run(raw: Arg[]): Promise<any> {
    const [op0, k, ...a] = raw.map(String); const op = op0.toUpperCase();
    if (!k || ACCOUNTS.test(k) || (op !== 'EVAL' && op !== 'PFCOUNT' && !k.startsWith('ppfx:'))) return d.cloud(raw);
    if (op === 'EVAL') return scripted(k, String(a[1]), a.slice(2), raw);
    if (op === 'PFCOUNT') return visitors([k, ...a]);
    if (MOMENT.test(k)) return inMemory(op, k, a);
    return line(k, async () => {
      switch (op) {
        case 'GET': { const r = await known(k, 's'); if (r) return r.e.s; const e = load(k); if (JOIN[k] && e?.s) return e.s; throw new NotKnownYet(); }
        case 'SET': {
          const nx = a.some((x) => /^NX$/i.test(x)); let r = await known(k, 's');
          if (!r) { if (!JOIN[k]) throw new NotKnownYet(); r = { e: load(k) ?? blank(k, 's'), first: false }; }
          if (nx && r.e.s !== null) return null;
          if (r.first && !nx && r.e.s !== null && r.e.s !== a[0]) throw new Error('This record was read from the cloud just now. Please save again.'); // it was changed without having been read
          r.e.s = a[0]; r.e.exp = ttl(a, 1); await change(r.e); return 'OK';
        }
        case 'DEL': { const t = load(k)?.t ?? (k === 'ppfx:wa:auth' ? 'h' : 's'); await change({ ...blank(k, t), full: true, reset: true }); return 1; }
        case 'EXPIRE': { const e = load(k); if (!e) return 0; const at = now() + Number(a[0]) * 1000; if (at - e.exp > DAY / 2) { e.exp = at; await keep(e); } return 1; }
        case 'HGET': case 'HEXISTS': { const f = a[0]; const r = await known(k, 'h'); const e = r?.e ?? load(k); if (!r && !(e && f in e.ch)) throw new NotKnownYet(); const v = e!.h[f] ?? null; return op === 'HGET' ? v : v === null ? 0 : 1; }
        case 'HGETALL': { const { e } = await need(k, 'h'); return Object.entries(e.h).flat(); }
        case 'HSET': case 'HDEL': case 'SADD': {
          const e = (await known(k, op === 'SADD' ? 'S' : 'h'))?.e ?? load(k) ?? blank(k, op === 'SADD' ? 'S' : 'h'); let n = 0;
          if (op === 'HDEL') for (const f of a) { if (f in e.h) n++; delete e.h[f]; e.ch[f] = 0; }
          else for (let i = 0; i < a.length; i += op === 'SADD' ? 1 : 2) { const f = a[i]; if (!(f in e.h)) n++; e.h[f] = op === 'SADD' ? '1' : String(a[i + 1] ?? ''); e.ch[f] = 1; }
          if (LOCAL.test(k)) e.ch = {}; await change(e); return n;
        }
        case 'HINCRBY': {
          const f = a[0], by = Number(a[1]) || 0; const r = await known(k, 'h'); const e = r?.e ?? load(k) ?? blank(k, 'h');
          if (r) { e.h[f] = String((Number(e.h[f]) || 0) + by); e.ch[f] = 1; } else e.inc[f] = (e.inc[f] || 0) + by; await change(e); return r ? Number(e.h[f]) : e.inc[f];
        }
        case 'SISMEMBER': { const { e } = await need(k, 'S'); return a[0] in e.h ? 1 : 0; }
        case 'SMEMBERS': { const { e } = await need(k, 'S'); return Object.keys(e.h); }
        case 'PFADD': { const e = load(k) ?? { ...blank(k, 'u'), full: newHere(k), exp: now() + 40 * DAY }; const fresh = a.filter((v) => !(v in e.h)); if (!fresh.length) return 0; for (const v of fresh) { e.h[v] = '1'; e.ch[v] = 1; } await change(e); return 1; }
        default: return d.cloud(raw);
      }
    });
  }

  /** Different visitors over several days. Days before this copy existed can only be counted in the cloud. */
  const counted = new Map<string, { at: number; n: number }>();
  async function visitors(keys: string[]): Promise<number> {
    const all = keys.map((k) => load(k)); if (keys.every((k, i) => all[i]?.full || newHere(k))) return new Set(all.flatMap((e) => Object.keys(e?.h ?? {}))).size;
    const id = keys.join('|'); const hit = counted.get(id); if (hit && now() - hit.at < 10 * 60_000) return hit.n; if (d.paused()) throw new NotKnownYet();
    for (const k of keys) if (load(k)?.dirty) await send(k);
    const n = Number(await d.cloud(['PFCOUNT', ...keys])) || 0; if (counted.size > 40) counted.clear(); counted.set(id, { at: now(), n }); return n;
  }

  // ── the second copy in the cloud
  const send = (k: string) => line(k, async () => {
    let e = load(k); if (!e?.dirty) { if (own().waiting.delete(k)) keepState(); return; }
    if (e.t !== 'u' && !e.full) { const r = await known(k, e.t); if (!r) return; e = r.e; if (!e.dirty) return; }
    const was = { ch: e.ch, reset: e.reset, s: e.s }; const fields = Object.entries(was.reset && e.t !== 's' ? Object.fromEntries(Object.keys(e.h).map((f) => [f, 1])) : e.ch); const set = fields.filter(([f, x]) => x && f in e!.h).map(([f]) => f), gone = fields.filter(([, x]) => !x).map(([f]) => f);
    if (e.t === 's') { if (e.s === null) await d.cloud(['DEL', k]); else if (!e.exp || e.exp > now()) await d.cloud(['SET', k, e.s, ...(e.exp ? ['PX', Math.max(1000, e.exp - now())] : [])]); }
    else {
      if (was.reset) await d.cloud(['DEL', k]);
      for (let i = 0; i < set.length; i += 200) { const part = set.slice(i, i + 200); await d.cloud(e.t === 'h' ? ['HSET', k, ...part.flatMap((f) => [f, e!.h[f]])] : [e.t === 'S' ? 'SADD' : 'PFADD', k, ...part]); }
      if (gone.length && !was.reset) await d.cloud([e.t === 'S' ? 'SREM' : 'HDEL', k, ...gone]);
      if (e.exp > now() && (was.reset || Math.abs(e.exp - e.told) > DAY)) { await d.cloud(['EXPIRE', k, Math.ceil((e.exp - now()) / 1000)]); e.told = e.exp; }
    }
    e.ch = {}; e.reset = false; e.dirty = false; await keep(e); // nothing else touched this record meanwhile: the line is held
  });
  let busy = false;
  /** Sends what has changed. Counters and the WhatsApp keys change all the time and go along only with `all`. */
  async function mirror(all = true): Promise<number> {
    if (busy || d.paused()) return 0; busy = true; let n = 0;
    try { for (const k of [...own().waiting]) { if (d.paused()) break; if (!all && (COUNTERS.test(k) || k === 'ppfx:wa:auth')) continue; try { await send(k); n++; } catch { if (d.paused()) break; } } } finally { busy = false; } return n;
  }
  /** Removes marks and results nobody needs any more. */
  function tidy(): void { try { for (const f of fs.readdirSync(folder())) { const p = path.join(folder(), f); if ((f.startsWith('x-') && now() - fs.statSync(p).mtimeMs > 15 * DAY) || (/\.tmp$/.test(f) && now() - fs.statSync(p).mtimeMs > DAY)) fs.unlinkSync(p); } } catch { /* next time */ } }
  /** Reads records once so that they are here before anybody needs them, above all before the cloud closes again. */
  async function fetchAll(texts: string[], tables: string[] = []): Promise<number> {
    let n = 0; for (const [k, t] of [...texts.map((k) => [k, 's'] as const), ...tables.map((k) => [k, 'h'] as const)]) { if (d.paused()) break; if (load(k)?.full) continue; try { if (await line(k, async () => { const r = await known(k, t); if (r?.e.s === null && t === 's') await keep(r.e); return r; })) n++; } catch { /* read when it is needed */ } } return n; // that there is none is worth knowing too
  }
  /** What this server alone has counted for a record, also while the rest of it is unknown. */
  const part = (k: string): Record<string, string> => { const e = load(k); const o: Record<string, string> = { ...e?.h }; for (const [f, n] of Object.entries(e?.inc ?? {})) o[f] = String((Number(o[f]) || 0) + n); return o; };
  /** False while the cloud's part of this record has never been read: what is here is then only what happened since. */
  const complete = (k: string) => !!load(k)?.full || newHere(k);
  return { run, mirror, tidy, complete, fetchAll, part, waiting: () => own().waiting.size };
}
