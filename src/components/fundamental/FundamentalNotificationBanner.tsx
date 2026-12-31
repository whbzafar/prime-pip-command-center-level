import { planPriceShort } from '../../config/pricing';
import React, { useState, useMemo, useEffect } from 'react';
import { useRankings, type RankedPair } from '../fundamentalAnalysis/LiveBiasStrip';
import {
  TrendingUp,
  TrendingDown,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Gauge,
  ArrowRight,
  ShieldCheck,
  Calendar,
  Layers,
  Activity,
  Flame,
  Zap,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { CurrencyCode, CurrencyScoreResult, IndicatorObservation, RetailPositioningRecord } from '../../types/fundamentalIndicatorTypes';
import {
  calculatePairDifferential,
  calculateCommodityFundamentalScore,
  calculateCurrencyScore,
  calculateLongTermPairRankings,
  PRIMARY_PAIR_MATRIX_20,
} from '../../utils/fundamentalCalculationEngine';
import { CURRENCY_METADATA, DEFAULT_CATEGORY_WEIGHTS } from '../../data/fundamentalRegistryData';
import {
  DEFAULT_OBSERVATIONS,
  DEFAULT_COT_RECORDS,
  DEFAULT_SENTIMENT_RECORDS,
  DEFAULT_INTEREST_RATES,
  DEFAULT_COMMODITY_OBSERVATIONS,
  DEFAULT_RETAIL_POSITIONING,
  DEFAULT_MULTI_ASSET_FUNDAMENTALS,
  MultiAssetFundamentalRecord,
} from '../../data/defaultFundamentalObservations';
import { isFundamentalSurpriseLocked } from '../../utils/authClient';

interface FundamentalNotificationBannerProps {
  currencyScores?: Record<CurrencyCode, CurrencyScoreResult>;
  onNavigateToFundamental?: (targetAsset?: string) => void;
  isLocked?: boolean;
}

export const FundamentalNotificationBanner: React.FC<FundamentalNotificationBannerProps> = ({
  currencyScores: propCurrencyScores,
  onNavigateToFundamental,
  isLocked = false,
}) => {
  const isDemoLocked = isFundamentalSurpriseLocked(undefined, isLocked);
  // Toggle state: click to reveal, click again to hide
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [showAll28Pairs, setShowAll28Pairs] = useState<boolean>(true);
  const [localScores, setLocalScores] = useState<Record<CurrencyCode, CurrencyScoreResult> | null>(null);
  const [liveObservations, setLiveObservations] = useState<IndicatorObservation[]>(DEFAULT_OBSERVATIONS);
  const [liveRetail, setLiveRetail] = useState<RetailPositioningRecord[]>(DEFAULT_RETAIL_POSITIONING);
  const [liveCommodities, setLiveCommodities] = useState(DEFAULT_COMMODITY_OBSERVATIONS);
  const [liveMultiAssets, setLiveMultiAssets] = useState<MultiAssetFundamentalRecord[]>(DEFAULT_MULTI_ASSET_FUNDAMENTALS);

  // Compute live scores from storage and backend if not supplied from props, with live sync listeners
  useEffect(() => {
    let isMounted = true;

    const computeScoresFromData = (obsSource?: IndicatorObservation[]) => {
      try {
        const rawObs = localStorage.getItem('primepip_fundamental_observations_v2');
        const parsedObs: IndicatorObservation[] = obsSource?.length
          ? obsSource
          : rawObs
          ? JSON.parse(rawObs)
          : DEFAULT_OBSERVATIONS;
        const observations = parsedObs.length > 0 ? parsedObs : DEFAULT_OBSERVATIONS;

        const rawWeights = localStorage.getItem('primepip_fundamental_weights_v2');
        const categoryWeights = rawWeights ? JSON.parse(rawWeights) : DEFAULT_CATEGORY_WEIGHTS;

        const rawRates = localStorage.getItem('primepip_fundamental_rates_v2');
        const parsedRates = rawRates ? JSON.parse(rawRates) : DEFAULT_INTEREST_RATES;
        const interestRates = Array.isArray(parsedRates) && parsedRates.some((r: any) => r.currentPolicyRate > 0)
          ? parsedRates
          : DEFAULT_INTEREST_RATES;

        const rawCot = localStorage.getItem('primepip_fundamental_cot_v2');
        const parsedCot = rawCot ? JSON.parse(rawCot) : DEFAULT_COT_RECORDS;
        const cotRecords = Array.isArray(parsedCot) && parsedCot.some((c: any) => c.openInterest > 0)
          ? parsedCot
          : DEFAULT_COT_RECORDS;

        const rawSentiment = localStorage.getItem('primepip_fundamental_sentiment_v2');
        const parsedSent = rawSentiment ? JSON.parse(rawSentiment) : DEFAULT_SENTIMENT_RECORDS;
        const sentimentRecords = Array.isArray(parsedSent) && parsedSent.some((s: any) => s.sentimentConfidence > 0)
          ? parsedSent
          : DEFAULT_SENTIMENT_RECORDS;

        const rawRetail =
          localStorage.getItem('primepip_fundamental_retail_positioning_v1') ||
          localStorage.getItem('primepip_fundamental_retail_v1');
        const parsedRetail: RetailPositioningRecord[] = rawRetail ? JSON.parse(rawRetail) : DEFAULT_RETAIL_POSITIONING;
        const retailPositioning = Array.isArray(parsedRetail) && parsedRetail.some((r: any) => r.longPercent > 0)
          ? parsedRetail
          : DEFAULT_RETAIL_POSITIONING;

        const rawComm = localStorage.getItem('primepip_fundamental_commodities_v2');
        const parsedComm = rawComm ? JSON.parse(rawComm) : DEFAULT_COMMODITY_OBSERVATIONS;
        const commObs = Array.isArray(parsedComm) && parsedComm.some((c: any) => c.price > 0)
          ? parsedComm
          : DEFAULT_COMMODITY_OBSERVATIONS;

        const rawMulti = localStorage.getItem('primepip_fundamental_multi_assets_v1');
        const parsedMulti: MultiAssetFundamentalRecord[] = rawMulti ? JSON.parse(rawMulti) : DEFAULT_MULTI_ASSET_FUNDAMENTALS;
        const multiObs = Array.isArray(parsedMulti) && parsedMulti.length > 0 ? parsedMulti : DEFAULT_MULTI_ASSET_FUNDAMENTALS;

        if (!isMounted) return;
        setLiveObservations(observations);
        setLiveRetail(retailPositioning);
        setLiveCommodities(commObs);
        setLiveMultiAssets(multiObs);

        if (propCurrencyScores && Object.keys(propCurrencyScores).length > 0) {
          setLocalScores(propCurrencyScores);
          return;
        }

        const currencies = Object.keys(CURRENCY_METADATA) as CurrencyCode[];
        const computed: Record<CurrencyCode, CurrencyScoreResult> = {} as any;
        currencies.forEach((code) => {
          computed[code] = calculateCurrencyScore(
            code,
            observations,
            categoryWeights,
            cotRecords,
            sentimentRecords,
            interestRates,
            retailPositioning
          );
        });
        setLocalScores(computed);
      } catch {
        // Fallback
      }
    };

    const syncFromBackendAndStorage = async () => {
      computeScoresFromData();
      try {
        const res = await fetch('/api/fundamental/observations', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data?.observations && Array.isArray(data.observations) && data.observations.length > 0) {
            try {
              localStorage.setItem('primepip_fundamental_observations_v2', JSON.stringify(data.observations));
            } catch {}
            computeScoresFromData(data.observations);
          }
        }
      } catch {}
    };

    void syncFromBackendAndStorage();

    const handleDataUpdate = () => void syncFromBackendAndStorage();
    window.addEventListener('primepipfx_fundamental_data_updated', handleDataUpdate);
    window.addEventListener('primepipfx_fundamental_updated', handleDataUpdate);
    window.addEventListener('primepipfx_fundamental_patch_received', handleDataUpdate);
    window.addEventListener('storage', handleDataUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('primepipfx_fundamental_data_updated', handleDataUpdate);
      window.removeEventListener('primepipfx_fundamental_updated', handleDataUpdate);
      window.removeEventListener('primepipfx_fundamental_patch_received', handleDataUpdate);
      window.removeEventListener('storage', handleDataUpdate);
    };
  }, [propCurrencyScores]);

  const activeCurrencyScores = propCurrencyScores && Object.keys(propCurrencyScores).length > 0
    ? propCurrencyScores
    : localScores || ({} as Record<CurrencyCode, CurrencyScoreResult>);

  // LIVE: the Long-Term ranking from the Fundamentals section (/api/macro/rankings), refreshed
  // every minute. The local calculation below is only a fallback while it loads.
  const { data: liveRankings, error: liveError } = useRankings(60_000);
  const liveRanked = useMemo(() => {
    if (!liveRankings) return null;
    const toItem = (p: RankedPair) => {
      const score = Number(p.longTerm ?? 0);
      const strengthPercent = Math.min(100, Math.max(50, Math.round(50 + Math.abs(score) / 2)));
      const bias = score >= 40 ? 'STRONG_BULLISH' : score <= -40 ? 'STRONG_BEARISH' : score > 0 ? 'BULLISH' : score < 0 ? 'BEARISH' : 'NEUTRAL';
      return {
        pair: p.display, baseCurrency: p.symbol.slice(0, 3) as any, quoteCurrency: p.symbol.slice(3) as any, score, strengthPercent,
        isBullish: score > 0, isBearish: score < 0, bias, biasLabel: bias.replace(/_/g, ' '),
        rationale: (p.basis && p.basis.length ? p.basis.slice(0, 2).join(' · ') : `Long-term fundamental score ${score > 0 ? '+' : ''}${score.toFixed(0)} · confidence ${p.confidence}%`),
        actionTag: (score > 0 ? 'BUY' : score < 0 ? 'SELL' : 'HOLD') as 'BUY' | 'SELL' | 'HOLD',
        horizon: 'Long-Term (live Fundamentals ranking)', rateSpread: undefined as any, yield10YSpread: undefined as any,
        engineSymbol: p.symbol,
      };
    };
    const bull = liveRankings.longTerm.bullish.map(toItem);
    const bear = liveRankings.longTerm.bearish.map(toItem);
    const all = [...bull, ...bear];
    return {
      all, all28Pairs: all, bullish28: bull, bearish28: bear,
      topBullish: showAll28Pairs ? bull : bull.slice(0, 6),
      topBearish: showAll28Pairs ? bear : bear.slice(0, 6),
      bestBullish: bull[0] || all[0], bestBearish: bear[0] || all[all.length - 1],
    };
  }, [liveRankings, showAll28Pairs]);

  // Fallback: local long-term calculation (used only until the live ranking arrives)
  const fallbackRanked = useMemo(() => {
    const ltRankings = calculateLongTermPairRankings(activeCurrencyScores, liveObservations, liveRetail);
    const all28Pairs = (ltRankings.allPairs || []).map((p) => {
      const score = p.longTermDiff;
      const isBullish = score > 0;
      const isBearish = score < 0;
      const strengthPercent = Math.min(100, Math.max(50, Math.round(50 + Math.abs(score) / 2)));
      const actionTag: 'BUY' | 'SELL' | 'HOLD' = score >= 5 ? 'BUY' : score <= -5 ? 'SELL' : score > 0 ? 'BUY' : score < 0 ? 'SELL' : 'HOLD';

      return {
        pair: p.pair,
        baseCurrency: p.baseCurrency,
        quoteCurrency: p.quoteCurrency,
        score,
        strengthPercent,
        isBullish,
        isBearish,
        bias: p.bias,
        biasLabel: p.bias.replace(/_/g, ' '),
        rationale: p.structuralRationale,
        actionTag,
        horizon: 'Long-Term Structural (28-Pair Matrix)',
        rateSpread: (p as any).rateSpread ?? p.structuralFactors?.monetaryPolicyRegime,
        yield10YSpread: (p as any).yield10YSpread ?? p.structuralFactors?.realRateDifferential,
      };
    });

    const list = [...all28Pairs];

    // Add Key Commodities (XAU/USD, XAG/USD, US Oil)
    for (const comm of liveCommodities) {
      const commRetail = liveRetail.find((r) => r.asset === comm.symbol);
      const commCalc = calculateCommodityFundamentalScore(comm, commRetail);
      const score = commCalc.score;
      const isBullish = score > 0;
      const isBearish = score < 0;
      const strengthPercent = Math.min(100, Math.max(50, Math.round(50 + Math.abs(score) / 2)));
      const assetTicker = comm.symbol === 'GOLD' ? 'XAU/USD' : comm.symbol === 'SILVER' ? 'XAG/USD' : 'US Oil';
      const actionTag: 'BUY' | 'SELL' | 'HOLD' = score > 0 ? 'BUY' : score < 0 ? 'SELL' : 'HOLD';

      list.push({
        pair: assetTicker,
        baseCurrency: comm.symbol as any,
        quoteCurrency: 'USD' as any,
        score,
        strengthPercent,
        isBullish,
        isBearish,
        bias: score >= 20 ? 'STRONG_BULLISH' : score <= -20 ? 'STRONG_BEARISH' : score > 0 ? 'BULLISH' : 'BEARISH',
        biasLabel: score >= 20 ? 'STRONG BULLISH' : score <= -20 ? 'STRONG BEARISH' : score > 0 ? 'BULLISH' : 'BEARISH',
        rationale: typeof commCalc.drivers[0] === 'string' ? commCalc.drivers[0] : (commCalc.drivers[0]?.label || 'Commodity macro yield & supply/demand driver'),
        actionTag,
        horizon: 'Long-Term Structural Commodity',
        rateSpread: 0,
        yield10YSpread: 0,
      });
    }

    // Sort 28 FX pairs by score descending for Bullish, ascending for Bearish
    const bullish28 = [...all28Pairs].filter((i) => i.score >= 0).sort((a, b) => b.score - a.score);
    const bearish28 = [...all28Pairs].filter((i) => i.score < 0).sort((a, b) => a.score - b.score);

    const bullishSorted = [...list].filter((i) => i.score > 0).sort((a, b) => b.score - a.score);
    const bearishSorted = [...list].filter((i) => i.score < 0).sort((a, b) => a.score - b.score);

    return {
      all: list,
      all28Pairs,
      bullish28,
      bearish28,
      topBullish: showAll28Pairs ? bullish28 : bullishSorted.slice(0, 6),
      topBearish: showAll28Pairs ? bearish28 : bearishSorted.slice(0, 6),
      bestBullish: bullish28[0] || bullishSorted[0] || list[0],
      bestBearish: bearish28[0] || bearishSorted[0] || list[list.length - 1],
    };
  }, [activeCurrencyScores, liveObservations, liveRetail, liveCommodities, showAll28Pairs]);
  // Never show the built-in 2025 snapshot as if it were current: until the live ranking arrives (or if it cannot be reached) there is nothing to rank.
  void fallbackRanked;
  const noLive = !(liveRanked && liveRanked.all.length);
  const rankedData: any = noLive ? { all: [], all28Pairs: [], bullish28: [], bearish28: [], topBullish: [], topBearish: [], bestBullish: undefined, bestBearish: undefined } : liveRanked;

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const handleSelectAsset = (asset: string) => {
    if (onNavigateToFundamental) {
      onNavigateToFundamental(asset);
    }
  };

  return (
    <div className="w-full mb-4">
      {/* ─────────────────────────────────────────────────────────────────
          FUNDAMENTAL SURPRISE NOTIFICATION HEADER / TOGGLE BAR
          Click to reveal / Click again to hide
          ───────────────────────────────────────────────────────────────── */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (isDemoLocked) {
            if (onNavigateToFundamental) onNavigateToFundamental();
            return;
          }
          setIsRevealed(!isRevealed);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (isDemoLocked) {
              if (onNavigateToFundamental) onNavigateToFundamental();
              return;
            }
            setIsRevealed(!isRevealed);
          }
        }}
        aria-expanded={!isDemoLocked && isRevealed}
        className={`w-full p-2.5 sm:p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer group relative overflow-hidden select-none ${
          isDemoLocked
            ? 'bg-gradient-to-r from-slate-950 via-slate-900/95 to-slate-950 border-amber-500/40 hover:border-amber-400 shadow-lg shadow-amber-950/20'
            : isRevealed
            ? 'bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-cyan-400 shadow-xl shadow-cyan-950/50'
            : 'bg-gradient-to-r from-slate-950 via-slate-900/90 to-slate-950 border-cyan-500/35 hover:border-cyan-400 shadow-lg shadow-cyan-950/20'
        }`}
      >
        {/* Top Iridescent Accent Line */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-emerald-400 via-cyan-400 to-rose-400 opacity-90" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          {/* Left Title Block with Surprise Notification Icon */}
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all ${
                  isDemoLocked
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-400 group-hover:scale-105'
                    : isRevealed
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 scale-105'
                    : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400 group-hover:scale-105'
                }`}
              >
                {isDemoLocked ? (
                  <Lock className="w-4 h-4 text-amber-400" />
                ) : (
                  <Sparkles className="w-4 h-4 animate-pulse text-amber-300" />
                )}
              </div>
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-slate-950 animate-ping" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase tracking-wider flex items-center gap-1">
                  {isDemoLocked ? (
                    <Lock className="w-2.5 h-2.5 text-amber-400" />
                  ) : (
                    <Flame className="w-2.5 h-2.5 text-amber-400 animate-bounce" />
                  )}
                  <span>FUNDAMENTAL SURPRISE</span>
                </span>
                {isDemoLocked ? (
                  <span className="flex items-center gap-1 text-[9px] font-mono-code font-bold px-2 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-500/50 uppercase">
                    <Lock className="w-2.5 h-2.5 text-amber-400" />
                    <span>LOCKED</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-mono-code text-slate-400 hidden xs:inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    <span>{todayStr} • Institutional Signal</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-military font-bold text-slate-100 tracking-wide mt-0.5 group-hover:text-cyan-200 transition-colors">
                {isDemoLocked
                  ? 'Top Long-Term Pairs (Locked in Demo Mode — Subscription Required)'
                  : 'Top Long-Term Pairs (Bullish Buy / Bearish Sell)'}
              </p>
            </div>
          </div>

          {/* Right Highlights Preview & Reveal/Hide Button */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
            {isDemoLocked ? (
              <div className="flex items-center gap-2 text-xs font-mono-code">
                <span className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-amber-500/30 text-amber-300/90 text-[11px] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>Subscription Required ({planPriceShort()})</span>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-mono-code">
                {rankedData.bestBullish && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-bold">{rankedData.bestBullish.pair}</span>
                    <span className="text-[10px] font-bold text-emerald-400">
                      +{rankedData.bestBullish.score}
                    </span>
                  </div>
                )}

                {rankedData.bestBearish && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300">
                    <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                    <span className="font-bold">{rankedData.bestBearish.pair}</span>
                    <span className="text-[10px] font-bold text-rose-400">
                      {rankedData.bestBearish.score}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Click to Reveal / Click to Hide Toggle Pill */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-military font-bold border transition-all cursor-pointer shrink-0 ${
                isDemoLocked
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30 shadow-xs'
                  : isRevealed
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400 shadow-xs'
                  : 'bg-slate-800/80 text-cyan-400 border-slate-700 hover:border-cyan-400 group-hover:bg-slate-800'
              }`}
            >
              {isDemoLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>LOCKED</span>
                </>
              ) : isRevealed ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>HIDE SURPRISE</span>
                  <ChevronUp className="w-3.5 h-3.5 text-cyan-300" />
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>REVEAL SURPRISE</span>
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────
          EXPANDABLE INLINE DASHBOARD CONTENT
          Reveals top long-term Bullish (BUY) pairs and Bearish (SELL) pairs
          ───────────────────────────────────────────────────────────────── */}
      {!isDemoLocked && isRevealed && noLive && (
        <div className="mt-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200" role="status">Live fundamental rankings are not available right now{liveError ? ` (${liveError})` : ''}. Nothing is estimated or filled in — this refreshes by itself every minute.</div>
      )}
      {!isDemoLocked && isRevealed && !noLive && (
        <div className="mt-2.5 rounded-2xl bg-slate-950/95 border border-cyan-500/35 p-3.5 sm:p-5 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-3 duration-200">
          {/* Subheader */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-4 border-b border-slate-800/80 gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-military font-bold tracking-wider text-cyan-300 uppercase">
                  FUNDAMENTAL SURPRISE • INSTITUTIONAL POSITIONING MATRIX
                </span>
                <span className="text-[9px] font-mono-code px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  REAL-TIME MACRO
                </span>
              </div>
              <p className="text-[11px] font-mono-code text-slate-400 mt-0.5">
                Top rated long-term fundamental pairs ranked by monetary policy, sovereign yields, inflation, growth, and COT positioning.
              </p>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setShowAll28Pairs(!showAll28Pairs)}
                className={`px-3 py-1 rounded-lg text-[11px] font-mono-code font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                  showAll28Pairs
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/40'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>{showAll28Pairs ? 'SHOWING ALL 28 PAIRS (CLICK FOR TOP)' : 'VIEW ALL 28 PAIRS MATRIX'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRevealed(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-mono-code border border-slate-800 transition flex items-center gap-1 cursor-pointer"
              >
                <EyeOff className="w-3 h-3" />
                <span>Hide Details</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* ─────────────────────────────────────────────────────────────
                1. TOP LONG-TERM BULLISH (BUY) POSITIONS
                ───────────────────────────────────────────────────────────── */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-3.5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-xs">
                      ▲
                    </div>
                    <div>
                      <h4 className="font-military font-bold text-xs tracking-wider text-emerald-400 uppercase">
                        TOP BULLISH (BUY) PAIRS
                      </h4>
                      <p className="text-[10px] font-mono-code text-emerald-300/70">
                        Highest Institutional Long Differential
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                    LONG BIAS
                  </span>
                </div>

                <div className="space-y-2">
                  {rankedData.topBullish.map((item, idx) => (
                    <div
                      key={item.pair}
                      onClick={() => handleSelectAsset(item.baseCurrency || item.pair)}
                      className="p-2.5 rounded-xl bg-slate-950/80 border border-emerald-500/20 hover:border-emerald-400 hover:bg-emerald-950/25 transition-all cursor-pointer group flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-mono-code text-xs font-bold text-slate-500 pt-0.5">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-military font-bold text-sm text-slate-100 group-hover:text-emerald-300 transition-colors">
                              {item.pair}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-military font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                              BUY
                            </span>
                            <span className="text-[10px] font-mono-code text-slate-400">
                              {item.strengthPercent}% Strength
                            </span>
                          </div>
                          <p className="text-[11px] font-mono-code text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {item.rationale}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-base font-military font-bold text-emerald-400">
                          +{item.score}
                        </span>
                        <div className="text-[9px] font-mono-code text-slate-500">DIFF SCORE</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-emerald-500/20 flex items-center justify-between text-[11px] font-mono-code text-emerald-300/80">
                <span>Confidence: High Structural Support</span>
                <span className="text-slate-400">Click any pair to inspect</span>
              </div>
            </div>

            {/* ─────────────────────────────────────────────────────────────
                2. TOP LONG-TERM BEARISH (SELL) POSITIONS
                ───────────────────────────────────────────────────────────── */}
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/10 p-3.5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 font-bold text-xs">
                      ▼
                    </div>
                    <div>
                      <h4 className="font-military font-bold text-xs tracking-wider text-rose-400 uppercase">
                        TOP BEARISH (SELL) PAIRS
                      </h4>
                      <p className="text-[10px] font-mono-code text-rose-300/70">
                        Highest Institutional Short Differential
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">
                    SHORT BIAS
                  </span>
                </div>

                <div className="space-y-2">
                  {rankedData.topBearish.map((item, idx) => (
                    <div
                      key={item.pair}
                      onClick={() => handleSelectAsset(item.baseCurrency || item.pair)}
                      className="p-2.5 rounded-xl bg-slate-950/80 border border-rose-500/20 hover:border-rose-400 hover:bg-rose-950/25 transition-all cursor-pointer group flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-mono-code text-xs font-bold text-slate-500 pt-0.5">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-military font-bold text-sm text-slate-100 group-hover:text-rose-300 transition-colors">
                              {item.pair}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-military font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
                              SELL
                            </span>
                            <span className="text-[10px] font-mono-code text-slate-400">
                              {item.strengthPercent}% Pressure
                            </span>
                          </div>
                          <p className="text-[11px] font-mono-code text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                            {item.rationale}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-base font-military font-bold text-rose-400">
                          {item.score}
                        </span>
                        <div className="text-[9px] font-mono-code text-slate-500">DIFF SCORE</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-rose-500/20 flex items-center justify-between text-[11px] font-mono-code text-rose-300/80">
                <span>Confidence: Structural Macro Deterioration</span>
                <span className="text-slate-400">Click any pair to inspect</span>
              </div>
            </div>
          </div>

          {/* Multi-Asset Coverage: Indices, Stocks, Crypto & Commodities */}
          <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-military font-bold text-cyan-300 uppercase tracking-wider">
                MULTI-ASSET FUNDAMENTAL STATUS (INDICES • TOP STOCKS • TOP 5 CRYPTO)
              </span>
              <span className="text-[10px] font-mono-code text-slate-400">
                Synced with Fundamental Intelligence Engine
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {liveMultiAssets.map((asset) => {
                const isBull = asset.score >= 0;
                return (
                  <div
                    key={asset.id}
                    onClick={() => handleSelectAsset(asset.symbol)}
                    className={`p-2 rounded-xl border text-xs font-mono-code cursor-pointer transition flex items-center justify-between gap-2 ${
                      isBull
                        ? 'bg-emerald-950/20 border-emerald-500/30 hover:border-emerald-400 text-emerald-200'
                        : 'bg-rose-950/20 border-rose-500/30 hover:border-rose-400 text-rose-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-100 truncate">{asset.symbol}</div>
                      <div className="text-[9px] text-slate-400 uppercase">{asset.category}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`font-bold ${isBull ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isBull ? `+${asset.score}` : asset.score}
                      </div>
                      <span
                        className={`text-[8px] px-1 py-0.2 rounded font-bold ${
                          isBull ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {isBull ? 'BULLISH' : 'BEARISH'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Action Bar */}
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono-code text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Full 11-asset coverage with real multi-pillar econometric aggregation</span>
            </div>

            <button
              type="button"
              onClick={() => handleSelectAsset('GLOBAL')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-military font-bold text-xs tracking-wider uppercase transition shadow-md shadow-cyan-500/20 flex items-center gap-2 cursor-pointer"
            >
              <span>OPEN FULL FUNDAMENTAL WORKSPACE</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
