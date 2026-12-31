const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
const list = {
  insider: 'https://api.nasdaq.com/api/company/AAPL/insider-trades?limit=15&type=ALL&sortColumn=lastDate&sortOrder=DESC',
  short: 'https://api.nasdaq.com/api/quote/AAPL/short-interest?assetclass=stocks',
  inst: 'https://api.nasdaq.com/api/company/AAPL/institutional-holdings?limit=3&type=TOTAL',
  gldcsv: 'https://www.spdrgoldshares.com/assets/dynamic/GLD/GLD_US_archive_EN.csv',
  gldapi: 'https://api.spdrgoldshares.com/api/v1/historical-archive?exchange=NYSE&lang=en&product=gld',
  gldxls: 'https://www.ssga.com/us/en/intermediary/library-content/products/fund-data/etfs/us/navhist-us-en-gld.xlsx',
  imfgold: 'https://api.db.nomics.world/v22/series/IMF/IRFCL?limit=2&q=gold',
  imfifs: 'https://api.db.nomics.world/v22/series/IMF/IFS/M.PK.RAFAGOLDV_OZT?observations=1',
  imfifs2: 'https://api.db.nomics.world/v22/series/IMF/IFS/M.CN.RAFAGOLDV_OZT?observations=1',
  imfifs3: 'https://api.db.nomics.world/v22/series?provider_code=IMF&dataset_code=IFS&dimensions=%7B%22INDICATOR%22%3A%5B%22RAFAGOLDV_OZT%22%5D%2C%22FREQ%22%3A%5B%22M%22%5D%7D&limit=3&observations=1',
  fng: 'https://api.alternative.me/fng/?limit=8',
  icsa: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=ICSA&cosd=2026-09-01',
  finra: 'https://cdn.finra.org/equity/regsho/daily/CNMSshvol20261230.txt',
  finrasi: 'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest?limit=2',
  bis: 'https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.US+IN+TR+ZA+BR+MX+CN?lastNObservations=2&format=csv',
  ofr: 'https://data.financialresearch.gov/v1/series/timeseries?mnemonic=FNYR-SOFR-A&start_date=2026-12-01',
  sec: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&count=5&output=atom',
};
for (const [k, u] of Object.entries(list)) { const t = Date.now(); try { const r = await fetch(u, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(25000) }); const b = Buffer.from(await r.arrayBuffer()); const s = b.toString('utf8'); console.log(`\n### ${k} ${r.status} ${b.length}B ${Date.now() - t}ms ${r.headers.get('content-type')}\n${s.slice(0, 1500).replace(/\s+/g, ' ')}${s.length > 1500 ? `\n …END… ${s.slice(-500).replace(/\s+/g, ' ')}` : ''}`); } catch (e) { console.log(`\n### ${k} ERROR ${e.message} ${e.cause?.code || ''}`); } }
