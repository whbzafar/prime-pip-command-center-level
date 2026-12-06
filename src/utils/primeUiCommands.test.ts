import { describe, it, expect } from 'vitest';
import { cleanBacktestCommand, replayTf } from './primeUiCommands';

describe('cleanBacktestCommand', () => {
  it('maps timeframes', () => { expect(replayTf('h4')).toBe('4H'); expect(replayTf('M15')).toBe('15m'); expect(replayTf('nope')).toBeNull(); });
  it('accepts a full trade command', () => {
    const r = cleanBacktestCommand({ symbol: 'XAUUSD', timeframe: 'h1', date: '2024-03-14', side: 'buy', balance: 5000, sl_pips: 30, tp_pips: 60 });
    expect(r.error).toBeUndefined(); expect(r.cmd).toMatchObject({ target: 'BACKTESTING', timeframe: '1H', balance: 5000, slPips: 30, tpPips: 60, side: 'buy' });
  });
  it('rejects bad numbers, future dates, bad side and bad timeframe', () => {
    expect(cleanBacktestCommand({ balance: 'abc' }).error).toMatch(/numbers/);
    expect(cleanBacktestCommand({ balance: -5 }).error).toMatch(/above zero/);
    expect(cleanBacktestCommand({ risk_pct: 150 }).error).toMatch(/0 and 100/);
    expect(cleanBacktestCommand({ sl_pips: -1 }).error).toMatch(/negative/);
    expect(cleanBacktestCommand({ date: '2099-01-01' }).error).toMatch(/past/);
    expect(cleanBacktestCommand({ date: '14/03/2024' }).error).toMatch(/YYYY-MM-DD/);
    expect(cleanBacktestCommand({ side: 'hold' }).error).toMatch(/buy or sell/);
    expect(cleanBacktestCommand({ timeframe: '7m' }).error).toMatch(/not available/);
  });
});
