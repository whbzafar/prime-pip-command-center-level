/** Ask Prime driving the terminal screens (Premium TradingView, Backtesting, Freehand Canvas, MT5). Every command is validated first. */
import { openPrimeTab, applyPrimeChart, drawOnPrimeCanvas } from './primeTerminalActions';
import { openChart } from '../components/fundamentalAnalysis/LiveBiasStrip';
import { pineLib, loadLibrary, showIndicator } from '../components/pine/pineLibrary';

const TFS: Record<string, string> = { m1: '1m', '1m': '1m', m3: '3m', m5: '5m', '5m': '5m', m15: '15m', '15m': '15m', m30: '30m', '30m': '30m', h1: '1H', '1h': '1H', '1H': '1H', h2: '2H', '2h': '2H', h4: '4H', '4h': '4H', '4H': '4H', d1: 'D', d: 'D', daily: 'D', w1: 'W', w: 'W', weekly: 'W', mn1: 'M', mn: 'M', monthly: 'M' };
const TV: Record<string, string> = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1H': '60', '2H': '120', '4H': '240', D: 'D', W: 'W', M: 'M' };
export const replayTf = (x: unknown) => (x ? TFS[String(x).trim()] || TFS[String(x).trim().toLowerCase()] || null : null);

const num = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v));
const bad = (v: number | undefined) => v !== undefined && !Number.isFinite(v);

/** Pure validation of a Backtesting command; returns the clean command or an error text. */
export function cleanBacktestCommand(a: any): { cmd?: Record<string, unknown>; error?: string } {
  const balance = num(a.balance), lots = num(a.lots), riskPct = num(a.risk_pct), sl = num(a.sl_pips), tp = num(a.tp_pips);
  if ([balance, lots, riskPct, sl, tp].some(bad)) return { error: 'Capital, lots, risk, stop loss and take profit must be numbers.' };
  if (balance !== undefined && balance <= 0) return { error: 'Capital must be above zero.' };
  if (lots !== undefined && lots <= 0) return { error: 'Lot size must be above zero.' };
  if (riskPct !== undefined && (riskPct < 0 || riskPct > 100)) return { error: 'Risk percent must be between 0 and 100.' };
  if ((sl !== undefined && sl < 0) || (tp !== undefined && tp < 0)) return { error: 'Stop loss and take profit distances cannot be negative.' };
  if (a.side && !['buy', 'sell'].includes(String(a.side))) return { error: 'Side must be buy or sell.' };
  if (a.side && (!sl || !tp)) { /* allowed: the screen keeps its current SL/TP values */ }
  let date: string | undefined;
  if (a.date) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.date)); if (!m) return { error: 'Use the date format YYYY-MM-DD.' };
    if (Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`) > Date.now()) return { error: 'Replay needs a past date.' };
    date = String(a.date).slice(0, 16);
  }
  const tf = a.timeframe ? replayTf(a.timeframe) : undefined; if (a.timeframe && !tf) return { error: `Timeframe "${a.timeframe}" is not available. Use 1m, 5m, 15m, 30m, 1H, 4H, D or W.` };
  return { cmd: { target: 'BACKTESTING', symbol: a.symbol ? String(a.symbol) : undefined, timeframe: tf || undefined, date, balance, lots, riskPct, slPips: sl, tpPips: tp, side: a.side } };
}

const send = (cmd: Record<string, unknown>) => {
  try { sessionStorage.setItem('ppfx_pending_ui_cmd', JSON.stringify(cmd)); } catch { /* storage blocked */ }
  window.setTimeout(() => window.dispatchEvent(new CustomEvent('ppfx-ui-cmd', { detail: cmd })), 50);
};

/** Match a spoken indicator name to the Prime Pip library (exact, then contains, then shared words). */
export function matchIndicator(query: string, names: { id: string; name: string }[]) {
  const q = query.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim(); if (!q) return null;
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
  return names.find((x) => n(x.name) === q) || names.find((x) => n(x.name).includes(q) || q.includes(n(x.name))) || names.find((x) => q.split(' ').filter((w) => w.length > 2).some((w) => n(x.name).split(' ').includes(w))) || null;
}

export async function terminalAction(a: any): Promise<any> {
  const target = String(a.target || '').toUpperCase();
  if (a.clear || a.hide_indicator || a.delete || a.remove) return { error: 'Prime Agent cannot clear or remove your work.' };
  if (target === 'PRO_TRADING') {
    const tfx = a.timeframe ? replayTf(a.timeframe) : null;
    if (a.timeframe && !tfx) return { error: 'That timeframe is unavailable.' };
    const indicator = String(a.indicator || '').toLowerCase();
    if (indicator && !['rsi','ema','sma','macd','bollinger'].includes(indicator)) return { error:'Unsupported indicator. Use an exact library name.' };
    if (a.level !== undefined && !(Number.isFinite(Number(a.level)) && Number(a.level)>0)) return { error:'Enter a positive price level.' };
    if ((indicator || a.level !== undefined) && !a.symbol) return {error:'Which market should I mark?'};
    if (!openPrimeTab('PRO_TRADING')) return { error: 'Premium TradingView is unavailable on this account.' };
    let shown: string | undefined;
    if (a.indicator_name) {
      await loadLibrary();
      const list = pineLib.get().scripts.map(x => ({id:x.id,name:x.name}));
      const q = String(a.indicator_name).trim().toLowerCase();
      const exact = list.find(x=>x.name.toLowerCase()===q);
      const candidates = list.filter(x=>x.name.toLowerCase().includes(q));
      const match = exact || (q && candidates.length===1 ? candidates[0] : null);
      if (!match) return {error:'No unique match in your indicator library.',available:list.map(x=>x.name).slice(0,40)};
      showIndicator(match.id);
      shown = match.name;
    }
    const symbol = String(a.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
    let result = '';
    if (indicator || a.level !== undefined) {
      const r = await applyPrimeChart(symbol, indicator || undefined, a.level === undefined ? undefined : Number(a.level));
      if (r.error) return r;
      result = r.result || '';
    } else if (symbol) openChart(symbol);
    if (tfx || a.engine) send({target:'PRO_TRADING', interval:tfx ? TV[tfx] : undefined, engine:a.engine});
    return {done: [result || 'Premium TradingView opened',shown && 'Selected ' + shown,tfx && 'Requested ' + tfx].filter(Boolean).join(' · '),symbol,shown};
  }
  if (target === 'BACKTESTING') {
    const { cmd, error } = cleanBacktestCommand(a); if (error) return { error };
    if (!openPrimeTab('BACKTESTING')) return { error: 'Backtesting is unavailable on this account.' };
    send(cmd!);
    return { done: 'Backtesting updated', applied: cmd, note: a.side ? 'The replay reloads at the chosen date first, then the paper trade is placed on the last visible candle with the stop loss and take profit distances in pips.' : 'Replay set up. Press play or ask me to place a trade.' };
  }
  if (target === 'FREEHAND') {
    const r = await drawOnPrimeCanvas(String(a.shape || '').toLowerCase(), a.text);
    return 'error' in r ? r : { done: 'Drawn on the Freehand Canvas', added: r.added };
  }
  if (target === 'MT5') {
    if (!openPrimeTab('META5_PREMIUM')) return { error: 'MT5 is unavailable on this account.' };
    return { done: 'MT5 is open', note: 'To place a real order use place_trade (it shows a ticket the user must confirm and needs the MT5 Bridge connected). I never trade without that confirmation.' };
  }
  return { error: 'Choose a target: PRO_TRADING, BACKTESTING, FREEHAND or MT5.' };
}
