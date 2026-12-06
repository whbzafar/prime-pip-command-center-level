import { useSyncExternalStore } from 'react';

/** Basic = the 15 core categories; Pro = everything. Saved on this device. */
export type AppMode = 'basic' | 'pro';
const KEY = 'primepipfx_app_mode';
export const APP_MODE_CHANGED = 'primepipfx_app_mode_changed';
let unsavedMode: AppMode | undefined;

export const BASIC_TABS: readonly string[] = [
  'DASHBOARD', 'JOURNAL', 'SBT_MODELS', 'LOT_SIZE', 'RISK', 'PRE_TRADE_PLAN', 'FUNDAMENTAL_CALENDAR',
  'FUNDAMENTAL_INDICATORS', 'FREEHAND_WORKSPACE', 'PRO_TRADING', 'META5_PREMIUM', 'PRIME_AGENT',
  'COMPOUNDING', 'PSYCHOLOGY', 'BACKTESTING',
];
/** Keep administration, account access and member communication reachable in Basic. */
const ALWAYS = ['ADMIN', 'ACCOUNTS', 'COMMUNITY'];

export const getAppMode = (): AppMode => {
  if (unsavedMode) return unsavedMode;
  try { return localStorage.getItem(KEY) === 'basic' ? 'basic' : 'pro'; } catch { return 'pro'; }
};
export const setAppMode = (m: AppMode) => {
  if (getAppMode() === m) return;
  try { localStorage.setItem(KEY, m); unsavedMode = undefined; } catch { unsavedMode = m; }
  try { window.dispatchEvent(new CustomEvent<AppMode>(APP_MODE_CHANGED, { detail: m })); } catch { /* ssr */ }
};
export const isTabInMode = (id: string, mode: AppMode) => mode === 'pro' || BASIC_TABS.includes(id) || ALWAYS.includes(id);

const subscribe = (cb: () => void) => {
  window.addEventListener(APP_MODE_CHANGED, cb); window.addEventListener('storage', cb);
  return () => { window.removeEventListener(APP_MODE_CHANGED, cb); window.removeEventListener('storage', cb); };
};
export const useAppMode = (): AppMode => useSyncExternalStore(subscribe, getAppMode, () => 'pro' as AppMode);
