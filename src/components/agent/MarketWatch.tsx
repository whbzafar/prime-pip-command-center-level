import React, { useEffect, useRef, useState } from 'react';
import { agentApi } from '../../utils/agentCloud';

/**
 * Prime Agent · Live Market Watch.
 * Reads REAL XAUUSD candles, checks every taught rule on each newly closed candle, shows exactly which
 * conditions are met with the real values, and SPEAKS when a setup is ready (or one step away).
 * It never places trades: it alerts, explains and gives the plan the rule defines.
 */
interface Check { type: string; ok: boolean; text: string }
interface Scan { name: string; direction: 'long' | 'short'; met: number; total: number; ready: boolean; barTime: number; checks: Check[]; plan: { entry: number; stop: number; target: number; riskPts: number } | null; history: { trades: number; winRate: number | null; avgR: number | null } | null }
interface Result { price: number; priceTime: number; closedBarTime: number; stale: boolean; scans: Scan[]; problems: string[] }
interface Props { rules: any[] }

const TFS = [{ id: 'm15', label: '15 min' }, { id: 'h1', label: '1 hour' }, { id: 'h4', label: '4 hour' }];
const LANG_KEY = 'primepip_agent_lang';
const lang = () => { try { return localStorage.getItem(LANG_KEY) || 'en-US'; } catch { return 'en-US'; } };
const fx = (n: number) => n.toFixed(2);

/** Alert sentence in the agent's language (Urdu, Hindi, English; English for the rest). */
export function alertText(s: Scan, kind: 'ready' | 'near', tf: string, L = lang().split('-')[0]): string {
  const p = s.plan; const buy = s.direction === 'long';
  if (L === 'ur') {
    if (kind === 'near') return `توجہ دیں۔ ${s.name} سیٹ اپ تقریباً تیار ہے، ${s.total} میں سے ${s.met} شرائط پوری ہیں۔ ابھی انٹری نہیں۔`;
    return `الرٹ! سونے پر ${s.name} سیٹ اپ ${tf} کینڈل پر بن گیا ہے۔ ${buy ? 'خرید' : 'فروخت'} کا موقع۔${p ? ` انٹری تقریباً ${fx(p.entry)}، اسٹاپ ${fx(p.stop)}، ٹارگٹ ${fx(p.target)}۔` : ''} پہلے خود چارٹ چیک کریں۔`;
  }
  if (L === 'hi') {
    if (kind === 'near') return `ध्यान दें। ${s.name} सेटअप लगभग तैयार है, ${s.total} में से ${s.met} शर्तें पूरी हैं।`;
    return `अलर्ट! गोल्ड पर ${s.name} सेटअप ${tf} कैंडल पर बन गया है। ${buy ? 'बाय' : 'सेल'}।${p ? ` एंट्री ${fx(p.entry)}, स्टॉप ${fx(p.stop)}, टारगेट ${fx(p.target)}।` : ''}`;
  }
  if (kind === 'near') return `Heads up. ${s.name} is almost ready on gold: ${s.met} of ${s.total} conditions met. No entry yet.`;
  return `Alert! ${s.name} just triggered on the ${tf} gold chart. ${buy ? 'Buy' : 'Sell'} setup.${p ? ` Entry around ${fx(p.entry)}, stop ${fx(p.stop)}, target ${fx(p.target)}.` : ''} Check the chart before you act.`;
}

export const MarketWatch: React.FC<Props> = ({ rules }) => {
  const [tf, setTf] = useState('h1');
  const [on, setOn] = useState(false);
  const [near, setNear] = useState(true);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ at: number; text: string; kind: 'ready' | 'near' | 'info' }[]>([]);
  const [committee, setCommittee] = useState<Record<string, any>>({});
  const alerted = useRef<Set<string>>(new Set());
  const audio = useRef<HTMLAudioElement | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const first = useRef(true);
  const rulesRef = useRef(rules); rulesRef.current = rules;
  const nearRef = useRef(near); nearRef.current = near;
  const tfLabel = TFS.find((t) => t.id === tf)!.label;

  const say = (text: string) => {
    queue.current = queue.current.then(async () => {
      try {
        const r = await fetch('/api/agent/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: lang() }) });
        if (!r.ok) throw new Error('tts');
        const url = URL.createObjectURL(await r.blob()); const a = audio.current || new Audio(); audio.current = a; a.src = url;
        await new Promise<void>((ok) => { a.onended = () => ok(); a.onerror = () => ok(); a.play().catch(() => ok()); });
        URL.revokeObjectURL(url);
      } catch {
        await new Promise<void>((ok) => { const s = window.speechSynthesis; if (!s) return ok(); const u = new SpeechSynthesisUtterance(text); u.lang = lang(); u.onend = () => ok(); u.onerror = () => ok(); s.speak(u); });
      }
    });
  };
  const notify = (title: string, body: string) => { try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body }); } catch { /* */ } };

  const scan = async (manual = false) => {
    const rs = rulesRef.current;
    if (!rs.length) { setErr('No complete rule to watch yet. Teach a setup to the agent (or finish one in the Rule lab and save it) first.'); return; }
    setBusy(true); setErr('');
    try {
      const h = await fetch(`/api/history/candles?src=duka&id=xauusd&tf=${tf}&count=600&arch=XAUUSD&alt=GC%3DF`).then((r) => r.json());
      if (!h?.ok || !Array.isArray(h.candles) || h.candles.length < 60) throw new Error(h?.error || 'Could not load live gold candles. Retrying on the next cycle.');
      const j = await fetch('/api/agent/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tf, candles: h.candles, rules: rs }) }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error || 'Scan failed.');
      setRes(j);
      for (const s of j.scans as Scan[]) {
        const key = `${s.name}|${tf}|${s.barTime}`;
        // On start, do not shout about a candle that closed before you started watching.
        if (first.current && !manual) { alerted.current.add(`${key}|ready`); alerted.current.add(`${key}|near`); continue; }
        if (j.stale) continue;
        if (s.ready && !alerted.current.has(`${key}|ready`)) {
          alerted.current.add(`${key}|ready`); const t = alertText(s, 'ready', tfLabel);
          setLog((x) => [{ at: Date.now(), text: t, kind: 'ready' as const }, ...x].slice(0, 30)); say(t); notify('Prime Agent: setup ready', t);
        } else if (nearRef.current && !s.ready && s.total >= 2 && s.met === s.total - 1 && !alerted.current.has(`${key}|near`)) {
          alerted.current.add(`${key}|near`); const t = alertText(s, 'near', tfLabel);
          setLog((x) => [{ at: Date.now(), text: t, kind: 'near' as const }, ...x].slice(0, 30)); say(t);
        }
      }
      first.current = false;
    } catch (e: any) { setErr(e?.message || 'Scan failed.'); }
    setBusy(false);
  };

  useEffect(() => {
    if (!on) return;
    first.current = true; void scan();
    const id = setInterval(() => void scan(), 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, tf]);

  useEffect(() => { const h = () => setOn(true); window.addEventListener('ppfx-agent-watch', h); return () => window.removeEventListener('ppfx-agent-watch', h); }, []);
  const toggle = () => {
    if (!on) {
      try { if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission(); } catch { /* */ }
      setLog((x) => [{ at: Date.now(), text: `Watching ${rules.length} rule${rules.length === 1 ? '' : 's'} on the ${tfLabel} XAUUSD chart. Checks every minute; alerts are spoken.`, kind: 'info' as const }, ...x]);
      say(lang().startsWith('ur') ? `ٹھیک ہے، میں ${rules.length} سیٹ اپ کے لیے سونے کا چارٹ دیکھ رہا ہوں۔ سیٹ اپ بنتے ہی بتاؤں گا۔` : `Okay. I am watching the gold chart for ${rules.length} setup${rules.length === 1 ? '' : 's'}. I will tell you the moment one is ready.`);
    }
    setOn(!on);
  };
  const readNow = () => {
    if (!res) return;
    const ur = lang().startsWith('ur');
    const parts = res.scans.map((s) => (s.ready ? (ur ? `${s.name} تیار ہے۔` : `${s.name} is ready.`) : ur ? `${s.name}: ${s.total} میں سے ${s.met} شرائط پوری۔` : `${s.name}: ${s.met} of ${s.total} conditions met.`));
    say((ur ? `سونا ابھی ${fx(res.price)} پر ہے۔ ` : `Gold is at ${fx(res.price)}. `) + parts.join(' '));
  };

  const askCommittee = async (s: Scan) => {
    setCommittee((c) => ({ ...c, [s.name]: { busy: true } }));
    try {
      const L = lang(); const j = await agentApi('/committee', { setup: s, price: res?.price, lang: L.startsWith('ur') ? 'Urdu' : L.startsWith('hi') ? 'Hindi' : 'English' });
      setCommittee((c) => ({ ...c, [s.name]: j })); if (j.speech) say(j.speech);
    } catch (e: any) { setCommittee((c) => ({ ...c, [s.name]: { error: e.message } })); }
  };
  const card = 'rounded-2xl border border-white/10 bg-white/[0.03] p-4';
  return (
    <div className={card} data-testid="market-watch">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">📡 Live Market Watch <span className="ml-1 text-xs font-normal text-slate-400">XAUUSD · real candles · spoken alerts · {rules.length} rule{rules.length === 1 ? '' : 's'}</span></h2>
        <select value={tf} onChange={(e) => setTf(e.target.value)} className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-sm">{TFS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        <label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} />Warn 1 step before</label>
        <button onClick={() => void scan(true)} disabled={busy} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm disabled:opacity-40">{busy ? 'Reading…' : 'Scan now'}</button>
        <button onClick={readNow} disabled={!res} className="rounded-xl border border-cyan-400/40 px-3 py-1.5 text-sm text-cyan-200 disabled:opacity-40">🔊 Read market</button>
        <button data-testid="watch-toggle" onClick={toggle} className={`rounded-xl px-4 py-1.5 text-sm font-bold ${on ? 'bg-rose-500 text-white' : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-black'}`}>{on ? '■ Stop watching' : '▶ Start watching'}</button>
      </div>

      {res && (
        <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="rounded-lg bg-black/30 px-3 py-1.5">Gold <b className="text-lg text-amber-200">{fx(res.price)}</b></span>
          <span className="text-xs text-slate-400">last closed {tfLabel} candle: {new Date(res.closedBarTime).toLocaleString()}</span>
          {on && <span className="text-xs font-bold text-emerald-300">● watching live</span>}
          {res.stale && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">Market closed or feed delayed: no alerts until fresh candles arrive.</span>}
        </div>
      )}
      {err && <p className="mb-2 text-sm text-rose-300">{err}</p>}
      {res?.problems?.map((p, i) => <p key={i} className="mb-1 text-xs text-amber-200">Not watched: {p}</p>)}

      <div className="grid gap-3 md:grid-cols-2">
        {res?.scans.map((s) => (
          <div key={s.name} className={`rounded-xl border p-3 ${s.ready ? 'border-emerald-400/70 bg-emerald-500/10' : s.met === s.total - 1 ? 'border-amber-400/50 bg-amber-500/5' : 'border-white/10 bg-black/20'}`}>
            <div className="flex items-center justify-between gap-2">
              <b>{s.name} <span className={`text-xs ${s.direction === 'long' ? 'text-emerald-300' : 'text-rose-300'}`}>{s.direction === 'long' ? 'BUY' : 'SELL'}</span></b>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.ready ? 'bg-emerald-400 text-black' : 'bg-white/10 text-slate-300'}`}>{s.ready ? 'SETUP READY' : `${s.met}/${s.total}`}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded bg-white/10"><div className={`h-full ${s.ready ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${(s.met / Math.max(1, s.total)) * 100}%` }} /></div>
            <ul className="mt-2 space-y-1 text-[12.5px]">{s.checks.map((c, i) => <li key={i} className={c.ok ? 'text-emerald-200' : 'text-slate-400'}>{c.ok ? '✓' : '✗'} {c.text}</li>)}</ul>
            {s.plan && <p className="mt-2 text-xs text-slate-300">Plan if it triggers: entry ≈ <b>{fx(s.plan.entry)}</b> · stop <b>{fx(s.plan.stop)}</b> · target <b>{fx(s.plan.target)}</b> ({fx(s.plan.riskPts)} pts risk)</p>}
            <button onClick={() => askCommittee(s)} disabled={committee[s.name]?.busy} className="mt-2 rounded-lg border border-violet-400/40 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-100 disabled:opacity-50">{committee[s.name]?.busy ? 'Committee is meeting…' : '🏛 Ask the committee (bull · bear · risk)'}</button>
            {committee[s.name]?.error && <p className="mt-1 text-xs text-rose-300">{committee[s.name].error}</p>}
            {committee[s.name]?.verdict && (
              <div className="mt-2 space-y-1 rounded-lg border border-violet-400/30 bg-black/30 p-2 text-[12px]" dir="auto">
                <div className={`font-bold ${committee[s.name].verdict === 'take' ? 'text-emerald-300' : committee[s.name].verdict === 'skip' ? 'text-rose-300' : 'text-amber-200'}`}>Verdict: {String(committee[s.name].verdict).toUpperCase()} — {committee[s.name].reason}</div>
                <div><b className="text-emerald-300">Bull:</b> {committee[s.name].bull}</div>
                <div><b className="text-rose-300">Bear:</b> {committee[s.name].bear}</div>
                <div><b className="text-cyan-300">Risk:</b> {committee[s.name].risk}</div>
                <div className="text-[10.5px] text-slate-500">Education only. The committee never places trades.</div>
              </div>
            )}
            {s.history && <p className="mt-1 text-xs text-slate-500">On these {tfLabel} candles this rule had {s.history.trades} past trades{s.history.winRate !== null ? `, ${s.history.winRate}% wins, avg ${s.history.avgR}R` : ''}. Past results do not promise future ones.</p>}
          </div>
        ))}
      </div>
      {!res && !err && <p className="text-sm text-slate-500">Press <b>Start watching</b>. The agent reads real gold candles every minute, checks each rule you taught on every closed candle, and speaks when a setup is ready. It never places trades.</p>}

      {log.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-2.5">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-widest text-slate-400">Alerts</div>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-[12.5px]">{log.map((l, i) => <li key={i} dir="auto" className={l.kind === 'ready' ? 'text-emerald-200' : l.kind === 'near' ? 'text-amber-200' : 'text-slate-400'}><span className="text-slate-500">{new Date(l.at).toLocaleTimeString()}</span> {l.text}</li>)}</ul>
        </div>
      )}
    </div>
  );
};
export default MarketWatch;
