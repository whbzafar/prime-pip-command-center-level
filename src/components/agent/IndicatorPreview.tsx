import {InkTools,InkLayer} from './LessonInk'
import type {Mark,Pen} from '../../utils/lessonInk'
import React, { useEffect, useRef, useState } from 'react';
import { createChart, createSeriesMarkers, CandlestickSeries, ColorType, LineStyle, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import { agentApi } from '../../utils/agentCloud';

/**
 * Live preview of what the agent built: the rule runs on REAL gold candles; every past trade is drawn
 * (entry arrow, exit marker, win/loss), the current setup state is listed, and the plan for the next trigger
 * is drawn as entry / stop / target lines. Updates every minute while visible.
 */
const TFS = [{ id: 'm15', label: '15m' }, { id: 'h1', label: '1h' }, { id: 'h4', label: '4h' }];

export const IndicatorPreview: React.FC<{ rule: any | null }> = ({ rule }) => {
  const [pen,choose]=useState<Pen|null>(null),[marks,ink]=useState<Mark[]>([])
  const box = useRef<HTMLDivElement | null>(null);
  const chart = useRef<IChartApi | null>(null);
  const [tf, setTf] = useState('h1');
  useEffect(()=>{ink([]);choose(null)},[tf,rule?.name])
  const [info, setInfo] = useState<{ trades: number; winRate: number | null; avgR: number | null; scan: any; price: number } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mt5, setMt5] = useState('');

  useEffect(() => {
    if (!rule || !box.current) return;
    let dead = false;
    const draw = async () => {
      setBusy(true); setErr('');
      try {
        const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=1500&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
        if (!h?.ok || !h.candles?.length) throw new Error('Live gold candles are not available right now.');
        const [bt, sc] = await Promise.all([
          fetch('/api/agent/backtest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule, candles: h.candles }) }).then((r) => r.json()),
          fetch('/api/agent/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tf, candles: h.candles, rules: [rule] }) }).then((r) => r.json()),
        ]);
        if (dead || !box.current) return;
        if (!bt.ok) throw new Error(bt.error || bt.questions?.[0]?.ask || 'The rule could not be tested.');
        chart.current?.remove();
        const c = createChart(box.current, { height: 360, width: box.current.clientWidth, layout: { background: { type: ColorType.Solid, color: '#070b14' }, textColor: '#94a3b8' }, grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } }, timeScale: { timeVisible: true, borderColor: '#1e293b' }, rightPriceScale: { borderColor: '#1e293b' } });
        chart.current = c;
        const s = c.addSeries(CandlestickSeries, { upColor: '#10b981', downColor: '#ef4444', wickUpColor: '#10b981', wickDownColor: '#ef4444', borderVisible: false });
        const t = (ms: number) => Math.floor(ms / 1000) as UTCTimestamp;
        s.setData(h.candles.map((k: any) => ({ time: t(k.timestamp), open: k.open, high: k.high, low: k.low, close: k.close })));
        const long = rule.direction === 'long';
        const marks = (bt.report?.trades || []).flatMap((tr: any) => [
          { time: t(tr.entryTime), position: long ? 'belowBar' : 'aboveBar', color: long ? '#22d3ee' : '#f472b6', shape: long ? 'arrowUp' : 'arrowDown', text: long ? 'BUY' : 'SELL' },
          { time: t(tr.exitTime), position: long ? 'aboveBar' : 'belowBar', color: tr.r > 0 ? '#10b981' : '#ef4444', shape: 'circle', text: `${tr.r > 0 ? '+' : ''}${tr.r}R` },
        ]).sort((a: any, b: any) => a.time - b.time);
        createSeriesMarkers(s, marks as any);
        const plan = sc.scans?.[0]?.plan;
        if (plan) {
          s.createPriceLine({ price: plan.entry, color: '#22d3ee', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: 'entry if it triggers' });
          s.createPriceLine({ price: plan.stop, color: '#ef4444', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: 'stop' });
          s.createPriceLine({ price: plan.target, color: '#10b981', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: 'target' });
        }
        c.timeScale().setVisibleLogicalRange({ from: Math.max(0, h.candles.length - 220), to: h.candles.length + 5 });
        setInfo({ trades: bt.report.all.trades, winRate: bt.report.all.winRate, avgR: bt.report.all.avgR, scan: sc.scans?.[0], price: sc.price });
      } catch (e: any) { if (!dead) setErr(e?.message || 'Preview failed.'); }
      if (!dead) setBusy(false);
    };
    void draw();
    const id = setInterval(draw, 60_000);
    const onResize = () => { if (chart.current && box.current) chart.current.applyOptions({ width: box.current.clientWidth }); };
    window.addEventListener('resize', onResize);
    return () => { dead = true; clearInterval(id); window.removeEventListener('resize', onResize); chart.current?.remove(); chart.current = null; };
  }, [rule, tf]);

  const send = async (target: 'mql5' | 'pine') => {
    setMt5('');
    const j = await fetch('/api/agent/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule, target }) }).then((r) => r.json());
    if (!j.ok) { setMt5(j.questions?.[0]?.ask || 'The rule is not complete.'); return; }
    if (target === 'pine') { try { await navigator.clipboard.writeText(j.code); } catch { /* */ } window.open('https://www.tradingview.com/chart/?symbol=OANDA%3AXAUUSD', '_blank', 'noopener'); setMt5('Pine script copied. In TradingView: Pine Editor (bottom) → paste → Add to chart.'); return; }
    try { await agentApi('/bridge/deploy', { filename: j.filename, code: j.code }); setMt5(`Sent ${j.filename} to MT5 through your bridge; it is copied and compiled there. Watch the MT5 Bridge panel.`); }
    catch { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j.code], { type: 'text/plain' })); a.download = j.filename; a.click(); setMt5(`MT5 Bridge not connected, so ${j.filename} was downloaded. Connect the bridge (MT5 Bridge panel) to deploy in one click.`); }
  };

  if (!rule) return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400" data-testid="indicator-preview">📈 <b className="text-white">Live preview</b> — when the agent builds a rule (or you open a saved one), it appears here on the real gold chart with every signal and trade.</div>
  );
  const sc = info?.scan;
  return (
    <div className="rounded-2xl border border-cyan-400/30 bg-white/[0.03] p-4" data-testid="indicator-preview">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">📈 Live preview · {rule.name} <span className={`text-xs ${rule.direction === 'long' ? 'text-emerald-300' : 'text-rose-300'}`}>{rule.direction === 'long' ? 'BUY' : 'SELL'}</span></h2>
        {TFS.map((x) => <button key={x.id} onClick={() => setTf(x.id)} className={`rounded-full px-2.5 py-0.5 text-xs ${tf === x.id ? 'bg-cyan-500 font-bold text-black' : 'border border-white/15 text-slate-300'}`}>{x.label}</button>)}
        <button onClick={() => send('mql5')} className="rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-100">🤖 Deploy to MT5</button>
        <button onClick={() => send('pine')} className="rounded-lg border border-white/15 px-2.5 py-1 text-xs">📋 Put on TradingView</button>
      </div>
      {busy && !info && <p className="text-xs text-amber-200">◌ Loading real gold candles and running the rule…</p>}
      {err && <p className="text-sm text-rose-300">{err}</p>}
      <div className="pa-actions"><InkTools tool={pen} choose={choose} undo={marks.length?()=>ink(a=>a.slice(0,-1)):undefined}/>
        {!!marks.length&&<button onClick={()=>{ink([]);choose(null)}}>Clear marks · unlock chart</button>}</div>
      <div style={{position:'relative',isolation:'isolate'}}>
        <div ref={box} style={{pointerEvents:pen||marks.length?'none':'auto',position:'relative',zIndex:0}} className="w-full overflow-hidden rounded-xl" />
        <InkLayer key={pen||'off'} marks={marks} tool={pen} add={m=>ink(a=>[...a,m])}/>
      </div>
      {!!marks.length&&<small>Teaching overlay only · marks stay fixed while prices refresh.</small>}
      {info && (
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-300">
          <span>Gold <b className="text-amber-200">{info.price?.toFixed?.(2)}</b></span>
          <span>{info.trades} past trades{info.winRate !== null ? ` · ${info.winRate}% wins · avg ${info.avgR}R` : ''}</span>
          {sc && <span className={sc.ready ? 'font-bold text-emerald-300' : ''}>{sc.ready ? 'SETUP READY NOW' : `now ${sc.met}/${sc.total} conditions`}</span>}
        </div>
      )}
      {sc && <ul className="mt-1 grid gap-0.5 text-[11.5px] md:grid-cols-2">{sc.checks.map((c: any, i: number) => <li key={i} className={c.ok ? 'text-emerald-200' : 'text-slate-500'}>{c.ok ? '✓' : '✗'} {c.text}</li>)}</ul>}
      {mt5 && <p className="mt-2 text-xs text-cyan-200">{mt5}</p>}
      <p className="mt-1 text-[10.5px] text-slate-500">Arrows = entries, circles = exits with the result in R. Dashed lines = the plan if it triggers now. Past results do not promise future ones.</p>
    </div>
  );
};
export default IndicatorPreview;
