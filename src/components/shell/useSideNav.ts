import { useSyncExternalStore } from 'react';

/** Width of the side menu. The person's own choice wins; otherwise it folds to icons on narrow screens and on chart pages, where the chart needs the room. */
export type SideState = 'full' | 'rail';
const KEY = 'ppfx_side_nav';
const CHANGED = 'ppfx:side-nav';
const CHART_PAGES = ['PRO_TRADING', 'CHART_ANALYSIS', 'BACKTESTING', 'FREEHAND_WORKSPACE', 'META5_PREMIUM'];

export const savedSide = (): SideState | null => { try { const v = localStorage.getItem(KEY); return v === 'full' || v === 'rail' ? v : null; } catch { return null; } };
export const sideFor = (tab: string, width: number, saved: SideState | null): SideState => {
  if (width < 1024) return 'rail';
  if (saved) return saved;
  return width < 1280 || CHART_PAGES.includes(tab) ? 'rail' : 'full';
};
export const setSide = (v: SideState) => { try { localStorage.setItem(KEY, v); } catch { /* storage blocked */ } window.dispatchEvent(new Event(CHANGED)); };

const subscribe = (cb: () => void) => { window.addEventListener(CHANGED, cb); window.addEventListener('resize', cb); return () => { window.removeEventListener(CHANGED, cb); window.removeEventListener('resize', cb); }; };
export const useSide = (tab: string): SideState => useSyncExternalStore(subscribe, () => sideFor(tab, window.innerWidth, savedSide()), () => 'full');
