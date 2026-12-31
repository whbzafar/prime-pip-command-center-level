import { inflateRawSync } from 'node:zlib';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
const get = async (u, h = {}) => { const r = await fetch(u, { headers: { ...UA, ...h }, redirect: 'follow', signal: AbortSignal.timeout(30000) }); return [r.status, Buffer.from(await r.arrayBuffer())]; };
const show = async (k, u, h, n = 1200) => { try { const [s, b] = await get(u, h); const t = b.toString('utf8').replace(/\s+/g, ' '); console.log(`\n### ${k} ${s} ${b.length}B\n${t.slice(0, n)}${t.length > n ? `\n …END… ${t.slice(-500)}` : ''}`); } catch (e) { console.log(`\n### ${k} ERROR ${e.message} ${e.cause?.code || ''}`); } };
function unzip(b) { const out = {}; let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--; let p = b.readUInt32LE(e + 16); for (let i = b.readUInt16LE(e + 10); i > 0; i--) { const m = b.readUInt16LE(p + 10), c = b.readUInt32LE(p + 20), n = b.readUInt16LE(p + 28), x = b.readUInt16LE(p + 30), k = b.readUInt16LE(p + 32), o = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + n); const s = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28); if (/\.xml$/.test(name)) out[name] = (m ? inflateRawSync(b.subarray(s, s + c)) : b.subarray(s, s + c)).toString('utf8'); p += 46 + n + x + k; } return out; }
try { const [s, b] = await get('https://api.spdrgoldshares.com/api/v1/historical-archive?exchange=NYSE&lang=en&product=gld'); const z = unzip(b); console.log('### GLD', s, Object.entries(z).map(([k, v]) => `${k}:${v.length}`).join(' ')); for (const k of Object.keys(z).filter((x) => /sheet\d/.test(x))) { console.log(k, z[k].slice(0, 1500), '…END…', z[k].slice(-1500)); } console.log('strings', (z['xl/sharedStrings.xml'] || '').slice(0, 1500)); console.log(z['xl/workbook.xml']?.slice(0, 900)); } catch (e) { console.log('GLD', e.message); }
for (const c of ['CN', 'IN', 'PL', 'TR']) try { const [s, b] = await get(`https://api.db.nomics.world/v22/series/IMF/IFS/M.${c}.RAFAGOLDV_OZT?observations=1&metadata=0`); const d = JSON.parse(b).series.docs[0]; console.log('### IFS', c, s, d.period.at(-1), d.value.at(-1), d.indexed_at); } catch (e) { console.log('IFS', c, e.message); }
await show('imfnew', 'https://api.imf.org/external/sdmx/2.1/data/IRFCL/CHN.IRFCLDT1_IRFCL56_FTO..M?startPeriod=2026-06', { Accept: 'application/json' });
await show('imfnew2', 'https://api.imf.org/external/sdmx/2.1/dataflow/all/IRFCL', { Accept: 'application/json' }, 900);
await show('imf3', 'https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/CHN.*.*.M?lastNObservations=1', { Accept: 'application/json' }, 2500);
await show('putcall', 'https://cdn.cboe.com/data/us/options/market_statistics/daily/2026-12-30_daily_options', {}, 1500);
await show('dividends', 'https://api.nasdaq.com/api/calendar/dividends?date=2027-01-05', {}, 900);
await show('ipo', 'https://api.nasdaq.com/api/ipo/calendar?date=2027-01', {}, 1500);
await show('ipo12', 'https://api.nasdaq.com/api/ipo/calendar?date=2026-12', {}, 900);
await show('splits', 'https://api.nasdaq.com/api/calendar/splits?date=2027-01-05', {}, 700);
await show('fedwatch', 'https://www.atlantafed.org/-/media/documents/cenfis/market-probability-tracker/mpt_histdata.csv', {}, 700);
await show('ucdp', 'https://www.policyuncertainty.com/media/All_Daily_Policy_Data.csv', {}, 400);
await show('gpr', 'https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls', {}, 100);
await show('congress', 'https://api.nasdaq.com/api/quote/AAPL/info?assetclass=stocks', {}, 600);
