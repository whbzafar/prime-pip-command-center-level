/**
 * Exact answers about the person's own trades. The model only chooses what to count; the counting is done here, so a number is never guessed.
 * (WrenAI's idea: questions go through fixed, named measures instead of free calculation.)
 */
export interface T { d: string; t: string; i: string; dir: string; s: string; st: string; pl: number; r: number; emo: string }
const str = (v: unknown, n = 40) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n); const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
export const cleanTrades = (raw: unknown): T[] => (Array.isArray(raw) ? raw : []).slice(-3000).map((x: any) => ({ d: str(x?.d, 10), t: str(x?.t, 5), i: str(x?.i, 16).toUpperCase(), dir: str(x?.dir, 8).toUpperCase(), s: str(x?.s), st: str(x?.st), pl: num(x?.pl), r: num(x?.r), emo: str(x?.emo) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d));

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const GROUPS: Record<string, (t: T) => string> = {
  pair: (t) => t.i, weekday: (t) => DAYS[new Date(`${t.d}T00:00:00Z`).getUTCDay()], month: (t) => t.d.slice(0, 7), session: (t) => t.s || 'not set', direction: (t) => t.dir || 'not set', strategy: (t) => t.st || 'not set', emotion: (t) => t.emo || 'not set', hour: (t) => (/^\d{2}/.test(t.t) ? `${t.t.slice(0, 2)}:00` : 'not set'),
};
export function measure(list: T[]) {
  const by = [...list].sort((a, b) => `${a.d}${a.t}`.localeCompare(`${b.d}${b.t}`)); const win = by.filter((t) => t.pl > 0), loss = by.filter((t) => t.pl < 0); const gain = win.reduce((s, t) => s + t.pl, 0), lost = -loss.reduce((s, t) => s + t.pl, 0);
  let run = 0, worst = 0, eq = 0, peak = 0, dd = 0; for (const t of by) { if (t.pl < 0) { run++; worst = Math.max(worst, run); } else if (t.pl > 0) run = 0; eq += t.pl; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); }
  const two = (n: number) => Math.round(n * 100) / 100;
  return { trades: by.length, wins: win.length, losses: loss.length, winRatePercent: win.length + loss.length ? two((100 * win.length) / (win.length + loss.length)) : null, netProfit: two(gain - lost), averageR: by.length ? two(by.reduce((s, t) => s + t.r, 0) / by.length) : null, profitFactor: lost > 0 ? two(gain / lost) : null, averageWin: win.length ? two(gain / win.length) : null, averageLoss: loss.length ? two(lost / loss.length) : null, longestLosingStreak: worst, biggestDropFromPeak: two(dd) };
}
export function queryTrades(all: T[], a: { groupBy?: unknown; pair?: unknown; direction?: unknown; from?: unknown; to?: unknown; result?: unknown }) {
  const eq = (v: string, w: unknown) => !w || v === str(w).toUpperCase(); const from = str(a.from, 10), to = str(a.to, 10);
  const list = all.filter((t) => eq(t.i, a.pair) && eq(t.dir, a.direction) && (!from || t.d >= from) && (!to || t.d <= to) && (!a.result || (str(a.result).toLowerCase() === 'win' ? t.pl > 0 : t.pl < 0)));
  const g = str(a.groupBy).toLowerCase(); if (g && !GROUPS[g]) throw new Error(`groupBy must be one of ${Object.keys(GROUPS).join(', ')}`);
  const out: any = { matched: list.length, ofAll: all.length, period: list.length ? { from: list.reduce((m, t) => (t.d < m ? t.d : m), '9999'), to: list.reduce((m, t) => (t.d > m ? t.d : m), '') } : null, overall: measure(list) };
  if (g) { const m = new Map<string, T[]>(); for (const t of list) { const k = GROUPS[g](t); m.set(k, [...(m.get(k) ?? []), t]); } out.groups = [...m].map(([name, ts]) => ({ name, ...measure(ts) })).sort((x, y) => y.trades - x.trades).slice(0, 24); }
  if (list.length < 30) out.warning = `Only ${list.length} trades matched. That is too few to call it a pattern.`;
  return out;
}
