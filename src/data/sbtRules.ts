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
    '1. We will mark a unmitigated OB on weekly/daily timeframe.',
    '2. These OBs doesnt have to be on structural areas.',
    '3. Once the market reaches these un mitigated OBs, we will go on H1 timeframe.',
    '4. We will wait for a MSS in the direction of OB on H1.',
    '5. After the MsS we will trade on SBT models being formed on H1.',
    '6. If we see 4 consecutive candles closing below the OB zone on H1, we will ignore the OB and start following H1.',
  ],

  // SBT Model (7) - UPDATED rules (7A = IDM A, 7B = IDM B; one shared list, bullish and bearish views, 7B Variation 2 and a Wrong 7B example)
  'SBT-07': [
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

  // Page 12 - S B T Model (10)
  'SBT-11': [
    '1. If a model is formed at Level 1 (for example SBT 3), then based on the market trade setup an 8B formation is NOT the one we want; we specifically need an 8A formation.',
    '2. If a model is not formed at Level 1 but the condition is met, either an 8B or an 8A formation is acceptable.',
    '3. In that case we can also take the inducement (IDM).',
    '4. If Level 1 and Level 2 overlap in the market, the inducement (IDM) of Level 1 can serve as a valid trade setup at Level 2.',
  ],
  'SBT-10': [
    '1. There must be a Bos.',
    '2. We have a condition on area of MB.',
    '3. We dont have any idm.',
    '4. When the market reaches area of MB, we will wait for market to sweep below MB, till the next unmitigated PD Array( FVG,OB,SND).',
    '5. The sweeping candle should not close below MB, if it does close below MB, we will wait for the market to close back above MB.',
    '6. We will buy at the opening of next candle.',
    '7. First target will be area of 3.',
  ],
};
