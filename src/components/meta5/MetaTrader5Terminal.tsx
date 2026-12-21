import React, {useEffect, useState} from 'react';
import {Maximize, Minimize, RefreshCw, ShieldCheck} from 'lucide-react';
import {terminals, type Terminal} from './routes';

export function MetaTrader5Terminal() {
  const [mode, setMode] = useState<Terminal>('MT5 demo');
  const [full, setFull] = useState(false);
  const [revision, setRevision] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(()=>{
    if(!full)return;
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setFull(false)};
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[full]);
  const change=(next:Terminal)=>{
    if(!window.confirm('Reload the terminal? Unsent changes may be lost. Open positions remain with your broker.'))return;
    setMode(next);
    setRevision(v=>v+1);
    setHelp(false);
  };
  const toolbar = <div className="flex flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white sm:px-4">
    <h2 className="mr-auto hidden items-center gap-2 font-semibold md:flex"><ShieldCheck size={18} className="text-cyan-300"/>MetaTrader</h2>
    {Object.keys(terminals).map(key=><button type="button" key={key} aria-pressed={mode===key}
      className={'min-h-10 rounded-lg px-2 sm:px-3 font-semibold '+(mode===key?'bg-cyan-300 text-slate-950':'bg-slate-800 hover:bg-slate-700')}
      onClick={()=>{if(mode!==key)change(key as Terminal)}}>{key}</button>)}
    <button type="button" className="min-h-10 px-1 text-cyan-200" aria-expanded={help} onClick={()=>setHelp(!help)}>Help</button>
    <button type="button" aria-label="Reload terminal" className="grid size-10 place-items-center rounded-lg bg-slate-800" onClick={()=>change(mode)}><RefreshCw size={16}/></button>
    <button type="button" aria-label={full?'Exit full screen':'Full screen'} className="grid size-10 place-items-center rounded-lg bg-slate-800" onClick={()=>setFull(!full)}>{full?<Minimize size={18}/>:<Maximize size={18}/>}</button>
  </div>;
  return <section aria-label="MetaTrader WebTerminal" className={full?'fixed inset-0 z-[2147483646] flex flex-col bg-slate-950':'flex h-[78dvh] min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-950'}>
    {toolbar}
    <div className="bg-slate-900 px-3 py-1.5 text-xs text-slate-200">
      {mode==='MT5 demo'?'MetaQuotes demo · Practice only · Uncheck Save password on shared devices':'Select your broker’s server inside MetaTrader. Check live or demo before trading.'}
      {help&&<p className="mt-2 max-h-28 overflow-auto pb-2">MT5 here is for MetaQuotes demo accounts. Live MT5 needs your broker’s own WebTerminal. In MT4 select your broker in the Server field. Enter credentials only in the MetaTrader window. If your server is absent, your broker may require its own terminal. MT4 requires an MT4 account. For practice select MT5 demo. If the frame stays blank, reload the terminal. Live trades can lose money.</p>}
    </div>
    <iframe key={revision} title={mode+' WebTerminal'} src={terminals[mode]} allowFullScreen
      referrerPolicy="no-referrer" className="min-h-0 w-full flex-1 border-0 bg-white"/>
  </section>;
}
