import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Lock } from 'lucide-react';

/** Shown when anybody but the admin tries to open an admin category, whichever button or link they used. */
export const AdminOnlyNotice: React.FC<{ tab: string; onClose: () => void }> = ({ tab, onClose }) => {
  const ok = useRef<HTMLButtonElement>(null); const prime = tab !== 'ADMIN';
  useEffect(() => {
    ok.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div role="alertdialog" aria-labelledby="admin-only-title" aria-describedby="admin-only-text" data-testid="admin-only" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#080c16] p-5 text-center shadow-2xl shadow-black/60">
        <Lock className="mx-auto h-6 w-6 text-amber-300" aria-hidden />
        <h2 id="admin-only-title" className="mt-3 text-[16px] font-bold text-slate-50">Only the admin can open this</h2>
        <p id="admin-only-text" className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
          {prime ? 'The Prime Agent category is private. Prime himself still helps you: use the Prime button on any page to ask, read a chart or build something.' : 'This part of the terminal is private.'}
        </p>
        <button ref={ok} type="button" onClick={onClose} className="mt-4 w-full rounded-xl bg-emerald-500 py-2.5 text-[13px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer">OK</button>
      </div>
    </div>, document.body);
};
