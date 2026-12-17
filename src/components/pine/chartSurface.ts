type ChartSelection = 'pro' | 'tv';
export type ChartSurface = 'pro' | 'broker' | 'widget' | 'loading';

/** The TradingView widget cannot host the terminal's private indicators. */
export function chooseChartSurface(options: {
  selection: ChartSelection;
  supported: boolean;
  selected: number;
  restoring: boolean;
  originalWidget: boolean;
}): ChartSurface {
  const { selection, supported, selected, restoring, originalWidget } = options;
  if (!supported) return 'widget';
  if (selection === 'pro') return 'pro';
  if (originalWidget) return 'widget';
  if (selected > 0) return 'broker';
  // The embedded widget cannot expose its drawings for autosave.
  return restoring ? 'loading' : 'broker';
}
