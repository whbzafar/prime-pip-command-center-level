import './wallet.css';
import {identity, networks, summary, readWatch, type Quotes, type Watch} from './portfolio';
import {getStoredUser,getStoredToken} from '../../utils/authClient';
import { DealBoard } from './DealBoard';
import React, { useEffect, useState } from 'react';
import { Wallet, ShieldCheck, ArrowLeft, ArrowLeftRight, ChevronRight, ArrowDownLeft, Eye, EyeOff, ScanLine, BookOpen, Calculator, AlertTriangle, ExternalLink, Trash2, Plus, RefreshCw, CheckCircle2, XCircle, Lock } from 'lucide-react';
import { checkAddress, type AddrResult } from '../../utils/walletAddress';
import { fetchBalance, NET_INFO, type Net } from '../../utils/walletBalance';

/**
 * WALLET — a safe USDT hub. It never holds, sends, buys or sells money or crypto for anyone and never asks for a seed phrase or key.
 * It helps members check an address before they send, watch their own public balances, work out a deal, and understand the provider guide.
 */
const num = (v: string) => { const n = parseFloat(v.replace(/,/g, '')); return Number.isFinite(n) && n >= 0 ? n : 0; };
const money = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

const CHECKLIST = [
  'I use only a platform that holds a PVARA licence or No-Objection Certificate (see "Provider guide").',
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

const tools = {
 HOME:['Overview',Wallet], WATCH:['Addresses',Plus], BUY:['Buy USDT',ArrowDownLeft],
 DEALS:['Practice deals',ArrowLeftRight], CHECK:['Check address',ScanLine], CALC:['Calculator',Calculator],
 SAFETY:['Safety checklist',ShieldCheck], LICENSED:['Provider guide',BookOpen]
} as const;
type Tab=keyof typeof tools;
const card='rounded-2xl border border-white/10 bg-[#1b1c21] p-5';
const input='w-full min-w-0 rounded-xl border border-white/15 bg-[#101115] px-3 py-3 text-sm text-white';
const btn='inline-flex items-center justify-center gap-2 rounded-xl bg-[#ea354a] px-4 py-3 text-sm font-bold text-white hover:bg-[#c71c36] disabled:opacity-50';
const legacy='ppfx_wallet_watch_v1';
const amount=(v:number|null)=>v===null?'—':v>0&&v<0.000001?'<0.000001':v.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:6});

export default function WalletHub(){
 const owner=getStoredUser()?.id;
 return <div key={owner}><Portfolio storage={owner?'ppfx_wallet_v2:'+owner:''}/></div>;
}

function Portfolio({storage}:{storage:string}){
 const [tab,go]=useState<Tab>('HOME');
 const [mask,hide]=useState(false);
 const [list,setList]=useState<Watch[]>(()=>storage?readWatch(storage):[]);
 const [prices,update]=useState<Quotes>({});
 const [revision,refresh]=useState(0);
 const [busy,setBusy]=useState(false);
 const [error,report]=useState('');
 const [net,select]=useState<Net>('TRC20');
 const [label,setLabel]=useState('');
 const [address,setAddress]=useState('');
 const [adding,lock]=useState(false);
 const [hasOld]=useState(()=>!!storage&&!!readWatch(legacy).length);
 const [filter,filterBy]=useState<Net|null>(null);
 useEffect(()=>{
   let active=true;
   let timer:ReturnType<typeof setTimeout>|undefined;
   if(!list.length){update({});setBusy(false);return}
   async function load(){
     setBusy(true);
     const next:Quotes={};
     const queue=list.slice();
     async function worker(){
       while(active && queue.length){
         const w=queue.shift()!;
         try {next[identity(w)]=await fetchBalance(w.net,w.address)}
         catch {next[identity(w)]=null}
       }
     }
     await Promise.all([worker(),worker(),worker()]);
     if(active){
       update(next);setBusy(false);
       const tick=()=>{if(!active)return;if(document.hidden)timer=setTimeout(tick,15000);else void load()};
       timer=setTimeout(tick,90000);
     }
   }
   void load();
   return ()=>{active=false;clearTimeout(timer)};
 },[list,revision]);
 const save=(items:Watch[])=>{
   if(storage){
     try {localStorage.setItem(storage,JSON.stringify(items))}
     catch {report('Browser storage is unavailable. Changes were not saved.');return false}
   }
   setList(items);report('');return true;
 };
 async function add(){
   lock(true);report('');
   try{
     const r=await checkAddress(address.trim());
     if(r.kind==='secret'){setAddress('');return report('Private information removed. Only use a public address.')}
     if(r.kind==='invalid'||r.kind==='empty'||r.kind==='solana')return report('Use a valid TRON, Ethereum or BNB Smart Chain public address.');
     if(r.kind==='evm'&&r.checksum==='bad')return report('Address checksum failed. Copy it again from the source.');
     if((r.kind==='tron')!==(net==='TRC20'))return report('Address and network do not match.');
     const w={id:crypto.randomUUID(),net,address:r.address,label:label.trim()||NET_INFO[net].label};
     if(list.some(i=>identity(i)===identity(w)))return report('This address is already tracked on that network.');
     if(list.length>=12)return report('You can track up to 12 addresses.');
     if(save([...list,w])){setAddress('');setLabel('');filterBy(null)}
   } catch {report('Could not validate this address. Try again.')}
   finally{lock(false)}
 }
 const total=summary(list,prices);
 const home=tab==='HOME';
 const navigate=(id:Tab)=>{report('');go(id)};
 function action(id:Tab){
   const [name,Icon]=tools[id];
   return <button key={id} onClick={()=>navigate(id)}><span><Icon size={20}/></span>{name}</button>
 }
 return <div className="pw-home" data-testid="wallet-hub">
   <div className="pw-head">
     <div className="pw-title">{home?<span className="pw-brand"><Wallet size={22}/></span>:<button onClick={()=>navigate('HOME')} aria-label="Back to wallet"><ArrowLeft size={20}/></button>}
       <h1>{home?'Wallet':tools[tab][0]}</h1></div>
     <div className="pw-title">
       <button aria-label={mask?'Show wallet':'Hide wallet'} aria-pressed={mask} onClick={()=>hide(!mask)}>{mask?<EyeOff size={19}/>:<Eye size={19}/>}</button>
       <button aria-label="Refresh balances" disabled={busy||!list.length||mask} onClick={()=>refresh(x=>x+1)}><RefreshCw size={18} className={busy?'animate-spin':''}/></button>
     </div>
   </div>
   {mask&&<button className="pw-mask" onClick={()=>hide(false)}><Lock size={24}/> Wallet hidden · Show wallet</button>}
   <div hidden={mask}>
   {home?<div className="pw-layout">
     <div className="pw-left">
       <div className="pw-card">
         <svg aria-hidden="true" viewBox="0 0 260 240" preserveAspectRatio="xMidYMid slice">
           {Array.from({length:36},(_,i)=><ellipse key={i} cx="165" cy="115" rx={65+i*1.4} ry={90-i*1.6} transform={'rotate('+(i*3.7)+' 165 115)'} fill="none" stroke="white" strokeOpacity=".28" strokeWidth=".85"/>)}
         </svg>
         <span>PRIMEPIP<span style={{opacity:.75}}>FX</span></span>
         <div className="pw-sum" aria-live="polite">
           <p>{total.complete?'Watched balance':total.count?'Partial balance':'Watched balance'}</p>
           <strong>{amount(total.total)} <small>USDT</small></strong>
           <p>{!list.length?'Add a public address to start':busy?'Updating balances…':total.count+' of '+list.length+' addresses updated'}{total.at?' · '+new Date(total.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):''}</p>
         </div>
         <span className="pw-tag">Read only</span>
       </div>
       <div className="pw-actions">{action('WATCH')}{action('BUY')}{action('CHECK')}{action('DEALS')}</div>
     </div>
     <div className="pw-assets">
       <div className="pw-head"><h2>Assets</h2><button onClick={()=>{filterBy(null);navigate('WATCH')}}>Manage <ChevronRight size={16}/></button></div>
       {networks.map((n,i)=>{
         const rows=list.filter(w=>w.net===n), data=summary(rows,prices);
         return <button className="pw-asset" key={n} onClick={()=>{select(n);filterBy(n);navigate('WATCH')}}>
           <span className={'pw-coin pw-c'+i}><svg viewBox="0 0 32 32" width="27" height="27" fill="white" aria-hidden="true"><path d="M6 6H26V10H18V26H14V10H6Z"/><ellipse cx="16" cy="15" rx="13" ry="2.6" stroke="white" fill="none"/></svg><i/></span>
           <span><b>USDT</b><small>{NET_INFO[n].label}</small></span>
           <span><b>{rows.length?amount(data.total):'Add'}</b><small>{!rows.length?'Address':busy?'Updating…':data.complete?rows.length+' tracked':data.count?'Partial':'Unavailable'}</small></span>
           <ChevronRight size={16}/>
         </button>
       })}
       <div className="pw-helpers">{action('CALC')}{action('SAFETY')}{action('LICENSED')}</div>
     </div>
   </div>:tab==='WATCH'?<div className={card+' space-y-4'}>
    <p>Track public balances through TronGrid and PublicNode. Never enter private keys or recovery words. {storage?'Saved to this browser for your profile.':'This session only.'}</p>
    <form onSubmit={e=>{e.preventDefault();void add()}} className="grid gap-3 md:grid-cols-[140px_1fr_2fr_auto]">
      <select className={input} value={net} aria-label="Network" onChange={e=>select(e.target.value as Net)}>{networks.map(n=><option key={n}>{n}</option>)}</select>
      <input value={label} onChange={e=>setLabel(e.target.value)} className={input} aria-label="Address label" maxLength={40} placeholder="Label (optional)"/>
      <input value={address} required autoComplete="off" spellCheck={false} aria-label="Public address" className={input} placeholder="Public address" onChange={e=>setAddress(e.target.value)}/>
      <button className={btn} disabled={adding}>Add address</button>
    </form>
    {hasOld&&!list.length&&<button className="underline" disabled={adding} onClick={()=>{if(window.confirm('Import the previous watchlist from this browser? Continue only if those addresses belong to you. Public nodes will receive the addresses for balance checks.'))save(readWatch(legacy))}}>Import previous browser watchlist</button>}
    {error&&<p role="alert" className="text-red-300">{error}</p>}
    {filter&&<button className="underline" onClick={()=>filterBy(null)}>Showing {filter} · Show all</button>}
    {list.filter(w=>!filter||filter===w.net).map(w=>{
      const b=prices[identity(w)];
      return <div key={w.id} className="flex flex-wrap items-center gap-3 border-t border-white/10 py-3">
        <div className="min-w-0 flex-1 break-words"><b>{w.label} · {w.net}</b><br/>
        <a href={NET_INFO[w.net].explorer(w.address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-rose-300">{w.address.slice(0,8)}…{w.address.slice(-6)}<ExternalLink size={14}/></a></div>
        <div className="text-right">{b?<><b>{amount(b.usdt)} USDT</b><br/>{amount(b.native)} {NET_INFO[w.net].native}</>:busy?'Loading…':'Unavailable'}</div>
        <button className="p-3" disabled={adding} aria-label={'Remove '+w.label} onClick={()=>{if(window.confirm('Remove this address from the watchlist? Your funds will be unaffected.'))save(list.filter(i=>i.id!==w.id))}}><Trash2 size={16}/></button>
      </div>
    })}
   </div>:<div className="pw-tool">{({BUY:<Purchase/>,DEALS:<DealBoard/>,CHECK:<Checker/>,CALC:<DealCalc/>,SAFETY:<Safety/>,LICENSED:<Licensed/>})[tab]}</div>}
   </div>
   <p className="pw-note"><ShieldCheck size={16}/>PrimePipFX tracks public addresses. It never holds your funds. Practice deals move no money.</p>
 </div>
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
        <p className={`mt-4 rounded-lg px-3 py-2 text-sm font-semibold ${all ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>{all ? 'Checklist complete. This does not verify the recipient or guarantee safety.' : 'Tick every line before you send. If any line is not true, stop.'}</p>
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

const currencies=['PKR','INR','USD','EUR','GBP','AED','CAD','AUD'];
function DealCalc() {
  const [currency,pick]=useState('PKR');
  const [side, setSide] = useState<'BUY' | 'SELL'>('SELL'); const [amt, setAmt] = useState(''); const [rate, setRate] = useState(''); const [feeP, setFeeP] = useState('0'); const [net, setNet] = useState('0');
  const a = num(amt), r = num(rate), f = num(feeP) / 100, n = num(net);
  const gross = a * r; const fee = gross * f;
  const valid=[amt,rate,feeP,net].every(x=>/^\d+(?:\.\d+)?$/.test(x)) && a>0 && r>0 && f<=1 && Number.isFinite(gross+fee) && (side==='SELL'||n<=a);
  const out = side === 'SELL' ? { label: 'You receive', value: gross - fee, extra: `USDT you give: ${money(a)} (+ ${money(n)} USDT network fee if you pay it)` } : { label: 'You pay', value: gross + fee, extra: `USDT you get: ${money(Math.max(0, a - n))} after a ${money(n)} USDT network fee` };
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-lg font-bold text-white">Deal calculator</h2>
      <label>Settlement currency<select className={input} value={currency} onChange={e=>{pick(e.target.value);setRate('')}}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
      <p className="text-sm text-slate-400">Type your own agreed rate. We do not quote or guess prices. Use it to check a deal you already made on a licensed platform.</p>
      <div className="flex gap-2">{(['SELL', 'BUY'] as const).map((s) => (<button key={s} onClick={() => setSide(s)} className={`rounded-lg px-4 py-2 text-sm font-bold ${side === s ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{s} USDT</button>))}</div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[['USDT amount', amt, setAmt], ['Rate ('+currency+' per USDT)', rate, setRate], ['Platform fee %', feeP, setFeeP], ['Network fee (USDT)', net, setNet]].map(([l, v, s]: any) => (
          <label key={l} className="text-xs text-slate-400">{l}<input inputMode="decimal" className={`${input} mt-1`} value={v} onChange={(e) => s(e.target.value)} /></label>))}
      </div>
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4"><p className="text-sm text-slate-300">{out.label}</p><p className="text-3xl font-black text-cyan-200">{valid ? money(out.value)+' '+currency : '—'}</p><p className="text-xs text-slate-400">{valid?out.extra:'Enter positive amounts and a valid rate. Fees cannot exceed the amount.'}</p>{valid && f > 0 && <p className="text-xs text-slate-500">Platform fee: {money(fee)} {currency}</p>}</div>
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
          <li>It asks you to verify your identity (KYC). Identity checks alone do not prove a provider is legitimate.</li>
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
 useEffect(()=>{fetch(endpoint,{headers:headers(),signal:AbortSignal.timeout(12000)}).then(r=>r.json()).then(d=>status(d.mode)).catch(()=>status('offline'))},[])
 const ready=mode==='production'||mode==='sandbox'
 return <div className={card+' space-y-4'}>
 <h2 className="text-xl font-bold">Buy USDT · provider checkout</h2>
 <p>USDT is a digital token, not a US dollar bank balance. Its price can change. PrimePipFX does not hold your funds. Practice deals never move money.</p>
 <ol className="list-decimal pl-5 space-y-2 text-sm">
 <li>Check local eligibility and the provider’s authorization. Currency selection alone does not establish availability.</li>
 <li>Enter your spending amount. Review identity checks, fees, exchange rate and final USDT amount with the provider.</li>
 <li>Use your own receiving address. Confirm the exact USDT network on both sides. The address checker cannot verify ownership.</li>
 <li>Only confirm payment after reviewing all details. Save your receipt and verify arrival under Addresses. Never share recovery words or transfer money to someone in chat.</li>
 </ol>
 <div className="flex gap-2"><select className={input} aria-label="Pay currency" value={currency} disabled={busy||!!url} onChange={e=>pick(e.target.value)}>{currencies.map(x=><option key={x}>{x}</option>)}</select>
 <input className={input} aria-label="Spend amount" placeholder="Spend amount" inputMode="decimal" value={amount} disabled={busy||!!url} onChange={e=>enter(e.target.value)}/></div>
 {!ready?<p className="text-amber-300">{mode==='checking'?'Checking provider…':'Purchases are offline. Do not send funds.'}</p>:url?<><button className={btn} onClick={()=>show('')}>Close checkout</button><iframe className="w-full h-[650px]" title="Transak checkout" src={url} allow="camera; microphone; payment"/></>:<button className={btn} disabled={busy||!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0} onClick={async()=>{
 wait(true);report('')
 try{const r=await fetch(endpoint,{method:'POST',headers:headers(),body:JSON.stringify({amount,currency})});if(!r.ok)throw Error();show((await r.json()).url)}catch{report('Checkout unavailable. Check the amount and currency and retry later.')}finally{wait(false)}
 }}>{mode==='sandbox'?'Open sandbox · test only':'Review with Transak'}</button>}
 {error&&<p role="alert">{error}</p>}</div>
}