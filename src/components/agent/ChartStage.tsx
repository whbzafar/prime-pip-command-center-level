import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { PATTERNS, type PatternHit } from '../../utils/patterns';
import { fetchBars, TFS, tvChartUrl, tvEmbedUrl, type Bar, type Tf } from '../../utils/marketFeed';
import { detectPatterns, type PatternKey } from '../../utils/patterns';

/**
 * CHART STAGE — the agent's own screen. When a student says "show gold H1 for 14 March", "show me engulfing
 * candles" or "give me a setup on TradingView", the agent opens this panel on top of any category and draws
 * real candles, every detected pattern and the setup lines. The TradingView tab shows the same symbol and
 * timeframe in the free TradingView widget.
 */
export type Setup = { direction: 'long' | 'short' | 'wait'; entry?: number; stop?: number; targets?: number[]; note?: string };
export type StageDetail = { symbol: string; tf: Tf; before?: number | null; focus?: number | null; bars?: Bar[]; src?: string; patterns?: PatternKey[] | null; hits?: PatternHit[]; setup?: Setup | null; view?: 'chart' | 'tradingview'; title?: string };

export const openStage = (d: StageDetail) => window.dispatchEvent(new CustomEvent('ppfx-chart-stage', { detail: d }));

export const ChartStage: React.FC = () => {
  const [d, setD] = useState<StageDetail | null>(null);
  const [view, setView] = useState<'chart' | 'tradingview'>('chart');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement | null>(null); const chart = useRef<IChartApi | null>(null);

  useEffect(() => {
    const f = (e: Event) => { const x = (e as CustomEvent).detail as StageDetail | null; if (!x) { setD(null); return; } setD(x); setView(x.view || 'chart'); setErr(''); };
    window.addEventListener('ppfx-chart-stage', f); return () => window.removeEventListener('ppfx-chart-stage', f);
  }, []);

  // change timeframe from the stage itself (re-fetch, re-detect)
  const switchTf = async (tf: Tf) => {
    if (!d) return; setBusy(true); setErr('');
    try { const { bars, src } = await fetchBars(d.symbol, tf, 400, d.before); setD({ ...d, tf, bars, src, hits: d.patterns ? detectPatterns(bars, d.patterns) : [] }); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  useEffect(() => {
    if (!d || view !== 'chart' || !box.current || !d.bars?.length) return;
    chart.current?.remove();
    const el = box.current;
    let closed=false, dispose:(()=>void)|undefined;
    void import('lightweight-charts').then(({CandlestickSeries,ColorType,createChart,createSeriesMarkers,LineStyle})=>{
    if(closed)return;
    const c = createChart(el, { width: el.clientWidth, height: el.clientHeight, layout: { background: { type: ColorType.Solid, color: '#060a13' }, textColor: '#94a3b8' }, grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } }, timeScale: { timeVisible: true, borderColor: '#1e293b' }, rightPriceScale: { borderColor: '#1e293b' }, crosshair: { mode: 0 } });
    chart.current = c;
    const s = c.addSeries(CandlestickSeries, { upColor: '#10b981', downColor: '#ef4444', wickUpColor: '#10b981', wickDownColor: '#ef4444', borderVisible: false });
    s.setData(d.bars.map((b) => ({ ...b, time: b.time as UTCTimestamp })));
    const hits = d.hits || [];
    const focusBar = d.focus ? d.bars.find((b) => b.time >= d.focus!) : undefined;
    const marks: any[] = hits.map((h) => ({ time: h.time as UTCTimestamp, position: h.bias === 'bear' ? 'aboveBar' as const : 'belowBar' as const, color: h.bias === 'bull' ? '#22d3ee' : h.bias === 'bear' ? '#f472b6' : '#facc15', shape: h.bias === 'bull' ? 'arrowUp' as const : h.bias === 'bear' ? 'arrowDown' as const : 'circle' as const, text: h.name || PATTERNS[h.key].name }));
    if (focusBar) marks.push({ time: focusBar.time as UTCTimestamp, position: 'aboveBar', color: '#f59e0b', shape: 'square', text: `◆ ${new Date(d.focus! * 1000).toISOString().slice(5, 10)} (asked date)` });
    marks.sort((a, b) => a.time - b.time);
    if (marks.length) createSeriesMarkers(s, marks);
    const st = d.setup;
    if (st && st.direction !== 'wait') {
      if (st.entry) s.createPriceLine({ price: st.entry, color: '#38bdf8', lineWidth: 2, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: `${st.direction === 'long' ? 'BUY' : 'SELL'} entry` });
      if (st.stop) s.createPriceLine({ price: st.stop, color: '#ef4444', lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'Stop loss' });
      (st.targets || []).forEach((t, i) => s.createPriceLine({ price: t, color: '#10b981', lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `Target ${i + 1}` }));
    }
    const n = d.bars.length;
    if (d.focus) { // centre on the asked date
      let i = d.bars.findIndex((b) => b.time >= d.focus!); if (i < 0) i = n - 1;
      c.timeScale().setVisibleLogicalRange({ from: Math.max(0, i - 60), to: Math.min(n + 5, i + 60) });
    } else c.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 5 });
    const ro = new ResizeObserver(() => c.applyOptions({ width: el.clientWidth, height: el.clientHeight })); ro.observe(el);
    dispose = () => { ro.disconnect(); c.remove(); if (chart.current === c) chart.current = null; };
    }).catch(()=>{ if(!closed)setErr('Chart could not load. Reopen the chart to retry.'); });
    return ()=>{closed=true;dispose?.()};
  }, [d, view]);

  if (!d) return null;
  const hits = d.hits || [];
  const counts = hits.reduce<Record<string, number>>((m, h) => { m[h.key] = (m[h.key] || 0) + 1; return m; }, {});
  const last = d.bars?.[d.bars.length - 1];
  return createPortal(
    <div className="fixed inset-x-2 bottom-2 top-16 z-[9985] lg:right-[392px] flex flex-col rounded-2xl border border-cyan-400/40 bg-slate-950/[0.97] text-white shadow-2xl backdrop-blur md:inset-x-6" data-testid="chart-stage">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
        <b className="text-cyan-200">📈 {d.title || `${d.symbol} · ${d.tf.toUpperCase()}`}</b>
        {last && <span className="text-xs text-slate-400">last {last.close.toFixed(last.close > 50 ? 2 : 5)}{d.before ? ` · up to ${new Date(d.before - 1).toUTCString().slice(5, 16)}` : ' · live'}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          {TFS.map((t) => <button key={t} disabled={busy} onClick={() => void switchTf(t)} className={`rounded-md px-2 py-0.5 text-xs ${t === d.tf ? 'bg-cyan-500 font-bold text-black' : 'border border-white/10 text-slate-300'}`}>{t.toUpperCase()}</button>)}
          <button onClick={() => setView(view === 'chart' ? 'tradingview' : 'chart')} className="ml-2 rounded-md border border-fuchsia-400/50 px-2 py-0.5 text-xs text-fuchsia-100">{view === 'chart' ? 'TradingView view' : 'Prime chart'}</button>
          <a href={tvChartUrl(d.symbol, d.tf)} target="_blank" rel="noopener noreferrer" className="rounded-md border border-white/15 px-2 py-0.5 text-xs">Open in TradingView ↗</a>
          <button onClick={() => setD(null)} className="rounded-md bg-rose-500 px-2 py-0.5 text-xs font-bold">Close ✕</button>
        </div>
      </div>
      {err && <p className="px-3 pt-2 text-sm text-rose-300">{err}</p>}
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 md:flex-row">
        <div className="relative min-h-[260px] flex-1 overflow-hidden rounded-xl border border-white/10">
          {view === 'chart' ? <div ref={box} className="absolute inset-0" /> : <iframe title="TradingView chart" src={tvEmbedUrl(d.symbol, d.tf)} className="absolute inset-0 h-full w-full" allowFullScreen />}
          {busy && <div className="absolute inset-0 grid place-items-center bg-black/40 text-sm">Loading…</div>}
        </div>
        {(d.setup || (d.patterns && d.patterns.length > 0)) && (
          <aside className="max-h-48 w-full shrink-0 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-3 text-xs md:max-h-none md:w-72">
            {d.setup && (
              <div className="mb-3">
                <div className="mb-1 font-bold uppercase tracking-wider text-cyan-300">Setup</div>
                {d.setup.direction === 'wait' ? <p className="text-amber-200">No clean setup right now — the data says wait.</p> : (
                  <ul className="space-y-0.5 text-slate-200">
                    <li><b className={d.setup.direction === 'long' ? 'text-emerald-300' : 'text-rose-300'}>{d.setup.direction === 'long' ? 'BUY' : 'SELL'}</b> {d.setup.entry ? `@ ${d.setup.entry}` : ''}</li>
                    {d.setup.stop && <li>Stop loss: {d.setup.stop}</li>}
                    {(d.setup.targets || []).map((t, i) => <li key={i}>Target {i + 1}: {t}</li>)}
                  </ul>)}
                {d.setup.note && <p className="mt-1 text-slate-400" dir="auto">{d.setup.note}</p>}
                <p className="mt-1 text-[10.5px] text-slate-500">Educational, built from live data. Not financial advice.</p>
              </div>
            )}
            {d.patterns && (
              <div>
                <div className="mb-1 font-bold uppercase tracking-wider text-cyan-300">Patterns found · {hits.length}</div>
                {hits.length === 0 && <p className="text-slate-400">None of these formed on the candles shown. Try another timeframe.</p>}
                {Object.entries(counts).map(([k, n]) => (
                  <div key={k} className="mb-2"><b className={PATTERNS[k as PatternKey].bias === 'bull' ? 'text-cyan-200' : PATTERNS[k as PatternKey].bias === 'bear' ? 'text-pink-200' : 'text-yellow-200'}>{PATTERNS[k as PatternKey].name} × {n}</b><p className="text-slate-400">{PATTERNS[k as PatternKey].info}</p></div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
      <p className="px-3 pb-2 text-[10.5px] text-slate-500">Real candles from the Command Center feed{d.src ? ` (${d.src})` : ''}. Prime Agent opened this for you; it stays until you close it.</p>
    </div>,
    document.body,
  );
};
export default ChartStage;
