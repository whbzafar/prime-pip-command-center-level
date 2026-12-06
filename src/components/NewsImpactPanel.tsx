import React, { useMemo } from 'react';
import { newsImpact, topAssets, type AssetImpact, type ImpactEvent } from '../utils/newsImpact';

const DIR_STYLE = {
  UP: { sym: '▲', cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10', word: 'Likely up' },
  DOWN: { sym: '▼', cls: 'text-rose-300 border-rose-500/40 bg-rose-500/10', word: 'Likely down' },
  MIXED: { sym: '↕', cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10', word: 'Mixed' },
} as const;
const GROUP_LABEL = { FOREX: 'Currency pairs', METAL: 'Gold & silver', INDEX: 'Stock indices', COMMODITY: 'Commodities' } as const;
const dots = (n: number) => '●'.repeat(n) + '○'.repeat(3 - n);

/** Small chips shown on the calendar row so the likely market effect is visible without opening the event. */
export const NewsImpactChips: React.FC<{ ev: ImpactEvent }> = ({ ev }) => {
  const imp = useMemo(() => { try { return newsImpact(ev); } catch { return null; } }, [ev.currency, ev.eventName, ev.importance, ev.actual, ev.forecast, ev.previous, ev.actualRaw, ev.forecastRaw, ev.previousRaw, ev.isInverseIndicator]);
  if (!imp) return null;
  const chips = topAssets(imp, 3);
  if (!chips.length) {
    if (imp.scenarios && ev.importance !== 'LOW') return <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/5 text-cyan-300 shrink-0" title="Click the event to see the expected impact for each outcome">⚡ Impact ▾</span>;
    return null;
  }
  return (
    <span className="inline-flex items-center gap-1 shrink-0" title={`${imp.headline}. Click the event for the full breakdown.`}>
      {chips.map((c) => (
        <span key={c.symbol} className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${DIR_STYLE[c.dir].cls}`}>{c.symbol.replace('USD', c.symbol === 'XAUUSD' ? 'XAU' : 'USD')} {DIR_STYLE[c.dir].sym}</span>
      ))}
    </span>
  );
};

const AssetRow: React.FC<{ a: AssetImpact }> = ({ a }) => (
  <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5">
    <span className={`mt-0.5 text-[10px] font-black px-1.5 py-0.5 rounded border shrink-0 ${DIR_STYLE[a.dir].cls}`}>{DIR_STYLE[a.dir].sym} {DIR_STYLE[a.dir].word}</span>
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-slate-100">{a.label} <span className="ml-1 font-mono text-[9px] text-slate-500" title="Strength of the usual reaction">{dots(a.strength)}</span></div>
      <div className="text-[10px] text-slate-400 leading-snug">{a.why}</div>
    </div>
  </div>
);

const Groups: React.FC<{ assets: AssetImpact[] }> = ({ assets }) => (
  <div className="space-y-2">
    {(['FOREX', 'METAL', 'INDEX', 'COMMODITY'] as const).map((g) => {
      const list = assets.filter((a) => a.group === g);
      if (!list.length) return null;
      return (
        <div key={g}>
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 mb-1">{GROUP_LABEL[g]}</div>
          <div className="grid gap-1 sm:grid-cols-2">{list.map((a) => <AssetRow key={a.symbol} a={a} />)}</div>
        </div>
      );
    })}
  </div>
);

/** Full breakdown shown when an event is opened: which pairs, gold, oil and indices it usually moves, and why. */
export const NewsImpactPanel: React.FC<{ ev: ImpactEvent }> = ({ ev }) => {
  const imp = useMemo(() => { try { return newsImpact(ev); } catch { return null; } }, [ev.currency, ev.eventName, ev.importance, ev.actual, ev.forecast, ev.previous, ev.actualRaw, ev.forecastRaw, ev.previousRaw, ev.isInverseIndicator]);
  if (!imp) return null;
  return (
    <div className="rounded-xl border border-cyan-500/25 bg-slate-900/80 p-3 space-y-3" data-testid="news-impact">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">Expected market impact</span>
        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">{imp.categoryLabel}</span>
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${imp.state === 'RELEASED' ? 'border-emerald-500/40 text-emerald-300' : 'border-amber-500/40 text-amber-300'}`}>{imp.state === 'RELEASED' ? 'Released' : 'Not released yet'}</span>
      </div>
      <div className="text-xs font-semibold text-slate-100">{imp.headline}</div>
      {imp.assets.length > 0 && <Groups assets={imp.assets} />}
      {imp.scenarios && (
        <div className="grid gap-3 lg:grid-cols-2">
          {[imp.scenarios.better, imp.scenarios.worse].map((s, i) => (
            <div key={i} className={`rounded-lg border p-2 ${i === 0 ? 'border-emerald-500/25' : 'border-rose-500/25'}`}>
              <div className={`text-[11px] font-bold mb-1.5 ${i === 0 ? 'text-emerald-300' : 'text-rose-300'}`}>If: {s.title}</div>
              <Groups assets={s.assets} />
            </div>
          ))}
        </div>
      )}
      <div className="text-[9px] text-slate-500 leading-snug">{imp.note} Dots show how strong the usual reaction is.</div>
    </div>
  );
};
