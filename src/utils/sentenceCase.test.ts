import { describe, expect, it } from 'vitest';
import { sentenceCase, shouts } from './sentenceCase';

describe('sentence case for labels typed in capitals', () => {
  it.each([
    ['DAILY LOSS LIMIT', 'Daily loss limit'], ['COMMAND READINESS: DEFCON 1', 'Command readiness: DEFCON 1'], ['LOT SIZE CALCULATOR', 'Lot size calculator'],
    ['PRO SBT COURSE', 'Pro SBT course'], ['CFTC COT REPORT', 'CFTC COT report'], ['OPEN PREMIUM TRADINGVIEW', 'Open premium TradingView'], ['NEW YORK SESSION', 'New York session'],
    ['PHASE 2 • RISK', 'Phase 2 • Risk'], ['P&L SUMMARY', 'P&L summary'], ['1ST TARGET', '1st target'], ['XAUUSD', 'XAUUSD'], ['SL / TP', 'SL / TP'], ['DAILY &amp; WEEKLY', 'Daily &amp; weekly'], ['M15 ENTRY', 'M15 entry'],
    ['Already normal', 'Already normal'], ['ON', 'ON'],
  ])('%s', (a, b) => { expect(sentenceCase(a)).toBe(b); });
  it('continues a sentence without a capital', () => { expect(sentenceCase(' TRADES TAKEN TODAY', false)).toBe(' trades taken today'); });
  it('leaves codes alone', () => { for (const t of ['USD', 'EUR/USD', 'BTC', 'MT5', 'GEX']) expect(shouts(t)).toBe(false); });
});
