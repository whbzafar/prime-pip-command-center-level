/** Display labels for the first three SBT models. Only the text shown to people is changed:
 *  stored values (trade records, saved situations) keep their original "SBT Model N" names. */
export const SBT_LABEL_SHORT: Record<number, string> = { 1: 'D&S Lvl 2', 2: 'D&S Lvl 1', 3: 'FVG Lvl 1', 4: 'OB Lvl 2', 5: 'OB Lvl 1' };
export const SBT_LABEL_LONG: Record<number, string> = {
  1: 'Demand & Supply (D&S) · Lvl 2',
  2: 'Demand & Supply (D&S) · Lvl 1',
  3: 'Fair Value Gap (FVG) · Lvl 1',
  4: 'Order Block (OB) · Lvl 2',
  5: 'Order Block (OB) · Lvl 1',
};

/** "SBT Model 1" / "SBT Model (1)" / "Model 1" -> same text followed by its label. Models 6 and above are left alone. */
export const withSbtLabel = (text: string): string =>
  text.replace(/\b((?:SBT |S B T )?Model )(\(?)([12345])(\)?)(?!\d)(?! ?[·—-] ?(?:D&S|FVG))/g, (m, _a, _b, n) => `${m} · ${SBT_LABEL_SHORT[Number(n)]}`);
