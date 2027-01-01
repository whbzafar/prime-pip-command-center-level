/**
 * One creation from the wish to the finished files: the server's models write the program, this page runs and measures it, mistakes go back with
 * the exact findings, a model looks at the picture, and the best version is kept. Everything the person sees on the way comes from here.
 */
import { every } from '../../components/agent/steadyTimer';
import { runProgram, type Outcome } from './desk';
import type { FileCheck, MadeFile } from './check';

export interface Program { title: string; summary: string; code: string }
export interface Look { score: number; fits: boolean; problems: string[] }
export interface Made { id: string; program: Program; files: MadeFile[]; checks: FileCheck[]; /** What is still not right. Shown, never hidden. */ left: string[]; look: Look | null; signed: boolean; versions: number; ms: number }
export interface Step { name: string; detail: string }
export interface Watch { place: () => HTMLElement | null; step: (steps: Step[], now: string) => void; signal: AbortSignal; /** How often a good version may be improved. */ polish?: number; /** Each version that can already be used, while the next one is being made. */ draft?: (m: Made) => void; kept: Map<string, { data: ArrayBuffer; mime: string; signed?: boolean }> }
interface Server { state: 'working' | 'ready' | 'failed'; doing: string; steps: Step[]; recipe?: Program; look: Look | null; problem: string | null; id: string }

const BASE = '/api/agent/core/create';
/** Good enough to hand over. The first version is held to a higher mark, because one more round usually makes a visible difference. */
export const goodEnough = (score: number, polished: number) => score >= (polished ? 7.5 : 8.6);
const REPAIRS = 4, POLISH = 2, TIME = 9 * 60_000;
async function call(url: string, body?: unknown): Promise<any> { const r = await fetch(BASE + url, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(40_000) }).catch(() => null); if (!r) throw new Error('The connection was interrupted.'); const j = await r.json().catch(() => null); if (!j) throw new Error('The server did not answer. Try again in a moment.'); if (!j.ok) throw new Error(j.error || 'That did not work.'); return j; }
const base64 = (b: ArrayBuffer) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };

/** Which of two versions is better: first the one that works, then the one that was judged better, then the newer one. */
export function better(a: { left: string[]; look: Look | null; files: unknown[] }, b: { left: string[]; look: Look | null; files: unknown[] }): boolean { if (!a.files.length !== !b.files.length) return a.files.length > 0; if (!a.left.length !== !b.left.length) return !a.left.length; if (a.left.length && a.left.length !== b.left.length) return a.left.length < b.left.length; return (a.look?.score ?? 6) >= (b.look?.score ?? 6); }
/** Something that cannot be mended by writing the program again. */
const outside = (p: string) => /service is (?:not available|busy)|Prime does not make|stopped$|longer than 20 minutes|cannot (?:make video|write sound)/i.test(p);

export async function create(order: { request: string } | { id: string; wish: string; before: Made }, w: Watch): Promise<Made> {
  const began = Date.now(); const own: Step[] = []; let server: Step[] = []; let now = 'Getting ready'; const show = (n = now) => { now = n; w.step([...server, ...own].slice(0, 80), now); }; const stopped = () => { if (w.signal.aborted) throw new Error('Stopped.'); };
  const settle = async (s: Server): Promise<Server> => { let lost = 0; for (;;) { stopped(); server = s.steps; show(s.state === 'working' ? s.doing : now); if (s.state === 'failed') throw new Error(s.problem || 'That did not work.'); if (s.state === 'ready') return s; await new Promise<void>((ok) => { const off = every(1500, () => { off(); ok(); }); }); try { s = await call(`/${s.id}`); lost = 0; } catch (e) { if (++lost > 8 || /no longer open/.test(String(e))) throw e; } } };
  const wish = 'wish' in order; const first: Server = await call(wish ? `/${order.id}/next` : '', wish ? { wish: order.wish } : { request: order.request }); const id = first.id; w.signal.addEventListener('abort', () => { void call(`/${id}/stop`, {}).catch(() => undefined); }, { once: true });
  let s = await settle(first), best: Made | null = null, repairs = 0, polish = 0, versions = 0; const photo = (p: Program) => /^const img = await P\.picture\(/.test(p.code) && p.code.split('\n').length <= 4;
  for (;;) {
    stopped(); const place = w.place(); if (!place) throw new Error('The page was closed.'); const program = s.recipe!; versions++; show(versions === 1 ? 'Making it' : `Making version ${versions}`);
    const out: Outcome = await runProgram(program.code, { place, signal: w.signal, note: show, kept: w.kept }); stopped(); const bad = out.problems; const good = out.checks.filter((c) => c.ok).length; own.push({ name: `Version ${versions} ${bad.length ? 'has mistakes' : 'works'}`, detail: bad.length ? bad[0] : `${good} checks passed in ${(out.ms / 1000).toFixed(0)} s` }); show();
    const made: Made = { id, program, files: out.files, checks: out.checks, left: bad, look: null, signed: out.signed, versions, ms: 0 }; const late = Date.now() - began > TIME; if (made.files.length && !bad.length) w.draft?.({ ...made, ms: Date.now() - began });
    if (bad.length) { if (!best || better(made, best)) best = made; const o = bad.find(outside); if (o && !out.files.length) throw new Error(o); if (o || ++repairs > REPAIRS || late) break; s = await settle(await call(`/${id}/next`, { problems: bad })); continue; }
    if (out.look.length && !photo(program) && !late) { const l = await settle(await call(`/${id}/next`, { look: base64(out.look[0]), moments: out.moments })); made.look = l.look; }
    if (!best || better(made, best)) best = made; const l = made.look; if (!l || (goodEnough(l.score, polish) && l.fits) || !l.problems.length || polish >= (w.polish ?? POLISH) || Date.now() - began > TIME) break;
    polish++; try { s = await settle(await call(`/${id}/next`, { problems: [`An art director gave it ${l.score} of 10${l.fits ? '' : ' and says it does not show what was asked for'}:`, ...l.problems] })); } catch (e) { stopped(); own.push({ name: 'Kept the best version', detail: String((e as Error).message) }); break; }
  }
  if (!best || !best.files.length) throw new Error(best?.left[0] ? `It could not be finished: ${best.left[0]}` : 'Nothing was made. Say it in other words and try again.'); return { ...best, versions, ms: Date.now() - began };
}
/** Puts the finished files into the person's file store. Returns the names that could not be stored, with the reason. */
export async function store(m: Made): Promise<{ saved: Record<string, string>; failed: string[] }> { const saved: Record<string, string> = {}, failed: string[] = []; for (const f of m.files) { try { const r = await fetch(`${BASE}/${m.id}/file?name=${encodeURIComponent(f.name)}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream' }, body: f.data as BodyInit, signal: AbortSignal.timeout(120_000) }); const j = await r.json(); if (!j.ok) throw new Error(j.error); saved[f.name] = j.file.id; } catch (e) { failed.push(`${f.name}: ${String((e as Error)?.message || e).slice(0, 120)}`); } } return { saved, failed }; }
export const pictureService = { state: () => call('/pictures').then((j) => !!j.own), connect: (account: string, token: string) => call('/pictures', { account, token }), remove: () => call('/pictures', { remove: true }) };
