import {structurePanel,panelFrames} from './structurePanel.js';
import { chartQueue } from './chartQueue.js';
import path from 'path';
import { availableParallelism, freemem, totalmem } from 'node:os';
import { createHash } from 'crypto';
import { pathToFileURL } from 'url';
import { pineCompat } from '../../src/utils/pineCompat';
/**
 * Runs a stored Pine Script on the server and returns only its drawn output (plots, labels,
 * boxes, tables, strategy fills…). The browser of a student never receives the source.
 *
 * `request.security` series are not fetched here: the first pass reports which
 * (symbol, timeframe, range) the script asked for, the browser loads them from the app's own
 * feed and posts them back, and the second pass completes the run.
 */
// Loaded lazily as an ES module: the package's CommonJS build pulls an ES-only dependency that
// Vercel's runtime refuses to require(), and a static import would stop the whole server from
// starting. `new Function` keeps esbuild from rewriting import() into require().
const esmImport = new Function('s', 'return import(s)') as (s: string) => Promise<any>;
let enginePromise: Promise<any> | null = null;
// Production: dist/pine-engine.mjs is a single self-contained ES module built with the server.
const bundled = () => esmImport(pathToFileURL(path.join(process.cwd(), 'dist', 'pine-engine.mjs')).href);
const loadEngine = () => (enginePromise ??= bundled()
  .catch(() => esmImport('@luxalgo/vela-pinets'))
  // Test runners (vm contexts) cannot use the Function-based import; use a regular one there.
  .catch(() => import('@luxalgo/vela-pinets'))
  .then((m: any) => m.PineEngine || m.default?.PineEngine));
// Speed: one engine for the whole process, and a parsed copy of each script (re-parsing on every run cost time).
let sharedEngine: Promise<any> | null = null;
const newEngine = async () => (sharedEngine ??= loadEngine().then((PineEngine: any) => new PineEngine()).catch((e: any) => { sharedEngine = null; throw e; }));
const preparedCache = new Map<string, any>();
const sourceKey = (src: string) => `${src.length}:${createHash('sha1').update(src).digest('hex')}`;
async function prepareCached(engine: any, source: string) {
  const k = sourceKey(source);
  const hit = preparedCache.get(k);
  if (hit) return hit;
  const prepared = await engine.prepare(pineCompat(structurePanel(source)?.chart ?? source), 'srv');
  preparedCache.set(k, prepared);
  if (preparedCache.size > 8) preparedCache.delete(preparedCache.keys().next().value as string);
  return prepared;
}

// Speed: an identical request (same script, market, bars, inputs and supplied series) is answered from memory for 45 s —
// switching back to a pair/timeframe, or the browser's repeated runs on unchanged bars, then costs nothing.
/** Statistics panels (SBT model table, win-rate box) are never sent to the browser; the small status box is. */
const STATS = /WIN RATE|Total R\b|Avg R\b|\bSkipped\b|Zone R\b|TP\/Hurdle|\bTrades\b|\bBull\b[\s\S]*\bBear\b/i;
export function stripStatsTables(model: any) {
  if (!model) return model;
  model = { ...model };
  if ('trades' in model) model.trades = [];
  if (!Array.isArray(model.tables)) return model;
  const keep = model.tables.filter((t: any) => { try { return !STATS.test((t?.cells || []).flat().map((c: any) => String(c?.text ?? '')).join(' | ')); } catch { return true; } });
  return { ...model, tables: keep };
}
const resultCache = new Map<string, { at: number; out: RunOutput }>();
export const clearPineCaches = () => { resultCache.clear(); preparedCache.clear(); safePrepared.clear(); sharedCache.clear(); };
const RESULT_TTL = 45_000;
const runKey = (input: RunInput, bars: any[]) => {
  const h = createHash('sha1');
  h.update(sourceKey(input.source)); h.update(JSON.stringify([input.market, input.inputs || null, input.props || null, input.panel || null, input.panelFrame || null]));
  h.update(JSON.stringify(bars));
  const sup = input.series || {};
  for (const k of Object.keys(sup).sort()) { h.update(k); h.update(JSON.stringify(sup[k] ?? null)); }
  return h.digest('hex');
};

export interface SeriesNeed { symbol: string; timeframe: string; range: { from?: number; to?: number; limit?: number } }
export interface RunInput {
  source: string;
  market: { symbol: string; timeframe: string; symbolInfo?: any };
  bars: Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
  inputs?: Record<string, any>;
  props?: Record<string, any>;
  series?: Record<string, any[]>;
  /** Structure directions already known, by timeframe. Set by sbtDesk: the chart is then drawn with these and no extra passes run. */
  panel?: Record<string, number>;
  /** Work out the structure direction of this one timeframe (`bars` are its candles) and return only that. */
  panelFrame?: string;
}
export interface RunOutput {
  /** Names this exact result, so a chart that already shows it does not need to receive it again. */
  mark?: string;
  /** The answer to a `panelFrame` request. */
  direction?: number;
  ok: boolean;
  model?: any;
  need?: SeriesNeed[];
  warnings?: string[];
  alerts?: any[];
  retryable?: boolean;
  previewBars?: number;
  error?: string;
  line?: number | null;
  ms: number;
}

export const MAX_BARS = 5000;
/** How many candles of another timeframe the structure routine reads. */
export const panelBars = (panel: {exact:boolean}, values: Record<string,any> = {}) => panel.exact
  ? (values.useDR || values.maxScan===0 ? MAX_BARS : Math.min(MAX_BARS,300+Math.max(0,Number(values.maxScan??1000))))
  : Math.max(300,Math.min(5000,Number(values.mtfBars)||500));
const RUN_TIMEOUT_MS = 40_000;
export const seriesKey = (symbol: string, timeframe: string) => `${String(symbol).toUpperCase()}|${timeframe}`;

// Rows arrive either as objects or as compact arrays [time, open, high, low, close, volume] (half the upload).
const cleanBars = (bars: any[]) =>
  (Array.isArray(bars) ? bars : [])
    .map((b) => (Array.isArray(b)
      ? { time: Number(b[0]), open: Number(b[1]), high: Number(b[2]), low: Number(b[3]), close: Number(b[4]), volume: Number(b[5] ?? 0) }
      : { time: Number(b.time), open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume ?? 0) }))
    .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.close))
    .slice(-MAX_BARS);

/** Prepare (parse) a script and return its schema WITHOUT the source-bearing token. */
const safePrepared = new Map<string, any>();
export const cachedSettings = (source:string) => safePrepared.get(sourceKey(source));
const preparingSettings = new Map<string,Promise<any>>();
// What the script asked for (other timeframes / symbols) the last time it ran: handed to the browser with the schema, so the very
// first run already has that data and finishes in one round instead of running the whole script twice.
const needHints = new Map<string, Array<{ symbol: string; timeframe: string; range?: any }>>();
export function recordNeeds(source: string, symbol: string, need: SeriesNeed[]) {
  const k = sourceKey(source); const cur = needHints.get(k) || [];
  for (const n of need) { const t = { symbol: String(n.symbol).toUpperCase() === String(symbol).toUpperCase() ? '$SYM' : String(n.symbol), timeframe: n.timeframe, range: n.range }; if (!cur.some((c) => c.symbol === t.symbol && c.timeframe === t.timeframe)) cur.push(t); }
  needHints.set(k, cur);
}
export function needsFor(source:string, timeframe='', inputs:Record<string,any>={}) {
  const panel = structurePanel(source);
  if(panel && !panel.scanner) return panelFrames(timeframe,inputs,panel.exact).map(({tf})=>({symbol:'$SYM',timeframe:tf,range:{limit:inputs.mtfBars||500}} as SeriesNeed));
  const hints = [...(needHints.get(sourceKey(source)) || [])];
  // On cold start there is no previous run. Only hint literal, same-market
  // requests. Dynamic requests still use the engine's normal discovery path.
  for(const m of source.matchAll(/request\.security\(\s*syminfo\.tickerid\s*,\s*["'](\d{1,4}|D|W|M)["']/g)){
    if(hints.length>=8)break;
    if(!hints.some(h=>h.symbol==='$SYM' && h.timeframe===m[1]))
      hints.push({symbol:'$SYM',timeframe:m[1]});
  }
  return hints;
}
export async function prepareScript(source: string, instanceId: string) {
  const k = sourceKey(source); const hit = safePrepared.get(k); if (hit) return hit; // parsing the script is slow; the answer never changes for the same source
  const pending = preparingSettings.get(k);
  if(pending) return pending;
  const task = compileSettings(source,instanceId,k).finally(()=>preparingSettings.delete(k));
  preparingSettings.set(k,task);
  return task;
}
export async function prepareDisplaySchema(source:string) {
  const { token: _token, ...schema } = await prepareCached(await newEngine(), source);
  if (structurePanel(source)) schema.inputs = schema.inputs.filter((x:any)=>!/^ppSeries\d+$/.test(x.key));
  return schema;
}
async function compileSettings(source:string,_instanceId:string,k:string){
  // Parse in the worker that will execute this source. The source-bearing
  // token stays there. Only the serializable display schema crosses back.
  const slot = isMainThread && workerHeap >= 224 && !isMediaActive() ? pickWorker() : null;
  const safe = slot && !slot.busy
    ? await settingsInWorker(slot, source)
    : await prepareDisplaySchema(source);
  safePrepared.set(k, safe); if (safePrepared.size > 12) safePrepared.delete(safePrepared.keys().next().value as string);
  return safe;
}

export function errorLine(err: any): number | null {
  const msg = String(err?.message || err || '');
  const line = Number(err?.line ?? err?.loc?.line ?? msg.match(/line\s+(\d+)/i)?.[1] ?? NaN);
  return Number.isFinite(line) ? line : null;
}

export async function runScriptInProcess(input: RunInput): Promise<RunOutput> {
  const t0 = Date.now();
  let engine: any;
  try { engine = await newEngine(); } catch (err: any) { return { ok: false, error: `Pine engine unavailable: ${err?.message || err}`, ms: Date.now() - t0 }; }
  const supplied = input.series || {};
  const need = new Map<string, SeriesNeed>();
  const warnings: string[] = [];
  const alerts: any[] = [];
  let prepared: any;
  try {
    prepared = await prepareCached(engine, input.source);
  } catch (err: any) {
    return { ok: false, error: String(err?.message || err), line: errorLine(err), ms: Date.now() - t0 };
  }
  const bars = cleanBars(input.bars);
  if (!bars.length) return { ok: false, error: 'No bars to run on.', ms: Date.now() - t0 };
  const cacheKey = runKey(input, bars);
  const cached = resultCache.get(cacheKey);
  if (cached && Date.now() - cached.at < RESULT_TTL) return { ...cached.out, ms: Date.now() - t0 };

  const panel = structurePanel(input.source);
  let executionInputs = input.inputs;
  if (panel && input.panelFrame) {
    const out = await runScriptInProcess({source:panel.tiny,market:{...input.market,timeframe:input.panelFrame},
      bars:bars.slice(-panelBars(panel,input.inputs)) as RunInput['bars'],inputs:panel.exact ? input.inputs : {mssN:input.inputs?.mssN??2}});
    const direction = Number(out.model?.tables?.[0]?.cells?.[0]?.[0]?.text);
    return out.ok && [-1,0,1].includes(direction) ? {ok:true,direction,ms:Date.now()-t0} : {ok:false,error:'Structure unavailable',ms:Date.now()-t0};
  }
  if (panel && input.panel) {
    const values: Record<string, any> = {...input.inputs};
    for (let i=0;i<12;i++) values['ppSeries'+i]=0;
    if (panel.scanner) values.statusMode='Hide';
    for (const {tf,index} of panelFrames(input.market.timeframe,values,panel.exact))
      if ([-1,0,1].includes(input.panel[tf])) values['ppSeries'+index]=input.panel[tf];
    executionInputs = values;
  } else if (panel) {
    const values = {...input.inputs};
    for (let i=0;i<12;i++) values['ppSeries'+i]=0;
    if (panel.scanner) values.statusMode='Hide';
    const frames=panelFrames(input.market.timeframe,values,panel.exact);
    const limit=panelBars(panel,values);
    const symbol=input.market.symbol.replace(/^[^:]+:/,'');
    for(const {tf} of frames){
      if (!Object.hasOwn(supplied,seriesKey(symbol,tf)))
        need.set(tf,{symbol,timeframe:tf,range:{limit}});
    }
    if(need.size) return {ok:true,need:[...need.values()],ms:Date.now()-t0};
    for(const {tf,index} of frames){
      const history=cleanBars(supplied[seriesKey(symbol,tf)]).slice(-limit);
      if(!history.length) { warnings.push(tf+' structure unavailable'); continue; }
      const out=await runScriptInProcess({source:panel.tiny,market:{...input.market,timeframe:tf},
        bars:history,inputs:panel.exact ? input.inputs : {mssN:values.mssN??2}});
      const direction=Number(out.model?.tables?.[0]?.cells?.[0]?.[0]?.text);
      if(out.ok && [-1,0,1].includes(direction)) values['ppSeries'+index]=direction;
      else warnings.push(tf+' structure unavailable');
    }
    executionInputs=values;
  }

  const fetchSeries = async (symbol: string, timeframe: string, range: any) => {
    const key = seriesKey(symbol, timeframe);
    const rows = supplied[key];
    if (!rows) {
      need.set(key, { symbol, timeframe, range: { from: range?.from, to: range?.to, limit: range?.limit } });
      return [];
    }
    return cleanBars(rows).filter((b) => (range?.from === undefined || b.time >= range.from) && (range?.to === undefined || b.time <= range.to));
  };

  return await new Promise<RunOutput>((resolve) => {
    let model: any = null;
    let settled = false;
    const finish = (out: Omit<RunOutput, 'ms'>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { session?.stop(); } catch { /* ignore */ }
      const full = { ...out, ms: Date.now() - t0 };
      if (full.ok && !full.need) { resultCache.set(cacheKey, { at: Date.now(), out: full }); if (resultCache.size > (isMainThread ? 10 : 2)) resultCache.delete(resultCache.keys().next().value as string); }
      resolve(full);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'The script took too long to run on this many bars.' }), RUN_TIMEOUT_MS);
    let session: any;
    try {
      session = engine.execute(
        {
          prepared,
          market: { symbol: input.market.symbol, timeframe: input.market.timeframe, symbolInfo: input.market.symbolInfo },
          bars,
          getBars: () => bars,
          fetchSeries,
          inputs: executionInputs,
          props: input.props,
          mode: 'static',
          historyState: 'complete',
        } as any,
        {
          onModel: (m: any) => { model = m; },
          onWarning: (w: any) => { warnings.push(String(w?.message || w)); },
          onAlert: (a: any) => { alerts.push(a); },
          onError: (err: any) => { if (process.env.PPFX_PINE_DEBUG) console.error('PINE-ERR', err?.stack || err, JSON.stringify(err)?.slice(0, 500)); finish({ ok: false, error: String(err?.message || err), line: errorLine(err) }); },
          onDone: () => {
            if (need.size) finish({ ok: true, need: [...need.values()] });
            else finish({ ok: true, model: stripStatsTables(model), warnings, alerts: alerts.slice(-50) });
          },
        },
      );
    } catch (err: any) {
      finish({ ok: false, error: String(err?.message || err), line: errorLine(err) });
    }
  });
}


// ── Worker threads: Pine runs never block the web server (other users, charts, data keep answering).
// A small pool (one worker per spare CPU core) lets several students load the indicator at the same time instead of queueing.
import { Worker, isMainThread } from 'worker_threads';
import fs from 'fs';
import { containerMemory, isMediaActive } from '../runtimeMemory.js';
// One worker by default: each worker is a full extra JS engine (tens of MB each, up to 128 MB under load). On the 512 MB server three of them
// pushed memory over the limit and the host killed the whole app every hour or two. Bigger servers can set PPFX_PINE_WORKERS=2..3.
// Keep the single-worker budget on small hosts. On larger machines leave
// a CPU for HTTP and feeds, and keep the compiled engine warm across visits.
const resources = containerMemory();
const roomy = (resources?.limit ?? totalmem()/2**20) >= 3072 &&
  (resources?.free ?? freemem()/2**20) >= 1024;
// Full 1,200-bar SBT with W/D/H4 context can exhaust a 168 MiB old
// generation. Keep the existing low ceiling on small service containers.
export function pineWorkerHeapMiB(hostMiB: number, containerMiB?: number) {
  return Math.min(hostMiB, containerMiB ?? Infinity) >= 850 ? 256 : 112;
}
const workerHeap = pineWorkerHeapMiB(totalmem()/2**20, resources?.limit);
const defaultWorkers = roomy && availableParallelism() >= 3 ? 2 : 1;
const POOL_SIZE = Math.max(1, Math.min(3, Number(process.env.PPFX_PINE_WORKERS) || defaultWorkers));
// An idle worker is ended after this long, which returns its memory (~100+ MB resident) to the 512 MB host; the next run starts a fresh one.
// On the 512 MB host the worker used to be ended after 45 s idle, so every student's first pair/timeframe click after a short pause paid for
// a fresh engine start plus a recompile of the SBT script. Production memory sits at ~250-350 MB of 512 MB, so the worker now stays warm for
// 20 minutes, but it is released early (after 45 s) whenever free memory is low, so the host is never pushed over its limit.
const WARM_IDLE_MS = Math.max(10_000, Number(process.env.PPFX_PINE_IDLE_MS) || (roomy ? 600_000 : 1_200_000));
const LOW_MEMORY_IDLE_MS = 45_000;
const WORKER_IDLE_MS = WARM_IDLE_MS;
const memoryIsTight = () => {
  const m = containerMemory();
  return (m && m.free < 200) || (totalmem() < 1.5 * 2**30 && (process.availableMemory?.() ?? freemem()) < 160 * 2**20);
};
type Slot = { w: Worker; busy: number; idle?: ReturnType<typeof setTimeout> };
const pool: (Slot | null)[] = Array.from({ length: POOL_SIZE }, () => null);
let seq = 0;
const pending = new Map<number, { slot: Slot; done: (o: RunOutput) => void }>();
/** True when no chart is being calculated, so background preparation cannot delay a person's click. */
export const engineIdle = () => pending.size === 0 && !isMediaActive();
/** Release idle Pine engine workers during memory pressure; active evaluations are left alone. */
export async function trimIdlePineWorkers() {
  const releasing: Promise<number>[] = [];
  for (let i = 0; i < pool.length; i++) {
    const slot = pool[i];
    if (!slot || slot.busy !== 0) continue;
    clearTimeout(slot.idle);
    pool[i] = null;
    releasing.push(slot.w.terminate());
  }
  await Promise.allSettled(releasing);
}
function settingsInWorker(slot: Slot, source: string) {
  return new Promise<any>((resolve, reject) => {
    const id = ++seq;
    clearTimeout(slot.idle);
    slot.busy++;
    const watchdog = setTimeout(() => {
      if (pending.has(id)) void slot.w.terminate();
    }, 30_000);
    pending.set(id, {slot, done: result => {
      clearTimeout(watchdog);
      if (result.ok && result.model) resolve(result.model);
      else reject(new Error(result.error || 'Could not prepare indicator settings.'));
    }});
    try { slot.w.postMessage({id, prepareSource: source}); }
    catch (error) {
      clearTimeout(watchdog);
      pending.delete(id);
      slot.busy--;
      reject(error);
    }
  });
}
function slotFor(i: number): Slot | null {
  if (pool[i]) return pool[i];
  const file = path.join(process.cwd(), 'dist', 'pine-worker.cjs');
  if (!fs.existsSync(file)) return null;
  try {
    const w = new Worker(file, { resourceLimits: { maxOldGenerationSizeMb: workerHeap, maxYoungGenerationSizeMb: 12 } }); const slot: Slot = { w, busy: 0 };
    w.on('message', (m: { id: number; out: RunOutput }) => { const f = pending.get(m.id); if (f) { pending.delete(m.id); slot.busy = Math.max(0, slot.busy - 1); f.done(m.out); if (slot.busy === 0) { clearTimeout(slot.idle); slot.idle = setTimeout(() => { if (slot.busy === 0) { try { void w.terminate(); } catch { /* ignore */ } } }, memoryIsTight() ? LOW_MEMORY_IDLE_MS : WORKER_IDLE_MS); (slot.idle as any)?.unref?.(); } } });
    const fail = (why: string) => { for (const [id, f] of pending) if (f.slot === slot) { pending.delete(id); f.done({ ok: false, retryable:true, error: why, ms: 0 }); } if (pool[i] === slot) pool[i] = null; };
    w.on('error', (e) => fail(`Indicator worker error: ${e?.message || e}`));
    w.on('exit', () => fail('The indicator worker restarted — please try again.'));
    w.unref(); pool[i] = slot; return slot;
  } catch { return null; }
}
/** The least busy worker, started on demand. */
function pickWorker(): Slot | null {
  const idle = pool.find(slot => slot?.busy === 0);
  if (idle) return idle;
  let best = -1; let load = Infinity;
  for (let i = 0; i < POOL_SIZE; i++) { const l = pool[i] ? pool[i]!.busy : -1; if (l < load) { load = l; best = i; } }
  const s = slotFor(best); return s || null;
}
// Shared across all students: an identical request is answered from memory, and identical requests that arrive together share one run.
const sharedCache = new Map<string, { at: number; out: RunOutput }>();
const schedule = chartQueue<RunOutput>(POOL_SIZE, () => ({
  ok:false, retryable:true, error:'The chart engine is busy. Please retry.', ms:0
}));
const SHARED_TTL = 15 * 60_000;
export async function runScript(input: RunInput, signal?: AbortSignal, preview = false, interactive = false): Promise<RunOutput> {
  let key = ''; try { key = runKey(input, cleanBars(input.bars)); } catch { key = ''; }
  if (key) {
    const hit = sharedCache.get(key); if (hit && Date.now() - hit.at < SHARED_TTL) return { ...hit.out, ms: 0 };
  }
  // Always prefer a warm exact result. Short passes have independent keys
  // and must never populate the full history cache.
  if (preview && Array.isArray(input.bars) && input.bars.length > 360) {
    const partial = await runScript({...input, bars:input.bars.slice(-240)}, signal, false, true);
    if (partial.ok && !partial.need && partial.model)
      return {...partial, previewBars:240, alerts:[]};
    if (partial.retryable || signal?.aborted) return partial;
    // A short window can lack enough history. Fall through to the regular pass.
  }
  if (!key) return runScriptUncached(input);
  return schedule(key, async lifetime => {
    const out = await runScriptUncached(input, lifetime);
    if (out.ok && !out.need) {
      sharedCache.set(key, {at:Date.now(),out});
      if (sharedCache.size > 40) sharedCache.delete(sharedCache.keys().next().value!);
    }
    return out;
  }, signal, interactive);
}
async function runScriptUncached(input: RunInput, lifetime?: AbortSignal): Promise<RunOutput> {
  if (lifetime?.aborted) return {ok:false,retryable:true,error:'Chart changed',ms:0};
  const memory = containerMemory();
  const constrained = memory && memory.limit <= 768;
  if (constrained && (isMediaActive() || memory.free < 124 || pending.size >= 2)) {
    return { ok: false, retryable:true, error: 'The indicator engine is busy. Try again in a moment.', ms: 0 };
  }
  const slot = pickWorker();
  if (!slot) {
    if (constrained && !process.env.VERCEL) return { ok: false, retryable:true, error: 'The indicator engine is restarting. Try again in a moment.', ms: 0 };
    return runScriptInProcess(input);
  }
  const w = slot.w;
  const t0 = Date.now();
  // Watchdog: a script that hogs a worker's thread cannot time itself out, so the main thread ends that worker
  // after 100 s (the next run starts a fresh one) — otherwise one stuck run would block every later run.
  const out = await new Promise<RunOutput>((resolve) => {
    const id = ++seq; slot.busy++; clearTimeout(slot.idle);
    const dog = setTimeout(() => { if (pending.has(id)) { console.log(`[Pine] watchdog: ${input.market?.symbol} ${input.market?.timeframe} did not finish in 100 s — worker restarted`); try { void w.terminate(); } catch { /* ignore */ } } }, 100_000);
    const interrupt = () => {
      if (!pending.has(id) || slot.busy !== 1) return;
      const index = pool.indexOf(slot);
      if (index >= 0) pool[index] = null;
      void w.terminate();
    };
    lifetime?.addEventListener('abort', interrupt, {once:true});
    pending.set(id, { slot, done: (o) => { lifetime?.removeEventListener('abort', interrupt); clearTimeout(dog); resolve(o); } });
    try { w.postMessage({ id, input }); }
    catch {
      lifetime?.removeEventListener('abort', interrupt); pending.delete(id); slot.busy--; clearTimeout(dog);
      resolve({ ok: false, retryable:true, error: 'The indicator engine restarted. Try again in a moment.', ms: 0 });
    }
  });
  const ms = Date.now() - t0;
  if (out.need?.length) recordNeeds(input.source, String(input.market?.symbol || ''), out.need);
  if (ms > 1500) console.log(`[Pine] ${input.market?.symbol} ${input.market?.timeframe} · ${Array.isArray(input.bars) ? input.bars.length : 0} bars · ${ms} ms${out.need ? ' (needs series)' : ''}${out.ok ? '' : ' · ' + out.error}`);
  return out;
}
/** At boot: every worker loads the engine and compiles the published indicators, so the first student does not wait for it. */
export async function prewarmPine(sources: string[], workerCount = POOL_SIZE) {
  const bars = Array.from({ length: 60 }, (_, k) => ({ time: 1_700_000_000_000 + k * 3_600_000, open: 2000 + k, high: 2003 + k, low: 1997 + k, close: 2001 + k, volume: 100 }));
  for(const source of sources) await prepareScript(source,'ind_ppfx_sbt_levels').catch(()=>{});
  for (let i = 0; i < Math.min(workerCount, POOL_SIZE); i++) {
    const slot = slotFor(i); if (!slot) break;
    for (const source of sources) {
      await new Promise<void>((resolve) => { const id = ++seq; slot.busy++; clearTimeout(slot.idle); pending.set(id, { slot, done: (o) => { if (o?.need?.length) recordNeeds(source, 'XAUUSD', o.need); resolve(); } }); slot.w.postMessage({ id, input: { source, market: { symbol: 'XAUUSD', timeframe: '60' }, bars: bars.map((b) => ({ ...b, volume: b.volume + i })) } }); setTimeout(() => { if (pending.delete(id)) { slot.busy = Math.max(0, slot.busy - 1); resolve(); } }, 30_000); });
    }
  }
}
