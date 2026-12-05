import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CotErrorBoundary } from './CotErrorBoundary';
import { CotHeader } from './CotHeader';
import { CotMarketList } from './CotMarketList';
import { CotDetailView } from './CotDetailView';
import { CotPairScreener } from './CotPairScreener';
import { MarketCategory } from '../../config/cotConfig';
import { CotMarketSummary, CotReleaseStatus } from '../../types/cotTypes';
import { fetchCotMarketSummaries, checkCotReleaseStatus, peekCotSummaries } from '../../services/cotService';
import { CheckCircle2, X, Scale } from 'lucide-react';

export const CotReportModule: React.FC<{ onOpenAnalysis?: () => void }> = ({ onOpenAnalysis }) => {
  const [pairsOpen, setPairsOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<MarketCategory>('Currencies');
  const [selectedMarket, setSelectedMarket] = useState<CotMarketSummary | null>(null);

  const [summaries, setSummaries] = useState<CotMarketSummary[]>(() => peekCotSummaries() || []);
  const [latestDate, setLatestDate] = useState<string | null>(null);
  const [releaseStatus, setReleaseStatus] = useState<CotReleaseStatus | null>(null);

  const [isLoading, setIsLoading] = useState(() => !peekCotSummaries());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isStale, setIsStale] = useState(false);
  const [staleDate, setStaleDate] = useState<string | undefined>();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const lastKnownDateRef = useRef<string | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const backoffCountRef = useRef(0);

  // Load summaries
  const loadSummaries = useCallback(async (force = false) => {
    try {
      setIsSyncing(true);
      const res = await fetchCotMarketSummaries(force);
      setSummaries(res.data);
      setIsStale(res.isStale);
      setStaleDate(res.cachedAt);

      if (res.data.length > 0 && res.data[0]?.latest?.reportDate) {
        const newDate = res.data[0].latest.reportDate;
        // Check if new report appeared
        if (lastKnownDateRef.current && lastKnownDateRef.current !== newDate) {
          setToastMessage(`New COT report released – data as of ${newDate}`);
        }
        lastKnownDateRef.current = newDate;
        setLatestDate(newDate);

        // Check release status with the latest date
        const status = await checkCotReleaseStatus(newDate);
        setReleaseStatus(status);
      }
    } catch (err: any) {
      console.warn('[COT Module] Error loading summaries:', err);
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadSummaries(false);
  }, [loadSummaries]);

  // Polling loop: every 60s when report is due, every 30m when not due
  useEffect(() => {
    const runPoll = async () => {
      try {
        const status = await checkCotReleaseStatus(lastKnownDateRef.current);
        setReleaseStatus(status);

        // If new report date detected
        if (
          status.latestReportDate &&
          lastKnownDateRef.current &&
          status.latestReportDate > lastKnownDateRef.current
        ) {
          setToastMessage(`New COT report released – data as of ${status.latestReportDate}`);
          loadSummaries(true);
        }
        backoffCountRef.current = 0;
      } catch {
        backoffCountRef.current = Math.min(5, backoffCountRef.current + 1);
      }

      // Compute next interval: 60s if due, 30m if not due, with exponential backoff on errors
      const isDue = releaseStatus?.isDue;
      const baseInterval = isDue ? 60 * 1000 : 30 * 60 * 1000;
      const backoffMultiplier = Math.pow(1.5, backoffCountRef.current);
      const interval = Math.round(baseInterval * backoffMultiplier);

      pollTimerRef.current = setTimeout(runPoll, interval);
    };

    const initialInterval = releaseStatus?.isDue ? 60 * 1000 : 30 * 60 * 1000;
    pollTimerRef.current = setTimeout(runPoll, initialInterval);

    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [releaseStatus?.isDue, loadSummaries]);

  return (
    <CotErrorBoundary>
      <div className="space-y-5">
        {/* Disclaimer: this section is COT-only */}
        <div role="note" data-testid="cot-disclaimer" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-[13px] leading-relaxed text-amber-100">
          <b className="text-amber-300">Disclaimer — COT data only.</b> Everything in this section (including the Cross-Asset view) is based <b>exclusively on the CFTC Commitments of Traders (COT) report</b>, which shows only how large traders are positioned. Please do not rely on it alone — use it together with the broader <b>Fundamental</b> category, which covers a comprehensive range of data.
          {onOpenAnalysis && <button type="button" onClick={onOpenAnalysis} className="ml-2 font-bold text-cyan-300 underline underline-offset-4 hover:text-white">Open full Fundamental analysis →</button>}
        </div>
        {/* Release Toast Notification */}
        {toastMessage && (
          <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/50 rounded-xl flex items-center justify-between text-xs font-mono-code text-emerald-200 shadow-xl animate-bounce">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold">{toastMessage}</span>
            </div>
            <button
              onClick={() => setToastMessage(null)}
              className="p-1 hover:bg-emerald-500/30 rounded text-emerald-300 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section Header */}
        <CotHeader
          latestDate={latestDate}
          releaseStatus={releaseStatus}
          isSyncing={isSyncing}
          onRefresh={() => loadSummaries(true)}
          isStale={isStale}
          staleDate={staleDate}
          onRetryStale={() => loadSummaries(true)}
        />

        {/* 1st: Individual contracts & markets (always visible) */}
        {selectedMarket ? (
          <CotDetailView
            summary={selectedMarket}
            onBack={() => setSelectedMarket(null)}
          />
        ) : (
          <CotMarketList
            summaries={summaries}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onSelectMarket={setSelectedMarket}
            isLoading={isLoading}
          />
        )}

        {/* 2nd: Cross-asset pair screener — collapsed until opened */}
        {!selectedMarket && (
          <div className="rounded-2xl border border-slate-800 bg-slate-950/80">
            <button
              type="button"
              aria-expanded={pairsOpen}
              onClick={() => setPairsOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 py-3 px-4 text-xs font-military font-bold tracking-wider text-slate-300 hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2"><Scale className="w-4 h-4" />CROSS-ASSET PAIR SCREENER &amp; RELATIVE STRENGTH</span>
              <span className="text-slate-500">{pairsOpen ? 'Hide ▲' : 'Show ▼'}</span>
            </button>
            {pairsOpen && <div className="p-3 pt-0"><CotPairScreener summaries={summaries} isLoading={isLoading} /></div>}
          </div>
        )}
      </div>
    </CotErrorBoundary>
  );
};
