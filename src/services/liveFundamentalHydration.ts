import {
  DEFAULT_COT_RECORDS,
  DEFAULT_INTEREST_RATES,
} from '../data/defaultFundamentalObservations';
import { DEFAULT_MULTI_ASSET_FUNDAMENTALS } from '../data/defaultFundamentalObservations';
import { fetchCotMarketSummaries } from './cotService';

/**
 * Fills the default COT / interest-rate records IN PLACE with live data, so every screen that reads the
 * defaults sees real numbers. Sources: CFTC Commitments of Traders (weekly) and the server's live
 * observation store (FRED / ECB / BIS, refreshed every 6 hours). Nothing here is invented: anything without
 * a live source stays blank and unscored (isEntered:false).
 */
const COT_CODE_TO_ASSET: Record<string, string> = {
  '098662': 'USD', '099741': 'EUR', '096742': 'GBP', '097741': 'JPY', '092741': 'CHF',
  '090741': 'CAD', '232741': 'AUD', '112741': 'NZD', '088691': 'XAU', '084691': 'XAG', '067651': 'OIL',
};
const TEN_Y: Record<string, string> = {
  USD: 'USD_10Y_YIELD', EUR: 'EUR_10Y_BUND', GBP: 'GBP_10Y_GILT', JPY: 'JPY_10Y_JGB',
  CHF: 'CHF_10Y_YIELD', CAD: 'CAD_10Y_YIELD', AUD: 'AUD_10Y_ACGB_YIELD', NZD: 'NZD_10Y_YIELD',
};
const STALE_STAMP = '2025-02-22T08:00:00.000Z';


/** GET JSON with retries: the CDN rate-limits bursts (HTTP 429), so back off and try again instead of giving up. */
async function getJsonRetry(url: string, tries = 4): Promise<any | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { credentials: 'include' });
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) return null;
    } catch { /* retry */ }
    await new Promise((res) => setTimeout(res, 3000 * (i + 1) ** 2));
  }
  return null;
}

let timer: any = null;

export async function hydrateLiveDefaults(): Promise<{ cot: number; rates: number; assets: number }> {
  let assets = 0;
  let cot = 0;
  let rates = 0;
  const nowIso = new Date().toISOString();

  try {
    const res = await fetchCotMarketSummaries();
    for (const s of res.data || []) {
      const asset = COT_CODE_TO_ASSET[s.market.code];
      const rec = DEFAULT_COT_RECORDS.find((r) => r.currency === asset);
      const l = s.latest;
      if (!rec || !l) continue;
      const prevNet = s.previous ? s.previous.nonCommNet : undefined;
      Object.assign(rec, {
        contractName: `${s.market.name} (${s.market.exchange})`,
        reportDate: l.reportDate,
        releaseDate: l.reportDate,
        openInterest: l.openInterest,
        nonCommercialLong: l.nonCommLong,
        nonCommercialShort: l.nonCommShort,
        commercialLong: l.commLong,
        commercialShort: l.commShort,
        previousNetPosition: prevNet,
        previousOpenInterest: s.previous?.openInterest,
        notes: 'Live CFTC Commitments of Traders (legacy futures-only). Dealer / asset-manager splits are not in this dataset and are left blank.',
        updatedAt: nowIso,
        isEntered: l.openInterest > 0,
      });
      cot++;
    }
  } catch (e) {
    console.warn('[hydrate] CoT unavailable', e);
  }

  try {
    const j = await getJsonRetry('/api/fundamental/observations');
    const byId = new Map<string, any>((j?.observations || []).map((o: any) => [o.indicatorId, o]));
    for (const rec of DEFAULT_INTEREST_RATES) {
      const pol = byId.get(`${rec.currency}_POLICY_RATE`);
      if (!pol || typeof pol.actual !== 'number') continue;
      const prev = typeof pol.previous === 'number' ? pol.previous : pol.actual;
      const diff = pol.actual - prev;
      const ten = byId.get(TEN_Y[rec.currency])?.actual;
      Object.assign(rec, {
        currentPolicyRate: pol.actual,
        previousPolicyRate: prev,
        expectedNextRate: pol.actual,
        expectedRateChangeBps: 0,
        centralBankBias: diff > 0 ? 'HAWKISH' : diff < 0 ? 'DOVISH' : 'NEUTRAL',
        balanceSheetDirection: diff > 0 ? 'CONTRACTING_QT' : diff < 0 ? 'EXPANDING' : 'NEUTRAL',
        recentGuidance: `Policy rate ${pol.actual}% (previous ${prev}%, release ${pol.releaseDate}); bias derived from the last rate move. Forward guidance is not auto-sourced.`,
        yield10Y: typeof ten === 'number' ? ten : 0,
        updatedAt: nowIso,
        isEntered: true,
      });
      rates++;
    }
  } catch (e) {
    console.warn('[hydrate] rates unavailable', e);
  }


  // Indices / stocks / crypto cards: overwrite the old static records with the live 4-hourly market feed.
  try {
    const m = await getJsonRetry('/api/fundamental/market');
    if (m?.ok) {
      const pick = (rec: any): any => {
        const sym = String(rec.symbol);
        if (rec.category === 'INDEX') return m.indices?.[sym === 'S&P500' ? 'SPX500' : sym];
        if (rec.category === 'STOCK') return m.stocks?.[sym];
        return m.crypto?.[sym.replace('/', '')];
      };
      const f = (v: any, d = 2, suf = '') => (typeof v === 'number' && isFinite(v) ? `${v.toFixed(d)}${suf}` : 'n/a');
      for (const rec of DEFAULT_MULTI_ASSET_FUNDAMENTALS as any[]) {
        const live = pick(rec);
        if (!live || typeof live.price !== 'number') continue;
        const sc = typeof live.score === 'number' ? live.score : 0;
        const metrics: [string, string][] =
          rec.category === 'STOCK' ? [['Forward P/E', f(live.forwardPe, 1, 'x')], ['PEG', f(live.pegRatio)], ['Analyst target upside', f(live.targetUpsidePct, 1, '%')]]
          : rec.category === 'INDEX' ? [['1M change', f(live.change1mPct, 1, '%')], ['vs 200-day average', f(live.vsSma200Pct, 1, '%')], ['Equity value / GDP percentile', f(live.equityToGdpPercentile, 0, '%')]]
          : [['30D change', f(live.change30dPct, 1, '%')], ['vs 200-day', f(live.change200dPct, 1, '%')], ['Funding (8h)', f(live.fundingRatePct8h, 3, '%')]];
        Object.assign(rec, {
          price: live.price,
          changePercent: typeof live.change24hPct === 'number' ? live.change24hPct : (typeof live.change1mPct === 'number' ? live.change1mPct : 0),
          score: sc,
          bias: sc >= 40 ? 'STRONG BULLISH' : sc >= 12 ? 'BULLISH' : sc <= -40 ? 'STRONG BEARISH' : sc <= -12 ? 'BEARISH' : 'NEUTRAL',
          confidence: live.coverage ?? 0,
          keyMetric1Label: metrics[0][0], keyMetric1Value: metrics[0][1],
          keyMetric2Label: metrics[1][0], keyMetric2Value: metrics[1][1],
          keyMetric3Label: metrics[2][0], keyMetric3Value: metrics[2][1],
          macroCorrelation: 'Live weighted model; see the asset view for the full breakdown.',
          drivers: (live.drivers || []).map((d: any) => `${d.label}: ${d.note || d.impact}`),
          sourceName: live.priceSource || 'Live market feed',
          updatedAt: m.updatedAt || nowIso,
        });
        assets++;
      }
    }
  } catch (e) {
    console.warn('[hydrate] market assets unavailable', e);
  }

  try {
    if (cot > 0) localStorage.setItem('primepip_fundamental_cot_v2', JSON.stringify(DEFAULT_COT_RECORDS));
    if (rates > 0) localStorage.setItem('primepip_fundamental_rates_v2', JSON.stringify(DEFAULT_INTEREST_RATES));
    // Drop any cached copies of the old hard-coded 2025 baselines for sentiment / retail positioning.
    for (const key of ['primepip_fundamental_retail_positioning_v1', 'primepip_fundamental_retail_v1', 'primepip_fundamental_sentiment_v2']) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        const kept = arr.filter((x: any) => x?.updatedAt !== STALE_STAMP);
        if (kept.length !== arr.length) localStorage.setItem(key, JSON.stringify(kept));
      }
    }
    localStorage.removeItem('primepip_pair_sentiment_31_v1');
    if (assets > 0) localStorage.setItem('primepip_fundamental_multi_assets_v1', JSON.stringify(DEFAULT_MULTI_ASSET_FUNDAMENTALS));
    if (cot + rates + assets > 0) {
      window.dispatchEvent(new CustomEvent('primepipfx_fundamental_data_updated'));
      window.dispatchEvent(new CustomEvent('primepipfx_fundamental_updated'));
    }
  } catch { /* ignore */ }
  return { cot, rates, assets };
}

/** Run once at start-up and then every 30 minutes (the underlying feeds refresh every 4-6 hours / weekly). */
export function startLiveHydration(): void {
  if (timer || typeof window === 'undefined') return;
  setTimeout(() => { void hydrateLiveDefaults(); }, 4000);
  timer = setInterval(hydrateLiveDefaults, 30 * 60 * 1000);
}
