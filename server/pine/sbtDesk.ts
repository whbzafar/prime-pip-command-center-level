/**
 * ONE DESK FOR EVERY SBT CALCULATION
 *
 * The private indicator takes seconds of processor time and the free server has one small core, which everything else in the
 * terminal shares. Until now every open chart asked for the complete calculation again every 20 seconds, and each of those
 * repeated the whole strategy once more per row of the structure panel. This desk makes sure work is done once:
 *
 *  1. An answer that is still right is given again at once, to everyone who is entitled to it. It stops being right when a
 *     candle closes, when a structure direction changes, or when it has reached an age that depends on what a run costs.
 *  2. People who look at the same chart share one calculation.
 *  3. The structure panel uses directions that are already known (panelBoard) and has the others worked out one by one.
 *  4. A chart that is opened shows something immediately: the last result of this candle, or a short calculation, and then
 *     its own drawings before the panel is complete.
 *
 * `scope` decides who shares. It is the broker feed only when the candles were checked against the server's own copy; candles
 * that merely came from a browser stay with that person, so nobody can put a made-up drawing on another student's chart.
 */
import { createHash } from 'node:crypto';
import { createPanelBoard, type FrameRequest } from './panelBoard.js';
import { panelBars, runScript, seriesKey, type RunInput, type RunOutput, type SeriesNeed } from './pineRunner.js';
import { panelFrames, structurePanel } from './structurePanel.js';

export type Stage = 'ready' | 'preview' | 'structure';
export interface DeskOptions {
  scope: string;
  signal?: AbortSignal;
  /** This person is waiting for a first picture. */
  first?: boolean;
  /** Called with provisional drawings before the final answer. */
  paint?: (model: any, stage: Stage, bars: number) => void;
  /** A quick pass over the last 240 candles is welcome. */
  preview?: boolean;
  /** Something is on the chart already. */
  painted?: boolean;
}
export interface DeskDeps {
  run: (input: RunInput, signal?: AbortSignal, interactive?: boolean) => Promise<RunOutput>;
  now: () => number;
  /** A complete result made from the server's own candles. */
  keep?: (input: RunInput, scope: string, model: any) => void;
  /** Directions changed: a good moment to save them. */
  changed?: () => void;
}
interface Result { mark: string; sig: string; panel: string; at: number; ms: number; last: number; model: any }

const SHORT = 240;
const MAX_RESULTS = 36;
const num = (b: any, i: number, name: string) => Number(Array.isArray(b) ? b[i] : b?.[name]);
const timeOf = (b: any) => num(b, 0, 'time');
const sorted = (o: Record<string, any> = {}) => Object.keys(o).sort().map(k => [k, o[k]]);
const digest = (v: unknown) => createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('base64url');

/** How long a live chart keeps a result before the forming candle is looked at again: a fixed share of the processor, whatever a run costs. */
export function holdFor(ms: number, charts = 1) {
  return Math.min(300_000, Math.max(20_000, ms * 8 * Math.max(1, charts / 2)));
}

export function createSbtDesk(deps: DeskDeps, board = createPanelBoard(deps.now)) {
  const results = new Map<string, Result>();
  const leads = new Map<string, { at: number; input: RunInput }>();
  const asked = new Map<string, number>();
  const sourceIds = new Map<string, string>();
  const sourceId = (source: string) => {
    let id = sourceIds.get(source);
    if (!id) { if (sourceIds.size > 6) sourceIds.clear(); sourceIds.set(source, id = digest(source)); }
    return id;
  };
  const chartKey = (i: RunInput, scope: string) => digest([sourceId(i.source), scope, i.market.symbol.toUpperCase(), i.market.timeframe,
    i.market.symbolInfo ?? null, sorted(i.inputs), sorted(i.props)]);
  /** Closed candles only: the forming one may differ by a few ticks between two people. */
  const closedSig = (bars: any[]) => digest(bars.slice(0, -1).map(b => [timeOf(b), num(b, 1, 'open'), num(b, 2, 'high'), num(b, 3, 'low'), num(b, 4, 'close')].join()).join(';') + '|' + timeOf(bars[bars.length - 1]));

  function frameRequests(input: RunInput, scope: string): { frames: FrameRequest[]; need: SeriesNeed[] } {
    const panel = structurePanel(input.source);
    if (!panel) return { frames: [], need: [] };
    const values: Record<string, any> = { ...input.inputs, ...(panel.scanner ? { statusMode: 'Hide' } : {}) };
    const limit = panelBars(panel, values);
    const symbol = input.market.symbol.replace(/^[^:]+:/, '');
    const frames: FrameRequest[] = []; const need: SeriesNeed[] = [];
    const inputs = panel.exact ? { ...input.inputs } : { mssN: input.inputs?.mssN ?? 2 };
    for (const { tf } of panelFrames(input.market.timeframe, values, panel.exact)) {
      const rows = input.series?.[seriesKey(symbol, tf)];
      if (!rows) need.push({ symbol, timeframe: tf, range: { limit } });
      else if (rows.length >= 3) frames.push({ scope, symbol, tf, inputs, script: sourceId(input.source), rows: rows.slice(-limit) });
    }
    return { frames, need };
  }
  const known = (frames: FrameRequest[]) => {
    const out: Record<string, number> = {};
    for (const f of frames) { const s = board.state(f); if (s.status !== 'missing') out[f.tf] = s.direction!; }
    return out;
  };
  const workOut = async (f: FrameRequest, input: RunInput, signal?: AbortSignal, interactive = false) => {
    const out = await deps.run({ source: input.source, market: input.market, bars: f.rows, inputs: input.inputs, panelFrame: f.tf }, signal, interactive);
    if (out.ok && typeof out.direction === 'number' && board.put(f, out.direction)) deps.changed?.();
    return out;
  };

  // Directions that are used but were looked at a while ago, one after another and behind everybody who is waiting.
  const queue = new Map<string, () => Promise<unknown>>();
  let working = false;
  async function later() {
    if (working) return;
    working = true;
    try {
      while (queue.size) {
        const [key, job] = queue.entries().next().value!;
        await job().catch(() => undefined);
        queue.delete(key);
      }
    } finally { working = false; }
  }
  const lookAgain = (frames: FrameRequest[], input: RunInput) => {
    for (const f of frames) {
      const key = board.key(f);
      if (board.state(f).status === 'aging' && !queue.has(key) && queue.size < 24) queue.set(key, () => board.state(f).status === 'good' ? Promise.resolve() : workOut(f, input));
    }
    void later();
  };

  async function calculate(request: RunInput, o: DeskOptions): Promise<RunOutput> {
    const t0 = deps.now();
    if (!Array.isArray(request.bars) || request.bars.length < 3) return deps.run(request, o.signal, o.first);
    const id = chartKey(request, o.scope);
    const sig = closedSig(request.bars);
    const last = timeOf(request.bars[request.bars.length - 1]);
    const before = timeOf(request.bars[request.bars.length - 2]);

    // The same chart is being calculated for somebody else: use exactly the same candles, so the runs below become one run.
    const leadKey = id + sig;
    const lead = leads.get(leadKey);
    const input = lead && t0 - lead.at < 30_000 ? lead.input : request;
    if (input === request) {
      leads.delete(leadKey); leads.set(leadKey, { at: t0, input });
      if (leads.size > 12) leads.delete(leads.keys().next().value!);
    }
    const { frames, need } = frameRequests(input, o.scope);
    const panelSig = () => JSON.stringify(known(frames));
    asked.delete(id); asked.set(id, t0);
    for (const [k, at] of asked) { if (t0 - at > 120_000) asked.delete(k); else break; }

    const have = results.get(id);
    if (have && !need.length && have.sig === sig && have.panel === panelSig() && t0 - have.at < holdFor(have.ms, asked.size)) {
      lookAgain(frames, input);
      return { ok: true, model: have.model, mark: have.mark, ms: 0 };
    }
    let painted = o.painted === true;
    const paint = (model: any, stage: Stage, bars: number) => { if (model && o.paint && !o.signal?.aborted) { painted = true; o.paint(model, stage, bars); } };
    if (!painted && have && (have.last === last || have.last === before)) paint(have.model, 'ready', input.bars.length);
    if (need.length) return { ok: true, need, ms: deps.now() - t0 };

    const hasPanel = frames.length > 0;
    if (!painted && o.paint && o.preview && input.bars.length > 360) {
      const short = await deps.run({ ...input, bars: input.bars.slice(-SHORT), ...(hasPanel ? { panel: known(frames) } : {}) }, o.signal, true);
      if (o.signal?.aborted) return { ok: false, retryable: true, ms: deps.now() - t0 };
      if (short.ok && !short.need && short.model) paint(short.model, 'preview', SHORT);
      else if (short.retryable) return short;
    }
    const missing = frames.filter(f => board.state(f).status === 'missing');
    let own: RunOutput | undefined; let ownPanel = '';
    const shown = (d: Record<string, number>) => JSON.stringify(frames.map(f => d[f.tf] ?? 0));
    if (missing.length) {
      // The chart's own drawings do not depend on the panel being complete, so they are not kept waiting for it.
      if (o.paint) {
        const first = known(frames); ownPanel = shown(first);
        own = await deps.run({ ...input, panel: first }, o.signal, o.first);
        if (!own.ok || own.need?.length || o.signal?.aborted) return own.ok && o.signal?.aborted ? { ok: false, retryable: true, ms: own.ms } : own;
        paint(own.model, 'structure', input.bars.length);
      }
      for (const f of missing) {
        if (o.signal?.aborted) return { ok: false, retryable: true, ms: deps.now() - t0 };
        if (board.state(f).status === 'missing') await workOut(f, input, o.signal, o.first);
      }
    }
    const directions = known(frames);
    const started = deps.now();
    // Nothing in the panel turned out different from what was drawn a moment ago: that drawing is the answer.
    let out = own && ownPanel === shown(directions) ? own
      : await deps.run({ ...input, ...(hasPanel ? { panel: directions } : {}) }, o.signal, o.first && !painted);
    if (out.ok && !out.need?.length && out.model) {
      const unfinished = frames.some(f => board.state(f).status === 'missing');
      results.delete(id);
      // A panel row that could not be read is tried again on the next update instead of being kept.
      if (!unfinished) {
        const mark = digest(id + sig + deps.now()).slice(0, 16);
        out = { ...out, mark };
        results.set(id, { mark, sig, panel: JSON.stringify(directions), at: deps.now(), ms: Math.max(out.ms || 0, deps.now() - started), last, model: out.model });
        if (results.size > MAX_RESULTS) results.delete(results.keys().next().value!);
        deps.keep?.(input, o.scope, out.model);
      }
      lookAgain(frames, input);
    }
    return out;
  }
  return { calculate, board, size: () => results.size, idle: () => !working };
}

export const sbtBoard = createPanelBoard();
let keep: DeskDeps['keep'];
let changed: DeskDeps['changed'];
/** Set by the stored results (sbtSnapshots): kept apart so that module can use this desk as well. */
export const onDeskResult = (k: typeof keep, c?: typeof changed) => { keep = k; changed = c; };
export const sbtDesk = createSbtDesk({
  run: (input, signal, interactive) => runScript(input, signal, false, interactive),
  now: Date.now,
  keep: (...args) => keep?.(...args),
  changed: () => changed?.(),
}, sbtBoard);
