/**
 * SCENARIO LAB — the releases that lead up to an interest-rate decision.
 *
 * For every central bank: what comes out before the next decision and after it, how often, on which days, how much it counts,
 * what the last figure said and how far short-term yields really moved on those days. Everything except the explanations in
 * rateDriverList.ts is worked out from the live calendar, so dates, frequency and results keep themselves up to date.
 */
import { RATE_LISTS, type Driver, type Gauge, type RateList } from './rateDriverList.js';
import { DECISION_DATES, MISSED_DECISIONS, US_DATES } from './rateDates.js';
import type { TvEvent } from './sources/tvCalendar.js';

const DAY = 86_400_000;
const ZONES: Record<string, string> = { US: 'America/New_York', EU: 'Europe/Berlin', DE: 'Europe/Berlin', GB: 'Europe/London', JP: 'Asia/Tokyo', CA: 'America/Toronto', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland', CH: 'Europe/Zurich' };
const clocks = new Map<string, Intl.DateTimeFormat>();
/** The calendar day in the country that publishes (Tokyo's Friday morning is still Thursday in UTC). */
export function localDay(at: number, country: string): string {
  let f = clocks.get(country);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: ZONES[country] || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }); clocks.set(country, f); }
  return f.format(at);
}
const ms = (d: string) => Date.parse(d + 'T00:00:00Z');
const shift = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const uniq = (a: string[]) => [...new Set(a)].sort();
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

/** How often a year, from the number of releases seen in the last twelve months (a shutdown or a shifted one must not turn 12 into 13). */
export function perYear(seen: number): number {
  if (seen >= 40) return 52;
  return [1, 2, 4, 8, 12, 24].reduce((best, n) => (Math.abs(Math.log(n / Math.max(1, seen))) < Math.abs(Math.log(best / Math.max(1, seen))) ? n : best), 1);
}

/** The shortest stretch of the month that holds four out of five releases; it may run over the end of a month. */
function stretch(dates: string[]): [number, number] {
  const d = dates.map((x) => Number(x.slice(8))).sort((a, b) => a - b), need = Math.ceil(d.length * 0.8), ring = [...d, ...d.map((x) => x + 31)];
  let best: [number, number] = [d[0], d[d.length - 1]];
  for (let i = 0; i < d.length; i++) { const end = ring[i + need - 1]; if (end - ring[i] < best[1] - best[0]) best = [ring[i], end]; }
  return [best[0], best[1] > 31 ? best[1] - 31 : best[1]];
}
/** “First Friday of the month”, “Wednesday, 16th to 22nd”, “29th to 4th of the month” … in the words of a wall calendar. */
export function usualDays(dates: string[], year: number): string {
  if (!dates.length) return '';
  const week = new Map<number, number>();
  for (const d of dates) { const w = new Date(ms(d)).getUTCDay(); week.set(w, (week.get(w) || 0) + 1); }
  const [top, hits] = [...week].sort((a, b) => b[1] - a[1])[0];
  const fixed = hits / dates.length >= 0.75 && dates.length >= 3;
  if (year === 52) return fixed ? `Every ${WEEK[top]}` : 'Every week';
  const months = year <= 8 ? ' in ' + uniq(dates.map((d) => d.slice(5, 7))).map((m) => MONTHS[Number(m) - 1]).join(', ') : '';
  const day = (d: string) => Number(d.slice(8));
  if (fixed && year >= 12 && year < 24) {
    const own = dates.filter((d) => new Date(ms(d)).getUTCDay() === top), nth = new Map<number, number>();
    for (const d of own) nth.set(Math.ceil(day(d) / 7), (nth.get(Math.ceil(day(d) / 7)) || 0) + 1);
    const [n, c] = [...nth].sort((a, b) => b[1] - a[1])[0];
    if (c / dates.length >= 0.65 && n <= 4) return `${['First', 'Second', 'Third', 'Fourth'][n - 1]} ${WEEK[top]} of the month`;
  }
  if (year >= 24) return fixed ? `Every second ${WEEK[top]}` : 'Twice a month';
  const [a, b] = stretch(dates), wide = (b >= a ? b - a : b + 31 - a) > 10;
  if (months && wide) return fixed ? `A ${WEEK[top]}${months}` : months.trim().replace('in', 'In');
  const span = a === b ? `${ordinal(a)}` : `${ordinal(a)} to ${ordinal(b)}`;
  return (fixed ? `${WEEK[top]}, ${span}` : span) + (months || (fixed ? '' : ' of the month'));
}
/** Where in the month it usually falls, 0–30, so that the year view can follow the order of a month. */
function slot(dates: string[]): number {
  if (!dates.length) return 99;
  let x = 0, y = 0; for (const d of dates) { const a = (Number(d.slice(8)) / 30.5) * 2 * Math.PI; x += Math.cos(a); y += Math.sin(a); }
  const v = (Math.atan2(y, x) / (2 * Math.PI)) * 30.5; return Math.round(((v < 0.5 ? v + 30.5 : v) % 30.5) * 10) / 10;
}

const ADJUSTED = /\s+s\.?a\.?$/i;
type Point = { day: string; at: number; value: number; event: TvEvent };
/** All editions of one series. The plain figure comes before the seasonally adjusted twin that is published with it. */
function pick(events: TvEvent[], keys: string[], title?: RegExp): TvEvent[] {
  for (const key of keys) {
    let l = events.filter((e) => e.key === key && (!title || title.test(e.title.trim())));
    if (!title && l.some((e) => !ADJUSTED.test(e.title.trim()))) l = l.filter((e) => !ADJUSTED.test(e.title.trim()));
    if (l.length) return l;
  }
  return [];
}
function points(list: TvEvent[], country: string, now: number): Point[] {
  const by = new Map<string, Point>();
  for (const e of list) if (e.timestamp <= now && typeof e.actual === 'number') { const day = localDay(e.timestamp, country); by.set(day, { day, at: e.timestamp, value: e.actual, event: e }); }
  return [...by.values()].sort((a, b) => a.at - b.at);
}
const text = (v: number | null | undefined, e: TvEvent) => (typeof v === 'number' && Number.isFinite(v) ? `${v < 0 ? '−' : ''}${Number(Math.abs(v).toFixed(2))}${e.scale || ''}${e.unit === '%' ? '%' : ''}` : null);

export type Yield = { date: string; value: number };
/** How far the yield moved from one trading day to the next, in basis points, by local day. */
export function dailyMoves(rows: Yield[]): Map<string, number> {
  const at = (w: number) => rows.filter((r) => new Date(ms(r.date)).getUTCDay() === w).length;
  const late = at(0) > at(5) ? 1 : 0; // New Zealand's trading day starts on the evening before in UTC.
  const out = new Map<string, number>();
  for (let i = 1; i < rows.length; i++) if (ms(rows[i].date) - ms(rows[i - 1].date) <= 5 * DAY) out.set(shift(rows[i].date, late), Math.abs(rows[i].value - rows[i - 1].value) * 100);
  return out;
}
const mean = (a: number[]) => Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10;

export interface NextDate { date: string; at: number | null; basis: 'calendar' | 'official' | 'usual' }
/** The live calendar first, then the publisher's own yearly schedule, then the same release of last year, clearly marked as such. */
function nextDate(future: TvEvent[], official: string[], past: string[], country: string, now: number, year: number): NextDate | null {
  const today = localDay(now, country), e = [...future].sort((a, b) => a.timestamp - b.timestamp)[0];
  const planned = official.find((d) => d >= today && !past.includes(d));
  if (e && (!planned || localDay(e.timestamp, country) <= shift(planned, 10))) return { date: localDay(e.timestamp, country), at: e.timestamp, basis: 'calendar' };
  if (planned) return { date: planned, at: null, basis: 'official' };
  if (e) return { date: localDay(e.timestamp, country), at: e.timestamp, basis: 'calendar' };
  const gap = Math.round((365 / year) * 0.45), last = past[past.length - 1];
  const guess = past.map((d) => shift(d, 364)).find((d) => d >= today && (!last || ms(d) - ms(last) > gap * DAY));
  return guess ? { date: guess, at: null, basis: 'usual' } : null;
}
export type Cell = { days: number[]; kind: 'done' | 'set' | 'usual' } | null;
/** January to December of the running year: published, fixed, or (not fixed yet) the day it had last year. */
function yearRow(done: string[], set: string[], y: number, whole: boolean): Cell[] {
  return MONTHS.map((_, m) => {
    const key = `${y}-${String(m + 1).padStart(2, '0')}`, before = `${y - 1}-${String(m + 1).padStart(2, '0')}`;
    const own = done.filter((d) => d.startsWith(key)), fixed = set.filter((d) => d.startsWith(key)), old = done.filter((d) => d.startsWith(before));
    const days = (l: string[]) => uniq(l).map((d) => Number(d.slice(8)));
    if (own.length || fixed.length) return { days: days([...own, ...fixed]), kind: fixed.length ? 'set' : 'done' };
    // With the publisher's plan for the whole year, an empty month really is empty (the Fed decides nothing in October 2027).
    return old.length && !whole ? { days: days(old), kind: 'usual' } : null;
  });
}

export interface DriverRow {
  id: string; name: string; impact: number; sign: number; why: string; perYear: number; note: string; usual: string; slot: number;
  next: NextDate | null; last: { day: string; text: string; before: string | null; expected: string | null; push: number } | null;
  moved: { bp: number; n: number } | null; year: Cell[];
}
function row(spec: Driver | { decision: true; name: string; keys: string[] }, list: RateList, code: string, events: TvEvent[], moves: Map<string, number>, now: number): DriverRow {
  const d = 'decision' in spec ? null : spec, country = d?.country || list.country, today = localDay(now, country);
  const all = pick(events.filter((e) => e.country === country), spec.keys, d?.title);
  const pts = points(all, country, now), figures = pts.length > 0;
  const listed = uniq(all.filter((e) => e.timestamp <= now).map((e) => localDay(e.timestamp, country)));
  let past = figures ? pts.map((p) => p.day) : listed;
  if (figures && listed.length > past.length) {
    // An entry without a figure is either a placeholder (another edition lies close by, or it has just passed) or a release whose figure the feed missed.
    const apart = (365 / perYear(past.filter((x) => x > shift(today, -366)).length)) * 0.45 * DAY;
    past = uniq([...past, ...listed.filter((x) => ms(today) - ms(x) > 14 * DAY && past.every((o) => Math.abs(ms(o) - ms(x)) > apart))]);
  }
  let future = all.filter((e) => e.timestamp > now && typeof e.actual !== 'number');
  if (d?.together) {
    // The feed dates some quarterly figures with the wrong monthly report: they come with the last month of their quarter.
    const monthly = pick(events.filter((e) => e.country === country), [d.together]);
    future = future.map((e) => { const q = /^Q([1-4]) (\d{4})$/.exec(e.period || ''); const twin = q && monthly.find((m) => m.period && new RegExp(`^${MONTHS[Number(q[1]) * 3 - 1]}\\w*\\.? ${q[2]}$`).test(m.period)); return twin ? { ...e, timestamp: twin.timestamp } : e; });
  }
  const official = (d ? (d.official ? US_DATES[d.official] : undefined) : DECISION_DATES[code])?.dates || [];
  const lastYear = past.filter((x) => x > shift(today, -366)), y = Number(today.slice(0, 4));
  const planned = official.filter((x) => x.startsWith(String(y)));
  const times = planned.length >= 4 ? planned.length : perYear(lastYear.length);
  const fixedAhead = uniq([...future.map((e) => localDay(e.timestamp, country)), ...official.filter((x) => x >= today && !past.includes(x))]);
  const basis = planned.length >= times * 0.75 ? planned : uniq([...lastYear, ...fixedAhead.filter((x) => x <= shift(today, 40))]).slice(-Math.max(times, 4));
  const next = nextDate(future, official, past, country, now, times);
  const p = pts[pts.length - 1];
  // Without a forecast a monthly change cannot be judged against the change before it: −3% after −3.6% is still a fall.
  const swing = !!p && /\b(mom|qoq|change)\b|dairy trade/.test(p.event.key), known = !p ? null : p.event.forecast ?? (swing ? null : p.event.previous);
  const hits = past.map((x) => moves.get(x)).filter((v): v is number => v !== undefined);
  // The live calendar wins over the yearly plan when both name a day in the same month.
  const live = new Set(future.map((e) => localDay(e.timestamp, country).slice(0, 7)));
  const ahead = times >= 24 ? fixedAhead : fixedAhead.filter((x) => future.some((e) => localDay(e.timestamp, country) === x) || !live.has(x.slice(0, 7)));
  return {
    id: d ? d.id : 'decision', name: spec.name, impact: d ? d.impact : 3, sign: d ? d.sign : 1, why: d ? d.why : 'The bank announces its rate and explains it.',
    perYear: times, note: d?.note && !(d.until && today > d.until) ? d.note : '', usual: usualDays(basis, times), slot: times === 52 ? 0 : slot(basis), next,
    last: p ? { day: p.day, text: text(p.value, p.event)!, before: text(p.event.previous, p.event), expected: text(p.event.forecast, p.event), push: d && typeof known === 'number' ? Math.sign(Math.round((p.value - known) * 1000)) * d.sign : 0 } : null,
    moved: hits.length >= 4 ? { bp: mean(hits), n: hits.length } : null,
    year: yearRow(past, ahead, y, planned.length >= 4),
  };
}

export interface GaugeRow { id: string; name: string; now: string; day: string; place: number; lean: -2 | -1 | 0 | 1 | 2; cut: string | null; bigCut: string | null; hike: string | null; bigHike: string | null; say: string }
export function place(marks: Array<[number, number]>, v: number): number {
  const m = [...marks].sort((a, b) => a[0] - b[0]);
  if (m.length < 2) return 50;
  let i = m.findIndex(([x]) => v < x); if (i === 0) i = 1; if (i < 0) i = m.length - 1;
  const [x0, p0] = m[i - 1], [x1, p1] = m[i], at = p0 + ((v - x0) / (x1 - x0)) * (p1 - p0);
  return Math.round(Math.max(3, Math.min(97, at)) * 10) / 10;
}
const leanOf = (p: number): GaugeRow['lean'] => (p <= 15 ? -2 : p <= 35 ? -1 : p >= 85 ? 2 : p >= 65 ? 1 : 0);
function gauge(g: Gauge, list: RateList, events: TvEvent[], now: number): GaugeRow | null {
  const pts = points(pick(events.filter((e) => e.country === list.country), g.keys, g.title), list.country, now), p = pts[pts.length - 1];
  if (!p || now - p.at > 200 * DAY) return null;
  let v = p.value, unit = g.unit ?? (p.event.unit === '%' ? '%' : '');
  if (g.how === 'average3') { if (pts.length < 3) return null; v = mean(pts.slice(-3).map((x) => x.value)); unit = p.event.scale || ''; }
  if (g.how === 'rise') {
    const monthly = pts.length >= 9, smooth = monthly ? pts.slice(2).map((_, i) => (pts[i].value + pts[i + 1].value + pts[i + 2].value) / 3) : pts.map((x) => x.value);
    if (smooth.length < 4) return null;
    v = Math.round((smooth[smooth.length - 1] - Math.min(...smooth.slice(monthly ? -13 : -5))) * 100) / 100;
  }
  const at = place(g.marks, v), mark = (pos: number) => { const m = g.marks.find((x) => x[1] === pos); return m ? `${m[0] < 0 ? '−' : ''}${Math.abs(m[0])}${m[0] || unit === '%' ? unit : ''}` : null; };
  return { id: g.id, name: g.name, now: `${g.how === 'rise' && v > 0 ? '+' : v < 0 ? '−' : ''}${Number(Math.abs(v).toFixed(2))}${unit}`, day: p.day, place: at, lean: leanOf(at), bigCut: mark(15), cut: mark(35), hike: mark(65), bigHike: mark(85), say: g.say || '' };
}

export interface RateRow { date: string; rate: number }
/** The largest single steps in the stored decision history of this bank. */
export function biggest(rows: RateRow[], missed: RateRow[] = []): { since: string; hike: { step: number; date: string } | null; cut: { step: number; date: string } | null } | null {
  const have = new Set(rows.map((x) => x.date)), r = (rows.length < 5 ? [] : [...rows, ...missed.filter((m) => !have.has(m.date) && rows.some((x) => x.date < m.date))]).sort((a, b) => a.date.localeCompare(b.date)); if (!r.length) return null;
  let hike: { step: number; date: string } | null = null, cut: { step: number; date: string } | null = null;
  for (let i = 1; i < r.length; i++) {
    const step = Math.round((r[i].rate - r[i - 1].rate) * 1000) / 1000;
    if (step > 0 && (!hike || step >= hike.step)) hike = { step, date: r[i].date };
    if (step < 0 && (!cut || step <= cut.step)) cut = { step, date: r[i].date };
  }
  return { since: r[0].date.slice(0, 4), hike, cut };
}

export function rateDrivers(code: string, events: TvEvent[], yields: { tenor: string; source: string; rows: Yield[] }, history: RateRow[], now: number) {
  const list = Object.hasOwn(RATE_LISTS, code) ? RATE_LISTS[code] : null;
  if (!list) return null;
  const moves = dailyMoves(yields.rows), wanted = new Set([list.country, ...list.drivers.map((d) => d.country || '')]);
  const own = events.filter((e) => wanted.has(e.country));
  const decision = row({ decision: true, name: 'Interest rate decision', keys: list.decision }, list, code, own, moves, now);
  const rows = list.drivers.map((d) => row(d, list, code, own, moves, now)).filter((r) => r.next || r.last);
  const normal = [...moves.values()];
  return {
    code, bank: list.bank, year: Number(localDay(now, list.country).slice(0, 4)), today: localDay(now, list.country), decision, rows,
    normal: normal.length >= 60 ? { bp: mean(normal), n: normal.length, tenor: yields.tenor, source: yields.source } : null,
    gauges: list.gauges.map((g) => gauge(g, list, own, now)).filter((g): g is GaugeRow => !!g), shocks: list.shocks, record: biggest(history, MISSED_DECISIONS[code]),
    sources: [{ name: 'TradingView calendar', url: 'https://www.tradingview.com/economic-calendar/' }, { name: `${list.bank} meeting dates`, url: DECISION_DATES[code].url }, ...(code === 'USD' ? [{ name: 'US government release schedule', url: US_DATES.jobs.url }] : [])],
  };
}
export type RateDrivers = NonNullable<ReturnType<typeof rateDrivers>>;
