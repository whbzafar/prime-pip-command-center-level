import React, { useEffect, useMemo, useRef, useState } from 'react';

/** Indian stocks & indices: bullish / bearish %, the reasons with their impact, short + long term, share & download. */
export type Side = 'bull' | 'bear' | 'neutral';
export interface Factor { key: string; label: string; value: string; points: number; share: number; dir: Side; plain: string }
export interface Horizon { bullishPct: number; bearishPct: number; score: number; side: Side; coverage: number; factors: Factor[] }
export interface BiasItem { kind: 'index' | 'stock'; symbol: string; name: string; group: string; last: number | null; changePct: number | null; short: Horizon; long: Horizon; asOf: string }
export interface BiasPayload { ok: boolean; marketOpen: boolean; updatedAt: string; items: BiasItem[]; method: string }

export const SIDE_COL: Record<Side, string> = { bull: '#34d399', bear: '#fb3f5e', neutral: '#8aa4d6' };
export const SIDE_WORD: Record<Side, string> = { bull: 'Bullish', bear: 'Bearish', neutral: 'Neutral' };
export const OPEN_INDIA_EVENT = 'ppfx:india-open';
const KEY = 'ppfx:india-focus';

let cache: { at: number; data: BiasPayload } | null = null;
let inflight: Promise<BiasPayload | null> | null = null;
export function loadIndiaBias(force = false): Promise<BiasPayload | null> {
  if (!force && cache && Date.now() - cache.at < 30_000) return Promise.resolve(cache.data);
  if (inflight) return inflight;
  inflight = fetch('/api/india/bias').then((r) => r.json()).then((j) => { if (j?.ok) { cache = { at: Date.now(), data: j }; return j as BiasPayload; } return cache?.data ?? null; })
    .catch(() => cache?.data ?? null).finally(() => { inflight = null; });
  return inflight;
}
export function useIndiaBias(pollMs = 60_000) {
  const [data, setData] = useState<BiasPayload | null>(cache?.data ?? null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let off = false;
    const go = () => { if (document.visibilityState === 'hidden' && cache) return; loadIndiaBias(true).then((d) => { if (off) return; if (d) { setData(d); setErr(false); } else setErr(true); }); };
    go(); const t = setInterval(go, pollMs); return () => { off = true; clearInterval(t); };
  }, [pollMs]);
  return { data, err };
}

/** Ask the app to open the Indian Markets screen on one symbol. */
export function openIndiaSymbol(symbol: string) {
  try { sessionStorage.setItem(KEY, symbol); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab: 'FUNDAMENTAL_INDICATORS' } }));
  setTimeout(() => window.dispatchEvent(new CustomEvent(OPEN_INDIA_EVENT, { detail: { symbol } })), 250);
}
export const readIndiaFocus = (): string | null => { try { const v = sessionStorage.getItem(KEY); if (v) sessionStorage.removeItem(KEY); return v; } catch { return null; } };

const f1 = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));

export const BiasPill: React.FC<{ h: Horizon; small?: boolean }> = ({ h, small }) => {
  const pct = h.side === 'bear' ? h.bearishPct : h.bullishPct;
  return <span className={`inline-flex items-center gap-1 rounded-full border font-bold tabular-nums ${small ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'}`} style={{ color: SIDE_COL[h.side], borderColor: `${SIDE_COL[h.side]}66`, background: `${SIDE_COL[h.side]}14` }}>{h.side === 'bull' ? '▲' : h.side === 'bear' ? '▼' : '●'} {SIDE_WORD[h.side]} {pct}%</span>;
};

export function summaryText(i: BiasItem, term: 'short' | 'long'): string {
  const h = i[term]; const pct = h.side === 'bear' ? h.bearishPct : h.bullishPct;
  const top = h.factors.slice(0, 5).map((x) => `${x.dir === 'bull' ? '▲' : x.dir === 'bear' ? '▼' : '•'} ${x.label}: ${x.value} (${x.points > 0 ? '+' : ''}${x.points} pts)`).join('\n');
  return `${i.name} (${i.symbol}) — ${term === 'short' ? 'SHORT-TERM' : 'LONG-TERM'}: ${SIDE_WORD[h.side].toUpperCase()} ${pct}%\nBullish ${h.bullishPct}% · Bearish ${h.bearishPct}%\n${i.last !== null ? `Price ${f1(i.last)}${i.changePct !== null ? ` (${i.changePct > 0 ? '+' : ''}${f1(i.changePct)}% today)` : ''}\n` : ''}Why:\n${top}\n\nPrimePipFX Command Center · rule-based reading of real NSE/Yahoo data, not investment advice · ${new Date(i.asOf).toLocaleString()}`;
}

function drawCard(i: BiasItem, term: 'short' | 'long'): HTMLCanvasElement {
  const h = i[term]; const c = document.createElement('canvas'); c.width = 1080; c.height = 1080; const x = c.getContext('2d')!;
  x.fillStyle = '#050a14'; x.fillRect(0, 0, 1080, 1080);
  const g = x.createLinearGradient(0, 0, 1080, 0); g.addColorStop(0, '#d4af37'); g.addColorStop(1, SIDE_COL[h.side]); x.fillStyle = g; x.fillRect(0, 0, 1080, 10);
  x.fillStyle = '#94a3b8'; x.font = '600 28px sans-serif'; x.fillText('PRIMEPIPFX · INDIAN MARKETS', 60, 80);
  x.fillStyle = '#f1f5f9'; x.font = '700 60px sans-serif'; x.fillText(i.name.slice(0, 26), 60, 170);
  x.fillStyle = '#94a3b8'; x.font = '500 30px sans-serif'; x.fillText(`${i.symbol} · ${term === 'short' ? 'Short-term (days–weeks)' : 'Long-term (months–years)'}`, 60, 218);
  x.fillStyle = SIDE_COL[h.side]; x.font = '800 120px sans-serif'; x.fillText(`${SIDE_WORD[h.side]} ${h.side === 'bear' ? h.bearishPct : h.bullishPct}%`, 60, 360);
  x.fillStyle = '#1e293b'; x.fillRect(60, 400, 960, 26); x.fillStyle = SIDE_COL.bull; x.fillRect(60, 400, 960 * (h.bullishPct / 100), 26); x.fillStyle = SIDE_COL.bear; x.fillRect(60 + 960 * (h.bullishPct / 100), 400, 960 * (h.bearishPct / 100), 26);
  x.fillStyle = '#cbd5e1'; x.font = '600 28px sans-serif'; x.fillText(`Bullish ${h.bullishPct}%`, 60, 468); x.textAlign = 'right'; x.fillText(`Bearish ${h.bearishPct}%`, 1020, 468); x.textAlign = 'left';
  x.fillStyle = '#e2e8f0'; x.font = '700 32px sans-serif'; x.fillText('Why:', 60, 540);
  h.factors.slice(0, 6).forEach((fa, n) => { const y = 590 + n * 62; x.fillStyle = SIDE_COL[fa.dir]; x.font = '700 28px sans-serif'; x.fillText(`${fa.dir === 'bull' ? '▲' : fa.dir === 'bear' ? '▼' : '●'} ${fa.points > 0 ? '+' : ''}${fa.points}`, 60, y); x.fillStyle = '#e2e8f0'; x.font = '500 28px sans-serif'; x.fillText(`${fa.label}`.slice(0, 40), 200, y); x.fillStyle = '#94a3b8'; x.font = '400 22px sans-serif'; x.fillText(fa.value.slice(0, 60), 200, y + 26); });
  x.fillStyle = '#64748b'; x.font = '400 22px sans-serif'; x.fillText('Rule-based reading of real NSE / Yahoo / World Bank data · not investment advice', 60, 1010); x.fillText(new Date(i.asOf).toLocaleString(), 60, 1042);
  return c;
}

export const BiasDetail: React.FC<{ item: BiasItem; onClose?: () => void }> = ({ item, onClose }) => {
  const [term, setTerm] = useState<'short' | 'long'>('short'); const [msg, setMsg] = useState('');
  const h = item[term]; const maxP = Math.max(1, ...h.factors.map((x) => Math.abs(x.points)));
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  const dl = (name: string, blob: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const png = () => new Promise<Blob | null>((res) => drawCard(item, term).toBlob((b) => res(b), 'image/png'));
  const share = async () => {
    const text = summaryText(item, term);
    try {
      const b = await png(); const file = b ? new File([b], `${item.symbol}-${term}.png`, { type: 'image/png' }) : null;
      const nav: any = navigator;
      if (file && nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], text, title: `${item.name} bias` }); return; }
      if (nav.share) { await nav.share({ text, title: `${item.name} bias` }); return; }
    } catch (e: any) { if (e?.name === 'AbortError') return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  const copy = async () => { try { await navigator.clipboard.writeText(summaryText(item, term)); flash('Copied'); } catch { flash('Copy failed'); } };
  return (
    <div className="space-y-3" data-testid="india-bias-detail">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-lg font-bold text-white">{item.name} <span className="text-sm text-slate-400">({item.symbol})</span></h3>
          <p className="text-xs text-slate-400">{item.group}{item.last !== null ? ` · ${f1(item.last)}` : ''}{item.changePct !== null ? <span style={{ color: item.changePct >= 0 ? SIDE_COL.bull : SIDE_COL.bear }}> {item.changePct > 0 ? '+' : ''}{f1(item.changePct)}% today</span> : null}</p></div>
        {onClose && <button onClick={onClose} className="text-xs text-slate-400 hover:text-white cursor-pointer">Close ✕</button>}
      </div>
      <div className="inline-flex rounded-full border border-slate-600 overflow-hidden" role="group" aria-label="Time horizon">
        {(['short', 'long'] as const).map((k) => <button key={k} onClick={() => setTerm(k)} className={`px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer ${term === k ? 'bg-cyan-400/25 text-cyan-100' : 'text-slate-400 hover:text-white'}`}>{k === 'short' ? 'Short-term · days–weeks' : 'Long-term · months–years'}</button>)}
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><BiasPill h={h} /><span className="text-[11px] text-slate-400">Data coverage {h.coverage}% · score {h.score > 0 ? '+' : ''}{h.score}</span></div>
        <div className="mt-2 flex h-2.5 rounded-full overflow-hidden bg-slate-800"><div style={{ width: `${h.bullishPct}%`, background: SIDE_COL.bull }} /><div style={{ width: `${h.bearishPct}%`, background: SIDE_COL.bear }} /></div>
        <div className="mt-1 flex justify-between text-xs font-semibold tabular-nums"><span style={{ color: SIDE_COL.bull }}>Bullish {h.bullishPct}%</span><span style={{ color: SIDE_COL.bear }}>Bearish {h.bearishPct}%</span></div>
      </div>
      <div>
        <div className="text-xs font-bold text-slate-200 mb-1.5">Why — what pushes it, and by how much <span className="font-normal text-slate-500">(points added to the score; they add up to it)</span></div>
        <div className="space-y-1.5">
          {h.factors.length === 0 && <p className="text-xs text-slate-400">Not enough live data yet for this horizon.</p>}
          {h.factors.map((fa) => (
            <div key={fa.key} className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="flex items-baseline justify-between gap-2"><b className="text-[13px] text-slate-100">{fa.label}</b><span className="text-xs font-bold tabular-nums" style={{ color: SIDE_COL[fa.dir] }}>{fa.points > 0 ? '+' : ''}{fa.points} pts · {fa.share}% of the verdict</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.max(4, (Math.abs(fa.points) / maxP) * 100)}%`, background: SIDE_COL[fa.dir] }} /></div>
              <div className="mt-1 text-[11px] text-slate-300">{fa.value}</div>
              <div className="text-[11px] text-slate-500">{fa.plain}</div>
            </div>))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button onClick={share} className="rounded-lg border border-emerald-400/50 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-200 cursor-pointer">Share</button>
        <button onClick={async () => { const b = await png(); if (b) dl(`${item.symbol}-${term}-bias.png`, b); }} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer">Download image</button>
        <button onClick={() => dl(`${item.symbol}-bias.json`, new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' }))} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer">Download data (JSON)</button>
        <button onClick={copy} className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer">Copy text</button>
        {msg && <span className="text-xs text-emerald-300 self-center">{msg}</span>}
      </div>
      <p className="text-[10.5px] text-slate-500">Rule-based reading of real NSE, Yahoo Finance and World Bank numbers; a factor with missing data is left out, never guessed. Weather and monsoon are not measured here, so they are not counted. This is education, not investment advice.</p>
    </div>
  );
};

/** All Indian indices and stocks ranked by bias; click one for the reasons. */
export const BiasBoard: React.FC<{ initialSymbol?: string | null }> = ({ initialSymbol }) => {
  const { data, err } = useIndiaBias();
  const [term, setTerm] = useState<'short' | 'long'>('short'); const [kind, setKind] = useState<'all' | 'index' | 'stock'>('all'); const [q, setQ] = useState(''); const [sel, setSel] = useState<string | null>(initialSymbol ?? null);
  const detailRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const on = (e: any) => setSel(e?.detail?.symbol ?? null); window.addEventListener(OPEN_INDIA_EVENT, on); return () => window.removeEventListener(OPEN_INDIA_EVENT, on); }, []);
  useEffect(() => { if (sel) detailRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [sel]);
  const items = data?.items ?? [];
  const list = useMemo(() => items.filter((i) => (kind === 'all' || i.kind === kind) && (!q || (i.name + i.symbol).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b[term].score - a[term].score), [items, kind, q, term]);
  const cur = items.find((i) => i.symbol === sel);
  if (!data) return <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-300">{err ? 'Indian market bias is loading — retrying automatically.' : 'Loading Indian market bias…'}</div>;
  const nb = items.filter((i) => i[term].side === 'bull').length, nr = items.filter((i) => i[term].side === 'bear').length;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]" data-testid="india-bias-board">
      <div className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <div className="inline-flex rounded-full border border-slate-600 overflow-hidden">{(['short', 'long'] as const).map((k) => <button key={k} onClick={() => setTerm(k)} className={`px-3 py-1 text-[11px] font-bold uppercase cursor-pointer ${term === k ? 'bg-cyan-400/25 text-cyan-100' : 'text-slate-400'}`}>{k === 'short' ? 'Short-term' : 'Long-term'}</button>)}</div>
          <div className="inline-flex rounded-full border border-slate-600 overflow-hidden">{(['all', 'index', 'stock'] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`px-3 py-1 text-[11px] font-bold uppercase cursor-pointer ${kind === k ? 'bg-orange-400/25 text-orange-100' : 'text-slate-400'}`}>{k === 'all' ? 'All' : k === 'index' ? 'Indices' : 'Stocks'}</button>)}</div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="flex-1 min-w-[120px] rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white" />
        </div>
        <div className="text-[11px] text-slate-400 mb-2"><span style={{ color: SIDE_COL.bull }}>{nb} bullish</span> · <span style={{ color: SIDE_COL.bear }}>{nr} bearish</span> · {items.length - nb - nr} neutral · updated {new Date(data.updatedAt).toLocaleTimeString()} · refreshes itself every minute</div>
        <div className="max-h-[600px] overflow-auto">
          {list.map((i) => <button key={i.symbol} onClick={() => setSel(i.symbol)} className={`w-full flex items-center justify-between gap-2 text-left px-2 py-2 border-t border-slate-800/70 hover:bg-slate-800/40 cursor-pointer ${sel === i.symbol ? 'bg-orange-500/10' : ''}`}>
            <span className="min-w-0"><span className="block text-sm font-semibold text-slate-100 truncate">{i.name}</span><span className="block text-[10px] text-slate-500">{i.kind === 'index' ? 'Index' : i.group}{i.changePct !== null ? ` · ${i.changePct > 0 ? '+' : ''}${f1(i.changePct)}% today` : ''}</span></span>
            <BiasPill h={i[term]} small />
          </button>)}
        </div>
      </div>
      <div ref={detailRef} className="rounded-3xl border border-slate-800 bg-slate-950/80 p-4">
        {cur ? <BiasDetail item={cur} onClose={() => setSel(null)} /> : <p className="text-sm text-slate-400">Tap any stock or index to see why it is bullish or bearish, by what percent, for the short and the long term — and share or download it.</p>}
      </div>
    </div>
  );
};

/** Compact feed for Announcements. */
export const IndiaBiasFeed: React.FC = () => {
  const { data, err } = useIndiaBias();
  const [term, setTerm] = useState<'short' | 'long'>('short'); const [open, setOpen] = useState<string | null>(null);
  if (!data) return <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-sm text-slate-300">{err ? 'Indian market bias is loading — retrying automatically.' : 'Loading Indian market bias…'}</div>;
  const rank = (k: 'index' | 'stock') => data.items.filter((i) => i.kind === k).sort((a, b) => b[term].score - a[term].score);
  const idx = rank('index'), stk = rank('stock'); const cur = data.items.find((i) => i.symbol === open);
  const Row: React.FC<{ i: BiasItem }> = ({ i }) => <button onClick={() => setOpen(i.symbol === open ? null : i.symbol)} className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-800/50 cursor-pointer"><span className="text-xs text-slate-100 truncate">{i.name}</span><BiasPill h={i[term]} small /></button>;
  return (
    <div className="space-y-3" data-testid="india-bias-feed">
      <div className="flex flex-wrap items-center gap-2"><b className="text-sm text-slate-100">🇮🇳 Indian markets — bullish / bearish</b>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${data.marketOpen ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/60 text-slate-300'}`}>{data.marketOpen ? '● NSE open' : 'NSE closed'}</span>
        <div className="ml-auto inline-flex rounded-full border border-slate-600 overflow-hidden">{(['short', 'long'] as const).map((k) => <button key={k} onClick={() => setTerm(k)} className={`px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${term === k ? 'bg-cyan-400/25 text-cyan-100' : 'text-slate-400'}`}>{k === 'short' ? 'Short' : 'Long'}</button>)}</div></div>
      {cur && <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3"><BiasDetail item={cur} onClose={() => setOpen(null)} /></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-2"><div className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Indices</div>{idx.map((i) => <Row key={i.symbol} i={i} />)}</div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-2"><div className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Most bullish · most bearish stocks</div>{[...stk.slice(0, 6), ...stk.slice(-6)].map((i) => <Row key={i.symbol} i={i} />)}</div>
      </div>
      <button onClick={() => window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab: 'FUNDAMENTAL_INDICATORS' } }))} className="text-xs font-bold text-cyan-300 cursor-pointer">Open all Indian stocks & indices →</button>
    </div>
  );
};
export default BiasBoard;
