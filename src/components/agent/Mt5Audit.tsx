import React, { useMemo, useState } from 'react';
import { decodeReport, parseMt5Html, type Mt5Trade } from '../../utils/mt5Report';
import { agentApi } from '../../utils/agentCloud';
import { speak, stopSpeaking, savedLang, langName } from '../../utils/agentVoice';

/**
 * MT5 trade audit: import the MT5 history report, replay every gold trade against a taught rule on the real candles
 * at entry time, and see exactly which conditions were missing on the losers. Then the coach explains it by voice.
 */
export const Mt5Audit: React.FC = () => {
  const [trades, setTrades] = useState<Mt5Trade[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [offset, setOffset] = useState(2);
  const [tf, setTf] = useState('h1');
  const [ruleName, setRuleName] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [audit, setAudit] = useState<any>(null);
  const [coach, setCoach] = useState<any>(null);
  const [fileText, setFileText] = useState('');
  const rules = useMemo<any[]>(() => { try { return JSON.parse(localStorage.getItem('primepip_agent_lessons_v1') || '[]').map((l: any) => l.rule).filter((r: any) => r?.name); } catch { return []; } }, [busy]);

  const load = (html: string, off: number) => {
    const all = parseMt5Html(html, off);
    const gold = all.filter((t) => /XAU|GOLD/i.test(t.symbol));
    setTrades(gold); setSkipped(all.length - gold.length); setAudit(null); setCoach(null);
    if (!all.length) setErr('No closed positions found. In MT5: History tab → right-click → Report → HTML (Open XML is not supported), then upload that file.');
    else setErr('');
  };
  const onFile = async (f: File) => { const txt = decodeReport(await f.arrayBuffer()); setFileText(txt); load(txt, offset); };

  const run = async () => {
    const rule = rules.find((r) => r.name === ruleName) || rules[0];
    if (!rule) { setErr('Save a rule first (teach the agent, or build one in the Rule lab).'); return; }
    setBusy('Loading real gold candles…'); setErr('');
    try {
      const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=5000&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
      if (!h?.ok) throw new Error('Could not load gold history right now.');
      setBusy('Replaying your trades against the rule…');
      const j = await agentApi('/audit', { rule, tf, candles: h.candles, trades });
      setAudit({ ...j, ruleName: rule.name });
    } catch (e: any) { setErr(e.message); }
    setBusy('');
  };
  const explain = async () => {
    if (!audit) return;
    setBusy('The coach is reviewing…'); setErr('');
    try {
      const jt = audit.rows.filter((r: any) => r.covered).map((r: any) => ({ date: new Date(r.openTime).toISOString().slice(0, 10), time: new Date(r.openTime).toISOString().slice(11, 16), direction: r.direction === 'long' ? 'BUY' : 'SELL', result: r.profit > 0 ? 'WIN' : r.profit < 0 ? 'LOSS' : 'BREAKEVEN', rMultiple: r.r ?? (r.profit > 0 ? 1 : -1), profitLoss: r.profit, strategy: audit.ruleName, violatedRules: r.followed ? [] : r.failed.slice(0, 4), notes: `rule conditions met ${r.met}/${r.total}` }));
      const lang = savedLang();
      const j = await agentApi('/coach', { trades: jt, lang: langName(lang) });
      setCoach(j); if (j.speech) void speak(j.speech, lang);
    } catch (e: any) { setErr(e.message); }
    setBusy('');
  };

  const S = audit?.summary;
  const Box = ({ t, g, tone }: { t: string; g: any; tone: string }) => <div className={`rounded-xl border p-3 ${tone}`}><div className="text-xs font-bold uppercase tracking-widest">{t}</div><div className="mt-1 text-sm">{g.trades} trades · {g.winRate ?? '—'}% wins · {g.profit >= 0 ? '+' : ''}{g.profit} profit{g.avgR !== null ? ` · avg ${g.avgR}R` : ''}</div></div>;
  return (
    <div data-testid="mt5-audit">
      <p className="mb-3 text-sm text-slate-400">Import your MT5 history (History tab → right-click → <b>Report</b> → <b>HTML</b>). Every gold trade is replayed against your rule on the real candles at entry time: did you follow it, and what was missing on the losers?</p>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <label className="cursor-pointer rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 text-amber-100">📥 Upload MT5 report<input type="file" accept=".html,.htm" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }} /></label>
        <label className="flex items-center gap-1 text-xs text-slate-400">broker time = UTC+<input type="number" min={-12} max={14} value={offset} onChange={(e) => { const v = +e.target.value; setOffset(v); if (fileText) load(fileText, v); }} className="w-14 rounded border border-white/15 bg-slate-900 px-1 py-0.5" /></label>
        <select value={ruleName} onChange={(e) => setRuleName(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1">{rules.length ? rules.map((r) => <option key={r.name} value={r.name}>{r.name}</option>) : <option>no saved rules yet</option>}</select>
        <select value={tf} onChange={(e) => setTf(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1"><option value="m15">rule timeframe 15m</option><option value="h1">rule timeframe 1h</option><option value="h4">rule timeframe 4h</option></select>
        <button disabled={!trades.length || !!busy} onClick={run} className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1.5 font-bold text-black disabled:opacity-40">🔍 Audit {trades.length || ''} trades</button>
        {audit && <button disabled={!!busy} onClick={explain} className="rounded-xl border border-cyan-400/40 px-3 py-1.5 text-cyan-200 disabled:opacity-40">🎙 Coach, explain by voice</button>}
        <button onClick={stopSpeaking} className="text-xs text-slate-500 underline">stop voice</button>
      </div>
      {trades.length > 0 && !audit && <p className="text-sm text-slate-300">Loaded {trades.length} gold trades{skipped ? ` (${skipped} non-gold skipped)` : ''}, {new Date(trades[trades.length - 1].openTime).toLocaleDateString()} → {new Date(trades[0].openTime).toLocaleDateString()}.</p>}
      {busy && <p className="text-sm text-amber-200">◌ {busy}</p>}
      {err && <p className="text-sm text-rose-300">{err}</p>}
      {S && (
        <div className="space-y-3">
          <div className="grid gap-2 md:grid-cols-3">
            <Box t="All audited trades" g={S.all} tone="border-white/10" />
            <Box t={`Followed "${audit.ruleName}"`} g={S.followed} tone="border-emerald-400/40 bg-emerald-500/10 text-emerald-100" />
            <Box t="Did NOT follow the rule" g={S.broke} tone="border-rose-400/40 bg-rose-500/10 text-rose-100" />
          </div>
          {S.notCovered > 0 && <p className="text-xs text-slate-500">{S.notCovered} trades are older than the loaded candle history and were not audited (try the 4h timeframe for older trades).</p>}
          {S.lossReasons.length > 0 && <div className="rounded-xl border border-rose-400/30 p-3 text-sm"><b>Why the losing trades broke the rule</b><ul className="mt-1 list-disc pl-5 text-slate-300">{S.lossReasons.map((x: any) => <li key={x.reason}>{x.reason} — <b>{x.count}×</b></li>)}</ul></div>}
          {coach && <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/5 p-3 text-sm" dir="auto"><b>{coach.headline}</b><p className="mt-1 text-slate-200">{coach.speech}</p>{coach.nextRule && <p className="mt-2 text-emerald-300"><b>Next 10 trades:</b> {coach.nextRule}</p>}</div>}
          <div className="max-h-80 overflow-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[640px] text-left text-[12px]"><thead className="sticky top-0 bg-slate-900 text-slate-400"><tr><th className="p-2">Opened (UTC)</th><th>Side</th><th>Entry</th><th>Profit</th><th>R</th><th>Rule</th><th>What was missing</th></tr></thead>
              <tbody>{audit.rows.map((r: any, i: number) => (
                <tr key={i} className="border-t border-white/5 align-top"><td className="p-2 text-slate-400">{new Date(r.openTime).toISOString().slice(0, 16).replace('T', ' ')}</td><td>{r.direction === 'long' ? 'BUY' : 'SELL'}</td><td>{r.entry}</td><td className={r.profit > 0 ? 'text-emerald-300' : 'text-rose-300'}>{r.profit}</td><td>{r.r ?? '—'}</td>
                  <td>{!r.covered ? <span className="text-slate-500">no data</span> : r.followed ? <span className="text-emerald-300">✓ {r.met}/{r.total}</span> : <span className="text-rose-300">✗ {r.met}/{r.total}</span>}</td>
                  <td className="text-slate-400">{r.followed ? '' : r.failed.slice(0, 3).join(' · ')}</td></tr>))}</tbody></table>
          </div>
        </div>
      )}
    </div>
  );
};
export default Mt5Audit;
