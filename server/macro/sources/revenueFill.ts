/**
 * Revenue rebuild for the company-fundamentals snapshot.
 *
 * Yahoo's fundamentals-timeseries now returns no points for TotalRevenue, but it still returns gross profit, cost of revenue
 * and operating revenue. Revenue is, by accounting identity, gross profit + cost of revenue, so when the direct series is absent
 * it is rebuilt from those REPORTED numbers on dates where both exist. Nothing is estimated: if neither route has data the
 * series stays absent and the scorer leaves that indicator empty.
 */
export type Series = Array<[string, number]>;
export type TsMap = Record<string, Series>;

/** Extra series the collector must ask for so revenue can be rebuilt. They are removed again after use. */
export const REVENUE_HELPERS = [
  'annualGrossProfit', 'quarterlyGrossProfit', 'annualCostOfRevenue', 'quarterlyCostOfRevenue', 'annualOperatingRevenue', 'quarterlyOperatingRevenue',
] as const;

const DAY = 86_400_000;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;

function sumOnSharedDates(a: Series | undefined, b: Series | undefined): Series {
  if (!a?.length || !b?.length) return [];
  const m = new Map(b.map(([d, v]) => [d, v]));
  return a.filter(([d,v]) => Number.isFinite(v) && Number.isFinite(m.get(d)) && m.get(d)! >= 0).map(([d, v]) => [d, v + (m.get(d) as number)] as [string, number]).filter(([, v]) => Number.isFinite(v) && v > 0);
}

function rebuild(ts: TsMap, period: 'annual' | 'quarterly'): { series: Series; basis: string } | null {
  const viaGross = sumOnSharedDates(ts[`${period}GrossProfit`], ts[`${period}CostOfRevenue`]);
  if (viaGross.length) return { series: viaGross.sort((x, y) => x[0].localeCompare(y[0])), basis: 'gross profit + cost of revenue (reported)' };
  const op = (ts[`${period}OperatingRevenue`] || []).filter(([, v]) => Number.isFinite(v) && v > 0);
  if (op.length) return { series: [...op].sort((x, y) => x[0].localeCompare(y[0])), basis: 'operating revenue (reported)' };
  return null;
}

/** Sum of four consecutive reported quarters, only when they are really consecutive (about three months apart). */
export function trailingFromQuarterly(q: Series): Series {
  const out: Series = [];
  for (let i = 3; i < q.length; i++) {
    const w = q.slice(i - 3, i + 1);
    const ok = w.every((p, k) => Number.isFinite(p[1]) && (k === 0 || (days(w[k - 1][0], p[0]) >= 70 && days(w[k - 1][0], p[0]) <= 110)));
    if (ok) out.push([q[i][0], w.reduce((s, p) => s + p[1], 0)]);
  }
  return out;
}

export function fillRevenue(input: TsMap): { ts: TsMap; basis: string | null; bases: Record<string, string> } {
  const bases: Record<string, string> = {};
  const ts: TsMap = { ...input };
  let basis: string | null = null;
  for (const period of ['annual', 'quarterly'] as const) {
    const key = `${period}TotalRevenue`;
    if (ts[key]?.length) continue;
    const r = rebuild(input, period);
    if (r) { ts[key] = r.series; basis = bases[period] = r.basis; }
  }
  if (!ts.trailingTotalRevenue?.length && ts.quarterlyTotalRevenue?.length) {
    const t = trailingFromQuarterly(ts.quarterlyTotalRevenue);
    if (t.length) {
      ts.trailingTotalRevenue = t;
      bases.trailing = 'four consecutive quarters of ' + (bases.quarterly || 'reported total revenue');
    }
  }
  for (const h of REVENUE_HELPERS) delete ts[h];
  return { ts, basis, bases };
}
