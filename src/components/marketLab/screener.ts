/** One company of the screener. Percentages are plain percent; `debt` is debt as percent of the owners' money. Missing figures stay null. */
export interface Company { symbol: string; name: string; sector: string; region: string; currency: string | null; price: number | null; year: number | null; pe: number | null; ahead: number | null; sales: number | null; profit: number | null; margin: number | null; roe: number | null; debt: number | null; dividend: number | null; upside: number | null; analysts: number }
export type Field = 'year' | 'pe' | 'ahead' | 'sales' | 'profit' | 'margin' | 'roe' | 'debt' | 'dividend' | 'upside';
export interface Rule { field: Field; min?: number; max?: number }
export interface Filter { region: string; sector: string; text: string; rules: Rule[] }

export const FIELDS: { id: Field; name: string; short: string; unit: string; help: string }[] = [
  { id: 'sales', name: 'Sales growth', short: 'Sales', unit: '%', help: 'Latest quarter against the same quarter a year ago' }, { id: 'profit', name: 'Profit growth', short: 'Profit', unit: '%', help: 'Earnings against a year ago' },
  { id: 'margin', name: 'Profit margin', short: 'Margin', unit: '%', help: 'What is left of 100 dollars of sales' }, { id: 'roe', name: 'Return on equity', short: 'ROE', unit: '%', help: 'Profit on the owners’ money' },
  { id: 'debt', name: 'Debt to equity', short: 'Debt', unit: '%', help: '100% means as much debt as owners’ money' }, { id: 'pe', name: 'Price / earnings', short: 'P/E', unit: '', help: 'Price against the profit of the last year' },
  { id: 'ahead', name: 'P/E next year', short: 'P/E next', unit: '', help: 'Price against the profit analysts expect' }, { id: 'dividend', name: 'Dividend', short: 'Dividend', unit: '%', help: 'Yearly dividend against the price' },
  { id: 'upside', name: 'Analyst target', short: 'Target', unit: '%', help: 'Average target of at least three analysts against the price' }, { id: 'year', name: 'Price over one year', short: '1 year', unit: '%', help: 'Price change over twelve months' },
];
export const PRESETS: { id: string; name: string; sort: Field; rules: Rule[] }[] = [
  { id: 'growth', name: 'Growing fast', sort: 'sales', rules: [{ field: 'sales', min: 15 }, { field: 'profit', min: 15 }] },
  { id: 'value', name: 'Low price for the profit', sort: 'pe', rules: [{ field: 'pe', min: 0, max: 15 }, { field: 'profit', min: 0 }] },
  { id: 'quality', name: 'Strong and little debt', sort: 'roe', rules: [{ field: 'roe', min: 15 }, { field: 'margin', min: 15 }, { field: 'debt', max: 60 }] },
  { id: 'dividend', name: 'Dividends', sort: 'dividend', rules: [{ field: 'dividend', min: 3 }, { field: 'profit', min: 0 }] },
  { id: 'target', name: 'Analysts see upside', sort: 'upside', rules: [{ field: 'upside', min: 15 }] },
];
/** A company without a figure never passes a rule about that figure. */
export function passes(c: Company, f: Filter): boolean {
  if (f.region !== 'ALL' && c.region !== f.region) return false; if (f.sector !== 'ALL' && c.sector !== f.sector) return false;
  const t = f.text.trim().toLowerCase(); if (t && !`${c.symbol} ${c.name}`.toLowerCase().includes(t)) return false;
  return f.rules.every((r) => { const v = c[r.field]; return v !== null && (r.min === undefined || v >= r.min) && (r.max === undefined || v <= r.max); });
}
/** Low is better for prices and debt, so those start with the lowest. Missing figures always stand last. */
export const lowFirst = (f: Field) => f === 'pe' || f === 'ahead' || f === 'debt';
export function sorted(list: Company[], field: Field, up: boolean): Company[] { return [...list].sort((a, b) => { const x = a[field], y = b[field]; if (x === null || y === null) return x === y ? a.symbol.localeCompare(b.symbol) : x === null ? 1 : -1; return (up ? x - y : y - x) || a.symbol.localeCompare(b.symbol); }); }
export const setRule = (rules: Rule[], field: Field, side: 'min' | 'max', value: number | undefined): Rule[] => { const old = rules.find((r) => r.field === field); const next = { ...old, field, [side]: value } as Rule; const rest = rules.filter((r) => r.field !== field); return next.min === undefined && next.max === undefined ? rest : [...rest, next]; };
