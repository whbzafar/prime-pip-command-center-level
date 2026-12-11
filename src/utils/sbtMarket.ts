/** The broker symbols used by the H1 scanner, chart, and alert captures. */
const aliases: Record<string, string> = {
  BTCUSD: 'BTCUSDT', ETHUSD: 'ETHUSDT', SOLUSD: 'SOLUSDT', XRPUSD: 'XRPUSDT',
  BNBUSD: 'BNBUSDT', DOGEUSD: 'DOGEUSDT', ADAUSD: 'ADAUSDT',
  XCUUSD: 'COPPER', NAS100: 'US100', SP500: 'US500', SPX500: 'US500',
};
const forexCom: Record<string, string> = {
  US30: 'DJI', US100: 'NSXUSD', US500: 'SPXUSD',
  NATGAS: 'NATURALGAS', XPTUSD: 'PLATINUM', XPDUSD: 'PALLADIUM',
};
export function sbtTicker(symbol: string) {
  const ticker = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return aliases[ticker] || ticker;
}
export function sbtFeed(symbol: string) {
  const ticker = sbtTicker(symbol);
  return ticker.endsWith('USDT') ? `BINANCE:${ticker}` : `FOREXCOM:${forexCom[ticker] || ticker}`;
}
