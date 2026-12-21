import React from 'react';
import { SBT_TIMEFRAME_SECTIONS, type TfSection } from '../../data/sbtTimeframe';

const TONES: Record<TfSection['tone'], { text: string; border: string; chip: string }> = {
  teal: { text: 'text-teal-300', border: 'border-teal-500/30', chip: 'bg-teal-500/10 border-teal-500/30 text-teal-200' },
  amber: { text: 'text-amber-300', border: 'border-amber-500/30', chip: 'bg-amber-500/10 border-amber-500/30 text-amber-200' },
  violet: { text: 'text-violet-300', border: 'border-violet-500/30', chip: 'bg-violet-500/10 border-violet-500/30 text-violet-200' },
  rose: { text: 'text-rose-300', border: 'border-rose-500/30', chip: 'bg-rose-500/10 border-rose-500/30 text-rose-200' },
  sky: { text: 'text-sky-300', border: 'border-sky-500/30', chip: 'bg-sky-500/10 border-sky-500/30 text-sky-200' },
};

export const SbtNotesView: React.FC<{ testId: string; tag: string; title: string; subtitle: string; sections: TfSection[]; children?: React.ReactNode }> = ({ testId, tag, title, subtitle, sections, children }) => (
  <div className="space-y-5" data-testid={testId}>
    <header className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-slate-950/90 p-5">
      <div className="text-[10px] font-mono-code font-bold tracking-widest text-amber-300">{tag}</div>
      <h3 className="text-xl font-military font-bold text-slate-50 tracking-wide">{title}</h3>
      <p className="mt-1 text-sm text-slate-300">{subtitle}</p>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Time frame sections">
        {sections.map((s) => (
          <a
            key={s.id}
            href={`#tf-${s.id}`}
            onClick={(e) => { e.preventDefault(); document.getElementById(`tf-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono-code font-bold ${TONES[s.tone].chip}`}
          >
            {s.tag.replace('SECTION ', '')} · {s.title.split(':')[0]}
          </a>
        ))}
      </nav>
    </header>

    {sections.map((s) => {
      const t = TONES[s.tone];
      return (
        <section
          key={s.id}
          id={`tf-${s.id}`}
          data-testid={`sbt-tf-${s.id}`}
          className={`scroll-mt-4 rounded-2xl border ${t.border} bg-gradient-to-br from-slate-900/80 to-slate-950/90 p-5 space-y-4 shadow-lg`}
        >
          <div>
            <div className={`text-[10px] font-mono-code font-bold tracking-widest ${t.text}`}>{s.tag}</div>
            <h4 className="text-base font-military font-bold text-slate-100 tracking-wide">{s.title}</h4>
          </div>

          {s.blocks.map((b, i) => (
            <div key={i} className="space-y-2">
              {b.heading && <h5 className={`text-sm font-bold ${t.text}`}>{b.heading}</h5>}
              {b.intro && <p className="text-sm text-slate-300">{b.intro}</p>}
              {b.points && (
                b.numbered ? (
                  <ol className="space-y-2">
                    {b.points.map((p, j) => (
                      <li key={j} className="flex gap-3 text-sm text-slate-200">
                        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${t.chip}`}>{j + 1}</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <ul className="space-y-1.5">
                    {b.points.map((p, j) => (
                      <li key={j} className="flex gap-2 text-sm text-slate-200"><span className={`${t.text} mt-0.5`}>▸</span><span>{p}</span></li>
                    ))}
                  </ul>
                )
              )}
              {b.note && <p className="text-xs italic text-slate-400">{b.note}</p>}
            </div>
          ))}

          {s.images?.map((im) => (
            <figure key={im.src} className="space-y-2">
              <div className="overflow-hidden rounded-xl border border-slate-700 bg-white p-2">
                <img src={im.src} alt={im.alt} loading="lazy" className="mx-auto max-h-[420px] w-auto max-w-full" />
              </div>
              <figcaption className="text-xs text-slate-400">{im.caption}</figcaption>
            </figure>
          ))}
        </section>
      );
    })}
    {children}
  </div>
);

export const SbtTimeframe: React.FC = () => (
  <SbtNotesView
    testId="sbt-timeframe-view"
    tag="PRO TIME FRAME"
    title="Multiple Timeframe Analysis (MTA)"
    subtitle="How the timeframes work together in the SBT models: which one leads, what wins in a conflict, and how to use each timeframe. Introductory level; more will be added."
    sections={SBT_TIMEFRAME_SECTIONS}
  />
);
