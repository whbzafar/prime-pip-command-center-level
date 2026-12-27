/**
 * DURABLE ACCOUNT STORE (Upstash Redis over HTTPS — no extra packages).
 *
 * Vercel's file system is temporary and per-instance, so accounts written to users.json alone are
 * lost on the next cold start or deploy. When a Redis database is connected (Vercel → Storage →
 * Upstash for Redis, which adds KV_REST_API_URL / KV_REST_API_TOKEN automatically), every user
 * record is mirrored into a Redis hash and every login is appended to a log.
 *
 * Users are stored one field per user (HSET ppfx:users <id> <json>), and only changed users are
 * written, so two servers registering different people at the same time never overwrite each other.
 */
const URL_ = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const durableEnabled = Boolean(URL_ && TOKEN);

// ── Sealed fallback ─────────────────────────────────────────────────────────────────────────────
// Without a Redis database the accounts used to live only on the server's temporary disk, so every
// restart forgot new sign-ups, password resets, suspensions and edits. When a server secret exists,
// the account list is instead kept ENCRYPTED (AES-256-GCM) in the app's shared bucket: the bucket is
// public, but the content is unreadable without the secret, and anything that fails to decrypt is
// ignored. Redis, when connected, is still preferred.
import crypto from 'crypto';
import zlib from 'zlib';
const SEAL_SECRET = process.env.PRIMEPIPFX_SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.PPFX_STRATEGY_KEY || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const SEAL_PREFIX = (process.env.PPFX_SEALED_PREFIX || 'ppfx_sealed_users').replace(/[^a-z0-9_]/gi, '');
export const sealedEnabled = !durableEnabled && SEAL_SECRET.length >= 16;
const sealKey = () => crypto.createHash('sha256').update(`ppfx-users-v1:${SEAL_SECRET}`).digest();
const CHUNK = 9000;
const seal = (value: unknown): string => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', sealKey(), iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(value), 'utf8'))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
};
const unseal = (text: string): any => {
  const raw = Buffer.from(text, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', sealKey(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(raw.subarray(28)), d.final()])).toString('utf8'));
};
const kvUrl = () => (process.env.PPFX_SHARED_KV_URL || 'https://kvdb.io/2ST3F4wjgBy2qEaTquQPuU').replace(/\/$/, '');
/** null = could not read (network / tampered); [] = nothing stored yet. */
// Last version read / written per key: an unchanged version needs only the small "meta" request.
const sealedSeen = new Map<string, { v: string; n: number; data: any[] }>();
async function sealedRead(prefix = SEAL_PREFIX): Promise<any[] | null> {
  try {
    const m = await fetch(`${kvUrl()}/${prefix}_meta`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (m.status === 404) return [];
    if (!m.ok) return null;
    const meta = JSON.parse(await m.text());
    const seen = sealedSeen.get(prefix);
    if (seen && seen.v === meta.v) return seen.data.map((u) => ({ ...u }));
    const parts = await Promise.all(Array.from({ length: Number(meta.n) || 0 }, (_, i) =>
      fetch(`${kvUrl()}/${prefix}_${meta.v}_${i}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) }).then((r) => { if (!r.ok) throw new Error(`part ${i}: ${r.status}`); return r.text(); })));
    const users = unseal(parts.join(''));
    if (!Array.isArray(users)) return null;
    sealedSeen.set(prefix, { v: String(meta.v), n: Number(meta.n) || 0, data: users });
    return users.map((u) => ({ ...u }));
  } catch (e: any) { lastError = `sealed read: ${e?.message || e}`; return null; }
}
async function sealedWrite(users: any[], prefix = SEAL_PREFIX) {
  const text = seal(users);
  const v = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  const n = Math.ceil(text.length / CHUNK);
  const put = (k: string, body: string) => fetch(`${kvUrl()}/${k}`, { method: 'PUT', body, signal: AbortSignal.timeout(6000) }).then((r) => { if (!r.ok) throw new Error(`write ${k}: ${r.status}`); });
  await Promise.all(Array.from({ length: n }, (_, i) => put(`${prefix}_${v}_${i}`, text.slice(i * CHUNK, (i + 1) * CHUNK))));
  const old = sealedSeen.get(prefix); // the version this write replaces (just read before writing)
  await put(`${prefix}_meta`, JSON.stringify({ v, n, at: Date.now() }));
  sealedSeen.set(prefix, { v, n, data: users.map((u) => ({ ...u })) });
  if (old?.v && old.v !== v) for (let i = 0; i < old.n; i++) void fetch(`${kvUrl()}/${prefix}_${old.v}_${i}`, { method: 'DELETE' }).catch(() => {});
}
const stamp = (u: any) => Date.parse(u?.updatedAt || u?.createdAt || '') || 0;
/** Per user, the more recently changed copy wins; on a tie the `prefer` side wins. */
function mergeUsers(prefer: any[], other: any[]): any[] {
  const out = new Map<string, any>();
  for (const u of other) if (u?.id) out.set(u.id, u);
  for (const u of prefer) { if (!u?.id) continue; const o = out.get(u.id); if (!o || stamp(u) >= stamp(o)) out.set(u.id, u); }
  return [...out.values()];
}
let sealedSnapshot = '';
let sealedIds = new Set<string>(); // ids known to be in the bucket at the last sync
let sealedQueue: Promise<unknown> = Promise.resolve();

const USERS_KEY = 'ppfx:users';
const LOGINS_KEY = 'ppfx:logins';

import fs from 'node:fs';
import path from 'node:path';
import { getDataDir } from './dataPath.js';
import { ownCopy, takesNew } from './ownCopy.js';

// The Docker deployment mounts a separate data volume. Never assume a
// temporary/serverless filesystem will survive a restart.
export const mountedData = (() => {
  try {
    return !process.env.VERCEL && fs.existsSync('/proc/self/mountinfo') &&
      fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>line.split(' ')[4]?.replaceAll('\\040',' ')===path.join(process.cwd(),'data'));
  } catch { return false; }
})();
let pauseUntil=0;
let storageFault=false;
let conflicts=0;
const quotaMessage='Redis monthly quota reached. Automatic retry is scheduled.';
const digest=(value:string|undefined)=>value===undefined?'absent':crypto.createHash('sha256').update(value).digest('hex');
const dirty=new Map<string,string>();
const privatePath=(name:string)=>path.join(getDataDir(),'.account-sync-'+name);
function checkpoint(name:string,value:unknown){
  if(!mountedData)return;
  const file=privatePath(name);
  const temp=file+'.'+crypto.randomUUID();
  fs.writeFileSync(temp,seal(value),{mode:0o600,flag:'wx'});
  fs.renameSync(temp,file);
}
function restore(name:string,fallback:any){
  if(!mountedData)return fallback;
  try{return unseal(fs.readFileSync(privatePath(name),'utf8'))}
  catch(e:any){if(e.code!=='ENOENT')storageFault=true;return fallback}
}
/** A small encrypted file of this server alone. It never goes to the cloud, and one that cannot be read never holds up the accounts. */
export const ownFile=(name:string)=>({
  read():unknown{if(!mountedData)return null;try{return unseal(fs.readFileSync(privatePath(name),'utf8'))}catch{return null}},
  write(value:unknown){try{checkpoint(name,value)}catch{/* tried again with the next entry */}},
});
let initialized=false;
let localLog:any[]=[];
let known=new Map<string,string>();
let applying=false;
let writing:Promise<void>|null=null;
function records(users:any[]){
  const m=new Map<string,string>();
  for(const u of users)if(u?.id)m.set(String(u.id),JSON.stringify(u));
  return m;
}
function initialize(local:any[]){
  if(initialized)return;
  initialized=true;
  known=records(local);
  if(!mountedData)return;
  try{
    const journal=restore('pending',[]);
    for(const [id,hash,expected] of journal){
      if(digest(known.get(id))!==expected)throw Error('Unverified pending change');
      dirty.set(id,hash);
    }
    localLog=restore('logins',[]);
    if(!Array.isArray(localLog))throw Error();
    if(!local.length&&fs.existsSync(privatePath('original')))throw Error('Missing local accounts');
    if(local.length&&!fs.existsSync(privatePath('original')))checkpoint('original',local);
    verifyBackup();
  }catch{storageFault=true}
}
let verifiedAt=0
let verifiedDigest=''
let backupError=false
function verifyBackup(){
  if(!mountedData||storageFault||!dirty.size||SEAL_SECRET.length<16)return
  try{
    const value={rows:[...known],changes:[...dirty]}
    const serialized=JSON.stringify(value)
    const hash=digest(serialized)
    if(verifiedDigest===hash)return
    const at=Date.now()
    checkpoint('recovery',{at,...value})
    const checked=unseal(fs.readFileSync(privatePath('recovery'),'utf8'))
    if(checked.at!==at||JSON.stringify({rows:checked.rows,changes:checked.changes})!==serialized)throw Error()
    verifiedAt=at
    verifiedDigest=hash
    backupError=false
  }catch{verifiedAt=0;verifiedDigest='';backupError=true}
}

let recoveryTimer:ReturnType<typeof setInterval>|undefined
function scheduleRecovery(read:()=>any[],write:(u:any[])=>void){
  if(!mountedData||recoveryTimer)return
  recoveryTimer=setInterval(()=>{
    if(storageFault||!dirty.size||hydrating||writing||Date.now()<pauseUntil)return
    if(backupError)verifyBackup()
    void hydrateUsers(read,write,0).catch(()=>{lastError='Account refresh unavailable. Retrying automatically.'})
  },60000)
  recoveryTimer.unref()
}
function saveJournal(){
  if(storageFault)return;
  try{checkpoint('pending',[...dirty].map(([id,hash])=>[id,hash,digest(known.get(id))]))}catch{storageFault=true}
}
function changed(next:Map<string,string>){
  for(const id of new Set([...known.keys(),...next.keys()])){
    if(known.get(id)!==next.get(id)&&!dirty.has(id))dirty.set(id,digest(known.get(id)));
  }
  known=next;
  saveJournal();
  verifyBackup();
}
// Require the exact remote pre-image before replacing any field. A timeout
// after commit is safe: the next read recognizes the saved value.
const compareWrite=`
for i=1,#ARGV,3 do
  local cur=redis.call('HGET',KEYS[1],ARGV[i]) or ''
  if cur~=ARGV[i+1] then return 0 end
end
for i=1,#ARGV,3 do
  if ARGV[i+2]=='' then redis.call('HDEL',KEYS[1],ARGV[i])
  else redis.call('HSET',KEYS[1],ARGV[i],ARGV[i+2]) end
end
return 1`;
/**
 * True when this server's record is certainly the later one of the two: the members sign in and change their passwords here, and the
 * cloud's copy is older in every respect. Changes from before the journal existed would otherwise wait for a review for ever.
 * Anything unclear (no times, or the cloud is later in any point) stays a conflict and is left alone.
 */
export function isLater(here:string|undefined,cloud:string|undefined):boolean{
  if(!mountedData||here===undefined)return false;
  if(cloud===undefined)return true;
  try{
    const a=JSON.parse(here),b=JSON.parse(cloud);
    const at=(x:any,k:string)=>x[k]?Date.parse(x[k]):0;
    const changed=[at(a,'updatedAt'),at(b,'updatedAt')],login=[at(a,'lastLoginAt'),at(b,'lastLoginAt')];
    if(a.id!==b.id||!changed[0]||!changed[1]||[...changed,...login].some(t=>!Number.isFinite(t)))return false;
    if(changed[0]<changed[1]||login[0]<login[1]||(Number(a.loginCount)||0)<(Number(b.loginCount)||0))return false;
    return changed[0]>changed[1]||(a.passwordHash===b.passwordHash&&a.salt===b.salt);
  }catch{return false}
}
function sendChanges(){
  if(writing||!lastHydrate||storageFault||pauseUntil>Date.now()||!dirty.size)return;
  const task=(async()=>{
    try{
      while(dirty.size){
        const batch=new Map<string,string|undefined>();
        const args:string[]=[];
        const older:string[]=[];
        conflicts=0;
        for(const [id,base] of dirty){
          const old=snapshot.get(id), value=known.get(id);
          if(old===value){dirty.delete(id);continue}
          if(digest(old)!==base){
            if(!isLater(value,old)){conflicts++;continue}
            if(old)older.push(old);
          }
          batch.set(id,value);
          args.push(id,old||'',value||'');
        }
        if(!batch.size){saveJournal();break}
        // What is replaced in the cloud is kept here, encrypted, before it goes.
        if(older.length)checkpoint('replaced',[...restore('replaced',[]),...older.map(row=>({at:Date.now(),row}))].slice(-300));
        if(await cmd(['EVAL',compareWrite,1,USERS_KEY,...args])!==1)throw Error('Account changed during sync');
        for(const [id,value] of batch){
          if(value===undefined)snapshot.delete(id);else snapshot.set(id,value);
          if(known.get(id)===value)dirty.delete(id);else dirty.set(id,digest(value));
        }
        saveJournal();
        verifyBackup();
      }
    }catch{lastError='Account sync pending. Retrying automatically.';lastHydrate=0}
  })();
  writing=task;pending.add(task);
  void task.finally(()=>{pending.delete(task);writing=null});
}

async function cmd(args: (string | number)[]): Promise<any> {
  if(Date.now()<pauseUntil)throw Error(quotaMessage);
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args.map(String)),
    signal: AbortSignal.timeout(6000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (/max requests limit exceeded/i.test(String(j?.error))){pauseUntil=Date.now()+15*60_000;throw Error(quotaMessage)}
  if (!r.ok || j.error || !Object.hasOwn(j,'result')) throw new Error(`redis ${args[0]}: ${j.error || r.status}`);
  if(pauseUntil){pauseUntil=0;for(const f of backAgain)try{f()}catch{/* the others still run */}}
  return j.result;
}
const backAgain=new Set<()=>void>();
/** Calls `f` when the cloud store answers again after it had reached its limit. */
export const onCloudBack=(f:()=>void)=>{backAgain.add(f)};

// Everything except the member accounts and the login history: answered from this server's own disk when it
// has a permanent one, with the cloud as second copy (see ownCopy.ts). Other hosts ask the cloud as before.
const copy = durableEnabled && mountedData ? ownCopy({ cloud: cmd, paused: () => pauseUntil > Date.now(), dir: getDataDir, seal, unseal }) : null;
let copyTimer: ReturnType<typeof setInterval> | undefined; let copyRound = 0;
function store(args: (string | number)[]): Promise<any> {
  if (!copy) return cmd(args);
  copyTimer ??= (copy.tidy(), setInterval(() => { copyRound++; void copy.mirror(copyRound % 6 === 0); if (copyRound % 288 === 0) copy.tidy(); }, 5 * 60_000)); copyTimer.unref?.();
  return copy.run(args);
}

let snapshot = new Map<string, string>(); // id -> json last known to be in Redis
let lastHydrate = 0;
let hydrating: Promise<void> | null = null;
const pending = new Set<Promise<unknown>>();
let lastError = '';
export const durableStatus = () => ({ enabled: durableEnabled || sealedEnabled, mode: durableEnabled ? 'redis' : sealedEnabled ? 'sealed' : 'temporary', lastError: storageFault?'Local backup needs attention. Remote account writes paused.':conflicts?'Conflicting account changes preserved for review.':pauseUntil>Date.now()?quotaMessage:lastError, lastHydrate, mountedData, verifiedAt:dirty.size&&!storageFault?verifiedAt:0, backupError, pendingAccounts:dirty.size, retryAt:pauseUntil>Date.now()?pauseUntil:0 });

/** Pull every user from Redis and merge into the local store (Redis wins for users it has). */
export async function hydrateUsers(read: () => any[], write: (u: any[]) => void, maxAgeMs = 4000) {
  if (sealedEnabled) {
    if (Date.now() - lastHydrate < maxAgeMs) return;
    if (hydrating) return hydrating;
    hydrating = (async () => {
      try {
        const remote = await sealedRead();
        if (remote) {
          // An account this server knew was in the bucket and is no longer there was deleted elsewhere.
          const there = new Set(remote.map((u) => String(u.id)));
          const local = read().filter((u) => !sealedIds.has(String(u?.id)) || there.has(String(u?.id)));
          const merged = mergeUsers(local, remote);
          sealedSnapshot = JSON.stringify([...remote].sort((a, b) => String(a.id).localeCompare(String(b.id))));
          sealedIds = new Set(remote.map((u) => String(u.id)));
          lastHydrate = Date.now();
          lastError = '';
          write(merged); // → persistUsers pushes anything the bucket lacks
        }
      } finally { hydrating = null; }
    })();
    return hydrating;
  }
  if (!durableEnabled) return;
  if(!initialized)initialize(read());
  scheduleRecovery(read,write);
  if(storageFault||pauseUntil>Date.now())return;
  if (lastHydrate && Date.now()-lastHydrate < (mountedData&&maxAgeMs>0?Math.max(60_000,maxAgeMs):maxAgeMs))return;
  if(hydrating)return hydrating;
  hydrating=(async()=>{
    try{
      if(writing)await writing;
      const flat=await cmd(['HGETALL',USERS_KEY]);
      if(!Array.isArray(flat)||flat.length%2)throw Error('Invalid account data');
      const remote=new Map<string,string>();
      for(let i=0;i<flat.length;i+=2){
        const json=flat[i+1];
        if(!flat[i]||typeof json!=='string'||String(JSON.parse(json)?.id)!==flat[i]||remote.has(flat[i]))throw Error('Invalid user');
        remote.set(flat[i],json);
      }
      const local=read();
      const rows=records(local);
      if(rows.size!==local.length)throw Error('Invalid local user');
      const merged=new Map(remote);
      // A newer local edit may predate this deployment and its journal.
      for(const [id,json] of rows){
        const prev=remote.get(id);
        if(!prev||dirty.has(id)||!mountedData)continue;
        const a=JSON.parse(json),b=JSON.parse(prev);
        if(Date.parse(a.updatedAt)>Date.parse(b.updatedAt))dirty.set(id,'review');
      }
      for(const [id,json] of rows){
        if(!remote.has(id)||dirty.has(id))merged.set(id,json);
      }
      for(const id of dirty.keys())if(!rows.has(id))merged.delete(id);
      const users=[...merged.values()].map(json=>JSON.parse(json));
      if(mountedData&&local.length&&JSON.stringify(users)!==JSON.stringify(local))checkpoint('before-refresh',local);
      snapshot=remote;
      known=new Map(remote);
      applying=true;
      try{write(users)}finally{applying=false}
      lastHydrate=Date.now();
      lastError='';
      sendChanges();
    }catch{
      lastError='Account refresh unavailable. Retrying automatically.';
      lastHydrate=0;
    }finally{hydrating=null}
  })();
  return hydrating;
}

/** Mirror only the users that changed (and removals) since the last sync. */
export function persistUsers(users: any[]) {
  if (sealedEnabled) {
    const sorted = (l: any[]) => JSON.stringify([...l].sort((a, b) => String(a.id).localeCompare(String(b.id))));
    if (!lastHydrate || sorted(users) === sealedSnapshot) return; // never write before a first read; nothing changed
    const mine = users.map((u) => ({ ...u }));
    const p = (sealedQueue = sealedQueue.then(async () => {
      const remote = await sealedRead();
      if (remote === null) throw new Error('bucket unreadable — not overwriting');
      // An account this server knew was in the bucket and no longer has was deleted here: drop it.
      const have = new Set(mine.map((u) => String(u.id)));
      const merged = mergeUsers(mine, remote.filter((u) => have.has(String(u.id)) || !sealedIds.has(String(u.id))));
      if (sorted(merged) !== sorted(remote)) await sealedWrite(merged);
      sealedSnapshot = sorted(merged);
      sealedIds = new Set(merged.map((u) => String(u.id)));
    }).catch((e: any) => { lastError = `sealed write: ${e?.message || e}`; }));
    pending.add(p);
    p.finally(() => pending.delete(p));
    return;
  }
  if (!durableEnabled) return;
  if(!initialized)initialize([]);
  changed(records(users));
  if(!applying&&!hydrating)sendChanges();
}

export function beforeAccountWrite(users:any[]){
  if(durableEnabled)initialize(users);
}

export function logLogin(entry: Record<string, unknown>) {
  if (!durableEnabled) return;
  if(mountedData&&!storageFault){localLog=[entry,...localLog].slice(0,2000);try{checkpoint('logins',localLog)}catch{lastError='Login history backup unavailable.'}}
  const p = cmd(['LPUSH', LOGINS_KEY, JSON.stringify(entry)]).then(() => cmd(['LTRIM', LOGINS_KEY, 0, 1999])).catch((e) => { lastError = String(e?.message || e); });
  pending.add(p);
  p.finally(() => pending.delete(p));
}

const readMark=ownFile('logins-read');
let loginsRead:boolean|undefined;
/** False while this server has never been able to read the earlier logins from the cloud. */
export const loginHistoryRead=()=>!durableEnabled||(loginsRead??=readMark.read()===true);
export async function recentLogins(limit = 300): Promise<any[]> {
  if (!durableEnabled) return [];
  try {
    const first=mountedData&&!loginHistoryRead();
    const rows: string[] = (await cmd(['LRANGE', LOGINS_KEY, 0, (first ? 2000 : limit) - 1])) || [];
    const all=[...localLog,...rows.map(r=>{try{return JSON.parse(r)}catch{return null}}).filter(v=>v?.userId&&v.at)];
    const list=[...new Map(all.map(v=>[v.userId+':'+v.at,v])).values()].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
    // Kept here as well, so the list does not go empty again when the cloud cannot be read.
    if(mountedData&&initialized&&!storageFault&&list.length>localLog.length){localLog=list.slice(0,2000);try{checkpoint('logins',localLog)}catch{lastError='Login history backup unavailable.'}}
    if(first&&initialized&&!storageFault){loginsRead=true;readMark.write(true)}
    return list.slice(0,limit);
  } catch { return localLog.slice(0,limit); }
}

export const hasPendingWrites = () => pending.size > 0;
export async function flushDurable() { await Promise.allSettled([...pending]); }

// ─────────────────────────────── small shared records (removed members, last logins, login log)
// Stored in Redis when connected; otherwise in the app's existing kvdb.io bucket so they still
// survive restarts and are shared by every server instance.
const KVDB = (process.env.PPFX_SHARED_KV_URL || 'https://kvdb.io/2ST3F4wjgBy2qEaTquQPuU').replace(/\/$/, '');
const cache = new Map<string, { at: number; v: any }>();

export async function getShared<T>(key: string, fallback: T, maxAgeMs = 8000): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.v as T;
  try {
    let raw: string | null = null;
    if (durableEnabled) raw = await store(['GET', `ppfx:${key}`]);
    else {
      const r = await fetch(`${KVDB}/ppfx_${key}`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      raw = r.ok ? await r.text() : null;
    }
    const v = raw ? JSON.parse(raw) : fallback;
    cache.set(key, { at: Date.now(), v });
    return v as T;
  } catch {
    return (hit?.v as T) ?? fallback;
  }
}

export function setShared(key: string, value: unknown) {
  cache.set(key, { at: Date.now(), v: value });
  const body = JSON.stringify(value);
  const p = (durableEnabled
    ? store(['SET', `ppfx:${key}`, body])
    : fetch(`${KVDB}/ppfx_${key}`, { method: 'PUT', body, signal: AbortSignal.timeout(5000) })
  ).catch((e: any) => { lastError = String(e?.message || e); });
  pending.add(p);
  p.finally(() => pending.delete(p));
  return p;
}

/** Read-modify-write helper (fresh read, then write). */
export async function updateShared<T>(key: string, fallback: T, fn: (v: T) => T) {
  const cur = await getShared<T>(key, fallback, 0);
  const next = fn(cur);
  await setShared(key, next);
  return next;
}

/** Private blob (Redis only — never the public fallback bucket). Returns null when Redis is not connected. */
export async function privateGet(key: string): Promise<string | null> { if (!durableEnabled) return null; return (await store(['GET', `ppfx:private:${key}`])) ?? ''; }
export async function privateSet(key: string, value: string): Promise<void> { if (!durableEnabled) throw new Error('Redis is not connected'); await store(['SET', `ppfx:private:${key}`, value]); }

/**
 * Small private records (bot reservations, feedback, error reports): Redis when connected, otherwise
 * the same AES-256-GCM sealing as the account backup, in the shared bucket under its own key.
 * Readable only by this server. Returns [] when nothing is stored, null when it could not be read.
 */
export async function privateListGet(name: string): Promise<any[] | null> {
  const key = name.replace(/[^a-z0-9_]/gi, '');
  try {
    if (durableEnabled) { const raw = await privateGet(`list_${key}`); return raw ? JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')) : []; }
    if (!SEAL_SECRET || SEAL_SECRET.length < 16) return null;
    return await sealedRead(`ppfx_sealed_${key}`);
  } catch (e: any) { return takesNew(key) && e?.code === 'CLOUD_PAUSED' ? [] : null; } // new entries are kept here and joined with the earlier ones later
}
// The small records of the site, fetched once as soon as the cloud can be read, so that its next closing is not noticed here.
const SMALL = ['sbt_indicator_grants', 'last_logins', 'removed_members', 'cc_state', 'wa:delivery:v1', 'push:vapid', 'private:pine_scripts', ...['login_geo', 'security_warnings', 'bot_reservations', 'hub_feedback', 'hub_errors', 'hub_usage', 'payment_interest', 'help_inbox', 'partner_program_partners', 'partner_program_sales', 'social_publish_cfg', 'social_post_history', 'social_channels_cfg'].map((n) => `private:list_${n}`)].map((k) => `ppfx:${k}`);
export const fetchSmallRecords = () => copy?.fetchAll(SMALL, ['ppfx:wa:auth', 'ppfx:push:subs']) ?? Promise.resolve(0);
/** What this server has counted by itself, for statistics whose earlier part cannot be read at the moment. */
export const ownPart = (key: string): Record<string, string> => copy?.part(key) ?? {};
/** False while the cloud's part of this record has never been read on this server. */
export const recordComplete = (key: string) => !copy || copy.complete(`ppfx:${key}`);
let listQueue: Promise<unknown> = Promise.resolve();
/** Read-modify-write, one at a time on this server. */
export function privateListUpdate(name: string, fn: (list: any[]) => any[]): Promise<any[]> {
  const key = name.replace(/[^a-z0-9_]/gi, '');
  const p = listQueue.then(async () => {
    const cur = await privateListGet(key);
    if (cur === null) throw new Error('storage unavailable');
    const next = fn(cur);
    if (durableEnabled) await privateSet(`list_${key}`, zlib.gzipSync(Buffer.from(JSON.stringify(next), 'utf8')).toString('base64'));
    else {
      await sealedWrite(next, `ppfx_sealed_${key}`);
    }
    return next;
  });
  listQueue = p.catch(() => undefined);
  return p;
}

/** Raw Redis command (null when Redis is not connected). Used by the visitor analytics. */
export const redisCmd = (args: (string | number)[]): Promise<any> => (durableEnabled ? store(args) : Promise.resolve(null));
