import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X as XIcon, Columns2, Expand, Grid2x2, Layers3, LayoutGrid, Link2, Link2Off, Maximize2, Minimize2, Rows2, Shrink, Square } from 'lucide-react';
import { ProChartPane, type JumpRequest, type JumpView, type ProPaneState } from './ProChartPane';
import { DateJump } from './DateJump';
import { CATALOG, PRO_PERIODS, type FeedStatus } from './fullHistoryDatafeed';

/**
 * UNLIMITED CHARTS — TradingView-style multi-chart workspace with complete history.
 * Each pane is a KLineChart Pro chart fed by Dukascopy / Binance / Yahoo (see fullHistoryDatafeed):
 * scroll left and older bars keep loading until the instrument's first recorded data.
 */

type LayoutId = '1' | '2v' | '2h' | '3' | '4' | '6' | '8';
const LAYOUTS: Array<{ id: LayoutId; panes: number; label: string; icon: React.ComponentType<{ className?: string }>; grid: string }> = [
  { id: '1', panes: 1, label: '1 chart', icon: Square, grid: 'grid-cols-1 grid-rows-1' },
  { id: '2v', panes: 2, label: '2 side by side', icon: Columns2, grid: 'grid-cols-1 md:grid-cols-2 md:grid-rows-1' },
  { id: '2h', panes: 2, label: '2 stacked', icon: Rows2, grid: 'grid-cols-1 grid-rows-2' },
  { id: '3', panes: 3, label: '3 charts', icon: Layers3, grid: 'grid-cols-1 md:grid-cols-3 md:grid-rows-1' },
  { id: '4', panes: 4, label: '4 charts', icon: Grid2x2, grid: 'grid-cols-1 md:grid-cols-2 md:grid-rows-2' },
  { id: '6', panes: 6, label: '6 charts', icon: LayoutGrid, grid: 'grid-cols-1 md:grid-cols-3 md:grid-rows-2' },
  { id: '8', panes: 8, label: '8 charts', icon: LayoutGrid, grid: 'grid-cols-1 md:grid-cols-4 md:grid-rows-2' },
];

const QUICK: Array<{ group: string; tickers: string[] }> = [
  { group: 'Forex', tickers: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'GBPJPY', 'EURJPY', 'EURGBP'] },
  { group: 'Metals & Energy', tickers: ['XAUUSD', 'XAGUSD', 'USOIL', 'UKOIL', 'NATGAS', 'COPPER'] },
  { group: 'Indices', tickers: ['US500', 'US100', 'US30', 'GER40', 'UK100', 'JP225', 'DXY', 'VIX'] },
  { group: 'Crypto', tickers: ['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'SOLUSDT', 'BNBUSDT', 'DOGEUSDT'] },
  { group: 'Stocks', tickers: ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'META', 'JPM'] },
];


/** Instruments: one search box + one category at a time (instead of every chip at once). */
const InstrumentPicker: React.FC<{ active: string; paneNo: number; onPick: (t: string) => void }> = ({ active, paneNo, onPick }) => {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string>(() => QUICK.find((g) => g.tickers.includes(active))?.group || 'Forex');
  const term = q.trim().toUpperCase().replace(/[^A-Z0-9 ]/g, '');
  const list: string[] = term
    ? CATALOG.filter((c) => c.ticker.includes(term.replace(/ /g, '')) || c.name.toUpperCase().includes(term)).map((c) => c.ticker).slice(0, 40)
    : (QUICK.find((g) => g.group === group)?.tickers || []);
  return (
    <div className="space-y-2" data-testid="instrument-picker">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[180px] max-w-sm">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search instrument — e.g. gold, GBPJPY, Nasdaq" aria-label="Search instruments" data-testid="instrument-search"
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none text-[12px] text-slate-100 placeholder:text-slate-500" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-500 hover:text-white cursor-pointer"><XIcon className="w-3.5 h-3.5" /></button>}
        </label>
        {!term && (
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Instrument category">
            {QUICK.map((g) => (
              <button key={g.group} type="button" role="tab" aria-selected={g.group === group} onClick={() => setGroup(g.group)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${g.group === group ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-100' : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white hover:border-slate-600'}`}>
                {g.group} <span className="text-slate-500 font-normal">{g.tickers.length}</span>
              </button>
            ))}
          </div>
        )}
        <span className="text-[10px] text-slate-500">→ chart {paneNo}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {list.map((t) => {
          const c = CATALOG.find((x) => x.ticker === t);
          return (
            <button key={t} type="button" title={`${c?.name || t} → chart ${paneNo}`} onClick={() => onPick(t)}
              className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer transition ${active === t ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-100' : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'}`}>
              <b className="font-mono-code">{t}</b>{term && c ? <span className="ml-1 text-slate-500">{c.name}</span> : null}
            </button>
          );
        })}
        {term && !list.length && <span className="text-[11px] text-slate-500">No instrument matches “{q}”.</span>}
      </div>
    </div>
  );
};

interface WorkspaceState { layout: LayoutId; panes: ProPaneState[]; syncSymbol: boolean; syncInterval: boolean; /** Go to date moves every chart (default) or only the selected one. */ syncDate?: boolean; height: number }
const STORAGE_KEY = 'ppfx.unlimitedCharts.pro.v2';
const DEFAULT_PANES: ProPaneState[] = [
  { ticker: 'XAUUSD', period: '1H' }, { ticker: 'EURUSD', period: '1H' }, { ticker: 'DXY', period: '1H' }, { ticker: 'BTCUSDT', period: '1H' },
  { ticker: 'US500', period: '1H' }, { ticker: 'GBPUSD', period: '1H' }, { ticker: 'US100', period: '1H' }, { ticker: 'USOIL', period: '1H' },
];
const DEFAULT_STATE: WorkspaceState = { layout: '1', panes: DEFAULT_PANES, syncSymbol: false, syncInterval: false, height: 780 };

function loadState(): WorkspaceState {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!s) return DEFAULT_STATE;
    const panes = Array.from({ length: 8 }, (_, i) => ({ ...DEFAULT_PANES[i], ...(s.panes?.[i] || {}) }));
    return { ...DEFAULT_STATE, ...s, panes };
  } catch { return DEFAULT_STATE; }
}

export const TradingViewWorkspace: React.FC = () => {
  const [state, setState] = useState<WorkspaceState>(loadState);
  const [maxIndex, setMaxIndex] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [status, setStatus] = useState<Record<number, FeedStatus>>({});
  /** Full-window overlay used when the browser refuses the Fullscreen API (e.g. inside a frame). */
  const [overlay, setOverlay] = useState(false);
  const [fsPane, setFsPane] = useState<number | null>(null);
  const paneRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const [jumps, setJumps] = useState<Record<number, JumpRequest>>({});
  const [views, setViews] = useState<Record<number, JumpView>>({});

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ } }, [state]);

  useEffect(() => {
    const onFs = () => {
      const el = document.fullscreenElement || (document as any).webkitFullscreenElement;
      setIsFullscreen(!!el && el === rootRef.current);
      // Leaving real full screen (Esc / browser UI) must also clear any pane/overlay state.
      if (!el) { setFsPane(null); setOverlay(false); }
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs as any);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOverlay(false); setFsPane(null); } };
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs as any);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  /** Real browser full screen when permitted; otherwise a full-window overlay. */
  const enterNativeFullscreen = async (el: HTMLElement | null): Promise<boolean> => {
    if (!el) return false;
    const req = (el.requestFullscreen || (el as any).webkitRequestFullscreen)?.bind(el);
    if (!req || !(document.fullscreenEnabled ?? (document as any).webkitFullscreenEnabled)) return false;
    try { await req(); return true; } catch { return false; }
  };
  const exitNativeFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if ((document as any).webkitFullscreenElement) (document as any).webkitExitFullscreen();
    } catch { /* ignore */ }
  };

  const fullscreenActive = isFullscreen || overlay;
  const toggleFullscreen = async () => {
    if (fullscreenActive) { setOverlay(false); await exitNativeFullscreen(); return; }
    setFsPane(null);
    if (!(await enterNativeFullscreen(rootRef.current))) setOverlay(true);
  };

  const togglePaneFullscreen = async (i: number) => {
    if (fsPane === i) { setFsPane(null); await exitNativeFullscreen(); return; }
    setFsPane(i);
    await enterNativeFullscreen(paneRefs.current[i] || null); // overlay styling applies either way
  };

  const layout = LAYOUTS.find((l) => l.id === state.layout) || LAYOUTS[0];
  const visible = maxIndex !== null ? [maxIndex] : Array.from({ length: layout.panes }, (_, i) => i);

  const updatePane = useCallback((i: number, next: ProPaneState) => {
    setState((s) => {
      const prev = s.panes[i];
      const panes = s.panes.map((p, j) => {
        if (j === i) return next;
        const q = { ...p };
        if (s.syncSymbol && next.ticker !== prev.ticker) q.ticker = next.ticker;
        if (s.syncInterval && next.period !== prev.period) q.period = next.period;
        return q;
      });
      return { ...s, panes };
    });
  }, []);

  const syncDate = state.syncDate !== false;
  const jumpTo = (at: number | null) => setJumps((j) => {
    const next = { ...j };
    for (const i of syncDate ? visible : [visible.includes(active) ? active : visible[0]]) next[i] = { at, n: (j[i]?.n ?? 0) + 1 };
    return next;
  });
  const shown = visible.includes(active) ? active : visible[0];

  const multiTimeframe = () => {
    const t = state.panes[active].ticker;
    const tfs = ['15m', '1H', '4H', 'D'];
    setMaxIndex(null);
    setState((s) => ({ ...s, layout: '4', syncSymbol: true, syncInterval: false, panes: s.panes.map((p, i) => (i < 4 ? { ticker: t, period: tfs[i] } : p)) }));
  };

  const height = fullscreenActive ? undefined : state.height;
  const gridClass = maxIndex !== null ? 'grid-cols-1 grid-rows-1' : layout.grid;

  return (
    <div ref={rootRef}
      style={fullscreenActive ? { height: '100dvh', backgroundColor: '#020617' } : undefined}
      className={`${fullscreenActive ? 'flex flex-col gap-2 p-2 md:p-3 overflow-hidden pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'space-y-3'} ${overlay ? 'fixed inset-0 z-[2147483000]' : ''}`}>
      <div className={`rounded-2xl border border-slate-800 bg-slate-950/80 px-3 py-2.5 flex items-center gap-2 ${fullscreenActive ? 'flex-nowrap overflow-x-auto shrink-0 [&>*]:shrink-0' : 'flex-wrap'}`}>
        <span className="text-[10px] font-mono-code uppercase tracking-widest text-cyan-400 mr-1">Layout</span>
        <div className="flex gap-1">
          {LAYOUTS.map((l) => {
            const Icon = l.icon;
            return (
              <button key={l.id} type="button" title={l.label} aria-label={l.label} onClick={() => { setMaxIndex(null); setState((s) => ({ ...s, layout: l.id })); }}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-mono-code cursor-pointer ${state.layout === l.id && maxIndex === null ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100' : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'}`}>
                <Icon className="w-3.5 h-3.5" /> {l.panes}
              </button>
            );
          })}
        </div>
        <span className="w-px h-6 bg-slate-800 mx-1" />
        {(['syncSymbol', 'syncInterval'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setState((s) => ({ ...s, [k]: !s[k] }))}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-code cursor-pointer ${state[k] ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200' : 'border-slate-800 bg-slate-900 text-slate-400'}`}>
            {state[k] ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />} {k === 'syncSymbol' ? 'Sync symbol' : 'Sync timeframe'}
          </button>
        ))}
        <button type="button" onClick={multiTimeframe}
          className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-[11px] font-mono-code text-slate-300 hover:text-white hover:border-cyan-500/50 cursor-pointer">
          Multi-timeframe (15m · 1H · 4H · D)
        </button>
        <DateJump view={views[shown]} many={visible.length > 1} all={syncDate} onAll={(v) => setState((s) => ({ ...s, syncDate: v }))} onJump={jumpTo} host={fullscreenActive ? rootRef.current : null} />
        <div className="ml-auto flex items-center gap-2">
          {!fullscreenActive && (
            <label className="flex items-center gap-2 text-[11px] font-mono-code text-slate-400">
              Height
              <input type="range" min={480} max={1600} step={20} value={state.height} onChange={(e) => setState((s) => ({ ...s, height: Number(e.target.value) }))} aria-label="Workspace height" />
            </label>
          )}
          <button type="button" onClick={toggleFullscreen}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/10 text-[11px] font-mono-code font-bold text-cyan-100 hover:bg-cyan-500/20 cursor-pointer">
            {fullscreenActive ? <><Shrink className="w-3.5 h-3.5" /> Exit full screen</> : <><Expand className="w-3.5 h-3.5" /> Full screen</>}
          </button>
        </div>
      </div>

      <div className={fullscreenActive ? 'max-md:hidden shrink-0' : ''}><InstrumentPicker active={state.panes[active].ticker} paneNo={active + 1} onPick={(t) => updatePane(active, { ...state.panes[active], ticker: t })} /></div>

      <div className={`grid gap-2 ${gridClass} ${fullscreenActive ? 'flex-1 min-h-0' : ''}`} style={height ? { height } : undefined}>
        {visible.map((i) => {
          const p = state.panes[i];
          return (
            <div key={i} ref={(el) => { paneRefs.current[i] = el; }} onMouseDown={() => setActive(i)}
              className={`flex flex-col min-h-[220px] md:min-h-[340px] min-w-0 overflow-hidden bg-[#151517] ${fsPane === i ? 'fixed inset-x-0 top-0 h-[100dvh] z-[2147483000] rounded-none border-0' : 'rounded-xl border'} ${active === i && layout.panes > 1 && maxIndex === null ? 'border-cyan-500/60' : 'border-slate-800'}`}>
              <div className="flex items-center gap-2 px-2 py-1 border-b border-slate-800 bg-slate-950 text-[10.5px] font-mono-code">
                <span className="text-slate-500">#{i + 1}</span>
                <span className="text-slate-200 font-bold">{p.ticker}</span>
                <span className="shrink-0 text-slate-500">· {p.period}</span>
                <JumpNote v={views[i]} />
                <PaneStatus st={status[i]} />
                <button type="button" onClick={() => togglePaneFullscreen(i)} aria-label={fsPane === i ? 'Exit full screen' : 'Full screen'}
                  className="ml-auto px-1.5 py-0.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer flex items-center gap-1">
                  {fsPane === i ? <><Shrink className="w-3.5 h-3.5" /> Exit</> : <Expand className="w-3.5 h-3.5" />}
                </button>
                <button type="button" onClick={() => setMaxIndex((m) => (m === i ? null : i))} aria-label={maxIndex === i ? 'Restore layout' : 'Maximize chart'}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
                  {maxIndex === i ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <ProChartPane state={p} onStateChange={(s) => updatePane(i, s)} onStatus={(st) => setStatus((m) => ({ ...m, [i]: st }))} onToggleFullscreen={() => togglePaneFullscreen(i)}
                  jump={jumps[i]} onJump={(v) => setViews((m) => ({ ...m, [i]: v }))} />
              </div>
            </div>
          );
        })}
      </div>

      <p className={`text-[10.5px] font-mono-code text-slate-500 leading-relaxed ${fullscreenActive ? 'hidden' : ''}`}>
        Scroll or drag the chart to the left and older bars load automatically until the first recorded data: forex & gold minute bars from 2003 and EUR/USD daily from 1973 (Dukascopy Bank SA),
        crypto from its Binance listing at every timeframe, and index/stock daily, weekly & monthly bars from their first trade (Yahoo Finance — e.g. S&P 500 from 1927; intraday from Dukascopy CFDs).
        Use “Go to date” to open any past day directly. Search any of 1,500+ instruments with the symbol button; drawing tools are on the left, indicators and screenshot in the top bar. Crypto streams live; other markets refresh every 15 s.
      </p>
    </div>
  );
};

/** Which date a chart is showing, and anything the user should know about it. */
const JumpNote: React.FC<{ v?: JumpView }> = ({ v }) => {
  if (!v || (v.at === null && !v.busy && !v.error)) return null;
  if (v.error) return <span role="alert" className="truncate text-rose-300" title={v.error}>· {v.error}</span>;
  if (v.busy) return <span className="truncate text-cyan-300">· opening date…</span>;
  const day = new Date(v.at!).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  return <span className="max-w-[60%] shrink-0 truncate text-amber-200" title={v.note} data-testid="unl-date-note">· {v.note || day}</span>;
};

const PaneStatus: React.FC<{ st?: FeedStatus }> = ({ st }) => {
  if (!st) return null;
  if (st.state === 'loading') return <span className="text-slate-500">· loading…</span>;
  if (st.state === 'error') return <span className="text-rose-400 truncate" title={st.message}>· data error: {st.message}</span>;
  const from = st.oldest ? new Date(st.oldest).toISOString().slice(0, 10) : null;
  return (
    <span className="text-slate-500 truncate">
      · {st.source}{from ? ` · loaded back to ${from}` : ''}{st.state === 'start' ? (/backup/i.test(st.source) ? ' · backup source limit (full Dukascopy archive is being built)' : ' · start of available history') : ''}
    </span>
  );
};
