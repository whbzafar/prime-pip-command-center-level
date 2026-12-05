import React from 'react';
import { useMarketFundamentals, fmt, ageLabel } from '../../hooks/useMarketFundamentals';

const LABELS: Record<string, string> = { GOLD: 'Gold', SILVER: 'Silver', CRUDE_OIL: 'WTI Crude', BRENT: 'Brent Crude', NATGAS: 'Natural Gas', COPPER: 'Copper', PLATINUM: 'Platinum' };
const cls = (s: number | null) => (s === null ? 'text-slate-400' : s >= 12 ? 'text-emerald-300' : s <= -12 ? 'text-rose-300' : 'text-cyan-300');

/** Live, auto-refreshing fundamentals for every tracked commodity, with the full score breakdown. */
export const LiveCommodityPanel: React.FC = () => {
  const { data, loading } = useMarketFundamentals();
  const [open, setOpen] = React.useState<string>('GOLD');
  const rows = Object.entries(data?.commodities || {});
  const sel = data?.commodities?.[open];
  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-amber-500/30 space-y-4 font-mono-code text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-military font-bold text-slate-100 text-sm tracking-wider">LIVE COMMODITY FUNDAMENTALS · ALL MARKETS</h3>
        <span className="text-[10px] text-slate-500">Sources: FRED, EIA weekly petroleum, Yahoo Finance futures · updated {ageLabel(data?.updatedAt)}</span>
      </div>
      {loading && !rows.length && <p className="text-slate-500">Loading live data…</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {rows.map(([k, v]) => (
          <button key={k} type="button" onClick={() => setOpen(k)} className={`p-2.5 rounded-xl border text-left cursor-pointer ${open === k ? 'border-amber-500/60 bg-amber-950/20' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'}`}>
            <span className="text-[10px] text-slate-400 block">{LABELS[k] || k}</span>
            <span className="font-bold text-slate-100 block">{v.price != null ? v.price.toLocaleString() : '—'}</span>
            <span className={`text-[10px] font-bold ${cls(v.score)}`}>{v.score !== null ? `${v.score > 0 ? '+' : ''}${v.score}` : '—'} {String(v.bias).replace('_', ' ')}</span>
            <span className="text-[9px] text-slate-500 block">1M {fmt(v.change1mPct, 1, '%')} · cov {v.coverage}%</span>
          </button>
        ))}
      </div>
      {sel && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span>Price date: <strong className="text-slate-200">{sel.priceDate || '—'}</strong> ({sel.priceSource || 'n/a'})</span>
            <span>3M: <strong className="text-slate-200">{fmt(sel.change3mPct, 1, '%')}</strong></span>
            <span>Vs 200-day: <strong className="text-slate-200">{fmt(sel.vsSma200Pct, 1, '%')}</strong></span>
            <span>20d volatility: <strong className="text-slate-200">{fmt(sel.realizedVol20d, 1, '%')}</strong></span>
            {open === 'GOLD' && <>
              <span>10Y real yield: <strong className="text-slate-200">{fmt(sel.usRealYield10Y, 2, '%')}</strong></span>
              <span>5Y breakeven: <strong className="text-slate-200">{fmt(sel.inflationBreakeven5Y, 2, '%')}</strong></span>
              <span>Broad dollar 3M: <strong className="text-slate-200">{fmt(sel.dollar3mChangePct, 1, '%')}</strong></span>
              <span>Gold–real-yield corr (60d): <strong className="text-slate-200">{fmt(sel.goldRealYieldCorrelation60d, 2)}</strong></span>
              <span>GVZ: <strong className="text-slate-200">{fmt(sel.goldVolatilityGVZ, 1)}</strong></span>
            </>}
            {open === 'SILVER' && <span>Gold/silver ratio: <strong className="text-slate-200">{fmt(sel.goldSilverRatio, 1)}</strong> (1y median {fmt(sel.goldSilverRatioMedian1y, 1)})</span>}
            {(open === 'CRUDE_OIL' || open === 'BRENT') && <>
              <span>Brent–WTI: <strong className="text-slate-200">{fmt(sel.brentWtiSpread, 2)}</strong></span>
              <span>Crude stocks: <strong className="text-slate-200">{fmt(sel.crudeStocksMb, 1, ' Mb')}</strong> ({fmt(sel.crudeStocksVs5yAvgPct, 1, '%')} vs 5y avg, {sel.inventoryAsOf || '—'})</span>
              <span>Refinery use: <strong className="text-slate-200">{fmt(sel.refineryUtilizationPct, 1, '%')}</strong></span>
            </>}
          </div>
          <div className="space-y-1.5">
            {sel.parts.map((p: any) => (
              <div key={p.name} className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-200 block">{p.name} <span className="text-slate-500 font-normal">(weight {p.weight})</span></span>
                  <span className="text-[11px] text-slate-400">{p.score === null ? 'No data right now; excluded from the score.' : p.detail}</span>
                </div>
                <span className={`shrink-0 font-bold ${cls(p.score)}`}>{p.score === null ? '—' : `${p.score > 0 ? '+' : ''}${Math.round(p.score)}`}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500">{sel.method}</p>
        </div>
      )}
    </div>
  );
};
