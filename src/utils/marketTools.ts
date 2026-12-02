/**
 * Market tools for Prime Agent (owner + students). Every answer the agent gives about prices, patterns,
 * setups, fundamentals or news comes back from these functions, which read the Command Center's own
 * live feeds. Nothing is generated from memory; when a feed is down the tool says so.
 */
import { openStage, type Setup } from '../components/agent/ChartStage';
import { detectPatterns, PATTERNS, patternKey, type PatternKey } from './patterns';
import { fetchBars, normSymbol, normTf, parseDate, tfMs, tvChartUrl, type Tf } from './marketFeed';

export function fundamentalsSymbolFromText(text: string): string | null {
  if (!/\b(fundamentals?|macroeconomic|macro|economic outlook)\b/i.test(text)) return null;
  const tokens = text.toUpperCase().match(/[A-Z]+/g) || [];
  for (let i = 0; i < tokens.length; i++) {
    const symbol = normSymbol(tokens[i]);
    if (symbol) return symbol;
    if (tokens[i].length === 3 && tokens[i + 1]?.length === 3) {
      const pair = normSymbol(`${tokens[i]}${tokens[i + 1]}`);
      if (pair) return pair;
    }
  }
  return null;
}

const S = { type: 'STRING' } as const;
export const MARKET_TOOL_DECLS = [
  { name: 'show_chart', description: 'Open the real chart on screen for any symbol (gold/XAUUSD, silver, oil, forex pairs like EURUSD, indices US30/US100/US500, BTCUSD, DXY) and timeframe (m1,m5,m15,m30,h1,h4,d1,w1,mn1), optionally centred on a past date. Returns the real OHLC numbers to talk about. Use for "show me gold", "pull up EURUSD H4 for 14 March 2025", "gold chart of yesterday".', parameters: { type: 'OBJECT', properties: { symbol: S, timeframe: S, date: { type: 'STRING', description: 'YYYY-MM-DD or dd/mm/yyyy; omit for live' } }, required: ['symbol'] } },
  { name: 'show_patterns', description: 'Detect candlestick patterns on REAL candles and mark every one on the chart on screen: doji, hammer, inverted hammer, hanging man, shooting star, bullish/bearish engulfing, morning/evening star, bullish/bearish harami, inside bar, three white soldiers, three black crows, tweezer top/bottom, piercing line, dark cloud cover, marubozu. Pass pattern="all" for every pattern. Returns where they formed with times and prices.', parameters: { type: 'OBJECT', properties: { pattern: S, symbol: S, timeframe: S, date: S }, required: ['pattern'] } },
  { name: 'trade_setup', description: 'Get the live, rule-based trade setup for a symbol from the Command Center engine (Prime Pip SBT strategy on H1 + trend, fundamentals, crowd positioning and upcoming news) and draw entry, stop and targets on the chart. If the engine says WAIT, say so. Educational, never a guarantee.', parameters: { type: 'OBJECT', properties: { symbol: S, show_on: { type: 'STRING', enum: ['chart', 'tradingview'] } }, required: ['symbol'] } },
  { name: 'open_tradingview', description: 'Show the symbol on TradingView inside the app (live TradingView chart, all its tools) at the requested timeframe, with a button to open it on tradingview.com.', parameters: { type: 'OBJECT', properties: { symbol: S, timeframe: S }, required: ['symbol'] } },
  { name: 'market_brief', description: 'Fundamental analysis for the exact named symbol (gold, any currency pair including USD/JPY, an index, oil or crypto) from the live fundamentals engine: macro score and bias, drivers, positioning and upcoming events. ALWAYS call this for any request about fundamentals, macro drivers or outlook. Examples: "gold fundamentals", "USD/JPY fundamentals", "EURUSD outlook".', parameters: { type: 'OBJECT', properties: { symbol: S }, required: ['symbol'] } },
  { name: 'economic_calendar', description: 'Upcoming (and just released) economic events from the live TradingView calendar, in Pakistan time, filtered by currency and impact.', parameters: { type: 'OBJECT', properties: { currency: { type: 'STRING', description: 'USD, EUR, GBP... or omit for all' }, high_impact_only: { type: 'BOOLEAN' }, days: { type: 'NUMBER' } } } },
  { name: 'market_news', description: 'Latest market headlines from the live news feed (optionally filtered by a keyword like gold, Fed, oil).', parameters: { type: 'OBJECT', properties: { keyword: S } } },
  { name: 'close_chart', description: 'Close the chart panel on screen.', parameters: { type: 'OBJECT', properties: {} } },
];

const setupCache = new Map<string, any>();
const clip = (o: any, n = 3500) => { const s = JSON.stringify(o); return s.length <= n ? o : JSON.parse(JSON.stringify(o, (_k, v) => (typeof v === 'string' && v.length > 300 ? `${v.slice(0, 300)}…` : v))); };
const fmt = (x: number) => Number(x.toFixed(x > 50 ? 2 : 5));
const when = (sec: number) => new Date(sec * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
const getJson = async (url: string) => { const r = await fetch(url); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.error || `feed answered ${r.status}`); return j; };

async function load(symbol: string, timeframe: string | undefined, date: string | undefined, fallbackTf: Tf = 'h1') {
  const sym = normSymbol(symbol || 'XAUUSD'); if (!sym) throw new Error(`I don't have a price feed for "${symbol}". Try gold, silver, oil, a forex pair, US30/US100/US500, BTCUSD or DXY.`);
  const tf = timeframe ? normTf(timeframe) : fallbackTf;
  const focus = parseDate(date); // end of the asked day
  let before: number | null = null; let focusSec: number | null = null;
  if (focus) { const dayStart = focus - 86_400_000; focusSec = Math.floor(dayStart / 1000); before = Math.min(Date.now(), focus + 80 * tfMs(tf)); }
  const { bars, src } = await fetchBars(sym, tf, 400, before);
  if (!bars.length) throw new Error('The feed returned no candles for that request.');
  return { sym, tf, bars, src, before, focusSec };
}

export async function runMarketTool(name: string, args: any, log: (t: string) => void): Promise<any> {
  if (name === 'close_chart') { window.dispatchEvent(new CustomEvent('ppfx-chart-stage', { detail: null })); return { closed: true }; }

  if (name === 'show_chart' || name === 'show_patterns') {
    const { sym, tf, bars, src, before, focusSec } = await load(args.symbol, args.timeframe, args.date);
    let only: PatternKey[] | null = null;
    if (name === 'show_patterns') { const k = patternKey(String(args.pattern || '')); only = k ? [k] : (Object.keys(PATTERNS) as PatternKey[]); }
    const hits = only ? detectPatterns(bars, only) : [];
    openStage({ symbol: sym, tf, before, focus: focusSec, bars, src, patterns: only, hits, title: `${sym} · ${tf.toUpperCase()}${focusSec ? ` · ${new Date(focusSec * 1000).toISOString().slice(0, 10)}` : ''}${only && only.length === 1 ? ` · ${PATTERNS[only[0]].name}` : ''}` });
    const last = bars[bars.length - 1];
    const out: any = { opened: `${sym} ${tf} chart is on screen`, candles: bars.length, from: when(bars[0].time), to: when(last.time), lastClose: fmt(last.close) };
    if (focusSec) {
      const day = bars.filter((b) => b.time >= focusSec && b.time < focusSec + 86_400);
      if (day.length) out.thatDay = { date: new Date(focusSec * 1000).toISOString().slice(0, 10), open: fmt(day[0].open), high: fmt(Math.max(...day.map((b) => b.high))), low: fmt(Math.min(...day.map((b) => b.low))), close: fmt(day[day.length - 1].close), candles: day.length };
      else out.thatDay = 'no candles on that date (weekend, holiday or outside the feed history)';
    } else {
      const recent = bars.slice(-24); out.recent = { high: fmt(Math.max(...recent.map((b) => b.high))), low: fmt(Math.min(...recent.map((b) => b.low))), changePct: Number((((last.close - recent[0].open) / recent[0].open) * 100).toFixed(2)), span: `last ${recent.length} candles` };
    }
    if (only) {
      const counts: Record<string, number> = {}; hits.forEach((h) => { counts[h.name] = (counts[h.name] || 0) + 1; });
      const dayHits = focusSec ? hits.filter((h) => h.time >= focusSec && h.time < focusSec + 86_400) : null;
      out.patterns = { onThatDay: dayHits ? dayHits.map((h) => ({ pattern: h.name, at: when(h.time), price: fmt(h.price) })) : undefined, searched: only.length === 1 ? PATTERNS[only[0]].name : 'all patterns', found: hits.length, counts, latest: hits.slice(-6).reverse().map((h) => ({ pattern: h.name, bias: h.bias, at: when(h.time), price: fmt(h.price) })), meaning: only.length === 1 ? PATTERNS[only[0]].info : undefined };
    }
    log(`📈 ${out.opened}${only ? ` · ${hits.length} pattern${hits.length === 1 ? '' : 's'} marked` : ''}`);
    return out;
  }

  if (name === 'open_tradingview') {
    const sym = normSymbol(args.symbol || 'XAUUSD'); if (!sym) return { error: `No TradingView mapping for "${args.symbol}".` };
    const tf = normTf(args.timeframe || 'h1');
    openStage({ symbol: sym, tf, bars: [], view: 'tradingview', title: `${sym} · ${tf.toUpperCase()} · TradingView` });
    log(`📺 TradingView ${sym} ${tf.toUpperCase()} opened`);
    return { opened: 'TradingView chart is on screen inside the app', link: tvChartUrl(sym, tf), note: 'he can draw with all TradingView tools there, or press "Open in TradingView" for the full site' };
  }

  if (name === 'trade_setup') {
    const sym = normSymbol(args.symbol || 'XAUUSD'); if (!sym) return { error: `No setup engine for "${args.symbol}".` };
    // The H1 strategy scan can still be running on a cold start: wait for it (up to ~20 s) instead of reporting a false WAIT.
    let j: any = setupCache.get(sym);
    if (!j || Date.now() - j.__at > 45_000) {
      for (let k = 0; k < 6; k++) { j = await getJson(`/api/copilot/${sym}`); if (j.sbt?.status !== 'SCANNING') break; await new Promise((r) => setTimeout(r, 3500)); }
      if (j.sbt?.status === 'SCANNING') return { symbol: sym, status: 'still scanning', note: 'The strategy is still reading the H1 candles. Tell the student to ask again in a minute; do not call this tool again right now.' };
      j.__at = Date.now(); setupCache.set(sym, j);
    }
    const p = j.plan;
    const setup: Setup = p ? { direction: String(p.direction).toUpperCase() === 'SELL' ? 'short' : 'long', entry: p.entry, stop: p.stop, targets: (p.targets || []).filter(Boolean), note: p.invalidation } : { direction: 'wait', note: (j.reasons || [])[0] };
    const tf: Tf = p?.source === 'SBT' ? 'h1' : 'h4';
    let bars: any[] = [], src = '';
    try { ({ bars, src } = await fetchBars(sym, tf, 300)); } catch { /* chart still opens on TradingView view */ }
    openStage({ symbol: sym, tf, bars, src, setup, view: args.show_on === 'tradingview' || !bars.length ? 'tradingview' : 'chart', title: `${sym} · live setup` });
    log(`🎯 Setup for ${sym}: ${j.action}${p ? ` @ ${p.entry}` : ''}`);
    return clip({ symbol: sym, price: j.price, action: j.action, conviction: j.conviction, plan: p ? { direction: p.direction, entryZone: p.entryZone, entry: p.entry, stop: p.stop, targets: p.targets, riskReward: p.rr, invalidation: p.invalidation, strategy: p.source === 'SBT' ? `Prime Pip SBT Level ${p.level}` : 'trend + fundamentals engine' } : null, reasons: j.reasons, upcomingEvents: (j.events || []).slice(0, 4), drawn: 'entry, stop and targets are drawn on the chart on screen', disclaimer: j.disclaimer });
  }

  if (name === 'market_brief') {
    const sym = normSymbol(args.symbol || 'XAUUSD') || String(args.symbol || '').toUpperCase();
    const [brief, cop] = await Promise.allSettled([getJson(`/api/macro/brief/${sym}`), getJson(`/api/copilot/${sym}`)]);
    if (brief.status === 'rejected' && cop.status === 'rejected') return { error: `No fundamentals available for ${sym} right now (${(brief as any).reason?.message || 'feed down'}).` };
    log(`🧭 Fundamentals for ${sym}`);
    const c = cop.status === 'fulfilled' ? cop.value : null;
    return clip({ symbol: sym, fundamentals: brief.status === 'fulfilled' ? brief.value.data : null, livePrice: c?.price, trend: c?.inputs?.trend, retailPositioning: c?.inputs?.crowd, fundamentalScore: c?.inputs?.fundamentals, upcomingEvents: (c?.events || []).slice(0, 5), sources: c?.sources }, 5000);
  }

  if (name === 'economic_calendar') {
    const j = await getJson('/api/calendar');
    const cur = String(args.currency || '').toUpperCase(); const days = Math.min(7, Math.max(1, Number(args.days) || 3));
    const now = Date.now(); const until = now + days * 86_400_000;
    const items = (j.items || []).filter((e: any) => (!cur || e.currency === cur) && (!args.high_impact_only || /high|3/i.test(String(e.impact))))
      .filter((e: any) => { const t = Date.parse(`${e.date}T${e.timePkt || '00:00'}:00+05:00`); return !Number.isFinite(t) || (t >= now - 6 * 3_600_000 && t <= until); }).slice(0, 25)
      .map((e: any) => ({ date: e.date, timePKT: e.timePkt, currency: e.currency, event: e.event, impact: e.impact, forecast: e.forecast, previous: e.previous, actual: e.actual }));
    log(`🗓 Calendar: ${items.length} events`);
    return { timezone: 'Pakistan time (PKT)', events: items, source: j.source };
  }

  if (name === 'market_news') {
    const j = await getJson('/api/market-headlines').catch(() => getJson('/api/news'));
    const kw = String(args.keyword || '').toLowerCase();
    const items = (j.items || []).filter((x: any) => !kw || JSON.stringify(x).toLowerCase().includes(kw)).slice(0, 10).map((x: any) => ({ title: x.title, source: x.source || x.feed, at: x.pubDate || x.publishedAt || x.date }));
    log(`📰 ${items.length} headlines${kw ? ` on ${kw}` : ''}`);
    return { headlines: items };
  }
  return { error: `unknown market tool ${name}` };
}
