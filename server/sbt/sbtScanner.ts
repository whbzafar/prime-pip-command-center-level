import {structurePanel} from '../pine/structurePanel.js';
/**
 * SBT LEVEL SCANNER — runs the owner's private "Prime Pip SBT" strategy on the server, on closed
 * H1 candles, and reports when price has reached Level 1 / Level 2 with a completed model
 * (the exact moment the strategy itself places its order). Only the result leaves the server:
 * the script source is never sent to a browser.
 *
 * The strategy code is NOT re-implemented here. The real script runs unchanged; three small
 * read-only taps are added at run time so its own decisions can be read back:
 *   1. every model the script counts (its f_cnt call) is noted with the candle time,
 *   2. at the line where the script places its entry order, the signal is noted,
 *   3. on the last candle the notes and the current Level 1 / Level 2 zones are printed in one label.
 *
 * Only the active private library may supply alerts. Fail closed during storage outages.
 */
import {type Context} from './position.js'

import { CATALOG, type CatalogEntry } from '../../src/components/chartAnalysis/fullHistoryDatafeed';
import { archiveBefore } from '../history/archive.js';
import { dukaBefore, yahooAny, yahooBefore, type Candle, type Tf } from '../history/historyService.js';
import { readScripts } from '../pine/pineStore.js';
import { runScript, runScriptInProcess, seriesKey } from '../pine/pineRunner.js';
import { guardLoops } from '../../src/utils/pineCompat';
import { sbtFeed, sbtTicker } from '../../src/utils/sbtMarket';
import { cachedTvBars } from '../tvFeed.js';

export const H1 = 3_600_000;
const H1_BARS = Number(process.env.PPFX_SBT_BARS || 1200);
export const MODEL_NAMES = ['SBT 1', 'SBT 2', 'SBT 3', 'SBT 4', 'SBT 5', 'SBT 6', 'SBT 7A', 'SBT 7B', 'SBT 8A', 'SBT 8B', 'SBT 9A', 'SBT 9B', 'SBT 10A', 'SBT 10B'];
const ZONE_SLOTS: Record<number, number[]> = { 1: [1, 2, 4], 2: [0, 3] };
const LIQ_SLOTS: Record<number, number[]> = { 1: [8, 9, 10, 11], 2: [6, 7, 12, 13] };

export interface SbtSignal { pd?:number; time: number; dir: 1 | -1; level: 1 | 2; price: number; stop: number; target: number; zoneTop: number; zoneBottom: number; bosTime: number; models: string[]; candleHigh?: number; candleLow?: number; /** how far the wick went into the zone, in pips */ depthPips?: number }
export interface SbtZone { pd?:number; top: number; bottom: number; modelReady: boolean }
export interface SbtScan { context?:Context;digits?:number;barData?:Bar;suppressLong?:boolean;
  ok: true; symbol: string; bar: number; lastCandle: number; bars: number; trend: -1 | 0 | 1;
  armed: boolean; dir: -1 | 0 | 1; level1: SbtZone | null; level2: SbtZone | null; level1Done: boolean; htfWait: boolean; inTrade: boolean;
  signals: SbtSignal[]; ms: number; source: 'library' | 'bundled'; guarded: boolean;
  /** Close / high / low of the newest closed H1 candle (where price is now). */
  lastClose?: number; lastHigh?: number; lastLow?: number; pip?: number;
  /** The newest closed candle is older than it should be while the market is open: do not act on this answer. */
  stale: boolean;
}
export interface SbtFail { ok: false; symbol: string; error: string; code: 'not_configured' | 'no_data' | 'run_failed' | 'unknown_symbol' }

// ───────────────────────────── the private script

export function sbtVersion(src:string) {
  const title=src.match(/^indicator\("([^"]*SBT[^"]*)"/m)?.[1];
  if(title && /^\/\/ v6\.16:/m.test(src)) return title.slice(0,65)+' v6.16';
  return src.match(/strategy\s*\(\s*"([^"]+)"/)?.[1] || null;
}

// Capture the same normalized bounds that are handed to the drawing routines.
// Never synthesize strategy entries, model confirmations or order prices.
function levelObserver(src:string) {
  if(!structurePanel(src)?.exact || !src.includes('z1Act := true') || !src.includes('z2Act := true')
    || !src.includes('dd * e.z2Top') || !src.includes('var bool z1Act')) return null;
  const tapped=src.replace(/^var bool z1Act/m,[
    'var float ppOneLow = na','var float ppOneHigh = na',
    'var float ppTwoLow = na','var float ppTwoHigh = na',
    'var int ppZoneDir = 0','var bool z1Act'
  ].join('\n')).replace(/^([ \t]*)z([12])Act := true[ \t]*$/gm, (line,indent,n)=>{
    const key=n==='1'?'ppOne':'ppTwo';
    return [line,'ppZoneDir := dd',key+'Low := dd * e.z'+n+'Bot',key+'High := dd * e.z'+n+'Top'].join('\n'+indent);
  });
  if(!tapped.includes('ppOneLow :=')||!tapped.includes('ppTwoLow :='))return null;
  return tapped+'\n'+[
    'if barstate.islast',
    '    string ppOne = z1Act ? str.tostring(ppOneHigh, "#.##########") + "," + str.tostring(ppOneLow, "#.##########") : ","',
    '    string ppTwo = z2Act ? str.tostring(ppTwoHigh, "#.##########") + "," + str.tostring(ppTwoLow, "#.##########") : ","',
    '    label.new(bar_index, high, "PPFXOUT#" + str.tostring(time) + "#" + str.tostring(trend) + "#" + (z1Act or z2Act ? "1" : "0") + "," + str.tostring(ppZoneDir) + "," + ppOne + "," + ppTwo + ",00000000")'
  ].join('\n');
}

/** Adds the three read-only taps. Returns null when the script is not the SBT strategy (no hook points). */
export function instrument(src: string): string | null {
  if (/^indicator\(/m.test(src)) return sbtVersion(src)?.endsWith(' v6.16') ? levelObserver(src) : null;
  const out: string[] = [];
  const pd=/float\s+sl1\b/.test(src)&&/float\s+sl2\b/.test(src)
  const onSignal=pd?' + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.sl1 : t.sl2), "#.##########")':''
  const onState=pd?' + "," + str.tostring(trd.dir * trd.sl1, "#.##########") + "," + str.tostring(trd.dir * trd.sl2, "#.##########")':''
  const shift=src.includes('eng.evMss')?' + "," + (not na(eng) and eng.evMss ? "1" : "0")':''
  let cnt = false, sig = false;
  for (const line of src.split(/\r?\n/)) {
    if (!cnt && /^f_cnt\s*\(\s*int\s+slot\s*,\s*int\s+dir\s*,\s*int\s+d\s*\)\s*=>\s*(?:\/\/.*)?$/.test(line)) {
      cnt = true;
      out.push('var array<string> ppfxEv = array.new<string>()', 'var array<string> ppfxSig = array.new<string>()', line,
        '    if d > 0',
        '        array.push(ppfxEv, str.tostring(slot) + "," + str.tostring(dir) + "," + str.tostring(time))',
        '        if array.size(ppfxEv) > 16',
        '            array.shift(ppfxEv)');
      continue;
    }
    const m = !sig && cnt ? line.match(/^(\s+)strategy\.entry\(\s*idS\s*,/) : null;
    if (m) {
      sig = true;
      const p = m[1];
      out.push(
        `${p}array.push(ppfxSig, str.tostring(array.get(T, i)) + "|" + str.tostring(t.dir) + "|" + str.tostring(t.sigLvl) + "|" + str.tostring(t.dir * c) + "|" + str.tostring(t.dir * slS) + "|" + str.tostring(t.dir * t.sigTp) + "|" + str.tostring(array.get(T, t.bos)) + "|" + (t.pd1 ? "1" : "0") + (t.pd2 ? "1" : "0") + (t.m1 ? "1" : "0") + (t.m2 ? "1" : "0") + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.z1Top : t.z2Top)) + "|" + str.tostring(t.dir * (t.sigLvl == 1 ? t.z1Bot : t.z2Bot)) + "|" + array.join(ppfxEv, ";")${onSignal})`,
        `${p}if array.size(ppfxSig) > 6`,
        `${p}    array.shift(ppfxSig)`,
      );
    }
    out.push(line);
  }
  if (!cnt || !sig) return null;
  // Older versions kept a higher-timeframe wait flag (hb) on the trade state; v5.98 does not. Read it only when it exists.
  const trBlock = (src.match(/^type Tr\b[^\n]*\n((?:[ \t]+[^\n]*\n|[ \t]*\n)*)/m)?.[1]) || '';
  const hasHb = /^\s+bool hb\b/m.test(trBlock);
  out.push(
    '',
    'if barstate.islast or barstate.islastconfirmedhistory',
    '    label.new(bar_index, high, "PPFXOUT#" + str.tostring(time) + "#" + str.tostring(trend) + "#" + (trd.arm ? "1" : "0") + "," + str.tostring(trd.dir) + "," + (trd.z1 ? str.tostring(trd.dir * trd.z1Top) + "," + str.tostring(trd.dir * trd.z1Bot) : ",") + "," + (trd.z2 ? str.tostring(trd.dir * trd.z2Top) + "," + str.tostring(trd.dir * trd.z2Bot) : ",") + "," + (trd.pd1 ? "1" : "0") + (trd.pd2 ? "1" : "0") + (trd.m1 ? "1" : "0") + (trd.m2 ? "1" : "0") + (trd.l1Dead ? "1" : "0") + (trd.dead ? "1" : "0") + ' + (hasHb ? '(trd.hb ? "1" : "0")' : '"0"') + ' + (trd.live ? "1" : "0")' + onState + shift + ' + "#" + array.join(ppfxSig, "#"))',
    '',
  );
  return out.join('\n');
}

type Loaded = { src: string; guarded: string | null; source: 'library' | 'bundled' };
let scriptCache: { at: number; v: Loaded | null } | null = null;
async function loadScript() {
  if (scriptCache && Date.now() - scriptCache.at < 60_000) return scriptCache.v;
  let v: Loaded | null = null;
  const make = (raw: string, source: 'library' | 'bundled'): Loaded | null => {
    const i = instrument(raw.replace(/\r\n/g, '\n'));
    if (!i) return null;
    const g = guardLoops(i);
    return { src: i, guarded: g, source };
  };
  try {
    const lib = (await readScripts()).filter(s=>s.id==='ppfx_sbt_levels'||s.id==='ppfx_sbt_chart')
      .sort((a,b)=>Number(b.id==='ppfx_sbt_levels')-Number(a.id==='ppfx_sbt_levels'));
    for (const s of lib) { v = make(s.source, 'library'); if (v) break; }
  } catch { /* library unavailable */ }
  scriptCache = { at: Date.now(), v };
  return v;
}
export const sbtConfigured = async () => Boolean(await loadScript());
/** The administrator's original strategy source (for the verified hourly job only — never a browser). */
export async function rawStrategySource(): Promise<string | null> {
  try {
    const lib = (await readScripts()).filter(s=>s.id==='ppfx_sbt_levels'||s.id==='ppfx_sbt_chart')
      .sort((a,b)=>Number(b.id==='ppfx_sbt_levels')-Number(a.id==='ppfx_sbt_levels'));
    for (const s of lib) if (instrument(s.source.replace(/\r\n/g, '\n'))) return s.source;
  } catch { /* fall through */ }
  return null;
}
/** Which strategy the scanner runs right now (name only — never the source). */
export async function sbtStatus() {
  const v = await loadScript();
  return { configured: Boolean(v), source: v?.source || null, version: v ? sbtVersion(v.src) : null };
}
/** Forget the loaded script and all cached results (after the administrator uploads a new version). */
let generation=0;
export function resetSbtCache() { generation++; scriptCache = null; results.clear(); running.clear(); }

// ───────────────────────────── market data (closed candles only)
const BINANCE_TF: Partial<Record<Tf, string>> = { m5:'5m', h1: '1h', h4: '4h', d1: '1d', w1: '1w', mn1: '1M' };
type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
const toBars = (c: Candle[]): Bar[] => c.map((x) => ({ time: x.timestamp, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume }));

async function binanceBars(sym: string, tf: Tf, before: number, count: number): Promise<Bar[]> {
  let end = before - 1; let acc: Bar[] = [];
  for (let i = 0; i < 8 && acc.length < count; i++) {
    const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${BINANCE_TF[tf]}&limit=1000&endTime=${end}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Binance HTTP ${r.status}`);
    const rows: any[] = await r.json();
    if (!rows.length) break;
    acc = rows.map((k) => ({ time: +k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })).concat(acc);
    end = rows[0][0] - 1;
    if (rows.length < 1000) break;
  }
  return acc.filter((b) => b.time < before).slice(-count);
}

export async function loadBars(e: CatalogEntry, tf: Tf, before: number, count: number): Promise<Bar[]> {
  if (e.binance) return binanceBars(e.binance, tf, before, count);
  const intraday = tf === 'h1' || tf === 'h4';
  if (!intraday && e.yahoo) { try { const y = await yahooBefore(e.yahoo, tf, before, count); if (y.candles.length) return toBars(y.candles); } catch { /* fall through */ } }
  if (e.duka) {
    try {
      // Right edge (the hours after the archive's last full day): the SAME feed as the archive first.
      // A spot-FX quote from Yahoo is an acceptable stand-in; a futures contract (gold, oil, indices) is
      // not — its price differs from spot, so a level could look "reached" when it was not.
      const a = await archiveBefore(e.ticker, tf, before, count, async (native, after, until) => {
        const n = Math.min(5000, Math.ceil((until - after) / ({ m1: 60_000, h1: 3_600_000, d1: 86_400_000 } as const)[native]) + 5);
        try { const d = await dukaBefore(e.duka as string, native, until, n, 12_000); if (d.candles.length && d.candles[d.candles.length - 1].timestamp > after) return d.candles; } catch { /* try the stand-in */ }
        if (e.alt && /=X$/.test(e.alt)) return (await yahooAny(e.alt, native, until, n)).candles;
        return [];
      }, 12_000);
      if (a && a.candles.length) return toBars(a.candles.filter((c) => c.timestamp < before));
    } catch { /* no archive: live source below */ }
    try { const d = await dukaBefore(e.duka, tf, before, count, 14_000); if (d.candles.length) return toBars(d.candles); } catch { /* fall through */ }
  }
  if (e.alt && /=X$/.test(e.alt)) { const y = await yahooAny(e.alt, tf, before, count); return toBars(y.candles); }
  return [];
}

const PINE_TF: Record<string, Tf> = { W: 'w1', '1W': 'w1', D: 'd1', '1D': 'd1', M: 'mn1', '1M': 'mn1', '240': 'h4', '60': 'h1' };
const BROKER_TF: Partial<Record<Tf, string>> = { m5:'5', h1: '60', h4: '240', d1: 'D', w1: 'W', mn1: 'M' };

export async function loadSbtBars(symbol: string, tf: Tf, before: number, count: number): Promise<Bar[]> {
  const interval = BROKER_TF[tf];
  if (!interval) return [];
  const feed = sbtFeed(symbol);
  // Use the exact broker series behind Premium Trading's /api/tv/bars for every asset.
  const bars = await cachedTvBars(feed, interval, Math.min(5000, count + 12), tf==='m5'?5000:tf === 'h1' ? (Date.now() - before < 30_000 ? 0 : 15_000) : 120_000);
  return bars.filter(bar => bar.time < before).slice(-count);
}

// ───────────────────────────── broker-session candles (FOREX.com / FXCM on TradingView)
// Forex, metals, energy and index CFDs at FOREX.com / FXCM close the trading day at 17:00 New York
// (summer and winter time). The daily, weekly and 4-hour candles the strategy's higher-timeframe filter
// reads must have those boundaries, or they differ from the broker's chart.
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const offCache = new Map<number, number>();
function nyOffset(t: number): number {            // New York local time minus UTC, in ms
  const k = Math.floor(t / H1);
  const hit = offCache.get(k); if (hit !== undefined) return hit;
  const p = Object.fromEntries(NY.formatToParts(new Date(k * H1)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  const off = asUtc - k * H1;
  if (offCache.size > 50_000) offCache.clear();
  offCache.set(k, off); return off;
}
const DAY = 24 * H1;
/** Start (UTC ms) of the broker trading day that contains t: the most recent 17:00 New York. */
function sessionStart(t: number): number {
  const local = t + nyOffset(t);
  const since17 = (((local % DAY) - 17 * H1) % DAY + DAY) % DAY;
  return t - since17;
}
export function sessionAggregate(h1: Bar[], unit: 'h4' | 'd1' | 'w1'): Bar[] {
  const out: Bar[] = [];
  for (const b of h1) {
    const s0 = sessionStart(b.time);
    let k = s0;
    if (unit === 'h4') k = s0 + Math.floor((b.time - s0) / (4 * H1)) * 4 * H1;
    else if (unit === 'w1') {
      // trading day = calendar date of (New York time + 7h); Monday = first day of the week
      const tradingDow = new Date(s0 + nyOffset(s0) + 7 * H1).getUTCDay(); // 1 = Mon … 5 = Fri (0 / 6 = weekend)
      const back = (tradingDow + 6) % 7;                                    // days since Monday
      k = s0 - back * DAY;
    }
    const last = out[out.length - 1];
    if (last && last.time === k) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
    else out.push({ ...b, time: k });
  }
  return out;
}
/** Older candles (UTC) up to the start of the session-built ones, then the session-built ones. */
function joinHistory(older: Bar[], built: Bar[]): Bar[] {
  if (!built.length) return older;
  const first = built[0].time;
  return [...older.filter((b) => b.time < first - 12 * H1), ...built];
}
const BROKER_SESSION = new Set(['forex', 'metals', 'energy', 'indices', 'other']);
const SESSION_H1 = Number(process.env.PPFX_SBT_SESSION_BARS || 4000);

function aggregateH4(h1: Bar[]): Bar[] {
  const out: Bar[] = [];
  for (const b of h1) {
    const k = Math.floor(b.time / (4 * H1)) * 4 * H1;
    const last = out[out.length - 1];
    if (last && last.time === k) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
    else out.push({ ...b, time: k });
  }
  return out;
}

// ───────────────────────────── reading the script's own notes
const num = (s: string) => { const v = s?.trim() ? Number(s) : NaN; return Number.isFinite(v) ? v : NaN; };
export function parseOut(text: string, symbol: string) {
  const parts = text.split('#');
  const lastCandle = num(parts[1]);
  const trend = (Math.sign(num(parts[2])) || 0) as -1 | 0 | 1;
  const st = (parts[3] || '').split(',');
  const flags = st[6] || '';
  const dir = (Math.sign(num(st[1])) || 0) as -1 | 0 | 1;
  const zone = (a: string, b: string, ready: boolean, pd:number): SbtZone | null => {
    const x = num(a), y = num(b);
    return Number.isFinite(x) && Number.isFinite(y) ? { top: Math.max(x, y), bottom: Math.min(x, y), modelReady: ready,pd } : null;
  };
  const armed = st[0] === '1';
  const signals: SbtSignal[] = [];
  for (const raw of parts.slice(4)) {
    const f = raw.split('|');
    if (f.length < 10) continue;
    const time = num(f[0]); const d = num(f[1]) >= 0 ? 1 : -1; const level = num(f[2]) === 2 ? 2 : 1; const bosTime = num(f[6]);
    const fl = f[7] || '';
    const zoneOk = level === 1 ? fl[0] === '1' : fl[1] === '1';
    const liqOk = level === 1 ? fl[2] === '1' : fl[3] === '1';
    const ev = (f[10] || '').split(';').map((x) => x.split(',').map(Number)).filter((x) => x.length === 3 && x[1] === d && x[2] <= time);
    const models: string[] = [];
    if (zoneOk) { const z = ev.filter((x) => ZONE_SLOTS[level].includes(x[0])).pop(); if (z) models.push(MODEL_NAMES[z[0]]); }
    if (liqOk) for (const x of ev) if (LIQ_SLOTS[level].includes(x[0]) && x[2] >= bosTime && !models.includes(MODEL_NAMES[x[0]])) models.push(MODEL_NAMES[x[0]]);
    const zt = num(f[8]), zb = num(f[9]);
    signals.push({ pd:num(f[11]),time, dir: d as 1 | -1, level: level as 1 | 2, price: num(f[3]), stop: num(f[4]), target: num(f[5]), zoneTop: Math.max(zt, zb), zoneBottom: Math.min(zt, zb), bosTime, models });
  }
  return {
    symbol, lastCandle, trend,shift:st[9]==='1', armed, dir: armed ? dir : 0 as -1 | 0 | 1,
    level1: armed ? zone(st[2], st[3], flags[0] === '1' || flags[2] === '1',num(st[7])) : null,
    level2: armed ? zone(st[4], st[5], flags[1] === '1' || flags[3] === '1',num(st[8])) : null,
    level1Done: flags[4] === '1', htfWait: flags[6] === '1', inTrade: flags[7] === '1', signals,
  };
}

// scan
export function readState(model:any,symbol:string){
 const label=[...(model.labels||[])].reverse().find((l:any)=>l?.text?.startsWith('PPFXOUT#'))
 return label?parseOut(label.text,symbol):null
}
export function m5Frame(symbol:string,end:number,deadline:number){
 return oneAtATime(async()=>{
   if(Date.now()>=deadline)return null
   const script=await loadScript()
   const bars=await loadSbtBars(symbol,'m5',end,H1_BARS)
   if(!script||bars.length<300||bars.at(-1)?.time!==end-300000)return null
   const e=CATALOG.find(c=>c.ticker===symbol)
   const digits=e?.pricePrecision??(['XPTUSD','XPDUSD'].includes(symbol)?2:5)
   const market={symbol,timeframe:'5',symbolInfo:{ticker:symbol,description:e?.name||symbol,type:e?.market||'forex',currency:symbol.endsWith('USDT')?'USDT':'USD',mintick:10**-digits,pricescale:10**digits,minmov:1}}
   const out=await runScript({source:script.src,market,bars,series:{},inputs:scannerInputs()})
   if(!out.ok||!out.model||out.need?.length||Date.now()>=deadline)return null
   const state=readState(out.model,symbol)
   if(!state||state.lastCandle!==bars.at(-1)!.time)return null
   return {state,h1:bars,model:out.model,digits}
 })
}
const results = new Map<string, SbtScan>();
// The host has 512 MB: each scan loads thousands of candles and runs the strategy in the worker, so
// scans run strictly one after another (a burst of requests used to run them all at once and exhaust memory).
let chain: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const guarded = async () => {
    let timer:ReturnType<typeof setTimeout>|undefined
    try{return await Promise.race([fn(),new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(Error('The scan took too long')),150000)})])}
    finally{clearTimeout(timer)}
  }
  // The hourly GitHub job has three bounded consumers and a dedicated worker pool.
  // Keep hosted API and Oracle memory limits unchanged.
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'SBT H1 levels (hourly)'
      && process.env.PPFX_PINE_WORKERS === '3') return guarded();
  const next = chain.then(guarded, guarded);
  chain = next.catch(() => undefined);
  return next;
}
/** A finished scan for this pair and hour, if there is one — never starts work. */
export function peekScan(symbolIn: string): SbtScan | null {
  const symbol = String(symbolIn || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return results.get(`${symbol}|${currentBar()}`) || null;
}
const running = new Map<string, Promise<SbtScan | SbtFail>>();
export const currentBar = (now = Date.now()) => Math.floor(now / H1) * H1;

export function scanSymbol(symbolIn: string, barIn?: number): Promise<SbtScan | SbtFail> {
  const symbol = sbtTicker(String(symbolIn || ''));
  const now = currentBar();
  const bar = barIn === now - H1 ? now - H1 : now; // only the current or the previous hour is ever scanned
  const epoch = generation;
  const key = `${symbol}|${bar}`;
  const hit = results.get(key);
  if (hit) return Promise.resolve(hit);
  const job = running.get(key);
  if (job) return job;
  const p = oneAtATime(() => doScan(symbol, bar)).catch((err: any): SbtFail => ({ ok: false, symbol, error: 'Scan failed', code: 'run_failed' })).then((r) => {
    if (generation===epoch && r.ok && !r.stale) { results.set(key, r); while (results.size > 120) results.delete(results.keys().next().value as string); }
    return r;
  }).finally(() => { if(generation===epoch) running.delete(key); });
  running.set(key, p);
  return p;
}

/** Only the bounded, standalone hourly worker calls this entry point. */
export function scanInHourWorker(symbol: string, bar: number) {
  return doScan(sbtTicker(symbol), bar, runScriptInProcess);
}

async function doScan(symbol: string, bar: number, execute = runScript): Promise<SbtScan | SbtFail> {
  const result = await evaluateH1(symbol, bar, Infinity, execute);
  if (result.ok === false) return result;
  const { model, h1, digits, source, guarded, ms } = result;
  const label = [...(model.labels || [])].reverse().find((l: any) => typeof l?.text === 'string' && l.text.startsWith('PPFXOUT#'));
  if (!label) return { ok: false, symbol, error: 'The strategy produced no result on this pair.', code: 'run_failed' };
  const parsed = parseOut(label.text, symbol);
  const gap = bar - H1 - parsed.lastCandle;
  const stale = gap > 0;
  const lastBar = h1[h1.length - 1];
  const byTime = new Map(h1.map((b) => [b.time, b]));
  // pip: 0.0001 for 5-digit pairs, 0.01 for JPY pairs, 0.1 for gold / oil (2 digits), 1 for indices
  const pip = digits >= 4 ? Math.pow(10, -(digits - 1)) : digits === 3 ? 0.01 : digits === 2 ? 0.1 : 1;
  for (const sg of parsed.signals) {
    const c = byTime.get(sg.time);
    if (!c) continue;
    sg.candleHigh = c.high; sg.candleLow = c.low;
    const depth = sg.dir > 0 ? sg.zoneTop - c.low : c.high - sg.zoneBottom;
    sg.depthPips = Math.round((depth / pip) * 10) / 10;
  }
  console.log(`[SBT] ${symbol} scan done in ${ms} ms`);
  const context=stale?{}:await result.context().catch(()=>({} as Context))
  const lastBuy=parsed.signals.find(s=>s.time===parsed.lastCandle&&s.dir===1&&s.level===1)
  const first=lastBuy?.zoneBottom??parsed.level1?.bottom
  let suppressLong=false
  if(parsed.trend===1&&parsed.level2&&first)for(const b of h1.slice().reverse()){
    if(lastBuy&&b.time<lastBuy.bosTime)break
    if(b.low<=parsed.level2.top&&b.high>=parsed.level2.bottom){suppressLong=true;break}
    if(b.low>(lastBuy?.zoneTop??parsed.level1?.top??first))break
  }
  return { ok: true, ...parsed,context,barData:lastBar,digits,suppressLong,pip, lastClose: lastBar?.close, lastHigh: lastBar?.high, lastLow: lastBar?.low, bar, bars: h1.length, ms, source, guarded, stale };
}

/** Run the actual private indicator on broker history and the streamed candle. */
export function captureH1Model(symbol: string, live: Omit<Bar, 'volume'> & { volume?: number }, deadline = Infinity) {
  return oneAtATime(async () => {
    if (Date.now() >= deadline) return null;
    const result = await evaluateH1(sbtTicker(symbol), live.time+H1, deadline);
    if (result.ok === false) throw new Error(result.error);
    const bar=result.h1.at(-1)
    if (!bar||bar.time!==live.time||bar.open!==live.open||bar.high!==live.high||bar.low!==live.low||bar.close!==live.close)
      throw Error('Premium H1 candle differs from the signal')
    return result;
  });
}

// The strategy defaults to drawing-only. Enable its internal simulation for scanner
// jobs only. This never connects to a broker or submits an order.
export function scannerInputs() { return {trOn:true}; }

export function closedFrameBars<T extends {time:number}>(history:readonly T[],boundary:number,limit:number){
  return history.filter(v=>v.time<boundary).slice(-limit);
}

async function evaluateH1(symbol: string, bar: number, deadline = Infinity, execute = runScript) {
  const t0 = Date.now();
  const e = CATALOG.find((c) => c.ticker === symbol) ??
    (symbol === 'XPTUSD' || symbol === 'XPDUSD' ? { ticker: symbol, market: 'metals', name: symbol, pricePrecision: 2 } : undefined);
  if (!e) return { ok: false, symbol, error: 'This pair is not available on the chart feed.', code: 'unknown_symbol' } satisfies SbtFail;
  const script = await loadScript();
  if (!script) return { ok: false, symbol, error: 'The strategy is not loaded on the server yet.', code: 'not_configured' } satisfies SbtFail;
  let h1: Bar[] = [], d1: Bar[] = [], w1: Bar[] = [], mn: Bar[] = [];
  try {
    const session = BROKER_SESSION.has(String(e.market));
    [h1, d1, w1, mn] = await Promise.all([
      loadSbtBars(symbol, 'h1', bar, session ? Math.max(H1_BARS, SESSION_H1) : H1_BARS),
      loadSbtBars(symbol, 'd1', bar, 600).catch(() => [] as Bar[]),
      loadSbtBars(symbol, 'w1', bar, 500).catch(() => [] as Bar[]),
      structurePanel(script.src) ? Promise.resolve([] as Bar[]) : loadSbtBars(symbol, 'mn1', bar, 120).catch(() => [] as Bar[]),
    ]);
  } catch (err: any) { return { ok: false, symbol, error: `No price data: ${err?.message || err}`, code: 'no_data' } satisfies SbtFail; }
  console.log(`[SBT] ${symbol} data ready in ${Date.now() - t0} ms · h1 ${h1.length} d1 ${d1.length} w1 ${w1.length} mn ${mn.length}`);
  h1 = h1.filter((b) => b.time + H1 <= bar);
  if (h1.length < 300 || bar - h1[h1.length - 1].time > 4 * 24 * H1 ||
      (Number.isFinite(deadline) && (h1.at(-1)?.time !== bar - H1 || Date.now() >= deadline))) {
    return { ok: false, symbol, error: 'The required broker H1 history is unavailable or expired.', code: 'no_data' } satisfies SbtFail;
  }
  // Higher timeframes on the broker's 17:00 New York day (built from the H1 history; older years from daily data).
  let h4 = aggregateH4(h1);
  if (BROKER_SESSION.has(String(e.market)) && h1.length > 500) {
    h4 = sessionAggregate(h1, 'h4');
    d1 = joinHistory(d1, sessionAggregate(h1, 'd1'));
    w1 = joinHistory(w1, sessionAggregate(h1, 'w1'));
  }
  h1 = h1.slice(-H1_BARS);
  const digits = e.pricePrecision ?? 5;
  const market = { symbol, timeframe: '60', symbolInfo: { ticker: symbol, description: e.name || symbol, type: e.market || 'forex', currency: e.market === 'crypto' ? 'USDT' : 'USD', mintick: Number((10 ** -digits).toFixed(digits)), pricescale: 10 ** digits, minmov: 1 } };
  const byTf: Record<Tf, Bar[]> = { h1, h4, d1, w1, mn1: mn } as any;
  const series: Record<string, Bar[]> = {};
  for (const [ptf, tf] of Object.entries(PINE_TF)) if (byTf[tf]?.length) series[seriesKey(symbol, ptf)] = byTf[tf];
  const run = async (source: string,bars=h1,timeframe='60') => {
    for (let round = 0; round < 4; round++) {
      const out = await execute({ source, market:{...market,timeframe}, bars, series, inputs:scannerInputs() });
      if (!out.ok || !out.need?.length) return out;
      for (const n of out.need) {
        const tf = PINE_TF[String(n.timeframe).toUpperCase()];
        const sameSymbol = String(n.symbol).toUpperCase().replace(/^[A-Z_]+:/, '') === symbol;
        series[seriesKey(n.symbol, n.timeframe)] = sameSymbol && tf ? byTf[tf] || [] : [];
      }
    }
    return { ok: false, error: 'The indicator could not resolve its higher-timeframe data.', ms: 0 } satisfies Awaited<ReturnType<typeof runScript>>;
  };
  let out = await run(script.src);
  let guarded = false;
  if (!out.ok && /out of bounds/i.test(out.error || '') && script.guarded) { out = await run(script.guarded); guarded = out.ok; }
  if (!out.ok || !out.model || out.need?.length) return { ok: false, symbol, error: 'The strategy did not finish on this pair.', code: 'run_failed' } satisfies SbtFail;
  async function context(){
    const frames:Context={}
    const panel = structurePanel(script!.src)
    const session=BROKER_SESSION.has(String(e!.market))
    for(const [name,tf,history,unit] of [['H4','240',h4,'h4'],['Daily','D',d1,'d1'],['Weekly','W',w1,'w1']] as const){
      const boundary=session?sessionAggregate([{time:bar,open:1,high:1,low:1,close:1,volume:0}],unit)[0].time:
        unit==='w1'?Math.floor((bar+72*H1)/(168*H1))*168*H1-72*H1:Math.floor(bar/((unit==='h4'?4:24)*H1))*(unit==='h4'?4:24)*H1
      const bars=closedFrameBars(history,boundary,panel?.exact ? H1_BARS : 600)
      if(bars.length<20)continue
      const result=await run(script!.src,bars,tf)
      if(!result.ok||!result.model||result.need?.length)continue
      const state=readState(result.model,symbol)
      if(!state||state.lastCandle!==bars.at(-1)?.time)continue
      const close=bars.at(-1)!.close,previousClose=bars.at(-2)!.close
      const beyond=(z:SbtZone|null,v:number)=>z&&(state.trend<0?v>z.top:v<z.bottom)
      // Keep the trade gates on full structure. The alert columns mirror the chart's lightweight panel.
      let panelDir:number|undefined
      if(panel?.exact)panelDir=state.trend
      else if(panel){
        const compact=await execute({source:panel.tiny,market:{...market,timeframe:tf},bars:bars.slice(-500),inputs:{mssN:2}})
        const value=Number(compact.model?.tables?.[0]?.cells?.[0]?.[0]?.text)
        if(compact.ok && [-1,0,1].includes(value))panelDir=value
      }
      frames[name]={...{panelDir},time:state.lastCandle,dir:state.trend,close,previousClose,
        level1:beyond(state.level1,close)?null:state.level1,
        level2:beyond(state.level2,close)&&beyond(state.level2,previousClose)?null:state.level2,shift:state.shift}
    }
    return frames
  }
  return { ok: true as const,context, model: out.model, h1, digits, source: script.source, guarded, ms: Date.now() - t0 };
}
