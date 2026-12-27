import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { getDataDir } from './dataPath.js';
import { durableEnabled, redisCmd } from './durableStore.js';

type Target = { number: string; kind: 'member' | 'owner' | 'custom' };
export type Preferences = { markets?:Record<string,{announce:boolean;whatsapp:boolean}>; custom?: string[]; revision: string; students: boolean; overrides: Record<string, boolean> };
const key = 'ppfx:wa:delivery:v1';
export function recipientId(number: string) {
  return createHash('sha256')
    .update('wa:v1:' + number)
    .digest('hex');
}
export function enabled(p: Preferences, target: Target) {
  return p.overrides[recipientId(target.number)] ?? (target.kind !== 'member' || p.students);
}
export function decode(raw: unknown): Preferences {
  if (raw === null) return { revision: 'initial', students: true, overrides: {} };
  if (typeof raw !== 'string') throw Error('Missing settings response');
  const p = JSON.parse(raw);
  if (
    !p ||
    typeof p.revision !== 'string' ||
    typeof p.students !== 'boolean' ||
    (p.custom!==undefined && (!Array.isArray(p.custom)||p.custom.some((n:unknown)=>typeof n!=='string'||! /^[1-9]\d{7,14}$/.test(n)))) ||
    !p.overrides ||
    typeof p.overrides !== 'object' ||
    Array.isArray(p.overrides) ||
    Object.entries(p.overrides).some(([k, v]) => !/^[a-f0-9]{64}$/.test(k) || typeof v !== 'boolean')
  )
    throw Error('Invalid settings');
  if(p.markets!==undefined&&(!p.markets||typeof p.markets!=='object'||Array.isArray(p.markets)||Object.entries(p.markets).some(([key,v]:[string,any])=>!validMarket(key)||typeof v?.announce!=='boolean'||typeof v.whatsapp!=='boolean')))throw Error('Invalid market settings')
  return p;
}
export function withCustom<T extends Target>(people:T[],p?:Preferences|null){
  const extra=(p?.custom??[]).filter(n=>!people.some(r=>r.number===n)).map(number=>({number,kind:'custom' as const,name:'Additional recipient'}));
  return [...people,...extra];
}
const validMarket=(s:string)=>/^[A-Z0-9]{2,22}$/.test(s)
export function marketEnabled(p:Preferences,symbol:string,wa=false){
 const rule=p.markets?.[symbol]
 return !rule||rule.announce&&(!wa||rule.whatsapp)
}
export function update(p: Preferences, people: Target[], body: any): Preferences {
  if (typeof body?.enabled !== 'boolean' || typeof body.target !== 'string') throw Error('Invalid switch');
  if (body.revision !== p.revision) throw Error('Conflict');
  const next = { ...p, overrides: { ...p.overrides }, revision: randomUUID() };
  const all=withCustom(people,p);
  if(body.target==='market'){
    const {symbol,channel}=body
    if(typeof symbol!=='string'||!validMarket(symbol)||!['announce','whatsapp'].includes(channel))throw Error('Invalid switch')
    const old=p.markets?.[symbol]??{announce:true,whatsapp:true}
    next.markets={...p.markets,[symbol]:{...old,[channel]:body.enabled}}
  }else if(body.target==='add'){
    const n=typeof body.number==='string'?body.number.replace(/[ ()-]/g,'').replace(/^\+/,''):'';
    if(!/^[1-9]\d{7,14}$/.test(n)||all.some(x=>x.number===n)||(p.custom?.length??0)>=50||body.enabled!==true)throw Error('Invalid switch');
    next.custom=[...(p.custom??[]),n];
    delete next.overrides[recipientId(n)];
  }else if(body.target==='remove'){
    const number=p.custom?.find(n=>recipientId(n)===body.id);
    if(!number||body.enabled!==false)throw Error('Unknown recipient');
    next.custom=p.custom!.filter(n=>n!==number);
    if(!people.some(x=>x.number===number))delete next.overrides[body.id];
  }else if (body.target === 'students') {
    next.students = body.enabled;
    next.overrides = {};
    for (const owner of all.filter((x) => x.kind !== 'member'))
      if (!enabled(p, owner)) next.overrides[recipientId(owner.number)] = false;
  } else {
    const person = all.find((x) => recipientId(x.number) === body.target);
    if (!person) throw Error('Unknown recipient');
    if (body.enabled === (person.kind !== 'member' || p.students)) delete next.overrides[body.target];
    else next.overrides[body.target] = body.enabled;
  }
  return next;
}
const filename = () => path.join(getDataDir(), 'wa-delivery.json');
function localRead() {
  try {
    return fs.readFileSync(filename(), 'utf8');
  } catch (e: any) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
export async function readDelivery() {
  return decode(durableEnabled ? await redisCmd(['GET', key]) : localRead());
}
// For the in-app board only. Never use cached rules to authorize sending.
let generation=0;
let board: {at:number; preferences:Preferences} | undefined;
let loading: Promise<Preferences> | undefined;
function fetchMarkets():Promise<Preferences>{
  if(board && Date.now()-board.at<15000)return Promise.resolve(board.preferences);
  if(loading)return loading;
  const start=generation;
  loading=readDelivery().catch(()=>readDelivery()).then(value=>{
    if(start!==generation)return readBoardMarkets();
    const preferences={revision:value.revision,students:false,overrides:{},markets:value.markets};
    board={at:Date.now(),preferences};
    return preferences;
  }).catch(error=>{
    if(start!==generation)return readBoardMarkets();
    if(board && Date.now()-board.at<60000)return board.preferences;
    // Never read since the cloud store reached its limit: show every market, as before any setting was made.
    // This is only the board on the screen. Sending still needs the real settings.
    if(!board && error?.code==='CLOUD_PAUSED')return {revision:'unknown',students:false,overrides:{}};
    throw error;
  }).finally(()=>{if(start===generation)loading=undefined});
  return loading;
}
// The board usually polls just once per minute. Refresh its filters before
// expiry while people are using it, even when no new H1 candle is published.
let lastView = 0;
let refresh: ReturnType<typeof setTimeout> | undefined;
function scheduleRefresh() {
  if(refresh || Date.now()-lastView >= 90000)return;
  refresh=setTimeout(()=>{
    refresh=undefined;
    if(Date.now()-lastView < 90000) void fetchMarkets().catch(()=>{}).finally(scheduleRefresh);
  },20000);
  refresh.unref?.();
}
export function readBoardMarkets(){
  lastView=Date.now();
  scheduleRefresh();
  return fetchMarkets();
}
export async function saveDelivery(people: Target[], body: unknown) {
  const old = durableEnabled ? await redisCmd(['GET', key]) : localRead();
  const next = update(decode(old), people, body);
  const serialized = JSON.stringify(next);
  if (durableEnabled) {
    const ok = await redisCmd([
      'EVAL',
      "if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2]) return 1",
      1,
      key,
      old ?? '',
      serialized,
    ]);
    if (Number(ok) !== 1) throw Error('Conflict');
  } else {
    const dst = filename(),
      temp = dst + '.' + next.revision;
    fs.writeFileSync(temp, serialized, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, dst);
  }
  generation++; board={at:Date.now(),preferences:{revision:next.revision,markets:next.markets,students:false,overrides:{}}}; loading=undefined;
  return next;
}
