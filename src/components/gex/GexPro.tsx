import React, { useEffect, useMemo, useState } from 'react';
import { briefOf, type BriefInput } from '../../utils/gexBrief';

export interface ProRes extends BriefInput {
  spot: number; totalNet: number; profile: { spot: number; net: number }[]; rows: { strike: number; call: number; put: number; net: number }[];
  heat?: { exp: number; dte: number; cells: { strike: number; net: number }[] }[]; skew?: { exp: number; dte: number; pts: { strike: number; iv: number }[] }[];
  deltaNet?: number; vegaNet?: number; vannaNet: number; charmNet: number; magnet: number | null;
}
interface Bt { ok: boolean; snapshots: number; pairs: number; from: string | null; to: string | null; sufficient: boolean; minPairs: number; wallHold: { n: number; held: number; rate: number | null }; expectedMove: { n: number; inside: number; rate: number | null }; regime: { posN: number; negN: number; posAbsMove: number | null; negAbsMove: number | null }; notes: string[] }
const compact = (n: number) => { const a = Math.abs(n); const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(0)}K` : a.toFixed(0); return `${n < 0 ? '-' : ''}$${s}`; };

/** Brief (English / Urdu) for every user; simulator, heatmap, skew, backtest and export for Institutional mode. */
export default function GexPro({ g, sym, unit, status, shown, px, pro }: { g: ProRes; sym: string; unit: string; status: string; shown: (n: number | null) => number | null; px: (n: number | null | undefined) => string; pro: boolean }) {
  const [lang, setLang] = useState<'en' | 'ur'>(() => { try { return localStorage.getItem('ppfx_gex_lang') === 'ur' ? 'ur' : 'en'; } catch { return 'en'; } });
  const [move, setMove] = useState(0);
  const [bt, setBt] = useState<Bt | null>(null);
  useEffect(() => { try { localStorage.setItem('ppfx_gex_lang', lang); } catch { /* ignore */ } }, [lang]);
  useEffect(() => { if (!pro) return; let off = false; fetch(`/api/gex/${sym}/backtest`).then((r) => r.json()).then((j) => { if (!off && j?.ok) setBt(j); }).catch(() => { /* optional */ }); return () => { off = true; }; }, [pro, sym]);
  const brief = useMemo(() => briefOf(g, unit, shown, status), [g, unit, shown, status]);
  // simulator: gamma profile is already computed on a grid of hypothetical prices; read it at spot*(1+move)
  const sim = useMemo(() => { const target = g.spot * (1 + move / 100); const p = g.profile; if (p.length < 2) return null; let best = p[0]; for (const x of p) if (Math.abs(x.spot - target) < Math.abs(best.spot - target)) best = x; return Math.abs(best.spot / g.spot - 1) * 100 > Math.abs(move) + 0.3 ? null : best; }, [g, move]);
  const heatMax = useMemo(() => Math.max(1, ...(g.heat || []).flatMap((e) => e.cells.map((c) => Math.abs(c.net)))), [g.heat]);
  const strikes = useMemo(() => [...new Set((g.heat || []).flatMap((e) => e.cells.map((c) => c.strike)))].sort((a, b) => b - a), [g.heat]);
  const exportCsv = () => {
    const lines = ['strike,call_gex,put_gex,net_gex', ...g.rows.map((r) => `${r.strike},${r.call.toFixed(0)},${r.put.toFixed(0)},${r.net.toFixed(0)}`)];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `gex-${sym}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  return (
    <div data-gex="pro" className="space-y-4">
      <div data-gex="brief" className="rounded-3xl border border-cyan-500/30 bg-cyan-500/5 p-4" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
        <div className="flex items-center justify-between mb-2" dir="ltr"><div className="text-xs font-bold text-cyan-200 tracking-wide">{lang === 'ur' ? 'خودکار بریف · صرف تصدیق شدہ اعداد' : 'AUTOMATIC BRIEF · validated numbers only'}</div>
          <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-[11px]">{(['en', 'ur'] as const).map((l) => <button key={l} type="button" onClick={() => setLang(l)} className={`px-2.5 py-1 ${lang === l ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300'}`}>{l === 'en' ? 'English' : 'اردو'}</button>)}</div></div>
        <ul className="space-y-1.5 text-sm text-slate-200 list-disc pl-5 pr-5">{brief[lang].map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>
      {pro && (<>
        <div className="grid lg:grid-cols-2 gap-4">
          <div data-gex="sim" className="rounded-3xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="text-sm font-bold text-white mb-1">Scenario simulator</div>
            <p className="text-[11px] text-slate-400 mb-2">Net gamma if price moved to a different level today (volatility and open interest held). Read from the computed profile; it is not a forecast.</p>
            <input type="range" min={-10} max={10} step={0.25} value={move} onChange={(e) => setMove(Number(e.target.value))} className="w-full accent-cyan-400" aria-label="Price move percent" />
            <div className="flex justify-between text-xs text-slate-300 mt-1"><span>{move > 0 ? '+' : ''}{move.toFixed(2)}%</span><span>Price {px(shown(g.spot * (1 + move / 100)))} {unit}</span></div>
            <div className={`mt-2 text-lg font-mono-code ${sim ? (sim.net >= 0 ? 'text-emerald-300' : 'text-rose-300') : 'text-slate-500'}`}>{sim ? `${compact(sim.net)} per 1%  ·  ${sim.net >= 0 ? 'stabilising' : 'amplifying'}` : 'outside the computed range'}</div>
            <div className="text-[11px] text-slate-500 mt-1">Today: {compact(g.totalNet)} per 1%. Delta {g.deltaNet === undefined ? 'n/a' : compact(g.deltaNet)} · Vega/pt {g.vegaNet === undefined ? 'n/a' : compact(g.vegaNet)} · Vanna {compact(g.vannaNet)} · Charm/day {compact(g.charmNet)}.</div>
          </div>
          <div data-gex="bt" className="rounded-3xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="text-sm font-bold text-white mb-1">Forward test of this app's own readings</div>
            {!bt ? <p className="text-xs text-slate-500">Loading…</p> : (<div className="text-xs text-slate-300 space-y-1">
              <p>{bt.snapshots} daily readings recorded{bt.from ? ` (${bt.from} to ${bt.to})` : ''}; {bt.pairs} consecutive pairs. {bt.sufficient ? 'Enough pairs for a first look.' : `Need ${bt.minPairs} before any result means anything.`}</p>
              <p>Next close stayed between put and call wall: {bt.wallHold.n ? `${bt.wallHold.held}/${bt.wallHold.n}${bt.wallHold.rate !== null ? ` (${Math.round(bt.wallHold.rate * 100)}%)` : ''}` : 'no data yet'}</p>
              <p>Next move inside implied expected move: {bt.expectedMove.n ? `${bt.expectedMove.inside}/${bt.expectedMove.n}` : 'no data yet'}</p>
              {bt.notes.map((n, i) => <p key={i} className="text-amber-300/90">{n}</p>)}</div>)}
          </div>
        </div>
        {!!g.heat?.length && (
          <div data-gex="heat" className="rounded-3xl border border-slate-800 bg-slate-950/70 p-4 overflow-x-auto">
            <div className="text-sm font-bold text-white mb-1">Gamma heatmap · strike × expiry</div>
            <table className="text-[10px] font-mono-code border-separate border-spacing-0.5"><thead><tr><th className="text-slate-500 pr-2 text-right">strike</th>{g.heat.map((e) => <th key={e.exp} className="text-slate-400 font-normal px-1">{e.dte}d</th>)}</tr></thead>
              <tbody>{strikes.map((k) => (<tr key={k}><td className="text-slate-400 pr-2 text-right">{px(shown(k))}</td>{g.heat!.map((e) => { const c = e.cells.find((x) => x.strike === k); const a = c ? Math.min(1, Math.abs(c.net) / heatMax) : 0; return <td key={e.exp} title={c ? compact(c.net) : 'no data'} className="w-9 h-4 rounded-sm" style={{ background: c ? (c.net >= 0 ? `rgba(16,185,129,${0.12 + a * 0.8})` : `rgba(244,63,94,${0.12 + a * 0.8})`) : 'transparent' }} />; })}</tr>))}</tbody></table>
            <p className="text-[11px] text-slate-500 mt-1">Green: call-side (positive) gamma, red: put-side (negative). Strikes within ±8% of price, first 10 expiries.</p>
          </div>)}
        {!!g.skew?.length && (
          <div data-gex="skew" className="rounded-3xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="text-sm font-bold text-white mb-1">Implied volatility skew</div>
            {g.skew.map((s) => { const pts = s.pts; if (pts.length < 3) return null; const lo = Math.min(...pts.map((p) => p.iv)), hi = Math.max(...pts.map((p) => p.iv)); const W = 320, H = 70; const x = (i: number) => (i / (pts.length - 1)) * W; const y = (v: number) => H - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 8) - 4;
              return (<div key={s.exp} className="mb-2"><div className="text-[11px] text-slate-400">{s.dte}d · IV {(lo * 100).toFixed(1)}%–{(hi * 100).toFixed(1)}% · strikes {px(shown(pts[0].strike))} → {px(shown(pts[pts.length - 1].strike))}</div>
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-16"><polyline fill="none" stroke="#22d3ee" strokeWidth="1.5" points={pts.map((p, i) => `${x(i)},${y(p.iv)}`).join(' ')} /></svg></div>); })}
          </div>)}
        <div className="flex gap-2"><button type="button" onClick={exportCsv} className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:border-cyan-500/60">Export strike table (CSV)</button></div>
      </>)}
    </div>
  );
}
