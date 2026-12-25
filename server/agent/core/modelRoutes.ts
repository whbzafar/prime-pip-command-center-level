import express, { type Request, type Response, type Router } from 'express';
import type { ModelRouter } from './modelRouter.js';
import { checkKey, currentModel, PROVIDERS, refreshModels } from './providers.js';
import { keyProblem, type ModelKeys } from './modelKeys.js';
import { council } from './brain.js';
import { FairUse } from './fairUse.js';
import type { ModelTeam } from './modelTeam.js';

/** The models Prime can use, in plain words. `id` is the router's id; the exact version in use comes from the service's own list. */
export const MODELS: { id: string; name: string; maker: string; good: string; needs: 'google' | 'groq' | 'openrouter'; repo?: string }[] = [
  { id: 'gemini:gemini-helium', name: 'Gemini Helium', maker: 'Google', good: 'Finished work, hard questions, pictures and long documents', needs: 'google' },
  { id: 'gemini:gemma-4-31b-it', name: 'Gemma 4 31B', maker: 'Google', good: 'Everyday questions and pictures', needs: 'google', repo: 'https://github.com/google-deepmind/gemma' },
  { id: 'groq:openai/gpt-oss-120b', name: 'GPT-OSS 120B', maker: 'OpenAI', good: 'Reasoning and maths, very fast', needs: 'groq', repo: 'https://github.com/openai/gpt-oss' },
  { id: 'groq:openai/gpt-oss-20b', name: 'GPT-OSS 20B', maker: 'OpenAI', good: 'Quick, simple tasks', needs: 'groq', repo: 'https://github.com/openai/gpt-oss' },
  { id: 'groq:qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', maker: 'Alibaba', good: 'Many languages and code', needs: 'groq', repo: 'https://github.com/QwenLM' },
  { id: 'openrouter:z-ai/glm-5.3:free', name: 'GLM 5.3', maker: 'Z.ai', good: 'Coding and long tasks', needs: 'openrouter', repo: 'https://github.com/zai-org' },
  { id: 'openrouter:particle-ai/particle-1:free', name: 'Particle-1', maker: 'Particle AI', good: 'Long tasks, code and pictures', needs: 'openrouter' },
  { id: 'openrouter:nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra', maker: 'NVIDIA', good: 'The largest one: deep reasoning', needs: 'openrouter', repo: 'https://github.com/NVIDIA-NeMo/Nemotron' },
  { id: 'openrouter:nvidia/nemotron-3.5-super-vl:free', name: 'Nemotron 3.5 Super VL', maker: 'NVIDIA', good: 'Reading charts and screenshots', needs: 'openrouter', repo: 'https://github.com/NVIDIA-NeMo/Nemotron' },
  { id: 'openrouter:recursive/flint-v1.1:free', name: 'Flint 1.1', maker: 'Recursive', good: 'Writing and fixing code', needs: 'openrouter' },
];
/** Earlier Google models with a free allowance of their own. They take over when the newest one is busy or used up. */
export const STAND_INS: typeof MODELS = [['gemini-4-hydrogen', 'Gemini 4 Hydrogen'], ['gemini-3.8-flash', 'Gemini 3.8 Flash'], ['gemini-3.6-flash', 'Gemini 3.6 Flash'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'], ['gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite']]
  .map(([id, name]) => ({ id: `gemini:${id}`, name, maker: 'Google', good: /lite/.test(id) ? 'Fast helper: planning and reviews' : 'Takes over when Gemini Helium is busy or used up', needs: 'google' as const }));
const LIMITS: Record<string, string> = {
  google: 'Free allowance per model, set by Google. On the free plan Google may use what you send to improve its products.',
  groq: 'Free: about 100 questions a day for each model. No card needed.',
  openrouter: 'Free: 50 questions a day in total. No card needed.',
};
interface Host { router: () => ModelRouter; /** Which job each model has in Prime Pro, and the marks its work got. */ team?: () => ModelTeam; keys: () => ModelKeys; staff: (req: Request, res: Response) => Promise<string>; member: (req: Request, res: Response) => Promise<string>; isStaff: (req: Request) => boolean; limited: (k: string, n: number) => boolean; fail: (res: Response, e: unknown, code?: number) => unknown; googleReady: () => boolean; fetch?: typeof fetch }

export function modelReport(h: Pick<Host, 'router' | 'keys' | 'googleReady' | 'team'>) {
  const work = new Map((h.team?.().report() ?? []).map((x) => [x.id, x]));
  const live = new Map(h.router().capabilities().map((c) => [c.id, c])); const env = h.keys().settings();
  const row = (m: (typeof MODELS)[number]) => {
    const c = live.get(m.id); const p = PROVIDERS.find((x) => x.id === m.needs); const fm = p?.models.find((x) => `${p.id}:${x.id}` === m.id); const now = p && fm ? currentModel(p, fm) : m.id.slice(m.id.indexOf(':') + 1);
    const hasKey = m.needs === 'google' ? h.googleReady() : !!(p?.keyEnv && env[p.keyEnv]); const s = c?.stats;
    return { ...m, state: c ? 'ready' as const : hasKey ? 'not_offered' as const : 'needs_key' as const, version: now, vision: !!c?.vision, answered: s ? s.calls - s.fails : 0, failed: s?.fails ?? 0, avgMs: s && s.calls ? Math.round(s.ms / s.calls) : null, jobs: work.get(m.id)?.jobs ?? [], marks: work.get(m.id)?.marks ?? [], lastProblem: s?.last && s.lastAt && Date.now() - s.lastAt < 3_600_000 ? s.last : null, restsFor: c ? Math.ceil(h.router().restLeft(m.id) / 1000) : 0 };
  };
  const models = MODELS.map(row);
  const providers = [{ id: 'google', label: 'Google', source: h.googleReady() ? 'server' as const : null, signup: 'https://aistudio.google.com/apikey', limit: LIMITS.google, canAdd: false }, ...PROVIDERS.filter((p) => p.suggest).map((p) => ({ id: p.id, label: p.label, source: h.keys().source(p.id), signup: p.signup, limit: LIMITS[p.id], canAdd: true }))]
    .map((p) => ({ ...p, unlocks: MODELS.filter((m) => m.needs === p.id).map((m) => m.name) }));
  return { ready: models.filter((m) => m.state === 'ready').length, total: MODELS.length, /** Every connected model, a local one included. */ connected: live.size, models, standIns: STAND_INS.map(row).filter((m) => m.state === 'ready'), providers };
}

/** Owner only. Keys go in and are never sent back out. */
export function mountModels(r: Router, host: Host) {
  // Members never see which companies are behind Prime: every answer passes through brand.ts, which hides the names. The owner has to see them here
  // to connect the right key, so only these routes, and only after the owner check, answer without that filter.
  const h: Host = { ...host, staff: async (req, res) => { const u = await host.staff(req, res); if (u) res.json = express.response.json.bind(res) as Response['json']; return u; } };
  const json = express.json({ limit: '24kb' }); const B = '/core/models'; const share = new FairUse(5, 25, 'questions to all models');
  r.get(B, async (req, res) => { const u = await h.staff(req, res); if (!u) return; res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, ...modelReport(h) }); });
  r.post(`${B}/key`, json, async (req, res) => {
    const u = await h.staff(req, res); if (!u) return; if (h.limited(`mkey:${u}`, 8)) return h.fail(res, 'Too many tries. Wait a minute.', 429);
    const p = PROVIDERS.find((x) => x.id === String(req.body?.provider || '') && x.suggest); if (!p) return h.fail(res, 'Unknown service.');
    const key = String(req.body?.key || '').trim(); const bad = keyProblem(p.id, key); if (bad) return h.fail(res, bad, 422);
    const check = await checkKey(p, key, h.fetch); if (check === 'refused') return h.fail(res, `${p.label} did not accept this key. Create a new one and paste it again.`, 422);
    try { await h.keys().set(p.id, key); } catch (e) { return h.fail(res, e, 500); }
    await refreshModels(p, h.keys().settings, h.fetch);
    res.json({ ok: true, note: check === 'ok' ? `${p.label} is connected.` : `The key was saved, but ${p.label} could not be reached to check it. Press Test on a model.`, ...modelReport(h) });
  });
  r.delete(`${B}/key/:provider`, async (req, res) => { const u = await h.staff(req, res); if (!u) return; try { await h.keys().remove(String(req.params.provider)); res.json({ ok: true, ...modelReport(h) }); } catch (e) { h.fail(res, e, 500); } });
  r.post(`${B}/test`, json, async (req, res) => {
    const u = await h.staff(req, res); if (!u) return; if (h.limited(`mtest:${u}`, 20)) return h.fail(res, 'Too many tests. Wait a minute.', 429);
    const m = [...MODELS, ...STAND_INS].find((x) => x.id === String(req.body?.id || '')); if (!m) return h.fail(res, 'Unknown model.'); const t = Date.now();
    try { const a = await h.router().route({ prompt: 'What is 17 + 25? Reply with the number only.', difficulty: 'easy', only: [m.id] }); res.json({ ok: true, works: /\b42\b/.test(a.text), ms: Date.now() - t }); }
    catch (e: any) { const why = String(e?.message || e); res.json({ ok: true, works: false, ms: Date.now() - t, why: /No model can serve/.test(why) ? 'It is resting after reaching its free limit, or it is not connected.' : /HTTP 429|RESOURCE_EXHAUSTED/.test(why) ? 'Its free limit is used up for now.' : /HTTP 40[13]/.test(why) ? 'The key was refused.' : why.replace(/^All models failed: /, '').slice(0, 200) }); }
  });
  /** Everybody with access may ask all models at once, inside Ask Prime. Only the owner is told which models answered. */
  r.post('/core/council', json, async (req, res) => {
    const u = await host.member(req, res); if (!u) return; const staff = h.isStaff(req); if (h.limited(`council:${u}`, 5)) return h.fail(res, 'Too many questions for all models at once. Wait a minute.', 429);
    const q = String(req.body?.question || '').trim().slice(0, staff ? 6000 : 3000); if (q.length < 3) return h.fail(res, 'Write a question.');
    if (!staff) {
      const full = share.take(u); if (full) return h.fail(res, full, 429);
      try { const a = await council(h.router(), q); return void res.json({ ok: true, text: a.text, agreement: a.agreement, differences: a.differences, answered: a.voices.filter((v) => v.text).length }); }
      catch { share.back(u); return h.fail(res, 'Prime could not get enough answers just now. Please try again in a few minutes.', 503); }
    }
    if (!(await h.staff(req, res))) return;
    try { const a = await council(h.router(), q); const name = (id: string) => [...MODELS, ...STAND_INS].find((m) => m.id === id)?.name ?? id.slice(id.indexOf(':') + 1); res.json({ ok: true, ...a, writer: name(a.writer), voices: a.voices.map((v) => ({ ...v, model: name(v.model) })) }); } catch (e) { h.fail(res, e, 503); }
  });
}
