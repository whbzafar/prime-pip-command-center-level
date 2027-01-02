/** Pure helpers of the Market Lab page. */
export interface Hour { h: number; pct: number | null; turn: number }
export interface Profile { days: number; from: number; to: number; hours: Hour[]; week: { d: number; pct: number; n: number }[] }
export interface Market { now: Profile; year: Profile | null; range: { adr5: number; adr20: number; adr60: number; close: number; last: { t: number; range: number }; p20: number; p80: number } }
export interface Auction { date: string; term: string; type: string; yield: number; cover: number | null; offered: number | null; indirect: number | null; dealers: number | null; reopening: boolean }
export interface Ratio { now: number; at: string; rank: number; years: number; median: number; low: number; high: number; month: number | null; year: number | null; rows: [string, number][] }
export interface Earning { date: string; symbol: string; name: string; when: 'before' | 'after' | null; cap: number; forecast: number | null; before: number | null; eps: number | null; surprise: number | null; quarter: string | null }
type Part<T> = ({ ok: boolean; at?: string; failed?: string[]; error?: string; source?: string } & Partial<T>) | undefined;
export interface Lab { version: 1; generatedAt: string; parts: { hours: Part<{ markets: Record<string, Market> }>; pulse: Part<{ series: Record<string, [string, number][]> }>; vix: Part<{ terms: { id: string; days: number; rows: [string, number][] }[] }>; auctions: Part<{ results: Auction[]; upcoming: { date: string; term: string; type: string; offered: number | null }[] }>; ratios: Part<{ pairs: Record<string, Ratio> }>; earnings: Part<{ next: Earning[]; past: Earning[] }> } }
export interface SurpriseRow { currency: string; growth: number | null; inflation: number | null; growth30: number | null; count: number; beat: number; miss: number; line: { t: number; growth: number | null; inflation: number | null }[]; recent: { title: string; at: number; actual: number; forecast: number; unit: string; z: number; theme: 'growth' | 'inflation' }[] }

/** How a move is written for a market: dollars for metals and oil, points for indices, pips for currencies. */
export function unitOf(symbol: string): { size: number; name: string; digits: number; before: boolean } {
  if (/^(XAU|XAG|USOIL|UKOIL|XPT)/.test(symbol)) return { size: 1, name: '$', digits: /^XAU/.test(symbol) ? 1 : 2, before: true };
  if (/^(US30|US100|US500|GER40|UK100|JP225)/.test(symbol)) return { size: 1, name: 'points', digits: 0, before: false };
  return { size: symbol.endsWith('JPY') ? 0.01 : 0.0001, name: 'pips', digits: 0, before: false };
}
export function money(symbol: string, move: number): string { const u = unitOf(symbol); const v = (move / u.size).toLocaleString('en-US', { minimumFractionDigits: u.digits, maximumFractionDigits: u.digits }); return u.before ? `${u.name}${v}` : `${v} ${u.name}`; }

/** The 24 hours in the reader's own time. Offsets of a half hour (India) keep their half hour in the label. */
export function localHours(hours: Hour[], offsetMin: number): (Hour & { label: string; at: number })[] {
  return hours.map((x) => { const m = (((x.h * 60 + offsetMin) % 1440) + 1440) % 1440; return { ...x, at: m, label: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }; }).sort((a, b) => a.at - b.at);
}
/** The liveliest stretch: neighbouring hours that all move clearly more than a normal hour. */
export function liveliest(rows: (Hour & { at: number; label: string })[]): { from: string; to: string; times: number } | null {
  const v = rows.filter((r) => r.pct !== null); if (v.length < 12) return null; const mid = [...v].map((r) => r.pct!).sort((a, b) => a - b)[Math.floor(v.length / 2)]; if (!(mid > 0)) return null;
  const n = rows.length; const hot = rows.map((r) => (r.pct ?? 0) >= mid * 1.25); let best: { i: number; len: number; sum: number } | null = null;
  for (let i = 0; i < n; i++) { if (!hot[i] || hot[(i + n - 1) % n]) continue; let len = 0, sum = 0; while (len < n && hot[(i + len) % n]) { sum += rows[(i + len) % n].pct!; len++; } if (!best || sum > best.sum) best = { i, len, sum }; }
  if (!best) return null; return { from: rows[best.i].label, to: rows[(best.i + best.len) % n].label, times: Math.round((best.sum / best.len / mid) * 10) / 10 };
}
/** "9-Year 10-Month" is the 10-year note sold again. */
export function termOf(term: string): string { const m = /^(\d+)-Year(?: (\d+)-Month)?$/.exec(term || ''); return m ? `${Number(m[2]) >= 6 ? Number(m[1]) + 1 : m[1]}-Year` : term; }
/** Demand of an auction against the earlier ones of the same length. */
export function demand(a: Auction, all: Auction[]): { average: number; word: 'strong' | 'normal' | 'weak' } | null {
  const past = all.filter((x) => x !== a && x.type === a.type && termOf(x.term) === termOf(a.term) && x.date < a.date && x.cover).slice(0, 8); if (!a.cover || past.length < 4) return null;
  const avg = past.reduce((s, x) => s + x.cover!, 0) / past.length; const sd = Math.sqrt(past.reduce((s, x) => s + (x.cover! - avg) ** 2, 0) / past.length) || 0.05; const z = (a.cover - avg) / Math.max(sd, 0.04);
  return { average: Math.round(avg * 100) / 100, word: z > 0.8 ? 'strong' : z < -0.8 ? 'weak' : 'normal' };
}
/** The value about `days` earlier, for "a month ago". */
export function earlier(rows: [string, number][], days: number): number | null { const last = rows.at(-1); if (!last) return null; const t = Date.parse(last[0]) - days * 86_400_000; let v: number | null = null; for (const [d, x] of rows) { if (Date.parse(d) > t) break; v = x; } return v; }
export const ageHours = (at: string | undefined, now: number) => (at ? (now - Date.parse(at)) / 3_600_000 : Infinity);
export const widestGap = (rows: SurpriseRow[]) => { const l = rows.filter((r) => r.growth !== null && r.count >= 12 && r.currency !== 'CNY').sort((a, b) => b.growth! - a.growth!); return l.length >= 2 && l[0].growth! - l.at(-1)!.growth! >= 25 ? { high: l[0], low: l.at(-1)! } : null; };
/** Round numbers for an axis: 2 to 5 of them inside the range. */
export function niceTicks(lo: number, hi: number): number[] {
  const span = hi - lo; if (!(span > 0)) return [lo]; const raw = span / 3, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw * 0.8)!; const out: number[] = [];
  for (let k = Math.ceil(lo / step); k * step <= hi + 1e-9; k += 1) out.push(Number((k * step).toPrecision(10))); return out;
}
/** The period a figure stands for. Quarterly and monthly series carry the first day of their period as the date, which would read as an old value. */
export function periodOf(id: string, date: string): string {
  const [y, m] = date.split('-').map(Number); if (id === 'GDPNOW') return `Quarter ${Math.floor((m - 1) / 3) + 1}, ${y}`;
  if (id === 'SAHMREALTIME' || id === 'RECPROUSM156N') return `${new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${y}, published monthly`;
  return `Reading of ${new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })}`;
}
/** Where a ratio stands among all days of the last years, in words. `rank` = share of days that were not higher. */
export function placeOf(rank: number): 'very high' | 'high' | 'normal' | 'low' | 'very low' { return rank >= 95 ? 'very high' : rank >= 80 ? 'high' : rank <= 5 ? 'very low' : rank <= 20 ? 'low' : 'normal'; }
/** Company results grouped by day, the order of the list kept. */
export function byDay(rows: Earning[]): { date: string; rows: Earning[] }[] { const m = new Map<string, Earning[]>(); for (const r of rows) { const l = m.get(r.date); if (l) l.push(r); else m.set(r.date, [r]); } return [...m].map(([date, l]) => ({ date, rows: l })); }
export const eps = (v: number | null) => (v === null ? '–' : `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`);
export const capOf = (bn: number) => (bn >= 1000 ? `$${(bn / 1000).toFixed(1)} tn` : `$${bn.toFixed(bn < 10 ? 1 : 0)} bn`);

/** Only label a daily bar as current during its actual 24-hour window. */
export function sessionRange(input: {time:number;high:number;low:number}|number[]|undefined, now:number) {
  const bar = Array.isArray(input) ? {time:input[0],high:input[2],low:input[3]} : input;
  if (!bar || ![bar.time,bar.high,bar.low].every(Number.isFinite) || bar.high < bar.low) return null;
  const at = bar.time > 1e12 ? bar.time : bar.time * 1000;
  return at <= now && now-at < 86400000 ? {at, range:bar.high-bar.low} : null;
}

export function alignedTerms(terms: NonNullable<Lab['parts']['vix']>['terms'] = []) {
  if (!terms.length) return [];
  const dates = terms.map(t => new Set(t.rows.map(([d]) => d)));
  const common = terms[0].rows.map(([d]) => d).reverse().find(d => dates.every(set => set.has(d)));
  if (!common || Date.now() - Date.parse(common) > 7 * 86400000) return [];
  return terms.map(t => ({...t,rows:t.rows.filter(([d]) => d <= common)}));
}
