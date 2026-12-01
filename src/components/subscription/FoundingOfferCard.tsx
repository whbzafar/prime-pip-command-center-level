import React, { useState } from 'react';
import { Crown, ChevronRight } from 'lucide-react';
import { ACCESS_FEE, MONTHLY_FEE } from '../../config/pricing';
import { PaymentMethodModal } from '../PaymentMethodModal';

const track = (action: string) => { fetch('/api/public/payment/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => {}); };

interface Props { className?: string; onCreateAccount?: () => void; /** Opens the full subscription page instead of the details window, when the host app has one. */ onSubscribe?: () => void }

/** Compact announcement (same look as the old SBT banner). One tap opens the full details and the WhatsApp checkout. */
export const FoundingOfferCard: React.FC<Props> = ({ className = '', onCreateAccount, onSubscribe }) => {
  const [open, setOpen] = useState(false);
  const go = () => { track('opened'); if (onSubscribe) onSubscribe(); else setOpen(true); };
  return (
    <div className={className}>
      <button type="button" data-testid="founding-offer" onClick={go} aria-label="Founding offer: $100 one-time plus $10 per month. Tap for details"
        className="ppfx-sbt-glow relative w-full cursor-pointer overflow-hidden rounded-2xl border border-emerald-300/60 bg-gradient-to-r from-emerald-500/25 via-slate-950/95 to-cyan-500/20 px-3 py-3 text-center transition hover:brightness-110 active:scale-[0.99]">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-[12px] text-slate-100 sm:text-[13px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-slate-950"><Crown className="h-3 w-3" /> FOUNDING OFFER</span>
          <span><strong className="text-white">Full Command Center</strong> — <strong className="text-sm text-emerald-300">${ACCESS_FEE}</strong> one-time + <strong className="text-sm text-cyan-300">${MONTHLY_FEE}</strong>/month</span>
        </div>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-400/15 px-4 py-1.5 text-xs font-bold text-emerald-100">
          Subscribe &amp; see all details <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </button>
      {open && <PaymentMethodModal onClose={() => setOpen(false)} onCreateAccount={onCreateAccount} />}
    </div>
  );
};
