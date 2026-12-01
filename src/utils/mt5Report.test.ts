import { describe, it, expect } from 'vitest';
import { parseRows } from './mt5Report';

describe('MT5 report parser', () => {
  it('reads the Positions section and stops at Orders', () => {
    const rows = [
      ['Trade History Report'],
      ['Positions'],
      ['Time', 'Position', 'Symbol', 'Type', 'Volume', 'Price', 'S / L', 'T / P', 'Time', 'Price', 'Commission', 'Swap', 'Profit'],
      ['2026.11.20 11:10:05', '5012', 'XAUUSD', 'buy', '0.10', '2 650.50', '2 645.00', '2 661.50', '2026.11.20 13:02:11', '2 661.50', '0.00', '0.00', '110.00'],
      ['2026.11.21 10:00:00', '5013', 'XAUUSD', 'sell', '0.10', '2 655.00', '2 660.00', '2 645.00', '2026.11.21 10:40:00', '2 660.00', '0.00', '0.00', '-50.00'],
      ['Orders'],
      ['2026.11.22 10:00:00', '7000', 'XAUUSD', 'buy', '0.10', '2 600', '', '', '2026.11.22 10:00:00', '2 600', 'filled', ''],
    ];
    const t = parseRows(rows, 2);
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ symbol: 'XAUUSD', direction: 'long', entry: 2650.5, sl: 2645, exit: 2661.5, profit: 110 });
    expect(new Date(t[0].openTime).toISOString()).toBe('2026-11-20T09:10:05.000Z');
    expect(t[1]).toMatchObject({ direction: 'short', profit: -50 });
  });
});
