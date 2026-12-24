import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarSearch, Loader2, Radio } from 'lucide-react';
import { EARLIEST, jumpProblem, parseJump, STEPS, stepBack, toDateInput } from './jumpDates';
import type { JumpView } from './ProChartPane';

/** "Go to date": choose a day (and a time, if wanted) and the chart opens there. "Live" returns to the newest candle. */
export const DateJump: React.FC<{
  view: JumpView | undefined; many: boolean; all: boolean; onAll: (v: boolean) => void; onJump: (at: number | null) => void; host: HTMLElement | null;
}> = ({ view, many, all, onAll, onJump, host }) => {
  const [open, setOpen] = useState(false); const [date, setDate] = useState(''); const [time, setTime] = useState(''); const [problem, setProblem] = useState<string | null>(null);
  const btn = useRef<HTMLButtonElement>(null); const box = useRef<HTMLDivElement>(null); const [pos, setPos] = useState({ left: 0, top: 0 });
  const at = view?.at ?? null;
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const r = btn.current?.getBoundingClientRect(); const w = Math.min(320, window.innerWidth - 16);
    if (r) setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 6 });
    const start = at ?? Date.now(); setDate(d => d || toDateInput(start)); setProblem(null); setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    const moved = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc, true); window.addEventListener('scroll', moved, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true); window.removeEventListener('scroll', moved, true); };
  }, [open]);
  const go = (to: number | null) => { const p = jumpProblem(to); if (p) { setProblem(p); return; } setProblem(null); setOpen(false); onJump(to); };
  const label = at === null ? 'Go to date' : new Date(at).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const field = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-[13px] text-slate-100 outline-none focus:border-cyan-400 [color-scheme:dark]';
  return <>
    <button ref={btn} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" data-testid="unl-date-open"
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-mono-code font-bold cursor-pointer ${at === null ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20' : 'border-amber-400/60 bg-amber-400/10 text-amber-100'}`}>
      {view?.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CalendarSearch className="h-3.5 w-3.5" />} {label}
    </button>
    {at !== null && <button type="button" onClick={() => onJump(null)} data-testid="unl-date-live"
      className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-mono-code font-bold text-emerald-200 cursor-pointer hover:bg-emerald-500/20"><Radio className="h-3.5 w-3.5" /> Live</button>}
    {open && createPortal(
      <div ref={box} role="dialog" aria-label="Go to date" data-testid="unl-date-box" style={{ left: pos.left, top: pos.top, width: 'min(320px, calc(100vw - 16px))' }}
        className="fixed z-[2147483600] rounded-2xl border border-slate-700 bg-slate-900 p-3.5 text-slate-200 shadow-2xl shadow-black/60">
        <form onSubmit={e => { e.preventDefault(); go(parseJump(date, time)); }} className="space-y-3">
          <div className="grid grid-cols-[1fr_104px] gap-2">
            <label className="space-y-1 text-[11px] text-slate-400">Date<input autoFocus type="date" value={date} min={EARLIEST} max={toDateInput(Date.now())} onChange={e => { setDate(e.target.value); setProblem(null); }} className={field} data-testid="unl-date" /></label>
            <label className="space-y-1 text-[11px] text-slate-400">Time (UTC)<input type="time" value={time} onChange={e => setTime(e.target.value)} className={field} data-testid="unl-time" /></label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">{STEPS.map(s => <button key={s.id} type="button" onClick={() => { const t = stepBack(Date.now(), s.id); setDate(toDateInput(t)); setTime(''); go(t); }}
            className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1.5 text-[11.5px] text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer">{s.label}</button>)}</div>
          {many && <label className="flex items-center gap-2 text-[12px] text-slate-300 cursor-pointer"><input type="checkbox" checked={all} onChange={e => onAll(e.target.checked)} className="h-4 w-4 accent-cyan-400" /> Move every chart to this date</label>}
          {problem && <p role="alert" className="text-[12px] text-rose-300">{problem}</p>}
          <button type="submit" data-testid="unl-date-go" className="w-full rounded-lg bg-cyan-400 px-3 py-2 text-[13px] font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer">Open this date</button>
        </form>
      </div>, host || document.body)}
  </>;
};
