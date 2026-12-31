import type { AutoRow, AutoTool } from '../../src/components/marketLab/auto.js';
import { allRecipes, type Context, type Outcome, type Recipe } from './recipes.js';

/**
 * TOOL BUILDER of the Pro Evolution Engine. With every scan it tries all recipes against the data that is really there:
 * an answer that is complete and young enough is published as a tool, one that is not waits or is taken away, each with its reason.
 * It runs no downloaded and no generated code; what it builds are tables made from checked data.
 */
export type BuildState = 'live' | 'waiting' | 'retired' | 'off';
export interface BuildRow { id: string; name: string; question: string; group: string; state: BuildState; rows: number; asOf: string | null; source: string | null; since: number | null; reason: string | null }
export interface BuildEvent { at: number; id: string; name: string; what: 'built' | 'retired' | 'returned' | 'switched off' | 'switched on'; reason: string }
export interface BuilderState { version: 1; tools: Record<string, AutoTool>; off: string[]; gone: Record<string, { at: number; reason: string }>; log: BuildEvent[]; history: Record<string, Record<string, number>>; at: number; checked: number }
export const emptyBuilder = (): BuilderState => ({ version: 1, tools: {}, off: [], gone: {}, log: [], history: {}, at: 0, checked: 0 });

const DAY = 86_400_000, KEEP_ROWS_FOR = 6 * 3_600_000, HISTORY_DAYS = 35;
/** An answer counts only when it has enough lines, a date that is not in the future, and a source. */
export function accept(r: Recipe, out: Outcome, now: number): { out?: { rows: AutoRow[]; asOf: string; source: string }; reason?: string } {
  if ('wait' in out) return { reason: out.wait };
  const least = r.least ?? 3; if (out.rows.length < least) return { reason: out.rows.length ? `Only ${out.rows.length} fit today, at least ${least} are needed.` : 'Nothing fits today.' };
  if (!out.source) return { reason: 'The source is unknown.' };
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(out.asOf) || Date.parse(out.asOf) > now + DAY) return { reason: 'The date of the data is not valid.' };
  if (out.rows.some((row) => Object.values(row).some((v) => typeof v === 'number' && !Number.isFinite(v)))) return { reason: 'A value is not a number.' };
  return { out };
}
/** Pure: the next state after one round over all recipes. */
export function buildRound(prev: BuilderState, c: Context): { state: BuilderState; board: BuildRow[] } {
  const recipes = allRecipes(c), tools: BuilderState['tools'] = {}, gone = { ...prev.gone }, log: BuildEvent[] = [], board: BuildRow[] = [];
  const note = (r: Recipe, what: BuildEvent['what'], reason: string) => log.push({ at: c.now, id: r.id, name: r.name[0], what, reason });
  for (const r of recipes) {
    const old = prev.tools[r.id]; let result: ReturnType<typeof accept>;
    try { result = accept(r, r.build(c), c.now); } catch (e) { result = { reason: `The recipe failed: ${String((e as Error)?.message).slice(0, 100)}` }; }
    const base = { id: r.id, name: r.name[0], question: r.question[0], group: r.group }; const off = prev.off.includes(r.id);
    if (result.out) {
      const since = old?.since ?? c.now; tools[r.id] = { id: r.id, group: r.group, name: r.name, question: r.question, brief: { name: r.name, ...r.brief }, columns: r.columns, rows: result.out.rows, asOf: result.out.asOf, source: result.out.source, since, builtAt: c.now };
      if (!old && !off) { if (gone[r.id]) note(r, 'returned', 'The data is complete and young enough again.'); else note(r, 'built', `${result.out.rows.length} lines from ${result.out.source}.`); } delete gone[r.id];
      board.push({ ...base, state: off ? 'off' : 'live', rows: result.out.rows.length, asOf: result.out.asOf, source: result.out.source, since, reason: null });
    } else if (old && c.now - old.builtAt < KEEP_ROWS_FOR) { // a short gap, for example after a restart: the last good answer stays with its own date
      tools[r.id] = old; board.push({ ...base, state: off ? 'off' : 'live', rows: old.rows.length, asOf: old.asOf, source: old.source, since: old.since, reason: `Last good answer. ${result.reason}` });
    } else {
      if (old) { gone[r.id] = { at: c.now, reason: result.reason! }; note(r, 'retired', result.reason!); }
      board.push({ ...base, state: off ? 'off' : gone[r.id] ? 'retired' : 'waiting', rows: 0, asOf: null, source: null, since: null, reason: result.reason ?? null });
    }
  }
  const known = new Set(recipes.map((r) => r.id)); for (const [id, t] of Object.entries(prev.tools)) if (!known.has(id) && c.now - t.builtAt < KEEP_ROWS_FOR) tools[id] = t; // recipes for regions exist only once the companies are loaded
  for (const id of Object.keys(gone)) if (!known.has(id) && c.companies.length) delete gone[id];
  // The scores of today, once a day, so that changes over a week can be shown.
  const today = new Date(c.now).toISOString().slice(0, 10); let history = prev.history; const scored = c.assets.filter((a) => a.assetClass !== 'STOCKS' && a.score !== null && a.confidence >= 50);
  if (!history[today] && scored.length >= 20) { const limit = new Date(c.now - HISTORY_DAYS * DAY).toISOString().slice(0, 10); history = Object.fromEntries([...Object.entries(history).filter(([d]) => d >= limit), [today, Object.fromEntries(scored.map((a) => [a.symbol, a.score!]))]]); }
  const rank: Record<BuildState, number> = { live: 0, retired: 1, waiting: 2, off: 3 };
  return { state: { ...prev, tools, gone, history, at: c.now, checked: recipes.length, log: [...log, ...prev.log].slice(0, 80) }, board: board.sort((a, b) => rank[a.state] - rank[b.state]) };
}
export function switchTool(prev: BuilderState, id: string, on: boolean, name: string, now: number): BuilderState {
  const off = on ? prev.off.filter((x) => x !== id) : [...new Set([...prev.off, id])]; if (off.length === prev.off.length) return prev;
  return { ...prev, off, log: [{ at: now, id, name, what: on ? 'switched on' as const : 'switched off' as const, reason: 'By the owner.' }, ...prev.log].slice(0, 80) };
}
/** What members get: the tools that are live and not switched off. */
export const published = (s: BuilderState) => ({ ok: true as const, at: s.at, tools: Object.values(s.tools).filter((t) => !s.off.includes(t.id)).map(({ builtAt: _, ...t }) => t) });
