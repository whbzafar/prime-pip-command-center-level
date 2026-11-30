import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/** Market read produced by server/news/marketImpact.ts (rule-based; a guide, not a prediction). */
export interface MarketRead {
  assets: { asset: string; label: string; dir: 'BULLISH' | 'BEARISH' | 'MIXED'; strength: 'STRONG' | 'MODERATE' | 'WEAK' }[];
  why: string[];
  gold: { dir: 'BULLISH' | 'BEARISH' | 'MIXED'; strength: 'STRONG' | 'MODERATE' | 'WEAK' } | null;
  directional: boolean;
  note: string;
}

const tone = (d: string) => (d === 'BULLISH' ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200' : d === 'BEARISH' ? 'border-rose-500/50 bg-rose-500/10 text-rose-200' : 'border-slate-600 bg-slate-800/60 text-slate-300');
const word = (d: string) => (d === 'BULLISH' ? 'Bullish' : d === 'BEARISH' ? 'Bearish' : 'Mixed');

/** One compact chip per asset: "Gold ▲ Bullish". */
export const ImpactChip: React.FC<{ a: MarketRead['assets'][number]; big?: boolean }> = ({ a, big }) => (
  <span title={`${a.label}: ${word(a.dir)} (${a.strength.toLowerCase()} signal)`}
    className={`inline-flex items-center gap-1 rounded-md border font-bold ${big ? 'text-[12px] px-2 py-1' : 'text-[10.5px] px-1.5 py-0.5'} ${tone(a.dir)} ${a.strength === 'WEAK' ? 'opacity-80' : ''}`}>
    {a.dir === 'BULLISH' ? <ArrowUpRight className={big ? 'w-3.5 h-3.5' : 'w-3 h-3'} /> : a.dir === 'BEARISH' ? <ArrowDownRight className={big ? 'w-3.5 h-3.5' : 'w-3 h-3'} /> : <Minus className={big ? 'w-3.5 h-3.5' : 'w-3 h-3'} />}
    {a.label}<span className="font-semibold opacity-90">{word(a.dir)}</span>
  </span>
);

/** Row of chips (max `limit`, gold always first when present). */
export const ImpactChips: React.FC<{ read?: MarketRead; limit?: number }> = ({ read, limit = 4 }) => {
  if (!read) return null;
  if (!read.assets.length) return <span className="text-[10.5px] text-slate-500">No clear market link</span>;
  return <div className="flex gap-1 flex-wrap">{read.assets.slice(0, limit).map((a) => <ImpactChip key={a.asset} a={a} />)}</div>;
};
