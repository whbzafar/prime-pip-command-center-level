/**
 * Collects the Australian 2Y / 10Y government bond yields from the RBA (table F2) and writes one JSON file.
 *   npx tsx scripts/collect-yields.ts out/yields.json
 * The RBA blocks the small production host but answers GitHub's runners, so a scheduled Action runs this and
 * publishes the file to the `yields-data` branch (see .github/workflows/yields-data.yml).
 */
import fs from 'fs';
import { parseRba } from '../server/macro/sources/yields.js';

const out = process.argv[2] || 'yields.json';
const res = await fetch('https://www.rba.gov.au/statistics/tables/csv/f2-data.csv', { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } });
if (!res.ok) { console.error(`RBA answered ${res.status}`); process.exit(1); }
const { two, ten } = parseRba(await res.text());
const cut = new Date(Date.now() - 260 * 86_400_000).toISOString().slice(0, 10);
const arr = (m: Map<string, number>) => [...m].filter(([d]) => d >= cut).sort((a, b) => a[0].localeCompare(b[0]));
const series = { AUD_2Y: arr(two), AUD_10Y: arr(ten) };
console.log(`AUD 2Y ${series.AUD_2Y.length} pts (last ${series.AUD_2Y.at(-1)}), 10Y ${series.AUD_10Y.length} pts (last ${series.AUD_10Y.at(-1)})`);
if (series.AUD_10Y.length < 30 || series.AUD_2Y.length < 30) { console.error('Too few points — not publishing.'); process.exit(1); }
const last = series.AUD_10Y.at(-1)![0];
if ((Date.now() - Date.parse(last)) / 86_400_000 > 10) { console.error(`Latest RBA print ${last} is too old — not publishing.`); process.exit(1); }
fs.mkdirSync(out.split('/').slice(0, -1).join('/') || '.', { recursive: true });
fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: 'Reserve Bank of Australia table F2', series }));
