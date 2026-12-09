import React, { useState } from 'react';
import { SBT_CONDITIONS, SBT_CONDITIONS_TOTAL } from '../../data/sbtConditions';

/** "Conditions" section: the conditions that trigger the use of Models 7-10, each with a Bullish and a Bearish picture. */
export const SbtConditions: React.FC = () => {
  const [dir, setDir] = useState<Record<string, 'BULLISH' | 'BEARISH'>>({});
  const [variant, setVariant] = useState<Record<string, number>>({});
  const pending = Array.from({ length: Math.max(0, SBT_CONDITIONS_TOTAL - SBT_CONDITIONS.length) }, (_, i) => SBT_CONDITIONS.length + i + 1);

  return (
    <div className="space-y-4" data-testid="sbt-conditions">
      <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5">
        <h2 className="text-xl font-military font-bold text-slate-100 tracking-wider">CONDITIONS</h2>
        <p className="text-xs font-mono-code text-slate-400 mt-1">
          When one of these conditions is met, it triggers the use of Models 7 to 10. There are {SBT_CONDITIONS_TOTAL} conditions; each one is shown for both the bullish and the bearish case.
        </p>
      </div>

      {SBT_CONDITIONS.map((c) => {
        const d = dir[c.id] || 'BULLISH';
        const vi = Math.min(variant[c.id] || 0, c.variations.length - 1);
        const cv = c.variations[vi];
        const img = d === 'BULLISH' ? cv.bullishImage : cv.bearishImage;
        return (
          <div key={c.id} className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono-code text-teal-300 font-bold">CONDITION {c.number} OF {SBT_CONDITIONS_TOTAL} · {c.appliesTo.toUpperCase()}</div>
                <h3 className="text-base font-military font-bold text-slate-100">{c.title}</h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono-code text-slate-400 font-semibold">Direction:</span>
                {(['BULLISH', 'BEARISH'] as const).map((k) => {
                  const on = d === k;
                  const bull = k === 'BULLISH';
                  return (
                    <button
                      key={k}
                      type="button"
                      data-testid={`sbt-condition-${c.id}-${k}`}
                      aria-pressed={on}
                      onClick={() => setDir((p) => ({ ...p, [c.id]: k }))}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-mono-code font-extrabold transition cursor-pointer border ${
                        bull
                          ? on ? 'bg-emerald-500 text-slate-950 border-emerald-300' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                          : on ? 'bg-rose-500 text-white border-rose-300' : 'bg-rose-500/10 text-rose-300 border-rose-500/30 hover:bg-rose-500/20'
                      }`}
                    >
                      {bull ? '▲ Bullish' : '▼ Bearish'}
                    </button>
                  );
                })}
              </div>
            </div>
            {c.variations.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono-code text-slate-400 font-semibold">Variation:</span>
                {c.variations.map((v, i) => (
                  <button
                    key={v.id}
                    type="button"
                    data-testid={`sbt-condition-variation-${v.id}`}
                    aria-pressed={vi === i}
                    onClick={() => setVariant((p) => ({ ...p, [c.id]: i }))}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-mono-code font-extrabold transition cursor-pointer border ${
                      vi === i ? 'bg-teal-500/20 text-teal-300 border-teal-500/40' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            <div className="rounded-xl bg-white p-2 flex justify-center">
              <img src={img} alt={`${c.title}, ${cv.label} (${d.toLowerCase()})`} className="block h-auto max-h-[70vh] w-auto max-w-full object-contain" draggable={false} loading="lazy" decoding="async" />
            </div>
          </div>
        );
      })}

      {pending.map((n) => (
        <div key={n} className="bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl p-4 text-xs font-mono-code text-slate-500">
          Condition {n} of {SBT_CONDITIONS_TOTAL}: to be added.
        </div>
      ))}
    </div>
  );
};
