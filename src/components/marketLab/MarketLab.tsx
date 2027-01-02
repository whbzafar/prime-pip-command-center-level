import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, CalendarClock, Clock3, Gavel, Gauge, RefreshCw, Scale, ScanSearch, Wand2 } from 'lucide-react';
import { fetchJsonSafe, peekJson } from '../fundamentalAnalysis/ui';
import { getStoredToken } from '../../utils/authClient';
import { sbtFeed } from '../../utils/sbtMarket';
import { CategoryBriefButton } from '../shell/CategoryBrief';
import { onTool, takeTool } from '../../utils/openTool';
import AutoTools from './AutoTools';
import Screener from './Screener.tsx';
import type { Company } from './screener';
import { Balance, GROWTH, HourBars, INFLATION, LineChart, Spark } from './charts';
import { sessionRange, alignedTerms, ageHours, byDay, capOf, demand, earlier, eps, liveliest, localHours, money, periodOf, placeOf, termOf, widestGap, type Earning, type Lab, type SurpriseRow } from './lab';

type Tool = 'auto' | 'surprise' | 'hours' | 'ratios' | 'pulse' | 'auctions' | 'earnings' | 'screener';
const TOOLS: { id: Tool; name: string; icon: typeof Activity; question: string }[] = [
  { id: 'auto', name: 'Built for today', icon: Wand2, question: 'Tools the terminal builds by itself from today’s data.' },
  { id: 'surprise', name: 'Surprise index', icon: Gauge, question: 'Whose economic news has been better or worse than expected?' },
  { id: 'hours', name: 'Best hours', icon: Clock3, question: 'When does this market really move, and how much is left today?' },
  { id: 'ratios', name: 'Gold compared', icon: Scale, question: 'Is gold expensive or cheap against silver, copper, oil and shares?' },
  { id: 'pulse', name: 'US pulse', icon: Activity, question: 'Is the US economy growing, is money tight, is there stress?' },
  { id: 'auctions', name: 'Bond auctions', icon: Gavel, question: 'Do buyers still want US government bonds?' },
  { id: 'earnings', name: 'Earnings', icon: CalendarClock, question: 'Which big companies report next, and who beat the forecast?' },
  { id: 'screener', name: 'Stock screener', icon: ScanSearch, question: 'Which companies fit what you are looking for?' },
];
const TOOL_IDS = TOOLS.map((t) => t.id);
const card = 'rounded-2xl border border-slate-800 bg-[#0b1220] p-4';
const day = (t: number | string) => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const stamp = (t: number | string) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const signed = (v: number | null) => (v === null ? 'too few' : v > 0 ? `+${v}` : String(v));
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const Refresh = React.createContext(0);
function useJson<T>(url: string, every: number) {
  const revision = React.useContext(Refresh);
  const [data, setData] = useState<T | null>(() => peekJson<T>(url, every)); const [error, setError] = useState('');
  const load = useCallback(() => fetchJsonSafe<any>(url).then((j) => { if (!j || j.ok === false || (url === '/api/market-lab' && (!j.parts || j.version !== 1)) || (url !== '/api/market-lab' && !Array.isArray(j.rows))) throw new Error('Invalid response'); setData(j); setError(''); }).catch((e) => setError(e?.message || 'Could not load')), [url]);
  useEffect(() => {
    const check = () => { if (!document.hidden) void load(); };
    check();
    const t = window.setInterval(check, every);
    window.addEventListener('online',check);
    document.addEventListener('visibilitychange',check);
    return () => { window.clearInterval(t); window.removeEventListener('online',check); document.removeEventListener('visibilitychange',check); };
  }, [load, every, revision]);
  return { data, error, load };
}
const Source: React.FC<{ part?: { at?: string; source?: string; failed?: string[]; ok: boolean }; extra?: string }> = ({ part, extra }) => { const age = ageHours(part?.at, Date.now()); const old = !part?.ok || !(age >= -0.1 && age <= 6); return <p className="text-[11px] text-slate-400">Source: {part?.source}. Collected {part?.at ? stamp(part.at) : 'never'}{old ? <b className="text-amber-300"> · Update delayed. Showing a saved snapshot.</b> : ''}{!!part?.failed?.length && <b className="text-amber-300"> · Partial coverage ({part.failed.length} missing)</b>}{extra ? ` · ${extra}` : ''}</p>; };
const Missing: React.FC<{ what: string; error?: string }> = ({ what, error }) => <div className={`${card} text-sm text-slate-300`}>{what} {error ? 'cannot be shown right now because the source did not answer. Nothing is shown instead of made-up numbers.' : 'is loading…'}</div>;

const Surprise: React.FC = () => {
  const { data, error } = useJson<{ calculatedAt: number; calendarAt: number; rows: SurpriseRow[] }>('/api/market-lab/surprise', 60_000); const [theme, setTheme] = useState<'growth' | 'inflation'>('growth'); const [pick, setPick] = useState('USD');
  if (!data?.rows.length) return <Missing what="The surprise index" error={error} />; const rows = [...data.rows].sort((a, b) => (b[theme] ?? -999) - (a[theme] ?? -999)); const max = Math.max(60, ...rows.map((r) => Math.abs(r[theme] ?? 0))); const one = data.rows.find((r) => r.currency === pick) ?? data.rows[0]; const gap = widestGap(data.rows);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {(error || !data.calendarAt || Date.now()-data.calendarAt>1800000) && <p role="status" className="col-span-full text-amber-300">Calendar delayed. Showing the last calculation.</p>}
      <section className={card}>
        <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-bold text-slate-100">All currencies</h3>
          <div className="flex rounded-lg border border-slate-700 p-0.5 text-xs">{(['growth', 'inflation'] as const).map((t) => <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)} className={`cursor-pointer rounded-md px-2.5 py-1 capitalize ${theme === t ? 'bg-slate-200 font-bold text-slate-950' : 'text-slate-300'}`}>{t}</button>)}</div></div>
        <div className="space-y-1">{rows.map((r) => <button key={r.currency} type="button" aria-pressed={pick === r.currency} onClick={() => setPick(r.currency)} className={`grid w-full cursor-pointer grid-cols-[42px_1fr_58px] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${pick === r.currency ? 'bg-slate-800' : 'hover:bg-slate-800/50'}`}>
          <b className="text-slate-100" title={r.count < 12 ? 'Few releases, read with care' : undefined}>{r.currency}{r.count < 12 ? '*' : ''}</b><Balance value={r[theme]} max={max} color={theme === 'growth' ? GROWTH : INFLATION} /><span className="text-right font-mono text-slate-200">{signed(r[theme])}</span></button>)}</div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">0 means as expected. +100 means the results were on average one full usual surprise above the forecasts. Last 90 days, newer and more important releases count more.{rows.some((r) => r.count < 12) ? ' * few releases, read with care.' : ''}</p>
        {gap && <p className="mt-2 rounded-lg bg-slate-900 p-2 text-xs text-slate-200">Widest gap in growth news: <b>{gap.high.currency}</b> ({signed(gap.high.growth)}) against <b>{gap.low.currency}</b> ({signed(gap.low.growth)}). It shows where the news has differed most. It is not an entry signal by itself.</p>}
      </section>
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-bold text-slate-100">{one.currency}, last six months</h3><span className="text-xs text-slate-300">{one.count} releases · growth news: {one.beat} better, {one.miss} worse than forecast{one.count < 12 ? ' · few releases, read with care' : ''}</span></div>
        <LineChart label={`Surprise index of ${one.currency} over six months`} zero labels={one.line.map((p) => day(p.t))} lines={[{ name: 'Growth', color: GROWTH, values: one.line.map((p) => p.growth) }, { name: 'Inflation', color: INFLATION, values: one.line.map((p) => p.inflation) }]} />
        <div className="max-h-72 overflow-auto"><table className="w-full text-xs"><thead className="sticky top-0 bg-[#0b1220] text-left text-slate-400"><tr><th className="py-1 font-medium">Release</th><th className="font-medium">Date</th><th className="text-right font-medium">Result</th><th className="text-right font-medium">Forecast</th><th className="pl-3 font-medium">Effect</th></tr></thead>
          <tbody>{one.recent.map((x) => <tr key={x.title + x.at} className="border-t border-slate-800 text-slate-200"><td className="py-1.5 pr-2">{x.title}</td><td className="whitespace-nowrap pr-2 text-slate-400">{day(x.at)}</td><td className="text-right font-mono">{x.actual}{x.unit}</td><td className="text-right font-mono text-slate-400">{x.forecast}{x.unit}</td><td className="whitespace-nowrap pl-3">{Math.abs(x.z) < 0.05 ? 'as expected' : x.theme === 'inflation' ? (x.z > 0 ? '▲ higher prices' : '▼ lower prices') : x.z > 0 ? '▲ better' : '▼ worse'}</td></tr>)}</tbody></table></div>
        <p className="text-[11px] text-slate-400">Economic calendar · last sync {data.calendarAt ? stamp(data.calendarAt) : 'unconfirmed'} · calculated {stamp(data.calculatedAt)}.</p>
      </section>
    </div>
  );
};

const NAMES: Record<string, string> = { XAUUSD: 'Gold', XAGUSD: 'Silver', USOIL: 'US Oil', US30: 'US30', US500: 'US500', US100: 'NAS100', GER40: 'GER40' };
const Hours: React.FC<{ part: Lab['parts']['hours'] }> = ({ part }) => {
  const markets = part?.markets ?? {}; const [choice, setSym] = useState('XAUUSD'); const sym = markets[choice] ? choice : Object.keys(markets)[0]; const [span, setSpan] = useState<'now' | 'year'>('now'); const m = markets[sym]; const [today, setToday] = useState<{ sym: string; range: number; at: number } | null>(null); const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(t); }, []);
  const revision = React.useContext(Refresh);
  useEffect(() => {
    if (!sym) return;
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const token = getStoredToken();
        const r = await fetch('/api/tv/bars?symbol='+encodeURIComponent(sbtFeed(sym))+'&tf=D&count=2', {
          credentials:'include', cache:'no-store', headers:token ? {Authorization:'Bearer '+token} : {},
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])
        });
        const latest = r.ok ? sessionRange((await r.json())?.bars?.at(-1),Date.now()) : null;
        if (!controller.signal.aborted) setToday(latest ? {sym,...latest} : null);
      } catch { if (!controller.signal.aborted) setToday(null); }
      finally { pending = false; }
    }
    void check();
    const timer = window.setInterval(check,60000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange',check); window.removeEventListener('online',check); };
  }, [sym,revision]);
  if (!m) return <Missing what="The trading hours" error={part?.error || 'none'} />; const p = (span === 'year' && m.year) || m.now; const offset = -now.getTimezoneOffset(); const rows = localHours(p.hours, offset); const best = liveliest(rows); const show = (pct: number) => money(sym, (pct / 100) * m.range.close); const used = today?.sym === sym && Date.now()-today.at<86400000 && m.range.adr20>0 ? today.range / m.range.adr20 : null; const hourNow = rows.findIndex((r) => r.h === now.getUTCHours()); const wk = Math.max(...p.week.map((w) => w.pct), 0.0001);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Market">{Object.keys(markets).map((s) => <button key={s} type="button" aria-pressed={s === sym} onClick={() => setSym(s)} className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${s === sym ? 'border-slate-200 bg-slate-200 font-bold text-slate-950' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}>{NAMES[s] ?? s}</button>)}</div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <section className={card}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-100">Usual move per hour, in your time</h3><div className="flex rounded-lg border border-slate-700 p-0.5 text-xs">{([['now', 'Last 60 days'], ['year', 'Last year']] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={span === k} disabled={k === 'year' && !m.year} onClick={() => setSpan(k)} className={`cursor-pointer rounded-md px-2.5 py-1 ${span === k ? 'bg-slate-200 font-bold text-slate-950' : 'text-slate-300'}`}>{n}</button>)}</div></div>
          <HourBars rows={rows} now={Math.max(0, hourNow)} show={show} />
          {best && <p className="mt-3 rounded-lg bg-slate-900 p-2 text-xs text-slate-200">{NAMES[sym] ?? sym} moves most between <b>{best.from}</b> and <b>{best.to}</b>: about <b>{best.times}×</b> a normal hour.</p>}
        </section>
        <section className={`${card} space-y-4`}>
          <div><div className="text-xs text-slate-400">Average daily range (20 days)</div><div className="text-3xl font-black text-slate-100">{money(sym, m.range.adr20)}</div><div className="text-xs text-slate-400">last 5 days {money(sym, m.range.adr5)} · last 60 days {money(sym, m.range.adr60)}</div></div>
          {used !== null && <div><div className="mb-1 flex justify-between text-xs text-slate-300"><span>Daily bar since {stamp(today!.at)}: <b className="text-slate-100">{money(sym, today!.range)}</b></span><b className="text-slate-100">{Math.round(used * 100)}%</b></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-800"><i className="block h-full rounded-full" style={{ width: `${Math.min(100, used * 100)}%`, background: GROWTH }} /></div><p className="mt-1 text-[11px] text-slate-400">{used >= 1 ? 'This bar has reached the 20-day average range.' : used >= 0.75 ? 'Most of a normal day is done.' : 'There is still room compared with a normal day.'}</p></div>}
          <div><div className="mb-1.5 text-xs text-slate-400">Range by weekday</div><div className="space-y-1">{p.week.map((w) => <div key={w.d} className="grid grid-cols-[34px_1fr_auto] items-center gap-2 text-xs text-slate-200"><span>{WEEK[w.d]}</span><span className="h-2 rounded bg-slate-800"><i className="block h-full rounded" style={{ width: `${(w.pct / wk) * 100}%`, background: GROWTH }} /></span><span className="font-mono">{show(w.pct)}</span></div>)}</div></div>
        </section>
      </div>
      <Source part={part} extra={`${p.days} trading days up to ${day(p.to)}. The past does not promise the next day.`} />
    </div>
  );
};

const FACTS: { id: string; name: string; digits: number; unit: string; back: number; read: (v: number, before: number | null) => string }[] = [
  { id: 'GDPNOW', name: 'GDPNow quarterly estimate', digits: 1, unit: '%', back: 80, read: (v) => (v < 0 ? 'The Atlanta Fed estimate points to a shrinking economy.' : v < 1.5 ? 'Slow growth.' : v < 3 ? 'Normal growth.' : 'Strong growth.') },
  { id: 'DFII10', name: 'Real 10-year yield', digits: 2, unit: '%', back: 30, read: (v, b) => (b === null ? 'What bonds pay after inflation.' : v > b + 0.05 ? 'Rising: usually a headwind for gold.' : v < b - 0.05 ? 'Falling: usually a tailwind for gold.' : 'Little changed in a month.') },
  { id: 'NETLIQ', name: 'Dollar liquidity', digits: 0, unit: 'bn', back: 30, read: (v, b) => (b === null ? '' : v > b + 40 ? 'More money in the system than a month ago.' : v < b - 40 ? 'Less money in the system than a month ago.' : 'About the same as a month ago.') },
  { id: 'STLFSI4', name: 'Financial stress', digits: 2, unit: '', back: 30, read: (v) => (v > 1 ? 'High stress in the markets.' : v > 0 ? 'More stress than normal.' : 'Less stress than normal (0 is normal).') },
  { id: 'SAHMREALTIME', name: 'Sahm recession signal', digits: 2, unit: '', back: 90, read: (v) => (v >= 0.5 ? 'At or above 0.50: a recession has usually begun.' : `Below 0.50: no recession signal.`) },
  { id: 'RECPROUSM156N', name: 'Recession probability', digits: 1, unit: '%', back: 90, read: (v) => (v >= 50 ? 'The model sees a recession.' : v >= 20 ? 'Raised, worth watching.' : 'Low.') },
  { id: 'T10Y3M', name: '10-year minus 3-month yield', digits: 2, unit: ' pp', back: 30, read: (v) => (v < 0 ? 'Inverted: this has come before most US recessions.' : 'Not inverted.') },
  { id: 'T10Y2Y', name: '10-year minus 2-year yield', digits: 2, unit: ' pp', back: 30, read: (v) => v === 0 ? 'Both yields are equal.' : v < 0 ? 'The two-year yield is higher.' : 'The ten-year yield is higher.' },
  { id: 'NFCI', name: 'Chicago Fed financial conditions', digits: 2, unit: '', back: 30, read: v => v === 0 ? 'At the historical average.' : v > 0 ? 'Tighter than average.' : 'Looser than average.' },
  { id: 'T10YIE', name: '10-year breakeven inflation', digits: 2, unit: '%', back: 30, read: () => 'Based on nominal and inflation-protected Treasury yields. Includes risk premiums.' },
  { id: 'DTWEXBGS', name: 'Dollar against all partners', digits: 1, unit: '', back: 30, read: (v, b) => (b === null ? '' : v > b * 1.005 ? 'Stronger than a month ago.' : v < b * 0.995 ? 'Weaker than a month ago.' : 'Little changed in a month.') },
];
const Pulse: React.FC<{ part: Lab['parts']['pulse']; vix: Lab['parts']['vix'] }> = ({ part, vix }) => {
  const s = part?.series; const terms = alignedTerms(vix?.terms); const names: Record<string, string> = { VIX9D: '9 days', VIX: '1 month', VIX3M: '3 months', VIX6M: '6 months', VIX1Y: '1 year' }; const near = terms.find((t) => t.id === 'VIX')?.rows.at(-1)?.[1], far = terms.find((t) => t.id === 'VIX3M')?.rows.at(-1)?.[1];
  return (
    <div className="space-y-4">
      {!s ? <Missing what="The US data" error={part?.error || 'none'} /> : <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{FACTS.filter((f) => s[f.id]?.length).map((f) => { const l = s[f.id]; const [d, v] = l.at(-1)!; const b = earlier(l, f.back); const num = (x: number) => `${x.toLocaleString('en-US', { minimumFractionDigits: f.digits, maximumFractionDigits: f.digits })}${f.unit === 'bn' ? ' bn $' : f.unit}`; return (
        <section key={f.id} className={card}><div className="text-xs text-slate-400">{f.name}</div><div className="mt-0.5 flex items-baseline justify-between gap-2"><span className="text-2xl font-black text-slate-100">{num(v)}</span>{b !== null && <span className="text-[11px] text-slate-400">{f.id === 'GDPNOW' ? 'last quarter' : f.back > 40 ? '3 months ago' : 'a month ago'}: {num(b)}</span>}</div><Spark rows={l} /><p className="mt-1 text-xs text-slate-200">{f.read(v, b)}</p><p className="mt-0.5 text-[11px] text-slate-400">{periodOf(f.id, d)}</p></section>); })}</div>
        <Source part={part} extra="Dollar liquidity = Fed balance sheet minus Treasury account minus overnight reverse repos" /></>}
      {terms.length >= 3 ? <section className={`${card} space-y-2`}><h3 className="font-bold text-slate-100">Fear curve (VIX)</h3><p className="text-xs text-slate-200">{near && far ? (near > far ? 'The next month is priced as more nervous than later months. That happens in times of stress.' : 'Later months are priced as more nervous than the next one. That is the normal, calm state.') : ''}</p>
        <LineChart height={170} label="VIX for different time spans, now and a month ago" format={(v) => v.toFixed(1)} labels={terms.map((t) => names[t.id] ?? t.id)} lines={[{ name: `Close (${day(terms[0].rows.at(-1)![0])})`, color: GROWTH, values: terms.map((t) => t.rows.at(-1)![1]) }, { name: 'A month ago', color: INFLATION, values: terms.map((t) => earlier(t.rows, 30)) }]} /><Source part={vix} /></section> : <Missing what="The fear curve" error={vix?.error || 'none'} />}
    </div>
  );
};

const Auctions: React.FC<{ part: Lab['parts']['auctions'] }> = ({ part }) => {
  const upcoming = (part?.upcoming ?? []).filter(a=>a.date>=new Date().toISOString().slice(0,10)); const all = part?.results ?? []; if (!all.length) return <Missing what="The auction results" error={part?.error || 'none'} />; const word = { strong: '▲ stronger than usual', normal: 'as usual', weak: '▼ weaker than usual' } as const;
  return (
    <div className="space-y-4">
      <section className={card}><p className="mb-3 text-xs leading-relaxed text-slate-300">The US government sells bonds almost every week. Weak demand can push yields up, which often weighs on gold and lifts the dollar for a while. “Bids per dollar” shows how much was asked for each dollar on offer.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-xs"><thead className="text-left text-slate-400"><tr>{['Date', 'Bond', 'Yield', 'Bids per $', 'Usual', 'Demand', 'Foreign and funds', 'Left with banks'].map((h, i) => <th key={h} className={`py-1 font-medium ${[2, 3, 4, 6, 7].includes(i) ? 'text-right' : i === 5 ? 'pl-3' : ''}`}>{h}</th>)}</tr></thead>
          <tbody>{all.slice(0, 24).map((a) => { const d = demand(a, all); return <tr key={a.date + a.term + a.type} className="border-t border-slate-800 text-slate-200"><td className="whitespace-nowrap py-1.5 pr-2 text-slate-400">{day(a.date)}</td><td className="whitespace-nowrap pr-2">{termOf(a.term)}{a.type === 'TIPS' ? ' inflation-linked' : ''}</td><td className="text-right font-mono">{a.yield.toFixed(3)}%</td><td className="text-right font-mono">{a.cover?.toFixed(2) ?? '–'}</td><td className="text-right font-mono text-slate-400">{d ? d.average.toFixed(2) : '–'}</td><td className={`whitespace-nowrap pl-3 ${d?.word === 'strong' ? 'text-emerald-300' : d?.word === 'weak' ? 'text-rose-300' : 'text-slate-300'}`}>{d ? word[d.word] : 'no comparison yet'}</td><td className="text-right font-mono">{a.indirect === null ? '–' : `${a.indirect.toFixed(1)}%`}</td><td className="text-right font-mono">{a.dealers === null ? '–' : `${a.dealers.toFixed(1)}%`}</td></tr>; })}</tbody></table></div></section>
      <section className={card}><h3 className="mb-2 font-bold text-slate-100">Next auctions</h3>{upcoming.length ? <ul className="space-y-1 text-xs text-slate-200">{upcoming.map((u) => <li key={u.date + u.term} className="flex justify-between border-t border-slate-800 py-1.5"><span>{day(u.date)} · {termOf(u.term)}{u.type === 'TIPS' ? ' inflation-linked' : ''}</span><span className="font-mono text-slate-400">{u.offered ? `${Math.round(u.offered / 1e9)} bn $` : 'size not announced'}</span></li>)}</ul> : <p className="text-xs text-slate-300">No upcoming auctions confirmed in this snapshot.</p>}</section>
      <Source part={part} extra={`newest result ${day(all[0].date)}`} />
    </div>
  );
};

const RATIOS: { id: string; name: string; short: string; digits: number; how: string; high: string; low: string }[] = [
  { id: 'silver', name: 'Gold / silver', short: 'Gold / silver', digits: 1, how: 'Ounces of silver that one ounce of gold buys.', high: 'Silver is cheap against gold. This is typical of cautious markets.', low: 'Silver is expensive against gold. This is typical of risk-friendly markets.' },
  { id: 'copper', name: 'Copper / gold', short: 'Copper / gold', digits: 2, how: 'Price of a pound of copper as a share of an ounce of gold, times 1,000.', high: 'Industry metal is strong against gold: markets expect growth.', low: 'Gold is strong against the industry metal: markets are careful about growth.' },
  { id: 'oil', name: 'Gold / oil', short: 'Gold / oil', digits: 1, how: 'Barrels of US oil that one ounce of gold buys.', high: 'Gold is expensive against oil.', low: 'Gold is cheap against oil.' },
  { id: 'shares', name: 'S&P 500 / gold', short: 'S&P 500 / gold', digits: 2, how: 'Ounces of gold that the S&P 500 is worth.', high: 'Shares are expensive against gold.', low: 'Shares are cheap against gold.' },
];
const Ratios: React.FC<{ part: Lab['parts']['ratios'] }> = ({ part }) => {
  const [pick, setPick] = useState('silver'); const pairs = part?.pairs ?? {}; const list = RATIOS.filter((x) => pairs[x.id]); const f = list.find((x) => x.id === pick) ?? list[0]; if (!f) return <Missing what="The gold ratios" error={part?.error || 'none'} />; const m = pairs[f.id]; const place = placeOf(m.rank); const n = (v: number | null) => (v === null ? '–' : v.toFixed(f.digits));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{list.map((x) => { const v = pairs[x.id]; return <button key={x.id} type="button" aria-pressed={f.id === x.id} onClick={() => setPick(x.id)} className={`${card} cursor-pointer text-left ${f.id === x.id ? 'ring-1 ring-cyan-300' : 'hover:border-slate-600'}`}><span className="block text-xs text-slate-400">{x.short}</span><span className="block text-2xl font-black text-slate-100">{v.now.toFixed(x.digits)}</span><span className="block text-xs text-slate-300">{placeOf(v.rank)} for the last {Math.round(v.years)} years</span></button>; })}</div>
      <section className={`${card} space-y-3`}><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-bold text-slate-100">{f.name}</h3><span className="text-xs text-slate-300">{f.how}</span></div>
        <LineChart label={`${f.name} over ${Math.round(m.years)} years`} height={220} format={(v) => v.toFixed(f.digits)} labels={m.rows.map((r) => new Date(r[0]).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }))} lines={[{ name: f.name, color: GROWTH, values: m.rows.map((r) => r[1]) }]} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-5">{([['A month ago', n(m.month)], ['A year ago', n(m.year)], ['Usual value', n(m.median)], ['Lowest', n(m.low)], ['Highest', n(m.high)]] as const).map(([k, v]) => <div key={k}><dt className="text-slate-400">{k}</dt><dd className="font-mono text-sm text-slate-100">{v}</dd></div>)}</dl>
        <p className="rounded-lg bg-slate-900 p-2 text-xs text-slate-200">Today’s value is higher than on <b>{m.rank}%</b> of all days in {Math.round(m.years)} years. {place === 'normal' ? 'That is within the usual range.' : place.includes('high') ? f.high : f.low} A ratio can stay extreme for months, so it gives background, not an entry.</p>
        <Source part={part} extra={`newest day ${day(m.at)}`} /></section>
    </div>
  );
};

const Earnings: React.FC<{ part: Lab['parts']['earnings'] }> = ({ part }) => {
  const [big, setBig] = useState(true); if (!part?.next) return <Missing what="The earnings calendar" error={part?.error || 'none'} />; const keep = (r: Earning) => !big || r.cap >= 10; const today = new Date().toISOString().slice(0, 10); const next = byDay(part.next.filter((r) => r.date >= today && keep(r))), past = (part.past ?? []).filter(keep).slice(0, 30); const when = { before: 'before the open', after: 'after the close' } as const;
  return (
    <div className="space-y-4">
      <div className="flex rounded-lg border border-slate-700 p-0.5 text-xs w-fit">{([[true, 'Over $10 bn'], [false, 'Over $2 bn']] as const).map(([v, t]) => <button key={t} type="button" aria-pressed={big === v} onClick={() => setBig(v)} className={`cursor-pointer rounded-md px-2.5 py-1 ${big === v ? 'bg-slate-200 font-bold text-slate-950' : 'text-slate-300'}`}>{t}</button>)}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}><h3 className="mb-2 font-bold text-slate-100">Coming results</h3>{next.length ? <div className="max-h-[480px] space-y-3 overflow-auto pr-1">{next.map((d) => <div key={d.date}><div className="mb-1 text-xs font-bold text-cyan-200">{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short', timeZone: 'UTC' })}</div>{d.rows.map((r) => <div key={r.symbol} className="flex items-baseline justify-between gap-3 border-t border-slate-800 py-1.5 text-xs"><span className="min-w-0"><b className="text-slate-100">{r.symbol}</b> <span className="text-slate-300">{r.name}</span><span className="block text-[11px] text-slate-400">{capOf(r.cap)}{r.when ? ` · ${when[r.when]}` : ' · time not given'}</span></span><span className="shrink-0 text-right font-mono text-slate-200">{eps(r.forecast)}<span className="block text-[11px] text-slate-400">year ago {eps(r.before)}</span></span></div>)}</div>)}</div> : <p className="text-xs text-slate-300">No matching results in the available calendar.</p>}</section>
        <section className={card}><h3 className="mb-2 font-bold text-slate-100">Latest results</h3>{past.length ? <div className="max-h-[480px] overflow-auto pr-1">{past.map((r) => <div key={r.date + r.symbol} className="flex items-baseline justify-between gap-3 border-t border-slate-800 py-1.5 text-xs"><span className="min-w-0"><b className="text-slate-100">{r.symbol}</b> <span className="text-slate-300">{r.name}</span><span className="block text-[11px] text-slate-400">{day(r.date)} · forecast {eps(r.forecast)}</span></span><span className="shrink-0 text-right font-mono text-slate-100">{eps(r.eps)}<span className={`block text-[11px] ${r.surprise === null ? 'text-slate-400' : r.surprise > 0 ? 'text-emerald-300' : r.surprise < 0 ? 'text-rose-300' : 'text-slate-400'}`}>{r.surprise === null ? 'no comparison' : r.surprise > 0 ? `▲ ${r.surprise.toFixed(1)}% better` : r.surprise < 0 ? `▼ ${Math.abs(r.surprise).toFixed(1)}% worse` : 'as forecast'}</span></span></div>)}</div> : <p className="text-xs text-slate-300">No results of this size in the last three weeks.</p>}</section>
      </div>
      <p className="text-xs text-slate-400">Figures are earnings per share in dollars. Dates can still move; a company confirms its own date.</p><Source part={part} />
    </div>
  );
};

const Companies: React.FC = () => { const { data, error } = useJson<{ at: string; source: string; rows: Company[] }>('/api/market-lab/companies', 15 * 60_000); return data ? <>{(error || ageHours(data.at,Date.now())>12) && <p role="status" className="text-amber-300">Company refresh delayed. Check the collection date.</p>}<Screener {...data} /></> : <Missing what="The company list" error={error} />; };

/** MARKET LAB — questions traders ask every day, answered with public data only. The first tab holds the tools the terminal builds by itself. */
export default function MarketLab() {
  const [revision,refresh] = useState(0); const [tool, setTool] = useState<Tool>(() => (takeTool('MARKET_LAB', TOOL_IDS) as Tool | null) ?? 'auto'); useEffect(() => onTool('MARKET_LAB', TOOL_IDS, (t) => setTool(t as Tool)), []); const { data, error, load } = useJson<Lab>('/api/market-lab', 5 * 60_000); const p = data?.parts; const now = useMemo(() => TOOLS.find((t) => t.id === tool)!, [tool]); const none = { ok: false, error: error || undefined };
  return (
    <div className="space-y-4" data-testid="market-lab">
      <div className="pp-tabs" role="tablist" aria-label="Tools">{TOOLS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tool === t.id} onClick={() => setTool(t.id)}><t.icon className="h-4 w-4" />{t.name}</button>)}</div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><p className="text-sm text-slate-200">{now.question}</p><CategoryBriefButton id={`MARKET_LAB/${tool}`} label={`Brief: ${now.name}`} /><span className="flex-1" />
        <button type="button" onClick={() => {refresh(v=>v+1); void load();}} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white"><RefreshCw className="h-3.5 w-3.5" />Refresh</button></div>
      {!['auto','surprise','screener'].includes(tool) && data && <p className="text-xs text-slate-400">Snapshot {stamp(data.generatedAt)} · Scheduled every two hours · Individual releases have their own dates.{error && <b role="status" className="text-amber-300"> Refresh failed. Showing saved data.</b>}</p>}
      <Refresh.Provider value={revision}>
      {tool === 'auto' ? <AutoTools revision={revision} /> : tool === 'surprise' ? <Surprise /> : tool === 'screener' ? <Companies /> : !data && !error ? <Missing what="This page" /> : tool === 'hours' ? <Hours part={p?.hours ?? none} /> : tool === 'pulse' ? <Pulse part={p?.pulse ?? none} vix={p?.vix ?? none} /> : tool === 'auctions' ? <Auctions part={p?.auctions ?? none} /> : tool === 'ratios' ? <Ratios part={p?.ratios ?? none} /> : <Earnings part={p?.earnings ?? none} />}
      </Refresh.Provider>
    </div>
  );
}
