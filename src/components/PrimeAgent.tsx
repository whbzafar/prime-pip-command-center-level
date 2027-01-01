import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PrimeAgentChat } from './PrimeAgentChat';
import { MarketWatch } from './agent/MarketWatch';
import { AgentStudio } from './agent/AgentStudio';
import { LiveAgent } from './agent/LiveAgent';
import { IndicatorPreview } from './agent/IndicatorPreview';
import { TeachingStudio } from './agent/TeachingStudio';
import { CourseStudio } from './agent/CourseStudio';
import { OmniPanel } from './agent/OmniPanel';
import { WorkCenter } from './agent/WorkCenter';
import { PrimeBuilder } from './agent/PrimeBuilder';
import { PrimeAsk } from './agent/PrimeAsk';
import { PrimeCreator } from './agent/PrimeCreator';
import { PrimeComputer } from './agent/PrimeComputer';
import { PrimeMedia } from './agent/PrimeMedia';
import { PrimeShow } from './agent/PrimeShow';
import { PrimeMemory } from './agent/PrimeMemory';
import { PrimeGuide } from './agent/PrimeGuide';
import { PrimeOperator } from './agent/PrimeOperator';
import { PrimeDrive } from './agent/PrimeDrive';
import { PrimeSight } from './agent/PrimeSight';
import { PrimeModels } from './agent/PrimeModels';
import { PrimeMission } from './agent/PrimeMission';
import { PrimeTeam } from './agent/PrimeTeam';
import { pullMemory, queuePush, markDeleted } from '../utils/agentCloud';

/**
 * PRIME AGENT — Teach Mode (beta, owner-only).
 * You explain a setup → the agent turns it into a strict rule, ASKS about anything missing, then tests it
 * on real gold history with honest rules (next-bar entry, costs, stop-first, unseen-data check).
 * Lessons are stored only in this browser; export or delete them any time.
 */
type Cond = { type: string; [k: string]: any };
interface RuleDraft { name: string; direction: 'long' | 'short' | ''; entry: Cond[]; stop: { atrPeriod: number; atrMult: number }; targetR: number; maxBars: number }
interface Lesson { id: string; savedAt: number; notes: string; rule: RuleDraft; lastVerdict?: string }
interface Stats { trades: number; winRate: number | null; avgR: number | null; profitFactor: number | null; totalR: number; maxDrawdownR: number }
interface Report { bars: number; from: number | null; to: number | null; costPerTradeR: number; all: Stats; inSample: Stats; outOfSample: Stats; buyHoldPct: number | null; verdict: { level: string; text: string } }

const KEY = 'primepip_agent_lessons_v1';
const CATALOG: { type: string; label: string; defaults: Cond; fields: { k: string; label: string; step?: number }[] }[] = [
  { type: 'price_above_ema', label: 'Price closes above EMA', defaults: { type: 'price_above_ema', period: 50 }, fields: [{ k: 'period', label: 'EMA period' }] },
  { type: 'price_below_ema', label: 'Price closes below EMA', defaults: { type: 'price_below_ema', period: 50 }, fields: [{ k: 'period', label: 'EMA period' }] },
  { type: 'ema_cross_up', label: 'Fast EMA crosses above slow EMA', defaults: { type: 'ema_cross_up', fast: 20, slow: 50 }, fields: [{ k: 'fast', label: 'Fast' }, { k: 'slow', label: 'Slow' }] },
  { type: 'ema_cross_down', label: 'Fast EMA crosses below slow EMA', defaults: { type: 'ema_cross_down', fast: 20, slow: 50 }, fields: [{ k: 'fast', label: 'Fast' }, { k: 'slow', label: 'Slow' }] },
  { type: 'rsi_below', label: 'RSI is below level', defaults: { type: 'rsi_below', period: 14, level: 30 }, fields: [{ k: 'period', label: 'Period' }, { k: 'level', label: 'Level' }] },
  { type: 'rsi_above', label: 'RSI is above level', defaults: { type: 'rsi_above', period: 14, level: 70 }, fields: [{ k: 'period', label: 'Period' }, { k: 'level', label: 'Level' }] },
  { type: 'breakout_high', label: 'Closes above the last N-bar high', defaults: { type: 'breakout_high', lookback: 20 }, fields: [{ k: 'lookback', label: 'Bars' }] },
  { type: 'breakout_low', label: 'Closes below the last N-bar low', defaults: { type: 'breakout_low', lookback: 20 }, fields: [{ k: 'lookback', label: 'Bars' }] },
  { type: 'atr_above_avg', label: 'Volatility (ATR) above its average', defaults: { type: 'atr_above_avg', period: 14, mult: 1 }, fields: [{ k: 'period', label: 'ATR period' }, { k: 'mult', label: '× average', step: 0.1 }] },
  { type: 'hours_utc', label: 'Only during these hours (UTC)', defaults: { type: 'hours_utc', from: 7, to: 16 }, fields: [{ k: 'from', label: 'From hour' }, { k: 'to', label: 'To hour' }] },
  { type: 'liquidity_sweep_low', label: 'SMC · Liquidity sweep of a swing low (wick below, close back above)', defaults: { type: 'liquidity_sweep_low', swing: 2, lookback: 40 }, fields: [{ k: 'swing', label: 'Swing strength' }, { k: 'lookback', label: 'Look back (candles)' }] },
  { type: 'liquidity_sweep_high', label: 'SMC · Liquidity sweep of a swing high (wick above, close back below)', defaults: { type: 'liquidity_sweep_high', swing: 2, lookback: 40 }, fields: [{ k: 'swing', label: 'Swing strength' }, { k: 'lookback', label: 'Look back (candles)' }] },
  { type: 'bos_up', label: 'SMC · Break of structure up', defaults: { type: 'bos_up', swing: 2 }, fields: [{ k: 'swing', label: 'Swing strength' }] },
  { type: 'bos_down', label: 'SMC · Break of structure down', defaults: { type: 'bos_down', swing: 2 }, fields: [{ k: 'swing', label: 'Swing strength' }] },
  { type: 'choch_up', label: 'SMC · Change of character up', defaults: { type: 'choch_up', swing: 2 }, fields: [{ k: 'swing', label: 'Swing strength' }] },
  { type: 'choch_down', label: 'SMC · Change of character down', defaults: { type: 'choch_down', swing: 2 }, fields: [{ k: 'swing', label: 'Swing strength' }] },
  { type: 'fvg_retest_bull', label: 'SMC · Retest of an unfilled bullish FVG', defaults: { type: 'fvg_retest_bull', maxAge: 30 }, fields: [{ k: 'maxAge', label: 'Max FVG age (candles)' }] },
  { type: 'fvg_retest_bear', label: 'SMC · Retest of an unfilled bearish FVG', defaults: { type: 'fvg_retest_bear', maxAge: 30 }, fields: [{ k: 'maxAge', label: 'Max FVG age (candles)' }] },
  { type: 'ob_retest_bull', label: 'SMC · Retest of a bullish order block', defaults: { type: 'ob_retest_bull', swing: 2, maxAge: 40 }, fields: [{ k: 'swing', label: 'Swing strength' }, { k: 'maxAge', label: 'Max age (candles)' }] },
  { type: 'ob_retest_bear', label: 'SMC · Retest of a bearish order block', defaults: { type: 'ob_retest_bear', swing: 2, maxAge: 40 }, fields: [{ k: 'swing', label: 'Swing strength' }, { k: 'maxAge', label: 'Max age (candles)' }] },
  { type: 'macd_cross_up', label: 'MACD crosses above its signal', defaults: { type: 'macd_cross_up', fast: 12, slow: 26, signal: 9 }, fields: [{ k: 'fast', label: 'Fast' }, { k: 'slow', label: 'Slow' }, { k: 'signal', label: 'Signal' }] },
  { type: 'macd_cross_down', label: 'MACD crosses below its signal', defaults: { type: 'macd_cross_down', fast: 12, slow: 26, signal: 9 }, fields: [{ k: 'fast', label: 'Fast' }, { k: 'slow', label: 'Slow' }, { k: 'signal', label: 'Signal' }] },
  { type: 'bb_below_lower', label: 'Close below the lower Bollinger band', defaults: { type: 'bb_below_lower', period: 20, mult: 2 }, fields: [{ k: 'period', label: 'Period' }, { k: 'mult', label: 'Width', step: 0.1 }] },
  { type: 'bb_above_upper', label: 'Close above the upper Bollinger band', defaults: { type: 'bb_above_upper', period: 20, mult: 2 }, fields: [{ k: 'period', label: 'Period' }, { k: 'mult', label: 'Width', step: 0.1 }] },
  { type: 'adx_above', label: 'Trend strength: ADX above level', defaults: { type: 'adx_above', period: 14, level: 20 }, fields: [{ k: 'period', label: 'Period' }, { k: 'level', label: 'Level' }] },
  { type: 'stoch_below', label: 'Stochastic %K below level', defaults: { type: 'stoch_below', period: 14, level: 20 }, fields: [{ k: 'period', label: 'Period' }, { k: 'level', label: 'Level' }] },
  { type: 'stoch_above', label: 'Stochastic %K above level', defaults: { type: 'stoch_above', period: 14, level: 80 }, fields: [{ k: 'period', label: 'Period' }, { k: 'level', label: 'Level' }] },
  { type: 'engulfing_bull', label: 'Candle · Bullish engulfing', defaults: { type: 'engulfing_bull' }, fields: [] },
  { type: 'engulfing_bear', label: 'Candle · Bearish engulfing', defaults: { type: 'engulfing_bear' }, fields: [] },
  { type: 'pinbar_bull', label: 'Candle · Bullish pin bar', defaults: { type: 'pinbar_bull', ratio: 2 }, fields: [{ k: 'ratio', label: 'Wick ≥ × body', step: 0.5 }] },
  { type: 'pinbar_bear', label: 'Candle · Bearish pin bar', defaults: { type: 'pinbar_bear', ratio: 2 }, fields: [{ k: 'ratio', label: 'Wick ≥ × body', step: 0.5 }] },
];
const EMPTY: RuleDraft = { name: '', direction: '', entry: [], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 };
const TFS: { id: string; label: string }[] = [{ id: 'h1', label: '1 hour' }, { id: 'm15', label: '15 min' }, { id: 'h4', label: '4 hour' }, { id: 'd1', label: 'Daily' }];
const fmtDate = (t: number | null) => (t ? new Date(t).toISOString().slice(0, 10) : '—');
const num = (v: number | null, suf = '') => (v === null || v === undefined ? '—' : `${v}${suf}`);

function loadLessons(): Lesson[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } }
function saveLessons(l: Lesson[], push = true) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 200))); } catch { /* storage full or blocked */ } if (push) queuePush({ lessons: l.slice(0, 200) }); }

export const PrimeAgent: React.FC = () => {
  const [notes, setNotes] = useState('');
  const [rule, setRule] = useState<RuleDraft>(EMPTY);
  const [questions, setQuestions] = useState<{ field: string; ask: string }[]>([]);
  const [tf, setTf] = useState('h1');
  const [cost, setCost] = useState(0.05);
  const [state, setState] = useState<'idle' | 'loading' | 'running'>('idle');
  const [err, setErr] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [robust, setRobust] = useState<any>(null);
  const [robustBusy, setRobustBusy] = useState(false);
  const [lessons, setLessons] = useState<Lesson[]>(loadLessons);
  const seq = useRef(0);
  const [tab, setTab] = useState<'agent' | 'lab'>('agent');
  const [autoRun, setAutoRun] = useState(0);
  const agentRule = useCallback((r: any) => { const nr = { ...EMPTY, ...r }; setRule(nr); setPreviewRule(nr); setLessons((ls) => { const next = [{ id: `${Date.now()}`, savedAt: Date.now(), notes: 'Built by Prime Agent from your teaching', rule: nr }, ...ls.filter((l) => l.rule.name !== nr.name)]; saveLessons(next); return next; }); }, []);
  const runFromAgent = useCallback(() => setTimeout(() => setAutoRun((n) => n + 1), 600), []);
  const [livePage, setLivePage] = useState<{ title: string; html: string } | null>(null);
  const [previewRule, setPreviewRule] = useState<any>(null);
  useEffect(() => {
    const pv = (e: Event) => setPreviewRule((e as CustomEvent).detail);
    const bt = () => setAutoRun((n) => n + 1);
    const pg = (e: Event) => setLivePage((e as CustomEvent).detail);
    window.addEventListener('ppfx-agent-preview', pv); window.addEventListener('ppfx-agent-backtest', bt); window.addEventListener('ppfx-agent-page', pg);
    return () => { window.removeEventListener('ppfx-agent-preview', pv); window.removeEventListener('ppfx-agent-backtest', bt); window.removeEventListener('ppfx-agent-page', pg); };
  }, []);
  // Rules follow the owner to every device: pull the account copy once and merge by rule name (newest wins).
  useEffect(() => { void pullMemory().then((m) => { if (!m?.lessons) return; setLessons((local) => { const by = new Map<string, Lesson>(); for (const l of [...local, ...m.lessons]) { if (!l?.rule?.name) continue; const o = by.get(l.rule.name); if (!o || (l.savedAt || 0) >= (o.savedAt || 0)) by.set(l.rule.name, l); } const out = [...by.values()].sort((a, b) => b.savedAt - a.savedAt); saveLessons(out, out.length !== m.lessons.length); return out; }); }); }, []);

  // The agent asks about whatever is still missing, live, as the rule is being taught.
  useEffect(() => {
    const id = ++seq.current;
    const t = setTimeout(() => {
      fetch('/api/agent/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule }) })
        .then((r) => r.json()).then((j) => { if (id === seq.current) setQuestions(j.ok ? [] : j.questions || []); }).catch(() => undefined);
    }, 350);
    return () => clearTimeout(t);
  }, [rule]);

  const set = useCallback(<K extends keyof RuleDraft>(k: K, v: RuleDraft[K]) => setRule((r) => ({ ...r, [k]: v })), []);
  const ready = questions.length === 0;

  const run = async () => {
    setErr(''); setReport(null); setStats(null); setState('loading');
    try {
      const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=5000&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
      if (!h?.ok || !Array.isArray(h.candles) || h.candles.length < 50) throw new Error(h?.error || 'Could not load gold history right now. Nothing was tested — try again in a minute.');
      setState('running');
      const j = await fetch('/api/agent/backtest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule, candles: h.candles, costPerTradeR: cost }) }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error || (j.questions?.[0]?.ask ?? 'Backtest failed.'));
      setReport(j.report); setStats(j.stats || null);
    } catch (e: any) { setErr(e?.message || 'Something went wrong.'); }
    setState('idle');
  };

  useEffect(() => { if (autoRun > 0 && ready && state === 'idle') { setTab('lab'); run(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [autoRun]);

  const runRobust = async () => {
    setRobustBusy(true); setErr(''); setRobust(null);
    try {
      const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=5000&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
      if (!h?.ok) throw new Error('Could not load gold history right now.');
      const j = await fetch('/api/agent/robustness', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule, candles: h.candles, costPerTradeR: cost }) }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error || 'Robustness test failed.'); setRobust(j);
    } catch (e: any) { setErr(e?.message || 'Robustness test failed.'); }
    setRobustBusy(false);
  };
  const exportCode = async (r: RuleDraft, target: 'mql5' | 'pine') => {
    setErr('');
    try {
      const j = await fetch('/api/agent/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rule: r, target }) }).then((x) => x.json());
      if (!j.ok) throw new Error(j.questions?.[0]?.ask || j.error || 'The rule is not complete yet.');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([j.code], { type: 'text/plain' })); a.download = j.filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e: any) { setErr(e?.message || 'Export failed.'); }
  };
  const saveLesson = () => {
    const l: Lesson = { id: `${Date.now()}`, savedAt: Date.now(), notes, rule, lastVerdict: report?.verdict.level };
    const next = [l, ...lessons]; setLessons(next); saveLessons(next);
  };
  const del = (id: string) => { const gone = lessons.find((l) => l.id === id); if (gone) markDeleted('rule', [gone.rule.name]); const n = lessons.filter((l) => l.id !== id); setLessons(n); saveLessons(n); };
  const load = (l: Lesson) => { setRule(l.rule); setNotes(l.notes); setReport(null); };
  const exportAll = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(lessons, null, 2)], { type: 'application/json' }));
    a.download = 'prime-agent-lessons.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // Everything the agent can watch live: the rule on the bench (when complete) plus every saved lesson.
  const watchRules = useMemo(() => {
    const all = [...(ready && rule.name && rule.direction ? [rule] : []), ...lessons.map((l) => l.rule)].filter((r) => r && r.name && r.direction && r.entry?.length);
    const seen = new Set<string>(); return all.filter((r) => (seen.has(r.name) ? false : (seen.add(r.name), true))).slice(0, 12);
  }, [rule, lessons, ready]);
  const cat = useMemo(() => Object.fromEntries(CATALOG.map((c) => [c.type, c])), []);
  const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  const inp = 'w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-sm text-white outline-none focus:border-cyan-400/60';
  const verdictColor: Record<string, string> = { promising: 'text-emerald-300', unproven: 'text-amber-300', weak: 'text-rose-300', insufficient: 'text-slate-300' };

  const StatRow = ({ label, s }: { label: string; s: Stats }) => (
    <tr className="border-t border-white/5"><td className="py-1.5 pr-3 text-slate-300">{label}</td><td>{s.trades}</td><td>{num(s.winRate, '%')}</td><td>{num(s.avgR)}</td><td>{num(s.profitFactor)}</td><td>{s.totalR}</td><td>{s.maxDrawdownR}</td></tr>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-3 text-white" data-testid="prime-agent">
      <div>
        <h1 className="text-xl font-bold">Prime Agent <span className="ml-2 rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs text-cyan-300">beta · owner only</span></h1>
        <p className="mt-1 text-sm text-slate-400">Teach a setup. The agent turns it into a strict rule, asks what is missing, and tests it on real XAUUSD history. It never invents data, never trades live, and tells you when a result is not trustworthy.</p>
      </div>

      <PrimeCreator />

      <div className="flex gap-2">
        <button onClick={() => setTab('agent')} className={`rounded-full px-4 py-1.5 text-sm ${tab === 'agent' ? 'bg-cyan-500 font-semibold text-black' : 'border border-white/15 text-slate-300'}`}>Agent (teach · exam · act)</button>
        <button onClick={() => setTab('lab')} className={`rounded-full px-4 py-1.5 text-sm ${tab === 'lab' ? 'bg-cyan-500 font-semibold text-black' : 'border border-white/15 text-slate-300'}`}>Rule lab (backtest)</button>
      </div>

      <LiveAgent onRule={agentRule} onRunBacktest={runFromAgent} onPage={setLivePage} />
      <IndicatorPreview rule={previewRule} />
      {livePage && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">{livePage.title}</h3><span className="space-x-3 text-xs"><button className="text-cyan-300 underline" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([livePage.html], { type: 'text/html' })); a.download = 'page.html'; a.click(); }}>Download .html</button><button className="text-slate-400 underline" onClick={() => setLivePage(null)}>Close</button></span></div>
          <iframe title="Built page" sandbox="allow-scripts" srcDoc={livePage.html} className="h-[420px] w-full rounded-lg bg-white" />
        </div>
      )}
      <PrimeMission />

      <PrimeTeam />

      <PrimeModels />

      <PrimeSight />
      <MarketWatch rules={watchRules} />
      <TeachingStudio />
      <CourseStudio />
      <PrimeAsk />
      <PrimeBuilder />
      <PrimeDrive />
      <PrimeComputer />
      <PrimeShow />
      <PrimeMedia />
      <PrimeMemory />
      <PrimeGuide />
      <PrimeOperator />
      <OmniPanel />
      <WorkCenter />
      <AgentStudio />

      <div className={tab === 'agent' ? '' : 'hidden'}>
        <PrimeAgentChat onRule={agentRule} onRunBacktest={() => setTimeout(() => setAutoRun((n) => n + 1), 600)} />
      </div>

      <div className={tab === 'lab' ? 'space-y-4' : 'hidden'}>
      <div className={card}>
        <h2 className="mb-2 font-semibold">1 · Explain the setup in your own words</h2>
        <textarea className={`${inp} min-h-[80px]`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. In London session, when gold breaks the recent high with strong volatility and price is above the 50 EMA, I buy. Stop below…" />
        <p className="mt-1 text-xs text-slate-500">Your words are saved with the lesson. The rule below is what actually gets tested.</p>
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">2 · Turn it into a rule</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-slate-400">Setup name<input className={inp} value={rule.name} onChange={(e) => set('name', e.target.value)} placeholder="London breakout" /></label>
          <label className="text-xs text-slate-400">Direction
            <select className={inp} value={rule.direction} onChange={(e) => set('direction', e.target.value as any)}><option value="">Choose…</option><option value="long">Buy (long)</option><option value="short">Sell (short)</option></select>
          </label>
        </div>
        <div className="mt-3 text-xs text-slate-400">Enter only when ALL of these are true on a closed candle:</div>
        <div className="mt-1 space-y-2">
          {rule.entry.map((c, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border border-white/10 p-2">
              <div className="min-w-[200px] flex-1 text-sm">{cat[c.type]?.label}</div>
              {cat[c.type]?.fields.map((f) => (
                <label key={f.k} className="w-24 text-xs text-slate-400">{f.label}
                  <input type="number" step={f.step ?? 1} className={inp} value={c[f.k]} onChange={(e) => set('entry', rule.entry.map((x, j) => (j === i ? { ...x, [f.k]: Number(e.target.value) } : x)))} />
                </label>
              ))}
              <button className="rounded-lg px-2 py-1 text-xs text-rose-300 hover:bg-rose-500/10" onClick={() => set('entry', rule.entry.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <select className={inp} value="" onChange={(e) => { const c = cat[e.target.value]; if (c) set('entry', [...rule.entry, { ...c.defaults }]); }}>
            <option value="">+ Add a condition…</option>
            {CATALOG.map((c) => <option key={c.type} value={c.type}>{c.label}</option>)}
          </select>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          <label className="text-xs text-slate-400">Stop = ATR period<input type="number" className={inp} value={rule.stop.atrPeriod} onChange={(e) => set('stop', { ...rule.stop, atrPeriod: Number(e.target.value) })} /></label>
          <label className="text-xs text-slate-400">× ATR<input type="number" step="0.1" className={inp} value={rule.stop.atrMult} onChange={(e) => set('stop', { ...rule.stop, atrMult: Number(e.target.value) })} /></label>
          <label className="text-xs text-slate-400">Target (× stop)<input type="number" step="0.1" className={inp} value={rule.targetR} onChange={(e) => set('targetR', Number(e.target.value))} /></label>
          <label className="text-xs text-slate-400">Close after N candles<input type="number" className={inp} value={rule.maxBars} onChange={(e) => set('maxBars', Number(e.target.value))} /></label>
        </div>
      </div>

      <div className={`${card} ${ready ? 'border-emerald-400/30' : 'border-amber-400/30'}`}>
        <h2 className="mb-1 font-semibold">{ready ? 'The agent understands this rule' : 'The agent has questions'}</h2>
        {ready ? <p className="text-sm text-emerald-200">Everything needed is defined. Ready to test.</p>
          : <ul className="list-disc space-y-1 pl-5 text-sm text-amber-200">{questions.map((q) => <li key={q.field}>{q.ask}</li>)}</ul>}
      </div>

      <div className={card}>
        <h2 className="mb-2 font-semibold">3 · Test on real gold history</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400">Candles
            <select className={inp} value={tf} onChange={(e) => setTf(e.target.value)}>{TFS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
          <label className="text-xs text-slate-400">Cost per trade (in R)
            <input type="number" step="0.01" min="0" max="1" className={`${inp} w-28`} value={cost} onChange={(e) => setCost(Number(e.target.value))} />
          </label>
          <button disabled={!ready || state !== 'idle'} onClick={run} className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">
            {state === 'loading' ? 'Loading gold history…' : state === 'running' ? 'Testing…' : 'Run backtest'}
          </button>
        </div>
        {err && <p className="mt-3 rounded-lg bg-rose-500/10 p-2 text-sm text-rose-200">{err}</p>}
        {report && (
          <div className="mt-4 space-y-3">
            <p className={`text-sm font-semibold ${verdictColor[report.verdict.level] || ''}`}>{report.verdict.text}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="pr-3">Period</th><th>Trades</th><th>Win rate</th><th>Avg R</th><th>Profit factor</th><th>Total R</th><th>Max drawdown R</th></tr></thead>
                <tbody><StatRow label="Everything" s={report.all} /><StatRow label="First 70% (taught on)" s={report.inSample} /><StatRow label="Last 30% (unseen)" s={report.outOfSample} /></tbody></table>
            </div>
            <p className="text-xs text-slate-500">{report.bars} candles, {fmtDate(report.from)} → {fmtDate(report.to)}. Entries at the next candle open; if stop and target fall in one candle the stop counts first; {report.costPerTradeR}R deducted per trade. Buy-and-hold over the same period: {num(report.buyHoldPct, '%')}. Past results do not guarantee future results — this is research, not financial advice.</p>
            {stats && stats.occurrences > 0 && (
              <div className="rounded-xl border border-white/10 bg-black/20 p-3" data-testid="setup-stats">
                <div className="mb-2 flex flex-wrap gap-3 text-sm"><b>Setup statistics</b><span>{stats.occurrences} setups</span><span className="text-emerald-300">{stats.wins} wins</span><span className="text-rose-300">{stats.losses} losses</span>{stats.winLossRatio !== null && <span>win:loss {stats.winLossRatio}</span>}{stats.perMonth !== null && <span>≈ {stats.perMonth} per month</span>}</div>
                <div className="grid gap-2 md:grid-cols-3 text-[12px]">
                  {[['By session', stats.bySession], ['By weekday', stats.byWeekday], ['How trades ended', stats.exits]].map(([t, g]: any) => (
                    <div key={t}><div className="mb-1 font-semibold text-slate-300">{t}</div>{g.map((x: any) => <div key={x.key} className="flex justify-between gap-2"><span className="text-slate-400">{x.key}</span><span className={x.totalR >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{x.trades} · {x.winRate}% · {x.totalR}R</span></div>)}</div>))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button onClick={saveLesson} className="rounded-xl border border-cyan-400/40 px-3 py-1.5 text-sm text-cyan-200 hover:bg-cyan-500/10">Save this lesson</button>
              <button onClick={() => exportCode(rule, 'mql5')} className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 text-sm text-amber-100">⬇ MT5 Expert Advisor (.mq5)</button>
              <button onClick={() => exportCode(rule, 'pine')} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm">⬇ TradingView strategy (.pine)</button>
              <button onClick={runRobust} disabled={robustBusy} className="rounded-xl border border-violet-400/40 bg-violet-500/10 px-3 py-1.5 text-sm text-violet-100 disabled:opacity-50">{robustBusy ? 'Testing 25 settings + 500 reshuffles…' : '🧪 Robustness test'}</button>
            </div>
            {robust && (
              <div className="rounded-xl border border-violet-400/30 bg-black/20 p-3 text-sm" data-testid="robustness">
                <p className="font-semibold">{robust.verdict}</p>
                <p className="mt-1 text-xs text-slate-400">{robust.profitableCells} of {robust.cellsTested} nearby settings profitable. Max drawdown: actual {robust.drawdown.actual}R · typical {robust.drawdown.median ?? '—'}R · bad case (1 in 20) {robust.drawdown.worst5pct ?? '—'}R.</p>
                <div className="mt-2 overflow-x-auto"><table className="text-center text-[11.5px]"><thead><tr><th className="px-2 text-slate-500">stop × ATR ↓ / target R →</th>{robust.grid[0].map((c: any) => <th key={c.targetR} className="px-2 text-slate-400">{c.targetR}R</th>)}</tr></thead>
                  <tbody>{robust.grid.map((row: any[]) => <tr key={row[0].atrMult}><td className="px-2 text-slate-400">{row[0].atrMult}×</td>{row.map((c: any) => <td key={c.targetR} title={`${c.trades} trades, ${c.winRate ?? '—'}% wins`} className={`px-2 py-1 ${c.trades < 10 ? 'text-slate-600' : (c.avgR ?? 0) > 0 ? 'bg-emerald-500/20 text-emerald-200' : 'bg-rose-500/15 text-rose-200'}`}>{c.trades < 10 ? '·' : c.avgR}</td>)}</tr>)}</tbody></table></div>
                <p className="mt-1 text-[11px] text-slate-500">Each cell is the average R per trade after costs. Green = profitable. A good rule is green across a whole area, not in one lucky cell.</p>
              </div>
            )}
          </div>
        )}
        {!report && ready && state === 'idle' && <button onClick={saveLesson} className="mt-3 text-xs text-slate-400 underline">Save lesson without testing</button>}
      </div>

      <div className={card}>
        <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Agent memory · {lessons.length} lessons</h2>
          {lessons.length > 0 && <button onClick={exportAll} className="text-xs text-cyan-300 underline">Export</button>}</div>
        {lessons.length === 0 ? <p className="text-sm text-slate-500">Nothing saved yet. Lessons are saved to your account.</p> : (
          <ul className="space-y-2">{lessons.map((l) => (
            <li key={l.id} className="flex items-center justify-between rounded-lg border border-white/10 p-2 text-sm">
              <span><b>{l.rule.name || 'Untitled'}</b> <span className="text-xs text-slate-500">{new Date(l.savedAt).toLocaleDateString()} {l.lastVerdict ? `· ${l.lastVerdict}` : ''}</span></span>
              <span className="space-x-2"><button className="text-cyan-300" onClick={() => load(l)}>Open</button><button className="text-emerald-300" onClick={() => { setPreviewRule(l.rule); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Preview</button><button className="text-amber-300" onClick={() => exportCode(l.rule, 'mql5')}>MT5</button><button className="text-slate-300" onClick={() => exportCode(l.rule, 'pine')}>Pine</button><button className="text-rose-300" onClick={() => del(l.id)}>Delete</button></span>
            </li>))}</ul>)}
      </div>
      </div>
    </div>
  );
};
export default PrimeAgent;
