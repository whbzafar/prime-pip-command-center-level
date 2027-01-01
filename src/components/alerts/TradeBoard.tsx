/**
 * TRADE (inside Announcements): every fundamental key-level setup in one place, in four logical views.
 *   Upcoming     — setups being tracked: price has not reached the zone yet (closest first)
 *   Ready        — price has reached the Level 1 / Level 2 zone (ready for execution) — newest first
 *   Deactivated  — setups that were cancelled / invalidated, and trades that closed
 *   Log          — everything, newest first
 * One switch mutes / unmutes every trade-setup sound, voice, notification and background push.
 */
import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BellOff, BellRing, Clock, Crosshair, XCircle } from 'lucide-react';
import { refreshLevelAlerts, useLevelAlerts, getLevelSettings, setLevelSettings, fmtPrice, levelTime, type PairScan, type LevelEvent, type LevelAlert } from '../../services/sbtSetups';
import { LevelAlertsPanel } from '../sbt/LevelAlerts';

type Sub = 'UPCOMING' | 'READY' | 'DEACTIVATED' | 'LOCKED' | 'LOG';
const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
const KIND: Record<string, { label: string; cls: string }> = {
  APPROACHING: { label: 'APPROACHING', cls: 'bg-cyan-400 text-cyan-950' }, TOUCHED: { label: 'TOUCHED', cls: 'bg-amber-400 text-amber-950' },
  ACTIVATED: { label: 'CONFIRMED', cls: 'bg-emerald-400 text-emerald-950' }, READY: { label: 'MODEL READY', cls: 'bg-cyan-400 text-cyan-950' },
  DEACTIVATED: { label: 'DEACTIVATED', cls: 'bg-slate-500 text-white' }, TRADE_CLOSED: { label: 'CLOSED', cls: 'bg-slate-600 text-slate-100' },
  MARKET_OPEN: { label: 'MARKET', cls: 'bg-emerald-500 text-emerald-950' }, MARKET_CLOSED: { label: 'MARKET', cls: 'bg-slate-700 text-slate-200' },
};

const EventRow: React.FC<{ e: LevelEvent; onOpen: (s: string,tf?:'5'|'60') => void }> = ({ e, onOpen }) => {
  const k = KIND[e.kind] || { label: e.kind, cls: 'bg-slate-600 text-white' };
  const click = e.symbol && e.symbol !== 'FX';
  return (
    <button type="button" disabled={!click} onClick={() => click && onOpen(e.symbol,e.frame==='M5'?'5':'60')} className="w-full text-left rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 cursor-pointer disabled:cursor-default hover:border-slate-600">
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

const UpcomingRow: React.FC<{ p: PairScan; onOpen: (s: string,tf?:'5'|'60') => void }> = ({ p, onOpen }) => {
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

export const TradeBoard: React.FC<{ onOpen: (s: string,tf?:'5'|'60') => void }> = ({ onOpen }) => {
  const st = useLevelAlerts();
  React.useEffect(()=>{void refreshLevelAlerts()},[]);
  const [sub, setSub] = useState<Sub>('UPCOMING');
  const muted = !getLevelSettings().sound;
  const upcoming = useMemo(() => st.pairs.filter((p) => p.state === 'ok' && p.watching && !p.hit && (p.level1 || p.level2) && !p.inTrade).sort((a, b) => {
    const d = (p: PairScan) => { const zs = [p.level1, p.level2].filter(Boolean) as Array<{ top: number; bottom: number }>; if (p.lastClose == null || !zs.length) return 1e9; return Math.min(...zs.map((z) => (p.lastClose! >= z.bottom && p.lastClose! <= z.top ? 0 : Math.min(Math.abs(p.lastClose! - z.top), Math.abs(p.lastClose! - z.bottom))))) / (p.pip || 1); };
    return d(a) - d(b);
  }), [st.pairs]);
  // The published hourly feed carries confirmed activations as events; a subsequent scan can
  // already clear `pair.hit`, so derive Ready from the event-backed alert list as well.
  const ready = useMemo(() => {
    const active = new Map(st.pairs.map(pair => [pair.symbol, pair]));
    const closed = st.events.filter(e => e.kind === 'DEACTIVATED' || e.kind === 'TRADE_CLOSED');
    const confirmed = new Map(st.alerts.filter(alert => {
      if(alert.frame==='M5')return Date.now()-alert.time<300000
      const pair = active.get(alert.symbol);
      return pair?.state === 'ok' && pair.side === alert.side &&
        (pair.inTrade || alert.time === (pair.lastCandle ?? 0) + 3_600_000) &&
        !closed.some(e => e.symbol === alert.symbol && (!e.level || e.level === alert.level) && e.time > alert.time);
    }).map(alert => [alert.id, alert]));
    for (const pair of st.pairs) {
      const hit = pair.hit;
      if (!hit) continue;
      const id = `${pair.symbol}-ACT-${hit.time}-${hit.level}`;
      if (!confirmed.has(id)) confirmed.set(id, {
        ...hit, id, symbol: pair.symbol, display: pair.display, side: pair.side, score: pair.score, time: hit.time + 3_600_000,
      });
    }
    return [...confirmed.values()].sort((a, b) => b.time - a.time);
  }, [st.alerts, st.pairs, st.events]);
  const events = useMemo(() => [...st.events].sort((a, b) => b.time - a.time), [st.events]);
  const deact = events.filter((e) => e.kind === 'DEACTIVATED' || e.kind === 'TRADE_CLOSED');
  const locked = st.pairs.filter(p => p.state !== 'ok' || (!p.watching && !p.hit) || (p.inTrade && !p.hit));
  const upcomingEvents = events.filter(e => {
    if (!['APPROACHING', 'TOUCHED', 'READY'].includes(e.kind) || Date.now() - e.time >= 3_600_000) return false;
    if (e.kind === 'TOUCHED' && e.level === 2 && e.side === 0)
      return e.liveBar?.time === Math.floor(Date.now()/3600000)*3600000 &&
        st.pairs.some(p=>p.symbol===e.symbol && p.state==='ok');
    const pair = upcoming.find(p => p.symbol === e.symbol && p.side === e.side);
    const zone = e.level === 1 ? pair?.level1 : pair?.level2;
    return zone?.top === e.zoneTop && zone?.bottom === e.zoneBottom;
  });
  if (st.status === 'not_configured') return <LevelAlertsPanel dense onOpen={onOpen} />;
  const SUBS: [Sub, string, number][] = [['UPCOMING', 'Upcoming', upcoming.length + upcomingEvents.filter(e=>e.side===0).length], ['READY', 'Ready', ready.length], ['DEACTIVATED', 'Deactivated', deact.length], ['LOCKED', 'Locked', locked.length], ['LOG', 'Log', events.length]];
  return (
    <div className="space-y-2.5" data-testid="trade-board">
      <div className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${muted ? 'border-rose-500/40 bg-rose-500/[0.07]' : 'border-emerald-500/30 bg-emerald-500/[0.05]'}`}>
        <Crosshair className="w-4 h-4 text-amber-300 shrink-0" />
        <div className="min-w-0 text-[11px] text-slate-300"><b className="text-slate-100">Trade setups</b> · H1 entries and M5 shifts at H4 zones{st.updatedAt ? ` · checked ${levelTime(st.updatedAt)} PKT` : ''}</div>
        <button type="button" data-testid="trade-mute" aria-pressed={muted} onClick={() => setLevelSettings({ sound: muted })} title={muted ? 'Unmute sound' : 'Mute sound'}
          className={`ml-auto shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-bold cursor-pointer ${muted ? 'border-rose-400/60 text-rose-100 bg-rose-500/15' : 'border-emerald-400/50 text-emerald-100 bg-emerald-500/10'}`}>
          {muted ? <><BellOff className="w-3 h-3" />Unmute sound</> : <><BellRing className="w-3 h-3" />Mute sound</>}
        </button>
      </div>
      <div className="flex gap-1 overflow-x-auto" role="tablist">
        {SUBS.map(([id, l, n]) => (
          <button key={id} type="button" role="tab" aria-selected={sub === id} data-testid={`trade-sub-${id}`} onClick={() => setSub(id)}
            className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${sub === id ? 'border-amber-400/60 bg-amber-500/20 text-amber-100' : 'border-slate-700 text-slate-400 hover:text-white'}`}>{l}{n ? ` · ${n}` : ''}</button>
        ))}
      </div>
      {st.marketOpen === false && <div className="text-[11px] text-slate-300 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1.5">Forex and metals are closed for the weekend — levels resume when the market opens.</div>}
      {(!st.pairs.some(p=>p.state==='ok') || st.status==='waiting') && <div className="rounded-xl border border-amber-400/30 p-3 text-xs text-amber-100">
        {st.status==='loading'||st.status==='idle'?'Checking H1 markets…':'Waiting for fresh H1 candles. Older setups are kept in the log.'}
        <button className="ml-2 underline" onClick={()=>void refreshLevelAlerts()}>Refresh</button>
        {!!events.length && <button className="ml-2 underline" onClick={()=>setSub('LOG')}>View last events ({events.length})</button>}
      </div>}
      {sub === 'UPCOMING' && (<>
        <div className="text-[10.5px] text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" />Active zones awaiting H1 confirmation.</div>
        {upcomingEvents.slice(0, 8).map(e => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {upcoming.map((p) => <UpcomingRow key={p.symbol} p={p} onOpen={onOpen} />)}
        {!upcoming.length && !upcomingEvents.length && st.pairs.some(p=>p.state==='ok') && <div className="text-[12px] text-slate-500 py-4 text-center">{st.status === 'ready' ? 'No upcoming setup right now.' : 'Checking the top pairs…'}</div>}
      </>)}
      {sub === 'READY' && (<>
        <div className="text-[10.5px] text-slate-500">Confirmed H1 or M5 setup. Entry is the confirmation close.</div>
        <LevelAlertsPanelHits onOpen={onOpen} ready={ready} />
        {!ready.length && <div className="text-[12px] text-slate-500 py-4 text-center">No confirmed setup is active right now.</div>}
      </>)}
      {sub === 'DEACTIVATED' && (<>
        <div className="text-[10.5px] text-slate-500 flex items-center gap-1"><XCircle className="w-3 h-3" />Setups that were cancelled or invalidated, and trades that have closed.</div>
        {deact.slice(0, 30).map((e) => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {!deact.length && <div className="text-[12px] text-slate-500 py-4 text-center">Nothing deactivated yet.</div>}
      </>)}
      {sub === 'LOCKED' && (<>
        {locked.map(p => <div key={p.symbol} className="rounded-xl border border-slate-800 p-2.5 text-[12px] text-slate-300">
          <strong className="mr-2 text-white">{p.display}</strong>
          {p.state !== 'ok' ? 'Waiting for valid H1 data' : p.inTrade ? 'Existing strategy trade is active' : 'Waiting for a level aligned with fundamentals'}
        </div>)}
        {!locked.length && <div className="py-4 text-center text-xs text-slate-500">No locked markets.</div>}
      </>)}
      {sub === 'LOG' && (<>
        {events.slice(0, 40).map((e) => <EventRow key={e.id} e={e} onOpen={onOpen} />)}
        {!events.length && <div className="text-[12px] text-slate-500 py-4 text-center">No events yet.</div>}
      </>)}
    </div>
  );
};

/** Compact cards for pairs whose level was reached on the last closed H1 candle. */
const LevelAlertsPanelHits: React.FC<{ ready: LevelAlert[]; onOpen: (s: string,tf?:'5'|'60') => void }> = ({ ready, onOpen }) => (
  <>{ready.map((h) => {
    const up = h.side > 0;
    return (
      <button key={h.id} type="button" data-testid="trade-ready" onClick={() => onOpen(h.symbol,h.frame==='M5'?'5':'60')} className={`w-full text-left rounded-xl border-2 p-2.5 cursor-pointer ${up ? 'border-emerald-400/60 bg-emerald-950/60' : 'border-rose-400/60 bg-rose-950/60'}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-2 py-0.5 rounded-md text-[12px] font-black ${up ? 'bg-emerald-400 text-emerald-950' : 'bg-rose-400 text-rose-950'}`}>{up ? 'BUY' : 'SELL'}</span>
          <span className="text-[15px] font-extrabold text-white">{h.display}</span>
          <span className="text-[11px] font-bold text-amber-200">Level {h.level} reached</span>
          <span className="ml-auto text-[10px] text-slate-400">{ago(h.time)}</span>
        </div>
        <div className="mt-1 text-[11px] text-slate-200">{h.frame||'H1'} entry {h.digits?h.price.toFixed(h.digits):fmtPrice(h.price)} · zone {fmtPrice(h.zoneBottom)} – {fmtPrice(h.zoneTop)}{h.models.length ? ` · ${h.models.join(' + ')}` : ''}</div>
        {h.contextLabel&&<div className="text-xs text-slate-300">{h.contextLabel}{h.breakeven?' | BE at '+h.breakeven.toFixed(h.digits):''}</div>}
        {Number.isFinite(h.stop) && Number.isFinite(h.target) && <div className="text-[11px] font-semibold text-white">SL {h.digits?h.stop!.toFixed(h.digits):fmtPrice(h.stop as number)} · TP {h.digits?h.target!.toFixed(h.digits):fmtPrice(h.target as number)} | 1:2</div>}
      </button>
    );
  })}</>
);
