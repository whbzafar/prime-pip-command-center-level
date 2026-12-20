import type { YahooRec, Series } from './snapshot.js';

// Reviewed single-quarter figures in the units printed in the linked statements.
// Each pair is [current quarter, comparative quarter]. Never combine columns
// from different statements. The holding company's quarter includes no sales.
type Comparison = readonly [number, number];
interface Filing {
  issuer: string;
  url: string;
  approved: string;
  sales?: Comparison;
  operating: Comparison;
  net: Comparison;
}
const end = '2026-09-30';
const prior = '2025-09-30';
const filings: Record<string, Filing> = {
  ENGROH: {
    issuer: 'Engro Holdings', url: 'https://www.engro.com/app/media/2026/10/EHL-Third-Quarterly-Report-2026.pdf#page=29', approved: '2026-10-28',
    // The comparative column was restated by the issuer.
    sales: [188091332,146640327], operating: [41404098,34954535], net: [17983545,13707129],
  },
  HUBC: {
    issuer: 'The Hub Power Company', url: 'https://hubpower.com/wp-content/uploads/2026/10/PSX-8373-Financial-Results-September-30-2026.pdf#page=9', approved: '2026-10-28',
    sales: [22108608,17397174], operating: [8877515,8162739], net: [14623490,13278817],
  },
  AVN: {
    issuer: 'Avanceon', url: 'https://www.avanceon.ae/wp-content/uploads/2026/11/Third-Quaterly-Report.pdf#page=21', approved: '2026-10-29',
    sales: [4835177,2166212], operating: [-582264,-211773], net: [-825381,-317140],
  },
  TRG: {
    issuer: 'TRG Pakistan', url: 'https://trg.com.pk/app/media/2026/10/TRG-First-Quarterly-Report-September-2026.pdf#page=12', approved: '2026-10-29',
    operating: [-94969,-191032], net: [2754629,6867756],
  },
};
const day = 86400000;
const asPkr = ([latest, previous]: Comparison): Series => [[prior, previous*1000], [end, latest*1000]];

export function latestIncomePeriod(r?: YahooRec | null): string | undefined {
  if (!r) return;
  return Object.entries(r.ts)
    .filter(([key]) => /^(annual|quarterly|trailing)(NetIncome|OperatingIncome|TotalRevenue)$/.test(key))
    .map(([,values]) => values.at(-1)?.[0]).filter((date): date is string => !!date).sort().at(-1);
}

// No network requests in the scoring loop. Stop using a reviewed comparison
// once a newer statement arrives or its reporting window ends.
export function issuerQuarter(symbol: string, r: YahooRec | null, now: number) {
  const f = Object.hasOwn(filings, symbol) ? filings[symbol] : undefined;
  if (!f || !Number.isFinite(now) || now < Date.parse(f.approved) + day ||
      now > Date.parse(end) + 150 * day || (latestIncomePeriod(r) ?? '') > end) return null;
  const ts: YahooRec['ts'] = {
    quarterlyNetIncome: asPkr(f.net), quarterlyOperatingIncome: asPkr(f.operating)
  };
  if (f.sales) ts.quarterlyTotalRevenue = asPkr(f.sales);
  const record: YahooRec = {y: symbol+'.KA', price: null, currency:'PKR', change1y:null, mcap:null,
    fd:{}, sd:{}, ks:{}, ts };
  return { record, end, approved:f.approved, issuer: f.issuer, url:f.url, basis: f.sales ? 'Consolidated' : 'Company' };
}

const reports: Record<string,string> = {
  KEL: 'https://ke.com.pk/financial-data/',
  UNITY: 'https://unityfoods.pk/investor-relations.html',
};
export const monitoredReports = Object.keys(reports);
export function issuerLink(symbol: string) {
  return Object.hasOwn(reports,symbol) ? reports[symbol] : undefined;
}
