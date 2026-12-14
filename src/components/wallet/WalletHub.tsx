import {getStoredToken} from '../../utils/authClient';
import { DealBoard } from './DealBoard';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Wallet, ShieldCheck, Search, Calculator, Scale, AlertTriangle, ExternalLink, Trash2, Plus, RefreshCw, CheckCircle2, XCircle, Lock } from 'lucide-react';
import { checkAddress, type AddrResult } from '../../utils/walletAddress';
import { fetchBalance, NET_INFO, type Net, type Balance } from '../../utils/walletBalance';

/**
 * WALLET — a safe USDT hub. It never holds, sends, buys or sells money or crypto for anyone and never asks for a seed phrase or key.
 * It helps members check an address before they send, watch their own public balances, work out a deal, and understand the licensed route.
 */
type Tab = 'BUY' | 'DEALS' | 'SAFETY' | 'CHECK' | 'WATCH' | 'CALC' | 'LICENSED';
const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  {id:'BUY',label:'Buy USDT',icon:Wallet},
  { id: 'DEALS', label: 'USDT Deals', icon: Wallet },
  { id: 'SAFETY', label: 'Safety first', icon: ShieldCheck }, { id: 'CHECK', label: 'Address checker', icon: Search }, { id: 'WATCH', label: 'My balances', icon: Wallet },
  { id: 'CALC', label: 'Deal calculator', icon: Calculator }, { id: 'LICENSED', label: 'Licensed route', icon: Scale },
];
const card = 'rounded-2xl border border-slate-700/60 bg-slate-900/60 p-5';
const input = 'w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400';
const btn = 'inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50';
const KEY = 'ppfx_wallet_watch_v1';
interface Watch { id: string; label: string; net: Net; address: string }
const readWatch = (): Watch[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((w) => w && typeof w.address === 'string').slice(0, 12) : []; } catch { return []; } };
const num = (v: string) => { const n = parseFloat(v.replace(/,/g, '')); return Number.isFinite(n) && n >= 0 ? n : 0; };
const money = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

const CHECKLIST = [
  'I use only a platform that holds a PVARA licence or No-Objection Certificate (see "Licensed route").',
  'I copied the receiving address from the platform itself, then checked it here: first 6 and last 6 characters match.',
  'The network I send on (TRC20, ERC20 or BEP20) is exactly the network the receiver asked for.',
  'I sent a small test amount first and saw it arrive before sending the rest.',
  'Nobody is rushing me, and nobody I met online asked me to "release", "verify" or "unlock" funds.',
  'I never typed my seed phrase, private key, password or one-time code into any website, chat or form.',
];
const SCAMS = [
  ['Fake "admin" or "escrow" agent', 'Scammers copy a real brand and ask you to send USDT to a "safe holder". Prime Pip FX never holds, receives or moves your money or crypto. Anyone who says otherwise is not us.'],
  ['Address poisoning', 'A thief sends a tiny transfer from an address that looks like one you used before, hoping you copy it from your history. Always copy from the source, never from your transaction list.'],
  ['Wrong network', 'USDT on TRC20, ERC20 and BEP20 are different networks. Sending to the wrong one can lose the funds for good. Match the network first.'],
  ['"Guaranteed profit" or trading-bot offers', 'No one can guarantee returns. Do not send USDT to anyone promising to multiply it.'],
  ['Screenshots of payment', 'Payment screenshots are easy to fake. Only trust the money visible in your own account or on the blockchain.'],
];

export default function WalletHub() {
 const [tab,setTab]=useState<Tab>('DEALS');
 const [mask,hide]=useState(false);
 const [version,reset]=useState(0);
 const [watch,setWatch]=useState(readWatch);
 const nav:Tab[]=['BUY','DEALS','WATCH','CHECK','CALC','SAFETY','LICENSED'];
 const panels={BUY:<Purchase/>,DEALS:<DealBoard/>,WATCH:<Watcher changed={setWatch}/>,CHECK:<Checker/>,CALC:<DealCalc/>,SAFETY:<Safety/>,LICENSED:<Licensed/>};
 const nets=Object.keys(NET_INFO) as Net[];
 return <div className="mx-auto max-w-6xl space-y-5 p-3 sm:p-6" data-testid="wallet-hub">
 <header className="pp-wallet-panel relative overflow-hidden rounded-3xl border border-teal-300/20 bg-gradient-to-br from-teal-950 via-slate-900 to-indigo-950 p-5 sm:p-7">
 <div className="flex flex-wrap items-center justify-between gap-4">
 <div><p className="text-xs font-semibold uppercase tracking-[.22em] text-teal-200">Prime Pip FX / USDT</p>
 <h1 className="mt-2 text-3xl font-bold text-white">Wallet</h1>
 <p className="mt-2 text-sm text-slate-300">Read-only balances and simulated deals. Never send funds to an administrator.</p></div>
 <div className="flex gap-2 text-xs">
 <button className="rounded-lg border border-white/20 p-2" onClick={()=>hide(!mask)}>{mask?'Show details':'Privacy mode'}</button>
 <button className="rounded-lg border border-white/20 p-2" onClick={()=>{if(window.confirm('Reset the Wallet view and discard unsaved inputs? Saved addresses and practice history will be kept.')){reset(n=>n+1);setTab('DEALS');hide(false)}}}>Reset view</button></div>
 </div>
 <div className="mt-6 grid grid-cols-3 gap-2">{nets.map(n=><button key={n} onClick={()=>setTab('WATCH')} className="rounded-xl border border-white/10 bg-black/20 p-3 text-left"><span className="text-xs text-slate-300">{n}</span><strong className="mt-1 block text-lg text-white">{mask?'••':watch.filter(w=>w.net===n).length}</strong><span className="text-xs text-slate-400">Watched</span></button>)}</div>
 </header>
 <div className="grid items-start gap-4 lg:grid-cols-[190px_minmax(0,1fr)]">
 <nav aria-label="Wallet tools" className="pp-wallet-panel grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-slate-950/60 p-2 sm:grid-cols-3 lg:grid-cols-1">
 {nav.map(id=>{const t=TABS.find(x=>x.id===id)!;return <button key={id} aria-pressed={id===tab} onClick={()=>setTab(id)} className={'flex items-center gap-2 rounded-xl px-3 py-3 text-left text-xs font-bold '+(tab===id?'bg-teal-300 text-slate-950':'text-slate-300 hover:bg-white/10')}><t.icon className="h-4 w-4"/>{t.label}</button>})}
 </nav>
 <div key={version} className="min-w-0">{mask?<div className={card}><Lock className="mb-3 text-teal-200"/>Wallet hidden on this screen. <button className="underline" onClick={()=>hide(false)}>Show details</button></div>:panels[tab]}</div>
 </div></div>
}

function Safety() {
  const [done, setDone] = useState<boolean[]>(() => { try { const v = JSON.parse(sessionStorage.getItem('ppfx_wallet_chk') || '[]'); return CHECKLIST.map((_, i) => !!v[i]); } catch { return CHECKLIST.map(() => false); } });
  const toggle = (i: number) => setDone((d) => { const n = d.map((x, k) => (k === i ? !x : x)); try { sessionStorage.setItem('ppfx_wallet_chk', JSON.stringify(n)); } catch { /* optional */ } return n; });
  const all = done.every(Boolean);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className={card}>
        <h2 className="mb-3 text-lg font-bold text-white">Before you send any USDT</h2>
        <ul className="space-y-2">
          {CHECKLIST.map((c, i) => (
            <li key={i}><label className="flex cursor-pointer items-start gap-3 text-sm text-slate-200"><input type="checkbox" className="mt-1 h-4 w-4 accent-cyan-400" checked={done[i]} onChange={() => toggle(i)} />{c}</label></li>
          ))}
        </ul>
        <p className={`mt-4 rounded-lg px-3 py-2 text-sm font-semibold ${all ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>{all ? 'All checks done. You can proceed carefully.' : 'Tick every line before you send. If any line is not true, stop.'}</p>
      </section>
      <section className={card}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-white"><AlertTriangle className="h-5 w-5 text-amber-300" /> Common scams</h2>
        <ul className="space-y-3">{SCAMS.map(([t, d]) => (<li key={t}><p className="text-sm font-bold text-slate-100">{t}</p><p className="text-sm text-slate-400">{d}</p></li>))}</ul>
      </section>
      <section className={`${card} lg:col-span-2`}>
        <h2 className="mb-2 text-lg font-bold text-white">Which network is cheapest and safest?</h2>
        <div className="grid gap-3 sm:grid-cols-3 text-sm">
          {([['TRC20 (TRON)', 'Most used for USDT between traders. Usually low fees. The receiver needs a little TRX for energy if they move it later. Addresses start with T.'], ['BEP20 (BNB Smart Chain)', 'Low fees and fast. Addresses start with 0x, the same shape as Ethereum, so double-check the network name.'], ['ERC20 (Ethereum)', 'Most widely supported but fees are often high. Addresses start with 0x. Use it only when the receiver requires it.']] as const).map(([t, d]) => (
            <div key={t} className="rounded-xl border border-slate-700/60 bg-slate-950/60 p-3"><p className="font-bold text-cyan-200">{t}</p><p className="mt-1 text-slate-400">{d}</p></div>))}
        </div>
        <p className="mt-3 text-xs text-slate-500">Fees move all the time; the sending platform shows today&apos;s exact network fee before you confirm.</p>
      </section>
    </div>
  );
}

function Checker() {
  const [v, setV] = useState(''); const [r, setR] = useState<AddrResult>({ kind: 'empty' });
  useEffect(() => { let live = true; void checkAddress(v).then((x) => { if (live) setR(x); }); return () => { live = false; }; }, [v]);
  const ok = r.kind === 'tron' || r.kind === 'evm' || r.kind === 'solana';
  const nets = r.kind === 'tron' ? 'TRC20 (TRON)' : r.kind === 'evm' ? 'ERC20 (Ethereum) or BEP20 (BNB Smart Chain): the address is the same on both, so confirm the network with the receiver' : r.kind === 'solana' ? 'Solana (SPL)' : '';
  const a = ok ? (r as any).address as string : '';
  return (
    <section className={`${card} space-y-3`}>
      <h2 className="text-lg font-bold text-white">Address checker</h2>
      <p className="text-sm text-slate-400">Paste the receiving address. The check runs in your browser only; nothing is sent to us.</p>
      <input className={input} value={v} onChange={(e) => setV(e.target.value)} placeholder="Paste a wallet address (TRON T…, or 0x…)" spellCheck={false} autoComplete="off" aria-label="Wallet address" />
      {r.kind === 'secret' && <div role="alert" className="flex gap-2 rounded-lg border border-red-500/60 bg-red-500/10 p-3 text-sm text-red-200"><Lock className="mt-0.5 h-4 w-4 shrink-0" /><div><b>Stop. {r.why}</b> Never paste it anywhere. Anyone who has it can empty your wallet. Clear this box now.<button className="ml-2 underline" onClick={() => setV('')}>Clear</button></div></div>}
      {r.kind === 'invalid' && <p role="alert" className="flex items-start gap-2 text-sm text-red-300"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{r.why}</p>}
      {ok && (
        <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-100">
          <p className="flex items-center gap-2 font-bold"><CheckCircle2 className="h-4 w-4" /> Looks valid</p>
          <p>{(r as any).note}</p><p><b>Network:</b> {nets}</p>
          <p className="break-all font-mono text-xs"><span className="text-white">{a.slice(0, 6)}</span>{a.slice(6, -6)}<span className="text-white">{a.slice(-6)}</span></p>
          <p className="text-xs text-emerald-300/80">Valid format does not mean the address belongs to the right person. Confirm it with the receiver through a second channel.</p>
        </div>
      )}
    </section>
  );
}

function Watcher({changed}:{changed:(n:Watch[])=>void}) {
  const [list, setList] = useState<Watch[]>(readWatch); const [label, setLabel] = useState(''); const [addr, setAddr] = useState(''); const [net, setNet] = useState<Net>('TRC20');
  const [err, setErr] = useState(''); const [bal, setBal] = useState<Record<string, Balance | string>>({}); const [busy, setBusy] = useState(false);
  const save = (n: Watch[]) => { setList(n); changed(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage full or blocked */ } };
  const add = async () => {
    setErr(''); const r = await checkAddress(addr);
    if (r.kind === 'secret') return setErr(r.why + ' Never paste it. Clear the box.');
    if (r.kind === 'invalid' || r.kind === 'empty') return setErr(r.kind === 'invalid' ? r.why : 'Enter an address.');
    if (r.kind === 'solana') return setErr('Balance lookup supports TRC20, ERC20 and BEP20 for now.');
    if ((r.kind === 'tron') !== (net === 'TRC20')) return setErr(r.kind === 'tron' ? 'This is a TRON address: choose TRC20.' : 'This is a 0x address: choose ERC20 or BEP20.');
    if (list.some((w) => w.address === r.address && w.net === net)) return setErr('Already in your list.');
    if (list.length >= 12) return setErr('You can watch up to 12 addresses.');
    save([...list, { id: `${Date.now()}`, label: label.trim().slice(0, 40) || 'My wallet', net, address: r.address }]); setAddr(''); setLabel('');
  };
  const refresh = useCallback(async (items: Watch[]) => {
    setBusy(true); setBal({});
    const out: Record<string, Balance | string> = {};
    await Promise.all(items.map(async (w) => { try { out[w.id] = await fetchBalance(w.net, w.address); } catch (e: any) { out[w.id] = String(e?.message || 'Could not reach the public node. Try again.'); } setBal({...out}); }));
    setBal(out); setBusy(false);
  }, []);
  useEffect(() => { if (list.length) void refresh(list); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const total = useMemo(() => { let t = 0; for (const w of list) { const b=bal[w.id]; if (b && typeof b !== 'string') t += b.usdt; } return t; }, [bal,list]);
  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-white">My balances (read-only)</h2>
        <button className={btn} disabled={busy || !list.length} onClick={() => void refresh(list)}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />Refresh</button>
      </div>
      <p className="text-sm text-slate-400">Add your own public address to watch its USDT balance straight from the blockchain. We cannot move anything: there is no key here. The list is saved only in this browser.</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1.6fr_auto_auto]">
        <input className={input} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" maxLength={40} aria-label="Label" />
        <input className={input} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Public address" spellCheck={false} autoComplete="off" aria-label="Public address" />
        <select className={input} value={net} onChange={(e) => setNet(e.target.value as Net)} aria-label="Network">{(Object.keys(NET_INFO) as Net[]).map((n) => <option key={n} value={n}>{n}</option>)}</select>
        <button className={btn} onClick={() => void add()}><Plus className="h-4 w-4" />Add</button>
      </div>
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      {list.length === 0 ? <p className="text-sm text-slate-500">No addresses yet.</p> : (
        <ul className="divide-y divide-slate-800">
          {list.map((w) => { const b = bal[w.id]; return (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0"><p className="text-sm font-bold text-slate-100">{w.label} <span className="text-xs font-normal text-slate-500">{NET_INFO[w.net].label}</span></p>
                <a className="inline-flex items-center gap-1 break-all font-mono text-xs text-cyan-300 hover:underline" href={NET_INFO[w.net].explorer(w.address)} target="_blank" rel="noopener noreferrer">{w.address.slice(0, 8)}…{w.address.slice(-6)}<ExternalLink className="h-3 w-3" /></a></div>
              <div className="text-right text-sm">{!b ? <span className="text-slate-500">{busy ? 'Loading…' : '—'}</span> : typeof b === 'string' ? <span className="text-red-300">{b}</span> : <><p className="font-bold text-emerald-300">{money(b.usdt)} USDT</p><p className="text-xs text-slate-500">{money(b.native, 4)} {NET_INFO[w.net].native} for fees</p></>}</div>
              <button aria-label={`Remove ${w.label}`} className="text-slate-500 hover:text-red-400" onClick={() => save(list.filter((x) => x.id !== w.id))}><Trash2 className="h-4 w-4" /></button>
            </li>); })}
        </ul>
      )}
      {list.length > 1 && <p className="text-sm text-slate-300">Verified subtotal ({list.filter(w => typeof bal[w.id] === "object").length}/{list.length} addresses) <b className="text-emerald-300">{money(total)} USDT</b></p>}
      <p className="text-xs text-slate-500">Data comes from public nodes (TronGrid, publicnode.com) and can be a few seconds behind.</p>
    </section>
  );
}

function DealCalc() {
  const [side, setSide] = useState<'BUY' | 'SELL'>('SELL'); const [amt, setAmt] = useState('700'); const [rate, setRate] = useState(''); const [feeP, setFeeP] = useState('0'); const [net, setNet] = useState('1');
  const a = num(amt), r = num(rate), f = num(feeP) / 100, n = num(net);
  const gross = a * r; const fee = gross * f;
  const out = side === 'SELL' ? { label: 'You receive (PKR)', value: gross - fee, extra: `USDT you give: ${money(a)} (+ ${money(n)} USDT network fee if you pay it)` } : { label: 'You pay (PKR)', value: gross + fee, extra: `USDT you get: ${money(Math.max(0, a - n))} after a ${money(n)} USDT network fee` };
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-lg font-bold text-white">Deal calculator</h2>
      <p className="text-sm text-slate-400">Type your own agreed rate. We do not quote or guess prices. Use it to check a deal you already made on a licensed platform.</p>
      <div className="flex gap-2">{(['SELL', 'BUY'] as const).map((s) => (<button key={s} onClick={() => setSide(s)} className={`rounded-lg px-4 py-2 text-sm font-bold ${side === s ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{s} USDT</button>))}</div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[['USDT amount', amt, setAmt], ['Rate (PKR per USDT)', rate, setRate], ['Platform fee %', feeP, setFeeP], ['Network fee (USDT)', net, setNet]].map(([l, v, s]: any) => (
          <label key={l} className="text-xs text-slate-400">{l}<input inputMode="decimal" className={`${input} mt-1`} value={v} onChange={(e) => s(e.target.value)} /></label>))}
      </div>
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4"><p className="text-sm text-slate-300">{out.label}</p><p className="text-3xl font-black text-cyan-200">{r > 0 ? money(out.value) : '—'}</p><p className="text-xs text-slate-400">{out.extra}</p>{r > 0 && f > 0 && <p className="text-xs text-slate-500">Platform fee: {money(fee)} PKR</p>}</div>
    </section>
  );
}

function Licensed() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className={card}>
        <h2 className="mb-2 text-lg font-bold text-white">Why Prime Pip FX does not run USDT deals</h2>
        <p className="text-sm text-slate-300">Under Pakistan&apos;s Virtual Assets Act 2026, anyone who holds crypto or money for others, or runs an exchange or transfer service, must be licensed by PVARA. Operating without approval is a criminal offence. Licensed providers must also keep customer assets separate and follow anti-money-laundering rules. For your protection, we keep this app a trading and learning tool, and we leave custody and exchange to licensed platforms.</p>
      </section>
      <section className={card}>
        <h2 className="mb-2 text-lg font-bold text-white">How to choose a safe platform</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
          <li>It shows a PVARA licence or No-Objection Certificate you can check with PVARA itself.</li>
          <li>It asks you to verify your identity (KYC). Real platforms do; scammers do not.</li>
          <li>It never asks you to send funds to a personal wallet or an individual &quot;agent&quot;.</li>
          <li>You can withdraw a small amount before trusting it with more.</li>
        </ul>
        <a className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:underline" href="https://www.google.com/search?q=PVARA+licensed+virtual+asset+service+providers+NOC+list" target="_blank" rel="noopener noreferrer">Find PVARA&apos;s official list <ExternalLink className="h-4 w-4" /></a>
      </section>
      <section className={`${card} lg:col-span-2`}>
        <h2 className="mb-2 text-lg font-bold text-white">Report a scam</h2>
        <p className="text-sm text-slate-300">If someone pretends to be Prime Pip FX or asks you to send crypto to them, stop, keep the chat as evidence, and message us on WhatsApp from the app footer. In Pakistan you can also report financial cyber-crime to the FIA National Cyber Crime Reporting Centre.</p>
      </section>
    </div>
  );
}

function Purchase(){
 const [mode,status]=useState('checking'),[currency,pick]=useState('PKR'),[amount,enter]=useState(''),[url,show]=useState(''),[error,report]=useState(''),[busy,wait]=useState(false)
 const endpoint='/api/wallet-practice/checkout'
 const headers=()=>({Authorization:'Bearer '+getStoredToken(),'Content-Type':'application/json'})
 useEffect(()=>{fetch(endpoint,{headers:headers()}).then(r=>r.json()).then(d=>status(d.mode)).catch(()=>status('offline'))},[])
 const ready=mode==='production'||mode==='sandbox'
 return <div className={card+' space-y-4'}>
 <h2 className="text-xl font-bold">Buy USDT · provider checkout</h2>
 <p>USDT is a digital token, not a US dollar bank balance. Its price can change. PrimePipFX does not hold your funds. Practice deals never move money.</p>
 <ol className="list-decimal pl-5 space-y-2 text-sm">
 <li>Check local eligibility and the provider’s authorization. Currency selection alone does not establish availability.</li>
 <li>Enter your spending amount. Review identity checks, fees, exchange rate and final USDT amount with the provider.</li>
 <li>Use your own receiving address. Confirm the exact USDT network on both sides. The address checker cannot verify ownership.</li>
 <li>Only confirm payment after reviewing all details. Save your receipt and verify arrival using My balances. Never share recovery words or transfer money to someone in chat.</li>
 </ol>
 <div className="flex gap-2"><select className={input} aria-label="Pay currency" value={currency} disabled={busy||!!url} onChange={e=>pick(e.target.value)}>{['PKR','INR','USD','EUR','GBP','AED','CAD','AUD'].map(x=><option key={x}>{x}</option>)}</select>
 <input className={input} aria-label="Spend amount" placeholder="Spend amount" inputMode="decimal" value={amount} disabled={busy||!!url} onChange={e=>enter(e.target.value)}/></div>
 {!ready?<p className="text-amber-300">{mode==='checking'?'Checking provider…':'Purchases are offline. Do not send funds.'}</p>:url?<><button className={btn} onClick={()=>show('')}>Close checkout</button><iframe className="w-full h-[650px]" title="Transak checkout" src={url} allow="camera; microphone; payment"/></>:<button className={btn} disabled={busy||!Number(amount)} onClick={async()=>{
 wait(true);report('')
 try{const r=await fetch(endpoint,{method:'POST',headers:headers(),body:JSON.stringify({amount,currency})});if(!r.ok)throw Error();show((await r.json()).url)}catch{report('Checkout unavailable. Check the amount and currency and retry later.')}finally{wait(false)}
 }}>{mode==='sandbox'?'Open sandbox · test only':'Review with Transak'}</button>}
 {error&&<p role="alert">{error}</p>}</div>
}