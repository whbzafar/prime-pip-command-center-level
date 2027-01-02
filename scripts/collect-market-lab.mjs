#!/usr/bin/env node
// MARKET LAB DATA — collected on GitHub's machines and published as one small file, so the live server calculates nothing.
//   hours     how far each market usually moves in every hour of the day and on every weekday, and its average daily range
//             (from this project's own archive of real H1 and D1 candles)
//   pulse     US growth estimate, recession signals, dollar liquidity, financial stress (Federal Reserve data, FRED)
//   vix       the VIX curve from 9 days to 1 year (Cboe)
//   auctions  US Treasury auctions, coming and past (US Treasury, treasurydirect.gov)
//   ratios    gold against silver, copper, oil and US shares (own archive of daily candles)
//   earnings  company results of the coming two weeks and of the last days (Nasdaq)
// Every part carries its own source, date and error. A part that fails keeps the previous reading with its old date; nothing is filled in.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level', H = 3_600_000, DAY = 86_400_000;
export const MARKETS = ['XAUUSD', 'XAGUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'NZDUSD', 'USDCAD', 'USDCHF', 'GBPJPY', 'EURJPY', 'EURGBP', 'US30', 'US500', 'US100', 'GER40', 'USOIL'];
const round = (v, d = 4) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);

async function get(url, as = 'text', tries = 3) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (PrimePipFX market lab)' }, signal: AbortSignal.timeout(40_000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return as === 'buffer' ? Buffer.from(await r.arrayBuffer()) : as === 'json' ? await r.json() : await r.text(); }
    catch (e) { if (i >= tries) throw new Error(`${new URL(url).hostname}: ${e.message}`); await new Promise((x) => setTimeout(x, 1500 * i)); }
  }
}
export const candles = (csv) => csv.split('\n').flatMap((l) => { const [t, o, h, lo, c] = l.split(',').map(Number); return [t,o,h,lo,c].every(Number.isFinite) && t > 0 && h >= Math.max(o,c) && lo <= Math.min(o,c) && lo > 0 ? [{ t: t * 1000, o, h, l: lo, c }] : []; });

/** Pure: what the hours and weekdays of a market look like. `h1` ascending, UTC. */
export function hourProfile(h1, days = 60) {
  const by = new Map(); for (const b of h1) { if (b.h === b.l) continue; const d = Math.floor(b.t / DAY); (by.get(d) ?? by.set(d, []).get(d)).push(b); }
  // A trading day needs most of its hours; Sunday evening and holidays would distort the picture.
  const full = [...by].filter(([d, l]) => l.length >= 14 && ![0, 6].includes(new Date(d * DAY).getUTCDay())).sort((a, b) => a[0] - b[0]);
  const use = full.slice(-days); if (use.length < Math.min(30, days)) return null;
  const hours = Array.from({ length: 24 }, () => ({ r: [], top: 0 })); const week = Array.from({ length: 7 }, () => []);
  for (const [d, l] of use) {
    const hi = Math.max(...l.map((b) => b.h)), lo = Math.min(...l.map((b) => b.l)); week[new Date(d * DAY).getUTCDay()].push(((hi - lo) / l[0].o) * 100);
    for (const b of l) hours[new Date(b.t).getUTCHours()].r.push(((b.h - b.l) / b.o) * 100);
    hours[new Date(l.find((b) => b.h === hi).t).getUTCHours()].top++; hours[new Date(l.find((b) => b.l === lo).t).getUTCHours()].top++;
  }
  return { days: use.length, from: use[0][0] * DAY, to: use.at(-1)[0] * DAY,
    hours: hours.map((x, h) => ({ h, pct: x.r.length >= use.length * 0.5 ? round(median(x.r)) : null, turn: round((x.top / (use.length * 2)) * 100, 1) })), // turn: share of all daily highs and lows made in this hour
    week: week.map((l, d) => (l.length >= 5 ? { d, pct: round(mean(l)), n: l.length } : null)).filter(Boolean) };
}
/** Pure: average daily range of the last closed days. */
export function dailyRange(d1) {
  const l = d1.filter((b) => b.h > b.l && ![0, 6].includes(new Date(b.t).getUTCDay())); if (l.length < 25) return null; const r = l.map((b) => b.h - b.l); const last = l.at(-1);
  const adr = (n) => mean(r.slice(-n)); const year = r.slice(-250).sort((a, b) => a - b);
  return { adr5: round(adr(5), 6), adr20: round(adr(20), 6), adr60: round(adr(60), 6), close: last.c, last: { t: last.t, range: round(r.at(-1), 6) }, p20: round(year[Math.floor(year.length * 0.2)], 6), p80: round(year[Math.floor(year.length * 0.8)], 6) };
}
async function hours() {
  const out = {}, failed = []; const y = new Date().getUTCFullYear(); const load = async (m, f) => { const b = await get(`https://github.com/${REPO}/releases/download/hist-${m}/${f}`, 'buffer'); return b ? candles(gunzipSync(b).toString('utf8')) : []; };
  for (const m of MARKETS) try {
    const h1 = [...await load(m, `h1_${y - 1}.csv.gz`), ...await load(m, `h1_${y}.csv.gz`)], d1 = [...await load(m, `d1_${y - 1}.csv.gz`), ...await load(m, `d1_${y}.csv.gz`)];
    const now = hourProfile(h1, 60), year = hourProfile(h1, 250), range = dailyRange(d1); if (!now || !range) throw new Error('not enough candles'); if (Date.now() - now.to > 8 * DAY) throw new Error(`newest candle ${new Date(now.to).toISOString().slice(0, 10)}`); out[m] = { now, year, range };
  } catch (e) { failed.push(`${m}: ${e.message}`); }
  if (Object.keys(out).length < 5) throw new Error(failed.slice(0, 3).join('; ') || 'no candles');
  return { source: 'Own archive of Dukascopy candles', markets: out, failed };
}

export const SERIES = {
  GDPNOW: { days: 200 }, SAHMREALTIME: { days: 1100 }, RECPROUSM156N: { days: 1100 }, WALCL: { days: 800 }, WTREGEN: { days: 800 }, RRPONTSYD: { days: 800 }, NFCI: { days: 800 }, STLFSI4: { days: 800 },
  T10Y3M: { days: 800 }, T10Y2Y: { days: 800 }, DFII10: { days: 800 }, T10YIE: { days: 800 }, DTWEXBGS: { days: 800 },
};
export const fred = (csv) => csv.trim().split('\n').slice(1).flatMap((l) => { const [d, v] = l.trim().split(',').map(x=>x.trim()); return /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d && v !== '' && v !== '.' && Number.isFinite(Number(v)) ? [[d, Number(v)]] : []; });
/** Pure: Fed balance sheet less the Treasury's account and the overnight reverse repos, in billions, on the days of the weekly balance sheet. */
export function liquidity(walcl, tga, rrp) {
  const before = (s, d) => { let v = null; for (const [x, y] of s) { if (x > d) break; v = y; } return v; };
  return walcl.flatMap(([d, w]) => { const t = before(tga, d), r = before(rrp, d); return t === null || r === null ? [] : [[d, Math.round(w / 1000 - t / 1000 - r)]]; });
}
async function pulse() {
  const out = {}, failed = [];
  for (const [id, { days }] of Object.entries(SERIES)) try {
    const from = new Date(Date.now() - days * DAY).toISOString().slice(0, 10); const rows = fred(await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`)); if (!rows.length) throw new Error('empty'); out[id] = rows;
  } catch (e) { failed.push(`${id}: ${e.message}`); }
  if (Object.keys(out).length < 5) throw new Error(failed.slice(0, 3).join('; '));
  const net = out.WALCL && out.WTREGEN && out.RRPONTSYD ? liquidity(out.WALCL, out.WTREGEN, out.RRPONTSYD) : null; const thin = (l, n = 260) => (l.length <= n ? l : l.filter((_, i) => i % Math.ceil(l.length / n) === 0 || i === l.length - 1));
  for (const k of ['WALCL', 'WTREGEN', 'RRPONTSYD']) delete out[k];
  return { source: 'Federal Reserve Bank of St. Louis (FRED)', series: Object.fromEntries(Object.entries({ ...out, ...(net?.length ? { NETLIQ: net } : {}) }).map(([k, l]) => [k, thin(l)])), failed };
}
async function vix() {
  const terms = [['VIX9D', 9], ['VIX', 30], ['VIX3M', 93], ['VIX6M', 184], ['VIX1Y', 365]]; const out = [];
  for (const [id, days] of terms) { const t = await get(`https://cdn.cboe.com/api/global/us_indices/daily_prices/${id}_History.csv`); const rows = (t || '').trim().split('\n').slice(1).flatMap((l) => { const c = l.split(','); const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c[0]); const v = Number(c[4] ?? c[1]); return m && v > 0 ? [[`${m[3]}-${m[1]}-${m[2]}`, v]] : []; }); if (rows.length) out.push({ id, days, rows: rows.slice(-260) }); }
  if (!out.some((x) => x.id === 'VIX') || !out.some((x) => x.id === 'VIX3M')) throw new Error('VIX or VIX3M is missing'); return { source: 'Cboe Global Indices', terms: out };
}
/** Pure: one record of TreasuryDirect as we show it (the service has renamed its fields before, so both names are read). */
export function auctionRow(r) {
  const n = (...v) => { const x = v.find((y) => y !== null && y !== undefined && y !== ''); return x === undefined || !Number.isFinite(Number(x)) ? null : Number(x); };
  const indirect = n(r.indirectBiddersCompetitiveParAwarded, r.indirectBidderAccepted), direct = n(r.directBiddersCompetitiveParAwarded, r.directBidderAccepted), dealers = n(r.primaryDealersCompetitiveParAwarded, r.primaryDealerCompetitiveParAwarded, r.primaryDealerAccepted);
  const all = indirect !== null && direct !== null && dealers !== null ? indirect + direct + dealers : null, share = (v) => (all && v !== null ? round((v / all) * 100, 1) : null);
  return { date: String(r.competitiveAuctionCloseDate || r.auctionDate || '').slice(0, 10), term: r.securityTerm, type: r.inflationProtected === 'Yes' ? 'TIPS' : r.floatingRate === 'Yes' ? 'FRN' : r.type || r.securityType, yield: n(r.highYield), cover: n(r.bidToCoverRatio), offered: n(r.offeringAmount), indirect: share(indirect), dealers: share(dealers), reopening: r.reopening === 'Yes' };
}
async function auctions() {
  const base = 'https://www.treasurydirect.gov/TA_WS/securities/'; const today = new Date().toISOString().slice(0, 10); const rows = [], next = [], failed = [];
  for (const type of ['Note', 'Bond']) for (const r of (await get(`${base}auctioned?format=json&type=${type}`, 'json')) || []) { const x = auctionRow({ type, ...r }); if (/^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.yield !== null) rows.push(x); }
  for (const list of ['upcoming', 'announced']) for (const r of (await get(`${base}${list}?format=json`, 'json').catch(() => { failed.push(list); return null; })) || []) { const x = auctionRow(r); if (/Note|Bond|TIPS/.test(String(x.type)) && x.date >= today && x.yield === null && !next.some((y) => y.date === x.date && y.term === x.term)) next.push({ date: x.date, term: x.term, type: x.type, offered: x.offered }); }
  rows.sort((a, b) => b.date.localeCompare(a.date)); if (rows.length < 10) throw new Error('no auction results'); const age = Math.round((Date.now() - Date.parse(rows[0].date)) / DAY); if (age > 24) throw new Error(`the newest result is ${age} days old`); // there are auctions every month
  return { source: 'US Treasury, TreasuryDirect', failed, results: rows.slice(0, 160), upcoming: next.sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Pure: one market divided by another, on the days both traded; the last value of each week for the picture, all days for the ranking. */
export function ratio(top, bottom, scale = 1) {
  const by = new Map(bottom.map((b) => [Math.floor(b.t / DAY), b.c])); const all = top.flatMap((b) => { const d = Math.floor(b.t / DAY), c = by.get(d); return c > 0 && b.c > 0 && ![0, 6].includes(new Date(b.t).getUTCDay()) ? [[d, (b.c / c) * scale]] : []; }); if (all.length < 500) return null;
  const [day, now] = all.at(-1); const ten = all.filter(([d]) => d > day - 3653), v = ten.map((x) => x[1]).sort((a, b) => a - b); const iso = (d) => new Date(d * DAY).toISOString().slice(0, 10);
  const week = new Map(); for (const [d, x] of ten) week.set(Math.floor((d + 3) / 7), [iso(d), round(x, 4)]);
  const back = (n) => { let r = null; for (const [d, x] of ten) { if (d > day - n) break; r = x; } return round(r, 4); };
  return { now: round(now, 4), at: iso(day), rank: Math.round((v.filter((x) => x <= now).length / v.length) * 100), years: round((day - ten[0][0]) / 365.25, 1), median: round(median(v), 4), low: round(v[0], 4), high: round(v.at(-1), 4), month: back(30), year: back(365), rows: [...week.values()] };
}
async function ratios() {
  const y = new Date().getUTCFullYear(), out = {}, failed = [];
  const series = async (m) => { const l = []; for (let i = y - 10; i <= y; i++) { const b = await get(`https://github.com/${REPO}/releases/download/hist-${m}/d1_${i}.csv.gz`, 'buffer').catch(() => null); if (b) l.push(...candles(gunzipSync(b).toString('utf8'))); } return l; };
  const gold = await series('XAUUSD');
  for (const [id, m, turn] of [['silver', 'XAGUSD', false], ['copper', 'COPPER', true], ['oil', 'USOIL', false], ['shares', 'US500', true]]) try {
    const other = await series(m); const r = turn ? ratio(other, gold, id === 'copper' ? 1000 : 1) : ratio(gold, other); if (!r) throw new Error('not enough days'); if (Date.now() - Date.parse(r.at) > 8 * DAY) throw new Error(`newest day ${r.at}`); out[id] = r;
  } catch (e) { failed.push(`${m}: ${e.message}`); }
  if (!Object.keys(out).length) throw new Error(failed.join('; ')); return { source: 'Own archive of daily candles', pairs: out, failed };
}
/** Pure: one line of the Nasdaq earnings calendar. Amounts come as text ("$1,234", "($0.12)"). */
export function earningsRow(r, date) {
  const n = (v) => { const t = String(v ?? '').replace(/[$,%\s]/g, ''); if (!t || /^(N\/A|--)$/i.test(t)) return null; const x = Number(t.replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(x) ? x : null; };
  const cap = n(r.marketCap); return { date, symbol: String(r.symbol || ''), name: String(r.name || '').slice(0, 60), when: /pre/.test(r.time || '') ? 'before' : /after/.test(r.time || '') ? 'after' : null, cap: cap ? round(cap / 1e9, 1) : null, forecast: n(r.epsForecast), before: n(r.lastYearEPS), eps: n(r.eps), surprise: n(r.surprise), quarter: r.fiscalQuarterEnding || null };
}
async function earnings() {
  const day = (i) => new Date(Date.now() + i * DAY); const next = [], past = [], failed = []; let read = 0;
  for (let i = -21; i <= 15; i++) { const d = day(i); if ([0, 6].includes(d.getUTCDay())) continue; const iso = d.toISOString().slice(0, 10);
    const j = await get(`https://api.nasdaq.com/api/calendar/earnings?date=${iso}`, 'json').catch(() => null); if (!j?.data) { failed.push(iso); continue; } read++;
    const rows = (j.data.rows || []).map((r) => earningsRow(r, iso)).filter((r) => r.symbol && r.cap >= 2).sort((a, b) => b.cap - a.cap).slice(0, i < 0 ? 10 : 25); for (const r of rows) (r.eps !== null ? past : i >= 0 ? next : []).push(r); }
  if (read < 8) throw new Error(`only ${read} days answered`); return { source: 'Nasdaq earnings calendar', failed, next, past: past.sort((a, b) => b.date.localeCompare(a.date) || b.cap - a.cap), days: read };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || 'out/market-lab.json'; let old = {}; try { old = await get(`https://raw.githubusercontent.com/${REPO}/market-lab/market-lab.json`, 'json', 1) || {}; } catch { /* first run */ }
  const out = { version: 1, generatedAt: new Date().toISOString(), parts: {} };
  for (const [name, fn] of Object.entries({ hours, pulse, vix, auctions, ratios, earnings })) {
    try { out.parts[name] = { ok: true, at: new Date().toISOString(), ...await fn() }; console.log(`${name}: ok`, JSON.stringify(out.parts[name].failed || '')); }
    catch (e) { console.log(`${name}: ${e.message}`); out.parts[name] = old.parts?.[name]?.source ? { ...old.parts[name], ok: false, error: String(e.message).slice(0, 200) } : { ok: false, error: String(e.message).slice(0, 200) }; }
  }
  if (!Object.values(out.parts).some((p) => p.ok)) { console.error('Nothing could be collected; the previous file stays.'); process.exit(1); }
  fs.mkdirSync(file.replace(/[^/]+$/, '') || '.', { recursive: true }); fs.writeFileSync(file, JSON.stringify(out)); console.log(`${Math.round(fs.statSync(file).size / 1024)} KB`);
}
