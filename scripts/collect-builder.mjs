#!/usr/bin/env node
// DATA FOR THE TOOL BUILDER — free public sources that no page used before. Collected on GitHub's machines, published as one small file (builder.json).
// The Pro Evolution Engine (server/evolution) turns every table that is complete and young enough into a tool, and takes the tool away when it is not.
//   insiders  real purchases and sales by managers on the open market, 90 days (filed with the SEC, read from Nasdaq)
//   shorts    shares sold short and how many days it would take to buy them back (FINRA, twice a month)
//   gold      gold held by central banks and governments (International Monetary Fund, monthly)
//   putcall   options bought for falling against rising prices (Cboe, daily)
//   policy    how often US newspapers write about uncertain economic policy (Baker, Bloom and Davis, daily)
//   crypto    mood of the crypto market (alternative.me, daily)
//   listings  companies that are new on the US exchanges or about to come (Nasdaq); has no recipe, the builder shows it by itself
// To add a source: add one function here. If no recipe knows the table, the builder shows it as a plain list by itself (give it `title`, `columns` and `rows`).
// A source that forbids passing its data on (such as the SPDR gold fund's file) is not used.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level', DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => { const t = String(v ?? '').replace(/[$,%\s]/g, ''); if (!t || /^(N\/A|--)$/i.test(t)) return null; const x = Number(t.replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(x) ? x : null; };

async function get(url, { as = 'json', tries = 3, ...o } = {}) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { redirect: 'follow', ...o, headers: { 'User-Agent': 'Mozilla/5.0 (PrimePipFX market lab)', Accept: '*/*', ...o.headers }, signal: AbortSignal.timeout(40_000) }); if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return as === 'json' ? await r.json() : await r.text(); }
    catch (e) { if (i >= tries) throw new Error(`${new URL(url).hostname}: ${e.message}`); await wait(1500 * i); }
  }
}
/** The US companies of this terminal, read from its own lists. */
export const tickers = (source) => [...new Set([...source.matchAll(/(?:ticker: *|\bus\()'([A-Z.-]+)'/g)].map((m) => m[1].replace('-', '.')))];

/** Pure: only real purchases and sales on the open market. Grants, taxes paid in shares and options say nothing about what a manager thinks of the price.
 *  "Automatic Buy" is left out as well: at Palantir, for example, it stands for shares that a fixed plan converts, not for money somebody spends. */
export function insiderRow(symbol, rows, now, days = 90) {
  const day = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m ? Date.UTC(+m[3], +m[1] - 1, +m[2]) : NaN; };
  const real = rows.filter((r) => /^(Buy|Sell|Automatic Sell)$/i.test(r.transactionType || '')).map((r) => ({ t: day(r.lastDate), buy: /buy/i.test(r.transactionType), value: (num(r.sharesTraded) || 0) * (num(r.lastPrice) || 0), who: r.insider })).filter((r) => r.t > now - days * DAY && r.t <= now + DAY && r.value > 0);
  const side = (buy) => { const l = real.filter((r) => r.buy === buy); return { n: l.length, people: new Set(l.map((r) => r.who)).size, value: Math.round(l.reduce((a, r) => a + r.value, 0)), last: l.length ? iso(Math.max(...l.map((r) => r.t))) : null }; };
  const buys = side(true), sells = side(false); return { symbol, buys: buys.n, buyers: buys.people, bought: buys.value, lastBuy: buys.last, sells: sells.n, sold: sells.value, lastSell: sells.last };
}
async function insiders(list) {
  const rows = []; let read = 0;
  for (const s of list) { const j = await get(`https://api.nasdaq.com/api/company/${s.replace('.', '/')}/insider-trades?limit=100&type=ALL&sortColumn=lastDate&sortOrder=DESC`, { tries: 2 }).catch(() => null); const t = j?.data?.transactionTable?.table?.rows; if (Array.isArray(t)) { read++; rows.push(insiderRow(s, t, Date.now())); } await wait(250); }
  if (read < list.length * 0.6) throw new Error(`only ${read} of ${list.length} companies answered`);
  return { source: 'SEC Form 4 filings, read from Nasdaq', asOf: iso(Date.now()), maxAgeDays: 7, read, rows: rows.filter((r) => r.buys || r.sells) };
}
/** Pure: the newest report of every share, with the change to the one before. */
export function shortRows(all) {
  const by = new Map(); for (const r of all) { if (!r?.symbolCode || !r.settlementDate) continue; const o = by.get(r.symbolCode); if (!o || r.settlementDate > o.settlementDate) by.set(r.symbolCode, r); }
  const newest = [...by.values()].map((r) => r.settlementDate).sort().at(-1); // a share that stopped reporting is not mixed with the current ones
  return { asOf: newest, rows: [...by.values()].filter((r) => r.settlementDate === newest && r.currentShortPositionQuantity > 0).map((r) => ({ symbol: r.symbolCode === 'BRKB' ? 'BRK.B' : r.symbolCode, shares: r.currentShortPositionQuantity, days: r.daysToCoverQuantity ?? null, change: r.changePercent ?? null })) };
}
async function shorts(list) {
  const j = await get('https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ limit: 1000, dateRangeFilters: [{ fieldName: 'settlementDate', startDate: iso(Date.now() - 50 * DAY), endDate: iso(Date.now()) }], domainFilters: [{ fieldName: 'symbolCode', values: list.map((s) => s.replace('.', '')) }] }) });
  const r = shortRows(Array.isArray(j) ? j : []); if (r.rows.length < Math.min(15, list.length * 0.6)) throw new Error(`only ${r.rows.length} shares answered`); return { source: 'FINRA, official short interest', maxAgeDays: 35, ...r };
}
/** Pure: gold in tonnes per country from the IMF's answer (series by country, observations by month). */
export function goldRows(j) {
  const st = j?.data?.structures?.[0], country = st?.dimensions?.series?.find((x) => x.id === 'COUNTRY')?.values ?? [], months = (st?.dimensions?.observation?.[0]?.values ?? []).map((v) => String(v.value ?? v.id).replace(/^(\d{4})-M(\d{2})$/, '$1-$2')); const TONNE = 32_150.7466;
  const rows = Object.entries(j?.data?.dataSets?.[0]?.series ?? {}).flatMap(([k, v]) => { const l = Object.entries(v.observations).map(([i, o]) => [months[+i], Number(o[0]) / TONNE]).filter(([m, x]) => /^\d{4}-\d{2}$/.test(m) && Number.isFinite(x) && x > 0).sort((a, b) => a[0].localeCompare(b[0])); if (!l.length) return [];
    
    // Now and then a country is stored in the wrong unit for a month (Brazil, November 2026: a thousand times too much). Such a value is passed over.
    const middle = l.map((x) => x[1]).sort((a, b) => a - b)[l.length >> 1]; const sane = l.filter((x) => x[1] < 9000 && x[1] < middle * 3 && x[1] > middle / 3); if (!sane.length) return [];
    const [at, now] = sane.at(-1), back = (n) => { const d = new Date(`${at}-15T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - n); const m = d.toISOString().slice(0, 7); const e = sane.find((x) => x[0] === m); return e ? Math.round((now - e[1]) * 10) / 10 : null; };
    return [{ country: country[+k.split(':')[0]]?.id, at, tonnes: Math.round(now * 10) / 10, quarter: back(3), year: back(12) }]; });
  const asOf = rows.map((r) => r.at).sort().at(-1); const limit = asOf && (() => { const d = new Date(`${asOf}-15T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 4); return d.toISOString().slice(0, 7); })();
  return { asOf, rows: rows.filter((r) => r.country && r.at >= limit).sort((a, b) => b.tonnes - a.tonnes) }; // countries that report late by more than four months are left out
}
const GOLD_COUNTRIES = 'USA DEU ITA FRA RUS CHN CHE IND JPN TUR NLD POL PRT UZB SAU GBR KAZ ESP AUT THA SGP BEL PHL EGY SWE ZAF MEX LBY GRC KOR ROU HUN BRA AUS DNK PAK ARG FIN CZE QAT ARE JOR IDN MYS KGZ'.split(' ');
async function gold() {
  const parts = []; // asked in groups, because one long address is refused
  for (let i = 0; i < GOLD_COUNTRIES.length; i += 15) { const j = await get(`https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/${GOLD_COUNTRIES.slice(i, i + 15).join('+')}.IRFCLDT1_IRFCL56V_FTO.*.M?lastNObservations=16`, { headers: { Accept: 'application/json' } }); if (j) parts.push(goldRows(j)); }
  const best = new Map(); for (const r of parts.flatMap((p) => p.rows)) { const o = best.get(r.country); if (!o || r.at > o.at) best.set(r.country, r); } const asOf = [...best.values()].map((r) => r.at).sort().at(-1);
  if (best.size < 10) throw new Error(`only ${best.size} countries answered`); return { source: 'International Monetary Fund, reserves data', asOf, maxAgeDays: 150, rows: [...best.values()].sort((a, b) => b.tonnes - a.tonnes) };
}
export const ratios = (j) => { const v = (n) => num(j?.ratios?.find((r) => r.name === n)?.value); return { total: v('TOTAL PUT/CALL RATIO'), index: v('INDEX PUT/CALL RATIO'), shares: v('EQUITY PUT/CALL RATIO') }; };
async function putcall(_list, old) {
  const known = new Map((old?.rows ?? []).map((r) => [r.date, r])); const rows = [];
  for (let i = 95; i >= 0; i--) { const t = Date.now() - i * DAY; if ([0, 6].includes(new Date(t).getUTCDay())) continue; const date = iso(t); if (known.has(date)) { rows.push(known.get(date)); continue; } const j = await get(`https://cdn.cboe.com/data/us/options/market_statistics/daily/${date}_daily_options`, { tries: 2 }).catch(() => null); const r = ratios(j); if (r.total && r.shares) rows.push({ date, ...r }); }
  if (rows.length < 30) throw new Error(`only ${rows.length} days`); return { source: 'Cboe Global Markets', asOf: rows.at(-1).date, maxAgeDays: 7, rows };
}
export const policyRows = (csv, from) => csv.trim().split('\n').slice(1).flatMap((l) => { const [d, m, y, v] = l.split(',').map(Number); if (!(y > 1980) || !Number.isFinite(v)) return []; const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return date >= from ? [{ date, value: v }] : []; });
async function policy() { const rows = policyRows(await get('https://www.policyuncertainty.com/media/All_Daily_Policy_Data.csv', { as: 'text' }) || '', iso(Date.now() - 1100 * DAY)); if (rows.length < 300) throw new Error('too few days'); return { source: 'Economic Policy Uncertainty, Baker, Bloom and Davis', asOf: rows.at(-1).date, maxAgeDays: 14, rows: rows.slice(-800) }; }
async function crypto() { const j = await get('https://api.alternative.me/fng/?limit=400'); const rows = (j?.data ?? []).map((r) => ({ date: iso(Number(r.timestamp) * 1000), value: Number(r.value) })).filter((r) => r.value >= 0 && r.value <= 100).reverse(); if (rows.length < 30) throw new Error('too few days'); return { source: 'Crypto Fear & Greed Index, alternative.me', asOf: rows.at(-1).date, maxAgeDays: 4, rows }; }

/** Pure: new and coming companies. Empty shells that only look for a company to buy (SPACs) are left out. */
export function listingRows(j) {
  const day = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; }; const shell = /acquisition|\bSPAC\b|blank check/i, fixed = (r) => /^10(\.0+)?$/.test(String(r.proposedSharePrice || '')) && /\bcorp\b|opportunit|capital|partners|holdings/i.test(r.companyName || ''); // such shells are always sold for exactly 10 dollars
  const one = (r, date, state) => ({ company: String(r.companyName || '').slice(0, 60), symbol: r.proposedTickerSymbol || null, date: day(date), price: r.proposedSharePrice ? String(r.proposedSharePrice) : null, size: num(r.dollarValueOfSharesOffered), state });
  return [...(j?.data?.priced?.rows ?? []).filter((r) => !fixed(r)).map((r) => one(r, r.pricedDate, 'Listed')), ...(j?.data?.upcoming?.upcomingTable?.rows ?? []).map((r) => one(r, r.expectedPriceDate, 'Coming'))].filter((r) => r.company && r.date && !shell.test(r.company));
}
async function listings() {
  const month = (n) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); }; const rows = []; let read = 0;
  for (const m of [month(-1), month(0), month(1)]) { const j = await get(`https://api.nasdaq.com/api/ipo/calendar?date=${m}`, { tries: 2 }).catch(() => null); if (j?.data) { read++; rows.push(...listingRows(j)); } }
  if (read < 2) throw new Error('the calendar did not answer');
  return { source: 'Nasdaq listing calendar', asOf: iso(Date.now()), maxAgeDays: 7, title: ['New companies on the exchange', 'اسٹاک ایکسچینج پر نئی کمپنیاں'], columns: [{ id: 'company', name: 'Company', kind: 'text' }, { id: 'symbol', name: 'Symbol', kind: 'text' }, { id: 'state', name: 'State', kind: 'text' }, { id: 'date', name: 'Day', kind: 'date' }, { id: 'price', name: 'Price ($)', kind: 'text' }, { id: 'size', name: 'Raised', kind: 'dollars' }], rows: rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || 'out/builder.json'; const list = tickers(['sources/edgar.ts', 'universe.ts'].map((f) => fs.readFileSync(new URL(`../server/macro/${f}`, import.meta.url), 'utf8')).join('\n')); let old = {};
  try { old = await get(`https://raw.githubusercontent.com/${REPO}/market-lab/builder.json`, { tries: 1 }) || {}; } catch { /* first run */ }
  const out = { version: 1, generatedAt: new Date().toISOString(), tables: {} };
  for (const [id, fn] of Object.entries({ insiders, shorts, gold, putcall, policy, crypto, listings })) {
    const before = old.tables?.[id];
    try { out.tables[id] = { ok: true, at: new Date().toISOString(), ...await fn(list, before) }; console.log(`${id}: ok, ${out.tables[id].rows.length} rows, as of ${out.tables[id].asOf}`); }
    catch (e) { const error = String(e.message).slice(0, 200); console.log(`${id}: ${error}`); out.tables[id] = before?.rows ? { ...before, ok: false, error } : { ok: false, error }; }
  }
  if (!Object.values(out.tables).some((t) => t.ok)) { console.error('Nothing could be collected; the previous file stays.'); process.exit(1); }
  fs.mkdirSync(file.replace(/[^/]+$/, '') || '.', { recursive: true }); fs.writeFileSync(file, JSON.stringify(out)); console.log(`${Math.round(fs.statSync(file).size / 1024)} KB`);
}
