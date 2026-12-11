import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../../utils/authClient';

interface St { ok: boolean; state: 'off' | 'connecting' | 'qr' | 'open'; qr: string; me: string; queue: number; sent: number; failed: number; skipped: number; lastSentAt: number; lastError: string; storage: string; linked: boolean; recipients: { name: string; number: string; kind: string }[]; log: { at: number; to: string; what: string; ok: boolean; note?: string }[] }
const H = (): Record<string, string> => { const t = getStoredToken(); return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }; };

/** Admin → WhatsApp: link the sending number once (QR code), send yourself a test, see who gets the setup alerts and what was delivered. */
export const WhatsAppPanel: React.FC = () => {
  const [st, setSt] = useState<St | null>(null); const [msg, setMsg] = useState(''); const [num, setNum] = useState('03406671495'); const [busy, setBusy] = useState(false); const [img, setImg] = useState('');
  const load = useCallback(async () => { try { const r = await fetch('/api/admin/whatsapp/status', { headers: H(), cache: 'no-store' }); const j = await r.json(); if (j.ok) setSt(j); } catch { /* retry on next tick */ } }, []);
  useEffect(() => { void load(); const t = window.setInterval(load, st?.state === 'qr' || st?.state === 'connecting' ? 2500 : 8000); return () => window.clearInterval(t); }, [load, st?.state]);
  const post = async (path: string, body?: unknown) => {
    setBusy(true); setMsg('');
    try {
      const r = await fetch(`/api/admin/whatsapp/${path}`, { method: 'POST', headers: H(), body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) setMsg(`❌ ${j.error || 'WhatsApp did not respond. Please try again.'}`);
      else if (path === 'test') setMsg(`✅ Test queued for ${j.to} (${j.sample}). Check the delivery log for the send result.`);
      else if (path === 'logout') setMsg('WhatsApp unlinked.');
      await load();
    } catch { setMsg('The server could not be reached. Please try again.'); }
    finally { setBusy(false); }
  };
  const preview = async () => { setImg(''); try { const r = await fetch('/api/admin/whatsapp/preview.png', { headers: H() }); if (!r.ok) throw new Error(await r.text()); setImg(URL.createObjectURL(await r.blob())); } catch (e: any) { setMsg(`❌ ${String(e?.message || e)}`); } };
  const badge = !st ? '…' : st.state === 'open' ? '🟢 Linked and sending' : st.state === 'qr' ? '📱 Waiting for the QR scan' : st.state === 'connecting' ? '⏳ Connecting…' : '⚪ Not linked';
  return (
    <div className="space-y-4 text-slate-100" data-testid="whatsapp-panel">
      <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3"><h3 className="text-base font-bold">WhatsApp setup alerts</h3><span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold">{badge}{st?.me ? ` · ${st.me}` : ''}</span></div>
        <p className="text-xs text-slate-400">Every new Trade setup (Level activated or Level model ready) is sent automatically to the WhatsApp of every active member who gave a number, and to you, with a chart picture showing the model, level, zone, entry, stop loss and take profit. Numbers added by future subscribers are included on their own.</p>
        {st?.state !== 'open' && (
          <div className="space-y-2">
            <p className="text-xs text-amber-200">Step 1: press “Link WhatsApp”. Step 2: on the phone whose number will send the alerts open WhatsApp → Settings → Linked devices → Link a device, and scan the code. This is needed only once. A dedicated number is safest.</p>
            <button type="button" disabled={busy || st?.state === 'connecting' || st?.state === 'qr'} onClick={() => void post('connect')} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold hover:bg-emerald-500 disabled:opacity-50" data-testid="wa-connect">Link WhatsApp</button>
            {st?.qr && <img src={st.qr} alt="WhatsApp link code" className="h-64 w-64 rounded-lg bg-white p-2" data-testid="wa-qr" />}
          </div>
        )}
        {st?.state === 'open' && (
          <div className="flex flex-wrap items-center gap-2">
            <input value={num} onChange={(e) => setNum(e.target.value)} className="w-44 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm" aria-label="Test number" />
            <button type="button" disabled={busy} onClick={() => void post('test', { number: num })} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold hover:bg-sky-500 disabled:opacity-50" data-testid="wa-test">Send me a test setup</button>
            <button type="button" onClick={() => void preview()} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-bold hover:bg-slate-600">Preview the picture</button>
            <button type="button" disabled={busy} onClick={() => { if (window.confirm('Unlink WhatsApp? Alerts stop until you link again.')) void post('logout'); }} className="rounded-lg bg-rose-800 px-3 py-2 text-xs font-bold hover:bg-rose-700">Unlink</button>
          </div>
        )}
        {msg && <div className="text-sm font-semibold">{msg}</div>}
        {st?.lastError && st.state !== 'open' && <div className="text-xs text-rose-300">{st.lastError}</div>}
        {img && <img src={img} alt="Setup picture preview" className="max-w-full rounded-lg border border-slate-700" />}
        {st && <div className="text-xs text-slate-400">Sent {st.sent} · failed {st.failed} · not on WhatsApp {st.skipped} · waiting {st.queue} · login kept in the {st.storage}</div>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4"><h4 className="mb-2 text-sm font-bold">Who receives alerts ({st?.recipients.length ?? 0})</h4><div className="max-h-72 overflow-auto text-xs">{(st?.recipients || []).map((r, i) => <div key={i} className="flex justify-between border-b border-slate-800 py-1"><span>{r.name || '—'} {r.kind === 'owner' && <b className="text-amber-300">(owner)</b>}</span><span className="font-mono text-slate-400">{r.number}</span></div>)}{!st?.recipients.length && <div className="text-slate-500">No numbers yet.</div>}</div></div>
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4"><h4 className="mb-2 text-sm font-bold">Delivery log</h4><div className="max-h-72 overflow-auto text-xs">{(st?.log || []).map((l, i) => <div key={i} className="flex justify-between gap-2 border-b border-slate-800 py-1"><span>{l.ok ? '✅' : '❌'} {l.what}</span><span className="font-mono text-slate-400">{l.to} · {new Date(l.at).toLocaleTimeString()}{l.note ? ` · ${l.note}` : ''}</span></div>)}{!st?.log.length && <div className="text-slate-500">Nothing sent yet.</div>}</div></div>
      </div>
    </div>
  );
};
