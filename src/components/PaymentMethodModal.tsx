import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, MessageCircle, ShieldCheck, Sparkles, UserPlus, Clock3, Lock, Check } from 'lucide-react';

const OWNER = '923406671495';
const OWNER_DISPLAY = '03406671495';
const FEE = 100, MONTHLY = 10;
const MESSAGE = `Assalam o Alaikum, PrimePipFX Admin.\n\nI am interested in the PrimePipFX application. I am ready to pay the one-time fee of $${FEE}, and I understand that I will then pay $${MONTHLY} per month.\n\nKindly guide me on how to proceed with the payment. Thank you.`;
const waUrl = `https://wa.me/${OWNER}?text=${encodeURIComponent(MESSAGE)}`;
const track = (action: string) => { fetch('/api/public/payment/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => {}); };

/** Payment Method: everything goes through the admin on WhatsApp (no account numbers are published), plus the free 30-minute trial. */
export const PaymentMethodModal: React.FC<{ onClose: () => void; onCreateAccount?: () => void }> = ({ onClose, onCreateAccount }) => {
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) { sent.current = true; track('opened'); } }, []);
  return createPortal(
    <div className="fixed inset-0 z-[100002] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-md" onClick={onClose}>
      <div role="dialog" aria-label="Payment Method" onClick={(e) => e.stopPropagation()} className="relative w-full sm:max-w-md max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-emerald-400/30 bg-slate-950 text-slate-200 shadow-[0_0_80px_rgba(16,185,129,0.22)]">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[120%] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 z-20 rounded-full bg-slate-900/80 p-1.5 text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
        <div className="relative z-10 space-y-4 px-5 pb-6 pt-7">
          <div className="text-center">
            <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.25em] text-emerald-300"><Lock className="h-3 w-3" /> Payment Method</div>
            <h3 className="text-2xl font-black tracking-tight text-white">Get the full application</h3>
            <p className="mt-1 text-[12.5px] text-slate-400">Every tool, every chart, every category: unlocked.</p>
          </div>

          <div className="rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/20 via-slate-900 to-cyan-500/10 p-5">
            <div className="flex items-end justify-center gap-5">
              <div className="text-center"><div className="bg-gradient-to-b from-white to-emerald-200 bg-clip-text text-6xl font-black leading-none text-transparent">${FEE}</div><div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">one-time fee</div></div>
              <div className="pb-5 text-2xl font-black text-slate-600">+</div>
              <div className="text-center"><div className="text-4xl font-black leading-none text-cyan-300">${MONTHLY}</div><div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200">per month</div></div>
            </div>
            <p className="mt-3 text-center text-[11.5px] text-slate-300">Pay the ${FEE} once to start, then ${MONTHLY} every month to keep your access.</p>
          </div>

          <a href={waUrl} target="_blank" rel="noreferrer" data-testid="pay-whatsapp-open" onClick={() => track('whatsapp')}
            className="group flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-green-500 px-4 py-4 text-slate-950 shadow-[0_8px_32px_rgba(16,185,129,0.45)] transition hover:scale-[1.02] active:scale-[0.99]">
            <MessageCircle className="h-7 w-7 shrink-0" />
            <span className="text-left leading-tight"><span className="block text-[15px] font-black">Message the admin on WhatsApp</span><span className="block text-[12px] font-bold opacity-80">{OWNER_DISPLAY} · tap to start</span></span>
          </a>

          <ol className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-[12.5px]">
            {[
              ['Tap the button', 'A polite message is already written for you: you are interested and ready to pay $100 plus $10 per month.'],
              ['The admin replies personally', 'You are given the payment instructions in that chat, from this number only.'],
              ['Your access is activated', 'Once the payment is confirmed, the admin sets up your full access.'],
            ].map(([a, b], i) => (
              <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[12px] font-black text-slate-950">{i + 1}</span><span><b className="text-white">{a}.</b> <span className="text-slate-400">{b}</span></span></li>))}
          </ol>

          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11.5px] text-amber-100">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span><b>Stay safe:</b> pay only after you have talked to the admin on <b>{OWNER_DISPLAY}</b>. No account numbers are shown inside this app, and the admin never asks for your password or an OTP. Anyone sending payment details from another number is a scammer.</span>
          </div>

          {onCreateAccount && (
          <div className="relative overflow-hidden rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/15 to-slate-900 p-4">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-cyan-300"><Sparkles className="h-4 w-4" /> Not sure yet? Try it free</div>
            <p className="mt-1.5 text-[13px] text-slate-200">Create a free account and explore the <b>entire application for 30 minutes</b>: fundamentals, premium charts, tools and more.</p>
            <ul className="mt-2 space-y-1 text-[12px] text-slate-300">
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-400" /> Full access to every category</li>
              <li className="flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-emerald-400" /> 30 minutes, starts when you sign up</li>
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-400" /> Just a username and a password</li>
            </ul>
            <button type="button" data-testid="pay-create-account" onClick={() => { track('trial'); onClose(); onCreateAccount?.(); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 text-sm font-black text-slate-950 hover:bg-cyan-300 cursor-pointer"><UserPlus className="h-4 w-4" /> Create Account: free 30 minutes</button>
          </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
export default PaymentMethodModal;
