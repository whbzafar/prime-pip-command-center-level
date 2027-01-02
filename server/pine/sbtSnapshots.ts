/**
 * READY SBT RESULTS
 *
 * The SBT calculation takes seconds, so the finished drawing for the gold chart is prepared ahead of a click:
 * after each new candle the server runs the unchanged script once on its own broker candles and keeps only the result.
 * A chart request is then answered at once with that result while the normal calculation for the live candle still follows.
 *
 *  - one calculation at a time, only while the chart engine is free and memory allows it (results are small; engines are not);
 *  - only results made from the SERVER's candles are shared. Candles posted by a browser never enter this store;
 *  - a result is served only for the same script version, feed, timeframe and settings, and only while it is at most one candle old.
 */
import { createHash } from 'node:crypto';
import { freemem, totalmem } from 'node:os';
import { existsSync, promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { getDataDir } from '../dataPath.js';
import { brokerContext } from './brokerContext.js';
import { cachedTvBars } from '../tvFeed.js';
import { engineIdle, needsFor, type RunInput, type RunOutput } from './pineRunner.js';
import { onDeskResult, sbtBoard, sbtDesk } from './sbtDesk.js';

export const READY_BARS = 1200;
const GOLD_FEED = /^[A-Z0-9_]+:XAUUSD$/;
/** Every market somebody opens keeps its last result (about 80 KB each); only gold is also prepared without anyone asking. */
const FEED = /^[A-Z0-9_.!&-]+:[A-Z0-9_.!&-]+$/;
const KEEP = 36;
const MINUTE = 60_000;
/** Rare candles first: they are the cheapest to keep ready. */
const FRAMES = ['60', '240', 'D', 'W', 'M', '30', '15'];
const FAST_FRAMES = ['5', '3', '1'];
const SPAN: Record<string, number> = { '1': 1, '3': 3, '5': 5, '15': 15, '30': 30, '60': 60, '240': 240, D: 1440, W: 10_080, M: 44_640 };

/** How people actually open the chart: feed, settings and symbol details, learnt from real requests. */
export interface Recipe { feed: string; ticker: string; symbolInfo?: any; inputs: Record<string, any>; props: Record<string, any> }
interface Ready { at: number; barTimes: [number, number]; model: any }
interface Seen { recipe: Recipe; users: string[]; at: number }
/** A chart (pair and timeframe) that people open, so its next candle can be prepared like gold's. */
interface Opened { recipe: Recipe; tf: string; n: number; at: number }
const OFTEN = 10;
const OPENED_FRAMES = new Set(['60', '240', 'D', 'W']);
type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };

const hash = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('hex');
const sorted = (o: Record<string, any> = {}) => Object.keys(o).sort().map(k => [k, o[k]]);
const recipeKey = (r: Recipe) => hash([r.feed, r.ticker, r.symbolInfo ?? null, sorted(r.inputs), sorted(r.props)]);

export interface Deps {
  bars: (feed: string, tf: string, count: number) => Promise<Bar[]>;
  run: (input: RunInput, feed: string) => Promise<RunOutput>;
  context: typeof brokerContext;
  idle: () => boolean;
  roomy: () => boolean;
  now: () => number;
  load: () => any;
  save: (data: any) => void;
}
const file = () => path.join(getDataDir(), 'sbt-ready.json');
let saving: Promise<void> = Promise.resolve();
const live: Deps = {
  bars: (feed, tf, count) => cachedTvBars(feed, tf, count),
  run: (input, feed) => sbtDesk.calculate(input, { scope: feed }),
  context: brokerContext,
  idle: () => engineIdle() && freemem() > 180 * 2 ** 20,
  roomy: () => totalmem() >= 3 * 2 ** 30,
  now: Date.now,
  load: () => existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : null,
  save: data => {
    // Compact and asynchronous: the results are too large for the shared pretty-printing helper on a 1 GB host.
    const text = JSON.stringify(data);
    saving = saving.then(async () => {
      await fs.writeFile(file() + '.next', text, { mode: 0o600 });
      await fs.rename(file() + '.next', file());
    }).catch(() => { /* the memory copy still works */ });
  },
};

export function createReadyResults(deps: Deps = live) {
  const ready = new Map<string, Ready>();
  const seen = new Map<string, Seen>();
  const tried = new Map<string, number>();
  const opened = new Map<string, Opened>();
  let loaded = false;
  let working = false;
  const id = (source: string, tf: string, r: Recipe) => hash([hash(source), tf, recipeKey(r)]);

  function restore() {
    if (loaded) return;
    loaded = true;
    try {
      const saved = deps.load();
      for (const [k, v] of saved?.ready ?? []) if (v?.model && Array.isArray(v.barTimes)) ready.set(k, v);
      for (const [k, v] of saved?.opened ?? []) if (v?.recipe && FEED.test(v.recipe.feed) && OPENED_FRAMES.has(v.tf)) opened.set(k, v);
      for (const [k, v] of saved?.seen ?? []) if (v?.recipe && GOLD_FEED.test(v.recipe.feed)) seen.set(k, v);
    } catch { /* start empty */ }
  }
  const persist = () => { try { deps.save({ ready: [...ready], seen: [...seen], opened: [...opened] }); } catch { /* memory copy still works */ } };

  /** Remember a real chart's settings so the prepared result matches what people open. */
  function learn(recipe: Recipe, user: string, tf?: string) {
    if (tf && OPENED_FRAMES.has(tf) && FEED.test(recipe.feed) && JSON.stringify(recipe).length < 20_000) {
      restore();
      const key = hash([recipeKey(recipe), tf]); const old = opened.get(key);
      opened.delete(key); opened.set(key, { recipe, tf, n: (old?.n ?? 0) + 1, at: deps.now() });
      if (opened.size > 60) opened.delete(opened.keys().next().value!);
    }
    if (!GOLD_FEED.test(recipe.feed) || JSON.stringify(recipe).length > 20_000) return;
    restore();
    const key = recipeKey(recipe);
    const old = seen.get(key);
    seen.delete(key);
    seen.set(key, { recipe, at: deps.now(), users: [...new Set([...(old?.users ?? []), hash(user).slice(0, 12)])].slice(-20) });
    if (seen.size > 12) seen.delete(seen.keys().next().value!);
    if (!old) persist();
  }

  function find(source: string, tf: string, recipe: Recipe, bars: any[]) {
    if (!FEED.test(recipe.feed) || !Array.isArray(bars) || bars.length < 2) return null;
    restore();
    const hit = ready.get(id(source, tf, recipe));
    if (!hit) return null;
    const time = (b: any) => Number(Array.isArray(b) ? b[0] : b?.time);
    const last = hit.barTimes[1];
    // Same candle as the chart, or the one that has just closed. Anything older is recalculated normally.
    return last === time(bars[bars.length - 1]) || last === time(bars[bars.length - 2]) ? hit : null;
  }

  /** Keep the result of a real chart, so the next person who opens it sees it at once, also after a restart. */
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function remember(source: string, tf: string, recipe: Recipe, bars: any[], model: any) {
    if (!FEED.test(recipe.feed) || !model || bars.length < 2 || !SPAN[tf]) return;
    restore();
    const time = (b: any) => Number(Array.isArray(b) ? b[0] : b?.time);
    const key = id(source, tf, recipe);
    ready.delete(key);
    ready.set(key, { at: deps.now(), barTimes: [time(bars[0]), time(bars[bars.length - 1])], model });
    while (ready.size > KEEP) ready.delete(ready.keys().next().value!);
    if (!saveTimer) { saveTimer = setTimeout(() => { saveTimer = undefined; persist(); }, 90_000); saveTimer.unref?.(); }
  }

  /** The settings most people use (then the most recent). */
  const favourite = () => [...seen.values()].filter(s => deps.now() - s.at < 14 * 86_400_000)
    .sort((a, b) => b.users.length - a.users.length || b.at - a.at)[0]?.recipe;

  /** Prepare at most one timeframe. Returns the timeframe worked on, or null when nothing was due. */
  async function step(source: string): Promise<string | null> {
    restore();
    const recipe = favourite();
    if (working || !deps.idle()) return null;
    const now = deps.now();
    const often = [...opened.values()].filter(o => now - o.at < 3 * 86_400_000).sort((a, b) => b.n - a.n || b.at - a.at).slice(0, OFTEN);
    const jobs = [...(recipe ? (deps.roomy() ? [...FRAMES, ...FAST_FRAMES] : FRAMES).map(tf => ({ recipe, tf })) : []), ...often];
    if (!jobs.length) return null;
    working = true;
    try {
      for (const { recipe, tf } of jobs) {
        const key = id(source, tf, recipe);
        const span = SPAN[tf] * MINUTE;
        const have = ready.get(key);
        if (have && now < have.barTimes[1] + span) continue; // its candle is still open
        // Closed market or a failed read: look again later instead of every few seconds.
        if (now - (tried.get(key) ?? -Infinity) < Math.min(5 * MINUTE, span / 2)) continue;
        tried.set(key, now);
        const rows = (await deps.bars(recipe.feed, tf, READY_BARS)).slice(-READY_BARS);
        if (rows.length < 2) continue;
        const last = rows[rows.length - 1].time;
        if (have && have.barTimes[1] === last) continue; // no new candle (weekend, holiday)
        const series = await deps.context(recipe.feed, recipe.ticker, needsFor(source, tf, recipe.inputs), {});
        const out = await deps.run({
          source, bars: rows, series, inputs: recipe.inputs, props: recipe.props,
          market: { symbol: recipe.ticker, timeframe: tf, symbolInfo: recipe.symbolInfo },
        }, recipe.feed);
        if (!out.ok || out.need?.length || !out.model) return tf;
        ready.delete(key);
        ready.set(key, { at: deps.now(), barTimes: [rows[0].time, last], model: out.model });
        while (ready.size > KEEP) ready.delete(ready.keys().next().value!);
        persist();
        return tf;
      }
      return null;
    } catch { return null; } finally { working = false; }
  }
  return { learn, find, step, remember, size: () => ready.size };
}

export const readyResults = createReadyResults();

let timer: ReturnType<typeof setInterval> | undefined;
/** PPFX_SBT_READY=0 switches the preparation off. */
export function startReadyResults(source: () => Promise<string | undefined>) {
  if (timer || process.env.PPFX_SBT_READY === '0' || process.env.VITEST) return;
  const board = path.join(getDataDir(), 'sbt-panel.json');
  try { if (existsSync(board)) sbtBoard.restore(JSON.parse(readFileSync(board, 'utf8'))); } catch { /* worked out again when needed */ }
  let boardTimer: ReturnType<typeof setTimeout> | undefined;
  onDeskResult((input, scope, model) => readyResults.remember(input.source, input.market.timeframe,
    { feed: scope, ticker: input.market.symbol, symbolInfo: input.market.symbolInfo, inputs: input.inputs || {}, props: input.props || {} }, input.bars, model),
  () => {
    boardTimer ??= setTimeout(() => {
      boardTimer = undefined;
      void fs.writeFile(board + '.next', JSON.stringify(sbtBoard.save()), { mode: 0o600 }).then(() => fs.rename(board + '.next', board)).catch(() => undefined);
    }, 60_000);
    boardTimer.unref?.();
  });
  timer = setInterval(() => {
    void source().then(s => s ? readyResults.step(s) : null).catch(() => null);
  }, 10_000);
  timer.unref?.();
}
