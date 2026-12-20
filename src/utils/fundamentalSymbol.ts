/** Provider aliases for the same underlying index. Preserve stock suffixes and basket keys. */
export function fundamentalSymbol(input: string): string {
  const key = input.trim().toUpperCase().replace('/', '');
  if (key === 'NAS100' || key === 'NASDAQ100') return 'US100';
  if (key === 'SP500' || key === 'S&P500') return 'US500';
  if (key === 'ICI' || key === 'ICI.KA' || key === 'LCI.KA') return 'LCI';
  if (key === 'ROG.SW') return 'ROP.SW';
  return key;
}
