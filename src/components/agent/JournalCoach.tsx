import React, { useState } from 'react';
import { getAllTrades } from '../../utils/db';
import { agentApi } from '../../utils/agentCloud';
import { speak, stopSpeaking, savedLang, langName } from '../../utils/agentVoice';

/**
 * Prime Coach: reviews YOUR logged trades. The numbers are computed exactly from the journal on the server;
 * the AI only explains them against the rules Wahab taught, then speaks the review.
 */
interface Finding { title: string; detail: string; severity: 'high' | 'medium' | 'good' }
interface Review { stats: any; headline: string; speech: string; findings: Finding[]; brokenRules: { rule: string; evidence: string }[]; nextRule: string; model?: string }

export const JournalCoach: React.FC<{ student?: boolean }> = ({ student = false }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rev, setRev] = useState<Review | null>(null);
  const [talking, setTalking] = useState(false);
  const [range, setRange] = useState(50);

  const run = async () => {
    setBusy(true); setErr(''); stopSpeaking();
    try {
      const all = await getAllTrades();
      const closed = all.filter((t: any) => t.status !== 'OPEN').sort((a: any, b: any) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).slice(0, range);
      if (closed.length < 3) throw new Error('Log at least 3 closed trades in your Trade Journal first, then ask for a review.');
      const lang = savedLang();
      const j: Review = await agentApi('/coach', { trades: closed, lang: langName(lang), student });
      setRev(j);
      if (j.speech) void speak(j.speech, lang, setTalking);
    } catch (e: any) { setErr(e?.message || 'The review failed.'); if (e?.data?.stats) setRev({ stats: e.data.stats, headline: '', speech: '', findings: [], brokenRules: [], nextRule: '' }); }
    setBusy(false);
  };

  const s = rev?.stats;
  const sev: Record<string, string> = { high: 'border-rose-400/50 bg-rose-500/10', medium: 'border-amber-400/40 bg-amber-500/5', good: 'border-emerald-400/40 bg-emerald-500/10' };
  const Stat = ({ k, v, tone = '' }: { k: string; v: React.ReactNode; tone?: string }) => <div className="rounded-xl bg-black/30 px-3 py-2"><div className="text-[10.5px] uppercase tracking-wider text-slate-500">{k}</div><div className={`text-lg font-bold ${tone}`}>{v}</div></div>;

  return (
    <div data-testid="journal-coach">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-slate-400">Reviews your logged trades by voice: which of {student ? "Wahab's" : 'your'} rules you broke, what it cost, your biggest leak and one rule for the next 10 trades.</p>
        <select value={range} onChange={(e) => setRange(+e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm"><option value={20}>Last 20 trades</option><option value={50}>Last 50 trades</option><option value={150}>Last 150 trades</option></select>
        {talking ? <button onClick={() => { stopSpeaking(); setTalking(false); }} className="rounded-xl border border-rose-400/50 px-3 py-1.5 text-sm text-rose-100">✋ Stop voice</button>
          : rev?.speech ? <button onClick={() => void speak(rev.speech, savedLang(), setTalking)} className="rounded-xl border border-cyan-400/40 px-3 py-1.5 text-sm text-cyan-200">🔊 Hear again</button> : null}
        <button data-testid="coach-run" onClick={run} disabled={busy} className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1.5 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Reviewing your trades…' : '🎯 Review my trades'}</button>
      </div>
      {err && <p className="mb-2 text-sm text-rose-300">{err}</p>}
      {s && s.trades > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat k="Trades" v={s.trades} />
          <Stat k="Win rate" v={s.winRate !== null ? `${s.winRate}%` : '—'} />
          <Stat k="Total R" v={s.totalR} tone={s.totalR >= 0 ? 'text-emerald-300' : 'text-rose-300'} />
          <Stat k="Rule breaks cost" v={`${s.ruleBreaks.totalR}R`} tone={s.ruleBreaks.totalR < 0 ? 'text-rose-300' : ''} />
          <Stat k="Clean trades R" v={`${s.ruleBreaks.cleanTotalR}R (${s.ruleBreaks.cleanTrades})`} tone="text-emerald-300" />
          <Stat k="Over 2% risk" v={s.overRisk} tone={s.overRisk ? 'text-rose-300' : ''} />
          <Stat k="Trades after a loss (same day)" v={`${s.afterLoss.trades} · ${s.afterLoss.losses} lost`} />
          <Stat k="Worst losing streak" v={s.worstLosingStreak} />
        </div>
      )}
      {rev?.headline && <h3 className="mb-2 text-base font-bold text-white" dir="auto">{rev.headline}</h3>}
      {rev?.speech && <p className="mb-3 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-slate-200" dir="auto">{rev.speech}</p>}
      {rev && rev.findings.length > 0 && <div className="mb-3 grid gap-2 md:grid-cols-2">{rev.findings.map((f, i) => <div key={i} className={`rounded-xl border p-3 ${sev[f.severity]}`} dir="auto"><b className="text-sm">{f.severity === 'good' ? '✅' : f.severity === 'high' ? '🔴' : '🟠'} {f.title}</b><p className="mt-1 text-[12.5px] text-slate-300">{f.detail}</p></div>)}</div>}
      {rev && rev.brokenRules.length > 0 && (
        <div className="mb-3 rounded-xl border border-rose-400/30 bg-rose-500/5 p-3" dir="auto"><div className="mb-1 text-xs font-bold uppercase tracking-widest text-rose-300">Rules you broke</div>
          <ul className="space-y-1 text-[12.5px]">{rev.brokenRules.map((b, i) => <li key={i}><b>{b.rule}</b> <span className="text-slate-400">— {b.evidence}</span></li>)}</ul></div>
      )}
      {rev?.nextRule && <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm" dir="auto"><b className="text-emerald-300">Your rule for the next 10 trades:</b> {rev.nextRule}</div>}
      {s && (s.bySession?.length > 0 || s.byEmotion?.length > 0) && (
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {[['By session', s.bySession], ['By emotion before entry', s.byEmotion], ['By setup', s.bySetup]].map(([t, g]: any) => g?.length ? (
            <div key={t} className="rounded-xl border border-white/10 bg-black/20 p-2.5 text-[12px]"><div className="mb-1 font-bold text-slate-300">{t}</div>
              {g.map((x: any) => <div key={x.key} className="flex justify-between gap-2"><span className="truncate text-slate-400">{x.key}</span><span className={x.totalR >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{x.trades} · {x.winRate}% · {x.totalR}R</span></div>)}</div>) : null)}
        </div>
      )}
      {!rev && !err && <p className="text-sm text-slate-500">Your trades are read from your journal on this device. Numbers are calculated exactly; the AI only explains them.</p>}
    </div>
  );
};
export default JournalCoach;
