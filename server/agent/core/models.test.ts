import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { ModelRouter, type ModelAdapter } from './modelRouter';
import { council } from './brain';
import { checkKey, currentModel, forgetCurrentModels, openAiCompatAdapter, PROVIDERS, refreshModels, registerFreeProviders } from './providers';
import { keyProblem, ModelKeys } from './modelKeys';
import { MODELS, mountModels, STAND_INS } from './modelRoutes';
import { primeModels } from './runtime';
import { brandScrub } from '../../util/brand';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mk-'));
const groq = PROVIDERS.find((p) => p.id === 'groq')!, or = PROVIDERS.find((p) => p.id === 'openrouter')!;
const reply = (v: unknown, status = 200, headers: Record<string, string> = {}) => new Response(typeof v === 'string' ? v : JSON.stringify(v), { status, headers });
afterEach(() => forgetCurrentModels());

describe('free models', () => {
  it('lists ten models, every one of them registered on the router', () => {
    const r = new ModelRouter(); const ids: string[] = []; registerFreeProviders({ register: (a) => { ids.push(a.id); r.register(a); } }, {});
    const all = new Set([...ids, ...primeModels.map(([m]) => `gemini:${m}`)]); expect(MODELS).toHaveLength(10); for (const m of [...MODELS, ...STAND_INS]) expect(all.has(m.id), m.id).toBe(true); expect(MODELS[0].id).toBe(`gemini:${primeModels[0][0]}`); expect([...all].join()).not.toMatch(/gemini-3\.[57]-flash(?!-lite)/); // Google only forwards these to other models
    expect(r.capabilities()).toEqual([]); expect(r.candidates({ prompt: 'x' })).toEqual([]); // no key: not offered, not tried
  });
  it('becomes usable the moment a key is added and stops when it is removed', async () => {
    const k = new ModelKeys(dir(), {}); const r = new ModelRouter(); registerFreeProviders(r, k.settings); expect(r.capabilities()).toHaveLength(0);
    await k.set('groq', 'gsk_aaaaaaaaaaaaaaaaaaaa'); expect(r.capabilities().map((c) => c.id)).toEqual(['groq:openai/gpt-oss-120b', 'groq:qwen/qwen3.8-27b', 'groq:openai/gpt-oss-20b']);
    await k.remove('groq'); expect(r.capabilities()).toHaveLength(0);
  });
  it('follows new versions of a model, skips paid ones and drops a family that is no longer free', async () => {
    const env = { OPENROUTER_API_KEY: 'k' }; const rows = [
      { id: 'z-ai/glm-5.3:free', created: 1, pricing: { prompt: '0', completion: '0' } }, { id: 'z-ai/glm-5.4:free', created: 2, pricing: { prompt: '0', completion: '0' } }, { id: 'z-ai/glm-6', created: 3, pricing: { prompt: '0.1', completion: '0.2' } },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', created: 1, pricing: { prompt: '0', completion: '0' } }];
    expect(await refreshModels(or, env, (async () => reply({ data: rows })) as any)).toBe(true);
    const m = (s: string) => or.models.find((x) => x.id.startsWith(s))!; expect(currentModel(or, m('z-ai/'))).toBe('z-ai/glm-5.4:free'); expect(currentModel(or, m('particle-ai/'))).toBeNull();
    let sent: any; const a = openAiCompatAdapter(or, m('z-ai/'), env, (async (_u: string, i: any) => { sent = JSON.parse(i.body); return reply({ choices: [{ message: { content: '<think>hmm</think>\nhi' } }] }); }) as any);
    expect(await a.complete({ prompt: 'q' })).toBe('hi'); expect(sent.model).toBe('z-ai/glm-5.4:free'); expect(openAiCompatAdapter(or, m('particle-ai/'), env).available!()).toBe(false);
    expect(await refreshModels(or, env, (async () => reply('down', 503)) as any)).toBe(false); expect(currentModel(or, m('z-ai/'))).toBe('z-ai/glm-5.4:free');
  });
  it('does not wait for a model that hangs: the next one answers, and the hanging one rests', async () => {
    const r = new ModelRouter(); let asked = 0; const model = (id: string, tier: 1 | 2 | 3, complete: () => Promise<string>): ModelAdapter => ({ id, provider: id, tier, local: false, contextTokens: 9000, vision: false, json: true, costPer1kUsd: 0, complete });
    r.register(model('hangs', 3, () => { asked++; return new Promise(() => undefined); })); r.register(model('works', 1, async () => 'ok')); const t = Date.now();
    const a = await r.route({ prompt: 'x', difficulty: 'hard', maxMs: 80 }); expect(a.model).toBe('works'); expect(a.attempts[0]).toMatchObject({ model: 'hangs', ok: false }); expect(a.attempts[0].error).toMatch(/no answer within/); expect(Date.now() - t).toBeLessThan(1500);
    await r.route({ prompt: 'x', difficulty: 'hard', maxMs: 80 }); expect(asked).toBe(1);
  });
  it('uses Groq models that have a list price, because its free plan covers them', async () => {
    const env = { GROQ_API_KEY: 'k' }; const rows = [{ id: 'openai/gpt-oss-120b', created: 5, active: true, pricing: { prompt: '0.00000033', completion: '0.00000071' } }, { id: 'openai/gpt-oss-20b', created: 5, active: false }, { id: 'qwen/qwen3.9-27b', created: 9, pricing: { prompt: '0.0000008', completion: '0.000004' } }, { id: 'qwen/qwen3.8-27b', created: 6 }];
    expect(await refreshModels(groq, env, (async () => reply({ data: rows })) as any)).toBe(true); expect(groq.models.map((x) => currentModel(groq, x))).toEqual(['openai/gpt-oss-120b', 'qwen/qwen3.9-27b', 'openai/gpt-oss-20b']); for (const x of groq.models) expect(openAiCompatAdapter(groq, x, env).available!()).toBe(true);
  });
  it('rests a model that reached its limit and goes on with another', async () => {
    const r = new ModelRouter(); let tries = 0; r.register(openAiCompatAdapter(groq, groq.models[0], { GROQ_API_KEY: 'k' }, (async () => { tries++; return reply('Rate limit reached: requests per day (RPD)', 429); }) as any));
    r.register({ id: 'b:1', provider: 'b', tier: 1, local: false, contextTokens: 9000, vision: false, json: true, costPer1kUsd: 0, complete: async () => 'ok' });
    for (let i = 0; i < 4; i++) expect((await r.route({ prompt: 'x', difficulty: 'hard' })).model).toBe('b:1'); expect(tries).toBe(1);
  });
  it('does not send long requests to a service that would refuse them', () => {
    const r = new ModelRouter(); registerFreeProviders(r, { GROQ_API_KEY: 'k', OPENROUTER_API_KEY: 'k' });
    expect(r.candidates({ prompt: 'x'.repeat(60_000), difficulty: 'hard' }).every((c) => c.provider === 'openrouter')).toBe(true);
  });
});

describe('keys', () => {
  it('stores keys encrypted, survives a restart, and restores from the second copy', async () => {
    const d = dir(); const env = { PRIMEPIPFX_SESSION_SECRET: 'a-long-enough-secret' }; const copy = new Map<string, string>(); const mirror = { get: async (k: string) => copy.get(k) ?? null, set: async (k: string, v: string) => void copy.set(k, v) };
    const k = new ModelKeys(d, env, mirror); await k.set('groq', 'gsk_SUPERSECRETSUPERSECRET');
    for (const f of fs.readdirSync(d)) expect(fs.readFileSync(path.join(d, f), 'utf8')).not.toMatch(/SUPERSECRET/); expect([...copy.values()].join()).not.toMatch(/SUPERSECRET/);
    expect(new ModelKeys(d, env).settings().GROQ_API_KEY).toBe('gsk_SUPERSECRETSUPERSECRET'); expect(new ModelKeys(d, { PRIMEPIPFX_SESSION_SECRET: 'another-long-secret-x' }).settings().GROQ_API_KEY).toBeUndefined();
    const fresh = new ModelKeys(dir(), env, mirror); expect(fresh.source('groq')).toBeNull(); await fresh.restore(); expect(fresh.source('groq')).toBe('page');
  });
  it('catches a wrong paste before sending it anywhere, and tells a refused key from an unreachable service', async () => {
    expect(keyProblem('groq', 'gsk_abcdefghijklmnop')).toBeNull(); expect(keyProblem('groq', 'sk-or-abcdefghijklmnop')).toMatch(/gsk_/); expect(keyProblem('openrouter', 'gsk_abcdefghijklmnop')).toMatch(/sk-or-/); expect(keyProblem('groq', 'gsk_ab cd')).toMatch(/complete key/);
    expect(await checkKey(groq, 'k', (async () => reply('', 401)) as any)).toBe('refused'); expect(await checkKey(groq, 'k', (async () => { throw new Error('x'); }) as any)).toBe('unreachable'); expect(await checkKey(groq, 'k', (async () => reply({ data: [] })) as any)).toBe('ok');
  });
  it('adds a key through the page without ever sending one back, for the owner only', async () => {
    const k = new ModelKeys(dir(), {}); const r = new ModelRouter(); const net = (async (u: string, i: any) => String(u).endsWith('/chat/completions') ? reply({ choices: [{ message: { content: '42' } }] }) : i.headers.Authorization.includes('BAD') ? reply('', 401) : reply({ data: groq.models.map((m) => ({ id: m.id, created: 1 })) })) as any;
    registerFreeProviders(r, k.settings, net); let owner = true; const app = express();
    app.use((_q, res, next) => { const send = res.json.bind(res); res.json = ((b: any) => send(brandScrub(b))) as any; next(); }); // as in server.ts
    mountModels(app as any, { router: () => r, keys: () => k, staff: async (_q, s) => { if (owner) return 'wahab'; s.status(403).json({ ok: false }); return ''; }, member: async () => (owner ? 'wahab' : 'ali'), isStaff: () => owner, limited: () => false, fail: (s, e: any, c = 400) => s.status(c).json({ ok: false, error: String(e?.message || e) }), googleReady: () => false, fetch: net });
    const srv = app.listen(0); await new Promise((d) => srv.once('listening', d)); const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/core`;
    const call = (m: string, u: string, b?: unknown) => fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(async (x) => ({ s: x.status, t: await x.text() }));
    expect(JSON.parse((await call('GET', '/models')).t)).toMatchObject({ ready: 0, total: 10 });
    expect(await call('POST', '/models/key', { provider: 'groq', key: 'gsk_BADBADBADBADBADBAD' })).toMatchObject({ s: 422 }); expect(k.source('groq')).toBeNull();
    expect((await call('POST', '/models/key', { provider: 'groq', key: 'sk-or-aaaaaaaaaaaaaaaa' })).t).toContain('Copy the key from console.groq.com/keys');
    const ok = await call('POST', '/models/key', { provider: 'groq', key: 'gsk_GOODGOODGOODGOOD12' }); expect(JSON.parse(ok.t)).toMatchObject({ ready: 3, note: 'Groq is connected.' }); expect(ok.t + (await call('GET', '/models')).t).not.toMatch(/GOODGOOD/);
    expect(JSON.parse((await call('POST', '/models/test', { id: 'groq:openai/gpt-oss-120b' })).t)).toMatchObject({ works: true }); expect(JSON.parse((await call('POST', '/models/test', { id: 'openrouter:z-ai/glm-5.3:free' })).t)).toMatchObject({ works: false });
    expect(JSON.parse((await call('DELETE', '/models/key/groq')).t).ready).toBe(0);
    owner = false; for (const [m, u] of [['GET', '/models'], ['POST', '/models/key'], ['DELETE', '/models/key/groq'], ['POST', '/models/test']]) expect((await call(m, u, m === 'POST' ? {} : undefined)).s).toBe(403); srv.close();
  });
});

describe('council', () => {
  const voice = (id: string, maker: string, say: string | Error, merge?: object): ModelAdapter => ({ id, provider: id, maker, tier: 3, local: false, contextTokens: 50_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => { if (q.prompt.startsWith('QUESTION')) { if (!merge) throw new Error('no'); return JSON.stringify(merge); } if (say instanceof Error) throw say; return say; } });
  it('asks one model per company at once, merges the answers and shows what they disagreed on', async () => {
    const r = new ModelRouter(); r.register(voice('a', 'OpenAI', 'four', { agreement: 'most', differences: ['One said five; four is right.'], answer: '4' })); r.register(voice('a2', 'OpenAI', 'four')); r.register(voice('b', 'Z.ai', 'five')); r.register(voice('c', 'Meta', new Error('HTTP 500')));
    const x = await council(r, '2+2?'); expect(x).toMatchObject({ text: '4', agreement: 'most', differences: ['One said five; four is right.'] }); expect(x.voices.map((v) => [v.maker, !!v.text])).toEqual([['OpenAI', true], ['Z.ai', true], ['Meta', false]]);
  });
  it('says plainly when only one model answered or the answers could not be compared', async () => {
    const one = new ModelRouter(); one.register(voice('a', 'OpenAI', 'four')); expect((await council(one, 'q?')).agreement).toBe('single');
    const two = new ModelRouter(); two.register(voice('a', 'OpenAI', 'four')); two.register(voice('b', 'Meta', 'five')); expect((await council(two, 'q?')).agreement).toBe('not_compared');
    await expect(council(new ModelRouter(), 'q?')).rejects.toThrow(/No AI model/);
  });
});
