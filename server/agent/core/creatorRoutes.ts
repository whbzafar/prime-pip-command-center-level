import crypto from 'node:crypto';
import express, { type Request, type Response, type Router } from 'express';
import type { ModelTeam } from './modelTeam.js';
import type { ModelKeys } from './modelKeys.js';
import type { ArtifactStore } from './artifacts.js';
import { lookAt, ownPicture, pictureRecipe, unfit, wantsPicture, writeRecipe, type LookReport, type Recipe } from './creator.js';
import { FairUse } from './fairUse.js';

/**
 * PRIME CREATOR over HTTP. The browser asks for a program, runs it, and comes back with what it measured; here the models write, correct and judge.
 * Everything lives in memory for six hours. Finished files go into the owner's own file store, which checks them again.
 *
 * Members ask for things through the Prime button. They get the finished program for their own browser and nothing else: no steps, no model
 * names, no files on the small server, and a fair share per day.
 */
interface Making { user: string; at: number; request: string; state: 'working' | 'ready' | 'failed'; doing: string; steps: { name: string; detail: string }[]; recipe?: Recipe; version: number; staff: boolean; wishes: number; look?: LookReport | null; error?: string; /** The message is written for the person who asked. */ plain?: boolean; stop: AbortController; rounds: number }
export interface CreatorHost { team: () => ModelTeam; keys: () => ModelKeys; artifacts: () => ArtifactStore; staff: (req: Request, res: Response) => Promise<string>; member: (req: Request, res: Response) => Promise<string>; isStaff: (req: Request) => boolean; limited: (k: string, n: number) => boolean; fail: (res: Response, e: unknown, code?: number) => unknown; ready: () => boolean; fetch?: typeof fetch }
const KEEP = 6 * 3_600_000, TOGETHER = 3, ROUNDS = 14, MEMBER = { each: 3, all: 20, atOnce: 4, rounds: 9, wishes: 3 };
const SORRY = 'Prime could not finish this one. Say it in other words, or try again in a few minutes.'; const PICTURES = 'cloudflare';
const text = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n); const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => text(x, 300)).filter(Boolean).slice(0, 14);

export function mountCreator(r: Router, h: CreatorHost) {
  const all = new Map<string, Making>(); const share = new FairUse(MEMBER.each, MEMBER.all, 'creations'); const small = express.json({ limit: '200kb' }), B = '/core/create';
  const view = (id: string, m: Making) => ({ ok: true, id, state: m.state, doing: m.doing, steps: m.staff ? m.steps : [], version: m.version, look: m.look ?? null, problem: m.error ? (m.staff || m.plain ? m.error : SORRY) : null, ...(m.state === 'ready' && m.recipe ? { recipe: { title: m.recipe.title, summary: m.recipe.summary, code: m.recipe.code } } : {}) });
  const mine = (u: string, id: string) => { const m = all.get(id); return m && m.user === u ? m : null; };
  const work = (m: Making, doing: string, job: () => Promise<void>) => { m.state = 'working'; m.doing = doing; m.error = undefined; m.plain = false; m.at = Date.now(); void job().then(() => { m.state = 'ready'; }, (e) => { m.error = m.stop.signal.aborted ? 'Stopped.' : String(e?.message || e).slice(0, 400); m.plain = m.stop.signal.aborted || e?.refused === true; m.state = 'failed'; if (!m.staff && !m.version && !m.plain) share.back(m.user); }).finally(() => { m.doing = ''; }); };
  const sayTo = (m: Making) => (name: string, detail: string) => { if (m.steps.length < 60) m.steps.push({ name, detail: detail.slice(0, 200) }); };

  r.post(B, small, async (req, res) => {
    const u = await h.member(req, res); if (!u) return; const staff = h.isStaff(req); if (h.limited(`create:${u}`, 8)) return h.fail(res, 'Too many creations in a minute. Wait a moment.', 429); if (!h.ready()) return h.fail(res, staff ? 'No AI model is connected yet. Connect a free one under Prime Models.' : 'Prime cannot make things right now. Try again later.', 424);
    const request = text(req.body?.request, staff ? 6000 : 2400); if (request.length < 3) return h.fail(res, 'Say what should be made.'); const no = staff ? '' : unfit(request); if (no) return h.fail(res, no, 422);
    for (const [k, m] of all) if (Date.now() - m.at > KEEP || all.size > 150) all.delete(k); if ([...all.values()].filter((m) => m.user === u && m.state === 'working').length >= TOGETHER) return h.fail(res, 'Three things are being made already. One of them has to finish first.', 429);
    if (!staff) {
      const busy = [...all.values()].filter((m) => !m.staff && m.state === 'working'); if (busy.some((m) => m.user === u)) return h.fail(res, 'Prime is still making your last one. Wait until it is finished.', 429); if (busy.length >= MEMBER.atOnce) return h.fail(res, 'Prime is making things for several members right now. Try again in a few minutes.', 429);
      const none = share.take(u); if (none) return h.fail(res, none, 429);
    }
    const id = crypto.randomUUID(); const m: Making = { user: u, at: Date.now(), request, state: 'working', doing: '', steps: [], version: 0, staff, wishes: 0, stop: new AbortController(), rounds: 0 }; all.set(id, m); const t = { team: h.team(), say: sayTo(m), signal: m.stop.signal };
    work(m, wantsPicture(request) ? 'Describing the picture' : 'Thinking it through and writing the program', async () => { m.recipe = wantsPicture(request) ? await pictureRecipe(request, t) : await writeRecipe({ request }, t); m.version++; }); res.json(view(id, m));
  });
  r.get(`${B}/:id`, async (req, res, next) => { if (!/^[0-9a-f-]{36}$/.test(String(req.params.id))) return next(); const u = await h.member(req, res); if (!u) return; const m = mine(u, String(req.params.id)); if (!m) return h.fail(res, 'This creation is no longer open. Start it again.', 404); res.setHeader('Cache-Control', 'no-store'); res.json(view(String(req.params.id), m)); });
  /** What the browser measured, what a person wants different, or a picture to look at. */
  r.post(`${B}/:id/next`, express.json({ limit: '1500kb' }), async (req, res) => {
    const u = await h.member(req, res); if (!u) return; const id = String(req.params.id), m = mine(u, id); if (!m?.recipe) return h.fail(res, 'This creation is no longer open. Start it again.', 404); if (m.state === 'working') return h.fail(res, 'It is still being worked on.', 409);
    const wish = text(req.body?.wish, 2000), findings = list(req.body?.problems), look = String(req.body?.look || ''); const base = m.recipe; const t = { team: h.team(), say: sayTo(m), signal: m.stop.signal };
    if (look) { if (!/^[A-Za-z0-9+/=]{800,1400000}$/.test(look)) return h.fail(res, 'The picture could not be read.'); m.look = null; work(m, 'Looking at the result', async () => { m.look = await lookAt(m.request, base.summary, look, { ...t, writer: base, moments: req.body?.moments === true }).catch(() => null); if (m.look) sayTo(m)('Looked at it', `${m.look.score} of 10${m.look.problems.length ? `: ${m.look.problems[0]}` : ''}`); }); return res.json(view(id, m)); }
    if (!wish && !findings.length) return h.fail(res, 'Say what should change.'); if (wish) { const no = m.staff ? '' : unfit(wish); if (no) return h.fail(res, no, 422); if (!m.staff && ++m.wishes > MEMBER.wishes) return h.fail(res, `This one has been changed ${MEMBER.wishes} times. Ask Prime for a new one.`, 429); m.rounds = 0; m.request = `${m.request}\nLater wish: ${wish}`.slice(0, 7000); } if (++m.rounds > (m.staff ? ROUNDS : MEMBER.rounds)) return h.fail(res, 'This has been corrected many times. Start again with other words.', 429);
    work(m, wish ? 'Changing it' : 'Correcting it', async () => { m.recipe = await writeRecipe({ request: m.request, base, findings, wish }, t); m.version++; }); res.json(view(id, m));
  });
  r.post(`${B}/:id/stop`, async (req, res) => { const u = await h.member(req, res); if (!u) return; const m = mine(u, String(req.params.id)); if (m) { m.stop.abort(); all.delete(String(req.params.id)); } res.json({ ok: true }); });
  // Who is asking is settled before the file is taken in, so nobody else can fill the server's memory.
  r.post(`${B}/:id/file`, async (req, res, next) => { const u = await h.staff(req, res); if (u) { res.locals.maker = u; next(); } }, express.raw({ type: () => true, limit: '26mb' }), async (req, res) => {
    const u = String(res.locals.maker); if (h.limited(`cfile:${u}`, 120)) return h.fail(res, 'Too many files in a minute.', 429); const m = mine(u, String(req.params.id)); if (!m) return h.fail(res, 'This creation is no longer open.', 404);
    try { const a = await h.artifacts().put(u, { name: text(req.query.name, 120), data: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), kind: 'creation', description: `${m.recipe?.title ?? 'Creation'}: ${m.request.slice(0, 200)}` }); res.json({ ok: true, file: { id: a.id, name: a.name, size: a.size } }); } catch (e) { h.fail(res, e, 422); }
  });
  /** One picture from the owner's own free service. 404 means "none connected", and the browser asks the public service itself. */
  r.post(`${B}/picture`, small, async (req, res) => {
    const u = await h.staff(req, res); if (!u) return; if (h.limited(`cpic:${u}`, 20)) return h.fail(res, 'Too many pictures in a minute.', 429); const key = h.keys().own(PICTURES); if (!key) return h.fail(res, 'No own picture service.', 404);
    const b = await ownPicture(key, text(req.body?.prompt, 2000), h.fetch).catch(() => null); if (!b) return h.fail(res, 'The own picture service did not answer.', 502); res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Cache-Control', 'no-store'); res.end(b);
  });
  r.get(`${B}/pictures`, async (req, res) => { const u = await h.staff(req, res); if (!u) return; res.json({ ok: true, own: !!h.keys().own(PICTURES) }); });
  r.post(`${B}/pictures`, small, async (req, res) => {
    const u = await h.staff(req, res); if (!u) return; if (h.limited(`ckey:${u}`, 6)) return h.fail(res, 'Too many tries. Wait a minute.', 429); if (req.body?.remove === true) { await h.keys().remove(PICTURES); return res.json({ ok: true, own: false }); }
    const account = text(req.body?.account, 60), token = text(req.body?.token, 300); if (!/^[0-9a-f]{32}$/i.test(account)) return h.fail(res, 'The account ID has 32 letters and digits. Copy it from the Workers AI page.', 422); if (!/^\S{30,300}$/.test(token)) return h.fail(res, 'The token looks incomplete. Copy it again.', 422);
    const b = await ownPicture(`${account}:${token}`, 'a single gold coin on dark velvet, soft studio light', h.fetch).catch(() => null); if (!b) return h.fail(res, 'The service did not make a test picture with this account ID and token. Check that the token was made with the Workers AI template.', 422);
    try { await h.keys().set(PICTURES, `${account}:${token}`); res.json({ ok: true, own: true }); } catch (e) { h.fail(res, e, 500); }
  });
}
