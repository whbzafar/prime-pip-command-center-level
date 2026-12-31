import React, { useEffect, useState } from 'react';
import { agentApi } from '../../utils/agentCloud';

/**
 * MT5 Bridge: connect the app to MetaTrader 5 on your own PC.
 * One click pairs a private token and downloads the bridge program; then robots deploy and compile in MT5 from here,
 * your live account and positions show here, and orders you CONFIRM are placed (demo only unless you allow real on the PC).
 */
export const Mt5BridgePanel: React.FC = () => {
  const [st, setSt] = useState<any>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);
  const [ord, setOrd] = useState({ symbol: 'XAUUSD', side: 'buy', lots: '0.01', sl: '', tp: '' });
  const [hist, setHist] = useState<any[] | null>(null);

  const load = () => agentApi('/bridge/status').then((j) => { setSt(j); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { void load(); const id = setInterval(load, 4000); return () => clearInterval(id); }, []);

  const pair = async () => {
    if (st?.paired && !window.confirm('Pairing again creates a new key; the old bridge program stops working until you run the new one. Continue?')) return;
    try {
      const j = await agentApi('/bridge/pair', {});
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j.script], { type: 'text/x-python' })); a.download = 'prime_mt5_bridge.py'; a.click();
      setMsg('Downloaded prime_mt5_bridge.py. On the PC with MT5: install Python, run  pip install MetaTrader5 requests  then  python prime_mt5_bridge.py  and keep that window open.'); setOpen(true); void load();
    } catch (e: any) { setErr(e.message); }
  };
  const waitJob = async (id: string, label: string) => {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const j = await agentApi(`/bridge/job/${id}`).catch(() => null);
      if (j?.job && (j.job.status === 'done' || j.job.status === 'failed')) return j.job;
    }
    setMsg(`${label}: no answer from the bridge yet.`); return null;
  };
  const place = async () => {
    const sl = +ord.sl, lots = +ord.lots;
    if (!(sl > 0)) { setErr('Set a stop loss first.'); return; }
    const acct = st?.account; const where = acct ? `${acct.real ? 'REAL' : 'demo'} account ${acct.login}` : 'MT5';
    if (!window.confirm(`Place ${ord.side.toUpperCase()} ${lots} ${ord.symbol} on your ${where}, stop ${sl}${+ord.tp ? `, target ${ord.tp}` : ''}? This sends a real order to MT5.`)) return;
    setErr(''); setMsg('Sending the order to MT5…');
    try {
      const j = await agentApi('/bridge/order', { ...ord, lots, sl, tp: +ord.tp || 0, confirm: true });
      const job = await waitJob(j.jobId, 'Order');
      if (job) setMsg(job.status === 'done' ? `✅ Order placed: ticket ${job.result?.ticket} at ${job.result?.price}` : `❌ Order refused: ${job.result?.error || job.result?.comment || 'unknown'}`);
      void load();
    } catch (e: any) { setErr(e.message); setMsg(''); }
  };
  const close = async (ticket: number) => {
    if (!window.confirm(`Close position ${ticket} now at market?`)) return;
    try { const j = await agentApi('/bridge/close', { ticket, confirm: true }); const job = await waitJob(j.jobId, 'Close'); if (job) setMsg(job.status === 'done' ? `✅ Closed ${ticket}` : `❌ ${job.result?.error || job.result?.comment}`); void load(); } catch (e: any) { setErr(e.message); }
  };
  const history = async () => {
    setMsg('Reading your MT5 history…');
    try { const j = await agentApi('/bridge/history', { days: 90 }); const job = await waitJob(j.jobId, 'History'); if (job?.status === 'done') { setHist(job.result?.trades || []); setMsg(`Loaded ${job.result?.trades?.length || 0} closed trades from MT5 (last 90 days).`); } else if (job) setMsg(`❌ ${job.result?.error}`); } catch (e: any) { setErr(e.message); }
  };

  const a = st?.account; const on = st?.connected;
  return (
    <div className="rounded-2xl border border-amber-400/30 bg-white/[0.03] p-4" data-testid="mt5-bridge">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">🔌 MT5 Bridge <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${on ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>{on ? `connected · ${a?.real ? 'REAL' : 'demo'} ${a?.login ?? ''}` : st?.paired ? 'paired, bridge not running' : 'not set up'}</span></h2>
        <button onClick={() => setOpen(!open)} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs">{open ? 'Hide' : 'Open'}</button>
        <button onClick={pair} className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-black">{st?.paired ? 'Re-pair & download bridge' : 'Set up: download bridge'}</button>
      </div>
      {err && <p className="mt-2 text-sm text-rose-300">{err}</p>}
      {msg && <p className="mt-2 text-xs text-cyan-200">{msg}</p>}
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          {!on && <ol className="list-decimal space-y-1 pl-5 text-[12.5px] text-slate-300">
            <li>Click <b>Set up</b>: it downloads <code>prime_mt5_bridge.py</code> with your private key inside.</li>
            <li>On the Windows PC where MT5 is open and logged in: install Python 3, then run <code>pip install MetaTrader5 requests</code>.</li>
            <li>Run <code>python prime_mt5_bridge.py</code> and keep the window open. Demo accounts only, unless you start it with <code>--allow-real</code>.</li>
            <li>This panel turns green. Robots from the agent then deploy and compile in MT5 automatically.</li>
          </ol>}
          {on && a && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[['Balance', a.balance], ['Equity', a.equity], ['Free margin', a.free_margin], ['Leverage', `1:${a.leverage}`]].map(([k, v]) => <div key={k as string} className="rounded-lg bg-black/30 px-3 py-2"><div className="text-[10.5px] uppercase text-slate-500">{k}</div><div className="font-bold">{typeof v === 'number' ? `${v.toFixed(2)} ${a.currency}` : v}</div></div>)}
            </div>
          )}
          {on && (
            <div className="rounded-xl border border-white/10 p-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Open positions ({st.positions.length})</div>
              {st.positions.length === 0 ? <p className="text-xs text-slate-500">No open positions.</p> : (
                <table className="w-full text-left text-[12px]"><thead className="text-slate-500"><tr><th>Ticket</th><th>Symbol</th><th>Side</th><th>Lots</th><th>Open</th><th>SL</th><th>TP</th><th>P/L</th><th /></tr></thead>
                  <tbody>{st.positions.map((p: any) => <tr key={p.ticket} className="border-t border-white/5"><td>{p.ticket}</td><td>{p.symbol}</td><td className={p.side === 'buy' ? 'text-emerald-300' : 'text-rose-300'}>{p.side}</td><td>{p.lots}</td><td>{p.open}</td><td>{p.sl || '—'}</td><td>{p.tp || '—'}</td><td className={p.profit >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{p.profit.toFixed(2)}</td><td><button onClick={() => close(p.ticket)} className="text-rose-300 underline">close</button></td></tr>)}</tbody></table>
              )}
            </div>
          )}
          {on && (
            <div className="rounded-xl border border-white/10 p-3">
              <div className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Place an order (you confirm every order)</div>
              <div className="flex flex-wrap items-end gap-2 text-xs">
                {(['symbol', 'lots', 'sl', 'tp'] as const).map((k) => <label key={k} className="flex flex-col gap-0.5 text-slate-400">{k === 'sl' ? 'Stop loss *' : k === 'tp' ? 'Take profit' : k[0].toUpperCase() + k.slice(1)}<input value={(ord as any)[k]} onChange={(e) => setOrd({ ...ord, [k]: e.target.value })} className="w-24 rounded border border-white/15 bg-slate-900 px-2 py-1 text-white" /></label>)}
                <select value={ord.side} onChange={(e) => setOrd({ ...ord, side: e.target.value })} className="rounded border border-white/15 bg-slate-900 px-2 py-1"><option value="buy">Buy</option><option value="sell">Sell</option></select>
                <button onClick={place} className={`pp-keep rounded-lg px-4 py-1.5 font-bold ${ord.side === 'buy' ? 'bg-emerald-500 text-black' : 'bg-rose-500 text-white'}`}>{ord.side === 'buy' ? 'Buy' : 'Sell'} {ord.lots} {ord.symbol}</button>
              </div>
            </div>
          )}
          {on && <div className="flex flex-wrap items-center gap-2"><button onClick={history} className="rounded-lg border border-white/15 px-3 py-1 text-xs">📥 Read last 90 days of MT5 history</button>{hist && <span className="text-xs text-slate-400">{hist.length} trades · win rate {hist.length ? Math.round((hist.filter((t) => t.profit > 0).length / hist.length) * 100) : 0}% · total {hist.reduce((s, t) => s + t.profit, 0).toFixed(2)}</span>}</div>}
          {st?.jobs?.length > 0 && (
            <div className="rounded-xl border border-white/10 p-3"><div className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-400">Recent bridge actions</div>
              <ul className="space-y-0.5 text-[12px]">{st.jobs.map((j: any) => <li key={j.id} className={j.status === 'done' ? 'text-emerald-200' : j.status === 'failed' ? 'text-rose-300' : 'text-slate-400'}>{new Date(j.at).toLocaleTimeString()} · {j.type.replace('_', ' ')} · {j.summary} · {j.status}{j.type === 'deploy_ea' && j.result ? ` · ${j.result.compiled ? 'compiled ✓' : 'not compiled'}` : ''}{j.result?.error ? ` · ${j.result.error}` : ''}</li>)}</ul></div>
          )}
        </div>
      )}
    </div>
  );
};
export default Mt5BridgePanel;
