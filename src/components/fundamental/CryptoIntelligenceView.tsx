import React, { useState, useEffect } from 'react';
import {
  Coins,
  TrendingUp,
  TrendingDown,
  Layers,
  Activity,
  ShieldCheck,
  AlertTriangle,
  Info,
  ExternalLink,
  Zap,
  Camera,
} from 'lucide-react';
import { getAssetsByClass, MarketAssetDefinition } from '../../data/marketUniverseData';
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
  metric1Label?: string;
  metric1Value?: string;
  metric2Label?: string;
  metric2Value?: string;
  drivers?: string[];
  primaryDriver?: string;
  updatedAt?: string;
  lastUpdated?: string;
}

const CRYPTO_SOURCES = ['OKX (spot candles, funding, open interest)', 'DefiLlama (stablecoin supply)', 'FRED (US M2, dollar)', 'alternative.me (Fear & Greed)'];
const biasClass = (s: number | null) =>
  s === null ? 'bg-slate-800 text-slate-400 border-slate-700' : s >= 12 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : s <= -12 ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-slate-800 text-slate-300 border-slate-700';

interface CryptoIntelligenceViewProps {
  onOpenImageExtractor?: (target?: string) => void;
}

const SYMBOL_TO_MULTI_ASSET_MAP: Record<string, string> = {
  BTCUSDT: 'BTC',
  ETHUSDT: 'ETH',
  SOLUSDT: 'SOL',
  BNBUSDT: 'BNB',
  XRPUSDT: 'XRP',
};

export const CryptoIntelligenceView: React.FC<CryptoIntelligenceViewProps> = ({
  onOpenImageExtractor,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const { data, loading } = useMarketFundamentals();
  const cryptoAssets = getAssetsByClass('CRYPTO');
  const live = data?.crypto?.[selectedSymbol];
  const shortCode = selectedSymbol.replace('USDT', '');

  return (
    <div className="space-y-6 font-mono-code text-xs">
      {/* Top Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-emerald-500/30 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              MODULE 07
            </span>
            <h2 className="text-base sm:text-lg font-military font-bold text-slate-100 tracking-wider">
              CRYPTO MACRO & LIQUIDITY INTELLIGENCE
            </h2>
          </div>
          <p className="text-slate-400 mt-1 max-w-2xl">
            Global liquidity (US M2), stablecoin supply, derivatives positioning, sentiment and cross-asset correlation, all from live public data.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenImageExtractor && (
            <button
              type="button"
              onClick={() => onOpenImageExtractor(shortCode)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/40 text-xs font-military font-bold tracking-wider transition cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>UPLOAD PDF / IMAGE ({shortCode})</span>
            </button>
          )}
          {/* Crypto Selector */}
          <div className="flex items-center gap-1.5 bg-slate-900 p-1.5 rounded-xl border border-slate-800 flex-wrap">
            {cryptoAssets.map((asset) => (
              <button
                key={asset.symbol}
                type="button"
                onClick={() => setSelectedSymbol(asset.symbol)}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                  selectedSymbol === asset.symbol
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {asset.shortName.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Crypto cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cryptoAssets.map((asset) => {
          const m = data?.crypto?.[asset.symbol];
          const isSelected = selectedSymbol === asset.symbol;
          return (
            <button
              key={asset.id}
              type="button"
              onClick={() => setSelectedSymbol(asset.symbol)}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                isSelected ? 'bg-emerald-950/20 border-emerald-500/50 shadow-md shadow-emerald-500/10' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-military font-bold text-slate-100 text-xs">{asset.symbol}</span>
                <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold uppercase border ${biasClass(m?.score ?? null)}`}>
                  {m && m.score !== null ? `${m.bias.replace('_', ' ')} (${m.score > 0 ? '+' : ''}${m.score})` : loading ? 'LOADING' : 'NO DATA'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate mb-2">{asset.displayName}</p>
              <div className="text-[9px] text-slate-500 pt-1.5 border-t border-slate-800">
                <span>Spot: <strong className="text-emerald-300">{m?.price ? `$${m.price.toLocaleString()}` : '—'}</strong></span>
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
              {live?.name || selectedSymbol} ({selectedSymbol}) — MACRO LIQUIDITY DEEP DIVE
            </h3>
            <span className="text-slate-500 text-[11px]">
              Sources: {CRYPTO_SOURCES.join(' • ')} · updated {ageLabel(data?.updatedAt)}
            </span>
          </div>

          <span className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase bg-slate-900 border border-slate-700 text-emerald-400">
            Macro bias: {String(live?.bias || 'DATA_UNAVAILABLE').replace('_', ' ')} ({live?.score ?? '—'})
          </span>
        </div>

        {/* Live metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          {[
            ['Price', live?.price ? `$${live.price.toLocaleString()}` : '—', live?.priceSource || ''],
            ['30-day change', fmt(live?.change30dPct, 1, '%'), 'Momentum'],
            ['200-day change', fmt(live?.change200dPct, 1, '%'), 'Trend'],
            ['From 12M high', fmt(live?.fromHigh12mPct, 1, '%'), 'Drawdown'],
            ['Funding (8h)', fmt(live?.fundingRatePct8h, 4, '%'), 'Perp positioning'],
            ['Open interest', live?.openInterestUsdB != null ? `$${live.openInterestUsdB}B` : '—', 'OKX swap'],
            ['Stablecoin supply', live?.stablecoinSupplyB != null ? `$${Number(live.stablecoinSupplyB).toFixed(0)}B` : '—', `${fmt(live?.stablecoinSupply30dChangePct, 2, '%')} in 30d · ${String(live?.stablecoinLiquidityStatus || '').replace('_', ' ')}`],
            ['US M2 growth', fmt(live?.usM2YoYPct, 1, '%'), 'Year over year, FRED'],
            ['Fear & Greed', live?.fearGreed != null ? String(live.fearGreed) : '—', '0 fear · 100 greed'],
            ['BTC dominance', fmt(live?.btcDominancePct, 1, '%'), 'Share of crypto market cap'],
            ['BTC vs Nasdaq', fmt(live?.btcNasdaq60dCorrelation, 2), '60-day return correlation'],
            ['Data coverage', live ? `${live.coverage}%` : '—', 'Share of model inputs available'],
          ].map(([label, value, hint]) => (
            <div key={label} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase block">{label}</span>
              <span className="text-base font-bold text-slate-100 mt-0.5 block">{value}</span>
              <span className="text-[9px] text-slate-500">{hint}</span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-500">Spot ETF flows and staking yield are not shown: no free open data source publishes them reliably, so they are left out rather than estimated.</p>

        {/* Fundamental Drivers */}
        <div className="space-y-2.5 pt-2">
          <h4 className="text-xs font-military font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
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
