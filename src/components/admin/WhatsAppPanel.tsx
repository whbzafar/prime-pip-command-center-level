import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../../utils/authClient';

interface St {
  markets?: {symbol:string;display:string;market:string;announce:boolean;whatsapp:boolean}[];
  revision?: string;
  students?: boolean;
  ok: boolean;
  state: 'off' | 'connecting' | 'qr' | 'open';
  qr: string;
  me: string;
  queue: number;
  sent: number;
  failed: number;
  skipped: number;
  lastSentAt: number;
  lastError: string;
  storage: string;
  linked: boolean;
  recipients: { id: string; enabled: boolean | null; name: string; number: string; kind: string }[];
  log: { delivery?: 'delivered'|'submitted'; messageId?: string; at: number; to: string; what: string; ok: boolean; note?: string }[];
}
const H = (): Record<string, string> => {
  const t = getStoredToken();
  return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) };
};

/** Admin → WhatsApp: link the sending number once (QR code), send yourself a test, see who gets the setup alerts and what was delivered. */
export const WhatsAppPanel: React.FC = () => {
  const [st, setSt] = useState<St | null>(null);
  const [msg, setMsg] = useState('');
  const [num, setNum] = useState('03406671495');
  const [busy, setBusy] = useState(false);
  const [img, setImg] = useState('');
  const sequence = React.useRef(0);
  const [search, filter] = useState('');
  const [pairQuery,filterMarkets]=React.useState('')
  const visible=(st?.markets||[]).filter(m=>(m.symbol+m.display+m.market).toLowerCase().replace(/[^a-z0-9]/g,'').includes(pairQuery.toLowerCase().replace(/[^a-z0-9]/g,'')))
  const [extra,setExtra]=React.useState(''); const students = st?.recipients.filter((r) => r.kind === 'member') || [];
  const active = students.filter((r) => r.enabled).length;
  const toggle = (target: string, enabled: boolean) =>
    void post('delivery', { target, enabled, revision: st?.revision });
  const load = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const r = await fetch('/api/admin/whatsapp/status', { headers: H(), cache: 'no-store' });
      const j = await r.json();
      if (request === sequence.current) setSt(j.ok ? j : null);
    } catch {
      if (request === sequence.current) setSt(null);
    }
  }, []);
  useEffect(() => {
    void load();
    const t = window.setInterval(load, st?.state === 'qr' || st?.state === 'connecting' ? 2500 : 8000);
    return () => window.clearInterval(t);
  }, [load, st?.state]);
  const post = async (path: string, body?: unknown) => {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch(`/api/admin/whatsapp/${path}`, {
        method: 'POST',
        headers: H(),
        body: JSON.stringify(body || {}),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) setMsg(`❌ ${j.error || 'WhatsApp did not respond. Please try again.'}`);
      else if (path === 'test')
        setMsg(`✅ Test queued for ${j.to} (${j.sample}). Check the delivery log for the send result.`);
      else if (path === 'delivery'){ setExtra('');setMsg('Delivery preference saved.');}
      else if (path === 'logout') setMsg('WhatsApp unlinked.');
      await load();
    } catch {
      setMsg('The server could not be reached. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const preview = async () => {
    setImg('');
    try {
      const r = await fetch('/api/admin/whatsapp/preview.png', { headers: H() });
      if (!r.ok) throw new Error(await r.text());
      setImg(URL.createObjectURL(await r.blob()));
    } catch (e: any) {
      setMsg(`❌ ${String(e?.message || e)}`);
    }
  };
  const badge = !st
    ? '…'
    : st.state === 'open'
      ? '🟢 Linked'
      : st.state === 'qr'
        ? '📱 Waiting for the QR scan'
        : st.state === 'connecting'
          ? '⏳ Connecting…'
          : '⚪ Not linked';
  return (
    <div className="space-y-4 text-slate-100" data-testid="whatsapp-panel">
      <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-base font-bold">WhatsApp setup alerts</h3>
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold">
            {badge}
            {st?.me ? ` · ${st.me}` : ''}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Confirmed H1 and M5 entries include the SBT chart, SL, TP and 1:2 position. Only enabled recipients receive WhatsApp alerts.
        </p>
        <section className="mt-3 rounded-xl border border-slate-700 p-3">
          <div className="flex items-center justify-between gap-2"><h4 className="font-semibold">Alert markets</h4><span className="text-xs">{visible.length} markets</span></div>
          <input type="search" aria-label="Search alert markets" placeholder="Search pair, commodity or crypto" className="my-2 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 w-full" value={pairQuery} onChange={e=>filterMarkets(e.target.value)}/>
          <p className="text-xs text-slate-400">Turning off announcements also pauses WhatsApp for that pair. Recipient choices stay unchanged.</p>
          <div className="max-h-64 overflow-auto text-xs"><div className="sticky top-0 bg-slate-900 grid grid-cols-[1fr_88px_80px] text-center p-2"><span className="text-left">Market</span><span>Announce</span><span>WhatsApp</span></div>
          {visible.map(m=><div key={m.symbol} className="grid grid-cols-[1fr_88px_80px] items-center border-t border-slate-800 p-2">
            <div>{m.display}<small className="block text-slate-400">{m.market}</small></div>
            {(['announce','whatsapp'] as const).map(channel=>{
              const on=m.announce&&m[channel]
              return <button key={channel} type="button" role="switch" aria-label={m.display+' '+channel} aria-checked={on} disabled={busy||!st?.revision||channel==='whatsapp'&&!m.announce} className={'mx-auto rounded-full px-3 py-1 font-semibold disabled:opacity-50 '+(on?'bg-teal-300 text-black':'bg-slate-700 text-white')} onClick={()=>void post('delivery',{target:'market',symbol:m.symbol,channel,enabled:!on,revision:st?.revision})}>{on?'ON':'OFF'}</button>
            })}
          </div>)}
          {!visible.length&&<p className="py-3">{pairQuery?'No matching markets':'Waiting for scanner markets'}</p>}</div>
        </section>
        {st?.state !== 'open' && (
          <div className="space-y-2">
            <p className="text-xs text-amber-200">
              Step 1: press “Link WhatsApp”. Step 2: on the phone whose number will send the alerts open
              WhatsApp → Settings → Linked devices → Link a device, and scan the code. This is needed only
              once. A dedicated number is safest.
            </p>
            <button
              type="button"
              disabled={busy || st?.state === 'connecting' || st?.state === 'qr'}
              onClick={() => void post('connect')}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold hover:bg-emerald-500 disabled:opacity-50"
              data-testid="wa-connect"
            >
              Link WhatsApp
            </button>
            {st?.qr && (
              <img
                src={st.qr}
                alt="WhatsApp link code"
                className="h-64 w-64 rounded-lg bg-white p-2"
                data-testid="wa-qr"
              />
            )}
          </div>
        )}
        {st?.state === 'open' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={num}
              onChange={(e) => setNum(e.target.value)}
              className="w-44 rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm"
              aria-label="Test number"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void post('test', { number: num })}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold hover:bg-sky-500 disabled:opacity-50"
              data-testid="wa-test"
            >
              Send me a test setup
            </button>
            <button
              type="button"
              onClick={() => void preview()}
              className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-bold hover:bg-slate-600"
            >
              Preview the picture
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Unlink WhatsApp? Alerts stop until you link again.')) void post('logout');
              }}
              className="rounded-lg bg-rose-800 px-3 py-2 text-xs font-bold hover:bg-rose-700"
            >
              Unlink
            </button>
          </div>
        )}
        {msg && <div className="text-sm font-semibold">{msg}</div>}
        {st?.lastError && st.state !== 'open' && <div className="text-xs text-rose-300">{st.lastError}</div>}
        {img && (
          <img
            src={img}
            alt="Setup picture preview"
            className="max-w-full rounded-lg border border-slate-700"
          />
        )}
        {st && (
          <div className="text-xs text-slate-400">
            Submitted this session {st.sent} · failed {st.failed} · not on WhatsApp {st.skipped} · waiting {st.queue} · login
            kept in the {st.storage}
          </div>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4">
          <h4 className="text-sm font-bold">WhatsApp recipients</h4>
<form className="my-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(window.confirm('Send automatic WhatsApp alerts to '+extra+'? Confirm this person opted in.'))void post('delivery',{target:'add',number:extra,enabled:true,revision:st?.revision})}}>
<input aria-label="Additional WhatsApp number" type="tel" required maxLength={24} placeholder="+92 300 1234567" className="min-w-0 rounded-lg bg-slate-900 p-2 text-white" value={extra} onChange={e=>setExtra(e.target.value)}/>
<button className="rounded-lg bg-teal-700 px-3 py-2 text-white" disabled={busy||!st?.revision}>Add number</button>
<small className="w-full">Include country code. Only add people who agreed to receive alerts.</small></form>
          {!st?.revision ? (
            <p role="status" className="text-xs text-amber-300">
              Waiting for delivery settings…
            </p>
          ) : (
            <>
              <div className="my-3 flex flex-wrap gap-2 items-center">
                <span className="mr-auto text-xs">
                  {active} of {students.length} students on
                </span>
                {[true, false].map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    disabled={busy}
                    onClick={() => toggle('students', value)}
                    className={
                      'rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50 ' +
                      (value
                        ? 'border-teal-500/50 bg-teal-500/10 text-teal-200'
                        : 'border-slate-600 text-slate-200')
                    }
                  >
                    All students {value ? 'ON' : 'OFF'}
                  </button>
                ))}
              </div>
              <p className="mb-3 text-xs text-slate-400">
                Bulk changes reset individual student switches and apply to future signups. New numbers
                default to <b>{st.students ? 'ON' : 'OFF'}</b>. Owner and additional numbers are separate.
              </p>
              <input
                type="search"
                value={search}
                onChange={(e) => filter(e.target.value)}
                placeholder="Find by name or last 3 digits"
                aria-label="Find recipient"
                className="mb-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm"
              />
              <div className="max-h-80 overflow-auto text-xs">
                {st.recipients
                  .filter((r) =>
                    (r.name + ' ' + r.number).toLowerCase().includes(search.trim().toLowerCase()),
                  )
                  .map((r) => (
                    <div key={r.id} className="flex items-center gap-2 border-b border-slate-800 py-1">
                      <div className="min-w-0 flex-1">
                        <div className="truncate">
                          {r.name || 'Member'} {r.kind==='custom'&&<button type="button" disabled={busy} className="text-rose-300 underline" onClick={()=>{if(confirm('Remove '+r.number+' from automatic alerts?'))void post('delivery',{target:'remove',enabled:false,id:r.id,revision:st?.revision})}}>Remove</button>} {r.kind === 'owner' && <b className="text-amber-300">Owner</b>}
                        </div>
                        <span className="font-mono text-slate-400">{r.number}</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!!r.enabled}
                        aria-label={'WhatsApp alerts for ' + r.name + ' ending ' + r.number.slice(-3)}
                        disabled={busy || r.enabled === null}
                        onClick={() => toggle(r.id, !r.enabled)}
                        className="py-2 disabled:opacity-50"
                      >
                        <span
                          className={
                            'flex w-[74px] items-center justify-between rounded-full px-2 py-1.5 text-xs font-bold ' +
                            (r.enabled
                              ? 'bg-teal-300 text-slate-950'
                              : 'bg-slate-700 text-white flex-row-reverse')
                          }
                        >
                          <span>{r.enabled === null ? 'Unknown' : r.enabled ? 'ON' : 'OFF'}</span>
                          <span className="h-4 w-4 rounded-full bg-current" />
                        </span>
                      </button>
                    </div>
                  ))}
                {!st.recipients.length && <p>No numbers yet.</p>}
              </div>
            </>
          )}
        </div>
        <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4">
          <h4 className="mb-2 text-sm font-bold">Delivery log</h4>
          <p className="mb-3 text-xs text-slate-300">
            Confirmed in recent history · {new Set(st?.log.filter(l=>l.delivery==='delivered' && /^(TOUCHED|ACTIVATED) /.test(l.what) && l.messageId).map(l=>l.messageId)).size} automatic alerts · {new Set(st?.log.filter(l=>l.delivery==='delivered' && l.what.startsWith('TEST ') && l.messageId).map(l=>l.messageId)).size} tests.
            Only a WhatsApp receipt confirms delivery.
          </p>
          <div className="max-h-72 overflow-auto text-xs">
            {(st?.log || []).map((l, i) => (
              <div key={i} className="flex justify-between gap-2 border-b border-slate-800 py-1">
                <span>
                  {l.delivery === 'submitted' ? '⏳' : l.ok ? '✅' : '❌'} {l.what}
                </span>
                <span className="font-mono text-slate-400">
                  {l.to} · {new Date(l.at).toLocaleTimeString()}
                  {l.note ? ` · ${l.note}` : ''}
                </span>
              </div>
            ))}
            {!st?.log.length && <div className="text-slate-500">Nothing sent yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
