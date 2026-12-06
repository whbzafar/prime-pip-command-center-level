import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, ListChecks, Trophy, Youtube } from 'lucide-react';
import { planChallenge } from './fundedMath';

const go = (tab: string) => window.dispatchEvent(new CustomEvent('ppfx-open-tab', { detail: tab }));
const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
const KEY = 'ppfx_funded_v1';

const RULES = [
  'I read my firm\'s rules page fully and wrote down the profit target, daily loss and maximum loss.',
  'I know whether the daily loss is measured on balance or on equity (open profit counts).',
  'I know whether the maximum loss is fixed or trailing.',
  'I know the minimum number of trading days and the time limit.',
  'I know if news trading, weekend holding, hedging, EAs or copy trading are restricted.',
  'I know if there is a consistency rule (no single day or trade may be too large a share of profit).',
  'My risk per trade is 1% or less, and a stop loss is placed before I enter.',
  'I stop trading for the day after two losses or at half of my daily limit.',
  'I will not use martingale, averaging down or revenge trades.',
  'I practise the exact plan on a demo or in Backtesting before paying for a challenge.',
];

const FAIL = [
  ['Oversizing', 'Risking 2-5% per trade turns three normal losses into a breach.'],
  ['Revenge trading', 'Trying to win back a loss immediately. The daily limit is the cost of one emotional hour.'],
  ['Overtrading', 'Forcing trades to reach the target faster, so quality and discipline collapse.'],
  ['Ignoring equity-based limits', 'Open floating loss counts. A trade that "comes back" can still breach first.'],
  ['Trading news blindly', 'Spreads widen and stops slip. Many firms also forbid trading around high-impact news.'],
  ['No plan', 'Trading a different idea each day, so there is no statistical edge to rely on.'],
];

const VIDEOS: [string, string][] = [
  ['How to pass a prop firm challenge', 'how to pass prop firm challenge risk management'],
  ['Daily drawdown and equity rules explained', 'prop firm daily drawdown equity vs balance explained'],
  ['Position sizing for funded accounts', 'prop firm position sizing 0.5 percent risk'],
  ['Trading psychology for challenges', 'prop firm trading psychology discipline'],
  ['Consistency rule explained', 'prop firm consistency rule explained'],
  ['How payouts and scaling work', 'prop firm payout scaling plan explained'],
];

const Num: React.FC<{ label: string; v: number; set: (n: number) => void; step?: number; suffix?: string }> = ({ label, v, set, step = 1, suffix }) => (
  <label className="block text-xs text-slate-400">{label}
    <div className="mt-1 flex items-center rounded-xl border border-white/15 bg-slate-950 focus-within:border-cyan-500">
      <input type="number" inputMode="decimal" step={step} value={Number.isFinite(v) ? v : 0} onChange={(e) => set(parseFloat(e.target.value))} className="w-full bg-transparent px-3 py-2 text-sm text-white outline-none" />
      {suffix && <span className="pr-3 text-xs text-slate-500">{suffix}</span>}
    </div>
  </label>
);

const usd = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export const FundedHub: React.FC = () => {
  const [f, setF] = useState({ balance: 100000, targetPct: 8, dailyLossPct: 5, maxLossPct: 10, riskPct: 0.5, winRatePct: 45, rr: 2, stopDollars: 5, days: 30 });
  const [done, setDone] = useState<boolean[]>(() => RULES.map(() => false));
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.f) setF((x) => ({ ...x, ...s.f })); if (Array.isArray(s?.done) && s.done.length === RULES.length) setDone(s.done); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ f, done })); } catch {} }, [f, done]);
  const p = useMemo(() => planChallenge(f), [f]);
  const set = (k: keyof typeof f) => (n: number) => setF((x) => ({ ...x, [k]: n }));
  const ready = done.filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-3 text-white sm:p-4" data-testid="funded-hub">
      <header className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900 to-amber-950/30 p-5 sm:p-8">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300"><Trophy className="h-3.5 w-3.5" /> Funded Accounts</div>
        <h1 className="text-2xl font-extrabold sm:text-4xl">Pass your funded evaluation with a plan, not luck</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">Turn your firm's rules into daily numbers, check yourself before you pay for a challenge, and learn why most traders fail. Rules differ by firm, so always confirm them on the firm's own website.</p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-lg font-bold">Challenge planner</h2>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Account size" v={f.balance} set={set('balance')} step={1000} suffix="USD" />
            <Num label="Profit target" v={f.targetPct} set={set('targetPct')} step={0.5} suffix="%" />
            <Num label="Max daily loss" v={f.dailyLossPct} set={set('dailyLossPct')} step={0.5} suffix="%" />
            <Num label="Max total loss" v={f.maxLossPct} set={set('maxLossPct')} step={0.5} suffix="%" />
            <Num label="Risk per trade" v={f.riskPct} set={set('riskPct')} step={0.1} suffix="%" />
            <Num label="Days available" v={f.days} set={set('days')} suffix="days" />
            <Num label="Win rate (your tested)" v={f.winRatePct} set={set('winRatePct')} suffix="%" />
            <Num label="Average reward : risk" v={f.rr} set={set('rr')} step={0.1} suffix="R" />
            <Num label="Gold stop distance" v={f.stopDollars} set={set('stopDollars')} step={0.5} suffix="$ move" />
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Use a win rate you have really tested, not a hope. Lot size assumes the usual XAUUSD contract of 100 oz, where a $1 move equals $100 per lot.</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-lg font-bold">Your numbers</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {[['Risk per trade', usd(p.riskUsd)], ['Profit target', usd(p.targetUsd)], ['Daily loss limit', usd(p.dailyLossUsd)], ['Total loss limit', usd(p.maxLossUsd)], ['Losses to hit daily limit', String(p.lossesToDaily)], ['Losses to hit total limit', String(p.lossesToMax)], ['R needed for target', p.rNeeded.toFixed(1) + 'R'], ['Expectancy per trade', p.expectancyR.toFixed(2) + 'R'], ['Trades needed (estimate)', p.tradesNeeded === null ? 'Not reachable' : String(p.tradesNeeded)], ['Trades per day', p.tradesPerDay === null ? '-' : String(p.tradesPerDay)], ['XAUUSD lot size', p.lotsXau.toFixed(2)]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-black/30 p-3"><dt className="text-[11px] text-slate-400">{k}</dt><dd className="mt-0.5 text-base font-extrabold text-white">{v}</dd></div>
            ))}
          </dl>
          {p.warnings.length > 0 ? (
            <ul className="mt-3 space-y-2">{p.warnings.map((w) => <li key={w} className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{w}</li>)}</ul>
          ) : (
            <p className="mt-3 flex gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />These numbers are conservative. Now prove the win rate and reward:risk on history before you trust them.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => go('LOT_SIZE')} className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25">Open Lot Size Calculator</button>
            <button type="button" onClick={() => go('BACKTESTING')} className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25">Practise in Backtesting</button>
            <button type="button" onClick={() => go('RISK')} className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/25">Risk Management</button>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><ListChecks className="h-5 w-5 text-amber-300" /> Readiness checklist <span className="text-sm font-semibold text-slate-400">{ready}/{RULES.length}</span></h2>
        <div className="mb-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-400 transition-all" style={{ width: `${(ready / RULES.length) * 100}%` }} /></div>
        <ul className="grid gap-2 md:grid-cols-2">
          {RULES.map((r, i) => (
            <li key={r}><label className="flex cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-200 hover:bg-white/[0.06]">
              <input type="checkbox" checked={done[i]} onChange={() => setDone((d) => d.map((x, j) => (j === i ? !x : x)))} className="mt-0.5 h-4 w-4 accent-amber-400" />{r}</label></li>
          ))}
        </ul>
        {ready === RULES.length && <p className="mt-3 text-sm font-semibold text-emerald-300">Checklist complete. You are ready to evaluate a challenge calmly.</p>}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Why most evaluations fail</h2>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {FAIL.map(([t, d]) => (<div key={t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><div className="text-sm font-bold text-rose-300">{t}</div><p className="mt-1 text-xs leading-relaxed text-slate-400">{d}</p></div>))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Youtube className="h-5 w-5 text-red-400" /> Videos</h2>
        <div className="flex flex-wrap gap-2">
          {VIDEOS.map(([l, s]) => (<a key={l} href={yt(s)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-red-500/50">{l}<ExternalLink className="h-3 w-3 text-slate-500" /></a>))}
          <button type="button" onClick={() => go('MOTIVATION')} className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-bold text-violet-300">Trader Mind and Psychology videos</button>
          <a href="https://www.youtube.com/@primepipfx" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300">Prime Pip FX live streams</a>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-slate-400">
        <div className="mb-1 text-sm font-bold text-white">Choose a firm carefully</div>
        Check that the firm publishes full rules, shows verifiable payouts, has an established history and independent reviews, and that its terms are legal for you to use where you live. Never pay anyone who promises a guaranteed pass. Prime Pip FX does not sell challenges and is not affiliated with any firm. Education only, not financial advice.
      </section>
    </div>
  );
};

export default FundedHub;
