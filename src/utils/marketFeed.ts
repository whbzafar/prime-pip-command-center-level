/** Symbol / timeframe / date helpers shared by the agent tools and the Chart Stage. Same feed as the Pro chart. */
export type Tf = 'm1' | 'm5' | 'm15' | 'm30' | 'h1' | 'h4' | 'd1' | 'w1' | 'mn1';
export const TFS: Tf[] = ['m1', 'm5', 'm15', 'm30', 'h1', 'h4', 'd1', 'w1', 'mn1'];
const TF_MS: Record<Tf, number> = { m1: 6e4, m5: 3e5, m15: 9e5, m30: 18e5, h1: 36e5, h4: 144e5, d1: 864e5, w1: 6048e5, mn1: 2592e6 };
const TV_INT: Record<Tf, string> = { m1: '1', m5: '5', m15: '15', m30: '30', h1: '60', h4: '240', d1: 'D', w1: 'W', mn1: 'M' };

const ALIAS: Record<string, string> = {
  GOLD: 'XAUUSD', XAU: 'XAUUSD', SONA: 'XAUUSD', SILVER: 'XAGUSD', XAG: 'XAGUSD', OIL: 'USOIL', WTI: 'USOIL', CRUDE: 'USOIL', BRENT: 'UKOIL',
  BITCOIN: 'BTCUSD', BTC: 'BTCUSD', ETHEREUM: 'ETHUSD', ETH: 'ETHUSD', NASDAQ: 'US100', NAS100: 'US100', NDX: 'US100', SP500: 'US500', SPX: 'US500',
  DOW: 'US30', DJI: 'US30', DAX: 'GER40', GER30: 'GER40', FTSE: 'UK100', NIKKEI: 'JP225', DXY: 'DXY', DOLLAR: 'DXY',
};
const FEED: Record<string, { duka?: string; yahoo: string; tv: string }> = {
  XAUUSD: { duka: 'xauusd', yahoo: 'GC=F', tv: 'FOREXCOM:XAUUSD' }, XAGUSD: { duka: 'xagusd', yahoo: 'SI=F', tv: 'FOREXCOM:XAGUSD' },
  USOIL: { duka: 'lightcmdusd', yahoo: 'CL=F', tv: 'TVC:USOIL' }, UKOIL: { duka: 'brentcmdusd', yahoo: 'BZ=F', tv: 'TVC:UKOIL' },
  US30: { duka: 'usa30idxusd', yahoo: '^DJI', tv: 'FOREXCOM:DJI' }, US100: { duka: 'usatechidxusd', yahoo: '^NDX', tv: 'FOREXCOM:NSXUSD' }, US500: { duka: 'usa500idxusd', yahoo: '^GSPC', tv: 'FOREXCOM:SPXUSD' },
  GER40: { duka: 'deuidxeur', yahoo: '^GDAXI', tv: 'FOREXCOM:GRXEUR' }, UK100: { duka: 'gbridxgbp', yahoo: '^FTSE', tv: 'FOREXCOM:UKXGBP' }, JP225: { duka: 'jpnidxjpy', yahoo: '^N225', tv: 'FOREXCOM:JPXJPY' },
  BTCUSD: { yahoo: 'BTC-USD', tv: 'BINANCE:BTCUSDT' }, ETHUSD: { yahoo: 'ETH-USD', tv: 'BINANCE:ETHUSDT' }, DXY: { yahoo: 'DX-Y.NYB', tv: 'TVC:DXY' },
};
const FX = ['EUR', 'GBP', 'USD', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'];

export function normSymbol(s: string): string | null {
  const t = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/USDT$/, 'USD');
  if (!t) return null;
  if (ALIAS[t]) return ALIAS[t];
  if (FEED[t]) return t;
  if (t.length === 6 && FX.includes(t.slice(0, 3)) && FX.includes(t.slice(3))) return t;
  return null;
}
export function normTf(s: string): Tf {
  const t = String(s || '').toLowerCase().replace(/\s+/g, '');
  const map: Record<string, Tf> = { '1m': 'm1', '5m': 'm5', '15m': 'm15', '30m': 'm30', '1h': 'h1', '60': 'h1', '4h': 'h4', '240': 'h4', d: 'd1', '1d': 'd1', daily: 'd1', day: 'd1', w: 'w1', weekly: 'w1', week: 'w1', '1w': 'w1', monthly: 'mn1', month: 'mn1', m: 'mn1' };
  if ((TFS as string[]).includes(t)) return t as Tf;
  return map[t] || 'h1';
}
export const tfMs = (tf: Tf) => TF_MS[tf];
export const tvSymbol = (sym: string) => FEED[sym]?.tv || `FOREXCOM:${sym}`;
export const tvInterval = (tf: Tf) => TV_INT[tf];
export const tvChartUrl = (sym: string, tf: Tf) => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSymbol(sym))}&interval=${tvInterval(tf)}`;
export const tvEmbedUrl = (sym: string, tf: Tf) => `https://s.tradingview.com/widgetembed/?symbol=${encodeURIComponent(tvSymbol(sym))}&interval=${tvInterval(tf)}&theme=dark&style=1&timezone=Asia%2FKarachi&withdateranges=1&hide_side_toolbar=0&allow_symbol_change=1&saveimage=1`;

/** "2025-03-14", "14 March 2025", "yesterday"… → end-of-day ms (candles strictly before it). */
export function parseDate(s: string | undefined, now = Date.now()): number | null {
  const t = String(s || '').trim().toLowerCase(); if (!t || t === 'now' || t === 'today' || t === 'latest') return null;
  if (t === 'yesterday') { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); return d.getTime(); }
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t); // dd/mm/yyyy (Pakistan style)
  const ms = m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T00:00:00Z` : t);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); return Math.min(now, d.getTime() + 86_400_000);
}

export function candlesUrl(sym: string, tf: Tf, count = 400, before?: number | null): string {
  const f = FEED[sym];
  const b = before ? `&before=${before}` : '';
  if (f?.duka) return `/api/history/candles?src=duka&id=${f.duka}&tf=${tf}&count=${count}&arch=${sym}&alt=${encodeURIComponent(f.yahoo)}${b}`;
  if (f) return `/api/history/candles?src=yahoo&id=${encodeURIComponent(f.yahoo)}&tf=${tf}&count=${count}${b}`;
  return `/api/history/candles?src=duka&id=${sym.toLowerCase()}&tf=${tf}&count=${count}&arch=${sym}&alt=${encodeURIComponent(`${sym}=X`)}${b}`;
}

export type Bar = { time: number; open: number; high: number; low: number; close: number };
/** Fetch real candles (seconds-based time, sorted, de-duplicated). */
export async function fetchBars(sym: string, tf: Tf, count = 400, before?: number | null): Promise<{ bars: Bar[]; src: string }> {
  const j = await fetch(candlesUrl(sym, tf, count, before)).then((r) => r.json());
  if (!j?.ok || !Array.isArray(j.candles)) throw new Error(j?.error || 'No price data for that symbol right now.');
  const seen = new Set<number>(); const bars: Bar[] = [];
  for (const c of j.candles) {
    const t = Number(c.time ?? c.t ?? c.timestamp); const time = t > 1e12 ? Math.floor(t / 1000) : Math.floor(t);
    const o = Number(c.open ?? c.o), h = Number(c.high ?? c.h), l = Number(c.low ?? c.l), cl = Number(c.close ?? c.c);
    if (!Number.isFinite(time) || ![o, h, l, cl].every(Number.isFinite) || seen.has(time)) continue; seen.add(time); bars.push({ time, open: o, high: h, low: l, close: cl });
  }
  bars.sort((a, b) => a.time - b.time);
  return { bars, src: String(j.src || '') };
}
