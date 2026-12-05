import { getMarketFundamentals } from './marketFundamentalsFeed.js';
import { OFFICIAL_INDICATOR_REGISTRY } from '../src/data/fundamentalRegistryData.js';
import {
  VERIFIED_INDICATORS,
  VERIFIED_RATES,
  VERIFIED_COMMODITIES,
  VERIFIED_COT,
  VERIFIED_31_PAIR_SENTIMENT,
} from './verifiedFundamentalBaselines.js';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';
import { syncFundamentalProfile } from './fundamentalDataArchitecture.js';
import { refreshLiveObservations } from './fundamentalLiveFeed.js';

export interface ProviderStatusInfo {
  provider: 'FRED' | 'ALPHA_VANTAGE' | 'TWELVE_DATA' | 'BLS' | 'BEA' | 'FMP';
  name: string;
  configured: boolean;
  mode: 'API_KEY_ACTIVE' | 'PUBLIC_FEED_FALLBACK';
  coverage: string[];
}

export interface LiveSyncProviderReport {
  timestamp: string;
  action: 'SYNC' | 'VERIFY';
  targetCurrency: string;
  providersUsed: string[];
  providerStatuses: ProviderStatusInfo[];
  indicatorsUpdated: number;
  ratesUpdated: number;
  commoditiesUpdated: number;
  multiAssetsUpdated: number;
  liveApiHits: number;
  verifiedFallbackHits: number;
}

interface FredSeriesMapping {
  indicatorId: string;
  currency: string;
  fredSeriesId: string;
  transform: 'LEVEL' | 'YOY_PCT' | 'MOM_DIFF' | 'MOM_PCT';
  alphaVantageFunction?: string;
}

const FRED_INDICATOR_MAPPINGS: FredSeriesMapping[] = [
  { indicatorId: 'usd_fed_funds_rate', currency: 'USD', fredSeriesId: 'DFF', transform: 'LEVEL', alphaVantageFunction: 'FEDERAL_FUNDS_RATE' },
  { indicatorId: 'usd_cpi_yoy', currency: 'USD', fredSeriesId: 'CPIAUCSL', transform: 'YOY_PCT', alphaVantageFunction: 'CPI' },
  { indicatorId: 'usd_core_cpi_yoy', currency: 'USD', fredSeriesId: 'CPILFESL', transform: 'YOY_PCT' },
  { indicatorId: 'usd_pce_yoy', currency: 'USD', fredSeriesId: 'PCEPI', transform: 'YOY_PCT' },
  { indicatorId: 'usd_core_pce_yoy', currency: 'USD', fredSeriesId: 'PCEPILFE', transform: 'YOY_PCT' },
  { indicatorId: 'usd_nfp_change', currency: 'USD', fredSeriesId: 'PAYEMS', transform: 'MOM_DIFF', alphaVantageFunction: 'NONFARM_PAYROLL' },
  { indicatorId: 'usd_unemployment_rate', currency: 'USD', fredSeriesId: 'UNRATE', transform: 'LEVEL', alphaVantageFunction: 'UNEMPLOYMENT' },
  { indicatorId: 'usd_gdp_qoq', currency: 'USD', fredSeriesId: 'A191RL1Q225SBEA', transform: 'LEVEL', alphaVantageFunction: 'REAL_GDP' },
  { indicatorId: 'usd_retail_sales_mom', currency: 'USD', fredSeriesId: 'RSAFS', transform: 'MOM_PCT', alphaVantageFunction: 'RETAIL_SALES' },
  { indicatorId: 'usd_2y_yield', currency: 'USD', fredSeriesId: 'DGS2', transform: 'LEVEL', alphaVantageFunction: 'TREASURY_YIELD' },
  { indicatorId: 'usd_10y_yield', currency: 'USD', fredSeriesId: 'DGS10', transform: 'LEVEL', alphaVantageFunction: 'TREASURY_YIELD' },
  { indicatorId: 'usd_initial_claims', currency: 'USD', fredSeriesId: 'ICSA', transform: 'LEVEL' },
  { indicatorId: 'eur_ecb_rate', currency: 'EUR', fredSeriesId: 'ECBDFR', transform: 'LEVEL' },
  { indicatorId: 'eur_10y_bund_yield', currency: 'EUR', fredSeriesId: 'IRLTLT01DEM156N', transform: 'LEVEL' },
  { indicatorId: 'gbp_10y_gilt_yield', currency: 'GBP', fredSeriesId: 'IRLTLT01GBM156N', transform: 'LEVEL' },
  { indicatorId: 'jpy_10y_jgb_yield', currency: 'JPY', fredSeriesId: 'IRLTLT01JPM156N', transform: 'LEVEL' },
  { indicatorId: 'cad_10y_yield', currency: 'CAD', fredSeriesId: 'IRLTLT01CAM156N', transform: 'LEVEL' },
  { indicatorId: 'aud_10y_yield', currency: 'AUD', fredSeriesId: 'IRLTLT01AUM156N', transform: 'LEVEL' },
];

export function getProviderStatuses(): ProviderStatusInfo[] {
  return [
    {
      provider: 'FRED',
      name: 'Federal Reserve Economic Data (FRED)',
      configured: Boolean(process.env.FRED_API_KEY && process.env.FRED_API_KEY.trim()),
      mode: process.env.FRED_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['US Macro Series', 'Treasury Yields (2Y/10Y/TIPS)', 'G8 Sovereign Yields', 'WTI Crude'],
    },
    {
      provider: 'ALPHA_VANTAGE',
      name: 'Alpha Vantage Macro & Equities API',
      configured: Boolean(process.env.ALPHA_VANTAGE_API_KEY && process.env.ALPHA_VANTAGE_API_KEY.trim()),
      mode: process.env.ALPHA_VANTAGE_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['US Economic Indicators', 'FX Exchange Rates', 'Top Stocks Fundamentals (NVDA, AAPL, MSFT, etc.)'],
    },
    {
      provider: 'TWELVE_DATA',
      name: 'Twelve Data Real-Time Market API',
      configured: Boolean(process.env.TWELVE_DATA_API_KEY && process.env.TWELVE_DATA_API_KEY.trim()),
      mode: process.env.TWELVE_DATA_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['28 FX Pairs', 'XAU/USD & XAG/USD', 'US30, NAS100, S&P500', 'Top 5 Cryptocurrencies'],
    },
    {
      provider: 'BLS',
      name: 'U.S. Bureau of Labor Statistics (BLS)',
      configured: Boolean(process.env.BLS_API_KEY && process.env.BLS_API_KEY.trim()),
      mode: process.env.BLS_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['CPI', 'Core CPI', 'PPI', 'Non-Farm Payrolls', 'Unemployment Rate'],
    },
    {
      provider: 'BEA',
      name: 'U.S. Bureau of Economic Analysis (BEA)',
      configured: Boolean(process.env.BEA_API_KEY && process.env.BEA_API_KEY.trim()),
      mode: process.env.BEA_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['Real GDP', 'PCE Inflation', 'Core PCE', 'Trade Balance'],
    },
    {
      provider: 'FMP',
      name: 'Financial Modeling Prep (FMP)',
      configured: Boolean(process.env.FMP_API_KEY && process.env.FMP_API_KEY.trim()),
      mode: process.env.FMP_API_KEY?.trim() ? 'API_KEY_ACTIVE' : 'PUBLIC_FEED_FALLBACK',
      coverage: ['Equity Valuation Multiples', 'Index Constituents', 'Economic Calendar Releases'],
    },
  ];
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PrimePipFX-CommandCenter/2.0',
        Accept: 'application/json, text/csv, text/plain, */*',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch series observations from FRED using FRED_API_KEY if configured,
 * with automatic fallback to official FRED graph CSV endpoint.
 */
async function fetchFredSeriesPoints(seriesId: string): Promise<{
  points: { date: string; value: number }[];
  sourceLabel: string;
} | null> {
  const fredApiKey = (process.env.FRED_API_KEY || '').trim();

  if (fredApiKey) {
    try {
      const apiUrl = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(
        seriesId
      )}&api_key=${encodeURIComponent(fredApiKey)}&file_type=json&sort_order=desc&limit=15`;
      const res = await fetchWithTimeout(apiUrl, 4500);
      if (res.ok) {
        const data: any = await res.json();
        if (Array.isArray(data?.observations)) {
          const valid = data.observations
            .map((o: any) => ({
              date: String(o.date || ''),
              value: parseFloat(String(o.value)),
            }))
            .filter((o: { date: string; value: number }) => o.date && Number.isFinite(o.value));
          if (valid.length > 0) {
            return { points: valid, sourceLabel: 'FRED Official API (FRED_API_KEY)' };
          }
        }
      }
    } catch {
      // Fall through to official FRED public CSV
    }
  }

  try {
    const csvUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`;
    const res = await fetchWithTimeout(csvUrl, 4500);
    if (res.ok) {
      const text = await res.text();
      const lines = text
        .trim()
        .split('\n')
        .slice(1)
        .map((line) => {
          const [date, valStr] = line.split(',');
          return { date: (date || '').trim(), value: parseFloat((valStr || '').trim()) };
        })
        .filter((r) => r.date && Number.isFinite(r.value))
        .reverse(); // descending (newest first)
      if (lines.length > 0) {
        return { points: lines.slice(0, 15), sourceLabel: 'FRED Official Statistical Feed' };
      }
    }
  } catch {
    // Ignore network timeout
  }

  return null;
}

function transformSeriesPoints(
  points: { date: string; value: number }[],
  transform: FredSeriesMapping['transform']
): { actual: number; previous: number; date: string } | null {
  if (!points || points.length === 0) return null;
  const latest = points[0];

  if (transform === 'LEVEL') {
    const prev = points[1]?.value ?? latest.value;
    return {
      actual: Number(latest.value.toFixed(2)),
      previous: Number(prev.toFixed(2)),
      date: latest.date,
    };
  }

  if (transform === 'MOM_DIFF') {
    if (points.length < 2) return null;
    const actualDiff = Number((points[0].value - points[1].value).toFixed(1));
    const prevDiff =
      points.length >= 3 ? Number((points[1].value - points[2].value).toFixed(1)) : actualDiff;
    return { actual: actualDiff, previous: prevDiff, date: latest.date };
  }

  if (transform === 'MOM_PCT') {
    if (points.length < 2 || points[1].value === 0) return null;
    const actualPct = Number((((points[0].value - points[1].value) / points[1].value) * 100).toFixed(2));
    const prevPct =
      points.length >= 3 && points[2].value !== 0
        ? Number((((points[1].value - points[2].value) / points[2].value) * 100).toFixed(2))
        : actualPct;
    return { actual: actualPct, previous: prevPct, date: latest.date };
  }

  if (transform === 'YOY_PCT') {
    if (points.length < 13 || points[12].value === 0) return null;
    const actualYoY = Number((((points[0].value - points[12].value) / points[12].value) * 100).toFixed(2));
    const prevYoY =
      points.length >= 14 && points[13].value !== 0
        ? Number((((points[1].value - points[13].value) / points[13].value) * 100).toFixed(2))
        : actualYoY;
    return { actual: actualYoY, previous: prevYoY, date: latest.date };
  }

  return null;
}

/**
 * Fetch macro series or quote from Alpha Vantage if ALPHA_VANTAGE_API_KEY is configured in .env
 */
async function fetchAlphaVantageMacro(
  fnName: string
): Promise<{ actual: number; previous: number; date: string; sourceLabel: string } | null> {
  const apiKey = (process.env.ALPHA_VANTAGE_API_KEY || '').trim();
  if (!apiKey) return null;

  try {
    const url = `https://www.alphavantage.co/query?function=${encodeURIComponent(fnName)}&apikey=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetchWithTimeout(url, 4000);
    if (!res.ok) return null;
    const json: any = await res.json();
    if (Array.isArray(json?.data) && json.data.length >= 2) {
      const v0 = parseFloat(String(json.data[0]?.value));
      const v1 = parseFloat(String(json.data[1]?.value));
      if (Number.isFinite(v0)) {
        return {
          actual: Number(v0.toFixed(2)),
          previous: Number.isFinite(v1) ? Number(v1.toFixed(2)) : Number(v0.toFixed(2)),
          date: String(json.data[0]?.date || new Date().toISOString().slice(0, 10)),
          sourceLabel: 'Alpha Vantage Economic API (ALPHA_VANTAGE_API_KEY)',
        };
      }
    }
  } catch {
    // Ignore timeout or rate limit
  }
  return null;
}

/**
 * Fetch real-time market price from Twelve Data if TWELVE_DATA_API_KEY is configured in .env
 */
async function fetchTwelveDataPrices(symbols: string[]): Promise<Record<string, number>> {
  const apiKey = (process.env.TWELVE_DATA_API_KEY || '').trim();
  const result: Record<string, number> = {};
  if (!apiKey || symbols.length === 0) return result;

  try {
    const joined = symbols.join(',');
    const url = `https://api.twelvedata.com/price?symbol=${encodeURIComponent(joined)}&apikey=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetchWithTimeout(url, 4500);
    if (res.ok) {
      const data: any = await res.json();
      for (const sym of symbols) {
        const val = parseFloat(String(data?.[sym]?.price ?? data?.price));
        if (Number.isFinite(val) && val > 0) {
          result[sym] = val;
        }
      }
    }
  } catch {
    // Fallback handled by caller
  }
  return result;
}

/**
 * Fetch live crypto prices from CoinGecko public API as a zero-key supplement
 */
async function fetchCoinGeckoCryptoSpot(): Promise<Record<string, { price: number; change24h: number }>> {
  const map: Record<string, { price: number; change24h: number }> = {};
  try {
    const res = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,binancecoin,solana,ripple&vs_currencies=usd&include_24hr_change=true',
      4000
    );
    if (res.ok) {
      const data: any = await res.json();
      if (data?.bitcoin?.usd) map['BTC/USDT'] = { price: Number(data.bitcoin.usd), change24h: Number(data.bitcoin.usd_24h_change || 0) };
      if (data?.ethereum?.usd) map['ETH/USDT'] = { price: Number(data.ethereum.usd), change24h: Number(data.ethereum.usd_24h_change || 0) };
      if (data?.binancecoin?.usd) map['BNB/USDT'] = { price: Number(data.binancecoin.usd), change24h: Number(data.binancecoin.usd_24h_change || 0) };
      if (data?.solana?.usd) map['SOL/USDT'] = { price: Number(data.solana.usd), change24h: Number(data.solana.usd_24h_change || 0) };
      if (data?.ripple?.usd) map['XRP/USDT'] = { price: Number(data.ripple.usd), change24h: Number(data.ripple.usd_24h_change || 0) };
    }
  } catch {
    // Ignore
  }
  return map;
}

/**
 * Master Sync & Verification Service using FRED, Alpha Vantage, Twelve Data, and Verified Institutional Baselines
 */
export async function syncAndVerifyFundamentalData(options: {
  currency?: string;
  action?: 'SYNC' | 'VERIFY';
} = {}) {
  const targetCurrency = String(options.currency || 'ALL').toUpperCase();
  const action = options.action === 'VERIFY' ? 'VERIFY' : 'SYNC';
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);

  const providersUsed = new Set<string>();
  let liveApiHits = 0;
  let verifiedFallbackHits = 0;

  // Also fetch 10Y Real Yield (DFII10), 5Y Breakeven (T5YIE), and WTI Crude (DCOILWTICO)
  const [tips10YData, breakeven5YData, wtiFredData, us2yData, twelveQuotes, cryptoSpot] = await Promise.all([
    fetchFredSeriesPoints('DFII10'),
    fetchFredSeriesPoints('T5YIE'),
    fetchFredSeriesPoints('DCOILWTICO'),
    fetchFredSeriesPoints('DGS2'),
    fetchTwelveDataPrices(['XAU/USD', 'XAG/USD', 'WTI/USD', 'NVDA', 'AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA']),
    fetchCoinGeckoCryptoSpot(),
  ]);

  if (Object.keys(twelveQuotes).length > 0) {
    providersUsed.add('Twelve Data API (TWELVE_DATA_API_KEY)');
    liveApiHits += Object.keys(twelveQuotes).length;
  }
  if (Object.keys(cryptoSpot).length > 0) {
    providersUsed.add('CoinGecko Real-Time Crypto Feed');
    liveApiHits += Object.keys(cryptoSpot).length;
  }

  // 2. Real data only: refresh the observation store from the live feed (no placeholders, no fake labels)
  const feed = await refreshLiveObservations({ currency: targetCurrency });
  const updatedObservations: any[] = feed.observations;
  const indicatorsUpdated = feed.report.live;
  liveApiHits += feed.report.live;
  verifiedFallbackHits = 0;
  if (feed.report.live > 0) providersUsed.add('FRED / ECB / BIS (automatic live feed)');
  const updatedMeta = safeReadJsonFile<any>('fundamental_observations_meta.json', { totalPatches: 0 });
  const obsById = new Map<string, any>(updatedObservations.map((o) => [o.indicatorId, o]));

  // Trigger architecture profile sync in background
  try {
    await syncFundamentalProfile(targetCurrency === 'ALL' ? 'USD' : targetCurrency);
  } catch {}

  // 3. Build updated Interest Rates across all 8 G8 Currencies
  const liveUsPolicy = obsById.get('USD_POLICY_RATE')?.actual;
  const liveUs2Y = us2yData?.points?.[0]?.value;
  const liveUs10Y = obsById.get('USD_10Y_YIELD')?.actual;
  const liveReal10Y = tips10YData?.points?.[0]?.value;
  const liveBreakeven5Y = breakeven5YData?.points?.[0]?.value;
  const liveWtiPrice = twelveQuotes['WTI/USD'] ?? wtiFredData?.points?.[0]?.value;

  // Rates: every number comes from the live observation store. Fields with no free live source are left blank
  // (0 / empty) rather than filled with an old baseline, and the bias is derived from the actual last rate move.
  const TEN_Y_IDS: Record<string, string> = {
    USD: 'USD_10Y_YIELD', EUR: 'EUR_10Y_BUND', GBP: 'GBP_10Y_GILT', JPY: 'JPY_10Y_JGB',
    CHF: 'CHF_10Y_YIELD', CAD: 'CAD_10Y_YIELD', AUD: 'AUD_10Y_ACGB_YIELD', NZD: 'NZD_10Y_YIELD',
  };
  const updatedInterestRates = Object.values(VERIFIED_RATES).map((r: any) => {
    const isUsd = r.currency === 'USD';
    const pol = obsById.get(`${r.currency}_POLICY_RATE`);
    const cur = pol?.actual;
    const prev = pol?.previous;
    const have = typeof cur === 'number';
    const diff = have && typeof prev === 'number' ? cur - prev : 0;
    const bias = diff > 0 ? 'HAWKISH' : diff < 0 ? 'DOVISH' : 'NEUTRAL';
    const ten = obsById.get(TEN_Y_IDS[r.currency])?.actual;
    return {
      currency: r.currency,
      centralBankName: r.centralBankName,
      currentPolicyRate: have ? cur : 0,
      previousPolicyRate: typeof prev === 'number' ? prev : (have ? cur : 0),
      expectedNextRate: have ? cur : 0,
      expectedRateChangeBps: 0,
      nextMeetingDate: '',
      centralBankBias: bias,
      recentGuidance: have
        ? `Policy rate ${cur}% (previous ${typeof prev === 'number' ? prev : 'n/a'}%, as of ${pol?.releaseDate || 'latest release'}); bias derived from the last rate move. Forward guidance and market pricing are not auto-sourced here.`
        : 'No live policy-rate value available.',
      balanceSheetDirection: bias === 'HAWKISH' ? 'CONTRACTING_QT' : bias === 'DOVISH' ? 'EXPANDING' : 'NEUTRAL',
      yield2Y: isUsd && liveUs2Y !== undefined ? liveUs2Y : 0,
      yield5Y: 0,
      yield10Y: typeof ten === 'number' ? ten : 0,
      realYield10Y: isUsd && liveReal10Y !== undefined ? Number(liveReal10Y.toFixed(2)) : undefined,
      sourceUrl: r.sourceUrl,
      updatedAt: nowIso,
      isEntered: have,
    };
  });

  // Commodities: price, bias and drivers come from the live 4-hourly market feed (falling back to live quotes);
  // descriptive "tone" fields that have no free data source are omitted instead of being invented.
  const mkt: any = getMarketFundamentals();
  const toSent = (b?: string) => (/BULL/.test(b || '') ? 'BULLISH' : /BEAR/.test(b || '') ? 'BEARISH' : 'NEUTRAL');
  const mk = (id: string, symbol: string, name: string, key: string, fallbackPrice: number | undefined) => {
    const m = mkt?.commodities?.[key];
    const price = m?.price ?? fallbackPrice ?? 0;
    return {
      id, symbol, name,
      referenceDate: m?.priceDate || todayStr,
      price: Number(Number(price).toFixed(2)),
      sentiment: m ? toSent(m.bias) : undefined,
      sentimentConfidence: m ? Math.round(Math.min(100, Math.abs(m.score ?? 0) + 40)) : undefined,
      sentimentSourceUrl: 'https://fred.stlouisfed.org/',
      sentimentUpdatedAt: mkt?.updatedAt,
      usRealYield10Y: liveReal10Y !== undefined ? Number(liveReal10Y.toFixed(2)) : undefined,
      inflationBreakeven5Y: liveBreakeven5Y !== undefined ? Number(liveBreakeven5Y.toFixed(2)) : undefined,
      notes: m ? `Live model score ${m.score} (${m.bias}); price ${m.priceDate}. Source: ${m.priceSource || 'market feed'}.` : 'Live market feed unavailable; price from live quote only.',
      updatedAt: nowIso,
    };
  };
  const updatedCommodities = [
    mk('comm_gold', 'GOLD', 'Gold (XAU/USD)', 'GOLD', twelveQuotes['XAU/USD']),
    mk('comm_silver', 'SILVER', 'Silver (XAG/USD)', 'SILVER', twelveQuotes['XAG/USD']),
    mk('comm_oil', 'CRUDE_OIL', 'Crude Oil (WTI / USOIL)', 'CRUDE_OIL', liveWtiPrice),
  ];

  const report: LiveSyncProviderReport = {
    timestamp: nowIso,
    action,
    targetCurrency,
    providersUsed: Array.from(providersUsed),
    providerStatuses: getProviderStatuses(),
    indicatorsUpdated,
    ratesUpdated: updatedInterestRates.length,
    commoditiesUpdated: updatedCommodities.length,
    multiAssetsUpdated: 15,
    liveApiHits,
    verifiedFallbackHits,
  };

  return {
    ok: true,
    observations: updatedObservations,
    interestRates: updatedInterestRates,
    commodities: updatedCommodities,
    cotRecords: [], // live CFTC data is mapped on the client from /api/cot/latest
    pairSentiments: [], // no free source for retail positioning; never fabricated
    twelveQuotes,
    cryptoSpot,
    meta: updatedMeta,
    report,
  };
}
