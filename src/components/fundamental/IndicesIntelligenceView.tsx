import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Layers,
  ShieldCheck,
  AlertTriangle,
  Info,
  Calendar,
  ExternalLink,
  Search,
  Filter,
  Camera,
} from 'lucide-react';
import { CORE_MARKET_UNIVERSE, getAssetsByClass } from '../../data/marketUniverseData';
import { useMarketFundamentals, fmt, ageLabel } from '../../hooks/useMarketFundamentals';
import { formatCurrency } from '../../utils/currencyFormatter';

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
  metric1Label?: string;
  metric1Value?: string;
  metric2Label?: string;
  metric2Value?: string;
  drivers?: string[];
  primaryDriver?: string;
  updatedAt?: string;
  lastUpdated?: string;
}

const INDEX_SOURCES = ['FRED (real yields, credit spreads, financial conditions)', 'Yahoo Finance (prices, ETF valuation)', 'FRED (equity value / GDP history)'];
const biasClass = (s: number | null) =>
  s === null ? 'bg-slate-800 text-slate-400 border-slate-700' : s >= 12 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : s <= -12 ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';

interface IndicesIntelligenceViewProps {
  onOpenImageExtractor?: (target?: string) => void;
}

export const IndicesIntelligenceView: React.FC<IndicesIntelligenceViewProps> = ({
  onOpenImageExtractor,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NAS100');
  const { data, loading } = useMarketFundamentals();
  const indexAssets = getAssetsByClass('INDEX');
  const live = data?.indices?.[selectedSymbol];

  return (
    <div className="space-y-6 font-mono-code text-xs">
      {/* Top Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-blue-500/30 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/15 text-blue-300 border border-blue-500/30">
              MODULE 06
            </span>
            <h2 className="text-base sm:text-lg font-military font-bold text-slate-100 tracking-wider">
              INDICES MACRO INTELLIGENCE
            </h2>
          </div>
          <p className="text-slate-400 mt-1 max-w-2xl">
            Equity market macro valuation, real yield discount rate modeling, forward earnings yields, and credit spread liquidity diagnostics.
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
          {/* Index Selector Buttons */}
          <div className="flex items-center gap-2 bg-slate-900 p-1.5 rounded-xl border border-slate-800">
            {indexAssets.map((asset) => (
              <button
                key={asset.symbol}
                type="button"
                onClick={() => setSelectedSymbol(asset.symbol)}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                  selectedSymbol === asset.symbol
                    ? 'bg-blue-500 text-slate-950 shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {asset.symbol}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Index cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {indexAssets.map((asset) => {
          const m = data?.indices?.[asset.symbol];
          const isSelected = selectedSymbol === asset.symbol;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => setSelectedSymbol(asset.symbol)}
              className={`p-4 rounded-xl border text-left transition cursor-pointer relative overflow-hidden ${
                isSelected ? 'bg-blue-950/20 border-blue-500/50 shadow-lg shadow-blue-500/10' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-military font-bold text-slate-100 text-sm">{asset.symbol}</span>
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${biasClass(m?.score ?? null)}`}>
                  {m && m.score !== null ? `${m.bias.replace('_', ' ')} (${m.score > 0 ? '+' : ''}${m.score})` : loading ? 'LOADING' : 'NO DATA'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mb-3">{asset.displayName}</p>
              <div className="grid grid-cols-2 gap-2 text-[10px] pt-2 border-t border-slate-800/80">
                <div>
                  <span className="text-slate-500 block">Level:</span>
                  <span className="font-bold text-slate-200">{m?.price ? m.price.toLocaleString() : '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">3M change:</span>
                  <span className="font-bold text-cyan-400">{fmt(m?.change3mPct, 1, '%')}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Index Detailed Intelligence HUD */}
      <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-military font-bold text-slate-100 text-base">
              {live?.name || selectedSymbol} ({selectedSymbol}) — VALUATION & LIQUIDITY MATRIX
            </h3>
            <span className="text-slate-500 text-[11px]">
              Sources: {INDEX_SOURCES.join(' • ')} · updated {ageLabel(data?.updatedAt)}
            </span>
          </div>

          <span className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase bg-slate-900 border border-slate-700 text-slate-300">
            Valuation: <strong className="text-blue-400">{(live?.valuationStatus || 'DATA_UNAVAILABLE').replace('_', ' ')}</strong>
          </span>
        </div>

        {/* Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          {[
            ['Trailing P/E', fmt(live?.trailingPe, 1, 'x'), live?.peSource || 'no free index P/E feed'],
            ['Equity value / GDP', fmt(live?.equityToGdpPct, 0, '%'), live?.equityToGdpPercentile != null ? `${Math.round(live.equityToGdpPercentile)}th percentile since 1980 (${live.equityToGdpAsOf})` : 'FRED'],
            ['Equity risk premium', fmt(live?.equityRiskPremiumPct, 2, '%'), 'Earnings yield − 10Y real yield'],
            ['Dividend yield', fmt(live?.dividendYieldPct, 2, '%'), 'Index ETF'],
            ['10Y real yield', fmt(live?.realYield10Y, 2, '%'), 'TIPS, FRED'],
            ['HY credit spread', live?.highYieldOasBps != null ? `${live.highYieldOasBps} bp` : '—', 'ICE BofA OAS'],
            ['VIX', fmt(live?.vix, 1), 'Volatility regime'],
            ['Curve 10s2s', live?.yieldCurve10s2sBps != null ? `${live.yieldCurve10s2sBps} bp` : '—', 'Recession signal'],
            ['Financial conditions', fmt(live?.nfci, 2), 'Chicago Fed NFCI (<0 = loose)'],
            ['12M change', fmt(live?.change12mPct, 1, '%'), 'Price'],
            ['Drawdown from high', fmt(live?.drawdownFrom52wHighPct, 1, '%'), '52-week'],
            ['Rate sensitivity', fmt(live?.realYieldCorrelation60d, 2), '60d corr to real-yield change'],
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
            <span>Price as of: <strong className="text-slate-200">{live.priceDate || '—'}</strong></span>
          </div>
        )}

        {/* Primary Macro Drivers Breakdown */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-xs font-military font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-400" />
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
