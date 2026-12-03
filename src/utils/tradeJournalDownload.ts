import type { Trade } from '../types';

export function downloadTradeJournalEntry(trade: Trade): void {
  const blob = new Blob([JSON.stringify(trade, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeId = trade.id.replace(/[^a-z0-9_-]/gi, '_');
  link.href = url;
  link.download = `primepipfx-trade-${safeId}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
