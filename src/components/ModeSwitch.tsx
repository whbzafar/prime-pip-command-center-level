import React from 'react';
import { AppMode, setAppMode, useAppMode } from '../utils/appMode';

/** Clearly visible Basic / Pro switch. Shown next to the logo on every screen size. */
export const ModeSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const mode = useAppMode();
  const opt = (m: AppMode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === m}
      data-testid={`mode-${m}`}
      onClick={() => setAppMode(m)}
      className={`px-2.5 py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-wider rounded-full transition ${mode === m ? (m === 'pro' ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-black shadow' : 'bg-sky-400 text-black shadow') : 'text-slate-300 hover:text-white'}`}
    >{label}</button>
  );
  return (
    <div role="radiogroup" aria-label="Switch between Basic and Pro mode" title="Basic shows the 15 core tools. Pro shows everything." className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border border-white/20 bg-slate-950/90 p-0.5 ${className}`}>
      {opt('basic', 'Basic')}{opt('pro', 'Pro')}
    </div>
  );
};
