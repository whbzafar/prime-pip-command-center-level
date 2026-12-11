import { EventEmitter } from 'node:events';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { getSnapshot } from '../macro/macroService.js';
import { followTvH1, type TvBar } from '../tvFeed.js';
import { sbtFeed } from '../../src/utils/sbtMarket';
import { fundamentalUniverse, type MarketSetup } from './fundamentalUniverse.js';
import { diffEvents, fxOpen, liveLevelEvent, toState, type LevelEvent, type PairState } from './levelEvents.js';
import { currentBar, H1, sbtConfigured, scanSymbol } from './sbtScanner.js';

interface Snapshot {
  generatedAt: string;
  source: 'live-h1';
  bar: number;
  marketOpen: boolean;
  pairs: PairState[];
  events: LevelEvent[];
}

const FILE = 'sbt_live_levels.json';
const change = new EventEmitter().setMaxListeners(0);
let snapshot: Snapshot | null = null;
export const getLiveLevels = () => snapshot;
export function onLiveLevels(listener: (state: Snapshot) => void) {
  change.on('levels', listener);
  return () => { change.off('levels', listener); };
}

let started = false;
export function startLiveLevels(deliver: (events: LevelEvent[]) => void) {
  if (started || process.env.VERCEL || process.env.PPFX_LIVE_SBT === '0') return;
  started = true;
  const stored = safeReadJsonFile<Snapshot | null>(FILE, null);
  const pairs = new Map((stored?.pairs ?? []).map(pair => [pair.symbol, pair]));
  const events = new Map((stored?.events ?? []).map(event => [event.id, event]));
  let markets = new Map<string, MarketSetup>();
  let feedKey = '';
  let stopStreams: Array<() => void> = [];
  let publishTimer: ReturnType<typeof setTimeout> | undefined;
  const waitingForPublication: LevelEvent[] = [];

  const publish = () => {
    if (publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = undefined;
      const now = Date.now();
      const log = [...events.values()].filter(event => now - event.time < 7 * 24 * H1)
        .sort((a, b) => b.time - a.time).slice(0, 500);
      events.clear();
      for (const event of log) events.set(event.id, event);
      snapshot = {
        source: 'live-h1', generatedAt: new Date(now).toISOString(), bar: currentBar(now), marketOpen: fxOpen(now),
        pairs: [...pairs.values()].filter(pair => markets.has(pair.symbol)),
        events: log,
      };
      safeWriteJsonFile(FILE, snapshot);
      change.emit('levels', snapshot);
      if (waitingForPublication.length) deliver(waitingForPublication.splice(0));
    }, 350);
    publishTimer.unref?.();
  };

  const record = (items: LevelEvent[]) => {
    const fresh = items.filter(event => !events.has(event.id));
    for (const event of fresh) events.set(event.id, { ...event, feed: sbtFeed(event.symbol) });
    if (fresh.length) {
      waitingForPublication.push(...fresh.map(event => events.get(event.id)!));
      publish();
    }
  };

  const pending = new Map<string, number>();
  const lastAttempt = new Map<string, { bar: number; at: number }>();
  const livePrices = new Map<string, TvBar>();
  let scanning = false;
  const drain = async () => {
    if (scanning) return;
    scanning = true;
    try {
      while (pending.size) {
        // Focus on pairs which have already touched a level before checking the rest.
        const approaching = [...events.values()].filter(event => Date.now() - event.time < H1 &&
          (event.kind === 'APPROACHING' || event.kind === 'TOUCHED'));
        const next = approaching.find(event => pending.has(event.symbol))?.symbol ?? pending.keys().next().value!;
        const hour = pending.get(next)!;
        pending.delete(next);
        const meta = markets.get(next);
        if (!meta) continue;
        lastAttempt.set(next, { bar: hour, at: Date.now() });
        const scan = await scanSymbol(next, hour);
        const current = toState(meta, scan);
        const before = pairs.get(next);
        if (!current.ok && before?.ok && (before.lastCandle ?? 0) >= hour - 2 * H1) {
          pairs.set(next, { ...before, stale: true, error: current.error });
        } else {
          if (current.ok && !current.stale && current.lastCandle === hour - H1) {
            const changes = diffEvents(before ? { [next]: before } : {}, [current]);
            for (const level of [1, 2] as const) {
              const key = level === 1 ? 'level1' : 'level2';
              const zone = current[key];
              if (zone && [...changes, ...events.values()].some(event =>
                event.kind === 'DEACTIVATED' && event.symbol === next && event.level === level && event.side === current.side &&
                event.zoneBottom === zone.bottom && event.zoneTop === zone.top)) current[key] = null;
            }
            record(changes.filter(event => Date.now() - event.time < H1));
          }
          pairs.set(next, current);
        }
        publish();
      }
    } catch (error) {
      console.warn('[SBT] live scan:', (error as Error).message);
    } finally {
      scanning = false;
    }
  };

  const onBars = (symbol: string, bars: TvBar[]) => {
    const bar = bars.reduce((latest, item) => item.time >= latest.time ? item : latest);
    livePrices.set(symbol, bar);
    const saved = pairs.get(symbol);
    const meta = markets.get(symbol);
    if (!meta) return;
    const hour = currentBar();
    const forming = bar.time === hour;
    if (!forming && (bar.time !== hour - H1 || Date.now() - hour < 5000)) return;
    if (saved?.lastCandle === hour - H1 && !saved.stale) {
      if (!forming) return;
      for (const [level, zone] of [[1, saved.level1], [2, saved.level2]] as const) {
        if (!zone) continue;
        const event = liveLevelEvent(saved, level, zone, bar, Date.now());
        if (event) record([event]);
      }
      return;
    }
    const attempt = lastAttempt.get(symbol);
    if (!pending.has(symbol) && (!attempt || attempt.bar !== hour || Date.now() - attempt.at > 60_000)) {
      pending.set(symbol, hour);
      void drain();
    }
  };

  let refreshing = false;
  const refresh = async () => {
    if (refreshing) return;
    refreshing = true;
    try {
      if (!await sbtConfigured()) return;
      const universe = fundamentalUniverse(await getSnapshot(5 * 60_000));
      if (!universe.length) return;
      markets = new Map(universe.map(meta => [meta.symbol, meta]));
      for (const meta of universe) {
        const old = pairs.get(meta.symbol);
        if (!old) pairs.set(meta.symbol, { ...meta, ok: false, error: 'Waiting for the current H1 feed.' });
        else if (old.side !== meta.side) pairs.set(meta.symbol, { ...old, ...meta, stale: true });
      }
      const symbols = new Map(universe.map(meta => [sbtFeed(meta.symbol), meta.symbol]));
      const key = [...symbols.keys()].sort().join(',');
      if (key !== feedKey) {
        stopStreams.forEach(stop => stop());
        stopStreams = [];
        feedKey = key;
        const feeds = [...symbols.keys()];
        for (let i = 0; i < feeds.length; i += 7) {
          stopStreams.push(followTvH1(feeds.slice(i, i + 7), (feed, bars) => {
            const symbol = symbols.get(feed);
            if (symbol) onBars(symbol, bars);
          }));
        }
      }
      publish();
    } catch (error) {
      console.warn('[SBT] live feed:', (error as Error).message);
    } finally {
      refreshing = false;
    }
  };
  setTimeout(() => void refresh(), 15_000).unref?.();
  setInterval(() => void refresh(), 5 * 60_000).unref?.();
  setInterval(() => {
    for (const [symbol, bar] of livePrices) if (bar.time >= currentBar() - H1) onBars(symbol, [bar]);
    if (pending.size) void drain();
  }, 5000).unref?.();
}
