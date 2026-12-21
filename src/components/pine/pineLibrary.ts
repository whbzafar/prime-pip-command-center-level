import {hasFullAccess} from '../../utils/authClient';
/**
 * Shared Pine indicator state for the Premium terminal.
 *
 *  - library: the scripts on the server (admins get source; everyone else gets id + name only)
 *  - shown:   which indicators this user has switched ON for the main chart (kept per browser,
 *             so they stay applied across pairs, timeframes and reloads)
 *  - draft:   an administrator's unsaved editor code currently tried on the chart
 */
import { getStoredToken, getStoredUser } from '../../utils/authClient';

export interface LibraryScript { schema?: {prepared:Record<string,unknown>; needs:unknown[]}; id: string; name: string; overlay: boolean; updatedAt: number; published?: boolean; source?: string }
export const DRAFT_ID = '__draft__';

const SHOWN_KEY = 'ppfx_pine_shown_v2';
type Listener = () => void;

const state: {
  scripts: LibraryScript[];
  isAdmin: boolean;
  loaded: boolean;
  error: string | null;
  backend: string;
  sbtTrialDeadline: number | null;
  shown: string[];
  draft: { source: string; name: string; lesson?:boolean } | null;
} = {
  scripts: [],
  isAdmin: false,
  loaded: false,
  error: null,
  backend: '',
  sbtTrialDeadline: null,
  shown: (() => { try { const v = JSON.parse(localStorage.getItem(SHOWN_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x !== DRAFT_ID) : []; } catch { return []; } })(),
  draft: null,
};
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export const pineLib = {
  get: () => state,
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; },
};

export function authInit(init: RequestInit = {}): RequestInit {
  const token = getStoredToken();
  return { credentials: 'include', cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } };
}

let inflight: Promise<void> | null = null;
let request: AbortController | null = null;
let viewer = getStoredUser()?.id ?? null;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let libraryReadyAt = 0;
let retryCount=0;
function scheduleLibraryRetry(id: typeof viewer, startTrial: boolean) {
  if (!id || retryCount>=3) return;
  const epoch=request;
  const count=++retryCount;
  setTimeout(()=>{
    if(!state.error || request || epoch?.signal.aborted || viewer!==id || getStoredUser()?.id!==id || retryCount!==count) return;
    void loadLibrary(true, startTrial);
  }, 1500 * 2**count);
}

async function requestLibrary(signal: AbortSignal, startTrial: boolean) {
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted();
    try {
      const timeout = AbortSignal.timeout([4000, 8000, 20000][attempt]);
      const url = '/api/pine/scripts' + (startTrial ? '/trial' : '') + (attempt === 0 ? '?prepare=sbt' : '');
      const response = await fetch(url, authInit({ method: startTrial ? 'POST' : 'GET', signal: AbortSignal.any([signal, timeout]) }));
      const body = await response.json().catch(() => null);
      if (response.status >= 500 || (response.ok && (!body?.ok || !Array.isArray(body.scripts)))) {
        throw new Error('The indicator library is temporarily unavailable.');
      }
      return { response, body };
    } catch (error) {
      if (signal.aborted || attempt === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt ? 2000 : 350));
    }
  }
  throw new Error('The indicator library is temporarily unavailable.');
}

function applySbtTrial(expiry: number | null, serverTime: number) {
  clearTimeout(expiryTimer);
  const remaining = expiry && Number.isFinite(serverTime) ? Math.max(0, expiry - serverTime) : 0;
  state.sbtTrialDeadline = remaining ? Date.now() + remaining : null;
  if (!remaining) return;
  expiryTimer = setTimeout(() => {
    const expired = new Set(state.scripts.filter(s => /\bSBT\b/i.test(s.name)).map(s => s.id));
    state.sbtTrialDeadline = null;
    if (viewer !== (getStoredUser()?.id ?? null)) { void loadLibrary(true); return; }
    state.scripts = state.scripts.filter(s => !expired.has(s.id));
    setShownList(state.shown.filter(id => !expired.has(id)));
    void loadLibrary(true);
  }, remaining);
}

export function loadLibrary(force = false, startTrial = false): Promise<void> {
  const nextViewer = getStoredUser()?.id ?? null;
  const viewerChanged = viewer !== nextViewer;
  if (inflight && !force && !viewerChanged) return inflight;
  if (!force && !viewerChanged && state.loaded && !state.error && Date.now() - libraryReadyAt < 4000) return Promise.resolve();
  request?.abort();
  const controller = new AbortController();
  request = controller;
  if (viewerChanged) {
    applySbtTrial(null, 0);
    retryCount=0;
    viewer = nextViewer;
    state.scripts = [];
    state.draft = null;
    state.isAdmin = false;
    state.loaded = false;
    state.backend = '';
    state.error = null;
    libraryReadyAt = 0;
    status.clear();
    emit();
  }
  inflight = (async () => {
    try {
      const { response: r, body: j } = await requestLibrary(controller.signal, startTrial);
      if (controller.signal.aborted) return;
      if (r.status === 401 || r.status === 403) {
        state.scripts = [];
        state.isAdmin = false;
        state.draft = null;
        applySbtTrial(null, 0);
      }
      if (!r.ok || !j?.ok) throw new Error(j?.error || `HTTP ${r.status}`);
      state.scripts = j.scripts;
      const schema = j.sbtSchema;
      if(j.sbtGranted && schema?.prepared){
        const match = state.scripts.find(s=>s.id===schema.id && s.updatedAt===schema.updatedAt);
        if(match) match.schema = {prepared:schema.prepared,needs:schema.needs};
      }
      state.isAdmin = Boolean(j.isAdmin);
      if (!state.isAdmin && (!state.draft?.lesson || !hasFullAccess(getStoredUser()))) state.draft = null;
      state.backend = String(j.backend || '');
      const firstTrialLoad = Boolean(j.sbtTrialEndsAt) && !state.sbtTrialDeadline;
      applySbtTrial(j.sbtTrialEndsAt, j.serverTime);
      state.error = null;
      retryCount=0;
      libraryReadyAt = Date.now();
      // Drop indicators that were unpublished or deleted.
      const ids = new Set(state.scripts.map((s) => s.id));
      const kept = state.shown.filter((id) => ids.has(id) || (id === DRAFT_ID && state.draft && (state.isAdmin || state.draft.lesson)));
      if (j.sbtGranted || firstTrialLoad) {
        const sbt = state.scripts.find(s => /\bSBT\b/i.test(s.name));
        const key = (j.sbtTrialEndsAt ? 'ppfx_sbt_trial_applied:' : 'ppfx_sbt_applied:')+nextViewer+':'+sbt?.id+':'+sbt?.updatedAt;
        if(sbt) {
          let applied=false;
          try { applied=!!localStorage.getItem(key); localStorage.setItem(key,'1'); } catch { /* memory only */ }
          if(!applied && !kept.includes(sbt.id)) kept.push(sbt.id);
        }
      }
      if (kept.join() !== state.shown.join()) setShownList(kept, false);
    } catch (err: any) {
      if (!controller.signal.aborted) {
        state.error = String(err?.message || err);
        // Recover after brief outages even when the user stays on the same chart.
        if (err?.name==='TimeoutError' || err?.name==='TypeError') {
          scheduleLibraryRetry(nextViewer, startTrial);
        }
      }
    } finally {
      if (request === controller) {
        state.loaded = true;
        inflight = null;
        request = null;
        emit();
      }
    }
  })();
  return inflight;
}

function setShownList(next: string[], notify = true) {
  state.shown = [...new Set(next)];
  try { localStorage.setItem(SHOWN_KEY, JSON.stringify(state.shown.filter((id) => id !== DRAFT_ID))); } catch { /* storage blocked */ }
  if (notify) emit();
}

export const isShown = (id: string) => state.shown.includes(id);
export const showIndicator = (id: string) => setShownList([...state.shown, id]);
export const hideIndicator = (id: string) => setShownList(state.shown.filter((x) => x !== id));
export const hideAll = () => { state.draft = null; setShownList([]); };

/** User-authored code only. Never publishes or reads private library source. */
export function setLessonDraft(source:string,id:string) {
  const user=getStoredUser()
  if(!id||viewer!==id||user?.id!==id||!hasFullAccess(user)||!state.loaded||state.error)throw Error('Premium chart unavailable.')
  state.draft={source,name:'Prime lesson indicator',lesson:true}
  setShownList([...state.shown.filter(x=>x!==DRAFT_ID),DRAFT_ID])
}

/** Admin only: try unsaved editor code on the main chart. */
export function setDraft(source: string, name: string) {
  state.draft = { source, name };
  setShownList([...state.shown.filter((x) => x !== DRAFT_ID), DRAFT_ID]);
}
export function clearDraft() { state.draft = null; setShownList(state.shown.filter((x) => x !== DRAFT_ID)); }

export async function saveScript(input: { id?: string; source: string; published?: boolean }) {
  const r = await fetch('/api/pine/scripts', authInit({ method: 'PUT', body: JSON.stringify(input) }));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  await loadLibrary(true);
  return j.script as LibraryScript;
}

export async function deleteScript(id: string) {
  const r = await fetch(`/api/pine/scripts/${encodeURIComponent(id)}`, authInit({ method: 'DELETE' }));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
  hideIndicator(id);
  await loadLibrary(true);
}

/** Status line per indicator, set by the main chart as runs land. */
const status = new Map<string, { kind: 'busy' | 'ok' | 'error'; text: string; line?: number | null }>();
export const indicatorStatus = (id: string) => status.get(id) || null;
export function setIndicatorStatus(id: string, s: { kind: 'busy' | 'ok' | 'error'; text: string; line?: number | null } | null) {
  if (s) status.set(id, s); else status.delete(id);
  emit();
}
