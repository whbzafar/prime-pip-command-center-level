import React from 'react';
import { SBT_PSYCHOLOGY_BOARDS, SBT_PSYCHOLOGY_SECTIONS } from '../../data/sbtPsychology';
import { SbtNotesView } from './SbtTimeframe';

export const SbtPsychology: React.FC = () => (
  <SbtNotesView
    testId="sbt-psychology-view"
    tag="PRO-LEVEL PSYCHOLOGY"
    title="Trading Psychology"
    subtitle="The mental and emotional side of trading: the nature of the market, the emotional cycle, the emotions that destroy traders, cognitive biases, and the professional mindset. Written notes first, then the original board images in order."
    sections={SBT_PSYCHOLOGY_SECTIONS}
  >
    <section id="tf-boards" data-testid="sbt-psych-boards" className="rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900/80 to-slate-950/90 p-5 space-y-4">
      <div>
        <div className="text-[10px] font-mono-code font-bold tracking-widest text-slate-400">ORIGINAL NOTES</div>
        <h4 className="text-base font-military font-bold text-slate-100 tracking-wide">The board, image by image (in order)</h4>
        <p className="text-xs text-slate-400">Tap an image to open it full size.</p>
      </div>
      {SBT_PSYCHOLOGY_BOARDS.map((b, i) => (
        <figure key={b.src} className="space-y-1.5">
          <a href={b.src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-slate-700 bg-white">
            <img src={b.src} alt={`Trading psychology board, part ${i + 1} of 7`} loading="lazy" className="w-full h-auto" />
          </a>
          <figcaption className="text-xs font-mono-code text-slate-400">{b.caption}</figcaption>
        </figure>
      ))}
    </section>
  </SbtNotesView>
);
