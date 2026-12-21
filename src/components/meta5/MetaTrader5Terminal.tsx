import React, {useEffect, useRef, useState} from 'react';
import {ExternalLink, Monitor, Smartphone, ShieldCheck, Maximize, Minimize} from 'lucide-react';
import {apps, brokerLink, demo, device, downloads, type Device} from './routes';

const outside = {target:'_blank', rel:'noopener noreferrer', referrerPolicy:'no-referrer'} as const;
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 font-semibold transition focus-visible:outline focus-visible:outline-offset-4 focus-visible:outline-cyan-300 ';
const primary = action+'bg-cyan-300 text-slate-950 hover:bg-cyan-200';
const secondary = action+'border border-slate-600 bg-slate-900 text-slate-100 hover:border-cyan-300';
const field = 'w-full min-w-0 rounded-xl border border-slate-600 bg-slate-950 px-3 py-3 text-base text-white focus:border-cyan-300';

export function MetaTrader5Terminal() {
  const [platform,setPlatform] = useState<Device>(()=>typeof navigator==='undefined'?'Desktop':device(navigator.userAgent,navigator.maxTouchPoints));
  const mobile = platform==='Android'||platform==='iPhone / iPad';
  const Icon = mobile ? Smartphone : Monitor;
  const [broker,setBroker] = useState<'custom'|'forex'>('custom');
  const [link,setLink] = useState('');
  const [review,setReview] = useState(false);
  const url = brokerLink(link);
  const [practice,setPractice] = useState(false);
  const [full,setFull] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!full)return;
    const key = (event:KeyboardEvent)=>{if(event.key==='Escape')setFull(false)};
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[full]);
  useEffect(()=>{if(practice)panel.current?.scrollIntoView({block:'nearest'})},[practice]);
  return <section aria-label="MetaTrader 5" className="mx-auto max-w-6xl space-y-4 rounded-3xl border border-slate-700 bg-[#080f1d] p-4 text-sm leading-relaxed text-slate-300 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Trading platforms</p>
      <h2 className="text-3xl font-bold text-white">MetaTrader 5</h2></div>
      <label className="flex min-w-0 items-center gap-2"><Icon size={22}/><select aria-label="Device" className={field} value={platform} onChange={e=>setPlatform(e.target.value as Device)}>
        {Object.keys(apps).map(x=><option key={x}>{x}</option>)}</select></label>
    </header>
    <div className="grid gap-4 md:grid-cols-2">
      <article className="min-w-0 space-y-4 rounded-2xl border border-cyan-800 bg-gradient-to-br from-cyan-950 to-slate-950 p-5">
        <h3 className="text-xl font-semibold text-white">MT5 for {platform}</h3>
        <p>{mobile?'Open the official app and go to account management. Choose a new account and search for your broker.':'Use desktop MT5 for Expert Advisors and Strategy Tester. In File → Open an Account, search for your broker.'}</p>
        <a {...outside} className={primary} href={apps[platform]}>{mobile?'Get the official app':'Official MT5 downloads'} <ExternalLink size={16}/></a>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Choose an existing account or request a demo if your broker offers one.</li>
          <li>Match the server name exactly to your broker’s instructions. Demo and live servers can differ.</li>
          <li>Sign in inside MT5. Investor access is read-only. Check the account number and mode before placing orders.</li>
        </ol>
        <a {...outside} className="text-cyan-300 underline" href={mobile?downloads:'https://www.metatrader5.com/en/terminal/help/startworking/authorization'}>{mobile?'Other installation options':'Account connection help'}</a>
      </article>
      <article className="min-w-0 space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-5">
        <h3 className="text-xl font-semibold text-white">Broker WebTerminal</h3>
        <p>For live or demo access, open your broker’s official MT5 site in a separate tab. Your account type is set by the broker.</p>
        <select aria-label="Broker" className={field} value={broker} onChange={e=>{setBroker(e.target.value as 'custom'|'forex');setReview(false);setLink('')}}>
          <option value="custom">My broker’s WebTerminal link</option><option value="forex">FOREX.com · US</option>
        </select>
        {broker==='forex'?<a {...outside} className={primary} href="https://www.forex.com/en-us/trading-platforms/mt5-web-trading/">FOREX.com US MT5 sign-in options <ExternalLink size={16}/></a>:
        <form onSubmit={e=>{e.preventDefault();setReview(true)}} className="space-y-3">
          <label className="block">Public HTTPS address from your broker
            <input className={field} autoComplete="off" spellCheck={false} autoCapitalize="none" inputMode="url" value={link} maxLength={1024} placeholder="https://mt5.example.com/terminal" onChange={e=>{setLink(e.target.value);setReview(false)}}/>
          </label>
          {!review||!url?<button className={secondary}>Review address</button>:null}
          {review && (!url?<p role="alert" className="text-amber-200">Use your broker’s public HTTPS link without login details, query parameters or fragments.</p>:
            <div className="space-y-2"><p className="break-all text-amber-200">Unverified destination · {url.hostname}</p>
            <p>Compare this domain with your broker’s official website before continuing.</p>
            <a {...outside} className={primary} href={url.href}>Open broker site <ExternalLink size={16}/></a></div>)}
        </form>}
        <p className="flex gap-2 text-xs"><ShieldCheck className="shrink-0" size={18}/>Never enter passwords or sign-in tokens here. If your broker has no web terminal, use the official app.</p>
      </article>
    </div>
    <div ref={panel} className={full?'fixed inset-0 z-[9999] flex flex-col overflow-auto bg-slate-950 p-2':'rounded-2xl border border-slate-700 bg-slate-950 p-3'}>
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <div className="mr-auto"><h3 className="font-bold text-white">MetaQuotes demo</h3>Practice only · No real funds</div>
        <a {...outside} href={demo} className={secondary}>Open demo in new tab <ExternalLink size={15}/></a>
        {practice&&<button className={secondary} onClick={()=>setFull(!full)}>{full?<Minimize size={16}/>:<Maximize size={16}/>}{full?'Exit full screen':'Full screen'}</button>}
        <button className={secondary} onClick={()=>{setFull(false);setPractice(!practice)}}>{practice?'Close demo':'Try demo here'}</button>
      </div>
      {practice&&<><p className="mb-2 text-xs">If sign-in stalls or cookies are blocked, use the new tab option. Leaving this category closes the embedded demo.</p>
        <iframe title="Official MetaQuotes MT5 practice terminal" src={demo} referrerPolicy="no-referrer" className={full?'min-h-72 w-full flex-1':'h-[74dvh] w-full rounded-xl'} /></>}
    </div>
    <p className="text-xs">Live orders can lose real money. Trading permissions, quotes and available instruments depend on your broker. PrimePipFX does not execute orders or automatically import trades from this page.</p>
  </section>;
}
