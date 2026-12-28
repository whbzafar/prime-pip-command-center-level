import {fetchMonths,validPoints} from '../server/macro/bondHistory.js';
/**
 * Collects the yields that the small production host cannot fetch itself and writes one JSON file:
 *   AUD 2Y/10Y  Reserve Bank of Australia table F2 (blocks the production host)
 *   CHF, NZD    TradingView daily government-bond closes (SNB's daily cube ended in 2025; RBNZ blocks bots)
 *   npx tsx scripts/collect-yields.ts out/yields.json
 * A scheduled Action runs this and publishes the file to the `yields-data` branch (see .github/workflows/yields-data.yml).
 * Each currency is collected on its own; the file is published when at least one of them succeeds.
 */
import fs from 'fs';
import {collectSeries,monitored} from '../server/macro/sources/seriesBackup.js';
import { parseEcb,parseRba } from '../server/macro/sources/yields.js';
import { tvDailyBars } from './tvHistory.js';

const out = process.argv[2] || 'yields.json';
const DAY = 86_400_000;
const cut = new Date(Date.now() - 260 * DAY).toISOString().slice(0, 10);
const series: Record<string, Array<[string, number]>> = {};
const sources: Record<string, string> = {};
const problems: string[] = [];
const fresh = (a: Array<[string, number]>, maxDays: number) => a.length >= 30 && (Date.now() - Date.parse(a.at(-1)![0])) / DAY <= maxDays;

try {
  const res = await fetch('https://www.rba.gov.au/statistics/tables/csv/f2-data.csv', { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } });
  if (!res.ok) throw new Error(`RBA answered ${res.status}`);
  const { two, ten } = parseRba(await res.text());
  const arr = (m: Map<string, number>) => [...m].filter(([d]) => d >= cut).sort((a, b) => a[0].localeCompare(b[0]));
  const a2 = arr(two); const a10 = arr(ten);
  if (!fresh(a2, 10) || !fresh(a10, 10)) throw new Error('RBA series too short or too old');
  series.AUD_2Y = a2; series.AUD_10Y = a10; sources.AUD = 'Reserve Bank of Australia table F2';
} catch (e: any) { problems.push(`AUD: ${e.message}`); }

const TV: Record<string, [string, string]> = { CHF: ['TVC:CH02Y', 'TVC:CH10Y'], NZD: ['TVC:NZ02Y', 'TVC:NZ10Y'] };
for (const [ccy, [s2, s10]] of Object.entries(TV)) {
  try {
    const [b2, b10] = await Promise.all([tvDailyBars(s2, 260), tvDailyBars(s10, 260)]);
    const a2 = b2.map((b) => [b.date, b.close] as [string, number]); const a10 = b10.map((b) => [b.date, b.close] as [string, number]);
    if (!fresh(a2, 8) || !fresh(a10, 8)) throw new Error(`TradingView series too short or too old (2Y ${a2.length}, 10Y ${a10.length})`);
    series[`${ccy}_2Y`] = a2; series[`${ccy}_10Y`] = a10; sources[ccy] = `TradingView daily ${ccy === 'CHF' ? 'Swiss Confederation' : 'New Zealand government'} bond yield`;
  } catch (e: any) { problems.push(`${ccy}: ${e.message}`); }
}

// Core inflation (YoY) that neither the OECD feed (retired) nor the calendar carries: Swiss monthly, New Zealand quarterly.
const CORE: Record<string, { sym: string; tf: string; maxAgeDays: number; label: string }> = {
  CH: { sym: 'ECONOMICS:CHCIR', tf: '1M', maxAgeDays: 75, label: 'Swiss Federal Statistical Office core inflation (via TradingView)' },
  NZ: { sym: 'ECONOMICS:NZCIR', tf: '3M', maxAgeDays: 200, label: 'Stats NZ core inflation (via TradingView)' },
};
for (const [c, { sym, tf, maxAgeDays, label }] of Object.entries(CORE)) {
  try {
    const bars = await tvDailyBars(sym, 40, 25_000, tf);
    const a = bars.map((b) => [b.date, b.close] as [string, number]);
    if (a.length < 6 || (Date.now() - Date.parse(a.at(-1)![0])) / DAY > maxAgeDays) throw new Error(`core inflation series too short or too old (${a.length} pts, last ${a.at(-1)?.[0]})`);
    series[`${c}_CORE`] = a; sources[`${c}_CORE`] = label;
  } catch (e: any) { problems.push(`${c} core: ${e.message}`); }
}

for (const [k, v] of Object.entries(series)) console.log(`${k} ${v.length} pts, last ${JSON.stringify(v.at(-1))}`);
if (problems.length) console.warn('Problems:', problems.join(' | '));
if (!Object.keys(series).length) { console.error('Nothing collected — not publishing.'); process.exit(1); }
// Keep the scheduled macro exports separate from the government curve data.
const fred=Object.fromEntries(await Promise.all(monitored.map(async id=>{
  const rows=await collectSeries(id);
  console.log(id,rows.length,rows.at(-1)?.date||'unavailable');
  return [id,rows] as const;
})));
// Additional Scenario Lab fallback. Keep macro exports intact if any provider fails.
const monthly:Record<string,unknown>={},daily:Record<string,unknown>={}
const codes=['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF']
await Promise.all(codes.map(async code=>{
  try{
    const rows=await fetchMonths(code,Date.now())
    if(rows.length)monthly[code]=rows.slice(-24)
  }catch{console.warn(code,'monthly yield unavailable')}
}))
try{
  const ecb=async (tenor:string)=>{
    const url='https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_'+tenor+'?format=csvdata'
    const r=await fetch(url,{signal:AbortSignal.timeout(30000)})
    if(!r.ok)throw Error()
    return validPoints([...parseEcb(await r.text())].map(([date,value])=>({date,value})),Date.now()).at(-1)
  }
  const [two,ten]=await Promise.all([ecb('2Y'),ecb('10Y')])
  if(two&&ten&&two.date===ten.date&&Date.now()-Date.parse(ten.date)<8*DAY)daily.EUR={two,ten,source:'ECB euro-area AAA government yield curve'}
}catch{console.warn('ECB daily curve unavailable')}
await Promise.all(['US','GB','JP','CA','AU','NZ','CH'].map(async country=>{
  const code=codes.find(c=>c.startsWith(country))!
  try{
    const read=async (t:string)=>{
      const existing=series[code+'_'+t]
      const pts=existing?existing.map(([date,value])=>({date,value})):(await tvDailyBars('TVC:'+country+t.padStart(3,'0'),40,18000)).map(b=>({date:b.date,value:b.close}))
      return validPoints(pts,Date.now()).at(-1)
    }
    const two=await read('2Y'),ten=await read('10Y')
    if(two&&ten&&two.date===ten.date&&Date.now()-Date.parse(ten.date)<8*DAY)
      daily[code]={two,ten,source:sources[code]||'TradingView daily government bond closes'}
  }catch{console.warn(code,'daily curve unavailable')}
}))
fs.mkdirSync(out.split('/').slice(0, -1).join('/') || '.', { recursive: true });
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: 'RBA table F2 + TradingView', sources, series, fred, daily, monthly }));
