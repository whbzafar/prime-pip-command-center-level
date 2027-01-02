/**
 * STRUCTURE PANEL DIRECTIONS
 *
 * The SBT status panel shows the structure of up to twelve timeframes. Each one is a complete pass of the private script over
 * that timeframe's own candles, so a single chart used to cost about six full calculations, and it paid them again on every
 * live update. The direction of a timeframe does not depend on the chart that is open: it changes when one of its candles
 * closes, or when its forming candle breaks a level. This board keeps each direction and has it worked out again only then.
 *
 *  - `good`     same closed candles and a recent look at the forming one: used as it is
 *  - `aging`    same closed candles (or exactly one newer), looked at a while ago: used now, worked out again in the background
 *  - `missing`  never worked out, or older than that: it has to be calculated before a result counts as complete
 */
import { createHash } from 'node:crypto';

export type Direction = -1 | 0 | 1;
export interface FrameRequest { scope: string; symbol: string; tf: string; inputs: Record<string, any>; script: string; rows: any[] }
export interface FrameState { status: 'good' | 'aging' | 'missing'; direction?: Direction }
interface Entry { closed: number; forming: string; direction: Direction; at: number }

const MINUTE = 60_000;
/** How long a direction is used before the forming candle is looked at again. */
const LOOK_AGAIN: Record<string, number> = { M: 60, W: 30, D: 15, '240': 6, '180': 6, '120': 5, '60': 3, '30': 2, '15': 2 };
const lookAgain = (tf: string) => (LOOK_AGAIN[tf] ?? 1.5) * MINUTE;
const at = (row: any, i: number, name: string) => Number(Array.isArray(row) ? row[i] : row?.[name]);
const timeOf = (row: any) => at(row, 0, 'time');
const shape = (row: any) => [at(row, 1, 'open'), at(row, 2, 'high'), at(row, 3, 'low'), at(row, 4, 'close')].join();

export function createPanelBoard(now: () => number = Date.now, max = 600) {
  const entries = new Map<string, Entry>();
  // Settings that only switch a row on or off, or colour something, do not change a direction. Leaving the row switches out
  // means a student who hides one timeframe still shares the work done for everybody else.
  const key = (r: FrameRequest) => createHash('sha1').update(JSON.stringify([r.scope, r.symbol.toUpperCase(), r.tf, r.script,
    Object.keys(r.inputs).filter(k => !/^(tf(MN|W|D|H\d|M\d+)|ppSeries\d+|statusMode)$/.test(k)).sort().map(k => [k, r.inputs[k]])])).digest('base64url');

  function state(r: FrameRequest): FrameState {
    const hit = entries.get(key(r));
    const rows = r.rows;
    if (!hit || rows.length < 3) return { status: 'missing' };
    const closed = timeOf(rows[rows.length - 2]);
    if (hit.closed === closed) {
      const same = hit.forming === shape(rows[rows.length - 1]);
      return { status: same || now() - hit.at < lookAgain(r.tf) ? 'good' : 'aging', direction: hit.direction };
    }
    // One candle has closed since: still a fair picture for the seconds until the new one is ready.
    if (hit.closed === timeOf(rows[rows.length - 3])) return { status: 'aging', direction: hit.direction };
    return { status: 'missing', direction: hit.direction };
  }
  function put(r: FrameRequest, direction: number) {
    if (![-1, 0, 1].includes(direction) || r.rows.length < 3) return false;
    const k = key(r); const before = entries.get(k)?.direction;
    entries.delete(k);
    entries.set(k, { closed: timeOf(r.rows[r.rows.length - 2]), forming: shape(r.rows[r.rows.length - 1]), direction: direction as Direction, at: now() });
    if (entries.size > max) entries.delete(entries.keys().next().value!);
    return before !== direction;
  }
  return {
    state, put, key,
    size: () => entries.size,
    clear: () => entries.clear(),
    save: () => [...entries],
    restore(rows: any) {
      if (!Array.isArray(rows)) return;
      for (const [k, e] of rows.slice(-max)) if (typeof k === 'string' && e && [-1, 0, 1].includes(e.direction) && Number.isFinite(e.closed) && Number.isFinite(e.at)) entries.set(k, e);
    },
  };
}
