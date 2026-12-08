// ============================================================================
// SBT RULES (RULE LOCK)
// VERBATIM TRANSCRIPTION FROM THE AUTHORITATIVE SBT PDF (PAGES 1 - 12)
// DO NOT MODIFY, SIMPLIFY, REINTERPRET, OR INVENT RULES.
// ============================================================================

export const SBT_RULES: Record<string, string[]> = {
  // SBT Model (1) - UPDATED rules (Bullish and Bearish use the same rules; the bearish setup is the mirror image)
  'SBT-01': [
    '1. There must be a Bos.',
    '2. We will mark lowest bearish close at the area of 2.',
    '3. We will mark the opening of lowest bearish close, and lowest wick after that. In case of a doji candle, we will mark zone through wick to wick.',
    '4. We will wait for market to come back and test the area of 2.',
    '5. Testing candle should not close below 2, it can close inside/outside it can make a wick below, or it can either be a bullish or bearish candle.',
    '6. We will Buy at the opening of next candle, in same timeframe.',
    '7. First target will be area of 3.',
    '8. SL, Breakeven, Partials, Next targets = ???',
  ],

  // SBT Model (2) - UPDATED rules (Bullish and Bearish use the same rules; the bearish setup is the mirror image)
  'SBT-02': [
    '1. There must be a BoS.',
    '2. Market should create a bearish candle, that overlaps with MB, before doing Bos.',
    '3. We will wait for market to test the area of MITIGATION Block.',
    '4. We will Buy at the opening of very next candle.',
    '5. First target will be area of 3, and then next targets.',
    '6. SL, Breakeven, Partials close, Exit, next targets = ?',
  ],

  // SBT Model (3) - UPDATED rules (Bullish and Bearish use the same rules; the bearish setup is the mirror image)
  'SBT-03': [
    '1. There must be a Bos.',
    '2. Market should create a Fvg that overlaps with Mitigation Block.',
    '3. We will wait for the market to test the area of MB.',
    '4. Testing candle should not close below MB.',
    '5. It can close inside the zone, outside the zone, make a wick below, make bearish candle or Bullish candle, but it should not close below the MB.',
    '6. We will Buy at the opening of next candle.',
    '7. First target will be area of 3.',
    '8. SL, Breakeven, partials, next targets = ?',
  ],

  // SBT Model (4) - UPDATED rules (Order Block, Level 2). Bullish image supplied; the bearish setup is the mirror image
  'SBT-04': [
    '1. There must be a Bos.',
    '2. We should have a CISD/OB at the area of 2.',
    '3. Whether its a MCOB or SCOB we will mark the lowest candle, from opening price to low.',
    '4. We will wait for market to test the area of 2.',
    '5. Testing candle should not close below this area of 2.',
    '6. We will buy at the opening of next candle.',
    '7. First target will be area of 3.',
    '8. SL, Breakeven, partial close, final target = ???',
  ],

  // SBT Model (5) - UPDATED rules (Order Block, Level 1). Three multi-candle OB variations, Bullish and Bearish; same rules for all six
  'SBT-05': [
    '1. There must be a BOS.',
    '2. Market should create a OB before Bos.',
    '3. OB should overlap/touch the area of MB.',
    '4. It can either be a SCOB/MCOB.',
    '5. We will wait for the market to test the area of MB.',
    '6. Testing candle should not close below MB.',
    '7. We will buy at the opening of next candle.',
    '8. First target will be area of 3.',
  ],

  // Page 6 - S B T Model (6) - Reversal Model
  'SBT-06': [
    '1. There must be a unmitigated OB on Daily or Weekly timeframe.',
    '2. This OB doesnt have to be on a structure level.',
    '3. When market comes to this area of unmitigated OB, this is the point where we can look for reversals.',
    '4. We will shift to H1 timeframe.',
    '5. Wait for a MsS on H1 in the direction of HTF OB.',
    '6. If we get to see a MsS on H1, then we will look for reversal trades till the next structural area of HTF.',
    '7. If we are not able to see a H1 MsS and we see 4 candles closing beyond the HTF OB in H1, then this OB will be invalidated and we will continue taking trades on H1.',
  ],

  // Page 7 - S B T Model (7 A)
  'SBT-07A': [
    '1. We have one of those 4 conditions.',
    '2. Prices retrace back to the area around 2.',
    '3. We see prices rising higher above level 2.',
    '4. It creates a support area below which there will be Liquidity getting engineered.',
    '5. Prices either break below that idm or wick through that idm, and test the area of 2.',
    '6. Testing candle should not close below the area of 2.',
    '7. We will enter Buy at the opening of Next candle, targeting 3.',
  ],

  // Page 8 - S B T Model (7 B)
  'SBT-07B': [
    '1. We have one of those 4 conditions.',
    '2. Prices retrace back to the area around 2.',
    '3. We see prices rising higher above level 2.',
    '4. It creates a support area below which there will be Liquidity getting engineered.',
    '5. Prices either break below that idm or wick through that idm, and test the area of 2.',
    '6. Testing candle should not close below the area of 2.',
    '7. We will enter Buy at the opening of Next candle, targeting 3.',
  ],

  // Page 9 - S B T Model (8 A)
  'SBT-08A': [
    '1. We have a Bos break establishing bullish structure.',
    '2. Directly above the Bos level, price creates an engineered support area (IDM-A).',
    '3. Market wicks or breaks through IDM-A into the Mitigation / Bos level zone.',
    '4. Testing candle does not close below the marked Bos zone.',
    '5. We will enter Buy at the opening of next candle.',
    '6. First target will be swing high (Area 3).',
  ],

  // Page 9 - S B T Model (8 B)
  'SBT-08B': [
    '1. We have a Bos break establishing bullish structure.',
    '2. Above the Bos level, price creates an inducement swing low (IDM-B).',
    '3. Market wicks through IDM-B and tests the Bos zone.',
    '4. Testing candle does not close below the marked Bos zone.',
    '5. We will enter Buy at the opening of next candle.',
    '6. First target will be swing high (Area 3).',
  ],

  // Pages 10 & 11 - S B T Model (9)
  'SBT-09': [
    '1. We have one of those conditions.',
    '2. We dont see any Inducement.',
    '3. Market comes to area of 2, we wont buy even if testing candle closes above 2.',
    '4. We will wait for a turtle soup, till next PD array(below 2) which should be unmitigated.',
    '5. Incase of turtle with wick, then we will enter on the opening of next candle.',
    '6. In case of turtle soup with two candles, we will wait for 2nd candle to close back above the area of 2.',
  ],

  // Page 12 - S B T Model (10)
  'SBT-10': [
    '1. We have a Bos establishing structural direction.',
    '2. Market retraces below Bos into an Unmitigated PD Array (OB/SnD/FVG).',
    '3. Price tests the unmitigated PD array and creates a Close Back above Area (1).',
    '4. Enter Buy at the opening of next candle upon successful Close Back above Area (1).',
    '5. Target swing highs / Area 3.',
  ],
};
