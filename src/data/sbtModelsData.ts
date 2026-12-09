export interface CandleData {
  id: number;
  open: number;
  high: number;
  low: number;
  close: number;
  type: 'BULLISH' | 'BEARISH';
  label?: string;
  highlight?: boolean;
}

export interface ZoneData {
  id: string;
  name: string;
  yTop: number;
  yBottom: number;
  xStart: number;
  xEnd: number;
  color: string;
  borderColor: string;
  label: string;
  type: 'DEMAND' | 'SUPPLY' | 'MB' | 'FVG' | 'IDM' | 'PD_ARRAY';
}

export interface StructureLine {
  y: number;
  xStart: number;
  xEnd: number;
  label: string;
  color: string;
  dashed?: boolean;
}

export type SbtVectorCandle = CandleData;
export type SbtVectorZone = ZoneData;

export { SBT_SOURCE_COLORS } from './sbtModelsSourceData';

export interface SbtModelVariation {
  id: string;
  name: string;
  subtitle: string;
  candles: CandleData[];
  zones: ZoneData[];
  lines: StructureLine[];
  entryArrow?: { x: number; y: number; text: string; dir: 'UP' | 'DOWN' };
  notes: string;
}

export interface SbtModel {
  id: string;
  number: number;
  name: string;
  title: string;
  subtitle: string;
  category: 'CONTINUATION' | 'REVERSAL' | 'LIQUIDITY_ENGINEERING' | 'TURTLE_SOUP';
  rules: string[];
  entryCondition: string;
  targetCondition: string;
  invalidationCondition: string;
  numberedMarkers: {
    marker: number;
    title: string;
    description: string;
  }[];
  variations: SbtModelVariation[];
}

export type SbtModelItem = SbtModel;

export const SBT_MODELS: SbtModel[] = [
  // =========================================================================
  // MODEL 1
  // =========================================================================
  {
    id: 'SBT-01',
    number: 1,
    name: 'SBT Model (1) · D&S Lvl 2',
    title: 'Lowest Bearish Order Block Retest After BOS',
    subtitle: 'Mark lowest bearish closing candle from open to lowest wick after Bullish BOS; enter buy on retest',
    category: 'CONTINUATION',
    rules: [
      '1. There must be a Bos.',
      '2. We will mark lowest bearish close at the area of 2.',
      '3. We will mark the opening of lowest bearish close, and lowest wick after that. In case of a doji candle, we will mark zone through wick to wick.',
      '4. We will wait for market to come back and test the area of 2.',
      '5. Testing candle should not close below 2, it can close inside/outside it can make a wick below, or it can either be a bullish or bearish candle.',
      '6. We will Buy at the opening of next candle, in same timeframe.',
      '7. First target will be area of 3.',
      '8. SL, Breakeven, Partials, Next targets = ???',
    ],
    entryCondition: 'Enter at the opening of the next candle, in the same timeframe, once the testing candle respects area 2 (Buy on the bullish setup, Sell on the bearish one).',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The testing candle closes beyond area 2 (below it for a buy, above it for a sell).',
    numberedMarkers: [
      { marker: 1, title: 'Break of Structure (BOS)', description: 'Bullish BOS confirmed by clear body closure above swing high.' },
      { marker: 2, title: 'Lowest Bearish Candle (Area 2)', description: 'Mark the lowest bearish candle from open to lowest wick at the pullback base.' },
      { marker: 3, title: 'Target Area (Area 3)', description: 'High of the expansion leg that established the BOS.' },
      { marker: 4, title: 'Testing Candle', description: 'Candle retracing into Area 2 that does NOT close below the zone.' },
      { marker: 5, title: 'Buy Execution', description: 'Enter Buy at the exact opening of the candle following the test.' },
    ],
    variations: [
      {
        id: '1-BULLISH',
        name: 'Bullish',
        subtitle: 'Bullish BOS followed by clean retest of lowest bearish candle',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Lowest Bearish Candle (Area 2)
          { id: 6, open: 36, close: 55, high: 58, low: 34, type: 'BULLISH' },
          { id: 7, open: 55, close: 76, high: 78, low: 54, type: 'BULLISH' }, // Breaks BOS
          { id: 8, open: 76, close: 95, high: 98, low: 75, type: 'BULLISH' }, // Peak Area 3
          { id: 9, open: 95, close: 80, high: 96, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 65, high: 82, low: 63, type: 'BEARISH' },
          { id: 11, open: 65, close: 50, high: 66, low: 48, type: 'BEARISH' },
          { id: 12, open: 50, close: 38, high: 52, low: 35, type: 'BEARISH' }, // Tests zone without closing below
          { id: 13, open: 38, close: 60, high: 63, low: 37, type: 'BULLISH', highlight: true }, // Entry Buy
        ],
        zones: [
          {
            id: 'z-m1-ob',
            name: 'Area 2 — Lowest Bearish Candle',
            yTop: 52,
            yBottom: 34,
            xStart: 4.5,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2 (Open to Lowest Wick)',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'Strict source rule: from open of candle 5 to lowest wick forms Area 2. Testing candle 12 cannot close below Area 2.',
      },
      {
        id: '1-BEARISH',
        name: 'Bearish',
        subtitle: 'Bearish BOS followed by a clean retest of area 2 (mirror of the bullish setup)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Lowest Bearish Candle (Area 2)
          { id: 6, open: 36, close: 55, high: 58, low: 34, type: 'BULLISH' },
          { id: 7, open: 55, close: 76, high: 78, low: 54, type: 'BULLISH' }, // Breaks BOS
          { id: 8, open: 76, close: 95, high: 98, low: 75, type: 'BULLISH' }, // Peak Area 3
          { id: 9, open: 95, close: 80, high: 96, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 65, high: 82, low: 63, type: 'BEARISH' },
          { id: 11, open: 65, close: 50, high: 66, low: 48, type: 'BEARISH' },
          { id: 12, open: 50, close: 38, high: 52, low: 35, type: 'BEARISH' }, // Tests zone without closing below
          { id: 13, open: 38, close: 60, high: 63, low: 37, type: 'BULLISH', highlight: true }, // Entry Buy
        ],
        zones: [
          {
            id: 'z-m1-ob',
            name: 'Area 2 — Lowest Bearish Candle',
            yTop: 52,
            yBottom: 34,
            xStart: 4.5,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2 (Open to Lowest Wick)',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'Strict source rule: from open of candle 5 to lowest wick forms Area 2. Testing candle 12 cannot close below Area 2.',
      },
    ],
  },

  // =========================================================================
  // MODEL 2
  // =========================================================================
  {
    id: 'SBT-02',
    number: 2,
    name: 'SBT Model (2) · D&S Lvl 1',
    title: 'Mitigation Block (MB) Overlapping with Demand Zone',
    subtitle: 'Demand zone created before BOS overlapping with Mitigation Block; enter on retest',
    category: 'CONTINUATION',
    rules: [
      '1. There must be a BoS.',
      '2. Market should create a bearish candle, that overlaps with MB, before doing Bos.',
      '3. We will wait for market to test the area of MITIGATION Block.',
      '4. We will Buy at the opening of very next candle.',
      '5. First target will be area of 3, and then next targets.',
      '6. SL, Breakeven, Partials close, Exit, next targets = ?',
    ],
    entryCondition: 'Enter at the opening of the very next candle after the market tests the Mitigation Block (Buy on the bullish setup, Sell on the bearish one).',
    targetCondition: 'First target will be area of 3, and then next targets.',
    invalidationCondition: 'The market does not hold the Mitigation Block: there is no valid test of the MB area, or no BoS happened.',
    numberedMarkers: [
      { marker: 1, title: 'BoS', description: 'There must be a break of structure.' },
      { marker: 2, title: 'Overlapping candle', description: 'Before the BoS, the market creates a bearish candle that overlaps with the Mitigation Block (MB).' },
      { marker: 3, title: 'Area 3', description: 'First target: the area of 3, then the next targets.' },
      { marker: 4, title: 'Test of MB', description: 'Wait for the market to come back and test the area of the Mitigation Block.' },
      { marker: 5, title: 'Execution', description: 'Buy (or Sell on the bearish setup) at the opening of the very next candle.' },
    ],
    variations: [
      {
        id: '2-BULLISH',
        name: 'Bullish',
        subtitle: 'Bullish BoS, retest of the Mitigation Block, Buy',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High 1
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 68, high: 70, low: 55, type: 'BULLISH' }, // Demand candle overlapping MB
          { id: 8, open: 68, close: 88, high: 90, low: 67, type: 'BULLISH' }, // BOS break
          { id: 9, open: 88, close: 104, high: 106, low: 86, type: 'BULLISH' }, // Area 3
          { id: 10, open: 104, close: 86, high: 105, low: 84, type: 'BEARISH' },
          { id: 11, open: 86, close: 68, high: 88, low: 67, type: 'BEARISH' }, // Retest of MB
          { id: 12, open: 68, close: 85, high: 88, low: 67, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m2-mb',
            name: 'Mitigation Block (MB) & Demand Overlap',
            yTop: 72,
            yBottom: 66,
            xStart: 2.8,
            xEnd: 12.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'MB / Demand Overlap',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 8.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 11.8, y: 68, text: 'BUY', dir: 'UP' },
        notes: 'Rule 7: Testing candle can be either bullish or bearish and close anywhere except below MB.',
      },
      {
        id: '2-BEARISH',
        name: 'Bearish',
        subtitle: 'Demand zone overlapping with MB retested for bullish continuation',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High 1
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 68, high: 70, low: 55, type: 'BULLISH' }, // Demand candle overlapping MB
          { id: 8, open: 68, close: 88, high: 90, low: 67, type: 'BULLISH' }, // BOS break
          { id: 9, open: 88, close: 104, high: 106, low: 86, type: 'BULLISH' }, // Area 3
          { id: 10, open: 104, close: 86, high: 105, low: 84, type: 'BEARISH' },
          { id: 11, open: 86, close: 68, high: 88, low: 67, type: 'BEARISH' }, // Retest of MB
          { id: 12, open: 68, close: 85, high: 88, low: 67, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m2-mb',
            name: 'Mitigation Block (MB) & Demand Overlap',
            yTop: 72,
            yBottom: 66,
            xStart: 2.8,
            xEnd: 12.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'MB / Demand Overlap',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 8.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 11.8, y: 68, text: 'BUY', dir: 'UP' },
        notes: 'Rule 7: Testing candle can be either bullish or bearish and close anywhere except below MB.',
      },
    ],
  },

  // =========================================================================
  // MODEL 3
  // =========================================================================
  {
    id: 'SBT-03',
    number: 3,
    name: 'SBT Model (3) · FVG Lvl 1',
    title: 'Fair Value Gap (FVG) Retest Model',
    subtitle: 'Price forms an impulsive BOS creating a clean FVG at the structural break level; retested for continuation',
    category: 'CONTINUATION',
    rules: [
      '1. There must be a Bos.',
      '2. Market should create a Fvg that overlaps with Mitigation Block.',
      '3. We will wait for the market to test the area of MB.',
      '4. Testing candle should not close below MB.',
      '5. It can close inside the zone, outside the zone, make a wick below, make bearish candle or Bullish candle, but it should not close below the MB.',
      '6. We will Buy at the opening of next candle.',
      '7. First target will be area of 3.',
      '8. SL, Breakeven, partials, next targets = ?',
    ],
    entryCondition: 'Enter at the opening of the next candle once the market tests the area of the MB and the testing candle does not close beyond it (Buy on the bullish setup, Sell on the bearish one).',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The testing candle closes beyond the MB (below it for a buy, above it for a sell).',
    numberedMarkers: [
      { marker: 1, title: 'BoS', description: 'There must be a break of structure.' },
      { marker: 2, title: 'FVG overlapping the MB', description: 'The market creates a Fair Value Gap that overlaps with the Mitigation Block.' },
      { marker: 3, title: 'Area 3', description: 'First target: the area of 3.' },
      { marker: 4, title: 'Test of MB', description: 'Wait for the market to test the area of the MB. The testing candle must not close below the MB.' },
      { marker: 5, title: 'Execution', description: 'Buy (or Sell on the bearish setup) at the opening of the next candle.' },
    ],
    variations: [
      {
        id: '3-BULLISH',
        name: 'Bullish',
        subtitle: 'Fair Value Gap retest at the structural break level',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 54, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 58, high: 60, low: 36, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // Candle 1 of FVG
          { id: 8, open: 78, close: 96, high: 98, low: 78, type: 'BULLISH' }, // Candle 2 (Displacement across BOS)
          { id: 9, open: 96, close: 84, high: 97, low: 82, type: 'BEARISH' }, // Candle 3 (Pullback, creates FVG)
          { id: 10, open: 84, close: 72, high: 85, low: 70, type: 'BEARISH' }, // Retest inside FVG
          { id: 11, open: 72, close: 88, high: 90, low: 71, type: 'BULLISH', highlight: true }, // Continuation
        ],
        zones: [
          {
            id: 'z-m3-fvg',
            name: 'Fair Value Gap (FVG)',
            yTop: 76,
            yBottom: 68,
            xStart: 6.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'FVG',
            type: 'FVG',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 8.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 72, text: 'BUY', dir: 'UP' },
        notes: 'Verbatim PDF Page 3: "S B T Model (3) (Rules) (1) Fair Value Gap". Price respects FVG at the BOS level.',
      },
      {
        id: '3-BEARISH',
        name: 'Bearish',
        subtitle: 'Fair Value Gap retest at the structural break level',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 54, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 58, high: 60, low: 36, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // Candle 1 of FVG
          { id: 8, open: 78, close: 96, high: 98, low: 78, type: 'BULLISH' }, // Candle 2 (Displacement across BOS)
          { id: 9, open: 96, close: 84, high: 97, low: 82, type: 'BEARISH' }, // Candle 3 (Pullback, creates FVG)
          { id: 10, open: 84, close: 72, high: 85, low: 70, type: 'BEARISH' }, // Retest inside FVG
          { id: 11, open: 72, close: 88, high: 90, low: 71, type: 'BULLISH', highlight: true }, // Continuation
        ],
        zones: [
          {
            id: 'z-m3-fvg',
            name: 'Fair Value Gap (FVG)',
            yTop: 76,
            yBottom: 68,
            xStart: 6.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'FVG',
            type: 'FVG',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 8.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 72, text: 'BUY', dir: 'UP' },
        notes: 'Verbatim PDF Page 3: "S B T Model (3) (Rules) (1) Fair Value Gap". Price respects FVG at the BOS level.',
      },
    ],
  },

  // =========================================================================
  // MODEL 4
  // =========================================================================
  {
    id: 'SBT-04',
    number: 4,
    name: 'SBT Model (4) · OB Lvl 2',
    title: 'Order Block (OB) Retest Model',
    subtitle: 'BOS, then a CISD/OB at the area of 2 that the market tests without closing below it; buy at the next open',
    category: 'CONTINUATION',
    rules: [
      '1. There must be a Bos.',
      '2. We should have a CISD/OB at the area of 2.',
      '3. Whether its a MCOB or SCOB we will mark the lowest candle, from opening price to low.',
      '4. We will wait for market to test the area of 2.',
      '5. Testing candle should not close below this area of 2.',
      '6. We will buy at the opening of next candle.',
      '7. First target will be area of 3.',
      '8. SL, Breakeven, partial close, final target = ???',
    ],
    entryCondition: 'Buy at the opening of the next candle once the market tests the area of 2 and the testing candle does not close below it.',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The testing candle closes below the area of 2.',
    numberedMarkers: [
      { marker: 1, title: 'BoS', description: 'There must be a break of structure.' },
      { marker: 2, title: 'CISD/OB at area 2', description: 'A CISD/OB at the area of 2. Single (SCOB) or multi-candle (MCOB): mark the lowest candle from its opening price to its low.' },
      { marker: 3, title: 'Area 3', description: 'First target: the area of 3.' },
      { marker: 4, title: 'Test of area 2', description: 'Wait for the market to test the area of 2. The testing candle must not close below it.' },
      { marker: 5, title: 'Buy Execution', description: 'Buy at the opening of the next candle.' },
    ],
    variations: [
      {
        id: '4-BULLISH',
        name: 'Bullish',
        subtitle: 'Bullish CISD/OB at area 2, tested without a close below it',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // OB / CISD
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 96, high: 98, low: 75, type: 'BULLISH' }, // Peak
          { id: 9, open: 96, close: 82, high: 97, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 68, high: 83, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 54, high: 69, low: 52, type: 'BEARISH' },
          { id: 12, open: 54, close: 40, high: 55, low: 36, type: 'BEARISH' }, // Tests OB
          { id: 13, open: 40, close: 62, high: 65, low: 39, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m4-ob',
            name: 'Unmitigated OB/CISD (Area 2)',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.28)',
            borderColor: 'rgba(148, 163, 184, 0.65)',
            label: 'Unmitigated OB / Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m4-fvg',
            name: 'FVG around Area 2',
            yTop: 66,
            yBottom: 56,
            xStart: 5.8,
            xEnd: 7.5,
            color: 'rgba(245, 158, 11, 0.15)',
            borderColor: 'rgba(245, 158, 11, 0.4)',
            label: 'FVG',
            type: 'FVG',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 40, text: 'BUY', dir: 'UP' },
        notes: 'Strict rule: OB/CISD must be unmitigated and market cannot close at all below Area 2.',
      },
      {
        id: '4-BEARISH',
        name: 'Bearish',
        subtitle: 'Bearish CISD/OB at area 2, tested without a close below it',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 50, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 50, close: 68, high: 70, low: 48, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // OB / CISD
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 96, high: 98, low: 75, type: 'BULLISH' }, // Peak
          { id: 9, open: 96, close: 82, high: 97, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 68, high: 83, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 54, high: 69, low: 52, type: 'BEARISH' },
          { id: 12, open: 54, close: 40, high: 55, low: 36, type: 'BEARISH' }, // Tests OB
          { id: 13, open: 40, close: 62, high: 65, low: 39, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m4-ob',
            name: 'Unmitigated OB/CISD (Area 2)',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.28)',
            borderColor: 'rgba(148, 163, 184, 0.65)',
            label: 'Unmitigated OB / Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m4-fvg',
            name: 'FVG around Area 2',
            yTop: 66,
            yBottom: 56,
            xStart: 5.8,
            xEnd: 7.5,
            color: 'rgba(245, 158, 11, 0.15)',
            borderColor: 'rgba(245, 158, 11, 0.4)',
            label: 'FVG',
            type: 'FVG',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 40, text: 'BUY', dir: 'UP' },
        notes: 'Strict rule: OB/CISD must be unmitigated and market cannot close at all below Area 2.',
      },
    ],
  },

  // =========================================================================
  // MODEL 5 (Single Candle OB vs MCOB Variations preserved)
  // =========================================================================
  {
    id: 'SBT-05',
    number: 5,
    name: 'SBT Model (5) · OB Lvl 1',
    title: 'Order Block (OB) Retest Model (Multi-Candle OB)',
    subtitle: 'An OB created before the BOS overlaps/touches the MB; the market tests the MB without closing below it; buy at the next open',
    category: 'CONTINUATION',
    rules: [
      '1. There must be a BOS.',
      '2. Market should create a OB before Bos.',
      '3. OB should overlap/touch the area of MB.',
      '4. It can either be a SCOB/MCOB.',
      '5. We will wait for the market to test the area of MB.',
      '6. Testing candle should not close below MB.',
      '7. We will buy at the opening of next candle.',
      '8. First target will be area of 3.',
    ],
    entryCondition: 'Buy at the opening of the next candle once the market tests the area of the MB and the testing candle does not close below it (Sell on the bearish setup, mirrored).',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The testing candle closes below the MB (above it for a sell).',
    numberedMarkers: [
      { marker: 1, title: 'BOS', description: 'There must be a break of structure.' },
      { marker: 2, title: 'OB before the BOS', description: 'The market creates an OB (single or multi-candle: SCOB/MCOB) before the BOS.' },
      { marker: 3, title: 'OB overlaps the MB', description: 'The OB should overlap/touch the area of the MB.' },
      { marker: 4, title: 'Test of the MB', description: 'Wait for the market to test the area of the MB. The testing candle must not close below the MB.' },
      { marker: 5, title: 'Execution', description: 'Buy (Sell on the bearish setup) at the opening of the next candle. First target: the area of 3.' },
    ],
    variations: [
      {
        id: '5-1-BULLISH',
        name: 'Bullish 1',
        subtitle: 'Bullish multi-candle OB, variation 1',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
      {
        id: '5-2-BULLISH',
        name: 'Bullish 2',
        subtitle: 'Bullish multi-candle OB, variation 2',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
      {
        id: '5-3-BULLISH',
        name: 'Bullish 3',
        subtitle: 'Bullish multi-candle OB, variation 3',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
      {
        id: '5-1-BEARISH',
        name: 'Bearish 1',
        subtitle: 'Bearish multi-candle OB, variation 1',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
      {
        id: '5-2-BEARISH',
        name: 'Bearish 2',
        subtitle: 'Bearish multi-candle OB, variation 2',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
      {
        id: '5-3-BEARISH',
        name: 'Bearish 3',
        subtitle: 'Bearish multi-candle OB, variation 3',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 54, high: 70, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 38, high: 55, low: 36, type: 'BEARISH' },
          { id: 6, open: 38, close: 56, high: 58, low: 36, type: 'BULLISH' },
          { id: 7, open: 56, close: 65, high: 68, low: 54, type: 'BULLISH' }, // Candle 1 of MCOB
          { id: 8, open: 65, close: 74, high: 76, low: 64, type: 'BULLISH' }, // Candle 2 of MCOB
          { id: 9, open: 74, close: 94, high: 96, low: 73, type: 'BULLISH' }, // BOS break
          { id: 10, open: 94, close: 108, high: 110, low: 93, type: 'BULLISH' },
          { id: 11, open: 108, close: 92, high: 109, low: 90, type: 'BEARISH' },
          { id: 12, open: 92, close: 76, high: 93, low: 74, type: 'BEARISH' }, // Retest
          { id: 13, open: 76, close: 92, high: 94, low: 75, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m5b-mcob',
            name: 'MCOB Aligned with MB',
            yTop: 76,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Un Test Mcob',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 9.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 12.8, y: 76, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 5 (Right diagram): "Un Test Mcob". Multi-candle order block aligning with MB.',
      },
    ],
  },

  // =========================================================================
  // MODEL 6
  // =========================================================================
  {
    id: 'SBT-06',
    number: 6,
    name: 'SBT Model (6)',
    title: 'Reversal Model — Unmitigated Daily/Weekly OB to H1 MSS',
    subtitle: 'Mark an unmitigated OB on weekly/daily; when the market reaches it, go to H1 and wait for a MSS in the direction of the OB',
    category: 'REVERSAL',
    rules: [
      '1. We will mark a unmitigated OB on weekly/daily timeframe.',
      '2. These OBs doesnt have to be on structural areas.',
      '3. Once the market reaches these un mitigated OBs, we will go on H1 timeframe.',
      '4. We will wait for a MSS in the direction of OB on H1.',
      '5. After the MsS we will trade on SBT models being formed on H1.',
      '6. If we see 4 consecutive candles closing below the OB zone on H1, we will ignore the OB and start following H1.',
    ],
    entryCondition: 'When the market reaches the unmitigated weekly/daily OB, go to H1, wait for a MSS in the direction of the OB, then trade on the SBT models being formed on H1.',
    targetCondition: 'Trade the SBT models formed on H1 after the MSS.',
    invalidationCondition: 'Rule 6: 4 consecutive candles closing below the OB zone on H1; ignore the OB and start following H1.',
    numberedMarkers: [
      { marker: 1, title: 'Unmitigated OB (weekly/daily)', description: 'Rules 1-2: mark an unmitigated OB on the weekly/daily timeframe; it does not have to be on a structural area.' },
      { marker: 2, title: 'Market reaches the OB', description: 'Rule 3: once the market reaches these unmitigated OBs, go to the H1 timeframe.' },
      { marker: 3, title: 'MSS on H1', description: 'Rule 4: wait for a MSS in the direction of the OB on H1.' },
      { marker: 4, title: 'SBT models on H1', description: 'Rule 5: after the MSS, trade on the SBT models being formed on H1.' },
      { marker: 5, title: 'Invalidation', description: 'Rule 6: 4 consecutive candles closing below the OB zone on H1; ignore the OB and follow H1.' },
    ],
    variations: [
      {
        id: '6-SINGLE-BULLISH',
        name: 'Single-candle OB Bullish',
        subtitle: 'Bullish single-candle order block',
        candles: [
          { id: 1, open: 15, close: 30, high: 32, low: 14, type: 'BULLISH' }, // Daily/Weekly OB origin
          { id: 2, open: 30, close: 48, high: 50, low: 28, type: 'BULLISH' },
          { id: 3, open: 48, close: 70, high: 72, low: 46, type: 'BULLISH' },
          { id: 4, open: 70, close: 92, high: 95, low: 68, type: 'BULLISH' },
          { id: 5, open: 92, close: 114, high: 116, low: 90, type: 'BULLISH' }, // HTF High
          { id: 6, open: 114, close: 98, high: 115, low: 96, type: 'BEARISH' },
          { id: 7, open: 98, close: 80, high: 99, low: 78, type: 'BEARISH' },
          { id: 8, open: 80, close: 62, high: 82, low: 60, type: 'BEARISH' },
          { id: 9, open: 62, close: 44, high: 64, low: 42, type: 'BEARISH' },
          { id: 10, open: 44, close: 28, high: 45, low: 26, type: 'BEARISH' }, // Taps Daily/Weekly OB
          { id: 11, open: 28, close: 52, high: 55, low: 27, type: 'BULLISH', highlight: true }, // H1 MSS Reversal
        ],
        zones: [
          {
            id: 'z-m6-htf',
            name: 'Daily/Weekly Unmitigated OB',
            yTop: 32,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Daily / Weekly OB',
            type: 'DEMAND',
          },
        ],
        lines: [],
        entryArrow: { x: 10.8, y: 28, text: 'H1 MSS BUY', dir: 'UP' },
        notes: 'SBT Model 6: see the chart image for this view.',
      },
      {
        id: '6-SINGLE-BEARISH',
        name: 'Single-candle OB Bearish',
        subtitle: 'Bearish single-candle order block (mirror)',
        candles: [
          { id: 1, open: 15, close: 30, high: 32, low: 14, type: 'BULLISH' }, // Daily/Weekly OB origin
          { id: 2, open: 30, close: 48, high: 50, low: 28, type: 'BULLISH' },
          { id: 3, open: 48, close: 70, high: 72, low: 46, type: 'BULLISH' },
          { id: 4, open: 70, close: 92, high: 95, low: 68, type: 'BULLISH' },
          { id: 5, open: 92, close: 114, high: 116, low: 90, type: 'BULLISH' }, // HTF High
          { id: 6, open: 114, close: 98, high: 115, low: 96, type: 'BEARISH' },
          { id: 7, open: 98, close: 80, high: 99, low: 78, type: 'BEARISH' },
          { id: 8, open: 80, close: 62, high: 82, low: 60, type: 'BEARISH' },
          { id: 9, open: 62, close: 44, high: 64, low: 42, type: 'BEARISH' },
          { id: 10, open: 44, close: 28, high: 45, low: 26, type: 'BEARISH' }, // Taps Daily/Weekly OB
          { id: 11, open: 28, close: 52, high: 55, low: 27, type: 'BULLISH', highlight: true }, // H1 MSS Reversal
        ],
        zones: [
          {
            id: 'z-m6-htf',
            name: 'Daily/Weekly Unmitigated OB',
            yTop: 32,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Daily / Weekly OB',
            type: 'DEMAND',
          },
        ],
        lines: [],
        entryArrow: { x: 10.8, y: 28, text: 'H1 MSS BUY', dir: 'UP' },
        notes: 'SBT Model 6: see the chart image for this view.',
      },
      {
        id: '6-MULTI-BULLISH',
        name: 'Multi-candle OB Bullish',
        subtitle: 'Bullish multi-candle order block',
        candles: [
          { id: 1, open: 15, close: 30, high: 32, low: 14, type: 'BULLISH' }, // Daily/Weekly OB origin
          { id: 2, open: 30, close: 48, high: 50, low: 28, type: 'BULLISH' },
          { id: 3, open: 48, close: 70, high: 72, low: 46, type: 'BULLISH' },
          { id: 4, open: 70, close: 92, high: 95, low: 68, type: 'BULLISH' },
          { id: 5, open: 92, close: 114, high: 116, low: 90, type: 'BULLISH' }, // HTF High
          { id: 6, open: 114, close: 98, high: 115, low: 96, type: 'BEARISH' },
          { id: 7, open: 98, close: 80, high: 99, low: 78, type: 'BEARISH' },
          { id: 8, open: 80, close: 62, high: 82, low: 60, type: 'BEARISH' },
          { id: 9, open: 62, close: 44, high: 64, low: 42, type: 'BEARISH' },
          { id: 10, open: 44, close: 28, high: 45, low: 26, type: 'BEARISH' }, // Taps Daily/Weekly OB
          { id: 11, open: 28, close: 52, high: 55, low: 27, type: 'BULLISH', highlight: true }, // H1 MSS Reversal
        ],
        zones: [
          {
            id: 'z-m6-htf',
            name: 'Daily/Weekly Unmitigated OB',
            yTop: 32,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Daily / Weekly OB',
            type: 'DEMAND',
          },
        ],
        lines: [],
        entryArrow: { x: 10.8, y: 28, text: 'H1 MSS BUY', dir: 'UP' },
        notes: 'SBT Model 6: see the chart image for this view.',
      },
      {
        id: '6-MULTI-BEARISH',
        name: 'Multi-candle OB Bearish',
        subtitle: 'Bearish multi-candle order block (mirror)',
        candles: [
          { id: 1, open: 15, close: 30, high: 32, low: 14, type: 'BULLISH' }, // Daily/Weekly OB origin
          { id: 2, open: 30, close: 48, high: 50, low: 28, type: 'BULLISH' },
          { id: 3, open: 48, close: 70, high: 72, low: 46, type: 'BULLISH' },
          { id: 4, open: 70, close: 92, high: 95, low: 68, type: 'BULLISH' },
          { id: 5, open: 92, close: 114, high: 116, low: 90, type: 'BULLISH' }, // HTF High
          { id: 6, open: 114, close: 98, high: 115, low: 96, type: 'BEARISH' },
          { id: 7, open: 98, close: 80, high: 99, low: 78, type: 'BEARISH' },
          { id: 8, open: 80, close: 62, high: 82, low: 60, type: 'BEARISH' },
          { id: 9, open: 62, close: 44, high: 64, low: 42, type: 'BEARISH' },
          { id: 10, open: 44, close: 28, high: 45, low: 26, type: 'BEARISH' }, // Taps Daily/Weekly OB
          { id: 11, open: 28, close: 52, high: 55, low: 27, type: 'BULLISH', highlight: true }, // H1 MSS Reversal
        ],
        zones: [
          {
            id: 'z-m6-htf',
            name: 'Daily/Weekly Unmitigated OB',
            yTop: 32,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Daily / Weekly OB',
            type: 'DEMAND',
          },
        ],
        lines: [],
        entryArrow: { x: 10.8, y: 28, text: 'H1 MSS BUY', dir: 'UP' },
        notes: 'SBT Model 6: see the chart image for this view.',
      },
    ],
  },

  // =========================================================================
  // MODEL 7 (Variations 7A & 7B preserved)
  // =========================================================================
  {
    id: 'SBT-07',
    number: 7,
    name: 'SBT Model (7) · Lvl 2',
    title: 'Engineered Liquidity (IDM-A & IDM-B) Sweep into Area 2',
    subtitle: 'Price forms support liquidity pool (IDM); sweeps through IDM into Area 2 demand without closing below',
    category: 'LIQUIDITY_ENGINEERING',
    rules: [
      '1. There must be a Bos.',
      '2. We have any of 5 conditions being applied on area of 2.',
      '3. We cant buy directly on area of 2.',
      '4. We need to see whether we have inducement produced or not.',
      '5. IDM can be formed in two ways, IDM A and IDM B.',
      '6. In IDM A, market creates at least one bullish candle below mitigation block.',
      '7. This idm can be formed either before reaching area of 2, or after reaching area of 2.',
      '8. Once idm has been created, we need to see prices going below the idm and testing the area of 2.',
      '9. We are looking for a sweep of the first inducement only (only the first IDM is considered).',
      '10. In IDM B, market creates a support which can be SND/OB/Two candle retracement, before doing BoS.',
      '11. In IDM B the idm must not overlap with mitigation block.',
      '12. If the idm candle is testing the area of 2 we cant use that as our idm.',
      '13. We must see atleast one bullish candle after the test of area 2.  only and only if we see another snd/ob (that might test area 2 or not), then we can use it as our IDM B.',
      '14. After the sweep of IDM, we will need to see a test of 2.',
      '15. Testing candle should not close below area of 2.',
      '16. We will at the opening of next candle.',
      '17. First target will be area of 3.',
    ],
    entryCondition: 'After the sweep of the IDM, wait for a test of the area of 2 and enter at the opening of the next candle (Buy on the bullish setup, Sell on the bearish one). The testing candle must not close below area 2.',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The testing candle closes below the area of 2 (above it for a sell).',
    numberedMarkers: [
      { marker: 1, title: 'Break of Structure (BOS)', description: 'Bullish BOS established.' },
      { marker: 2, title: 'Retrace to Area 2', description: 'Price retraces near Area 2 and rises higher.' },
      { marker: 3, title: 'Engineered Liquidity (IDM)', description: 'Creates a support area where retail liquidity is engineered.' },
      { marker: 4, title: 'Sweep through IDM', description: 'Prices break or wick through IDM to test Area 2.' },
      { marker: 5, title: 'Execution & Target', description: 'Enter Buy on next candle targeting Area 3.' },
    ],
    variations: [
      {
        id: '7-A-BULLISH',
        name: '7A Bullish',
        subtitle: 'Bullish IDM A setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-BEARISH',
        name: '7A Bearish',
        subtitle: 'Bearish IDM A setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-WRONG-BULLISH',
        name: 'Wrong 7A Bullish',
        subtitle: 'INVALID 7A example (bullish): do not trade this',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-WRONG-BEARISH',
        name: 'Wrong 7A Bearish',
        subtitle: 'INVALID 7A example (bearish, mirror): do not trade this',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-R1-BULLISH',
        name: 'Right 7A (1) Bullish',
        subtitle: 'Valid IDM A setup, right example 1 (bullish)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-R1-BEARISH',
        name: 'Right 7A (1) Bearish',
        subtitle: 'Valid IDM A setup, right example 1 (bearish, mirror)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-R2-BULLISH',
        name: 'Right 7A (2) Bullish',
        subtitle: 'Valid IDM A setup, right example 2 (bullish)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-A-R2-BEARISH',
        name: 'Right 7A (2) Bearish',
        subtitle: 'Valid IDM A setup, right example 2 (bearish, mirror)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' }, // Area 2 base
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS
          { id: 8, open: 76, close: 94, high: 96, low: 75, type: 'BULLISH' }, // Area 3
          { id: 9, open: 94, close: 78, high: 95, low: 76, type: 'BEARISH' },
          { id: 10, open: 78, close: 55, high: 80, low: 54, type: 'BEARISH' }, // Retrace toward 2
          { id: 11, open: 55, close: 64, high: 66, low: 54, type: 'BULLISH' }, // Creates IDM-A support
          { id: 12, open: 64, close: 55, high: 65, low: 54, type: 'BEARISH' }, // Equal low 1
          { id: 13, open: 55, close: 63, high: 65, low: 54, type: 'BULLISH' }, // Equal low 2
          { id: 14, open: 63, close: 38, high: 64, low: 35, type: 'BEARISH' }, // Sweeps IDM-A into Area 2!
          { id: 15, open: 38, close: 62, high: 65, low: 37, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7a-area2',
            name: 'Area 2 Demand Zone',
            yTop: 52,
            yBottom: 34,
            xStart: 4.8,
            xEnd: 15.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'Area 2',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 54, xStart: 10.5, xEnd: 13.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 14.8, y: 38, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 7: IDM-A represents support area with engineered liquidity. Sweep into Area 2 triggers buy.',
      },
      {
        id: '7-B-BULLISH',
        name: '7B Bullish',
        subtitle: 'Bullish IDM B setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 48, high: 70, low: 46, type: 'BEARISH' }, // Retrace
          { id: 5, open: 48, close: 40, high: 49, low: 38, type: 'BEARISH' }, // OB / SnD / Two Candle
          { id: 6, open: 40, close: 58, high: 60, low: 39, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS
          { id: 8, open: 78, close: 96, high: 98, low: 77, type: 'BULLISH' }, // Area 3
          { id: 9, open: 96, close: 76, high: 97, low: 74, type: 'BEARISH' },
          { id: 10, open: 76, close: 62, high: 77, low: 60, type: 'BEARISH' }, // IDM-B support
          { id: 11, open: 62, close: 72, high: 74, low: 61, type: 'BULLISH' },
          { id: 12, open: 72, close: 42, high: 73, low: 39, type: 'BEARISH' }, // Sweeps IDM-B into OB/SnD
          { id: 13, open: 42, close: 66, high: 68, low: 41, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7b-obsnd',
            name: 'OB / SnD / Two Candle Zone',
            yTop: 48,
            yBottom: 38,
            xStart: 4.5,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'OB/SnD/Two Candle',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 60, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 42, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 8: IDM-B sits above OB/SnD/Two Candle. Sweep through IDM-B into the zone triggers buy.',
      },
      {
        id: '7-B-BEARISH',
        name: '7B Bearish',
        subtitle: 'Bearish IDM B setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 48, high: 70, low: 46, type: 'BEARISH' }, // Retrace
          { id: 5, open: 48, close: 40, high: 49, low: 38, type: 'BEARISH' }, // OB / SnD / Two Candle
          { id: 6, open: 40, close: 58, high: 60, low: 39, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS
          { id: 8, open: 78, close: 96, high: 98, low: 77, type: 'BULLISH' }, // Area 3
          { id: 9, open: 96, close: 76, high: 97, low: 74, type: 'BEARISH' },
          { id: 10, open: 76, close: 62, high: 77, low: 60, type: 'BEARISH' }, // IDM-B support
          { id: 11, open: 62, close: 72, high: 74, low: 61, type: 'BULLISH' },
          { id: 12, open: 72, close: 42, high: 73, low: 39, type: 'BEARISH' }, // Sweeps IDM-B into OB/SnD
          { id: 13, open: 42, close: 66, high: 68, low: 41, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7b-obsnd',
            name: 'OB / SnD / Two Candle Zone',
            yTop: 48,
            yBottom: 38,
            xStart: 4.5,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'OB/SnD/Two Candle',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 60, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 42, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 8: IDM-B sits above OB/SnD/Two Candle. Sweep through IDM-B into the zone triggers buy.',
      },
      {
        id: '7-B-VAR2',
        name: '7B Variation 2',
        subtitle: 'Valid IDM B setup, variation 2',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 48, high: 70, low: 46, type: 'BEARISH' }, // Retrace
          { id: 5, open: 48, close: 40, high: 49, low: 38, type: 'BEARISH' }, // OB / SnD / Two Candle
          { id: 6, open: 40, close: 58, high: 60, low: 39, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS
          { id: 8, open: 78, close: 96, high: 98, low: 77, type: 'BULLISH' }, // Area 3
          { id: 9, open: 96, close: 76, high: 97, low: 74, type: 'BEARISH' },
          { id: 10, open: 76, close: 62, high: 77, low: 60, type: 'BEARISH' }, // IDM-B support
          { id: 11, open: 62, close: 72, high: 74, low: 61, type: 'BULLISH' },
          { id: 12, open: 72, close: 42, high: 73, low: 39, type: 'BEARISH' }, // Sweeps IDM-B into OB/SnD
          { id: 13, open: 42, close: 66, high: 68, low: 41, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7b-obsnd',
            name: 'OB / SnD / Two Candle Zone',
            yTop: 48,
            yBottom: 38,
            xStart: 4.5,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'OB/SnD/Two Candle',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 60, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 42, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 8: IDM-B sits above OB/SnD/Two Candle. Sweep through IDM-B into the zone triggers buy.',
      },
      {
        id: '7-B-WRONG',
        name: 'Wrong 7B',
        subtitle: 'INVALID 7B example: do not trade this',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 48, high: 70, low: 46, type: 'BEARISH' }, // Retrace
          { id: 5, open: 48, close: 40, high: 49, low: 38, type: 'BEARISH' }, // OB / SnD / Two Candle
          { id: 6, open: 40, close: 58, high: 60, low: 39, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS
          { id: 8, open: 78, close: 96, high: 98, low: 77, type: 'BULLISH' }, // Area 3
          { id: 9, open: 96, close: 76, high: 97, low: 74, type: 'BEARISH' },
          { id: 10, open: 76, close: 62, high: 77, low: 60, type: 'BEARISH' }, // IDM-B support
          { id: 11, open: 62, close: 72, high: 74, low: 61, type: 'BULLISH' },
          { id: 12, open: 72, close: 42, high: 73, low: 39, type: 'BEARISH' }, // Sweeps IDM-B into OB/SnD
          { id: 13, open: 42, close: 66, high: 68, low: 41, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m7b-obsnd',
            name: 'OB / SnD / Two Candle Zone',
            yTop: 48,
            yBottom: 38,
            xStart: 4.5,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'OB/SnD/Two Candle',
            type: 'DEMAND',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 60, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 42, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 8: IDM-B sits above OB/SnD/Two Candle. Sweep through IDM-B into the zone triggers buy.',
      },
    ],
  },

  // =========================================================================
  // MODEL 8 (Variations 8A & 8B preserved)
  // =========================================================================
  {
    id: 'SBT-08',
    number: 8,
    name: 'SBT Model (8) · Lvl 1',
    title: 'Inducement (IDM-A & IDM-B) Sweep Direct to BOS Mitigation',
    subtitle: 'Engineered inducement swept directly down into the previous BOS level acting as support',
    category: 'LIQUIDITY_ENGINEERING',
    rules: [
      '1. Market creates a Bullish BOS.',
      '2. Inducement (IDM-A / IDM-B) is engineered above the BOS level.',
      '3. Price breaks or wicks through the inducement directly into the BOS level.',
      '4. Testing candle respects the BOS level and does not close below it.',
      '5. Enter Buy at opening of next candle, targeting the recent highs.',
    ],
    entryCondition: 'Enter Buy at opening of next candle once IDM is swept and testing candle respects the BOS mitigation line.',
    targetCondition: 'Target recent swing highs.',
    invalidationCondition: 'Testing candle closes below the BOS line.',
    numberedMarkers: [
      { marker: 1, title: 'Break of Structure (BOS)', description: 'Bullish BOS line established at previous high.' },
      { marker: 2, title: 'Engineered Liquidity', description: 'IDM-A (pool of candles) or IDM-B (two-candle pause) forms above BOS.' },
      { marker: 3, title: 'Direct Sweep to BOS', description: 'Price sweeps through IDM straight into the BOS level.' },
      { marker: 4, title: 'Buy Execution', description: 'Enter Buy at opening of candle following the test.' },
    ],
    variations: [
      {
        id: '8-A-BULLISH',
        name: '8A Bullish',
        subtitle: 'Bullish IDM-A setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 96, high: 98, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 76, high: 82, low: 74, type: 'BEARISH' }, // IDM-A
          { id: 11, open: 76, close: 80, high: 82, low: 74, type: 'BULLISH' }, // IDM-A
          { id: 12, open: 80, close: 76, high: 82, low: 74, type: 'BEARISH' }, // IDM-A
          { id: 13, open: 76, close: 70, high: 78, low: 68, type: 'BEARISH' }, // Sweeps IDM-A to BOS
          { id: 14, open: 70, close: 88, high: 90, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8a-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 74, xStart: 9.8, xEnd: 12.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 13.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Left): Model 8A. IDM-A swept straight into the BOS level.',
      },
      {
        id: '8-A-BEARISH',
        name: '8A Bearish',
        subtitle: 'Bearish IDM-A setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' }, // Swing High
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 96, high: 98, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 76, high: 82, low: 74, type: 'BEARISH' }, // IDM-A
          { id: 11, open: 76, close: 80, high: 82, low: 74, type: 'BULLISH' }, // IDM-A
          { id: 12, open: 80, close: 76, high: 82, low: 74, type: 'BEARISH' }, // IDM-A
          { id: 13, open: 76, close: 70, high: 78, low: 68, type: 'BEARISH' }, // Sweeps IDM-A to BOS
          { id: 14, open: 70, close: 88, high: 90, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8a-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 74, xStart: 9.8, xEnd: 12.5, label: 'IDM-A', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 13.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Left): Model 8A. IDM-A swept straight into the BOS level.',
      },
      {
        id: '8-B-BULLISH',
        name: '8B Bullish',
        subtitle: 'Bullish IDM-B setup: FVG, SnD, OB',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 98, high: 100, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 98, close: 82, high: 99, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 78, high: 84, low: 76, type: 'BEARISH' }, // IDM-B
          { id: 11, open: 78, close: 84, high: 86, low: 77, type: 'BULLISH' }, // IDM-B
          { id: 12, open: 84, close: 70, high: 85, low: 68, type: 'BEARISH' }, // Sweeps IDM-B to BOS
          { id: 13, open: 70, close: 90, high: 92, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8b-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 77, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Right): Model 8B. IDM-B swept straight into the BOS level.',
      },
      {
        id: '8-B-BEARISH',
        name: '8B Bearish',
        subtitle: 'Bearish IDM-B setup: FVG, SnD, OB',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 98, high: 100, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 98, close: 82, high: 99, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 78, high: 84, low: 76, type: 'BEARISH' }, // IDM-B
          { id: 11, open: 78, close: 84, high: 86, low: 77, type: 'BULLISH' }, // IDM-B
          { id: 12, open: 84, close: 70, high: 85, low: 68, type: 'BEARISH' }, // Sweeps IDM-B to BOS
          { id: 13, open: 70, close: 90, high: 92, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8b-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 77, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Right): Model 8B. IDM-B swept straight into the BOS level.',
      },
      {
        id: '8-B-FVG-BULLISH',
        name: '8B FVG Bullish',
        subtitle: 'Bullish 8B FVG setup',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 98, high: 100, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 98, close: 82, high: 99, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 78, high: 84, low: 76, type: 'BEARISH' }, // IDM-B
          { id: 11, open: 78, close: 84, high: 86, low: 77, type: 'BULLISH' }, // IDM-B
          { id: 12, open: 84, close: 70, high: 85, low: 68, type: 'BEARISH' }, // Sweeps IDM-B to BOS
          { id: 13, open: 70, close: 90, high: 92, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8b-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 77, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Right): Model 8B. IDM-B swept straight into the BOS level.',
      },
      {
        id: '8-B-FVG-BEARISH',
        name: '8B FVG Bearish',
        subtitle: 'Bearish 8B FVG setup (mirror of 8B FVG Bullish)',
        candles: [
          { id: 1, open: 20, close: 35, high: 38, low: 18, type: 'BULLISH' },
          { id: 2, open: 35, close: 52, high: 54, low: 34, type: 'BULLISH' },
          { id: 3, open: 52, close: 68, high: 70, low: 50, type: 'BULLISH' },
          { id: 4, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 36, high: 53, low: 34, type: 'BEARISH' },
          { id: 6, open: 36, close: 56, high: 58, low: 35, type: 'BULLISH' },
          { id: 7, open: 56, close: 76, high: 78, low: 55, type: 'BULLISH' }, // BOS break
          { id: 8, open: 76, close: 98, high: 100, low: 75, type: 'BULLISH' }, // High
          { id: 9, open: 98, close: 82, high: 99, low: 80, type: 'BEARISH' },
          { id: 10, open: 82, close: 78, high: 84, low: 76, type: 'BEARISH' }, // IDM-B
          { id: 11, open: 78, close: 84, high: 86, low: 77, type: 'BULLISH' }, // IDM-B
          { id: 12, open: 84, close: 70, high: 85, low: 68, type: 'BEARISH' }, // Sweeps IDM-B to BOS
          { id: 13, open: 70, close: 90, high: 92, low: 69, type: 'BULLISH', highlight: true }, // Buy
        ],
        zones: [
          {
            id: 'z-m8b-bos',
            name: 'BOS Mitigation Level',
            yTop: 72,
            yBottom: 68,
            xStart: 2.8,
            xEnd: 13.5,
            color: 'rgba(148, 163, 184, 0.3)',
            borderColor: 'rgba(148, 163, 184, 0.7)',
            label: 'BOS Retest Area',
            type: 'MB',
          },
        ],
        lines: [
          { y: 70, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
          { y: 77, xStart: 9.8, xEnd: 11.5, label: 'IDM-B', color: '#000000', dashed: true },
        ],
        entryArrow: { x: 12.8, y: 70, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 9 (Right): Model 8B. IDM-B swept straight into the BOS level.',
      },
    ],
  },

  // =========================================================================
  // MODEL 9 (Single Wick vs Two-Candle Turtle Soup Variations preserved)
  // =========================================================================
  {
    id: 'SBT-09',
    number: 9,
    name: 'SBT Model (9) · Lvl 2',
    title: 'No-Inducement Sweep (Turtle Soup) Model',
    subtitle: 'No inducement at area 2; wait for the sweep below area 2 into the next unmitigated SND/OB/FVG',
    category: 'TURTLE_SOUP',
    rules: [
      '1. There must be a Bos.',
      '2. We have observed one of 5 conditions on area of 2.',
      '3. There is no idm present.',
      '4. When the market reach area of 2, we will wait for market to sweep below area of 2, till the next available unmitigated SND/OB/FVG.',
      '5. Once we have a wick till next pd array, we will wait for the candle to close.',
      '6. Sweeping candle should not close below area of 2.',
      '7. If it does close below 2, we will wait for next candle to close back above the LS.',
      '8. We will buy at the opening of next candle.',
      '9. First target will be area of 3.',
    ],
    entryCondition: 'Buy at the opening of the next candle once the sweeping candle has closed without closing below area 2 (or, if it did, once the next candle closes back above the LS).',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The sweeping candle closes below area 2 and the next candle does not close back above the LS.',
    numberedMarkers: [
      { marker: 1, title: 'No Inducement', description: 'Rule 3: there is no idm present.' },
      { marker: 2, title: 'Sweep below area 2', description: 'Rule 4: when the market reaches area 2, wait for it to sweep below area 2, till the next available unmitigated SND/OB/FVG.' },
      { marker: 3, title: 'Unmitigated PD array', description: 'The next available unmitigated SND/OB/FVG that the sweep reaches.' },
      { marker: 4, title: 'Wick, then candle close', description: 'Rules 5-6: once we have a wick till the next PD array, wait for the candle to close; the sweeping candle should not close below area 2.' },
      { marker: 5, title: 'Close back above the LS', description: 'Rules 7-8: if it closes below 2, wait for the next candle to close back above the LS, then buy at the opening of the next candle.' },
    ],
    variations: [
      {
        id: '9-1-BULLISH',
        name: 'Bullish 1',
        subtitle: 'Bullish variation 1',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // Origin PD array
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 54, high: 68, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 44, high: 55, low: 42, type: 'BEARISH' }, // Area 2
          { id: 6, open: 44, close: 62, high: 64, low: 43, type: 'BULLISH' },
          { id: 7, open: 62, close: 82, high: 84, low: 60, type: 'BULLISH' }, // BOS break
          { id: 8, open: 82, close: 100, high: 102, low: 80, type: 'BULLISH' }, // High
          { id: 9, open: 100, close: 84, high: 101, low: 82, type: 'BEARISH' },
          { id: 10, open: 84, close: 68, high: 85, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 12, open: 52, close: 56, high: 58, low: 50, type: 'BULLISH' }, // In Area 2, NO BUY
          { id: 13, open: 56, close: 46, high: 57, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array!
          { id: 14, open: 46, close: 68, high: 70, low: 45, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m9a-area2',
            name: 'Area 2 (Do Not Buy Without Inducement)',
            yTop: 54,
            yBottom: 44,
            xStart: 4.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m9a-pd',
            name: 'PD Array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 13.8, y: 46, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 10: Rule 5. In case of turtle with wick, enter on opening of next candle.',
      },
      {
        id: '9-2-BULLISH',
        name: 'Bullish 2',
        subtitle: 'Bullish variation 2',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // Origin PD array
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' },
          { id: 4, open: 66, close: 54, high: 68, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 44, high: 55, low: 42, type: 'BEARISH' }, // Area 2
          { id: 6, open: 44, close: 62, high: 64, low: 43, type: 'BULLISH' },
          { id: 7, open: 62, close: 82, high: 84, low: 60, type: 'BULLISH' }, // BOS break
          { id: 8, open: 82, close: 100, high: 102, low: 80, type: 'BULLISH' },
          { id: 9, open: 100, close: 84, high: 101, low: 82, type: 'BEARISH' },
          { id: 10, open: 84, close: 68, high: 85, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 12, open: 52, close: 56, high: 58, low: 50, type: 'BULLISH' },
          { id: 13, open: 56, close: 26, high: 57, low: 24, type: 'BEARISH' }, // Candle 1 closes down into PD array
          { id: 14, open: 26, close: 58, high: 60, low: 25, type: 'BULLISH', highlight: true }, // Candle 2 closes back above Area 2!
        ],
        zones: [
          {
            id: 'z-m9b-area2',
            name: 'Area 2',
            yTop: 54,
            yBottom: 44,
            xStart: 4.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m9b-pd',
            name: 'PD Array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 13.8, y: 58, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 11: Rule 6. Two-candle turtle soup: wait for 2nd candle to close back above Area 2.',
      },
      {
        id: '9-1-BEARISH',
        name: 'Bearish 1',
        subtitle: 'Bearish variation 1',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // Origin PD array
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 54, high: 68, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 44, high: 55, low: 42, type: 'BEARISH' }, // Area 2
          { id: 6, open: 44, close: 62, high: 64, low: 43, type: 'BULLISH' },
          { id: 7, open: 62, close: 82, high: 84, low: 60, type: 'BULLISH' }, // BOS break
          { id: 8, open: 82, close: 100, high: 102, low: 80, type: 'BULLISH' }, // High
          { id: 9, open: 100, close: 84, high: 101, low: 82, type: 'BEARISH' },
          { id: 10, open: 84, close: 68, high: 85, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 12, open: 52, close: 56, high: 58, low: 50, type: 'BULLISH' }, // In Area 2, NO BUY
          { id: 13, open: 56, close: 46, high: 57, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array!
          { id: 14, open: 46, close: 68, high: 70, low: 45, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m9a-area2',
            name: 'Area 2 (Do Not Buy Without Inducement)',
            yTop: 54,
            yBottom: 44,
            xStart: 4.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m9a-pd',
            name: 'PD Array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 13.8, y: 46, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 10: Rule 5. In case of turtle with wick, enter on opening of next candle.',
      },
      {
        id: '9-2-BEARISH',
        name: 'Bearish 2',
        subtitle: 'Bearish variation 2',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // Origin PD array
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' },
          { id: 4, open: 66, close: 54, high: 68, low: 52, type: 'BEARISH' },
          { id: 5, open: 54, close: 44, high: 55, low: 42, type: 'BEARISH' }, // Area 2
          { id: 6, open: 44, close: 62, high: 64, low: 43, type: 'BULLISH' },
          { id: 7, open: 62, close: 82, high: 84, low: 60, type: 'BULLISH' }, // BOS break
          { id: 8, open: 82, close: 100, high: 102, low: 80, type: 'BULLISH' },
          { id: 9, open: 100, close: 84, high: 101, low: 82, type: 'BEARISH' },
          { id: 10, open: 84, close: 68, high: 85, low: 66, type: 'BEARISH' },
          { id: 11, open: 68, close: 52, high: 70, low: 50, type: 'BEARISH' },
          { id: 12, open: 52, close: 56, high: 58, low: 50, type: 'BULLISH' },
          { id: 13, open: 56, close: 26, high: 57, low: 24, type: 'BEARISH' }, // Candle 1 closes down into PD array
          { id: 14, open: 26, close: 58, high: 60, low: 25, type: 'BULLISH', highlight: true }, // Candle 2 closes back above Area 2!
        ],
        zones: [
          {
            id: 'z-m9b-area2',
            name: 'Area 2',
            yTop: 54,
            yBottom: 44,
            xStart: 4.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Area 2',
            type: 'DEMAND',
          },
          {
            id: 'z-m9b-pd',
            name: 'PD Array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 14.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 13.8, y: 58, text: 'BUY', dir: 'UP' },
        notes: 'PDF Page 11: Rule 6. Two-candle turtle soup: wait for 2nd candle to close back above Area 2.',
      },
    ],
  },

  // =========================================================================
  // MODEL 10 (Single Wick vs Two Candle Close Back Variations preserved)
  // =========================================================================
  {
    id: 'SBT-10',
    number: 10,
    name: 'SBT Model (10) · Lvl 1',
    title: 'No-Inducement Sweep below MB (Model 10A & 10B)',
    subtitle: 'No inducement at area MB; wait for the sweep below MB into the next unmitigated PD array (FVG/OB/SND)',
    category: 'TURTLE_SOUP',
    rules: [
      '1. There must be a Bos.',
      '2. We have a condition on area of MB.',
      '3. We dont have any idm.',
      '4. When the market reaches area of MB, we will wait for market to sweep below MB, till the next unmitigated PD Array( FVG,OB,SND).',
      '5. The sweeping candle should not close below MB, if it does close below MB, we will wait for the market to close back above MB.',
      '6. We will buy at the opening of next candle.',
      '7. First target will be area of 3.',
    ],
    entryCondition: 'Buy at the opening of the next candle once the sweeping candle has closed without closing below MB (or, if it did, once the market closes back above MB).',
    targetCondition: 'First target will be area of 3.',
    invalidationCondition: 'The sweeping candle closes below MB and the market does not close back above MB.',
    numberedMarkers: [
      { marker: 1, title: 'Break of Structure (BOS)', description: 'Rule 1: there must be a Bos.' },
      { marker: 2, title: 'Condition on area of MB', description: 'Rule 2: we have a condition on area of MB.' },
      { marker: 3, title: 'No inducement', description: 'Rule 3: we dont have any idm.' },
      { marker: 4, title: 'Sweep below MB', description: 'Rule 4: when the market reaches MB, wait for the sweep below MB, till the next unmitigated PD array (FVG, OB, SND).' },
      { marker: 5, title: 'Close back above MB', description: 'Rules 5-6: the sweeping candle should not close below MB; if it does, wait for the market to close back above MB, then buy at the opening of the next candle.' },
    ],
    variations: [
      {
        id: '10-A-BULLISH',
        name: '10A Bullish',
        subtitle: 'Bullish setup (10A)',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
      {
        id: '10-A-BEARISH',
        name: '10A Bearish',
        subtitle: 'Bearish setup (10A), mirror of 10A Bullish',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
      {
        id: '10-B-BULLISH',
        name: '10B Bullish',
        subtitle: 'Bullish setup (10B)',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
      {
        id: '10-B-BEARISH',
        name: '10B Bearish',
        subtitle: 'Bearish setup (10B), mirror of 10B Bullish',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
      {
        id: '10-B2-BULLISH',
        name: '10B Variation Bullish',
        subtitle: 'Bullish 10B variation, mirror of the bearish drawing',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
      {
        id: '10-B2-BEARISH',
        name: '10B Variation Bearish',
        subtitle: 'Bearish 10B variation',
        candles: [
          { id: 1, open: 15, close: 28, high: 30, low: 14, type: 'BULLISH' }, // PD array origin
          { id: 2, open: 28, close: 46, high: 48, low: 26, type: 'BULLISH' },
          { id: 3, open: 46, close: 66, high: 68, low: 44, type: 'BULLISH' }, // Swing High
          { id: 4, open: 66, close: 52, high: 68, low: 50, type: 'BEARISH' },
          { id: 5, open: 52, close: 38, high: 53, low: 36, type: 'BEARISH' }, // Area 1
          { id: 6, open: 38, close: 58, high: 60, low: 37, type: 'BULLISH' },
          { id: 7, open: 58, close: 78, high: 80, low: 57, type: 'BULLISH' }, // BOS break
          { id: 8, open: 78, close: 96, high: 98, low: 76, type: 'BULLISH' }, // High
          { id: 9, open: 96, close: 80, high: 97, low: 78, type: 'BEARISH' },
          { id: 10, open: 80, close: 54, high: 82, low: 22, type: 'BEARISH' }, // WICK sweeps to PD array, body closes back above Area 1!
          { id: 11, open: 54, close: 74, high: 76, low: 53, type: 'BULLISH', highlight: true }, // Buy Entry
        ],
        zones: [
          {
            id: 'z-m10a-area1',
            name: 'Structure Area (1)',
            yTop: 52,
            yBottom: 48,
            xStart: 4.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.25)',
            borderColor: 'rgba(148, 163, 184, 0.6)',
            label: 'Close Back area (1)',
            type: 'DEMAND',
          },
          {
            id: 'z-m10a-pd',
            name: 'PD array Unmitigated OB/SnD/FVG',
            yTop: 30,
            yBottom: 14,
            xStart: 0.8,
            xEnd: 11.5,
            color: 'rgba(148, 163, 184, 0.35)',
            borderColor: 'rgba(148, 163, 184, 0.75)',
            label: 'PD array Unmitigated OB/SnD/FVG',
            type: 'PD_ARRAY',
          },
        ],
        lines: [
          { y: 68, xStart: 2.8, xEnd: 7.5, label: 'Bos', color: '#000000' },
        ],
        entryArrow: { x: 10.8, y: 54, text: 'BUY', dir: 'UP' },
        notes: 'SBT Model 10: see the chart image for this view.',
      },
    ],
  },
  // =========================================================================
  // MODEL 11 - Deeper Model (images only; rules from SBT_RULES)
  // =========================================================================
  {
    id: 'SBT-11',
    number: 11,
    name: 'SBT Model (11) · Deeper Model',
    title: 'Deeper Model (Level 1 / Level 2, 8A and 8B)',
    subtitle: 'Deeper Model: model at Level 1 needs an 8A; with only a condition 8A or 8B; overlapping Level 1 / Level 2 can use the Level 1 IDM. Bullish and bearish views.',
    category: 'LIQUIDITY_ENGINEERING',
    rules: ['1. If a model is formed at Level 1 (for example SBT 3), then based on the market trade setup an 8B formation is NOT the one we want; we specifically need an 8A formation.', '2. If a model is not formed at Level 1 but the condition is met, either an 8B or an 8A formation is acceptable.', '3. In that case we can also take the inducement (IDM).', '4. If Level 1 and Level 2 overlap in the market, the inducement (IDM) of Level 1 can serve as a valid trade setup at Level 2.'],
    entryCondition: 'Trade the 8A formation (or the 8B formation when only a condition is met); the IDM can also be taken.',
    targetCondition: 'See the rules of the models used (8A / 8B).',
    invalidationCondition: 'A model formed at Level 1 followed by an 8B formation only: we need the 8A.',
    numberedMarkers: [
      { marker: 1, title: 'Model formed at Level 1', description: 'Rule 1: if a model is formed at Level 1 (for example SBT 3), the 8B formation is not wanted; we need the 8A formation.' },
      { marker: 2, title: 'Condition met, no model at Level 1', description: 'Rule 2: either an 8B or an 8A formation is acceptable.' },
      { marker: 3, title: 'Inducement', description: 'Rule 3: we can also take the inducement (IDM).' },
      { marker: 4, title: 'Level 1 and Level 2 overlap', description: 'Rule 4: the IDM of Level 1 can serve as a valid trade setup at Level 2.' },
    ],
    variations: [
      { id: '11-A-BULLISH', name: '11A Bullish', subtitle: 'Model formed at Level 1: we need 8A, not 8B (bullish)', candles: [], zones: [], lines: [], notes: 'Model formed at Level 1: we need 8A, not 8B (bullish)' },
      { id: '11-A-BEARISH', name: '11A Bearish', subtitle: 'Model formed at Level 1: we need 8A, not 8B (bearish), mirror of the bullish drawing', candles: [], zones: [], lines: [], notes: 'Model formed at Level 1: we need 8A, not 8B (bearish), mirror of the bullish drawing' },
      { id: '11-B-BULLISH', name: '11B Bullish', subtitle: 'Condition met, no model at Level 1: 8A or 8B (bullish)', candles: [], zones: [], lines: [], notes: 'Condition met, no model at Level 1: 8A or 8B (bullish)' },
      { id: '11-B-BEARISH', name: '11B Bearish', subtitle: 'Condition met, no model at Level 1: 8A or 8B (bearish), mirror of the bullish drawing', candles: [], zones: [], lines: [], notes: 'Condition met, no model at Level 1: 8A or 8B (bearish), mirror of the bullish drawing' },
      { id: '11-C-BULLISH', name: '11C Bullish', subtitle: 'Level 1 and Level 2 overlap: the Level 1 IDM is a valid setup at Level 2 (bullish)', candles: [], zones: [], lines: [], notes: 'Level 1 and Level 2 overlap: the Level 1 IDM is a valid setup at Level 2 (bullish)' },
      { id: '11-C-BEARISH', name: '11C Bearish', subtitle: 'Level 1 and Level 2 overlap: the Level 1 IDM is a valid setup at Level 2 (bearish), mirror of the bullish drawing', candles: [], zones: [], lines: [], notes: 'Level 1 and Level 2 overlap: the Level 1 IDM is a valid setup at Level 2 (bearish), mirror of the bullish drawing' },
      { id: '11-C2-BULLISH', name: '11C Variation Bullish', subtitle: 'Level 1 / Level 2 overlap, second example (bullish)', candles: [], zones: [], lines: [], notes: 'Level 1 / Level 2 overlap, second example (bullish)' },
      { id: '11-C2-BEARISH', name: '11C Variation Bearish', subtitle: 'Level 1 / Level 2 overlap, second example (bearish), mirror of the bullish drawing', candles: [], zones: [], lines: [], notes: 'Level 1 / Level 2 overlap, second example (bearish), mirror of the bullish drawing' },
    ],
  },
];
