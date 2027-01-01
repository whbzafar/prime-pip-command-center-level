import {confirmed,period} from './position.js'
import {watchM5} from './m5Alerts.js'
import { EventEmitter } from 'node:events';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { followTvH1, type TvBar } from '../tvFeed.js';
import { sbtFeed } from '../../src/utils/sbtMarket';
import { diffEvents, fxOpen, liveLevelEvent, toState, type LevelEvent, type PairState } from './levelEvents.js';
import { currentBar, H1, sbtStatus } from './sbtScanner.js';
import { pineStoreBackend } from '../pine/pineStore.js';
import { scanOnOracle } from './oracleHourly.js';

export const BROKER_H1_SOURCE = 'forexcom-binance-h1';

let revision = '';
// The private library can be unavailable during cold start. Never infer its version from a public scan.
export async function ensureRevision(read:()=>Promise<{version:string|null}>=sbtStatus){
  if (!revision) {
    const {version} = await read();
    if (!revision && version) selectStrategy(version);
  }
  return Boolean(revision);
}
// Trust only the configured library, never an incoming public feed or a
// temporary fallback. A concurrent admin upload wins over an in-flight read.
export async function reconcileRevision(read:()=>Promise<{version:string|null;source:string|null}>=sbtStatus){
  const before=revision;
  const current=await read();
  if(before===revision && current.source==='library' && current.version && !pineStoreBackend().startsWith('temporary'))
    selectStrategy(current.version);
}
let invalidate: (()=>void) | undefined;
export function selectStrategy(version:string) {
  if (revision === version) return;
  revision = version;
  invalidate?.();
}
export function matchesStrategy(batch:{strategyVersion?:string}) {
  return Boolean(revision) && batch.strategyVersion === revision;
}

export interface PublishedLevels {
  strategyVersion?:string;
  brokerInputs?: string;
  generatedAt: string;
  bar: number;
  pairs: PairState[];
  events: LevelEvent[];
  fresh: string[];
}

interface Snapshot {
  strategyVersion?:string;
  generatedAt: string;
  confirmedAt?: string;
  lastOracleScanAt?: string;
  oracleFreshMarkets?: number;
  oracleScanStatus?: string;
  lastOracleAttemptAt?: string;
  source: 'live-h1';
  bar: number;
  marketOpen: boolean;
  pairs: PairState[];
  events: LevelEvent[];
}

const FILE = 'sbt_live_levels.json';
const NOTICE_WINDOW_MS = 3 * 60_000;
const MAX_QUOTE_AGE_MS = 30_000;
const change = new EventEmitter().setMaxListeners(0);
const notices = new Map<string, LevelEvent>();
let snapshot: Snapshot | null = null;
let usePublished: ((batch: PublishedLevels) => boolean) | undefined;
export const getLiveLevels = () => snapshot;
export const acceptPublishedLevels = (batch: PublishedLevels) => usePublished?.(batch) ?? false;

export function onLiveLevels(listener: (state: Snapshot) => void) {
  change.on('levels', listener);
  return () => { change.off('levels', listener); };
}

export function currentH1Notices(now = Date.now()) {
  for (const [id, event] of notices) {
    if (!event.liveBar || (event.kind==='ACTIVATED'?event.time+period(event.frame):event.liveBar.time+H1) <= now) notices.delete(id);
  }
  return [...notices.values()];
}

export function onH1Notice(listener: (event: LevelEvent) => void) {
  change.on('h1-notice', listener);
}

const isFresh = (pair: PairState, hour: number) => pair.ok && !pair.stale && pair.lastCandle === hour - H1;

/** Follow prices and refresh missing H1 snapshots on Oracle when the published scan is late. */
export function startLiveLevels(deliver: (events: LevelEvent[]) => void, loadPublished: () => Promise<PublishedLevels | null>) {
  if (usePublished || process.env.VERCEL || process.env.PPFX_LIVE_SBT === '0') return;
  const disk = safeReadJsonFile<Snapshot | null>(FILE, null);
  const stored = disk && matchesStrategy(disk) ? disk : null;
  const universe = (rows:PairState[]) => rows.map(({symbol,display,market,side,score})=>({symbol,display,market,side,score,ok:false,stale:true}));
  let pairs:PairState[] = stored?.pairs ?? universe(disk?.pairs ?? []);
  let confirmedAt = stored?.confirmedAt;
  let lastOracleScanAt = stored?.lastOracleScanAt;
  let lastOracleAttemptAt = stored?.lastOracleAttemptAt;
  let oracleScanStatus = stored?.oracleScanStatus;
  const oracleMarkets = new Map<string, number>();
  const events = new Map((stored?.events ?? []).map(event => [event.id, event]));
  const waitingForPublication: LevelEvent[] = [];
  let publishTimer: ReturnType<typeof setTimeout> | undefined;
  let subscribed = '';
  let stopStreams: Array<() => void> = [];
  const quotes = new Map<string, { bar: TvBar; receivedAt: number }>();

  const publish = () => {
    if (publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = undefined;
      const now = Date.now();
      const hour = currentBar(now);
      const marketOpen = fxOpen(now);
      const log = [...events.values()].filter(event => now - event.time < 7 * 24 * H1)
        .sort((a, b) => b.time - a.time).slice(0, 500);
      events.clear();
      for (const event of log) events.set(event.id, event);
      snapshot = {
        source: 'live-h1', strategyVersion:revision, generatedAt: new Date(now).toISOString(), confirmedAt, lastOracleScanAt,
        oracleScanStatus, lastOracleAttemptAt,
        oracleFreshMarkets: pairs.filter(p => oracleMarkets.get(p.symbol) === hour && isFresh(p, hour)).length,
        bar: hour, marketOpen,
        pairs: pairs.map(pair => ({ ...pair, stale: pair.stale || (pair.ok && (pair.market === 'crypto' || marketOpen) && pair.lastCandle !== hour - H1) })),
        events: log,
      };
      safeWriteJsonFile(FILE, snapshot);
      change.emit('levels', snapshot);
      if (waitingForPublication.length) deliver(waitingForPublication.splice(0));
    }, 350);
    publishTimer.unref?.();
  };

  const record = (item: LevelEvent, deliverable: boolean) => {
    if (events.has(item.id)) return;
    const event = item.level ? { ...item, feed: sbtFeed(item.symbol) } : item;
    if(event.kind==='ACTIVATED'){
      if(!confirmed(event))return
      if(deliverable&&event.time<=Date.now()&&Date.now()<event.time+period(event.frame)){
        notices.set(event.id,event)
        change.emit('h1-notice',event)
      }
    }
    if(event.kind==='TRADE_CLOSED'||event.kind==='DEACTIVATED')for(const [id,v] of notices){
      if(v.symbol===event.symbol&&v.frame!=='M5'&&v.time<event.time&&(!event.level||v.level===event.level))notices.delete(id)
    }
    events.set(event.id, event);
    if (deliverable) waitingForPublication.push(event);
    publish();
  };

  const watch=watchM5(e=>record(e,true),p=>pairs.includes(p))
  const checkQuote = (feed: string, bar: TvBar, now: number) => {
    const hour = currentBar(now);
    if (bar.time !== hour) return;
    const pair = pairs.find(value => sbtFeed(value.symbol) === feed);
    if (!pair || !isFresh(pair, hour)) return;
    watch(pair,bar.close,now)
    for (const [level, zone] of [[1, pair.level1], [2, pair.level2]] as const) {
      if (!zone) continue;
      let event = liveLevelEvent(pair, level, zone, bar, now);
      if (!event) continue;
      // Level 2 observations belong in Announcements, independent of external trade delivery.
      if (level === 2 && event.kind === 'TOUCHED') {
        record(event, false);
        // Preserve existing, separately gated end-of-hour WhatsApp behaviour.
        if (now < hour + H1 - NOTICE_WINDOW_MS) continue;
        event = liveLevelEvent(pair, level, zone, bar, now, false);
        if (!event || event.kind !== 'TOUCHED') continue;
      } else record(event, true);
      if (event.kind !== 'TOUCHED' || now < hour + H1 - NOTICE_WINDOW_MS) continue;
      const id = [feed, level, hour].join(':');
      if (notices.has(id)) continue;
      const notice = { ...event, id, feed };
      notices.set(id, notice);
      change.emit('h1-notice', notice);
    }
  };

  const onBars = (feed: string, bars: TvBar[]) => {
    const now = Date.now();
    const hour = currentBar(now);
    const bar = bars.find(value => value.time === hour);
    if (!bar) return;
    quotes.set(feed, { bar, receivedAt: now });
    checkQuote(feed, bar, now);
  };

  const replayCurrentQuotes = () => {
    const now=Date.now();
    for(const [feed,{bar,receivedAt}] of quotes)
      if(now-receivedAt <= MAX_QUOTE_AGE_MS) checkQuote(feed,bar,now);
  };

  const subscribe = () => {
    const feeds = [...new Set(pairs.filter(pair => pair.ok && !pair.stale && (pair.level1 || pair.level2 || pair.context?.H4))
      .map(pair => sbtFeed(pair.symbol)))].sort();
    const key = feeds.join(',');
    if (key === subscribed) return;
    subscribed = key;
    for (const feed of quotes.keys()) if (!feeds.includes(feed)) quotes.delete(feed);
    stopStreams.forEach(stop => stop());
    stopStreams = [];
    for (let i = 0; i < feeds.length; i += 7) stopStreams.push(followTvH1(feeds.slice(i, i + 7), onBars));
  };

  usePublished = batch => {
    if (!matchesStrategy(batch) || batch.brokerInputs !== BROKER_H1_SOURCE || !Array.isArray(batch.pairs)) return false;
    const publishedAt = Date.parse(batch.generatedAt);
    if (!Number.isFinite(publishedAt) || publishedAt <= Date.parse(confirmedAt ?? '1970-01-01')) return true;
    confirmedAt = batch.generatedAt;
    const existing = new Map(pairs.map(pair => [pair.symbol, pair]));
    const hour = currentBar();
    pairs = batch.pairs.map(pair => {
      const fallback = existing.get(pair.symbol);
      if (isFresh(pair, hour) || !fallback || !isFresh(fallback, hour) || fallback.side !== pair.side) return pair;
      return { ...fallback, score: pair.score };
    });
    const fresh = new Set(batch.fresh);
    for (const event of batch.events) record(event, fresh.has(event.id) && Date.now() - event.time < H1);
    subscribe();
    replayCurrentQuotes();
    publish();
    return true;
  };

  const refresh = async () => {
    try {
      if (!await ensureRevision()) return;
      await reconcileRevision();
      const batch = await loadPublished();
      if (batch) acceptPublishedLevels(batch);
    } catch (error) {
      console.warn('[SBT] confirmed feed:', (error as Error).message);
    }
  };
  let lastRefresh = 0;
  const attempted = new Map<string, number>();
  let inFlight = false;
  let resumeAt = 0;
  const refreshMissing = async () => {
    const now = Date.now(), hour = currentBar(now);
    if (!revision || inFlight || now < resumeAt || now - hour < 30_000 || now - hour >= 57 * 60_000) return;
    const open = fxOpen(now);
    const missing = pairs.filter(p => (p.market === 'crypto' || open) &&
      !isFresh(p, hour) && now - (attempted.get(p.symbol) ?? 0) >= 6 * 60_000);
    // A slow symbol must not monopolize the fallback when a full scan is late.
    const pair = missing.sort((a,b) =>
      (attempted.get(a.symbol) ?? 0) - (attempted.get(b.symbol) ?? 0) ||
      Number(Boolean(b.level1 || b.level2)) - Number(Boolean(a.level1 || a.level2))
    )[0];
    if (!pair) return;
    const status = (value: string) => {
      if (oracleScanStatus !== value) { oracleScanStatus = value; publish(); }
    };
    const startedWith=revision;
    const pending = scanOnOracle(pair.symbol, hour, startedWith);
    if (typeof pending === 'string') { status(pending); return; }
    inFlight = true;
    attempted.set(pair.symbol, now);
    lastOracleAttemptAt = new Date(now).toISOString();
    status('scanning');
    try {
      const scan = await pending;
      if(startedWith!==revision)return;
      if ('stopped' in scan) { status(scan.stopped); return; }
      const result = scan.result;
      if (result.ok === false) { status(result.code); return; }
      if (result.stale || result.lastCandle !== hour - H1 || currentBar() !== hour) { status('stale-candle'); return; }
      const current = pairs.find(p => p.symbol === pair.symbol);
      if (!current || isFresh(current, hour)) { status('already-refreshed'); return; }
      const next = toState({ symbol: current.symbol, display: current.display, market: current.market, side: current.side, score: current.score }, result,current);
      pairs = pairs.map(p => p.symbol === next.symbol ? next : p);
      lastOracleScanAt = new Date().toISOString();
      status('refreshed');
      oracleMarkets.set(next.symbol, hour);
      subscribe();
      replayCurrentQuotes();
      // A multi-hour gap cannot prove that levels changed on this last candle.
      if (current.lastCandle === hour - 2 * H1) {
        for (const event of diffEvents({ [next.symbol]: current }, [next])) record(event, true);
      }
      publish();
    } catch (error) {
      status('worker-failed');
      console.warn('[SBT] Oracle hourly fallback:', (error as Error).message);
    } finally {
      inFlight = false;
      // Leave CPU and memory for interactive charts between background processes.
      // The regular timer resumes scans without a second competing timer.
      resumeAt = Date.now() + 25_000;
    }
  };
  invalidate=()=>{
    pairs=universe(pairs);
    confirmedAt=undefined; lastOracleScanAt=undefined;
    oracleMarkets.clear(); attempted.clear(); quotes.clear(); notices.clear(); events.clear();
    waitingForPublication.length=0; snapshot=null;
    subscribe(); publish();
  };
  if (pairs.length) { subscribe(); publish(); }
  setInterval(() => {
    const now = Date.now();
    currentH1Notices(now);
    if (now < currentBar(now) + H1 - NOTICE_WINDOW_MS) return;
    for (const [feed, { bar, receivedAt }] of quotes) {
      if (now - receivedAt <= MAX_QUOTE_AGE_MS) checkQuote(feed, bar, now);
    }
  }, 1000).unref?.();
  setTimeout(() => void refresh(), 3000).unref?.();
  setInterval(() => void refreshMissing(), 42_000).unref?.();
  setInterval(() => {
    if (snapshot && snapshot.bar !== currentBar()) publish();
    // The hourly job delivers its result here itself. Reading the 300 KB file again every minute is only for the hour that is still missing.
    if (Date.parse(confirmedAt ?? '1970-01-01') >= currentBar() && Date.now() - lastRefresh < 10 * 60_000) return;
    lastRefresh = Date.now();
    void refresh();
  }, 60_000).unref?.();
}
