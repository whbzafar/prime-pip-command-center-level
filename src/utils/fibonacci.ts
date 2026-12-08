/** Fibonacci Retracement maths, kept free of any canvas code so it can be tested on its own.
 *  Same convention as TradingView: level 0 sits on the END point (second click), level 1 on the START point (first click).
 *  Levels above 1 (1.414, 1.618 ...) continue past the start point, negative levels continue past the end point. */
export interface FibLevel { value: number; color: string; visible: boolean }
export interface FibConfig {
  levels: FibLevel[];
  startPrice?: number; // price at the START point (optional; the canvas itself has no price axis)
  endPrice?: number;   // price at the END point
  extend: 'none' | 'left' | 'right' | 'both';
  reverse: boolean;    // swap which end is 0 and which is 1
  showPrice: boolean;
  showLevels: boolean;
  showTrend: boolean;
  background: boolean;
  bgOpacity: number;   // 0..1
  lineWidth: number;
}

const L = (value: number, color: string, visible = true): FibLevel => ({ value, color, visible });
export const DEFAULT_FIB_LEVELS: FibLevel[] = [
  L(0, '#787B86'), L(0.236, '#F23645'), L(0.382, '#FF9800'), L(0.5, '#4CAF50'), L(0.618, '#089981'), L(0.786, '#00BCD4'), L(1, '#787B86'),
  L(1.272, '#2962FF', false), L(1.414, '#9C27B0'), L(1.618, '#2962FF'), L(2, '#F23645'), L(2.414, '#9C27B0'), L(2.618, '#F23645', false),
  L(3, '#4CAF50'), L(3.272, '#FF9800'), L(3.618, '#9C27B0', false), L(4, '#F23645'), L(4.236, '#2962FF', false), L(4.272, '#00BCD4'), L(4.618, '#FF9800'),
];

export const defaultFibConfig = (): FibConfig => ({
  levels: DEFAULT_FIB_LEVELS.map((l) => ({ ...l })),
  extend: 'none', reverse: false, showPrice: true, showLevels: true, showTrend: true, background: true, bgOpacity: 0.08, lineWidth: 2,
});

/** Screen y of a level. y1 = start point, y2 = end point. */
export const fibLevelY = (y1: number, y2: number, level: number, reverse = false): number => {
  const [zero, one] = reverse ? [y1, y2] : [y2, y1];
  return zero + (one - zero) * level;
};

/** Price of a level, or undefined when the user has not typed both prices. */
export const fibLevelPrice = (startPrice: number | undefined, endPrice: number | undefined, level: number, reverse = false): number | undefined => {
  if (startPrice === undefined || endPrice === undefined || !Number.isFinite(startPrice) || !Number.isFinite(endPrice)) return undefined;
  const [zero, one] = reverse ? [startPrice, endPrice] : [endPrice, startPrice];
  return zero + (one - zero) * level;
};

const trimZeros = (n: number) => String(parseFloat(n.toFixed(3)));
/** "0.618 (3,721.16)" like TradingView; just "0.618" when no prices are set. */
export const fibLabel = (level: number, price: number | undefined, showLevel: boolean, showPrice: boolean): string => {
  const lv = trimZeros(level);
  const pr = price === undefined ? '' : price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (showLevel && showPrice && pr) return `${lv} (${pr})`;
  if (showPrice && pr) return pr;
  return showLevel ? lv : '';
};

/** Make a user-edited level list safe: drop non-numbers, de-duplicate, sort ascending. */
export const normalizeFibLevels = (levels: FibLevel[]): FibLevel[] => {
  const seen = new Set<string>(); const out: FibLevel[] = [];
  for (const l of levels) {
    if (!Number.isFinite(l.value)) continue;
    const k = l.value.toFixed(6); if (seen.has(k)) continue; seen.add(k);
    out.push({ value: l.value, color: l.color || '#787B86', visible: l.visible !== false });
  }
  return out.sort((a, b) => a.value - b.value);
};

/** Vertical extent of the visible levels, used for hit-testing and the bounding box. */
export const fibVerticalExtent = (y1: number, y2: number, cfg: FibConfig): { minY: number; maxY: number } => {
  const ys = cfg.levels.filter((l) => l.visible).map((l) => fibLevelY(y1, y2, l.value, cfg.reverse));
  ys.push(y1, y2);
  return { minY: Math.min(...ys), maxY: Math.max(...ys) };
};
