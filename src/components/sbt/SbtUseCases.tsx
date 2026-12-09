import React, { useState } from 'react';
import { SBT_USE_CASES, SBT_USE_CASES_OVERVIEW_IMAGE, type SbtUseCase } from '../../data/sbtUseCases';

type Dir = 'BULLISH' | 'BEARISH';

const DirToggle: React.FC<{ id: string; value: Dir; onChange: (d: Dir) => void }> = ({ id, value, onChange }) => (
  <div className="flex items-center gap-2">
    <span className="text-[11px] font-mono-code text-slate-400 font-semibold">Direction:</span>
    {(['BULLISH', 'BEARISH'] as const).map((k) => {
      const on = value === k; const bull = k === 'BULLISH';
      return (
        <button
          key={k}
          type="button"
          data-testid={`sbt-usecase-${id}-${k}`}
          aria-pressed={on}
          onClick={() => onChange(k)}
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
);

const Panel: React.FC<{ tag: string; title: string; tone?: 'teal' | 'amber' | 'violet'; children: React.ReactNode; testId?: string }> = ({ tag, title, tone = 'teal', children, testId }) => {
  const c = { teal: 'text-teal-300 border-teal-500/30', amber: 'text-amber-300 border-amber-500/30', violet: 'text-violet-300 border-violet-500/30' }[tone];
  return (
    <section className={`rounded-2xl border ${c.split(' ')[1]} bg-gradient-to-br from-slate-900/80 to-slate-950/90 p-5 space-y-3 shadow-lg`} data-testid={testId}>
      <div>
        <div className={`text-[10px] font-mono-code font-bold tracking-widest ${c.split(' ')[0]}`}>{tag}</div>
        <h4 className="text-base font-military font-bold text-slate-100 tracking-wide">{title}</h4>
      </div>
      {children}
    </section>
  );
};

/** Fibonacci ladder: the retracement levels with the shallow and deep zones highlighted. */
const FibLadder: React.FC<{ focus: 'ALL' | 'SHALLOW' | 'DEEP' }> = ({ focus }) => {
  const levels = [
    { p: 0, l: '0%' }, { p: 23.6, l: '23.6%' }, { p: 38.2, l: '38.2%' }, { p: 50, l: '50%' },
    { p: 61.8, l: '61.8%' }, { p: 78.6, l: '78.6%' }, { p: 100, l: '100%' },
  ];
  const y = (p: number) => 20 + (p / 100) * 260;
  const dim = (zone: 'S' | 'D') => (focus === 'ALL' || (focus === 'SHALLOW') === (zone === 'S') ? 1 : 0.25);
  return (
    <svg viewBox="0 0 520 300" className="w-full h-auto" role="img" aria-label="Fibonacci retracement zones: shallow 23 to 38 percent and 50, deep 50 to 61.8 and 78.6 percent">
      <rect x="150" y={y(23.6)} width="250" height={y(38.2) - y(23.6)} fill="#10b981" style={{ opacity: 0.3 * dim('S') }} />
      <rect x="150" y={y(50) - 3} width="250" height="6" fill="#10b981" style={{ opacity: 0.5 * dim('S') }} />
      <rect x="150" y={y(50)} width="250" height={y(61.8) - y(50)} fill="#f59e0b" style={{ opacity: 0.28 * dim('D') }} />
      <rect x="150" y={y(78.6) - 3} width="250" height="6" fill="#f59e0b" style={{ opacity: 0.55 * dim('D') }} />
      {levels.map((v) => (
        <g key={v.l}>
          <line x1="150" x2="400" y1={y(v.p)} y2={y(v.p)} stroke="#64748b" strokeDasharray={v.p === 0 || v.p === 100 ? '0' : '4 4'} strokeWidth="1" />
          <text x="140" y={y(v.p) + 4} textAnchor="end" fontSize="12" fill="#cbd5e1" fontFamily="monospace">{v.l}</text>
        </g>
      ))}
      <text x="410" y={(y(23.6) + y(38.2)) / 2 + 4} fontSize="12" fill="#6ee7b7" fontWeight="700">Shallow 23-38%</text>
      <text x="410" y={y(50) + 4} fontSize="12" fill="#6ee7b7" fontWeight="700">Shallow 50%</text>
      <text x="410" y={(y(50) + y(61.8)) / 2 + 4 + 8} fontSize="12" fill="#fcd34d" fontWeight="700">Deep 50-61.8%</text>
      <text x="410" y={y(78.6) + 4} fontSize="12" fill="#fcd34d" fontWeight="700">Deep 78.6%</text>
    </svg>
  );
};

const RetracementsView: React.FC<{ u: SbtUseCase }> = ({ u }) => {
  const [focus, setFocus] = useState<'ALL' | 'SHALLOW' | 'DEEP'>('ALL');
  const fw = u.frameworks?.[0];
  return (
    <div className="space-y-4">
      <Panel tag="PORTION 1" title="Fibonacci retracement zones" testId="sbt-retracement-levels">
        <div className="grid gap-4 lg:grid-cols-2 items-center">
          <div className="space-y-3">
            {u.levels?.map((l) => {
              const shallow = l.kind.startsWith('Shallow');
              return (
                <button
                  key={l.context}
                  type="button"
                  onClick={() => setFocus(shallow ? 'SHALLOW' : 'DEEP')}
                  className={`w-full text-left rounded-xl border p-4 transition cursor-pointer ${shallow ? 'border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10'}`}
                >
                  <div className="text-xs font-mono-code font-bold text-slate-400">{l.context}</div>
                  <div className="text-sm text-slate-200 mt-1">{l.text}</div>
                  <div className={`mt-2 inline-flex items-center gap-2 text-sm font-extrabold ${shallow ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {'→'} {l.kind}
                    <span className="text-[11px] font-mono-code font-semibold px-2 py-0.5 rounded-full bg-slate-950/70 border border-slate-700 text-slate-300">{l.zone}</span>
                  </div>
                </button>
              );
            })}
            <div className="flex gap-2 pt-1">
              {(['ALL', 'SHALLOW', 'DEEP'] as const).map((k) => (
                <button key={k} type="button" onClick={() => setFocus(k)} aria-pressed={focus === k} className={`px-3 py-1 rounded-lg text-[11px] font-mono-code font-bold border cursor-pointer ${focus === k ? 'bg-teal-500 text-slate-950 border-teal-300' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-teal-500/50'}`}>
                  {k === 'ALL' ? 'Show both' : k === 'SHALLOW' ? 'Shallow only' : 'Deep only'}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3"><FibLadder focus={focus} /></div>
        </div>
      </Panel>

      {fw && (
        <div className="space-y-4" data-testid="sbt-retracement-framework">
          <Panel tag="PORTION 2" title={`${fw.title}: ${fw.heading}`} tone="violet">
            <p className="text-sm text-slate-200 leading-relaxed">{fw.definition}</p>
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 font-semibold">
              Question: {fw.question}
            </div>
          </Panel>
          <Panel tag="PORTION 3" title="How to trade it: rules" tone="amber">
            <div className="grid gap-4 md:grid-cols-3">
              {fw.groups.map((g) => (
                <div key={g.label} className="rounded-xl border border-slate-700 bg-slate-950/60 p-4 space-y-2">
                  <div className="text-[11px] font-mono-code font-extrabold text-teal-300 uppercase tracking-wider">{g.label}</div>
                  <ul className="space-y-2">
                    {fw.rules.slice(g.from, g.to).map((r, i) => (
                      <li key={r} className="flex gap-2.5 text-sm text-slate-200">
                        <span className="shrink-0 w-6 h-6 rounded-full bg-teal-500/20 border border-teal-500/50 text-teal-200 text-xs font-bold flex items-center justify-center">{g.from + i + 1}</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {u.subItems && (
        <Panel tag="COMING NEXT" title="Still to be added">
          <ul className="flex flex-wrap gap-2">
            {u.subItems.map((s) => <li key={s} className="px-3 py-1.5 rounded-full border border-slate-700 bg-slate-900 text-xs text-slate-300">{s}</li>)}
          </ul>
        </Panel>
      )}
    </div>
  );
};

const TargetsView: React.FC<{ u: SbtUseCase }> = ({ u }) => {
  const [d, setD] = useState<Dir>('BULLISH');
  const cur = d === 'BULLISH' ? u.bullish : u.bearish;
  if (!cur) return null;
  return (
    <Panel tag="PORTION 1" title="Applying the fib to find targets">
      <DirToggle id={u.id} value={d} onChange={setD} />
      <div className="grid gap-4 md:grid-cols-2 items-start">
        <div className="rounded-xl bg-white p-2 flex justify-center">
          <img src={cur.image} alt={`${u.title} (${d.toLowerCase()})`} className="block h-auto max-h-[60vh] w-auto max-w-full object-contain" draggable={false} loading="lazy" decoding="async" />
        </div>
        <div className="space-y-3">
          <div className={`text-xs font-mono-code font-bold ${d === 'BULLISH' ? 'text-emerald-300' : 'text-rose-300'}`}>{d === 'BULLISH' ? 'Bullish case' : 'Bearish case'}</div>
          <ol className="space-y-2.5">
            {cur.rules.map((r, i) => (
              <li key={r} className="flex gap-2.5 text-sm text-slate-200">
                <span className="shrink-0 w-6 h-6 rounded-full bg-teal-500/20 border border-teal-500/50 text-teal-200 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <span>{r}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Panel>
  );
};

/** "Use Cases" section: overview picture, a selector for each use case, and a structured page per use case. */
export const SbtUseCases: React.FC = () => {
  const [zoom, setZoom] = useState(false);
  const [active, setActive] = useState(SBT_USE_CASES[0].id);
  const u = SBT_USE_CASES.find((x) => x.id === active) || SBT_USE_CASES[0];

  return (
    <div className="space-y-4" data-testid="sbt-use-cases">
      <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h2 className="text-xl font-military font-bold text-slate-100 tracking-wider">USE CASES</h2>
        <p className="text-xs font-mono-code text-slate-400">Click the picture to see all the use cases in full size.</p>
        <button type="button" data-testid="sbt-use-cases-overview" onClick={() => setZoom(true)} className="block rounded-xl bg-white p-2 cursor-zoom-in">
          <img src={SBT_USE_CASES_OVERVIEW_IMAGE} alt="SBT use cases overview" className="block h-auto max-h-[45vh] w-auto max-w-full object-contain" draggable={false} loading="lazy" decoding="async" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Use cases">
        {SBT_USE_CASES.map((x) => {
          const on = x.id === active;
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={on}
              data-testid={`sbt-usecase-tab-${x.id}`}
              onClick={() => setActive(x.id)}
              className={`px-4 py-2 rounded-xl border text-sm font-bold transition cursor-pointer ${on ? 'bg-teal-500 text-slate-950 border-teal-300 shadow-[0_0_18px_rgba(20,184,166,0.35)]' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-teal-500/50'}`}
            >
              <span className="font-mono-code text-[11px] opacity-80 mr-2">USE CASE {x.number}</span>{x.title}
            </button>
          );
        })}
      </div>

      <div className="space-y-4" key={u.id}>
        {u.id === 'UC-2-RETRACEMENTS' ? <RetracementsView u={u} /> : <TargetsView u={u} />}
      </div>

      {zoom && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setZoom(false)} role="dialog" aria-label="Use cases, full size">
          <img src={SBT_USE_CASES_OVERVIEW_IMAGE} alt="SBT use cases overview, full size" className="max-h-full max-w-full object-contain bg-white rounded-lg p-3" />
        </div>
      )}
    </div>
  );
};
