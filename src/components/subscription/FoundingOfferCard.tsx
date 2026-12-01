import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown, MessageCircle, ShieldCheck } from 'lucide-react';
import { ACCESS_FEE, MONTHLY_FEE, OWNER_WHATSAPP_DISPLAY, foundingWaLink } from '../../config/pricing';
import { PaymentMethodModal } from '../PaymentMethodModal';

const track = (action: string) => { fetch('/api/public/payment/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => {}); };
const POINTS = ['Every chart, tool and category unlocked', 'Fundamentals, backtesting, premium TradingView', 'Pay on WhatsApp: no card details in the app', 'No auto-charge: renew monthly only if you want to'];

interface Props { className?: string; onCreateAccount?: () => void; /** Opens the full subscription page instead of the payment steps, when the host app has one. */ onSubscribe?: () => void }

/** The main offer: $100 once + $10 per month. "Subscribe" opens the payment steps (WhatsApp checkout with the admin). */
export const FoundingOfferCard: React.FC<Props> = ({ className = '', onCreateAccount, onSubscribe }) => {
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="founding-offer" className={`ppfx-sbt-glow relative overflow-hidden rounded-2xl border border-emerald-300/60 bg-gradient-to-br from-emerald-500/25 via-slate-950 to-cyan-500/20 p-3.5 text-center ${className}`}>
      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-950"><Crown className="h-3 w-3" /> Founding offer · live now</div>
      <h3 className="mt-2 text-sm font-black leading-snug text-white sm:text-base">The full PrimePipFX Command Center</h3>
      <div className="mt-2 flex items-end justify-center gap-3">
        <div><div className="bg-gradient-to-b from-white to-emerald-200 bg-clip-text text-4xl font-black leading-none text-transparent">${ACCESS_FEE}</div><div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">one-time</div></div>
        <div className="pb-4 text-lg font-black text-slate-500">+</div>
        <div><div className="text-3xl font-black leading-none text-cyan-300">${MONTHLY_FEE}</div><div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">per month</div></div>
      </div>
      <ul className="mx-auto mt-2.5 grid max-w-md gap-1 text-left text-[11.5px] text-slate-200 sm:grid-cols-2">
        {POINTS.map((t) => <li key={t} className="flex items-start gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />{t}</li>)}
      </ul>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button type="button" data-testid="founding-subscribe" onClick={() => { track('opened'); if (onSubscribe) onSubscribe(); else setOpen(true); }}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 py-2.5 text-sm font-black uppercase tracking-wider text-slate-950 shadow-[0_6px_24px_rgba(16,185,129,0.4)] hover:brightness-110">
          <Crown className="h-4 w-4" /> Subscribe
        </button>
        <a href={foundingWaLink()} target="_blank" rel="noopener noreferrer" onClick={() => track('whatsapp')}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-300/50 bg-emerald-400/10 py-2.5 text-xs font-bold text-emerald-100 hover:bg-emerald-400/20">
          <MessageCircle className="h-4 w-4" /> WhatsApp {OWNER_WHATSAPP_DISPLAY}
        </a>
      </div>
      <p className="mt-2 flex items-center justify-center gap-1 text-[10.5px] text-slate-400"><ShieldCheck className="h-3 w-3" /> Account activated after the admin verifies your payment.</p>
      {open && createPortal(<PaymentMethodModal onClose={() => setOpen(false)} onCreateAccount={onCreateAccount} />, document.body)}
    </div>
  );
};
