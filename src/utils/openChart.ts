/** Engine pair symbol → chart symbol used by the TradingView workspace. */
export function chartSymbolFor(engineSymbol: string): string {
  const m: Record<string, string> = { BTCUSD: 'BTCUSDT', ETHUSD: 'ETHUSDT', XRPUSD: 'XRPUSDT', SOLUSD: 'SOLUSDT' };
  return m[engineSymbol] || engineSymbol;
}

/** Ask the app to open a symbol in Premium TradingView (works from any section). */
export function openChart(engineSymbol: string, interval?: '60'|'5') {
  const sym = chartSymbolFor(engineSymbol);
  try {
    sessionStorage.setItem('ppfx_pending_chart', sym);
    if (interval) sessionStorage.setItem('ppfx_pending_chart_interval', interval);
    else sessionStorage.removeItem('ppfx_pending_chart_interval');
  } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent('ppfx:open-chart', { detail: { symbol: sym, interval } }));
}
