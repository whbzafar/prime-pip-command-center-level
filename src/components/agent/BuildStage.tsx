import {InkTools} from './LessonInk'
import {previewDocument,previewSandbox} from '../../utils/projectFiles';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { agentApi } from '../../utils/agentCloud';
import { Mt5BridgePanel } from './Mt5BridgePanel';

/**
 * BUILD STUDIO — where Prime Agent shows what it builds, live:
 *  • the build steps as they happen (designing → data → backtest → code),
 *  • a Preview / Code switch (apps render in a sandboxed frame; indicators and bots show their code),
 *  • one-click apply: Pine → TradingView (copied + Pine Editor opened), MQL5 → MT5 (compiled through the
 *    user's own MT5 Bridge, or downloaded), Copy and Download for every file.
 * Also hosts the trade-confirmation card and the MT5 connect panel.
 */
export type BuildFile = { name: string; lang: 'pine' | 'mql5' | 'html' | 'js' | 'python' | 'text'; content: string };
export type BuildDetail = { id: string; title: string; kind: 'indicator' | 'bot' | 'app' | 'code'; steps: { text: string; state: 'run' | 'ok' | 'fail' }[]; files: BuildFile[]; preview?: string; summary?: string[]; view?: 'preview' | 'code' };
export type TradeTicket = { id: string; symbol: string; side: 'buy' | 'sell'; lots: number; sl: number; tp?: number; reason?: string };

export const buildEvent = (d: BuildDetail | null) => window.dispatchEvent(new CustomEvent('ppfx-build', { detail: d }));
export const tradeEvent = (t: TradeTicket) => window.dispatchEvent(new CustomEvent('ppfx-trade-ticket', { detail: t }));
export const mt5Event = () => window.dispatchEvent(new CustomEvent('ppfx-mt5-connect'));

const download = (name: string, content: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };

export async function applyToMt5(file: BuildFile): Promise<string> {
  try {
    const st = await agentApi('/bridge/status');
    if (st.connected) {
      const j = await agentApi('/bridge/deploy', { filename: file.name.endsWith('.mq5') ? file.name : `${file.name}.mq5`, code: file.content });
      for (let k = 0; k < 30; k++) { await new Promise((r) => setTimeout(r, 2000)); const s = await agentApi(`/bridge/job/${j.jobId}`); if (s.job.status === 'done') return s.job.result?.compiled === false ? `Saved in MT5 (${s.job.result?.note || 'compile it in MetaEditor'})` : `Compiled and installed in MT5 ✓ ${s.job.result?.next || ''}`.trim(); if (s.job.status === 'failed') return `MT5 could not compile it: ${s.job.result?.error || String(s.job.result?.log || '').slice(-300) || 'see the MetaEditor log'}`; }
      return 'Sent to MT5 — still compiling; check the Navigator in a moment.';
    }
  } catch { /* not paired: download instead */ }
  download(file.name.endsWith('.mq5') ? file.name : `${file.name}.mq5`, file.content);
  return 'Downloaded the .mq5 file. In MT5: File → Open Data Folder → MQL5 → Experts, paste it, then compile (F7). Or connect your MT5 Bridge for one-click install.';
}
export async function applyToTradingView(file: BuildFile): Promise<string> {
  const ok = await copy(file.content);
  window.open('https://www.tradingview.com/chart/', '_blank', 'noopener');
  return ok ? 'Pine code copied. On TradingView open the Pine Editor (bottom panel), select all, paste (Ctrl+V) and press "Add to chart".' : 'Opened TradingView. Copy the code from the Code tab, paste it into the Pine Editor and press "Add to chart".';
}

export const BuildStage: React.FC = () => {
  const [expanded,expand]=useState(false);
  const [d, setD] = useState<BuildDetail | null>(null);
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [fi, setFi] = useState(0);
  const [msg, setMsg] = useState('');
  const [ticket, setTicket] = useState<TradeTicket | null>(null);
  const [tMsg, setTMsg] = useState(''); const [tBusy, setTBusy] = useState(false);
  const [mt5, setMt5] = useState(false);

  useEffect(() => {
    const b = (e: Event) => { expand(false); const x = (e as CustomEvent).detail as BuildDetail | null; setD((cur) => { if (x && (!cur || cur.id !== x.id)) { setFi(0); setMsg(''); setView(x.view || (x.preview ? 'preview' : 'code')); } return x; }); };
    const t = (e: Event) => { setTicket((e as CustomEvent).detail); setTMsg(''); };
    const m = () => setMt5(true);
    window.addEventListener('ppfx-build', b); window.addEventListener('ppfx-trade-ticket', t); window.addEventListener('ppfx-mt5-connect', m);
    return () => { window.removeEventListener('ppfx-build', b); window.removeEventListener('ppfx-trade-ticket', t); window.removeEventListener('ppfx-mt5-connect', m); };
  }, []);
  const file = d?.files[Math.min(fi, (d?.files.length || 1) - 1)];
  const lines = useMemo(() => (file?.content || '').split('\n'), [file]);

  const confirmTrade = async () => {
    if (!ticket) return; setTBusy(true); setTMsg('Sending to your MT5…');
    try {
      const j = await agentApi('/bridge/order', { symbol: ticket.symbol, side: ticket.side, lots: ticket.lots, sl: ticket.sl, tp: ticket.tp || 0, confirm: true });
      for (let k = 0; k < 20; k++) { await new Promise((r) => setTimeout(r, 1500)); const s = await agentApi(`/bridge/job/${j.jobId}`); if (s.job.status === 'done') { setTMsg(`Order placed ✓ ${s.job.result?.ticket ? `ticket #${s.job.result.ticket}` : ''}`); window.dispatchEvent(new CustomEvent('ppfx-trade-result', { detail: { ok: true, ticket, result: s.job.result } })); return; } if (s.job.status === 'failed') { setTMsg(`MT5 refused: ${s.job.result?.error || s.job.result?.comment || 'see the bridge window'}`); return; } }
      setTMsg('Sent — waiting for MT5 to answer.');
    } catch (e: any) { setTMsg(e.message); } finally { setTBusy(false); }
  };

  return createPortal(
    <>
      {d && (
        <div className={expanded?"fixed inset-0 flex flex-col z-[10010] bg-slate-950 text-white":"fixed inset-x-2 bottom-2 top-16 z-[9986] flex flex-col rounded-2xl border border-fuchsia-400/40 bg-slate-950/[0.97] text-white shadow-2xl backdrop-blur md:inset-x-6 lg:right-[392px]"} data-testid="build-stage">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
            <b className="text-fuchsia-200">🛠 {d.title}</b>
            <div className="ml-auto flex flex-wrap items-center gap-1 text-xs">
              {d.preview && <button onClick={() => setView('preview')} className={`rounded-md px-2 py-0.5 ${view === 'preview' ? 'bg-fuchsia-500 font-bold' : 'border border-white/15'}`}>Preview</button>}
              {d.files.length > 0 && <button onClick={() => setView('code')} className={`rounded-md px-2 py-0.5 ${view === 'code' ? 'bg-fuchsia-500 font-bold' : 'border border-white/15'}`}>Code</button>}
              {file && <button onClick={async () => setMsg((await copy(file.content)) ? 'Copied ✓' : 'Copy blocked — select the code and copy it')} className="rounded-md border border-white/15 px-2 py-0.5">Copy</button>}
              {file && <button onClick={() => download(file.name, file.lang==='html'?previewDocument(file.content):file.content)} className="rounded-md border border-white/15 px-2 py-0.5">Download</button>}
              {file?.lang === 'pine' && <button onClick={async () => setMsg(await applyToTradingView(file))} className="rounded-md bg-sky-500 px-2 py-0.5 font-bold text-black">Apply on TradingView</button>}
              {file?.lang === 'mql5' && <button onClick={async () => { setMsg('Installing…'); setMsg(await applyToMt5(file)); }} className="rounded-md bg-emerald-500 px-2 py-0.5 font-bold text-black">Apply on MT5</button>}
              {d.preview&&<><button className="border border-white/15 rounded-md px-2 py-0.5" onClick={()=>expand(!expanded)}>{expanded?'Exit full screen':'Full screen'}</button>
                <button className="rounded-md bg-cyan-300 text-black px-2 py-0.5" onClick={()=>{window.dispatchEvent(new CustomEvent('ppfx-prime-workspace',{detail:{page:'projects',html:d.preview,title:d.title}}));setD(null);}}>Live edit in Projects</button>
                <InkTools tool={null} choose={pen=>{window.dispatchEvent(new CustomEvent('ppfx-prime-workspace',{detail:{page:'projects',html:d.preview,title:d.title,pen}}));setD(null)}}/></>}
              <button onClick={() => setD(null)} className="rounded-md bg-rose-500 px-2 py-0.5 font-bold">Close ✕</button>
            </div>
          </div>
          {msg && <p className="border-b border-white/5 px-3 py-1.5 text-xs text-emerald-200" dir="auto">{msg}</p>}
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 md:flex-row">
            <aside className="max-h-40 w-full shrink-0 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs md:max-h-none md:w-64">
              <div className="mb-1 font-bold uppercase tracking-wider text-fuchsia-300">Build steps</div>
              <ol className="space-y-1">{d.steps.map((s, i) => <li key={i} className={s.state === 'fail' ? 'text-rose-300' : s.state === 'run' ? 'text-amber-200' : 'text-slate-200'}>{s.state === 'ok' ? '✓' : s.state === 'fail' ? '✕' : '⏳'} {s.text}</li>)}</ol>
              {d.summary && d.summary.length > 0 && <><div className="mb-1 mt-3 font-bold uppercase tracking-wider text-fuchsia-300">Result</div><ul className="space-y-0.5 text-slate-300">{d.summary.map((x, i) => <li key={i} dir="auto">{x}</li>)}</ul></>}
              {d.files.length > 1 && <><div className="mb-1 mt-3 font-bold uppercase tracking-wider text-fuchsia-300">Files</div>{d.files.map((f, i) => <button key={f.name} onClick={() => { setFi(i); setView('code'); }} className={`mb-1 block w-full truncate rounded px-2 py-1 text-left ${i === fi ? 'bg-fuchsia-500/30' : 'hover:bg-white/5'}`}>{f.name}</button>)}</>}
            </aside>
            <div className="relative min-h-[240px] flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#0b1020]">
              {view === 'preview' && d.preview ? <iframe title="Generated app preview" sandbox={previewSandbox} referrerPolicy="no-referrer" srcDoc={previewDocument(d.preview)} className="absolute inset-0 h-full w-full bg-white" />
                : file ? <pre className="absolute inset-0 overflow-auto p-3 font-mono text-[12px] leading-5 text-slate-200">{lines.map((l, i) => <div key={i}><span className="mr-3 inline-block w-8 select-none text-right text-slate-600">{i + 1}</span>{l}</div>)}</pre>
                : <div className="grid h-full place-items-center text-sm text-slate-400">Building…</div>}
            </div>
          </div>
        </div>
      )}
      {ticket && (
        <div className="fixed bottom-24 left-1/2 z-[100001] w-[min(94vw,420px)] -translate-x-1/2 rounded-2xl border border-amber-300/60 bg-slate-950 p-4 text-white shadow-2xl" data-testid="trade-ticket">
          <div className="mb-2 text-sm font-black text-amber-200">Confirm trade on your MT5</div>
          <div className="grid grid-cols-2 gap-1 text-sm"><span>Symbol</span><b>{ticket.symbol}</b><span>Side</span><b className={ticket.side === 'buy' ? 'text-emerald-300' : 'text-rose-300'}>{ticket.side.toUpperCase()}</b><span>Lots</span><b>{ticket.lots}</b><span>Stop loss</span><b>{ticket.sl}</b><span>Take profit</span><b>{ticket.tp || '—'}</b></div>
          {ticket.reason && <p className="mt-2 text-xs text-slate-400" dir="auto">{ticket.reason}</p>}
          <p className="mt-2 text-[11px] text-slate-500">Only you can place it. Demo accounts by default; real accounts only if your bridge runs with --allow-real. Trading carries risk.</p>
          {tMsg && <p className="mt-2 text-xs text-emerald-200">{tMsg}</p>}
          <div className="mt-3 flex gap-2">
            <button disabled={tBusy} onClick={() => void confirmTrade()} className="flex-1 rounded-lg bg-amber-400 py-2 text-sm font-black text-black disabled:opacity-50">Confirm & place</button>
            <button onClick={() => mt5Event()} className="rounded-lg border border-white/15 px-3 text-xs">MT5 setup</button>
            <button onClick={() => setTicket(null)} className="rounded-lg border border-white/15 px-3 text-sm">Cancel</button>
          </div>
        </div>
      )}
      {mt5 && (
        <div className="fixed inset-0 z-[100000] grid place-items-center bg-black/60 p-3" onClick={() => setMt5(false)}>
          <div className="max-h-[90vh] w-[min(96vw,760px)] overflow-y-auto rounded-2xl border border-emerald-400/40 bg-slate-950 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center"><b className="text-emerald-200">Connect your MT5</b><button onClick={() => setMt5(false)} className="ml-auto rounded-md bg-rose-500 px-2 py-0.5 text-xs font-bold">Close ✕</button></div>
            <Mt5BridgePanel />
          </div>
        </div>
      )}
    </>,
    document.body,
  );
};
export default BuildStage;
