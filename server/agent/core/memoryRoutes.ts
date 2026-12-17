import crypto from 'crypto';
import path from 'path';
import type { Request, Response, Router } from 'express';
import { MemoryVault } from './memoryVault.js';
import { validateMemoryScript, LIMITS, type MemoryScript } from './memoryScript.js';
import { interview, type PhotoInfo } from './memoryInterview.js';
import { makeFilm, cleanPhoto, cleanAudio, ffmpegOk } from './memoryFilm.js';
import { narrationEngine } from './videoMaker.js';
import { chromiumPath } from './pdfEngine.js';

/**
 * MEMORY STUDIO routes (/api/agent/core/memory/*). Everything is behind sign-in, rate limits and per-person isolation.
 * Private by default: no AI is called unless the person turns it on for that memory; photos reach a vision model only with a second opt-in.
 */
export interface MemoryHelpers {
  member: (req: Request, res: Response) => Promise<string>;
  limited: (key: string, perMin: number) => boolean;
  fail: (res: Response, e: any, code?: number) => unknown;
  startMedia: (u: string, kind: string, title: string, fn: (say: (n: string, d: string) => void, jc: any) => Promise<unknown>) => Promise<string>;
  busy: () => boolean;
  router: () => any;
  modelReady: (vision?: boolean) => boolean;
  dataDir: () => string;
}
interface Meta { created: number; title: string; consent: { own: true; ai: boolean; photosToAi: boolean; at: number } }
interface PhotoRec { id: string; label: string; width: number; height: number }
interface Review { [sceneId: string]: { mark: 'right' | 'partly' | 'wrong' | 'missing'; note?: string } }
interface FilmInfo { at: number; seconds: number; checks: Array<{ name: string; ok: boolean; detail: string }>; scenesUsed: string[]; scenesSkipped: Array<{ id: string; why: string }>; narrated: boolean; notes: string[]; scriptHash?: string }
interface State { story: string; answers: Array<{ q: string; a: string }>; photos: PhotoRec[]; script: MemoryScript | null; questions: string[]; review: Review; voices: Record<string, { seconds: number }>; engine: string; notes: string[]; film: FilmInfo | null }
const MAX_PHOTOS = 12, MAX_MEMORIES = 30, MAX_STORY = 8000, MAX_ANSWER = 1200;
const emptyState = (): State => ({ story: '', answers: [], photos: [], script: null, questions: [], review: {}, voices: {}, engine: '', notes: [], film: null });
const ID = /^[0-9a-f-]{36}$/, PID = /^p[0-9a-f]{8}$/;

export function mountMemory(r: Router, h: MemoryHelpers): { vault: () => MemoryVault } {
  let vault: MemoryVault | null = null; const V = () => (vault ??= new MemoryVault(path.join(h.dataDir(), 'memory-vault')));
  const timer = setInterval(() => { try { V().sweep(); } catch { /* next time */ } }, 30 * 60_000); timer.unref?.();
  const filming = new Set<string>(); const B = '/core/memory';
  const gate = async (req: Request, res: Response, perMin = 60): Promise<string> => { const u = await h.member(req, res); if (!u) return ''; if (h.limited(`mem:${u}:${req.method}:${req.route?.path || ''}`, perMin)) { h.fail(res, 'Too many requests in a minute.', 429); return ''; } return u; };
  const owned = (u: string, id: string, res: Response): boolean => { if (!ID.test(id) || !V().exists(u, id)) { h.fail(res, 'That memory was not found. Unapproved drafts are removed after 24 hours.', 404); return false; } return true; };
  const st = (u: string, id: string) => V().getJson<State>(u, id, 'state') ?? emptyState(); const save = (u: string, id: string, s: State) => V().putJson(u, id, 'state', s);
  const meta = (u: string, id: string) => V().getJson<Meta>(u, id, 'meta'); const userText = (s: State) => [s.story, ...s.answers.map((a) => a.a)].join('\n');
  const photoRecs = (s: State): PhotoInfo[] => s.photos.map((p) => ({ id: p.id, label: p.label }));
  const view = (u: string, id: string) => { const s = st(u, id), m = meta(u, id); const info = V().list(u).find((x) => x.id === id); return { id, draft: !!info?.draft, expiresAt: info?.draft ? info.updatedAt + 24 * 3600_000 : null, title: s.script?.title || m?.title || 'A memory', consent: m?.consent, story: s.story, answers: s.answers, photos: s.photos, script: s.script, questions: s.questions, review: s.review, voices: s.voices || {}, engine: s.engine, notes: s.notes, film: s.film, hasFilm: V().has(u, id, 'film') }; };

  r.get(`${B}/status`, async (req, res) => { const u = await gate(req, res); if (!u) return; res.json({ ok: true, ai: h.modelReady(), vision: h.modelReady(true), ffmpeg: await ffmpegOk(), chromium: !!chromiumPath(), narration: !!(await narrationEngine()), limits: { photos: MAX_PHOTOS, scenes: LIMITS.scenes, story: MAX_STORY, memories: MAX_MEMORIES, draftHours: 24 }, storage: { usedMb: Math.round(V().usedBytes(u) / 1048576 * 10) / 10 }, encryption: 'AES-256-GCM at rest on the server (not end-to-end).' }); });

  r.get(`${B}/list`, async (req, res) => { const u = await gate(req, res); if (!u) return; try { res.json({ ok: true, memories: V().list(u).map((x) => { const s = st(u, x.id); return { id: x.id, draft: x.draft, updatedAt: x.updatedAt, expiresAt: x.draft ? x.updatedAt + 24 * 3600_000 : null, title: s.script?.title || meta(u, x.id)?.title || 'A memory', photos: s.photos.length, hasFilm: V().has(u, x.id, 'film') }; }) }); } catch (e) { h.fail(res, e, 500); } });

  r.post(`${B}/new`, async (req, res) => {
    const u = await gate(req, res, 20); if (!u) return; const b = req.body || {};
    if (b.consentOwn !== true) return h.fail(res, 'Please confirm these photos and words are yours to use (or you have permission from the people in them).', 422);
    const ai = b.mode === 'ai' && b.consentAi === true; if (b.mode === 'ai' && !ai) return h.fail(res, 'To use AI help you must agree that your words are sent to the AI provider this server uses.', 422);
    const photosToAi = ai && b.consentPhotosToAi === true; if (V().list(u).length >= MAX_MEMORIES) return h.fail(res, 'You have reached the limit of memories. Delete one first.', 422);
    try { const id = V().create(u); V().putJson(u, id, 'meta', { created: Date.now(), title: 'A memory', consent: { own: true, ai, photosToAi, at: Date.now() } } as Meta); save(u, id, emptyState()); res.json({ ok: true, id, ai, photosToAi }); } catch (e) { h.fail(res, e, 500); }
  });

  r.get(`${B}/:id`, async (req, res) => { const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; try { res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, memory: view(u, id) }); } catch (e) { h.fail(res, e, 500); } });

  r.post(`${B}/:id/photo`, async (req, res) => {
    const u = await gate(req, res, 30); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; const s = st(u, id);
    if (s.photos.length >= MAX_PHOTOS) return h.fail(res, `At most ${MAX_PHOTOS} photos per memory.`, 422); const raw = String(req.body?.dataBase64 || '').replace(/^data:[^,]+,/, ''); if (!raw || raw.length > 22_000_000) return h.fail(res, 'Send one photo (JPEG, PNG or WebP, at most 15 MB).', 422);
    try { const c = await cleanPhoto(Buffer.from(raw, 'base64')); const pid = 'p' + crypto.randomBytes(4).toString('hex'); V().put(u, id, 'photo-' + pid, c.jpg); const label = String(req.body?.label || '').replace(/\s+/g, ' ').trim().slice(0, 160); s.photos.push({ id: pid, label, width: c.width, height: c.height }); save(u, id, s); res.json({ ok: true, photo: s.photos[s.photos.length - 1] }); } catch (e) { h.fail(res, e, 422); }
  });
  r.get(`${B}/:id/photo/:pid`, async (req, res) => { const u = await gate(req, res, 240); if (!u) return; const id = String(req.params.id), pid = String(req.params.pid); if (!owned(u, id, res) || !PID.test(pid)) return h.fail(res, 'Not found.', 404); try { const b = V().get(u, id, 'photo-' + pid); if (!b) return h.fail(res, 'Not found.', 404); res.setHeader('Cache-Control', 'no-store'); res.type('image/jpeg').send(b); } catch (e) { h.fail(res, e, 500); } });
  r.put(`${B}/:id/photo/:pid`, async (req, res) => { const u = await gate(req, res); if (!u) return; const id = String(req.params.id), pid = String(req.params.pid); if (!owned(u, id, res)) return; const s = st(u, id); const p = s.photos.find((x) => x.id === pid); if (!p) return h.fail(res, 'Not found.', 404); p.label = String(req.body?.label || '').replace(/\s+/g, ' ').trim().slice(0, 160); save(u, id, s); res.json({ ok: true, photo: p }); });
  r.delete(`${B}/:id/photo/:pid`, async (req, res) => { const u = await gate(req, res); if (!u) return; const id = String(req.params.id), pid = String(req.params.pid); if (!owned(u, id, res)) return; if (!PID.test(pid)) return h.fail(res, 'Not found.', 404); const s = st(u, id); s.photos = s.photos.filter((x) => x.id !== pid); if (s.script) for (const sc of s.script.scenes) if (sc.photoId === pid) delete sc.photoId; V().del(u, id, 'photo-' + pid); save(u, id, s); res.json({ ok: true }); });

  r.put(`${B}/:id/story`, async (req, res) => {
    const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; const s = st(u, id); const b = req.body || {};
    if (typeof b.story === 'string') s.story = b.story.slice(0, MAX_STORY); if (Array.isArray(b.answers)) s.answers = b.answers.slice(0, 40).map((x: any) => ({ q: String(x?.q || '').slice(0, 220), a: String(x?.a || '').slice(0, MAX_ANSWER) })).filter((x: any) => x.q && x.a.trim());
    save(u, id, s); res.json({ ok: true, chars: userText(s).length });
  });

  /** Reads the story, answers and photo labels and drafts the memory script. Replaces the current draft script. */
  r.post(`${B}/:id/interview`, async (req, res) => {
    const u = await gate(req, res, 12); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; const s = st(u, id); const m = meta(u, id);
    if (userText(s).trim().length < 12) return h.fail(res, 'Write or say a little about the memory first (a few sentences is enough).', 422);
    const wantAi = req.body?.useAi === true && !!m?.consent.ai; const wantPhotos = wantAi && req.body?.sendPhotos === true && !!m?.consent.photosToAi && h.modelReady(true) && s.photos.length > 0;
    try {
      const images = wantPhotos ? s.photos.slice(0, 4).map((p) => V().get(u, id, 'photo-' + p.id)!.toString('base64')) : undefined;
      const out = await interview({ story: s.story, answers: s.answers, photos: photoRecs(s), script: s.script || undefined }, wantAi && h.modelReady() ? h.router() : null, { useAi: wantAi, images });
      const v = validateMemoryScript(out.script, { userText: userText(s), photoIds: s.photos.map((p) => p.id), humanEdit: false }); if (!v.ok || !v.script) return h.fail(res, v.errors[0] || 'A script could not be made from that. Add more detail.', 422);
      s.script = v.script; s.questions = out.questions; s.engine = out.engine; s.notes = [...out.notes, ...v.notes].slice(0, 12); s.film = null; V().del(u, id, 'film'); V().del(u, id, 'thumb'); save(u, id, s);
      V().putJson(u, id, 'meta', { ...(m as Meta), title: v.script.title }); res.json({ ok: true, memory: view(u, id), usedAi: out.ai, sentPhotos: wantPhotos });
    } catch (e) { h.fail(res, e, 500); }
  });

  /** The person's own edits. Their declared sources are kept; suggestions stay capped at low confidence. */
  r.put(`${B}/:id/script`, async (req, res) => {
    const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; const s = st(u, id);
    const v = validateMemoryScript(req.body?.script, { userText: userText(s), photoIds: s.photos.map((p) => p.id), humanEdit: true }); if (!v.ok || !v.script) return res.status(422).json({ ok: false, error: v.errors[0], problems: v.errors });
    s.script = v.script; s.film = null; V().del(u, id, 'film'); V().del(u, id, 'thumb'); save(u, id, s); res.json({ ok: true, memory: view(u, id), notes: v.notes });
  });

  const makeIt = async (u: string, id: string, opts: { narrate: boolean }) => {
    filming.add(u + id); const taskId = await h.startMedia(u, 'memory-film', 'Memory film', async (say) => {
      try {
        const s = st(u, id); if (!s.script) throw new Error('There is no memory script yet.'); const photos = new Map<string, Buffer>(); for (const p of s.photos) { const b = V().get(u, id, 'photo-' + p.id); if (b) photos.set(p.id, b); }
        const voices = new Map<string, Buffer>(); for (const sc of s.script.scenes) if (s.voices?.[sc.id]) { const b = V().get(u, id, 'voice-' + sc.id); if (b) voices.set(sc.id, b); }
        say('Start', `${s.script.scenes.length} scene(s), ${photos.size} photo(s), ${voices.size} of your recordings`); const f = await makeFilm(s.script, photos, { voices, narrate: opts.narrate, say: (t) => say('Film', t), maxMs: 7 * 60_000 });
        if (f.mp4.length > 24 * 1024 * 1024) throw new Error('The film came out too large. Use fewer or shorter scenes.');
        V().put(u, id, 'film', f.mp4); if (f.thumb.length) V().put(u, id, 'thumb', f.thumb); V().put(u, id, 'srt', Buffer.from(f.srt, 'utf8')); V().putJson(u, id, 'prov', f.provenance);
        const fresh = st(u, id); fresh.film = { at: Date.now(), seconds: f.seconds, checks: f.checks, scenesUsed: f.scenesUsed, scenesSkipped: f.scenesSkipped, narrated: f.narrated, notes: f.notes }; save(u, id, fresh);
        return { seconds: f.seconds, checks: f.checks, scenesUsed: f.scenesUsed, scenesSkipped: f.scenesSkipped, narrated: f.narrated, notes: f.notes, allChecksOk: f.checks.every((c) => c.ok) };
      } finally { filming.delete(u + id); }
    }); return taskId;
  };
  const filmGuard = async (req: Request, res: Response) => { const u = await gate(req, res, 8); if (!u) return null; const id = String(req.params.id); if (!owned(u, id, res)) return null; if (filming.has(u + id)) { h.fail(res, 'This film is already being made.', 409); return null; } if (h.busy()) { h.fail(res, 'The media engine is busy; try again in a minute.', 429); return null; } if (!st(u, id).script) { h.fail(res, 'Make the memory script first.', 422); return null; } return { u, id }; };
  r.post(`${B}/:id/film`, async (req, res) => { const g = await filmGuard(req, res); if (!g) return; try { const taskId = await makeIt(g.u, g.id, { narrate: req.body?.narrate === true }); res.json({ ok: true, taskId }); } catch (e) { filming.delete(g.u + g.id); h.fail(res, e, 500); } });
  /** Marks one scene for a different take (another camera move) and optionally swaps its photo or words, then re-makes the film. */
  r.post(`${B}/:id/scene/:sid/regenerate`, async (req, res) => {
    const g = await filmGuard(req, res); if (!g) return; const s = st(g.u, g.id); const sc = s.script!.scenes.find((x) => x.id === String(req.params.sid)); if (!sc) return h.fail(res, 'That scene was not found.', 404);
    const b = req.body || {}; const next = JSON.parse(JSON.stringify(s.script)) as MemoryScript; const t = next.scenes.find((x) => x.id === sc.id)!; t.variant = (t.variant || 0) + 1;
    if (typeof b.photoId === 'string') { if (b.photoId === '') delete t.photoId; else if (s.photos.some((p) => p.id === b.photoId)) t.photoId = b.photoId; }
    if (typeof b.caption === 'string' && b.caption.trim()) t.caption = b.caption.replace(/\s+/g, ' ').trim().slice(0, LIMITS.caption);
    const v = validateMemoryScript(next, { userText: userText(s), photoIds: s.photos.map((p) => p.id), humanEdit: true }); if (!v.ok || !v.script) return h.fail(res, v.errors[0], 422); s.script = v.script; save(g.u, g.id, s);
    try { const taskId = await makeIt(g.u, g.id, { narrate: s.film?.narrated === true }); res.json({ ok: true, taskId }); } catch (e) { filming.delete(g.u + g.id); h.fail(res, e, 500); }
  });
  r.put(`${B}/:id/review`, async (req, res) => {
    const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; const s = st(u, id); const ids = new Set((s.script?.scenes || []).map((x) => x.id)); const rv: Review = {};
    for (const [k, v] of Object.entries((req.body?.review || {}) as Record<string, any>)) if (ids.has(k) && ['right', 'partly', 'wrong', 'missing'].includes(v?.mark)) rv[k] = { mark: v.mark, note: String(v.note || '').slice(0, 300) || undefined };
    s.review = rv; save(u, id, s); res.json({ ok: true, review: rv });
  });

  const sendFile = (req: Request, res: Response, buf: Buffer, type: string, name?: string) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Accept-Ranges', 'bytes'); res.type(type); if (name) res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${name}"`);
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '')); if (m && (m[1] || m[2])) { let a = m[1] ? parseInt(m[1], 10) : Math.max(0, buf.length - parseInt(m[2], 10)); let z = m[1] && m[2] ? parseInt(m[2], 10) : buf.length - 1; z = Math.min(z, buf.length - 1); if (a > z || a >= buf.length) { res.status(416).setHeader('Content-Range', `bytes */${buf.length}`); return res.end(); } res.status(206).setHeader('Content-Range', `bytes ${a}-${z}/${buf.length}`); res.setHeader('Content-Length', String(z - a + 1)); return res.end(buf.subarray(a, z + 1)); }
    res.setHeader('Content-Length', String(buf.length)); return res.end(buf);
  };
  const asset = (name: string, type: string, file: string) => r.get(`${B}/:id/${name}`, async (req, res) => { const u = await gate(req, res, 240); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; try { const b = V().get(u, id, name === 'provenance' ? 'prov' : name); if (!b) return h.fail(res, 'Not made yet.', 404); sendFile(req, res, b, type, file); } catch (e) { h.fail(res, e, 500); } });
  asset('film', 'video/mp4', 'memory-reconstruction.mp4'); asset('thumb', 'image/jpeg', 'memory-thumbnail.jpg'); asset('srt', 'text/plain; charset=utf-8', 'memory-captions.srt'); asset('provenance', 'application/json', 'memory-provenance.json');

  /** Your own voice (or a recording you have the right to use) for one scene. Cleaned to mono audio, max 20 s. Never cloned or synthesised. */
  r.post(`${B}/:id/scene/:sid/voice`, async (req, res) => {
    const u = await gate(req, res, 20); if (!u) return; const id = String(req.params.id), sid = String(req.params.sid); if (!owned(u, id, res)) return; const s = st(u, id);
    if (!/^[a-z0-9_-]{1,24}$/.test(sid) || !s.script?.scenes.some((x) => x.id === sid)) return h.fail(res, 'That scene was not found. Save the script first.', 404);
    const raw = String(req.body?.dataBase64 || '').replace(/^data:[^,]+,/, ''); if (!raw || raw.length > 11_500_000) return h.fail(res, 'Send one recording (at most 8 MB).', 422);
    try { const c = await cleanAudio(Buffer.from(raw, 'base64')); V().put(u, id, 'voice-' + sid, c.wav); s.voices = { ...(s.voices || {}), [sid]: { seconds: c.seconds } }; s.film = null; V().del(u, id, 'film'); V().del(u, id, 'thumb'); save(u, id, s); res.json({ ok: true, seconds: c.seconds, memory: view(u, id) }); } catch (e) { h.fail(res, e, 422); }
  });
  r.delete(`${B}/:id/scene/:sid/voice`, async (req, res) => { const u = await gate(req, res); if (!u) return; const id = String(req.params.id), sid = String(req.params.sid); if (!owned(u, id, res)) return; if (!/^[a-z0-9_-]{1,24}$/.test(sid)) return h.fail(res, 'Not found.', 404); const s = st(u, id); delete s.voices?.[sid]; V().del(u, id, 'voice-' + sid); save(u, id, s); res.json({ ok: true, memory: view(u, id) }); });
  r.get(`${B}/:id/voice/:sid`, async (req, res) => { const u = await gate(req, res, 240); if (!u) return; const id = String(req.params.id), sid = String(req.params.sid); if (!owned(u, id, res)) return; if (!/^[a-z0-9_-]{1,24}$/.test(sid)) return h.fail(res, 'Not found.', 404); try { const b = V().get(u, id, 'voice-' + sid); if (!b) return h.fail(res, 'Not found.', 404); sendFile(req, res, b, 'audio/wav'); } catch (e) { h.fail(res, e, 500); } });

  r.post(`${B}/:id/approve`, async (req, res) => {
    const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!owned(u, id, res)) return; if (req.body?.confirm !== true) return h.fail(res, 'Please confirm that you want to keep this memory.', 422);
    if (!V().has(u, id, 'film')) return h.fail(res, 'Make the film first; you can only keep a memory you have watched.', 422); V().keep(u, id); res.json({ ok: true, memory: view(u, id) });
  });
  r.delete(`${B}/:id`, async (req, res) => { const u = await gate(req, res); if (!u) return; const id = String(req.params.id); if (!ID.test(id)) return h.fail(res, 'Not found.', 404); res.json({ ok: true, deleted: V().remove(u, id) }); });
  r.delete(B, async (req, res) => { const u = await gate(req, res, 6); if (!u) return; if (req.query.confirm !== 'delete-all-my-memories') return h.fail(res, 'Confirmation is missing.', 422); res.json({ ok: true, deleted: V().removeAll(u) }); });
  return { vault: V };
}
