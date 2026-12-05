import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Layers,
  Building,
  ShieldCheck,
  AlertTriangle,
  Info,
  ExternalLink,
  DollarSign,
  Camera,
} from 'lucide-react';
import { getAssetsByClass } from '../../data/marketUniverseData';
import { useMarketFundamentals, fmt, ageLabel } from '../../hooks/useMarketFundamentals';

interface MultiAssetStoredRecord {
  id: string;
  symbol: string;
  name: string;
  category?: string;
  price: number;
  changePercent?: number;
  change24hPct?: number;
  score: number;
  bias: string;
  keyMetric1Label?: string;
  keyMetric1Value?: string;
  keyMetric2Label?: string;
  keyMetric2Value?: string;
  keyMetric3Label?: string;
  keyMetric3Value?: string;
  metric1Label?: string;
  metric1Value?: string;
  metric2Label?: string;
  metric2Value?: string;
  drivers?: string[];
  primaryDriver?: string;
  updatedAt?: string;
  lastUpdated?: string;
}

const STOCK_SOURCES = ['Nasdaq.com financial statements & consensus estimates', 'U.S. SEC filings (10-K / 10-Q)', 'Company investor relations'];
const biasClass = (s: number | null) =>
  s === null ? 'bg-slate-800 text-slate-400 border-slate-700' : s >= 12 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : s <= -12 ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';

interface StockIntelligenceViewProps {
  onOpenImageExtractor?: (target?: string) => void;
}

export const StockIntelligenceView: React.FC<StockIntelligenceViewProps> = ({
  onOpenImageExtractor,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NVDA');
  const { data, loading } = useMarketFundamentals();
  const stockAssets = getAssetsByClass('STOCK');
  const live = data?.stocks?.[selectedSymbol];

  return (
    <div className="space-y-6 font-mono-code text-xs">
      {/* Top Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-purple-500/30 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-500/15 text-purple-300 border border-purple-500/30">
              MODULE 08
            </span>
            <h2 className="text-base sm:text-lg font-military font-bold text-slate-100 tracking-wider">
              MEGA-CAP EQUITIES INTELLIGENCE
            </h2>
          </div>
          <p className="text-slate-400 mt-1 max-w-2xl">
            Corporate fundamental financial modeling, operating cash flow conversion, forward valuation multiples, and SEC disclosure verification.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenImageExtractor && (
            <button
              type="button"
              onClick={() => onOpenImageExtractor(selectedSymbol)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/40 text-xs font-military font-bold tracking-wider transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>UPLOAD PDF / IMAGE ({selectedSymbol})</span>
            </button>
          )}
          {/* Stock Selector */}
          <div className="flex items-center gap-1.5 bg-slate-900 p-1.5 rounded-xl border border-slate-800 flex-wrap">
            {stockAssets.map((asset) => (
              <button
                key={asset.symbol}
                type="button"
                onClick={() => setSelectedSymbol(asset.symbol)}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                  selectedSymbol === asset.symbol
                    ? 'bg-purple-500 text-slate-950 shadow-md shadow-purple-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {asset.symbol}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stock cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {stockAssets.map((asset) => {
          const m = data?.stocks?.[asset.symbol];
          const isSelected = selectedSymbol === asset.symbol;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => setSelectedSymbol(asset.symbol)}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                isSelected ? 'bg-purple-950/20 border-purple-500/50 shadow-md shadow-purple-500/10' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-military font-bold text-slate-100 text-xs">{asset.symbol}</span>
                <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase border ${biasClass(m?.score ?? null)}`}>
                  {m && m.score !== null ? `${m.bias.replace('_', ' ')} (${m.score > 0 ? '+' : ''}${m.score})` : loading ? 'LOADING' : 'NO DATA'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate mb-2">{asset.shortName}</p>
              <div className="text-[9px] text-slate-500 pt-1.5 border-t border-slate-800 flex justify-between">
                <span>Fwd P/E:</span>
                <strong className="text-slate-200">{fmt(m?.forwardPe, 1, 'x')}</strong>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detailed Telemetry HUD */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-military font-bold text-slate-100 text-base">
              {live?.name || selectedSymbol} ({selectedSymbol}) — VALUATION & FUNDAMENTALS HUD
            </h3>
            <span className="text-slate-500 text-[11px]">
              Sources: {STOCK_SOURCES.join(' • ')} · updated {ageLabel(data?.updatedAt)}
            </span>
          </div>

          <span className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase bg-slate-900 border border-slate-700 text-purple-300">
            Valuation: {(live?.valuationStatus || 'DATA_UNAVAILABLE').replace('_', ' ')}
          </span>
        </div>

        {/* Financial metric cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          {[
            ['Price', fmt(live?.price, 2, ''), `${live?.priceDate || ''}`],
            ['Trailing P/E', fmt(live?.trailingPe, 1, 'x'), 'Price / last 4 quarters EPS'],
            ['Forward P/E', fmt(live?.forwardPe, 1, 'x'), 'Price / consensus EPS, current FY'],
            ['PEG', fmt(live?.pegRatio, 2), '< 1.5 growth at fair price'],
            ['Op. margin', fmt(live?.operatingMarginPct, 1, '%'), 'Latest fiscal year'],
            ['Revenue growth', fmt(live?.revenueGrowthPct, 1, '%'), 'Year over year'],
            ['FCF yield', fmt(live?.fcfYieldPct, 2, '%'), 'Free cash flow / market cap'],
            ['Target upside', fmt(live?.targetUpsidePct, 1, '%'), 'Analyst 1-year target'],
          ].map(([label, value, hint]) => (
            <div key={label} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block">{label}</span>
              <span className="text-base font-bold text-slate-100 mt-0.5 block">{value}</span>
              <span className="text-[9px] text-slate-500">{hint}</span>
            </div>
          ))}
        </div>
        {live && (
          <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
            <span>Score: <strong className="text-slate-200">{live.score ?? '—'}</strong> ({String(live.bias).replace('_', ' ')})</span>
            <span>Data coverage: <strong className="text-slate-200">{live.coverage}%</strong></span>
            <span>Beta: <strong className="text-slate-200">{fmt(live.beta, 2)}</strong></span>
            <span>EPS growth (consensus): <strong className="text-slate-200">{fmt(live.epsGrowthPct, 1, '%')}</strong></span>
            <span>Vs 200-day avg: <strong className="text-slate-200">{fmt(live.vsSma200Pct, 1, '%')}</strong></span>
          </div>
        )}

        {/* Fundamental Drivers */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-xs font-military font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            <span>What is driving the score (live inputs)</span>
          </h4>

          <div className="space-y-2">
            {(live?.drivers || []).map((driver: any, idx: number) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-slate-200 block">{driver.label}</span>
                  <span className="text-[11px] text-slate-400">{driver.note}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase self-start sm:self-auto shrink-0 border ${
                    driver.impact === 'BULLISH'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : driver.impact === 'BEARISH'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {driver.impact}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
