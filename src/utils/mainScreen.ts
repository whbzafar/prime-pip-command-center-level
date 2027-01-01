/**
 * THE MAIN SCREEN. Somebody asks Prime for a film, a picture, a sound …; Prime makes it in the background and the finished thing opens on the
 * main screen, on whatever page the person is. Nothing of the Prime Agent category is opened or shown for it.
 * This file holds the one piece of work and its state; src/components/agent/MainScreen.tsx draws it.
 */
import type { Made } from './maker/creator';
import { makeWish } from './makeWish';

export interface Work { request: string; what: string; state: 'working' | 'ready' | 'failed'; now: string; since: number; /** The result covers the main screen. */ open: boolean; made: Made | null; /** A better version arrived while the person was looking at this one. */ better: Made | null; error: string; stored: boolean }
export interface Ending { ok: boolean; title: string; what: string; error: string }
type Done = (e: Ending) => void;

let work: Work | null = null, earlier: Made[] = []; const listeners = new Set<() => void>(); let stop: AbortController | null = null; let stage: HTMLElement | null = null; let person = '', owner = false; let done: Done | undefined;
const kept = new Map<string, { data: ArrayBuffer; mime: string; signed?: boolean }>();
const set = (p: Partial<Work> | null) => { work = p === null ? null : { ...(work as Work), ...p }; listeners.forEach((f) => f()); };
export const mainScreen = { subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, get: () => work, earlier: () => earlier, setStage: (e: HTMLElement | null) => { stage = e; }, isOwner: () => owner };

/** Another person signed in, or nobody: nothing of the one before may stay. */
export function forPerson(id: string, isOwner: boolean) { owner = isOwner; if (id === person) return; person = id; stop?.abort(); stop = null; earlier = []; kept.clear(); done = undefined; set(null); }

/** Somebody is writing something, or another window is open: the result waits behind a button instead of jumping in between. */
function interrupted(): boolean {
  const a = document.activeElement as HTMLElement | null; const writing = !!a && (/^(?:INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) && !a.closest('.prime-dock,.pms');
  return writing || [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"],[role="alertdialog"]')].some((d) => !d.closest('.pms') && d.offsetWidth > 0);
}

/** The first good version opens at once. A later one never replaces what somebody is looking at; it waits behind a button. */
function arrived(m: Made) {
  const w = work!; if (!w.made || w.made.id !== m.id && !w.open) { set({ made: m, better: null, open: !interrupted() }); return; } if (m.files === w.made.files) { set({ made: m, better: null }); return; }
  if (w.open) set({ better: m }); else set({ made: m, better: null });
}

async function carryOut(order: { request: string } | { id: string; wish: string; before: Made }) {
  const off = new AbortController(); stop = off; const mine = () => stop === off;
  try {
    const { create, store } = await import('./maker/creator');
    const m = await create(order, { place: () => stage, step: (_s, now) => { if (mine()) set({ now }); }, signal: off.signal, draft: (d) => { if (mine()) arrived(d); }, polish: owner ? undefined : 1, kept });
    if (!mine()) return; earlier = [m, ...earlier].slice(0, 6); arrived(m); set({ state: 'ready', now: '', error: '' }); done?.({ ok: true, title: m.program.title, what: work!.what, error: '' });
    if (owner) void store(m).then((s) => { if ((work?.made === m || work?.better === m) && Object.keys(s.saved).length) set({ stored: true }); }, () => undefined);
  } catch (e) {
    if (!mine()) return; const error = String((e as Error)?.message || e); if (off.signal.aborted) { set(null); return; }
    const before = 'before' in order ? order.before : null; if (before) set({ state: 'ready', made: before, better: null, now: '', error, open: !interrupted() }); else set({ state: 'failed', made: null, now: '', error, open: false }); done?.({ ok: false, title: '', what: work!.what, error });
  } finally { if (mine()) stop = null; }
}

const URDU = /[\u0600-\u06ff]/;
/** Starts the work and returns what Prime says about it, or null when nothing of this kind is asked for. */
export function askMainScreen(request: string, tell?: Done, sure = false): string | null {
  const wish = makeWish(request) ?? (sure ? { what: 'file', vague: request.trim().length < 6 } : null); if (!wish) return null; const ur = URDU.test(request);
  if (!person) return 'Sign in with an active subscription and I can make this for you.';
  if (work?.state === 'working') return ur ? 'میں ابھی پچھلی چیز بنا رہا ہوں۔ وہ مکمل ہو جائے تو دوبارہ کہیں۔' : `I am still making your ${work.what}. Ask me again when it is on your screen.`;
  if (wish.vague) return ur ? 'ضرور۔ اس میں کیا دکھانا ہے؟ ایک جملے میں بتا دیں۔' : `Gladly. What should the ${wish.what} be about? Tell me in one sentence, for example: “Make a ${wish.what} about three rules of risk management”.`;
  done = tell; kept.clear(); work = { request, what: wish.what, state: 'working', now: 'Getting ready', since: Date.now(), open: false, made: null, better: null, error: '', stored: false }; listeners.forEach((f) => f()); void carryOut({ request });
  return ur ? 'میں بنا رہا ہوں۔ آپ اپنا کام جاری رکھیں؛ تیار ہوتے ہی یہ آپ کی مین اسکرین پر کھل جائے گا۔ یہ صفحہ کھلا رکھیں۔' : `I am making your ${wish.what} now. Go on working: it opens on your main screen when it is finished, usually after a few minutes. Keep this page open.`;
}
export function changeIt(wish: string) { const m = work?.made; if (!m || work!.state === 'working') return; set({ state: 'working', now: 'Changing it', since: Date.now(), open: false, made: null, better: null, error: '', stored: false }); void carryOut({ id: m.id, wish, before: m }); }
export function again() { if (!work || work.state === 'working') return; kept.clear(); set({ state: 'working', now: 'Getting ready', since: Date.now(), open: false, made: null, better: null, error: '', stored: false }); void carryOut({ request: work.request }); }
export function stopIt() { stop?.abort(); stop = null; set(null); }
export const showIt = (open: boolean) => { if (work) set(open || !work.better ? { open } : { open, made: work.better, better: null }); };
export const showBetter = () => { if (work?.better) set({ made: work.better, better: null }); };
export const showEarlier = (m: Made) => { if (work && work.state !== 'working') set({ made: m, better: null, error: '' }); };
export const putAway = () => { if (work?.state !== 'working') set(null); };
