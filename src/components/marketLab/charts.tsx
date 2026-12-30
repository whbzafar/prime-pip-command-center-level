import React, { useCallback, useRef, useState } from 'react';
import { niceTicks } from './lab';

export const GROWTH = '#3987e5', INFLATION = '#d95926'; // checked for colour-blind readers on the dark panel
const ink = '#94a3b8', grid = 'rgba(148,163,184,.16)';
export interface Line { name: string; color: string; values: (number | null)[] }

/** Lines over time with a crosshair; every value can be read by pointer or keyboard. */
export const LineChart: React.FC<{ labels: string[]; lines: Line[]; zero?: boolean; height?: number; format?: (v: number) => string; label: string }> = ({ labels, lines, zero, height = 180, format = (v) => String(Math.round(v)), label }) => {
  const box = useRef<SVGSVGElement>(null); const [at, setAt] = useState<number | null>(null); const [W, setW] = useState(640); const L = 40, R = 10, T = 10, B = 22;
  // Drawn at the real width, so the text stays the same size on a phone and on a wide screen.
  const watch = useRef<ResizeObserver | null>(null);
  const frame = useCallback((el: HTMLDivElement | null) => { watch.current?.disconnect(); watch.current = null; if (!el || typeof ResizeObserver === 'undefined') return; const read = () => { const w = Math.round(el.clientWidth); if (w > 120) setW(w); }; read(); watch.current = new ResizeObserver(read); watch.current.observe(el); }, []);
  const all = lines.flatMap((l) => l.values.filter((v): v is number => v !== null)); if (all.length < 2) return <p className="py-6 text-center text-xs text-slate-400">Not enough values for a line yet.</p>;
  let lo = Math.min(...all, zero ? 0 : Infinity), hi = Math.max(...all, zero ? 0 : -Infinity); const pad = (hi - lo || Math.abs(hi) || 1) * 0.08; lo -= pad; hi += pad;
  const x = (i: number) => L + (i / Math.max(1, labels.length - 1)) * (W - L - R), y = (v: number) => T + ((hi - v) / (hi - lo)) * (height - T - B);
  const path = (v: (number | null)[]) => v.reduce((d, n, i) => (n === null ? d : `${d}${d && v[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`), '');
  const move = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); const i = Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (labels.length - 1)); setAt(Math.max(0, Math.min(labels.length - 1, i))); };
  const ticks = niceTicks(lo, hi); const marks = labels.length <= 6 ? labels.map((_, i) => i) : [0, Math.floor((labels.length - 1) / 2), labels.length - 1];
  return (
    <div ref={frame} className="relative">
      <svg ref={box} height={height} viewBox={`0 0 ${W} ${height}`} className="block w-full touch-pan-y outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded" role="img" aria-label={label} tabIndex={0} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setAt((i) => Math.max(0, Math.min(labels.length - 1, (i ?? labels.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1)))); } }}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={grid} /><text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill={ink}>{format(t)}</text></g>)}
        {zero && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke={ink} strokeOpacity=".7" />}
        {marks.map((i) => <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fontSize="10" fill={ink}>{labels[i]}</text>)}
        {lines.map((l) => <path key={l.name} d={path(l.values)} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" />)}
        {at !== null && <><line x1={x(at)} x2={x(at)} y1={T} y2={height - B} stroke={ink} strokeDasharray="3 3" />{lines.map((l) => l.values[at] !== null && l.values[at] !== undefined && <circle key={l.name} cx={x(at)} cy={y(l.values[at]!)} r="4" fill={l.color} stroke="#0b1220" strokeWidth="2" />)}</>}
      </svg>
      {at !== null && <div className="pointer-events-none absolute top-1 rounded-lg border border-slate-600 bg-slate-950/95 px-2 py-1 text-[11px] text-slate-100 shadow-lg" style={x(at) / W > 0.6 ? { right: `${(1 - x(at) / W) * 100 + 2}%` } : { left: `${(x(at) / W) * 100 + 2}%` }}>
        <div className="text-slate-400">{labels[at]}</div>{lines.map((l) => <div key={l.name} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name} <b>{l.values[at] === null ? 'no value' : format(l.values[at]!)}</b></div>)}</div>}
      {lines.length > 1 && <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-300">{lines.map((l) => <span key={l.name} className="inline-flex items-center gap-1.5"><i className="h-0.5 w-4 rounded" style={{ background: l.color }} />{l.name}</span>)}</div>}
    </div>
  );
};

/** One bar per hour. The present hour is outlined and named, so it is not shown by colour alone. */
export const HourBars: React.FC<{ rows: { label: string; pct: number | null; turn: number }[]; now: number; show: (pct: number) => string }> = ({ rows, now, show }) => {
  const [at, setAt] = useState<number | null>(null); const top = Math.max(...rows.map((r) => r.pct ?? 0), 1e-9); const pick = at ?? now; const r = rows[pick];
  return (
    <div>
      <div className="mb-1.5 min-h-[34px] text-xs text-slate-300" aria-live="polite"><b className="text-slate-100">{r.label}</b>{pick === now ? ' (now)' : ''} · {r.pct === null ? 'market mostly closed' : <>usual move <b className="text-slate-100">{show(r.pct)}</b> · {r.turn}% of all daily highs and lows are made in this hour</>}</div>
      <div className="flex h-36 items-end gap-[2px]" onPointerLeave={() => setAt(null)}>
        {rows.map((x, i) => <button key={x.label} type="button" onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} aria-label={`${x.label}: ${x.pct === null ? 'mostly closed' : show(x.pct)}`} className="group flex h-full min-w-0 flex-1 cursor-pointer items-end outline-none">
          <span className={`block w-full rounded-t-[4px] ${i === pick ? 'opacity-100' : 'opacity-75'} ${i === now ? 'ring-2 ring-slate-100' : 'group-focus-visible:ring-1 group-focus-visible:ring-cyan-300'}`} style={{ height: x.pct === null ? 2 : `${Math.max(2, (x.pct / top) * 100)}%`, background: x.pct === null ? '#334155' : GROWTH }} /></button>)}
      </div>
      <div className="mt-1 flex gap-[2px] font-mono text-[9px] text-slate-400">{rows.map((x, i) => <span key={x.label} className="min-w-0 flex-1 text-center">{i % 3 === 0 ? x.label.slice(0, 2) : ''}</span>)}</div>
    </div>
  );
};

/** A bar to the left or right of zero. The number stands beside it. */
export const Balance: React.FC<{ value: number | null; max: number; color: string }> = ({ value, max, color }) => (
  <span className="relative block h-3 w-full rounded bg-slate-800/70" aria-hidden="true"><i className="absolute inset-y-0 left-1/2 w-px bg-slate-500" />{value !== null && <i className="absolute inset-y-0 rounded-[4px]" style={{ background: color, width: `${Math.min(50, (Math.abs(value) / max) * 50)}%`, ...(value >= 0 ? { left: '50%' } : { right: '50%' }) }} />}</span>
);
export const Spark: React.FC<{ rows: [string, number][] }> = ({ rows }) => { const l = rows.slice(-120); if (l.length < 8) return null; const v = l.map((r) => r[1]), lo = Math.min(...v), hi = Math.max(...v); return <svg viewBox="0 0 120 28" preserveAspectRatio="none" className="h-7 w-full" aria-hidden="true"><path d={v.map((n, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * 120).toFixed(1)} ${(26 - ((n - lo) / (hi - lo || 1)) * 24).toFixed(1)}`).join('')} fill="none" stroke={GROWTH} strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>; };
