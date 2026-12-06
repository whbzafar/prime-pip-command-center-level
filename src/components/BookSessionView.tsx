import React, { useState } from 'react';
import { UserAccount } from '../types';
import { BookOpen, CalendarDays, CheckCircle2, ChevronDown, Gift, GraduationCap, MessageCircle, Radio, Rocket, ShieldCheck, Users, Video, Youtube } from 'lucide-react';

const WHATSAPP = '923406671495';
const YOUTUBE = 'https://www.youtube.com/@primepipfx';
const wa = (text: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

interface Level { id: string; title: string; tag: string; accent: string; free?: boolean; topics: string[]; }

const LEVELS: Level[] = [
  {
    id: 'basic', title: 'Basic', tag: 'Start from zero', accent: 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/40', free: true,
    topics: [
      'What trading is, in simple words',
      'The role of a broker',
      'Types of trading',
      'History of trading',
      'How to use TradingView and MetaTrader 5',
      'How to choose a broker and set up your accounts',
      'Types of candlesticks and the structure of a candle',
      'Types of market trends',
    ],
  },
  {
    id: 'medium', title: 'Medium', tag: 'Understand the market', accent: 'from-cyan-500/20 to-cyan-500/5 border-cyan-500/40', free: true,
    topics: [
      'Who moves the market: smart money and the players who control price',
      'Technical analysis',
      'Sentimental analysis',
      'Fundamental analysis',
      'The 1-2-3 structure: complete market structure, market structure shifts, zone marking and directional analysis',
    ],
  },
  {
    id: 'advanced', title: 'Advanced', tag: 'Trade like a professional', accent: 'from-violet-500/20 to-violet-500/5 border-violet-500/40',
    topics: [
      'All 11 SBT models, each taught in detail',
      'Long and short timeframes',
      'Fibonacci',
      'Risk management',
      'Types of traders',
      'Sentimental and fundamental analysis in depth',
      'Trading psychology',
    ],
  },
];

const FACTS = [
  { icon: CalendarDays, title: '3 months', text: 'Three levels: Basic, Medium and Advanced.' },
  { icon: Video, title: '3 lectures every week', text: 'Live on Zoom or Google Meet.' },
  { icon: Radio, title: 'Live streams twice a day', text: 'We review what you learn and trade practically, live.' },
  { icon: Users, title: 'Lifetime connection', text: 'Ask questions on live streams or on WhatsApp, any time.' },
];

export const BookSessionView: React.FC<{ currentUser?: UserAccount | null; onOpenLogin?: () => void }> = ({ currentUser }) => {
  const [open, setOpen] = useState<string>('basic');
  const who = currentUser?.name || currentUser?.username || '';
  const joinMsg = `Assalam o Alaikum, I want to join the 3-month Prime Pip FX trading course.${who ? ` My name is ${who}.` : ''} Please tell me about the next batch.`;
  const freeMsg = `Assalam o Alaikum, I want to attend the FREE first class (Basic to Medium) of the Prime Pip FX trading course.${who ? ` My name is ${who}.` : ''}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-3 text-white sm:p-4" data-testid="course-offer">
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40 p-5 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-cyan-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300"><GraduationCap className="h-3.5 w-3.5" /> Prime Pip FX Trading Course</div>
        <h1 className="text-2xl font-extrabold leading-tight sm:text-4xl">Learn trading from zero to professional, in 3 months</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          A practical course in simple, easy language. You are never left alone: every level has hands-on practice, live trading and a mentor you can ask. Finish the full course and put it into practice, and you will not need to look elsewhere for training.
        </p>
        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2">
          <div><div className="text-[11px] uppercase tracking-wider text-slate-400">Course fee</div><div className="text-3xl font-extrabold text-white">PKR 20,000 <span className="text-base font-semibold text-slate-400">(about USD 75)</span></div></div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-bold text-emerald-300"><Gift className="h-4 w-4" /> First class is FREE</div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={wa(freeMsg)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-black hover:bg-emerald-400"><MessageCircle className="h-4 w-4" /> Join the free class on WhatsApp</a>
          <a href={wa(joinMsg)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-bold text-black hover:bg-cyan-400"><Rocket className="h-4 w-4" /> Enroll in the full course</a>
          <a href={YOUTUBE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-500/10 px-5 py-3 text-sm font-bold text-red-300 hover:bg-red-500/20"><Youtube className="h-4 w-4" /> Watch our live streams</a>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FACTS.map((f) => (
          <div key={f.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <f.icon className="mb-2 h-5 w-5 text-cyan-300" />
            <div className="text-sm font-bold">{f.title}</div>
            <div className="mt-1 text-xs leading-relaxed text-slate-400">{f.text}</div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><BookOpen className="h-5 w-5 text-cyan-300" /> What you will learn</h2>
        <div className="space-y-3">
          {LEVELS.map((l, i) => (
            <div key={l.id} className={`rounded-2xl border bg-gradient-to-br ${l.accent}`}>
              <button type="button" onClick={() => setOpen(open === l.id ? '' : l.id)} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={open === l.id}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/40 text-sm font-extrabold">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold">{l.title} level</span>
                  <span className="block text-xs text-slate-300">{l.tag}</span>
                </span>
                {l.free && <span className="rounded-full bg-emerald-500/20 px-2 py-1 text-[10px] font-bold uppercase text-emerald-300">In the free class</span>}
                <ChevronDown className={`h-5 w-5 shrink-0 transition ${open === l.id ? 'rotate-180' : ''}`} />
              </button>
              {open === l.id && (
                <ul className="space-y-2 px-4 pb-4">
                  {l.topics.map((t) => (<li key={t} className="flex gap-2 text-sm text-slate-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /><span>{t}</span></li>))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Gift className="h-5 w-5 text-emerald-300" /> Try the first class for free</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">The free class takes you from Basic through the Medium level (the 1-2-3 structure). If it helps you, pay the fee and join the rest of the course. If not, you have lost nothing.</p>
      </section>

      <section className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 text-cyan-300" /> Course member benefits</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-200">
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /><span>5% discount on the total terminal fee for everyone who joins the course.</span></li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /><span>Practical training in every level, not only theory.</span></li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /><span>Lifetime connection: ask on our live streams or on WhatsApp whenever you are stuck.</span></li>
        </ul>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center">
        <h2 className="text-lg font-bold">Ready to start?</h2>
        <p className="mt-1 text-sm text-slate-400">Message us on WhatsApp and we will add you to the next class.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <a href={wa(joinMsg)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-black hover:bg-emerald-400"><MessageCircle className="h-4 w-4" /> WhatsApp +{WHATSAPP}</a>
          <a href={YOUTUBE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-500/10 px-5 py-3 text-sm font-bold text-red-300 hover:bg-red-500/20"><Youtube className="h-4 w-4" /> YouTube channel</a>
        </div>
        <p className="mt-4 text-[11px] text-slate-500">Trading carries risk. The course teaches skills and does not promise profits.</p>
      </section>
    </div>
  );
};

export default BookSessionView;
