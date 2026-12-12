import { EventEmitter } from 'node:events';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { followTvH1, type TvBar } from '../tvFeed.js';
import { sbtFeed } from '../../src/utils/sbtMarket';
import { fxOpen, liveLevelEvent, type LevelEvent, type PairState } from './levelEvents.js';
import { currentBar, H1 } from './sbtScanner.js';

export const BROKER_H1_SOURCE = 'forexcom-binance-h1';

export interface PublishedLevels {
  brokerInputs?: string;
  generatedAt: string;
  bar: number;
  pairs: PairState[];
  events: LevelEvent[];
  fresh: string[];
}

interface Snapshot {
  generatedAt: string;
  confirmedAt?: string;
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
    if (!event.liveBar || event.liveBar.time + H1 <= now) notices.delete(id);
  }
  return [...notices.values()];
}

export function onH1Notice(listener: (event: LevelEvent) => void) {
  change.on('h1-notice', listener);
}

/** The web host follows prices. The existing scheduled job evaluates the private strategy on closed bars. */
export function startLiveLevels(deliver: (events: LevelEvent[]) => void, loadPublished: () => Promise<PublishedLevels | null>) {
  if (usePublished || process.env.VERCEL || process.env.PPFX_LIVE_SBT === '0') return;
  const stored = safeReadJsonFile<Snapshot | null>(FILE, null);
  let pairs = stored?.pairs ?? [];
  let confirmedAt = stored?.confirmedAt;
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
        source: 'live-h1', generatedAt: new Date(now).toISOString(), confirmedAt, bar: hour, marketOpen,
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
    events.set(event.id, event);
    if (deliverable) waitingForPublication.push(event);
    publish();
  };

  const checkQuote = (feed: string, bar: TvBar, now: number) => {
    const hour = currentBar(now);
    if (bar.time !== hour) return;
    const pair = pairs.find(value => sbtFeed(value.symbol) === feed);
    if (!pair?.ok || pair.stale || pair.lastCandle !== hour - H1) return;
    for (const [level, zone] of [[1, pair.level1], [2, pair.level2]] as const) {
      if (!zone) continue;
      const event = liveLevelEvent(pair, level, zone, bar, now);
      if (!event) continue;
      record(event, true);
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

  const subscribe = () => {
    const feeds = [...new Set(pairs.filter(pair => pair.ok && !pair.stale && (pair.level1 || pair.level2))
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
    if (batch.brokerInputs !== BROKER_H1_SOURCE || !Array.isArray(batch.pairs)) return false;
    const publishedAt = Date.parse(batch.generatedAt);
    if (!Number.isFinite(publishedAt) || publishedAt <= Date.parse(confirmedAt ?? '1970-01-01')) return true;
    confirmedAt = batch.generatedAt;
    pairs = batch.pairs;
    const fresh = new Set(batch.fresh);
    for (const event of batch.events) record(event, fresh.has(event.id) && Date.now() - event.time < H1);
    subscribe();
    publish();
    return true;
  };

  const refresh = async () => {
    try {
      const batch = await loadPublished();
      if (batch) acceptPublishedLevels(batch);
    } catch (error) {
      console.warn('[SBT] confirmed feed:', (error as Error).message);
    }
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
  setInterval(() => {
    if (snapshot && snapshot.bar !== currentBar()) publish();
    void refresh();
  }, 60_000).unref?.();
}
