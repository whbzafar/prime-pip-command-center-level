import { useSyncExternalStore } from 'react';

/** The category panel: names, icons only, or switched off. The person's own choice wins; otherwise it folds to icons on narrow screens and on chart pages, where the chart needs the room. */
export type SideState = 'full' | 'rail' | 'off';
const KEY = 'ppfx_side_nav';
/** How the panel looked before it was switched off, so that switching it on brings the same panel back. */
const LAST = 'ppfx_side_nav_last';
const CHANGED = 'ppfx:side-nav';
const CHART_PAGES = ['PRO_TRADING', 'CHART_ANALYSIS', 'BACKTESTING', 'FREEHAND_WORKSPACE', 'META5_PREMIUM'];

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const savedSide = (): SideState | null => { const v = read(KEY); return v === 'full' || v === 'rail' || v === 'off' ? v : null; };
export const sideFor = (tab: string, width: number, saved: SideState | null): SideState => {
  if (saved === 'off') return 'off';
  if (width < 1024) return 'rail';
  if (saved) return saved;
  return width < 1280 || CHART_PAGES.includes(tab) ? 'rail' : 'full';
};
export const setSide = (v: SideState) => {
  try {
    if (v === 'off') { const now = savedSide(); if (now && now !== 'off') localStorage.setItem(LAST, now); else localStorage.removeItem(LAST); }
    localStorage.setItem(KEY, v);
  } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(CHANGED));
};
/** The on/off button: off hides the panel completely, on brings it back as it was. */
export const switchSide = (on: boolean) => {
  if (!on) return setSide('off');
  const last = read(LAST);
  if (last === 'full' || last === 'rail') return setSide(last);
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(CHANGED));
};

const subscribe = (cb: () => void) => { window.addEventListener(CHANGED, cb); window.addEventListener('resize', cb); window.addEventListener('storage', cb); return () => { window.removeEventListener(CHANGED, cb); window.removeEventListener('resize', cb); window.removeEventListener('storage', cb); }; };
export const useSide = (tab: string): SideState => useSyncExternalStore(subscribe, () => sideFor(tab, window.innerWidth, savedSide()), () => 'full');
