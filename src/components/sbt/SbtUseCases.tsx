import React, { useState } from 'react';
import { SBT_USE_CASES, SBT_USE_CASES_OVERVIEW_IMAGE } from '../../data/sbtUseCases';

/** "Use Cases" section: overview picture (click to enlarge) and the details of each use case. */
export const SbtUseCases: React.FC = () => {
  const [zoom, setZoom] = useState(false);
  const [dir, setDir] = useState<Record<string, 'BULLISH' | 'BEARISH'>>({});

  return (
    <div className="space-y-4" data-testid="sbt-use-cases">
      <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="text-xl font-military font-bold text-slate-100 tracking-wider">USE CASES</h2>
        <p className="text-xs font-mono-code text-slate-400">Click the picture to see all the use cases in full size.</p>
        <button type="button" data-testid="sbt-use-cases-overview" onClick={() => setZoom(true)} className="block rounded-xl bg-white p-2 cursor-zoom-in">
          <img src={SBT_USE_CASES_OVERVIEW_IMAGE} alt="SBT use cases overview" className="block h-auto max-h-[45vh] w-auto max-w-full object-contain" draggable={false} loading="lazy" decoding="async" />
        </button>
      </div>

      {SBT_USE_CASES.map((u) => {
        const d = dir[u.id] || 'BULLISH';
        const cur = d === 'BULLISH' ? u.bullish : u.bearish;
        return (
          <div key={u.id} className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono-code text-teal-300 font-bold">USE CASE {u.number}</div>
                <h3 className="text-base font-military font-bold text-slate-100">{u.title}</h3>
              </div>
              {u.bullish && u.bearish && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono-code text-slate-400 font-semibold">Direction:</span>
                  {(['BULLISH', 'BEARISH'] as const).map((k) => {
                    const on = d === k; const bull = k === 'BULLISH';
                    return (
                      <button
                        key={k}
                        type="button"
                        data-testid={`sbt-usecase-${u.id}-${k}`}
                        aria-pressed={on}
                        onClick={() => setDir((p) => ({ ...p, [u.id]: k }))}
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
              )}
            </div>

            {cur && (
              <div className="grid gap-4 md:grid-cols-2 items-start">
                <div className="rounded-xl bg-white p-2 flex justify-center">
                  <img src={cur.image} alt={`${u.title} (${d.toLowerCase()})`} className="block h-auto max-h-[60vh] w-auto max-w-full object-contain" draggable={false} loading="lazy" decoding="async" />
                </div>
                <div className="space-y-2">
                  <div className={`text-xs font-mono-code font-bold ${d === 'BULLISH' ? 'text-emerald-300' : 'text-rose-300'}`}>{d === 'BULLISH' ? 'Bullish case' : 'Bearish case'}</div>
                  <ol className="space-y-2 text-sm text-slate-200 list-decimal list-inside">
                    {cur.rules.map((r) => <li key={r}>{r}</li>)}
                  </ol>
                </div>
              </div>
            )}

            {u.levels && (
              <div className="grid gap-3 md:grid-cols-2" data-testid="sbt-retracement-levels">
                {u.levels.map((l) => (
                  <div key={l.context} className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-1.5">
                    <div className="text-xs font-mono-code font-bold text-teal-300">{l.context}</div>
                    <div className="text-sm text-slate-200">{l.text}</div>
                    <div className="text-sm font-bold text-amber-300">{'\u2192'} {l.kind} <span className="text-slate-400 font-mono-code text-xs">({l.zone})</span></div>
                  </div>
                ))}
              </div>
            )}

            {u.frameworks?.map((f) => (
              <div key={f.title} className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3" data-testid="sbt-retracement-framework">
                <div className="text-xs font-mono-code font-bold text-teal-300">{f.title}</div>
                <div className="text-sm font-bold text-slate-100">{f.heading}</div>
                <p className="text-sm text-slate-200">{f.definition}</p>
                <div className="text-sm text-amber-300 font-semibold">Question: {f.question}</div>
                <div className="text-xs font-mono-code font-bold text-slate-400">Rules</div>
                <ol className="space-y-1.5 text-sm text-slate-200 list-decimal list-inside">
                  {f.rules.map((r) => <li key={r}>{r}</li>)}
                </ol>
              </div>
            ))}

            {u.subItems && (
              <ul className="space-y-1.5 text-sm text-slate-300 list-disc list-inside">
                {u.subItems.map((s) => <li key={s}>{s}</li>)}
                <li className="list-none text-xs font-mono-code text-slate-500 pt-1">Details for these are to be added.</li>
              </ul>
            )}
          </div>
        );
      })}

      {zoom && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setZoom(false)} role="dialog" aria-label="Use cases, full size">
          <img src={SBT_USE_CASES_OVERVIEW_IMAGE} alt="SBT use cases overview, full size" className="max-h-full max-w-full object-contain bg-white rounded-lg p-3" />
        </div>
      )}
    </div>
  );
};
