import express, { type Request, type Response, type Router } from 'express';
import { MissionControl, MODULES } from './mission.js';
import { keepFile, type Operator, type OperatorTool, type Role, type SavedFile } from './operator.js';
import type { AgentDef } from './team.js';
import { buildTools, type OperatorHelpers } from './operatorRoutes.js';
import { teamTools } from './teamTools.js';
import { cleanTrades } from './tradeQuery.js';
import { council } from './brain.js';
import type { Kv } from './persist.js';
import type { ModelRouter } from './modelRouter.js';

/** PRIME MISSION routes (/api/agent/core/mission/*). Owner only on every route: a mission may use the owner's computer. */
export type MakeKind = 'picture' | 'music' | 'video' | '3d_model' | 'app';
export interface MissionHelpers {
  base: OperatorHelpers; operator: Operator; role?: (a: AgentDef) => Role; kv: () => Kv;
  /** Makes a file with Prime's own studio engines and saves it to the owner's files. */
  make: (userId: string, kind: MakeKind, request: string) => Promise<{ title: string; files: SavedFile[]; checks: { name: string; ok: boolean }[] }>;
  recall: (userId: string, query: string) => { key: string; text: string; source: string }[];
  skill: (userId: string, request: string, inputs: Record<string, unknown>) => Promise<unknown>;
  screen: { ready: (userId: string) => Promise<boolean>; run: (userId: string, goal: string, signal: AbortSignal) => Promise<{ answer: string; did: string[] }> };
}
const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
const MAKE: [string, MakeKind, string][] = [
  ['make_picture', 'picture', 'Draw a designed picture (poster, thumbnail, logo, diagram) as PNG and SVG. Describe subject, words on it, size and style.'],
  ['make_music', 'music', 'Compose an original instrumental track as a sound file. Describe mood, speed and length.'],
  ['make_video', 'video', 'Make a short explainer video (10 to 120 seconds) with scenes and captions. Give the full script or facts.'],
  ['make_3d_model', '3d_model', 'Build a 3D model and save it as GLB, STL and OBJ. Describe the object.'],
  ['build_app', 'app', 'Build and test a small working web app, calculator, dashboard or page as one HTML file. Describe everything it must do.'],
];

/** Everything Prime can use right now, by name. What is not connected at this moment is left out, so a plan can never rely on it. */
export async function missionTools(h: MissionHelpers, userId: string, memo: Record<string, any>): Promise<Record<string, OperatorTool>> {
  const online = (await h.base.computer.devices(userId).catch(() => [])).some((d) => d.online); const flags = { computer: online, system: true };
  const basic = buildTools(h.base, userId, flags); const all: Record<string, OperatorTool> = h.base.team ? { ...teamTools({ ...h.base.team, operator: () => h.operator, role: h.role }, userId, flags, memo, basic) } : Object.fromEntries(basic.map((t) => [t.name, t]));
  const add = (t: OperatorTool) => { all[t.name] = t; };
  delete all.propose_plan; if (!memo.trades?.length) delete all.query_trades;
  add({ name: 'ask_models', description: 'Ask several AI models from different companies the same question and get one checked answer with their disagreements. Slow, up to two minutes: only when the goal asks for several opinions or a wrong answer would cost money. Not for live prices, and not for writing or choosing.', args: '{"question": string}', risk: 'read', ms: 170_000, run: async (a) => { const c = await council(h.base.router() as ModelRouter, str(a.question, 6000)); return { answer: c.text, agreement: c.agreement, differences: c.differences, answered: c.voices.filter((v) => v.text).length }; } });
  add({ name: 'recall', description: 'Look up what the owner taught Prime: lessons, rules, facts and earlier results.', args: '{"query": string}', risk: 'read', run: (a) => { const r = h.recall(userId, str(a.query, 300)); return r.length ? r : 'Nothing about this has been taught yet.'; } });
  add({ name: 'use_skill', description: 'Let Prime\'s own tested skills answer a request. "inputs" holds named values when the skill needs them.', args: '{"request": string, "inputs"?: object}', risk: 'read', ms: 120_000, run: (a) => h.skill(userId, str(a.request, 2000), a.inputs && typeof a.inputs === 'object' && !Array.isArray(a.inputs) ? a.inputs : {}) });
  for (const [name, kind, description] of MAKE) add({ name, description, args: '{"request": string}', risk: 'read', ms: 9 * 60_000, run: async (a, c) => { const q = str(a.request, 6000).trim(); if (q.length < 4) throw new Error('Describe what to make.'); const r = await h.make(userId, kind, q); for (const f of r.files) keepFile(c.memo, f); const bad = r.checks.filter((x) => !x.ok).map((x) => x.name); return { made: r.title, files: r.files.map((f) => f.name), checks: `${r.checks.length - bad.length} of ${r.checks.length} passed`, ...(bad.length ? { failedChecks: bad.slice(0, 6) } : {}) }; } });
  if (online && await h.screen.ready(userId).catch(() => false)) add({ name: 'use_screen', description: 'Do something in any program on the owner\'s computer: Prime looks at the screen and uses mouse and keyboard until it is done. Give one clear goal. The owner allows it here and again on the computer.', args: '{"goal": string}', risk: 'change', ms: 10 * 60_000, run: (a, c) => h.screen.run(userId, str(a.goal, 300), c.signal) });
  return all;
}

export function mountMission(r: Router, h: MissionHelpers): MissionControl {
  const mc = new MissionControl({ router: () => (h.base.modelReady() ? h.base.router() : null), operator: () => h.operator, kv: h.kv, tools: (u, memo) => missionTools(h, u, memo), knows: (u, goal) => h.recall(u, goal).slice(0, 5).map((x) => `- ${x.key}: ${x.text.slice(0, 400)}`).join('\n') });
  const B = '/core/mission'; const json = express.json({ limit: '900kb' });
  const gate = async (req: Request, res: Response, perMin: number) => { const u = await h.base.staffMember(req, res); if (!u) return ''; if (h.base.limited(`mission:${u}:${req.method}:${req.route?.path || ''}`, perMin)) { h.base.fail(res, 'Too many requests in a minute.', 429); return ''; } res.setHeader('Cache-Control', 'no-store'); return u; };
  const route = (method: 'get' | 'post' | 'delete', path: string, perMin: number, code: number, f: (u: string, req: Request) => Promise<Record<string, unknown>> | Record<string, unknown>) => r[method](`${B}${path}`, json, async (req: Request, res: Response) => { const u = await gate(req, res, perMin); if (!u) return; try { res.json({ ok: true, ...(await f(u, req)) }); } catch (e) { h.base.fail(res, e, code); } });
  const id = (req: Request) => str(req.params.id, 40); const memo = (req: Request) => ({ trades: cleanTrades(req.body?.trades) });
  route('get', '', 60, 500, async (u, req) => { const have = await missionTools(h, u, req.query.trades === '1' ? { trades: [1] } : {}); return { model: h.base.modelReady(), modules: MODULES.map((m) => ({ id: m.id, name: m.name, does: m.does, ready: m.tools.some((t) => have[t]), tools: m.tools.filter((t) => have[t]).length, of: m.tools.length })), missions: await mc.list(u) }; });
  route('post', '/start', 6, 422, async (u, req) => ({ mission: await mc.start(u, str(req.body?.goal, 3000), memo(req)) }));
  route('get', '/:id', 240, 404, async (u, req) => ({ mission: await mc.get(u, id(req)) }));
  route('post', '/:id/say', 30, 422, (u, req) => ({ mission: mc.say(u, id(req), str(req.body?.text, 1000)) }));
  route('post', '/:id/approve', 30, 422, (u, req) => ({ mission: mc.approve(u, id(req), str(req.body?.run, 40), Number(req.body?.at), req.body?.approve === true) }));
  route('post', '/:id/pause', 30, 422, (u, req) => ({ mission: mc.pause(u, id(req)) }));
  route('post', '/:id/resume', 10, 422, async (u, req) => ({ mission: await mc.resume(u, id(req), memo(req)) }));
  route('post', '/:id/stop', 30, 422, (u, req) => ({ mission: mc.stop(u, id(req)) }));
  route('delete', '/:id', 30, 422, async (u, req) => { await mc.remove(u, id(req)); return { removed: true }; });
  return mc;
}
