import React, { useEffect, useRef, useState } from 'react';
import { X, Copy, Check, ShieldCheck, ShieldAlert, Upload, MessageCircle, Smartphone, Bitcoin, Lock, BadgeCheck, Clock3, XCircle } from 'lucide-react';

type Field = { k: string; v: string };
type Account = { id: string; label: string; kind: 'mobile' | 'chat' | 'crypto'; fields: Field[] };
type Terms = { pay: { fee: number; monthly: number; payeeName: string; ownerWhatsapp: string }; accounts: Account[]; ref: string };
const LS = 'ppfx_payreq_v1';
const ICON = { mobile: Smartphone, chat: MessageCircle, crypto: Bitcoin } as const;
const inp = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400';
const wa = (n: string, t: string) => `https://wa.me/${n}?text=${encodeURIComponent(t)}`;

/** Shrink a phone screenshot to a small JPEG in the browser so upload is fast and fits the server limit. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('That file is not an image.')); i.src = url; });
    let w = img.naturalWidth, h = img.naturalHeight; const max = 1400; if (Math.max(w, h) > max) { const s = max / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    for (const q of [0.82, 0.7, 0.55, 0.4]) { const d = c.toDataURL('image/jpeg', q); if (d.length * 0.75 < 800_000) return d; }
    throw new Error('Screenshot is too large. Take a smaller screenshot.');
  } finally { URL.revokeObjectURL(url); }
}

const Row: React.FC<{ f: Field }> = ({ f }) => {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/70 px-3 py-2">
      <div className="min-w-0"><div className="text-[10px] uppercase tracking-wider text-slate-500">{f.k}</div><div className="break-all font-mono text-[13px] font-semibold text-white">{f.v}</div></div>
      <button type="button" aria-label={`Copy ${f.k}`} onClick={async () => { try { await navigator.clipboard.writeText(f.v); setOk(true); setTimeout(() => setOk(false), 1400); } catch { /* manual copy */ } }} className="shrink-0 rounded-md border border-slate-600 p-1.5 cursor-pointer hover:border-emerald-400">{ok ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-slate-300" />}</button>
    </div>
  );
};

export const PaymentMethodModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [t, setT] = useState<Terms | null>(null); const [loadErr, setLoadErr] = useState('');
  const [method, setMethod] = useState(''); const [checks, setChecks] = useState([false, false, false]);
  const [f, setF] = useState({ name: '', phone: '', whatsapp: '', txnId: '', amount: '', website: '' });
  const [shot, setShot] = useState(''); const [shotName, setShotName] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ id: string; key: string; ref: string } | null>(() => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch { return null; } });
  const [state, setState] = useState<{ status: string; adminNote?: string } | null>(null);
  const sent = useRef(false);
  useEffect(() => { fetch('/api/public/payment/methods', { cache: 'no-store' }).then((r) => r.json()).then(setT).catch(() => setLoadErr('Could not load payment details. Check your connection and reopen this screen.')); }, []);
  const interest = (m: string) => { fetch('/api/public/payment/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: m, name: f.name, whatsapp: f.whatsapp }) }).catch(() => {}); };
  useEffect(() => { if (t && !sent.current) { sent.current = true; interest('opened'); } /* eslint-disable-next-line */ }, [t]);
  const refresh = async (r = receipt) => { if (!r) return; try { const x = await fetch(`/api/public/payment/status/${r.id}`, { headers: { 'x-receipt-key': r.key } }); if (x.ok) setState(await x.json()); } catch { /* offline */ } };
  useEffect(() => { void refresh(); /* eslint-disable-next-line */ }, [receipt]);

  const acct = t?.accounts.find((a) => a.id === method);
  const allChecked = checks.every(Boolean);
  const buyMsg = `Hello PrimePipFX, I would like to purchase the application ($${t?.pay.fee ?? 100} one-time, then $${t?.pay.monthly ?? 10}/month). Please confirm the payment details before I pay.`;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!t) return; setErr('');
    if (!method) return setErr('Choose how you paid.'); if (!shot) return setErr('Upload your payment screenshot.');
    setBusy(true);
    try {
      const r = await fetch('/api/public/payment/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, method, ref: t.ref, screenshot: shot }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not submit.');
      const rc = { id: j.id, key: j.key, ref: j.ref }; localStorage.setItem(LS, JSON.stringify(rc)); setReceipt(rc);
    } catch (x: any) { setErr(x.message); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Payment Method" onClick={(e) => e.stopPropagation()} className="relative w-full sm:max-w-lg max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-emerald-500/20 bg-gradient-to-b from-slate-900 to-slate-950 text-slate-200 shadow-[0_0_60px_rgba(16,185,129,0.12)]">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-slate-950/90 px-5 py-3 backdrop-blur">
          <div className="flex items-center gap-2"><Lock className="h-4 w-4 text-emerald-400" /><h3 className="text-sm font-black uppercase tracking-widest text-white">Payment Method</h3></div>
          <button type="button" aria-label="Close" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 px-5 pb-6 pt-2 text-sm">
          {loadErr && <p className="text-rose-300">{loadErr}</p>}
          {!t && !loadErr && <p className="py-10 text-center text-slate-400">Loading secure payment details…</p>}
          {t && receipt && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              {state?.status === 'approved' ? <BadgeCheck className="mx-auto h-10 w-10 text-emerald-400" /> : state?.status === 'rejected' ? <XCircle className="mx-auto h-10 w-10 text-rose-400" /> : <Clock3 className="mx-auto h-10 w-10 text-amber-300" />}
              <div className="mt-2 text-base font-black text-white">{state?.status === 'approved' ? 'Payment approved' : state?.status === 'rejected' ? 'Payment could not be verified' : 'Submitted: waiting for admin verification'}</div>
              <div className="mt-1 text-[12px] text-slate-300">Your reference: <b className="font-mono text-emerald-300">{receipt.ref}</b></div>
              <p className="mt-2 text-[12px] text-slate-300">{state?.status === 'approved' ? 'The admin will message you on WhatsApp with your access details.' : state?.status === 'rejected' ? (state.adminNote || 'Please message the admin on WhatsApp with your reference.') : 'The admin checks that the money really arrived, then approves and messages you on WhatsApp. Nothing is activated automatically.'}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => refresh()} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold cursor-pointer">Refresh status</button>
                <a href={wa(t.pay.ownerWhatsapp, `Hello PrimePipFX, my payment reference is ${receipt.ref}. Please verify it.`)} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950">Message admin with my reference</a>
                <button type="button" onClick={() => { localStorage.removeItem(LS); setReceipt(null); setState(null); }} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 cursor-pointer">New request</button>
              </div>
            </div>
          )}
          {t && !receipt && (<>
            <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-cyan-500/10 p-4">
              <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">Subscription terms</div>
              <div className="mt-1 flex items-end gap-4"><div><div className="text-4xl font-black text-white">${t.pay.fee}</div><div className="text-[11px] text-slate-400">one-time activation fee</div></div><div className="pb-1 text-slate-500">then</div><div><div className="text-3xl font-black text-cyan-300">${t.pay.monthly}</div><div className="text-[11px] text-slate-400">every month</div></div></div>
              <p className="mt-2 text-[12px] text-slate-300">Pay the ${t.pay.fee} first. Your access is activated by the admin after the payment is verified. The ${t.pay.monthly} monthly charge starts after that.</p>
            </div>
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] text-amber-100">
              <div className="mb-1 flex items-center gap-1.5 font-bold"><ShieldAlert className="h-4 w-4" /> Anti-scam: pay only after you are 100% sure</div>
              <ul className="list-disc space-y-0.5 pl-4 text-amber-100/90">
                <li>Pay only to the accounts shown on this screen or sent by the admin on that WhatsApp number, and only when the account title reads <b>{t.pay.payeeName}</b>.</li>
                <li>The admin never asks for your password, PIN or an OTP. Bank details are valid only from the admin WhatsApp 03406671495 shown here; any other number is a scam.</li>
                <li>Not sure? Tap the button below and ask the admin on WhatsApp <b>before</b> you pay.</li>
              </ul>
              <a href={wa(t.pay.ownerWhatsapp, buyMsg)} onClick={() => interest('whatsapp')} target="_blank" rel="noreferrer" className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"><MessageCircle className="h-4 w-4" /> I would like to purchase: confirm on WhatsApp</a>
            </div>
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-400">1 · Choose how you will pay</div>
              <div className="grid grid-cols-3 gap-2">
                {t.accounts.map((a) => { const I = ICON[a.kind]; const on = method === a.id; return (
                  <button key={a.id} type="button" data-testid={`pay-method-${a.id}`} onClick={() => { setMethod(a.id); interest(a.id); }} className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center text-[12px] font-bold cursor-pointer transition ${on ? 'border-emerald-400 bg-emerald-500/15 text-white shadow-[0_0_20px_rgba(16,185,129,0.25)]' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'}`}><I className="h-5 w-5" />{a.id === 'whatsapp' ? 'WhatsApp' : a.label.split(' ')[0]}</button>); })}
              </div>
            </div>
            {acct && acct.kind === 'chat' && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 to-slate-900 p-4">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-300"><ShieldCheck className="h-4 w-4" /> Pay safely through the admin on WhatsApp</div>
                <ol className="space-y-2 text-[12.5px] text-slate-200">
                  {['Tap the button and send the message to the admin.', 'The admin replies in that chat with the bank details for your payment.', 'You pay, then upload the screenshot below with your reference.'].map((x, i) => (<li key={i} className="flex gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-black text-slate-950">{i + 1}</span><span>{x}</span></li>))}
                </ol>
                <a href={wa(t.pay.ownerWhatsapp, `${buyMsg} My payment reference is ${t.ref}.`)} onClick={() => interest('whatsapp')} target="_blank" rel="noreferrer" data-testid="pay-whatsapp-open" className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-black text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:bg-emerald-400"><MessageCircle className="h-5 w-5" /> Message admin on WhatsApp · {acct.fields[0].v}</a>
                <Row f={{ k: 'Your payment reference: put it in your message / transfer note', v: t.ref }} />
                <p className="text-[11.5px] text-slate-400">Amount: <b className="text-white">${t.pay.fee}</b>. Only pay to bank details the admin sends you from <b>{acct.fields[0].v}</b> inside this chat, with the title <b>{t.pay.payeeName}</b>.</p>
              </div>
            )}
            {acct && acct.kind !== 'chat' && (
              <div className="space-y-2 rounded-2xl border border-slate-700 bg-slate-900/70 p-3">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-300"><ShieldCheck className="h-4 w-4" /> Official {acct.label} account</div>
                {acct.fields.map((fl) => <Row key={fl.k} f={fl} />)}
                <Row f={{ k: 'Your payment reference: write this in the transfer note', v: t.ref }} />
                {acct.kind === 'crypto' && <p className="text-[11.5px] text-rose-200">Send only USDT on the TRC-20 (TRON) network. Any other network is lost permanently.</p>}
                <p className="text-[11.5px] text-slate-400">Amount: <b className="text-white">${t.pay.fee}</b> (or the equivalent in PKR at the rate the admin confirms on WhatsApp).</p>
              </div>
            )}
            {acct && (
              <div className="space-y-1.5 rounded-xl border border-slate-800 p-3 text-[12px]">
                {['The account title matches WAHAB ZAFAR (or the Binance/TRC-20 details match exactly, or the admin sent them on WhatsApp).', 'I am on the real PrimePipFX app, and nobody sent me different payment details.', 'I will upload the real screenshot of my own payment below.'].map((c, i) => (
                  <label key={i} className="flex cursor-pointer items-start gap-2"><input type="checkbox" className="mt-0.5 accent-emerald-500" checked={checks[i]} onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.checked : x)))} /><span>{c}</span></label>))}
              </div>
            )}
            {acct && allChecked && (
              <form onSubmit={submit} className="space-y-2 rounded-2xl border border-emerald-500/30 bg-slate-900/60 p-3">
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">2 · I have paid: send proof for verification</div>
                <input className={inp} placeholder="Your full name" required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                <input className={inp} placeholder="Your phone number" inputMode="tel" required maxLength={20} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                <input className={inp} placeholder="Your WhatsApp number (the admin will message you here)" inputMode="tel" required maxLength={20} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />
                <div className="grid grid-cols-2 gap-2"><input className={inp} placeholder="Transaction ID (if any)" maxLength={60} value={f.txnId} onChange={(e) => setF({ ...f, txnId: e.target.value })} /><input className={inp} placeholder="Amount you sent" maxLength={20} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
                <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-600 bg-slate-950/60 p-3 hover:border-emerald-400">
                  <Upload className="h-5 w-5 text-emerald-300" /><span className="min-w-0 flex-1 truncate text-[12.5px]">{shotName || 'Upload payment screenshot (JPG / PNG)'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; setErr(''); try { setShot(await shrink(file)); setShotName(file.name); } catch (x: any) { setShot(''); setShotName(''); setErr(x.message); } }} />
                </label>
                {shot && <img src={shot} alt="Payment screenshot preview" className="max-h-40 w-full rounded-lg object-contain bg-black" />}
                {err && <p className="text-xs text-rose-300">{err}</p>}
                <button disabled={busy} className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-black text-slate-950 disabled:opacity-60 cursor-pointer">{busy ? 'Submitting securely…' : 'Submit for admin verification'}</button>
                <p className="text-center text-[11px] text-slate-500">Sent over HTTPS. Your request shows in the admin panel and nothing is activated until the admin approves it.</p>
              </form>
            )}
          </>)}
        </div>
      </div>
    </div>
  );
};
export default PaymentMethodModal;
