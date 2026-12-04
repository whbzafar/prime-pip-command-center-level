export interface PrimeChartAction {
  symbol: string;
  indicator?: 'rsi' | 'ema' | 'sma' | 'macd' | 'bollinger';
  level?: number;
}

interface PendingChartAction {
  request: PrimeChartAction;
  complete: (result: string) => void;
}

let pending: PendingChartAction | undefined;

export const hasPrimeChartAction = () => Boolean(pending);

export function requestPrimeChartAction(request: PrimeChartAction): Promise<string> {
  return new Promise((resolve) => {
    const action: PendingChartAction = {
      request,
      complete(result) {
        clearTimeout(timer);
        if (pending === action) pending = undefined;
        resolve(result);
      },
    };
    const timer = window.setTimeout(() => action.complete('The chart did not confirm the request. Open Pro Chart and try again.'), 15_000);
    pending?.complete('A newer chart request replaced this one.');
    pending = action;
    window.dispatchEvent(new Event('ppfx:prime-chart-action'));
  });
}

export function takePrimeChartAction(symbol: string) {
  if (pending?.request.symbol !== symbol) return undefined;
  const action = pending;
  pending = undefined;
  return action;
}
