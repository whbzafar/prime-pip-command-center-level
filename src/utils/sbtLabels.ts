/** Display labels for the first three SBT models. Only the text shown to people is changed:
 *  stored values (trade records, saved situations) keep their original "SBT Model N" names. */
export const SBT_LABEL_SHORT: Record<number, string> = { 1: 'D&S Lvl 2', 2: 'D&S Lvl 1', 3: 'FVG Lvl 1', 4: 'OB Lvl 2', 5: 'OB Lvl 1', 7: 'Lvl 2', 8: 'Lvl 1', 9: 'Lvl 2', 10: 'Lvl 1', 11: 'Deeper Model' };
export const SBT_LABEL_LONG: Record<number, string> = {
  1: 'Demand & Supply (D&S) · Lvl 2',
  2: 'Demand & Supply (D&S) · Lvl 1',
  3: 'Fair Value Gap (FVG) · Lvl 1',
  4: 'Order Block (OB) · Lvl 2',
  5: 'Order Block (OB) · Lvl 1',
  7: 'Liquidity Engineering · Lvl 2',
  8: 'BOS Level Inducement · Lvl 1',
  9: 'Turtle Soup · Lvl 2',
  10: 'Sweep below MB · Lvl 1',
  11: 'Deeper Model',
};

/** "SBT Model 1" / "SBT Model (1)" / "Model 1" -> same text followed by its label. Model 6 is left alone. */
export const withSbtLabel = (text: string): string =>
  text.replace(/\b((?:SBT |S B T )?Model )(\(?)(1[01]|[1-5789])(\)?)(?!\d)(?! ?[·—-] ?(?:D&S|FVG|OB|Lvl))/g, (m, _a, _b, n) => `${m} · ${SBT_LABEL_SHORT[Number(n)]}`);
