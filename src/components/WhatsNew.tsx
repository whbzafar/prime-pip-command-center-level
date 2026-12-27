import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Gift, X } from 'lucide-react';
import type { UpdateEntry, UpdateKind } from '../data/updates';
import { byDay, dayLabel, markSeen, takeNotice, unseenNow, updatesFor } from '../utils/updateFeed';

declare const __PPFX_BUILD__: string;
const build = typeof __PPFX_BUILD__ === 'string' ? __PPFX_BUILD__ : '';
function VersionCheck() {
  const [state, setState] = useState<'checking'|'current'|'available'|'error'>('checking');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    fetch('/version.json', { cache:'no-store', signal:controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (active) setState(typeof data?.build !== 'string' || !data.build || !build
          ? 'error' : data.build === build ? 'current' : 'available');
      }).catch(() => { if (active) setState('error'); })
      .finally(() => window.clearTimeout(timer));
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
  }, [attempt]);
  return <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-cyan-400/5 px-4 py-3">
    <div>
      <div role="status" className={'text-xs font-semibold '+(state==='current'?'text-emerald-300':state==='error'?'text-amber-200':'text-cyan-200')}>
        {{checking:'Checking for updates…', current:'Up to date', available:'Update available', error:'Could not check for updates'}[state]}
      </div>
      <div className="mt-1 font-mono text-[11px] text-slate-400">Build {build.replace(/^local-/, '') || 'development'}</div>
    </div>
    <button type="button" className="rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 disabled:opacity-60"
      disabled={state==='checking'} onClick={()=>{
        if(state==='available') window.location.reload();
        else {setState('checking');setAttempt(n=>n+1);}
      }}>{state==='available'?'Update now':state==='error'?'Try again':'Check for updates'}</button>
  </div>;
}

const KIND: Record<UpdateKind, { label: string; cls: string }> = {
  new: { label: 'New', cls: 'bg-emerald-400/15 text-emerald-200' },
  improved: { label: 'Improved', cls: 'bg-cyan-400/15 text-cyan-200' },
  fixed: { label: 'Fixed', cls: 'bg-amber-400/15 text-amber-200' },
};
const goTo = (tab: string) => window.dispatchEvent(new CustomEvent('primepipfx_navigate_tab', { detail: { tab } }));

/** "What's new": a badge counts updates the user has not read, and the list says exactly what was added, improved or fixed. */
export const WhatsNew: React.FC<{ owner?: boolean }> = ({ owner = false }) => {
  const list = useMemo(() => updatesFor(owner), [owner]);
  const [open, setOpen] = useState(false); const [fresh, setFresh] = useState<UpdateEntry[]>(() => unseenNow(list)); const [notice, setNotice] = useState<UpdateEntry[]>([]);
  const box = useRef<HTMLDivElement>(null); const btn = useRef<HTMLButtonElement>(null); const [unread, setUnread] = useState<Set<string>>(new Set());
  useEffect(() => { setFresh(unseenNow(list)); }, [list]);
  useEffect(() => { const t = window.setTimeout(() => setNotice(takeNotice(list)), 4000); return () => window.clearTimeout(t); }, [list]); // after the page has settled
  useEffect(() => { if (!notice.length) return; const t = window.setTimeout(() => setNotice([]), 14_000); return () => window.clearTimeout(t); }, [notice]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const show = () => { setNotice([]); setUnread(new Set(fresh.map(u => u.id))); markSeen(list); setFresh([]); setOpen(true); };
  return <>
    <button ref={btn} type="button" onClick={() => (open ? setOpen(false) : show())} title="What's new" aria-expanded={open} data-testid="whats-new"
      aria-label={fresh.length ? `What's new, ${fresh.length} unread` : "What's new"} className="relative rounded-xl border border-slate-700 bg-slate-950/95 p-2 cursor-pointer hover:border-emerald-400/60">
      <Gift className={`h-4 w-4 ${fresh.length ? 'text-emerald-300' : 'text-slate-300'}`} />
      {fresh.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-slate-950" data-testid="whats-new-count">{fresh.length > 9 ? '9+' : fresh.length}</span>}
    </button>

    {notice.length > 0 && !open && <div role="status" data-testid="whats-new-notice" className="fixed right-3 top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-[81] w-[min(330px,calc(100vw-1.5rem))] rounded-2xl border border-emerald-400/35 bg-[#080c16] p-3.5 shadow-2xl shadow-black/60">
      <div className="flex items-start gap-3">
        <Gift className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-slate-50">The terminal was updated</p>
          <p className="mt-0.5 text-[12px] leading-snug text-slate-300">{notice[0].title}{notice.length > 1 ? ` and ${notice.length - 1} more` : ''}</p>
          <button type="button" onClick={show} className="mt-2 text-[12px] font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer">See what changed</button>
        </div>
        <button type="button" onClick={() => setNotice([])} aria-label="Close notice" className="p-0.5 text-slate-500 hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
      </div>
    </div>}

    {open && <div ref={box} role="dialog" aria-label="What's new" data-testid="whats-new-panel"
      className="fixed right-3 top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-[86] flex max-h-[min(calc(100dvh-env(safe-area-inset-top,0px)-9rem),680px)] w-[min(420px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#080c16] shadow-2xl shadow-black/60">
      <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
        <Gift className="h-4 w-4 text-emerald-300" /><h2 className="text-[14px] font-bold text-slate-50">What’s new</h2>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="ml-auto p-1 text-slate-400 hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
      </div>
      <VersionCheck />
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        {byDay(list).map(g => <section key={g.date} className="pt-4">
          <h3 className="pb-1 text-[12px] font-semibold text-slate-400">{dayLabel(g.date)}</h3>
          <ul className="divide-y divide-slate-800/80">{g.items.map(u => <li key={u.id} className="py-3">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug text-slate-50">{unread.has(u.id) && <span aria-label="Unread" className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />}{u.title}</p>
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${KIND[u.kind].cls}`}>{KIND[u.kind].label}</span>
            </div>
            <p className="mt-1 text-[12.5px] leading-relaxed text-slate-300">{u.detail}</p>
            {(u.tab || u.audience) && <div className="mt-1.5 flex items-center gap-3 text-[12px]">
              {u.tab && <button type="button" onClick={() => { setOpen(false); goTo(u.tab!); }} className="flex items-center gap-1 font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer">Open <ArrowRight className="h-3.5 w-3.5" /></button>}
              {u.audience === 'owner' && <span className="text-slate-500">Only you can see this</span>}
            </div>}
          </li>)}</ul>
        </section>)}
      </div>
    </div>}
  </>;
};
