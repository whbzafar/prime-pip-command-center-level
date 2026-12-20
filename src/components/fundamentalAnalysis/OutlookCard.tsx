import { fundamentalSymbol } from '../../utils/fundamentalSymbol';
import React, { useEffect, useState } from 'react';
import { fetchJsonSafe, peekJson } from './ui';

interface L { en: string; ur: string }
interface Line extends L { tone: 'bull' | 'bear' | 'neutral' | 'info'; at?: number }
interface HB { horizon: 'daily' | 'short' | 'long'; title: L; window: L; score: number | null; bias: string | null; lean: L; conviction: 'high' | 'medium' | 'low' | 'none'; headline: L; drivers: Line[]; events: Line[]; risks: Line[]; method: L }
interface Outlook { symbol: string; display: string; overlay: Line[]; generatedAt: string; dataConfidence: number; horizons: HB[]; disclaimer: L }
const tone = (t?: string) => t === 'bull' ? 'border-emerald-500/70' : t === 'bear' ? 'border-rose-500/70' : t === 'info' ? 'border-cyan-500/50' : 'border-slate-600';
const col = (s: number | null) => s === null ? 'text-slate-400' : s >= 10 ? 'text-emerald-400' : s <= -10 ? 'text-rose-400' : 'text-slate-300';
const CONV_CLS = { high: 'text-emerald-300', medium: 'text-amber-300', low: 'text-slate-400', none: 'text-slate-500' } as const;

const Block: React.FC<{ title: string; lines: Line[]; ur: boolean }> = ({ title, lines, ur }) => lines.length === 0 ? null : (
  <div className="space-y-1.5">
    <div className="text-[11px] font-mono-code uppercase tracking-widest text-slate-400">{title}</div>
    {lines.map((l, i) => <div key={i} className={`border-s-2 ${tone(l.tone)} ps-3 py-1 text-[13px] leading-relaxed text-slate-200 bg-white/[0.02] rounded-e-lg`}>{ur ? l.ur : l.en}</div>)}
  </div>
);

export const OutlookCard: React.FC<{ symbol: string }> = ({ symbol }) => {
  const URL_ = `/api/macro/outlook/${encodeURIComponent(fundamentalSymbol(symbol))}`;
  const [d, setD] = useState<Outlook | null>(() => peekJson<{ data: Outlook }>(URL_)?.data ?? null);
  useEffect(() => { setD(peekJson<{ data: Outlook }>(URL_)?.data ?? null); setErr(null); }, [URL_]);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<HB['horizon']>('daily');
  const [ur, setUr] = useState(false);
  useEffect(() => {
    let dead = false;
    let loading = false;
    let latest = Date.parse(peekJson<{ data: Outlook }>(URL_)?.data?.generatedAt || '') || 0;
    const load = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const {data} = await fetchJsonSafe<{ data: Outlook }>(URL_);
        if (dead) return;
        const at = Date.parse(data?.generatedAt);
        if (!Number.isFinite(at) || at < latest || data.symbol !== fundamentalSymbol(symbol)
          || !Array.isArray(data.horizons) || !['daily','short','long'].every(h => data.horizons.some(row => row.horizon === h))) {
          throw Error('Waiting for the latest outlook.');
        }
        latest = at;
        setD(data);
        setErr(null);
      } catch (e: any) { if (!dead) setErr(String(e?.message || e)); }
      finally { loading = false; }
    };
    load();
    window.addEventListener('online',load);
    const t = window.setInterval(load, 60_000);
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; window.removeEventListener('online',load); window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [URL_]);
  if (!d || d.symbol!==fundamentalSymbol(symbol)) return <div className="rounded-2xl border border-amber-500/30 bg-slate-950/60 p-4 text-[12px] text-slate-400">{err || 'Loading outlook…'}</div>;
  const cur = d.horizons.find((h) => h.horizon === open) || d.horizons[0];
  return (
    <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-500/[0.06] to-slate-950/60 p-4 space-y-3" dir={ur ? 'rtl' : 'ltr'}>
      {(err||Date.now()-Date.parse(d.generatedAt)>180000)&&<p role="status" className="text-xs text-amber-300">{ur?"پرانا ڈیٹا، دوبارہ کوشش جاری ہے":"Last saved outlook · refresh delayed. Retrying automatically."}</p>}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="text-[13px] font-bold text-amber-300">{d.display} — {ur ? 'آج، اس ہفتے، طویل مدتی' : 'Today, This Week, Long-term'}</div>
          <div className="text-[10.5px] font-mono-code text-slate-500">{ur ? 'ہر منٹ خودکار اپڈیٹ' : 'Checks every minute · Snapshot'} · {new Date(d.generatedAt).toLocaleString('en-GB',{timeZone:'Asia/Karachi'})+' PKT'} · {ur ? 'ڈیٹا اعتماد' : 'data confidence, not probability'} {Math.round(d.dataConfidence)}%</div>
        </div>
        <button type="button" onClick={() => setUr((v) => !v)} className="px-2.5 py-1 rounded-lg border border-slate-700 text-[11px] text-slate-300 hover:text-white cursor-pointer">{ur ? 'English' : 'اردو'}</button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {d.horizons.map((h) => (
          <button key={h.horizon} type="button" onClick={() => setOpen(h.horizon)} aria-pressed={open === h.horizon}
            className={`rounded-xl border p-2.5 text-start cursor-pointer transition ${open === h.horizon ? 'border-amber-400 bg-amber-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'}`}>
            <div className="text-[11px] text-slate-400">{ur ? h.title.ur : h.title.en} · {ur ? h.window.ur : h.window.en}</div>
            <div className={`font-mono-code text-lg font-bold ${col(h.score)}`}>{h.score === null ? '—' : `${h.score > 0 ? '+' : ''}${h.score.toFixed(1)}`}</div>
            <div className="text-[12px] text-slate-200">{ur ? h.lean.ur : h.lean.en}</div>
            <div className={`text-[10px] uppercase tracking-wider ${CONV_CLS[h.conviction]}`}>{h.conviction}</div>
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-3">
        <div className="text-[13.5px] font-semibold text-white">{ur ? cur.headline.ur : cur.headline.en}</div>
        <Block title={ur ? 'اہم عوامل' : 'What is driving it'} lines={cur.drivers} ur={ur} />
        {!cur.events.length&&<p className="text-xs text-slate-300">{ur?'اس مدت میں کوئی ایونٹ دستیاب نہیں':'No matching events in the available calendar for this period.'}</p>}
        <Block title={ur ? 'آنے والے ایونٹس / حالیہ ریلیز' : 'Events to watch'} lines={cur.events} ur={ur} />
        <Block title={ur ? 'گیما ایکسپوژر (GEX) — مارکیٹ اسٹرکچر، اسکور کا حصہ نہیں' : 'Gamma exposure (GEX) — market structure, not part of the score'} lines={d.overlay || []} ur={ur} />
        <Block title={ur ? 'خطرات اور مخالف عوامل' : 'Risks & counter-signals'} lines={cur.risks} ur={ur} />
        <div className="text-[11px] text-slate-500">{ur ? cur.method.ur : cur.method.en}</div>
      </div>
      <div className="text-[11px] text-slate-500">{ur ? d.disclaimer.ur : d.disclaimer.en}</div>
    </div>
  );
};
