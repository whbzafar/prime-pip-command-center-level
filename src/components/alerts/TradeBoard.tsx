/**
 * TRADE (inside Announcements): every fundamental key-level setup in one place, in four logical views.
 *   Upcoming     — setups being tracked: price has not reached the zone yet (closest first)
 *   Ready        — price has reached the Level 1 / Level 2 zone (ready for execution) — newest first
 *   Deactivated  — setups that were cancelled / invalidated, and trades that closed
 *   Log          — everything, newest first
 * One switch mutes / unmutes every trade-setup sound, voice, notification and background push.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BellOff, BellRing, Clock, Crosshair, MessageCircle, XCircle } from 'lucide-react';
import { useLevelAlerts, getLevelSettings, setLevelSettings, fmtPrice, levelTime, type PairScan, type LevelEvent } from '../../services/sbtSetups';
import { LevelAlertsPanel } from '../sbt/LevelAlerts';
import type { UserAccount } from '../../types';
import { getStoredToken, hasPaidAccess } from '../../utils/authClient';

type Sub = 'UPCOMING' | 'READY' | 'DEACTIVATED' | 'LOG';
const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
const KIND: Record<string, { label: string; cls: string }> = {
  ACTIVATED: { label: 'REACHED', cls: 'bg-amber-400 text-amber-950' }, READY: { label: 'READY', cls: 'bg-cyan-400 text-cyan-950' },
  DEACTIVATED: { label: 'DEACTIVATED', cls: 'bg-slate-500 text-white' }, TRADE_CLOSED: { label: 'CLOSED', cls: 'bg-slate-600 text-slate-100' },
  MARKET_OPEN: { label: 'MARKET', cls: 'bg-emerald-500 text-emerald-950' }, MARKET_CLOSED: { label: 'MARKET', cls: 'bg-slate-700 text-slate-200' },
};

const EventRow: React.FC<{ e: LevelEvent; onOpen: (s: string) => void }> = ({ e, onOpen }) => {
  const k = KIND[e.kind] || { label: e.kind, cls: 'bg-slate-600 text-white' };
  const click = e.symbol && e.symbol !== 'FX';
  return (
    <button type="button" disabled={!click} onClick={() => click && onOpen(e.symbol)} className="w-full text-left rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 cursor-pointer disabled:cursor-default hover:border-slate-600">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${k.cls}`}>{k.label}</span>
        {e.side !== 0 && <span className={`text-[10.5px] font-black ${e.side > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{e.side > 0 ? 'BUY' : 'SELL'}{e.level ? ` · L${e.level}` : ''}</span>}
        <span className="text-[13px] font-extrabold text-white">{e.display}</span>
        <span className="ml-auto text-[10px] text-slate-500">{levelTime(e.time)} PKT · {ago(e.time)}</span>
      </div>
      <div className="mt-1 text-[11.5px] text-slate-300">{e.text}</div>
    </button>
  );
};

const UpcomingRow: React.FC<{ p: PairScan; onOpen: (s: string) => void }> = ({ p, onOpen }) => {
  const up = p.side > 0;
  const zones = ([[1, p.level1], [2, p.level2]] as const).filter(([, z]) => z) as Array<[1 | 2, NonNullable<PairScan['level1']>]>;
  const px = p.lastClose;
  const dist = (z: { top: number; bottom: number }) => (px == null ? null : px >= z.bottom && px <= z.top ? 0 : Math.min(Math.abs(px - z.top), Math.abs(px - z.bottom)));
  return (
    <button type="button" onClick={() => onOpen(p.symbol)} data-testid="trade-upcoming" className={`w-full text-left rounded-xl border-l-4 border p-2.5 cursor-pointer ${up ? 'border-emerald-500/30 border-l-emerald-400 bg-emerald-500/[0.05]' : 'border-rose-500/30 border-l-rose-400 bg-rose-500/[0.05]'}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-black ${up ? 'bg-emerald-400 text-emerald-950' : 'bg-rose-400 text-rose-950'}`}>{up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}{up ? 'BUY' : 'SELL'}</span>
        <span className="text-[13.5px] font-extrabold text-white">{p.display}</span>
        <span className="text-[10.5px] text-slate-400">long-term {up ? 'bullish' : 'bearish'} · score {p.score > 0 ? '+' : ''}{Math.round(p.score)}</span>
        {px != null && <span className="ml-auto text-[10.5px] font-mono-code text-slate-300">now {fmtPrice(px)}</span>}
      </div>
      {zones.map(([n, z]) => {
        const d = dist(z); const pips = d != null && p.pip ? d / p.pip : null;
        return <div key={n} className="mt-1 text-[11px] text-slate-300"><b className="text-amber-200">Level {n}</b> zone {fmtPrice(z.bottom)} – {fmtPrice(z.top)}{pips != null ? <span className="text-slate-400"> · {pips < 0.05 ? 'price inside' : `${pips.toFixed(1)} pips away`}</span> : null}{z.modelReady ? <span className="text-cyan-300"> · models ready</span> : <span className="text-slate-500"> · models forming</span>}</div>;
      })}
    </button>
  );
};

interface WhatsAppAlertSettings { optIn: boolean; phone: string; providerConfigured: boolean; phoneNeedsInternationalFormat?: boolean }

const WhatsAppTradeAlertSettings: React.FC<{ user?: UserAccount | null }> = ({ user }) => {
  const [settings, setSettings] = useState<WhatsAppAlertSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const token = getStoredToken();
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const canManageAlerts = Boolean(user && user.role === 'CUSTOMER' && !user.isDeveloper && hasPaidAccess(user));

  useEffect(() => {
    if (!canManageAlerts) return;
    let active = true;
    fetch('/api/user/whatsapp-trade-alerts', { credentials: 'include', headers, cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || 'Could not load WhatsApp alert settings.');
        if (active) setSettings(body);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load WhatsApp alert settings.'); });
    return () => { active = false; };
  }, [canManageAlerts, user?.id]);

  const update = async () => {
    if (!settings) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/user/whatsapp-trade-alerts', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ optIn: !settings.optIn }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.ok) throw new Error(body.error || 'Could not update WhatsApp alert settings.');
      setSettings(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update WhatsApp alert settings.');
    } finally { setBusy(false); }
  };

  if (!canManageAlerts) return null;

  return (
    <section className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-2.5 space-y-2" aria-label="WhatsApp trade alerts">
      <div className="flex items-center gap-2">
        <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-slate-100">WhatsApp setup alerts</div>
          <div className="text-[10px] text-slate-400">Confirmed H1 activations include a chart image; deactivations are text-only.</div>
        </div>
        <button type="button" onClick={() => void update()} disabled={!settings || busy || (!settings.optIn && !settings.phone)}
          aria-pressed={settings?.optIn || false}
          className={`ml-auto shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-bold disabled:opacity-50 ${settings?.optIn ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100' : 'border-slate-600 bg-slate-900 text-slate-200'}`}>
          {busy ? 'Saving…' : settings?.optIn ? 'Turn off' : 'Enable'}
        </button>
      </div>
      {!settings && !error && <div className="text-[10px] text-slate-400">Loading saved WhatsApp alert settings…</div>}
      {settings?.phone && !settings.optIn && <div className="text-[10px] text-slate-400">Saved subscriber number: {settings.phone}</div>}
      {settings && !settings.phone && !settings.phoneNeedsInternationalFormat && <div className="text-[10px] text-amber-200">No valid WhatsApp number is saved to this account. Add it in your account location details, then return here to enable alerts.</div>}
      {settings?.optIn && <div className="text-[10px] text-emerald-200">Enabled for saved number {settings.phone} · disable anytime here.</div>}
      {settings && !settings.providerConfigured && <div className="text-[10px] text-amber-200">Delivery is not configured yet. Alerts will not be sent until the Prime team configures WhatsApp Business.</div>}
      {settings?.phoneNeedsInternationalFormat && <div className="text-[10px] text-amber-200">Update your number to international format to enable delivery.</div>}
      {error && <div role="alert" className="text-[10px] text-rose-300">{error}</div>}
      <div className="text-[9px] leading-relaxed text-slate-500">Alerts use the WhatsApp number already saved to your account. Choose Enable to opt in; signals are educational—not financial advice—and may change.</div>
    </section>
  );
};

export const TradeBoard: React.FC<{ onOpen: (s: string) => void; currentUser?: UserAccount | null }> = ({ onOpen, currentUser }) => {
  const st = useLevelAlerts();
  const [sub, setSub] = useState<Sub>('UPCOMING');
  const muted = getLevelSettings().muted;
  const upcoming = useMemo(() => st.pairs.filter((p) => p.state === 'ok' && !p.hit && (p.level1 || p.level2) && !p.inTrade).sort((a, b) => {
    const d = (p: PairScan) => { const zs = [p.level1, p.level2].filter(Boolean) as Array<{ top: number; bottom: number }>; if (p.lastClose == null || !zs.length) return 1e9; return Math.min(...zs.map((z) => (p.lastClose! >= z.bottom && p.lastClose! <= z.top ? 0 : Math.min(Math.abs(p.lastClose! - z.top), Math.abs(p.lastClose! - z.bottom))))) / (p.pip || 1); };
    return d(a) - d(b);
  }), [st.pairs]);
  const ready = useMemo(() => st.pairs.filter((p) => p.hit).sort((a, b) => b.hit!.time - a.hit!.time), [st.pairs]);
  const events = useMemo(() => [...st.events].sort((a, b) => b.time - a.time), [st.events]);
  const deact = events.filter((e) => e.kind === 'DEACTIVATED' || e.kind === 'TRADE_CLOSED');
  const readyEv = events.filter((e) => e.kind === 'READY' || e.kind === 'ACTIVATED');
  if (st.status === 'not_configured') return <LevelAlertsPanel dense onOpen={onOpen} />;
  const SUBS: [Sub, string, number][] = [['UPCOMING', 'Upcoming', upcoming.length], ['READY', 'Ready', ready.length], ['DEACTIVATED', 'Deactivated', deact.length], ['LOG', 'Log', events.length]];
  return (
    <div className="space-y-2.5" data-testid="trade-board">
      <WhatsAppTradeAlertSettings user={currentUser} />
      <div className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${muted ? 'border-rose-500/40 bg-rose-500/[0.07]' : 'border-emerald-500/30 bg-emerald-500/[0.05]'}`}>
        <Crosshair className="w-4 h-4 text-amber-300 shrink-0" />
        <div className="min-w-0 text-[11px] text-slate-300"><b className="text-slate-100">Trade setups</b> · long-term bullish pairs at their buy level, bearish pairs at their sell level (H1){st.updatedAt ? ` · checked ${levelTime(st.updatedAt)} PKT` : ''}</div>
        <button type="button" data-testid="trade-mute" onClick={() => setLevelSettings({ muted: !muted })} title={muted ? 'Trade alerts are muted — tap to turn them on' : 'Tap to mute all trade-setup alerts'}
          className={`ml-auto shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-bold cursor-pointer ${muted ? 'border-rose-400/60 text-rose-100 bg-rose-500/15' : 'border-emerald-400/50 text-emerald-100 bg-emerald-500/10'}`}>
          {muted ? <><BellOff className="w-3 h-3" />Muted</> : <><BellRing className="w-3 h-3" />Alerts on</>}
        </button>
      </div>
      <div className="flex gap-1 overflow-x-auto" role="tablist">
        {SUBS.map(([id, l, n]) => (
          <button key={id} type="button" role="tab" aria-selected={sub === id} data-testid={`trade-sub-${id}`} onClick={() => setSub(id)}
            className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${sub === id ? 'border-amber-400/60 bg-amber-500/20 text-amber-100' : 'border-slate-700 text-slate-400 hover:text-white'}`}>{l}{n ? ` · ${n}` : ''}</button>
        ))}
      </div>
      {st.marketOpen === false && <div className="text-[11px] text-slate-300 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1.5">Forex and metals are closed for the weekend — levels resume when the market opens.</div>}
      {sub === 'UPCOMING' && (<>
        <div className="text-[10.5px] text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3" />Being tracked now — price has not reached the zone yet. Closest first. You are alerted when price gets near and when it enters.</div>
        {upcoming.map((p) => <UpcomingRow key={p.symbol} p={p} onOpen={onOpen} />)}
        {!upcoming.length && <div className="text-[12px] text-slate-500 py-4 text-center">{st.status === 'ready' ? 'No upcoming setup right now.' : 'Checking the top pairs…'}</div>}
      </>)}
      {sub === 'READY' && (<>
        <div className="text-[10.5px] text-slate-500">Price has reached the Level 1 / Level 2 zone — ready for execution (entry on the next H1 open).</div>
        <LevelAlertsPanelHits onOpen={onOpen} ready={ready} />
        {readyEv.slice(0, 10).map((e) => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {!ready.length && !readyEv.length && <div className="text-[12px] text-slate-500 py-4 text-center">No setup is at its level right now. You will be alerted the moment one gets there.</div>}
      </>)}
      {sub === 'DEACTIVATED' && (<>
        <div className="text-[10.5px] text-slate-500 flex items-center gap-1"><XCircle className="w-3 h-3" />Setups that were cancelled or invalidated, and trades that have closed.</div>
        {deact.slice(0, 30).map((e) => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {!deact.length && <div className="text-[12px] text-slate-500 py-4 text-center">Nothing deactivated yet.</div>}
      </>)}
      {sub === 'LOG' && (<>
        {events.slice(0, 40).map((e) => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {!events.length && <div className="text-[12px] text-slate-500 py-4 text-center">No events yet.</div>}
      </>)}
    </div>
  );
};

/** Compact cards for pairs whose level was reached on the last closed H1 candle. */
const LevelAlertsPanelHits: React.FC<{ ready: PairScan[]; onOpen: (s: string) => void }> = ({ ready, onOpen }) => (
  <>{ready.map((p) => {
    const h = p.hit!; const up = p.side > 0;
    return (
      <button key={p.symbol} type="button" data-testid="trade-ready" onClick={() => onOpen(p.symbol)} className={`w-full text-left rounded-xl border-2 p-2.5 cursor-pointer ${up ? 'border-emerald-400/60 bg-emerald-950/60' : 'border-rose-400/60 bg-rose-950/60'}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-2 py-0.5 rounded-md text-[12px] font-black ${up ? 'bg-emerald-400 text-emerald-950' : 'bg-rose-400 text-rose-950'}`}>{up ? 'BUY' : 'SELL'}</span>
          <span className="text-[15px] font-extrabold text-white">{p.display}</span>
          <span className="text-[11px] font-bold text-amber-200">Level {h.level} reached</span>
          <span className="ml-auto text-[10px] text-slate-400">{ago(h.time + 3_600_000)}</span>
        </div>
        <div className="mt-1 text-[11px] text-slate-200">H1 close {fmtPrice(h.price)} · zone {fmtPrice(h.zoneBottom)} – {fmtPrice(h.zoneTop)}{h.models.length ? ` · ${h.models.join(' + ')}` : ''}</div>
        {Number.isFinite(h.stop) && Number.isFinite(h.target) && <div className="text-[11px] font-semibold text-white">Stop {fmtPrice(h.stop)} · take profit 1:2 {fmtPrice(h.target)}</div>}
      </button>
    );
  })}</>
);
