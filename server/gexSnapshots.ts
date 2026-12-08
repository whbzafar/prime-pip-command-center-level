import { safeReadJsonFile, safeWriteJsonFile } from "./dataPath.js";
import type { GexResult } from "./gexEngine.js";

/** One real reading per symbol per day, kept so that a genuine forward test is possible. Nothing here is simulated or back-filled. */
export interface Snap { d: string; spot: number; flip: number | null; callWall: number | null; putWall: number | null; magnet: number | null; maxPain: number | null; net: number; regime: "positive" | "negative" | "neutral"; uncertain: boolean; expMovePct: number | null }
const FILE = "gex_snapshots.json";
export const snapOf = (g: GexResult, now: number): Snap => ({ d: new Date(now).toISOString().slice(0, 10), spot: g.spot, flip: g.flip, callWall: g.callWall, putWall: g.putWall, magnet: g.magnet, maxPain: g.maxPain, net: g.totalNet, regime: g.regime, uncertain: !!g.uncertain, expMovePct: g.expectedMove ? g.expectedMove.pct : null });
export function recordSnapshot(sym: string, g: GexResult, now = Date.now()): void {
  try {
    const all = safeReadJsonFile<Record<string, Snap[]>>(FILE, {}); const arr = all[sym] || []; const s = snapOf(g, now); const last = arr[arr.length - 1];
    if (last && last.d === s.d) arr[arr.length - 1] = s; else arr.push(s); all[sym] = arr.slice(-1500); safeWriteJsonFile(FILE, all);
  } catch { /* the recorder must never break a reading */ }
}
export const snapshotsFor = (sym: string): Snap[] => safeReadJsonFile<Record<string, Snap[]>>(FILE, {})[sym] || [];

export interface BacktestReport {
  symbol: string; snapshots: number; pairs: number; from: string | null; to: string | null; sufficient: boolean; minPairs: number;
  /** share of next-day closes that stayed between the put wall and the call wall (when both existed) */ wallHold: { n: number; held: number; rate: number | null };
  /** the day after a positive-gamma reading the absolute move versus the day after a negative one */ regime: { posN: number; negN: number; posAbsMove: number | null; negAbsMove: number | null };
  /** how often the realized absolute move was inside the options-implied expected move */ expectedMove: { n: number; inside: number; rate: number | null };
  /** the flip sign test: price above flip -> next move is smaller (stabilising) on average */ notes: string[];
}
/** Evaluate consecutive snapshots against the NEXT recorded close. No look-ahead: a day's levels are only compared with later prices. */
export function backtest(symbol: string, snaps: Snap[], minPairs = 60): BacktestReport {
  const pairs: { a: Snap; b: Snap }[] = []; for (let i = 0; i + 1 < snaps.length; i++) { const gap = (Date.parse(snaps[i + 1].d) - Date.parse(snaps[i].d)) / 86400_000; if (gap >= 1 && gap <= 4) pairs.push({ a: snaps[i], b: snaps[i + 1] }); }
  let wn = 0, wh = 0, pn = 0, nn = 0, ps = 0, ns = 0, en = 0, ei = 0;
  for (const { a, b } of pairs) {
    const mv = Math.abs(b.spot / a.spot - 1);
    if (a.putWall !== null && a.callWall !== null && a.putWall < a.callWall) { wn++; if (b.spot >= a.putWall && b.spot <= a.callWall) wh++; }
    if (!a.uncertain) { if (a.regime === "positive") { pn++; ps += mv; } else if (a.regime === "negative") { nn++; ns += mv; } }
    if (a.expMovePct) { en++; if (mv <= a.expMovePct) ei++; }
  }
  const notes: string[] = [];
  if (pairs.length < minPairs) notes.push(`Only ${pairs.length} consecutive daily readings so far; at least ${minPairs} are needed before any statistic is meaningful. Percentages below are shown for transparency only and must not be read as evidence.`);
  notes.push("This is a forward test on readings this app recorded itself. It is not a 3-5 year historical backtest: free historical options chains do not exist, so none is claimed.");
  return { symbol, snapshots: snaps.length, pairs: pairs.length, from: snaps[0]?.d ?? null, to: snaps[snaps.length - 1]?.d ?? null, sufficient: pairs.length >= minPairs, minPairs,
    wallHold: { n: wn, held: wh, rate: wn ? wh / wn : null }, regime: { posN: pn, negN: nn, posAbsMove: pn ? ps / pn : null, negAbsMove: nn ? ns / nn : null }, expectedMove: { n: en, inside: ei, rate: en ? ei / en : null }, notes };
}
