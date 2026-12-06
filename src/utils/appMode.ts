import { useSyncExternalStore } from 'react';

/** Basic = the 15 core categories; Pro = everything. Saved on this device. */
export type AppMode = 'basic' | 'pro';
const KEY = 'primepipfx_app_mode';
const EVT = 'primepipfx_app_mode_changed';

export const BASIC_TABS: readonly string[] = [
  'DASHBOARD', 'JOURNAL', 'SBT_MODELS', 'LOT_SIZE', 'RISK', 'PRE_TRADE_PLAN', 'FUNDAMENTAL_CALENDAR',
  'FUNDAMENTAL_INDICATORS', 'FREEHAND_WORKSPACE', 'PRO_TRADING', 'META5_PREMIUM', 'PRIME_AGENT',
  'COMPOUNDING', 'PSYCHOLOGY', 'BACKTESTING',
];
/** Keep administration, account access and member communication reachable in Basic. */
const ALWAYS = ['ADMIN', 'ACCOUNTS', 'COMMUNITY'];

export const getAppMode = (): AppMode => {
  try { return localStorage.getItem(KEY) === 'basic' ? 'basic' : 'pro'; } catch { return 'pro'; }
};
export const setAppMode = (m: AppMode) => {
  try { localStorage.setItem(KEY, m); } catch { /* storage unavailable */ }
  try { window.dispatchEvent(new Event(EVT)); } catch { /* ssr */ }
};
export const isTabInMode = (id: string, mode: AppMode) => mode === 'pro' || BASIC_TABS.includes(id) || ALWAYS.includes(id);

const subscribe = (cb: () => void) => {
  window.addEventListener(EVT, cb); window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener('storage', cb); };
};
export const useAppMode = (): AppMode => useSyncExternalStore(subscribe, getAppMode, () => 'pro' as AppMode);
