import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FairUse } from './fairUse.js';
import { mountOperator, type OperatorHelpers } from './operatorRoutes.js';
import { mountMission } from './missionRoutes.js';
import { mountModels } from './modelRoutes.js';
import { ModelRouter, type ModelAdapter } from './modelRouter.js';
import { MODULES } from './mission.js';
import { MemKv } from './persist.js';
import { memberMayAsk } from './routes.js';
import { aiKey, freeModels, setAiKeys } from '../aiKeys.js';

/** What a member may do, and what stays with the owner, tested through the real routes. */
let who: 'owner' | 'ali' | 'sana' | null = 'owner'; let base = ''; let close = () => {}; const run: any[] = [];
const model = (id: string, maker: string): ModelAdapter => ({ id, provider: id.split(':')[0], maker, tier: 3, local: false, contextTokens: 100_000, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => {
  if (/Prime Operator/.test(q.system || '')) return JSON.stringify(q.prompt.includes('YOU USED') ? { thought: 'done', final: { answer: 'You win most on Monday.' } } : { thought: 'count', action: { tool: 'query_trades', args: { groupBy: 'weekday' } } });
  if (q.prompt.startsWith('QUESTION')) return JSON.stringify({ agreement: 'all', differences: [], answer: 'Yes.' }); return 'yes';
} });
beforeAll(async () => {
  const router = new ModelRouter(); router.register(model('groq:openai/gpt-oss-120b', 'OpenAI')); router.register(model('openrouter:z-ai/glm-5.3:free', 'Z.ai')); const app = express(); app.use(express.json());
  const deny = (s: any, c: number) => { s.status(c).json({ ok: false, error: 'no' }); return ''; }; const fail = (s: any, e: any, c = 400) => s.status(c).json({ ok: false, error: String(e?.message || e) });
  const member = async (_q: any, s: any) => who ?? deny(s, 401); const staffMember = async (_q: any, s: any) => (who === 'owner' ? 'owner' : deny(s, 403)); const isStaff = () => who === 'owner';
  const helpers = { member, staffMember, isStaff, limited: () => false, fail, router: () => router, modelReady: () => true, sight: () => ({ summary: 'fine' }), saveDocument: async () => ({ id: 'd', name: 'd.md', bytes: 1 }), computer: { devices: async () => [], run: async () => 1 },
    team: { router: () => router, ai: () => null, saveCode: async () => ({ id: 'c', name: 'c.pine' }), news: async () => [], calendar: async () => [], snapshot: async () => ({ generatedAt: '', pairs: [], assets: [] }), sight: () => ({ links: [] }), probe: async () => ({}), models: () => ({}) } } as unknown as OperatorHelpers;
  const { operator } = mountOperator(app as any, helpers);
  mountModels(app as any, { router: () => router, keys: () => ({ settings: () => ({}), source: () => null }) as any, staff: staffMember, member, isStaff, limited: () => false, fail, googleReady: () => false });
  mountMission(app as any, { base: helpers, operator, kv: () => new MemKv(), make: async () => ({ title: 'x', files: [], checks: [] }), recall: () => [], skill: async () => ({}), screen: { ready: async () => true, run: async () => ({ answer: '', did: [] }) } });
  const srv = app.listen(0); await new Promise((d) => srv.once('listening', d)); base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/core`; close = () => srv.close();
});
afterAll(() => { close(); setAiKeys(() => process.env); });
const call = async (as: typeof who, m: string, u: string, b?: unknown) => { who = as; const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json() as any }; };
const trades = [{ d: '2026-12-21', t: '10:00', i: 'XAUUSD', dir: 'BUY', s: 'London', st: 'SBT', pl: 100, r: 2, emo: 'calm' }];
const answer = async (as: typeof who, id: string) => { for (let i = 0; i < 200; i++) { const r = (await call(as, 'GET', `/operator/${id}`)).j.run; if (!['running', 'awaiting_approval'].includes(r.status)) return r; await new Promise((x) => setTimeout(x, 10)); } throw new Error('no end'); };

describe('members use the added AI through Ask Prime', () => {
  it('may give work to the reading agents, and never learn which model did it', async () => {
    const r = await call('ali', 'POST', '/team/start', { agent: 'data', goal: 'On which day do I win most?', trades }); expect(r.s).toBe(200); const end = await answer('ali', r.j.run.id);
    expect(end).toMatchObject({ status: 'done', answer: 'You win most on Monday.', model: null }); expect(JSON.stringify(end)).not.toMatch(/groq|openrouter|gpt|glm/i); run.push(end);
    who = 'owner'; const own = await call('owner', 'POST', '/team/start', { agent: 'data', goal: 'On which day do I win most?', trades }); expect((await answer('owner', own.j.run.id)).model).toMatch(/gpt|glm/);
  });
  it('cannot see or touch another person\'s task', async () => { for (const [m, p] of [['GET', ''], ['POST', '/stop'], ['POST', '/steer'], ['POST', '/approve']]) expect((await call('sana', m, `/operator/${run[0].id}${p}`, m === 'POST' ? { text: 'x' } : undefined)).s).toBeGreaterThanOrEqual(400); });
  it('gets a few agent tasks a day; the owner is never limited', async () => {
    for (let i = 0; i < 2; i++) await answer('ali', (await call('ali', 'POST', '/team/start', { agent: 'data', goal: 'Again please', trades })).j.run.id); const no = await call('ali', 'POST', '/team/start', { agent: 'data', goal: 'Again please', trades }); expect(no.s).toBe(429); expect(no.j.error).toMatch(/used your 3 agent tasks for today/);
    for (let i = 0; i < 5; i++) { const x = await call('owner', 'POST', '/team/start', { agent: 'data', goal: 'Again please', trades }); expect(x.s).toBe(200); await answer('owner', x.j.run.id); }
  });
  it('may ask all models, and hears how many answered but not which', async () => { const r = await call('ali', 'POST', '/council', { question: 'Is 7 a prime number?' }); expect(r.j).toEqual({ ok: true, text: 'Yes.', agreement: 'all', differences: [], answered: 2 }); expect((await call('owner', 'POST', '/council', { question: 'Is 7 a prime number?' })).j.voices).toHaveLength(2); });
});

describe('what stays with the admin', () => {
  it('refuses the agents that manage, use a computer or look into the system', async () => { for (const agent of ['manager', 'computer', 'doctor']) expect((await call('sana', 'POST', '/team/start', { agent, goal: 'Do something for me' })).s).toBe(403); });
  it('refuses the panels, the keys and every mission route, signed in or not', async () => {
    const id = '11111111-1111-4111-8111-111111111111'; const closed: [string, string][] = [['GET', '/team'], ['GET', '/models'], ['POST', '/models/key'], ['POST', '/models/test'], ['DELETE', '/models/key/groq'], ['GET', '/mission'], ['POST', '/mission/start'], ['GET', `/mission/${id}`], ['DELETE', `/mission/${id}`], ...['say', 'approve', 'pause', 'resume', 'stop'].map((x): [string, string] => ['POST', `/mission/${id}/${x}`])];
    for (const as of ['sana', null] as const) for (const [m, u] of closed) expect([as, m, u, (await call(as, m, u, m === 'POST' ? { goal: 'Open my computer', useComputer: true } : undefined)).s]).toEqual([as, m, u, 403]);
    expect((await call('sana', 'POST', '/operator/start', { goal: 'Open my computer', useComputer: true })).s).toBe(403); const s = await call('sana', 'GET', '/operator/status'); expect(s.j.tools.map((t: any) => t.name)).not.toContain('see_terminal');
  });
  it('shows the admin which modules are ready, and leaves out what is not connected', async () => { const r = await call('owner', 'GET', '/mission'); expect(r.s).toBe(200); expect(r.j.modules.map((m: any) => m.id)).toEqual(MODULES.map((m) => m.id)); const ready = (x: string) => r.j.modules.find((m: any) => m.id === x).ready; expect([ready('web'), ready('market'), ready('create'), ready('files'), ready('screen'), ready('journal')]).toEqual([true, true, true, false, false, false]); });
});

describe('the door of Prime Agent', () => {
  it('lets members through to what their own Prime button needs', () => { const id = '11111111-1111-4111-8111-111111111111'; for (const p of ['/core/ask', '/core/council', '/core/team/start', `/core/operator/${id}`, `/core/operator/${id}/stop`, `/core/artifacts/${id}/file`, '/core/courses', '/core/course/ingest', '/core/teach/start', '/core/create', '/core/create/', `/core/create/${id}`, `/core/create/${id}/next`, `/core/create/${id}/stop`, '/core/companion/next', '/assist', '/tts', '/me/state']) expect([p, memberMayAsk(p)]).toEqual([p, true]); });
  it('is shut for everything else, also for what is added later', () => { const id = '11111111-1111-4111-8111-111111111111'; for (const p of ['/core/team', '/core/models', '/core/mission', '/core/mission/start', '/core/sight', '/core/build', '/core/media/video', '/core/media/image', '/core/warm', '/core/genesis', '/core/gentools', '/core/packages', '/core/memory/list', '/core/discover', '/core/jobs', '/core/learning', '/core/improve/propose', '/core/strategy/write', '/core/show/status', '/core/route', '/core/create/from-rule', '/core/create/from-course', '/core/creations', '/core/create/picture', '/core/create/pictures', `/core/create/${id}/file`, '/core/companion/devices', '/core/companion/command', '/core/drive/start', '/CORE/Memory/list', '/core/something-new', '/core']) expect([p, memberMayAsk(p)]).toEqual([p, false]); });
});

describe('fair use', () => {
  it('gives each member a share and all together a ceiling, and starts again on a new day', () => {
    let t = Date.UTC(2026, 11, 25, 12); const f = new FairUse(2, 3, 'agent tasks', () => t); expect([f.take('a'), f.take('a')]).toEqual([null, null]); expect(f.take('a')).toMatch(/your 2/); expect(f.take('b')).toBeNull(); expect(f.take('c')).toMatch(/by the members/);
    f.back('b'); expect(f.take('c')).toBeNull(); expect(f.left('c')).toBe(0); t += 86_400_000; expect(f.take('a')).toBeNull();
  });
});

describe('keys added on the Prime Models page', () => {
  it('reach the features members use, with the current model names first', () => {
    const before = freeModels('groq', ['old']); setAiKeys(() => ({ GROQ_API_KEY: 'gsk_x' })); expect(aiKey('GROQ_API_KEY')).toBe('gsk_x'); expect(freeModels('groq', ['old'])).toEqual(['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'old']);
    setAiKeys(() => { throw new Error('disk'); }); expect(aiKey('NOPE')).toBeUndefined(); expect(before).toEqual(process.env.GROQ_API_KEY ? expect.anything() : ['old']);
  });
  it('are read through that one place everywhere a member feature needs them', () => { for (const f of ['server/aiText.ts', 'server/agent/assist.ts', 'server/agent/studio.ts', 'server/agent/routes.ts']) expect(fs.readFileSync(path.resolve(f), 'utf8')).not.toMatch(/process\.env\.(GROQ|OPENROUTER)_API_KEY/); });
});
