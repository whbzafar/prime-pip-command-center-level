import type { CategoryBrief, Two } from '../../data/briefs';

/** A tool the terminal has built by itself: what it answers, its Brief, and a table of real, dated values. */
export type AutoGroup = 'currencies' | 'markets' | 'shares' | 'mood' | 'new';
export type AutoKind = 'text' | 'number' | 'percent' | 'signed' | 'score' | 'dollars' | 'date' | 'reading';
export interface AutoColumn { id: string; name: string; kind: AutoKind; digits?: number }
/** `side` colours the reading of a row: 1 speaks for rising prices, -1 for falling ones, 0 is neutral. */
export type AutoRow = Record<string, string | number | null> & { side?: number };
export interface AutoTool { id: string; group: AutoGroup; name: Two; question: Two; brief: CategoryBrief; columns: AutoColumn[]; rows: AutoRow[]; asOf: string; source: string; since: number; builtAt: number }
export interface AutoFile { ok: true; at: number; tools: Omit<AutoTool, 'builtAt'>[] }

export const AUTO_GROUPS: { id: AutoGroup; name: string }[] = [
  { id: 'currencies', name: 'Currencies' }, { id: 'markets', name: 'Gold and other markets' }, { id: 'mood', name: 'Mood of the market' }, { id: 'shares', name: 'Shares' }, { id: 'new', name: 'New data' },
];
export function cell(v: string | number | null | undefined, c: AutoColumn): string {
  if (v === null || v === undefined || v === '') return '–';
  if (c.kind === 'date') { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(v)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +(m[3] ?? 1))).toLocaleDateString('en-GB', { ...(m[3] ? { day: '2-digit' as const } : {}), month: 'short', ...(m[3] ? {} : { year: 'numeric' as const }), timeZone: 'UTC' }) : String(v); }
  if (typeof v !== 'number') return v;
  const d = c.digits ?? 1, n = (x: number, k = d) => x.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: k });
  if (c.kind === 'dollars') { const a = Math.abs(v), sign = v < 0 ? '−' : ''; return a >= 1e9 ? `${sign}$${n(a / 1e9)} bn` : a >= 1e6 ? `${sign}$${n(a / 1e6)} m` : `${sign}$${n(a, 0)}`; }
  if (c.kind === 'percent') return `${n(v)}%`;
  if (c.kind === 'signed' || c.kind === 'score') return `${v > 0 ? '+' : v < 0 ? '−' : ''}${n(Math.abs(v))}`;
  return n(v);
}
