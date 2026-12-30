import React, { useEffect, useMemo, useState } from 'react';
import { BiasBoard, readIndiaFocus } from './IndiaBias';

/** Indian markets: official NSE index numbers, Nifty 50 company fundamentals and the Indian economy — live, dated, never invented. */
type Idx = { name: string; last: number; change: number | null; changePct: number | null; yearHigh: number | null; yearLow: number | null; pe: number | null; pb: number | null; divYield: number | null; advances: number | null; declines: number | null; unchanged: number | null; chg30d: number | null; chg365d: number | null; posIn52w: number | null; asOf: string };
type Stk = { quoteOnly?: boolean; fetchedAt?: number; sym: string; name: string; group: string; sector: string | null; price: number | null; changePct: number | null; priceAt: number; marketCap: number | null; pe: number | null; forwardPe: number | null; pb: number | null; evEbitda: number | null; divYield: number | null; roe: number | null; roa: number | null; opMargin: number | null; netMargin: number | null; grossMargin: number | null; revGrowth: number | null; earnGrowth: number | null; debtToEquity: number | null; currentRatio: number | null; fcf: number | null; beta: number | null; high52: number | null; low52: number | null; targetMean: number | null; analysts: number | null; rating: number | null; sectorPeMedian?: number | null; valuation?: 'cheaper' | 'in line' | 'dearer' | null };
type Mac = { id: string; label: string; value: number; unit: string; date: string; source: string; meaning: string; prev?: number | null };
type Payload = { ok: boolean; marketOpen: boolean; data: { updatedAt: string; indices: Idx[]; stocks: Stk[]; macro: Mac[]; usdinr: { rate: number; at: number } | null; sensex: { last: number; prev: number | null; at: number } | null; status: Record<string, string> }; guide: Record<string, { key: string[]; skip: string[]; why: string }> };

const f = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const big = (n: number | null) => (n === null ? '—' : n >= 1e12 ? `₹${f(n / 1e12, 2)} lakh crore` : n >= 1e7 ? `₹${f(n / 1e7, 0)} crore` : `₹${f(n, 0)}`);
const tone = (n: number | null) => (n === null ? 'text-slate-400' : n > 0 ? 'text-emerald-400' : n < 0 ? 'text-rose-400' : 'text-slate-300');
const ago = (t: number | string) => { const ms = Date.now() - (typeof t === 'number' ? t : Date.parse(t)); if (!Number.isFinite(ms)) return ''; const m = Math.round(ms / 60000); return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

const LABELS: Record<string, { name: string; fmt: (s: Stk) => string; plain: string }> = {
  pe: { name: 'P/E ratio', fmt: (s) => f(s.pe, 1), plain: 'Price divided by yearly profit per share. Lower can mean cheaper, but check growth.' },
  pb: { name: 'Price / Book', fmt: (s) => f(s.pb, 2), plain: 'Share price compared with the company\'s net worth per share. The key yardstick for banks.' },
  roe: { name: 'Return on equity', fmt: (s) => (s.roe === null ? '—' : `${f(s.roe, 1)}%`), plain: 'Profit made for every ₹100 of shareholders\' money. Above 15% is usually considered strong.' },
  roa: { name: 'Return on assets', fmt: (s) => (s.roa === null ? '—' : `${f(s.roa, 1)}%`), plain: 'Profit made from everything the company owns.' },
  divYield: { name: 'Dividend yield', fmt: (s) => (s.divYield === null ? '—' : `${f(s.divYield, 2)}%`), plain: 'Yearly cash dividend as a percent of the share price.' },
  revGrowth: { name: 'Sales growth', fmt: (s) => (s.revGrowth === null ? '—' : `${f(s.revGrowth, 1)}%`), plain: 'How much sales grew compared with a year ago.' },
  opMargin: { name: 'Operating margin', fmt: (s) => (s.opMargin === null ? '—' : `${f(s.opMargin, 1)}%`), plain: 'Profit from the business before interest and tax, per ₹100 of sales.' },
  debtToEquity: { name: 'Debt / Equity', fmt: (s) => (s.debtToEquity === null ? '—' : `${f(s.debtToEquity, 2)}x`), plain: 'Borrowings compared with shareholders\' money. Below 1x is comfortable for most companies.' },
  evEbitda: { name: 'EV / EBITDA', fmt: (s) => f(s.evEbitda, 1), plain: 'Company value (including debt) divided by operating profit. Good for comparing companies with different debt.' },
  fcf: { name: 'Free cash flow', fmt: (s) => big(s.fcf), plain: 'Cash left after running the business and investing. Positive and growing is healthy.' },
  currentRatio: { name: 'Current ratio', fmt: (s) => f(s.currentRatio, 2), plain: 'Short-term assets versus short-term bills. Above 1 means it can pay near-term bills.' },
  grossMargin: { name: 'Gross margin', fmt: (s) => (s.grossMargin === null ? '—' : `${f(s.grossMargin, 1)}%`), plain: 'Money left from sales after the direct cost of making the product.' },
};

let recent:Payload|undefined
function IndiaSummary({data}:{data:Payload['data']}){
 const cards=[['policy','RBI repo'],['cpi_yoy','Inflation YoY'],['gdp_yoy','Quarterly GDP YoY']]
 const policy=data.macro.find(m=>m.id==='policy'),inflation=data.macro.find(m=>m.id==='cpi_yoy')
 return <section className="mt-4 border-t border-slate-800 pt-3" aria-label="India summary">
 <div className="grid gap-2 sm:grid-cols-3">{cards.map(([id,name])=>{
   const m=data.macro.find(x=>x.id===id)
   return <div key={id} className="rounded-xl bg-slate-900 px-3 py-2"><div className="text-xs text-slate-400">{name}</div>
   <strong className="text-lg text-white">{m?f(m.value,2)+'%':'Awaiting release'}</strong>
   {m&&<div className="text-xs text-slate-300">{m.prev!=null?'Previous '+f(m.prev,2)+'% · ':''}Released {m.date}</div>}</div>
 })}</div>
 <p className="mt-2 text-sm text-slate-200">{policy&&policy.prev!=null?(policy.value===policy.prev?'The RBI held its repo rate. ':('The RBI '+(policy.value>policy.prev?'raised':'cut')+' its repo rate by '+Math.round(Math.abs(policy.value-policy.prev)*100)+' basis points. ')):''}
 {inflation&&inflation.prev!=null?(inflation.value>inflation.prev?'Inflation accelerated. Persistent price pressure can make rate cuts less likely.':inflation.value<inflation.prev?'Inflation eased. Sustained cooling may give the RBI room to cut.':'Inflation was unchanged.'):''}</p>
 <small className="text-slate-400">TradingView economic calendar · See Economy for observation periods. {data.stocks.length} NSE companies available. {data.status.macro}</small>
 </section>
}
export const IndiaMarketsView: React.FC = () => {
  const [focus] = useState<string | null>(() => readIndiaFocus());
  const [p, setP] = useState<Payload | null>(()=>recent&&Date.now()-Date.parse(recent.data.updatedAt)<300000?recent:null); const [err, setErr] = useState(''); const [tab, setTab] = useState<'bias' | 'idx' | 'stk' | 'eco'>('bias'); const [sel, setSel] = useState(''); const [q, setQ] = useState(''); const [grp, setGrp] = useState('All');
  useEffect(() => { let off = false; let busy=false; const get = () => {if(document.hidden||busy)return;busy=true;return fetch('/api/india/fundamentals',{signal:AbortSignal.timeout(20000)}).then((r) => r.json()).then((j) => { if (off) return; if (j?.ok) { recent=j; setP(j); setErr(''); } else setErr(j?.error || 'No data yet'); }).catch(() => !off && setErr('Could not reach the server — retrying.')).finally(()=>{busy=false})}; document.addEventListener('visibilitychange',get);get(); const t = setInterval(() => { if (!document.hidden) get(); }, 60_000); return () => { off = true; document.removeEventListener("visibilitychange",get);clearInterval(t); }; }, []);
  const d = p?.data; const stocks = d?.stocks || [];
  const groups = useMemo(() => ['All', ...Array.from(new Set(stocks.map((s) => s.group)))], [stocks]);
  const list = stocks.filter((s) => (grp === 'All' || s.group === grp) && (!q || (s.sym + s.name).toLowerCase().includes(q.toLowerCase())));
  const cur = stocks.find((s) => s.sym === sel);
  const Tab = (id: typeof tab, label: string) => <button key={id} onClick={() => setTab(id)} className={`px-4 py-2 rounded-xl text-sm font-bold border ${tab === id ? 'bg-orange-500/15 border-orange-400/60 text-orange-200' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}>{label}</button>;
  if (!d) return <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-8 text-slate-300">{err ? <><b>Indian market data</b><p className="mt-1 text-sm text-slate-400">{err}</p></> : 'Loading Indian market data…'}</div>;
  return (
    <div className="space-y-4" data-testid="india-markets">
      <div className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold text-slate-100">🇮🇳 Indian Markets</h2>
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${p?.marketOpen ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/60 text-slate-300'}`}>{p?.marketOpen ? 'Regular NSE hours' : 'Outside regular hours'}</span>
          <span className="text-xs text-slate-400">Last check {ago(d.updatedAt)}</span>
          {d.usdinr && <span className="text-xs text-slate-300">USD/INR ({ago(d.usdinr.at)}) <b>{f(d.usdinr.rate, 2)}</b></span>}
          {d.sensex && <span className="text-xs text-slate-300">Sensex ({ago(d.sensex.at)}) <b>{f(d.sensex.last, 0)}</b>{d.sensex.prev ? <span className={tone(d.sensex.last - d.sensex.prev)}> {f(((d.sensex.last / d.sensex.prev) - 1) * 100, 2)}%</span> : null}</span>}
        </div>
        {err&&<p role="status" className="text-amber-300">{err}</p>}
        <IndiaSummary data={d}/>
        <p className="mt-2 text-xs text-slate-400">Hours exclude weekends but do not check exchange holidays. Quotes may be delayed. Yahoo Finance supplies NSE company data and backup quotes.</p>
        <div className="mt-3 flex flex-wrap gap-2">{Tab('bias', 'Bullish / Bearish')}{Tab('idx', 'Indices')}{Tab('stk', 'NSE stocks')}{Tab('eco', 'Economy')}</div>
      </div>

      {tab === 'bias' && <BiasBoard initialSymbol={focus} />}

      {tab === 'idx' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {!d.indices.length&&<p>Index feed unavailable. Retrying automatically.</p>}{d.indices.map((i) => i.name === 'INDIA VIX' ? (
          <div key={i.name} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4"><small className="text-slate-400">{i.asOf}</small><div className="flex justify-between"><b>India VIX</b><span className={tone(i.changePct)}>{f(i.changePct)}%</span></div><div className="text-2xl font-bold">{f(i.last)}</div><p className="mt-1 text-xs text-slate-400">The “fear gauge”: how much movement option traders expect in Nifty over the next 30 days. Higher means more fear and bigger swings.</p></div>
        ) : (
          <div key={i.name} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4"><small className="text-slate-400">{i.asOf}</small>
            <div className="flex justify-between gap-2"><b className="text-slate-100">{i.name.replace('NIFTY', 'Nifty')}</b><span className={`font-semibold ${tone(i.changePct)}`}>{i.changePct !== null && i.changePct > 0 ? '+' : ''}{f(i.changePct)}%</span></div>
            <div className="text-2xl font-bold text-white">{f(i.last)}</div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs"><div><dt className="text-slate-500">P/E</dt><dd className="font-semibold text-slate-200">{f(i.pe, 1)}</dd></div><div><dt className="text-slate-500">P/B</dt><dd className="font-semibold text-slate-200">{f(i.pb, 2)}</dd></div><div><dt className="text-slate-500">Div. yield</dt><dd className="font-semibold text-slate-200">{i.divYield === null ? '—' : `${f(i.divYield)}%`}</dd></div></dl>
            {i.posIn52w !== null && <div className="mt-2"><div className="flex justify-between text-[10px] text-slate-500"><span>52w low {f(i.yearLow, 0)}</span><span>high {f(i.yearHigh, 0)}</span></div><div className="h-1.5 rounded bg-slate-800"><div className="h-1.5 rounded bg-orange-400" style={{ width: `${Math.max(2, Math.min(100, i.posIn52w))}%` }} /></div></div>}
            {i.advances !== null && i.declines !== null && <p className="mt-2 text-xs text-slate-400">Breadth today: <b className="text-emerald-400">{i.advances} up</b> · <b className="text-rose-400">{i.declines} down</b>{i.chg365d !== null ? <> · 1-year <b className={tone(i.chg365d)}>{f(i.chg365d, 1)}%</b></> : null}</p>}
          </div>))}
        <p className="sm:col-span-2 lg:col-span-3 text-xs text-slate-500">How to read it: P/E tells how many years of today’s profit you pay for the index; P/B compares price with net worth; dividend yield is the cash payout. Compare an index with its own past, not with other countries. Source: {d.status.indices || 'NSE India'}.</p>
      </div>}

      {tab === 'stk' && <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4">
          <div className="flex flex-wrap gap-2 mb-3"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a company…" className="flex-1 min-w-[160px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none" /><select value={grp} onChange={(e) => setGrp(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-2 py-2 text-sm">{groups.map((g) => <option key={g}>{g}</option>)}</select></div>
          <div className="max-h-[560px] overflow-auto"><table className="w-full text-sm"><thead className="text-xs text-slate-500 sticky top-0 bg-slate-950"><tr><th className="text-left py-1">Company</th><th className="text-right">Price ₹</th><th className="text-right">P/E</th><th className="text-right">ROE</th><th className="text-right">Value</th></tr></thead><tbody>
            {list.map((s) => <tr key={s.sym} onClick={() => setSel(s.sym)} className={`cursor-pointer border-t border-slate-800/70 hover:bg-slate-800/40 ${sel === s.sym ? 'bg-orange-500/10' : ''}`}><td className="py-1.5"><b className="text-slate-100">{s.sym}</b><div className="text-[11px] text-slate-500">{s.name}</div></td><td className="text-right">{f(s.price)}<div className={`text-[11px] ${tone(s.changePct)}`}>{f(s.changePct)}%</div></td><td className="text-right">{f(s.pe, 1)}</td><td className="text-right">{s.roe === null ? '—' : `${f(s.roe, 1)}%`}</td><td className="text-right text-xs">{s.valuation ? <span className={s.valuation === 'cheaper' ? 'text-emerald-400' : s.valuation === 'dearer' ? 'text-rose-400' : 'text-slate-300'}>{s.valuation}</span> : '—'}</td></tr>)}
          </tbody></table></div>
          <p className="mt-2 text-[11px] text-slate-500">“Value” compares a company’s P/E with the median of its own sector group here (cheaper = 15% below, dearer = 15% above). It is a starting point, not a buy or sell signal. Source: {d.status.stocks || 'Yahoo Finance'}.</p>
        </div>
        <div className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4">
          {!cur ? <p className="text-sm text-slate-400">Tap a company to see the indicators that matter for its kind of business, explained in simple words.</p> : (() => { const g = p?.guide?.[cur.group]; return <div className="space-y-3">
            <div><h3 className="text-lg font-bold text-white">{cur.name} <span className="text-sm text-slate-400">({cur.sym})</span></h3><p className="text-xs text-slate-400">{cur.group}{cur.sector ? ` · ${cur.sector}` : ''} · Market value {big(cur.marketCap)} · {cur.quoteOnly?'Price only · company report unavailable':cur.fetchedAt?'Report checked '+ago(cur.fetchedAt):''} · price read {cur.priceAt?ago(cur.priceAt):"date unavailable"}</p></div>
            {g && <p className="rounded-xl border border-orange-400/30 bg-orange-500/5 p-3 text-xs text-orange-100"><b>Why these indicators:</b> {g.why}</p>}
            <div className="grid grid-cols-2 gap-2">{(g?.key || []).map((k) => LABELS[k] && <div key={k} className="rounded-xl border border-slate-800 bg-slate-900/60 p-2.5"><div className="text-[11px] text-slate-500">{LABELS[k].name}</div><div className="text-lg font-bold text-slate-100">{LABELS[k].fmt(cur)}</div><div className="text-[11px] leading-snug text-slate-400">{LABELS[k].plain}</div></div>)}</div>
            <div className="text-xs text-slate-300 space-y-1">
              {cur.valuation && cur.sectorPeMedian ? <p>P/E {f(cur.pe, 1)} vs {cur.group} median {f(cur.sectorPeMedian, 1)} → <b>{cur.valuation}</b> than its peers.</p> : null}
              <p>52-week range ₹{f(cur.low52)} – ₹{f(cur.high52)} · Beta {f(cur.beta, 2)} <span className="text-slate-500">(above 1 = swings more than the market)</span></p>
              {cur.targetMean !== null && <p>Analyst average target ₹{f(cur.targetMean)} from {cur.analysts ?? '?'} analysts (opinion, not a fact).</p>}
              {g?.skip?.length ? <p className="text-slate-500">Not shown on purpose for this business type: {g.skip.map((k) => LABELS[k]?.name || k).join(', ')} — they can mislead here.</p> : null}
            </div></div>; })()}
        </div>
      </div>}

      {tab === 'eco' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {d.macro.length === 0 && <p className="text-sm text-slate-400">Economy data is loading…</p>}
        {d.macro.map((m) => <div key={m.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4"><div className="text-xs text-slate-500">{m.label}</div><div className="text-2xl font-bold text-white">{f(m.value)} <span className="text-sm font-normal text-slate-400">{m.unit}</span></div><div className="text-[11px] text-slate-500">Period {m.date}{m.prev !== null && m.prev !== undefined ? ` · before: ${f(m.prev)}` : ''}</div><p className="mt-1 text-xs text-slate-400">{m.meaning}</p><p className="mt-1 text-[10px] text-slate-600">Source: {m.source}</p></div>)}
        <p className="sm:col-span-2 lg:col-span-3 text-xs text-slate-500">Government statistics are published with a delay (months for monthly series, up to a year for yearly ones). The period shown is the real period the number belongs to.</p>
      </div>}
    </div>
  );
};
export default IndiaMarketsView;
