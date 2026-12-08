import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, X, Minus, Search, ChevronDown, Lock, Sparkles, GraduationCap } from 'lucide-react';
import { GUIDE, GUIDE_BENEFITS, GUIDE_GROUPS, GUIDE_INTRO, GUIDE_NOTE, GUIDE_STEPS, type GuideEntry } from '../data/platformGuide';

type Lang = 'en' | 'ur';
const LS = 'ppfx_guide_lang';
const GROUPS: GuideEntry['group'][] = ['start', 'core', 'intel', 'mind', 'tools'];
const T = {
  en: { open: 'Guide', title: 'Terminal Guide', search: 'Search any feature…', benefits: 'What you gain', steps: 'How to start', all: 'Every category and function', min: 'Minimise', close: 'Close', locked: 'Subscription needed', none: 'Nothing matches your search.', expand: 'Open all', collapse: 'Close all', mini: 'Guide (minimised) — tap to open' },
  ur: { open: 'گائیڈ', title: 'ٹرمینل گائیڈ', search: 'کوئی بھی فیچر تلاش کریں…', benefits: 'آپ کو کیا فائدہ ہوگا', steps: 'شروع کیسے کریں', all: 'ہر کیٹگری اور فنکشن', min: 'چھوٹا کریں', close: 'بند کریں', locked: 'سبسکرپشن درکار', none: 'آپ کی تلاش سے کچھ نہیں ملا۔', expand: 'سب کھولیں', collapse: 'سب بند کریں', mini: 'گائیڈ (چھوٹی) — کھولنے کے لیے دبائیں' },
};

/** Prominent "Guide" button for the sign-in screen. Opens a full overlay that can be minimised to a chip or closed. */
export const PlatformGuideButton: React.FC = () => {
  const [state, setState] = useState<'closed' | 'open' | 'min'>('closed');
  const [lang, setLang] = useState<Lang>(() => { try { return localStorage.getItem(LS) === 'ur' ? 'ur' : 'en'; } catch { return 'en'; } });
  useEffect(() => { try { localStorage.setItem(LS, lang); } catch { /* ignore */ } }, [lang]);
  return (
    <>
      <button type="button" data-testid="login-guide-link" onClick={() => setState('open')} className="relative z-10 mt-3 flex w-full items-center justify-center gap-2.5 rounded-2xl border border-cyan-300/50 bg-gradient-to-r from-cyan-500/20 via-sky-500/15 to-indigo-500/20 px-4 py-3 text-sm font-black uppercase tracking-wider text-cyan-100 shadow-lg shadow-cyan-500/10 hover:from-cyan-500/30 cursor-pointer">
        <BookOpen className="h-5 w-5" /> Guide · گائیڈ <span className="rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-cyan-300">EN · اردو</span>
      </button>
      {state === 'open' && <GuideOverlay lang={lang} setLang={setLang} onMinimise={() => setState('min')} onClose={() => setState('closed')} />}
      {state === 'min' && createPortal(
        <button type="button" data-testid="guide-minimised" onClick={() => setState('open')} className="fixed bottom-4 right-4 z-[100003] flex items-center gap-2 rounded-full border border-cyan-400/60 bg-slate-950/95 px-4 py-2.5 text-xs font-bold text-cyan-200 shadow-2xl cursor-pointer" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
          <BookOpen className="h-4 w-4" /> {T[lang].mini}
          <span role="button" aria-label={T[lang].close} onClick={(e) => { e.stopPropagation(); setState('closed'); }} className="ml-1 rounded-full p-0.5 hover:bg-slate-800"><X className="h-3.5 w-3.5" /></span>
        </button>, document.body)}
    </>
  );
};

const GuideOverlay: React.FC<{ lang: Lang; setLang: (l: Lang) => void; onMinimise: () => void; onClose: () => void }> = ({ lang, setLang, onMinimise, onClose }) => {
  const t = T[lang]; const ur = lang === 'ur';
  const [q, setQ] = useState(''); const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const needle = q.trim().toLowerCase();
  const list = useMemo(() => GUIDE.filter((g) => !needle || [g.en.name, g.en.what, ...g.en.items, g.ur.name, g.ur.what, ...g.ur.items].join(' ').toLowerCase().includes(needle)), [needle]);
  const toggle = (id: string) => setOpenIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOpen = list.length > 0 && list.every((g) => openIds.has(g.id));
  return createPortal(
    <div className="fixed inset-0 z-[100003] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm" onClick={onMinimise} role="presentation">
      <div ref={box} role="dialog" aria-modal="true" aria-label={t.title} data-testid="guide-overlay" onClick={(e) => e.stopPropagation()} dir={ur ? 'rtl' : 'ltr'}
        className={`flex h-[94vh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-700 bg-slate-950 text-slate-200 shadow-2xl sm:h-[88vh] sm:max-w-3xl sm:rounded-3xl ${ur ? 'font-urdu' : ''}`} style={ur ? { fontFamily: "'Noto Nastaliq Urdu','Jameel Noori Nastaleeq','Segoe UI',serif", lineHeight: 2 } : undefined}>
        <div className="flex items-center gap-2 border-b border-slate-800 bg-gradient-to-r from-cyan-500/15 to-indigo-500/10 px-4 py-3" dir="ltr">
          <GraduationCap className="h-5 w-5 text-cyan-300" /><h2 className="flex-1 truncate text-base font-black text-white">{t.title}</h2>
          <div className="inline-flex overflow-hidden rounded-lg border border-slate-700 text-xs">{(['en', 'ur'] as const).map((l) => <button key={l} type="button" onClick={() => setLang(l)} className={`px-3 py-1.5 cursor-pointer ${lang === l ? 'bg-cyan-500 font-bold text-slate-950' : 'text-slate-300'}`}>{l === 'en' ? 'English' : 'اردو'}</button>)}</div>
          <button type="button" aria-label={t.min} title={t.min} data-testid="guide-minimise" onClick={onMinimise} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"><Minus className="h-5 w-5" /></button>
          <button type="button" aria-label={t.close} title={t.close} data-testid="guide-close" onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4">
            <div className="text-lg font-black text-white">{GUIDE_INTRO[lang].title}</div>
            <p className="mt-1 text-sm text-slate-300">{GUIDE_INTRO[lang].lead}</p>
          </div>
          <h3 className="mt-6 flex items-center gap-2 text-sm font-black uppercase tracking-widest text-emerald-300"><Sparkles className="h-4 w-4" />{t.benefits}</h3>
          <div className="mt-3 space-y-3" data-testid="guide-benefits">{GUIDE_BENEFITS.map((b, i) => { const L = b[lang]; return (
            <div key={i} className={`relative overflow-hidden rounded-2xl border p-4 ${i === 0 ? 'border-amber-400/50 bg-gradient-to-br from-amber-400/15 via-amber-400/5 to-transparent' : 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 to-transparent'}`}>
              <div className="flex gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl ${i === 0 ? 'bg-amber-400/20' : 'bg-emerald-500/15'}`} aria-hidden>{b.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-[11px] font-black text-slate-500" dir="ltr">{String(i + 1).padStart(2, '0')}</span>{i === 0 && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950" dir="ltr">★ {ur ? 'سب سے پہلے' : 'Flagship'}</span>}</div>
                  <div className="mt-0.5 text-[15px] font-black leading-snug text-white">{L.t}</div>
                  <p className="mt-1 text-sm text-slate-300">{L.d}</p>
                  {L.list && <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">{L.list.map((m, k) => <li key={k} className="flex gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[12.5px] text-slate-200"><span className="mt-0.5 text-emerald-300">✓</span><span>{m}</span></li>)}</ol>}
                </div>
              </div>
            </div>); })}</div>
          <h3 className="mt-5 text-sm font-black uppercase tracking-wide text-amber-300">{t.steps}</h3>
          <ol className="mt-2 space-y-2">{GUIDE_STEPS.map((s, i) => <li key={i} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-sm"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-slate-950">{i + 1}</span><span>{s[lang]}</span></li>)}</ol>
          <h3 className="mt-6 text-sm font-black uppercase tracking-wide text-cyan-300">{t.all}</h3>
          <div className="sticky top-0 z-10 -mx-1 mt-2 flex gap-2 bg-slate-950/95 px-1 py-2">
            <label className="relative flex-1"><Search className={`pointer-events-none absolute top-2.5 h-4 w-4 text-slate-500 ${ur ? 'right-3' : 'left-3'}`} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className={`w-full rounded-xl border border-slate-700 bg-slate-900 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400 ${ur ? 'pr-9 pl-3' : 'pl-9 pr-3'}`} /></label>
            <button type="button" onClick={() => setOpenIds(allOpen ? new Set() : new Set(list.map((g) => g.id)))} className="rounded-xl border border-slate-700 px-3 text-xs text-slate-200 hover:border-cyan-400 cursor-pointer">{allOpen ? t.collapse : t.expand}</button>
          </div>
          {!list.length && <p className="py-6 text-center text-sm text-slate-500">{t.none}</p>}
          {GROUPS.map((gr) => { const rows = list.filter((g) => g.group === gr); if (!rows.length) return null; return (
            <div key={gr} className="mt-3">
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-500">{GUIDE_GROUPS[gr][lang]}</div>
              <div className="space-y-2">{rows.map((g) => { const L = g[lang]; const open = openIds.has(g.id) || !!needle; return (
                <div key={g.id} data-guide-id={g.id} className="rounded-2xl border border-slate-800 bg-slate-900/50">
                  <button type="button" onClick={() => toggle(g.id)} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-start cursor-pointer">
                    <span className="flex-1"><span className="block text-sm font-bold text-white">{L.name}{g.locked && <Lock className="mx-2 inline h-3 w-3 text-amber-400" aria-label={t.locked} />}</span><span className="block text-xs text-slate-400">{L.what}</span></span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && <ul className="space-y-1.5 border-t border-slate-800 px-4 py-3 text-sm text-slate-300" style={{ listStyle: 'disc', paddingInlineStart: '1.75rem' }}>{L.items.map((it, i) => <li key={i}>{it}</li>)}</ul>}
                </div>); })}</div>
            </div>); })}
          <p className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">{GUIDE_NOTE[lang]}</p>
        </div>
      </div>
    </div>, document.body);
};
export default PlatformGuideButton;
