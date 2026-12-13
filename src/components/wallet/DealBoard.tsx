import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, RefreshCw, Radio, ShieldCheck } from 'lucide-react';
import { getStoredToken } from '../../utils/authClient';

type Offer = { id: string; remaining: number; created: number };
type Order = Offer & {
  side: 'BUY' | 'SELL';
  total: number;
  cancelled: number;
  owner?: string;
  ownerName?: string;
};
type Fill = {
  id: string;
  amount: number;
  step: number;
  updated: number;
  ticket?: string;
  side?: string;
  buyerName?: string;
  sellerName?: string;
  buy?: string;
  sell?: string;
};
type Snapshot = {
  board: Offer[];
  mine: Order[];
  fills: Fill[];
  admin?: { queue: Order[]; matches: Fill[]; fees: number };
};
const url = '/api/wallet-practice';
const qty = (n: number) => (n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 });
const ref = (id: string) => '#' + id.slice(0, 8).toUpperCase();
const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const stages = [
  'Matched · awaiting review',
  'Seller receipt recorded',
  'Buyer payment recorded',
  'Completed',
];
const panel = 'rounded-2xl border border-slate-700/60 bg-slate-900/70 p-4 sm:p-5';
const field =
  'w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 p-3 text-slate-100 focus:border-cyan-400';
const action =
  'rounded-xl bg-cyan-300 px-4 py-2.5 font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-40';
const row = 'flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-3';
const tokenHeaders = (): Record<string, string> => {
  const token = getStoredToken();
  return token ? { Authorization: 'Bearer ' + token } : {};
};

export function DealBoard() {
  const [snap, setSnap] = useState<Snapshot>(),
    [tab, setTab] = useState('Market'),
    [side, setSide] = useState('BUY');
  const [offer, setOffer] = useState(''),
    [amount, setAmount] = useState(''),
    [buy, setBuy] = useState(''),
    [sell, setSell] = useState(''),
    [size, setSize] = useState('');
  const [error, setError] = useState(''),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false),
    [online, setOnline] = useState(false);
  const [sync, setSync] = useState(''),
    [stamp, setStamp] = useState(0);
  const refresh = useRef(() => {}),
    pending = useRef(false),
    retry = useRef({ key: '', nonce: '' }),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false,
      again = false;
    async function load() {
      if (document.hidden || controller.signal.aborted) return;
      if (loading) {
        again = true;
        return;
      }
      loading = true;
      try {
        const r = await fetch(url, {
          headers: tokenHeaders(),
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]),
        });
        if (r.status === 401 || r.status === 403) {
          setSnap(undefined);
          setSync('Sign in with an active membership to use the practice board.');
          return;
        }
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted && !pending.current) {
          setSnap(data);
          setStamp(Date.now());
          setSync('');
        }
      } catch {
        if (!controller.signal.aborted) setSync('Unable to refresh. The last snapshot may be out of date.');
      } finally {
        loading = false;
        if (again) {
          again = false;
          void load();
        }
      }
    }
    refresh.current = load;
    void load();
    const events = typeof EventSource === 'undefined' ? null : new EventSource(url + '/events');
    if (events) {
      events.onmessage = (e) => {
        setOnline(true);
        if (e.data === 'changed' || !loading) void load();
      };
      events.onerror = () => setOnline(false);
    }
    const verify = setInterval(load, 90000);
    const timer = setInterval(() => {
      if (events?.readyState !== 1) void load();
    }, 20000);
    document.addEventListener('visibilitychange', load);
    return () => {
      controller.abort();
      events?.close();
      clearInterval(timer);
      clearInterval(verify);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  const admin = snap?.admin;
  const [minimum,filter]=useState('');
  const [sort,orderBy]=useState('Recent');
  const offers=(snap?.board||[]).filter(o=>o.remaining>=Number(minimum||0)*1e6).sort((a,b)=>sort==='Recent'?b.created-a.created:sort==='Smallest'?a.remaining-b.remaining:b.remaining-a.remaining);
  const selected = snap?.board.find((o) => o.id === offer);
  const disabled = busy || !!sync || !snap;
  async function send(data: Record<string, unknown>) {
    if (pending.current || disabled) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const key = JSON.stringify(data);
      if (retry.current.key !== key) retry.current = { key, nonce: crypto.randomUUID() };
      const r = await fetch(url, {
        method: 'POST',
        headers: { ...tokenHeaders(), 'Content-Type': 'application/json', 'X-Wallet-Mode': 'practice' },
        body: JSON.stringify({ ...data, nonce: retry.current.nonce }),
        signal: AbortSignal.timeout(20000),
      });
      const j = await r.json().catch(() => null);
      if (r.status === 401 || r.status === 403) setSnap(undefined);
      if (!r.ok || !j?.mine) {
        setError(j?.error || 'Check your deals before retrying.');
        return;
      }
      retry.current.key = '';
      setSnap(j);
      setStamp(Date.now());
      setNote('Practice record saved. No money moved.');
      if (data.kind === 'BUY' || data.kind === 'SELL') {
        setOffer('');
        setAmount('');
        setTab('My deals');
      }
      if (data.kind === 'pair') {
        setSize('');
        setBuy('');
        setSell('');
      }
    } catch {
      setError('Request interrupted. Check My deals before retrying.');
    } finally {
      pending.current = false;
      setBusy(false);
      refresh.current();
    }
  }
  const matchRow = (m: Fill, review = false) => (
    <div key={m.id} className={row}>
      <div>
        <div className="font-semibold">
          {m.side} {qty(m.amount)} USDT · {ref(m.id)}
        </div>
        <div className="text-xs text-slate-400">
          {when(m.updated)} · {m.ticket ? ref(m.ticket) : m.sellerName + ' → ' + m.buyerName}
        </div>
        <div className="mt-1 text-teal-300">
          {stages[m.step]}
          {m.step === 3 && (review ? ' · $2 simulated' : ' · $1 simulated')}
        </div>
      </div>
      {review && m.step < 3 && (
        <button
          className={action}
          disabled={disabled}
          onClick={() => void send({ kind: 'advance', id: m.id, step: m.step })}
        >
          {['Simulate seller receipt', 'Simulate buyer payment', 'Simulate release'][m.step]}
        </button>
      )}
    </div>
  );
  return (
    <div className="space-y-4 text-sm text-slate-100">
      <div className="grid grid-cols-3 gap-2">
      {[['Listed USDT',snap?qty(snap.board.reduce((n,o)=>n+o.remaining,0)):'…'],['My open orders',snap?.mine.filter(o=>o.remaining&&!o.cancelled).length??'…'],['In review',snap?.fills.filter(f=>f.step<3).length??'…']].map(([k,v])=><div key={k} className="rounded-2xl border border-white/10 bg-slate-900/70 p-3"><span className="text-xs text-slate-400">{k}</span><b className="mt-1 block break-all text-base tabular-nums text-teal-200">{v}</b></div>)}</div>
      <div className="rounded-2xl border border-cyan-400/20 bg-gradient-to-r from-cyan-950/80 to-indigo-950/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            <ShieldCheck className="mr-2 inline h-5 w-5 text-cyan-300" />
            USDT Deal · Practice only
          </h2>
          <button className="flex items-center gap-2 text-xs" onClick={() => refresh.current()}>
            <Radio className={online && !sync ? 'text-emerald-300' : 'text-slate-500'} size={16} />
            {sync ? 'Offline' : !stamp ? 'Connecting' : online ? 'Live updates' : 'Periodic updates'}
            {stamp > 0 && ' · ' + new Date(stamp).toLocaleTimeString()}
            <RefreshCw size={14} />
          </button>
        </div>
        <p className="mt-2 text-slate-300">
          Practice matching with other members. Never send funds. Each completed match simulates a $1 fee per
          side. No fees are charged.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {['Market', 'My deals', ...(admin ? ['Admin queue'] : [])].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            className={
              'rounded-lg px-4 py-2 ' + (tab === t ? 'bg-cyan-400/15 text-cyan-200' : 'text-slate-400')
            }
            onClick={() => {
              setTab(t);
              setNote('');
              setError('');
            }}
          >
            {t}
            {t === 'Admin queue' && admin
              ? ' · ' + (admin.queue.length + admin.matches.filter((m) => m.step < 3).length)
              : ''}
          </button>
        ))}
      </div>
      {(error || sync) && (
        <p role="alert" className="text-amber-300">
          {error || sync}
        </p>
      )}
      {note && (
        <p role="status" className="text-teal-300">
          {note}
        </p>
      )}
      {tab === 'Market' && (
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <form
            className={panel + ' space-y-4'}
            onSubmit={(e) => {
              e.preventDefault();
              void send({ kind: side, amount, id: offer });
            }}
          >
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950 p-1">
              {['BUY', 'SELL'].map((v) => (
                <button
                  type="button"
                  key={v}
                  aria-pressed={side === v}
                  className={
                    'rounded-lg py-3 font-bold ' + (side === v ? 'bg-slate-800 text-white' : 'text-slate-400')
                  }
                  onClick={() => {
                    setSide(v);
                    setOffer('');
                    setAmount('');
                    setError('');
                  }}
                >
                  {v === 'BUY' ? (
                    <ArrowDownLeft className="inline text-teal-300" />
                  ) : (
                    <ArrowUpRight className="inline text-orange-300" />
                  )}
                  {v === 'BUY' ? ' Buy' : ' Sell'}
                </button>
              ))}
            </div>
            {offer && (
              <div className="text-cyan-200">
                {ref(offer)} · {selected ? qty(selected.remaining) + ' available' : 'Unavailable'}{' '}
                <button type="button" className="underline" onClick={() => setOffer('')}>
                  Clear
                </button>
              </div>
            )}
            <label className="block">
              Amount in USDT
              <input
                className={field + ' mt-2 text-xl tabular-nums'}
                ref={input}
                inputMode="decimal"
                placeholder="0.00"
                required
                pattern="[0-9]+([.][0-9]{1,6})?"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <p className="text-xs text-slate-400">
              {side === 'SELL'
                ? 'Members see only your offer ID, time and remaining amount.'
                : offer
                  ? 'Reduce the amount for a partial match.'
                  : 'Select an offer or submit an open request for admin pairing.'}
            </p>
            {selected&&<div className="flex flex-wrap gap-2">{[25,50,75,100].map(n=><button type="button" key={n} className="rounded-lg bg-teal-300/10 px-2 py-1 text-teal-200" onClick={()=>setAmount(String(Math.floor(selected.remaining*n/100)/1e6))}>{n}%</button>)}</div>}
            <button
              className={action + ' w-full'}
              disabled={
                disabled ||
                !Number(amount) ||
                (!!offer && (!selected || Number(amount) > selected.remaining / 1e6))
              }
            >
              {busy
                ? 'Saving…'
                : offer
                  ? 'Match practice offer'
                  : side === 'BUY'
                    ? 'Request practice buy'
                    : 'List practice offer'}
            </button>
          </form>
          <section className={panel}>
            <h3 className="mb-3 font-bold">P2P board · {offers.length} offers</h3>
            <div className="mb-3 flex gap-2"><input type="number" min="0" aria-label="Minimum USDT" className={field} value={minimum} onChange={e=>filter(e.target.value)} placeholder="Minimum USDT"/><select aria-label="Sort offers" className={field} value={sort} onChange={e=>orderBy(e.target.value)}>{['Recent','Largest','Smallest'].map(v=><option key={v}>{v}</option>)}</select></div>
            {!!snap?.board.length&&!offers.length&&<p>No offers match this minimum.</p>}
            {snap && !snap.board.length && (
              <p className="border-t border-white/10 py-8 text-center text-slate-400">
                No other members have open practice offers.
              </p>
            )}
            {offers.map((o) => (
              <div className={row} key={o.id}>
                <div>
                  <b className="text-lg tabular-nums">{qty(o.remaining)} USDT</b>
                  <div className="text-xs text-slate-400">
                    {ref(o.id)} · {when(o.created)}
                  </div>
                </div>
                <button
                  className={action}
                  disabled={disabled}
                  onClick={() => {
                    setSide('BUY');
                    setOffer(o.id);
                    setAmount(String(o.remaining / 1e6));
                    setError('');
                    input.current?.focus();
                  }}
                >
                  Buy now
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
      {tab === 'My deals' && snap && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={panel}>
            <h3 className="mb-3 font-bold">Requests</h3>
            {!snap.mine.length && 'No requests yet.'}
            {snap.mine.map((o) => (
              <div key={o.id} className={row}>
                <div>
                  <b>
                    {o.side} {qty(o.total)} USDT
                  </b>
                  <p className="text-xs text-slate-400">
                    {ref(o.id)} · {when(o.created)}
                  </p>
                  <p className="text-cyan-200">
                    {o.cancelled
                      ? 'Remainder cancelled'
                      : o.remaining
                        ? qty(o.remaining) + ' waiting for match'
                        : 'Fully matched'}
                  </p>
                </div>
                {!o.cancelled && o.remaining > 0 && (
                  <button
                    className="text-orange-200"
                    disabled={disabled}
                    onClick={() => void send({ kind: 'cancel', id: o.id })}
                  >
                    Cancel remainder
                  </button>
                )}
              </div>
            ))}
          </section>
          <section className={panel}>
            <h3 className="mb-3 font-bold">Match history</h3>
            {!snap.fills.length && 'No matches yet.'}
            {snap.fills.map((m) => matchRow(m))}
          </section>
        </div>
      )}
      {tab === 'Admin queue' && admin && (
        <div className="space-y-4">
          <section className={panel}>
            <h3 className="mb-4 font-bold">Manual pairing · {admin.queue.length} open requests</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {['SELL', 'BUY'].map((v) => (
                <label key={v}>
                  {v}
                  <select
                    className={field}
                    value={v === 'SELL' ? sell : buy}
                    onChange={(e) => (v === 'SELL' ? setSell : setBuy)(e.target.value)}
                  >
                    <option value="">Select request</option>
                    {admin.queue
                      .filter((o) => o.side === v)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.ownerName} · {qty(o.remaining)} · {ref(o.id)} · {when(o.created)}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-3 flex gap-3">
              <input
                aria-label="Match quantity"
                inputMode="decimal"
                placeholder="USDT quantity"
                className={field}
                value={size}
                onChange={(e) => setSize(e.target.value)}
              />
              <button
                disabled={disabled || !buy || !sell || !size}
                className={action}
                onClick={() => void send({ kind: 'pair', buy, sell, amount: size })}
              >
                Pair
              </button>
            </div>
          </section>
          <section className={panel}>
            <h3 className="mb-3 font-bold">Settlement practice · $ {admin.fees} simulated fees</h3>
            {admin.matches.map((m) => matchRow(m, true))}
          </section>
        </div>
      )}
      <a
        href="https://wa.me/923406671495"
        target="_blank"
        rel="noreferrer"
        className="inline-block text-cyan-300 underline"
      >
        Contact admin support
      </a>
    </div>
  );
}
