import { catalogFor } from '../components/pine/pineData';
import type { CanvasItem } from '../components/FreehandWorkspace';
import { openChart } from '../components/fundamentalAnalysis/LiveBiasStrip';
import { requestPrimeChartAction, type PrimeChartAction } from './primeChartAction';
import { normSymbol } from './marketFeed';

export function openPrimeTab(tab: string) {
  if (/^(ADMIN|EVOLUTION|PRIME_AGENT|WALLET)$/i.test(tab.trim())) return false;
  let opened = false;
  window.dispatchEvent(new CustomEvent('ppfx-open-tab', {
    detail: { tab, result: (accepted: boolean) => { opened = accepted; } },
  }));
  return opened;
}

export async function applyPrimeChart(symbol: string, indicator?: string, price?: number) {
  const instrument = catalogFor(symbol.toUpperCase()) || catalogFor(normSymbol(symbol) || '');
  if (!instrument) return { error: 'This symbol is not available in Pro Chart.' };
  const allowed = ['rsi', 'ema', 'sma', 'macd', 'bollinger'];
  if (indicator && !allowed.includes(indicator)) return { error: 'Choose RSI, EMA, SMA, MACD or Bollinger Bands.' };
  if (price !== undefined && (!Number.isFinite(price) || price <= 0)) return { error: 'Enter a positive price level.' };
  if (!openPrimeTab('PRO_TRADING')) return { error: 'Premium TradingView is unavailable on this account.' };
  const result = requestPrimeChartAction({ symbol: instrument.ticker, indicator: indicator as PrimeChartAction['indicator'], level: price });
  openChart(instrument.ticker);
  return { result: await result };
}

type CanvasAction = { items: CanvasItem[]; complete: (count: number) => void };
let pendingCanvas: CanvasAction | undefined;

export function takePrimeCanvasAction() {
  const action = pendingCanvas;
  pendingCanvas = undefined;
  return action;
}

export async function drawOnPrimeCanvas(shape: string, text?: string) {
  const tools = new Map<string, CanvasItem['tool']>([['line', 'LINE'], ['arrow', 'ARROW'], ['rectangle', 'RECTANGLE'], ['circle', 'CIRCLE'], ['text', 'TEXT']]);
  const tool = tools.get(shape);
  if (!tool) return { error: 'Choose a line, arrow, rectangle, circle or text.' };
  if (tool === 'TEXT' && !text?.trim()) return { error: 'Provide the label text to draw.' };
  if (!openPrimeTab('FREEHAND_WORKSPACE')) return { error: 'Freehand Canvas is unavailable on this account.' };
  const item: CanvasItem = { id: crypto.randomUUID(), tool, color: '#0891b2', strokeWidth: 3, x1: 75, y1: 90, x2: 235, y2: 220, text: String(text || '').slice(0, 120) };
  return new Promise<{ added: number } | { error: string }>((resolve) => {
    const timer = window.setTimeout(() => {
      if (pendingCanvas === action) pendingCanvas = undefined;
      resolve({ error: 'Freehand Canvas did not confirm the drawing. Open the workspace and try again.' });
    }, 8000);
    const action: CanvasAction = {
      items: [item],
      complete(count) {
        clearTimeout(timer);
        resolve(count > 0 ? { added: count } : { error: 'Freehand Canvas could not add the drawing.' });
      },
    };
    pendingCanvas?.complete(0);
    pendingCanvas = action;
    window.dispatchEvent(new Event('ppfx-agent-canvas-create'));
  });
}
