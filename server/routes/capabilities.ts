/**
 * FEATURE CHECK of the Pro Evolution Engine: what large trading terminals offer, and whether this one really has it.
 * A feature with live data only counts as working when its data was read just now and is young enough. A page without live data is "ready".
 * A gap names its reason: a free official source exists (it can be built), or the data needs a paid licence (then nothing is imitated).
 */
export type CapabilityState = 'works' | 'old' | 'down' | 'waiting' | 'ready' | 'buildable' | 'licence';
export interface CapabilityRow { id: string; name: string; elsewhere: string; tab?: string; state: CapabilityState; at: number | null; detail: string; topic?: string; tool?: string }
export interface CapabilityInput {
  sources: { id: string; status: string; lastSuccess: string | null; lastError: string | null }[];
  lab: Record<string, { ok: boolean; at: number }>;
  surprise: number; calendarAt: number; levelsAgeMin: number | null; gexAt: number;
  /** Tools the builder has made: the date of their data, or why they are not there. */
  auto?: Record<string, { at: number | null; reason: string | null }>;
}
type Reading = { at: number | null; error?: string | null; waiting?: boolean };
type Item = { id: string; name: string; elsewhere: string; tab?: string; topic?: string; tool?: string } & ({ hours: number; read: (i: CapabilityInput) => Reading } | { ready: string } | { buildable: string } | { licence: string });

const source = (id: string) => (i: CapabilityInput): Reading => { const s = i.sources.find((x) => x.id === id); const at = s?.lastSuccess ? Date.parse(s.lastSuccess) : NaN; return { at: Number.isFinite(at) ? at : null, error: s?.lastError, waiting: !s || (!s.lastSuccess && !s.lastError) }; };
const lab = (part: string) => (i: CapabilityInput): Reading => { const p = i.lab[part]; return { at: p?.at || null, error: p && !p.ok ? 'The last collection of this part failed; the earlier values are shown with their date' : null, waiting: !p }; };
const at = (f: (i: CapabilityInput) => number) => (i: CapabilityInput): Reading => ({ at: f(i) || null, waiting: !f(i) });

const built = (id: string) => (i: CapabilityInput): Reading => { const t = i.auto?.[id]; return { at: t?.at ?? null, error: t?.reason, waiting: !t || (!t.at && /first time|not loaded/i.test(t.reason ?? '')) }; };

export const CAPABILITIES: Item[] = [
  { id: 'calendar', name: 'Economic calendar with results', elsewhere: 'TradingView, Bloomberg', tab: 'FUNDAMENTAL_CALENDAR', hours: 2, read: at((i) => i.calendarAt) },
  { id: 'surprise', name: 'Economic surprise index', elsewhere: 'Bloomberg', tab: 'MARKET_LAB', hours: 6, read: (i) => ({ at: i.surprise >= 5 ? i.calendarAt || null : null, waiting: !i.calendarAt, error: i.surprise < 5 ? `Only ${i.surprise} currencies have enough releases` : null }) },
  { id: 'fred', name: 'Macro data of the US Federal Reserve', elsewhere: 'Bloomberg, Koyfin', tab: 'FUNDAMENTAL_INDICATORS', topic: 'Fundamentals', hours: 30, read: source('fred') },
  { id: 'yields', name: 'Government bond yields', elsewhere: 'Bloomberg, Koyfin', tab: 'FUNDAMENTAL_INDICATORS', topic: 'Yield curves', hours: 30, read: source('gov_yields') },
  { id: 'cot', name: 'Positions of large traders (COT)', elsewhere: 'Bloomberg, TradingView', tab: 'FUNDAMENTAL_INDICATORS', hours: 30, read: source('cftc_cot') },
  { id: 'companies', name: 'Company fundamentals', elsewhere: 'Koyfin, TradingView', tab: 'FUNDAMENTAL_INDICATORS', hours: 30, read: source('fund_snapshot') },
  { id: 'screener', name: 'Stock screener with your own filters', elsewhere: 'TradingView, Koyfin', tab: 'MARKET_LAB', hours: 30, read: source('fund_snapshot') },
  { id: 'retail', name: 'Positions of private traders', elsewhere: 'Myfxbook', tab: 'FUNDAMENTAL_INDICATORS', hours: 6, read: source('fxssi') },
  { id: 'gamma', name: 'Option gamma levels', elsewhere: 'SpotGamma, MenthorQ', tab: 'FUNDAMENTAL_INDICATORS', topic: 'Options chains', hours: 100, read: at((i) => i.gexAt) }, // over a weekend the last trading day is the newest there is
  { id: 'hours', name: 'Usual move per hour and daily range', elsewhere: 'Myfxbook', tab: 'MARKET_LAB', hours: 48, read: lab('hours') },
  { id: 'pulse', name: 'Growth, recession signal and dollar liquidity', elsewhere: 'Bloomberg, MacroMicro', tab: 'MARKET_LAB', hours: 48, read: lab('pulse') },
  { id: 'vix', name: 'VIX curve', elsewhere: 'Bloomberg', tab: 'MARKET_LAB', hours: 48, read: lab('vix') },
  { id: 'auctions', name: 'Treasury auctions', elsewhere: 'Bloomberg', tab: 'MARKET_LAB', hours: 48, read: lab('auctions') },
  { id: 'ratios', name: 'Gold against silver, copper, oil and shares', elsewhere: 'TradingView, Koyfin', tab: 'MARKET_LAB', hours: 48, read: lab('ratios') },
  { id: 'earnings', name: 'Earnings calendar', elsewhere: 'TradingView, Koyfin', tab: 'MARKET_LAB', hours: 48, read: lab('earnings') },
  { id: 'sbt', name: 'Hourly SBT levels of 40 markets', elsewhere: 'only here', tab: 'SBT_MODELS', hours: 3, read: (i) => ({ at: i.levelsAgeMin === null ? null : Date.now() - i.levelsAgeMin * 60_000, error: i.levelsAgeMin === null ? 'The levels file could not be read' : null }) },
  { id: 'charts', name: 'Charts with drawing tools', elsewhere: 'TradingView', tab: 'PRO_TRADING', topic: 'Charting', ready: 'Page with its own price feed' },
  { id: 'replay', name: 'Backtesting with bar replay', elsewhere: 'TradingView, Forex Tester', tab: 'BACKTESTING', topic: 'Backtesting', ready: 'Page with archived candles' },
  { id: 'journal', name: 'Trade journal and performance', elsewhere: 'Myfxbook', tab: 'JOURNAL', topic: 'Portfolio attribution', ready: 'Works with the trader’s own entries' },
  { id: 'risk', name: 'Lot size and risk limits', elsewhere: 'broker platforms', tab: 'LOT_SIZE', ready: 'Calculator' },
  { id: 'insiders', name: 'Trades of company insiders', elsewhere: 'Koyfin', tab: 'MARKET_LAB', tool: 'insiders', topic: 'Filing comparisons', hours: 8 * 24, read: built('insiders') },
  { id: 'shorts', name: 'Short interest in shares', elsewhere: 'Koyfin', tab: 'MARKET_LAB', tool: 'shorted', hours: 36 * 24, read: built('shorted') },
  { id: 'goldstock', name: 'Gold held by central banks', elsewhere: 'Bloomberg', tab: 'MARKET_LAB', tool: 'centralgold', hours: 150 * 24, read: built('centralgold') },
  { id: 'mood', name: 'Fear gauges of several markets', elsewhere: 'Koyfin, MacroMicro', tab: 'MARKET_LAB', tool: 'fear', hours: 12 * 24, read: built('fear') },
  { id: 'dividends', name: 'Calendar of dividend days', elsewhere: 'TradingView, Koyfin', buildable: 'Exchanges publish the ex-dividend days of their companies free of charge.' },
  { id: 'cryptodepth', name: 'Order book of large coins', elsewhere: 'TradingView, Bookmap', buildable: 'Crypto exchanges publish their order books free of charge.' },
  { id: 'goldfunds', name: 'Gold held by funds, day by day', elsewhere: 'Bloomberg', licence: 'The largest fund forbids passing its file on without written permission.' },
  { id: 'depth', name: 'Order book depth and footprint of futures', elsewhere: 'ATAS, Bookmap', topic: 'Order book depth', licence: 'Exchanges sell this data.' },
  { id: 'calls', name: 'Transcripts of earnings calls', elsewhere: 'Koyfin, AlphaSense', topic: 'Earnings transcripts', licence: 'The texts belong to publishers and need a licence.' },
  { id: 'forecasts', name: 'Price forecasts of banks', elsewhere: 'Bloomberg, LSEG Workspace', licence: 'Banks sell their forecasts to clients.' },
  { id: 'squawk', name: 'Spoken live news', elsewhere: 'professional news services', licence: 'News agencies sell this service by subscription.' },
];

/** Pure: the state of every feature from what was measured. */
export function capabilityBoard(input: CapabilityInput, now = Date.now()): CapabilityRow[] {
  const rank: Record<CapabilityState, number> = { down: 0, old: 1, buildable: 2, waiting: 3, licence: 4, works: 5, ready: 6 };
  return CAPABILITIES.map((c): CapabilityRow => {
    const row = { id: c.id, name: c.name, elsewhere: c.elsewhere, ...(c.tab ? { tab: c.tab } : {}), ...(c.topic ? { topic: c.topic } : {}), ...(c.tool ? { tool: c.tool } : {}) };
    if ('ready' in c) return { ...row, state: 'ready', at: null, detail: c.ready }; if ('buildable' in c) return { ...row, state: 'buildable', at: null, detail: c.buildable }; if ('licence' in c) return { ...row, state: 'licence', at: null, detail: c.licence };
    const r = c.read(input); if (!r.at) return { ...row, state: r.waiting ? 'waiting' : 'down', at: null, detail: r.waiting ? 'Not read yet since the last start' : String(r.error || 'No answer from the source').slice(0, 140) };
    const old = now - r.at > c.hours * 3_600_000; return { ...row, state: old ? 'old' : 'works', at: r.at, detail: old ? `Older than the ${c.hours} hours this data may be${r.error ? `. ${String(r.error).slice(0, 100)}` : ''}` : r.error ? String(r.error).slice(0, 140) : 'Data read and young enough' };
  }).sort((a, b) => rank[a.state] - rank[b.state]);
}
