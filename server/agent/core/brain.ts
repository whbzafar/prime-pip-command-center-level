import type { ModelRouter, ModelRequest, RouteResult } from './modelRouter.js';

/**
 * PRIME BRAIN — answers important questions with independent models and reconciles them, instead of trusting one model.
 *  1. ask model A; 2. ask model B from a DIFFERENT provider (same provider only if no other exists);
 *  3. a third model (or A if none) judges agreement and, on disagreement, writes the reconciled answer listing what was wrong.
 * The result always states how much checking actually happened (single_model / agree / reconciled), never more.
 */
export type Agreement = 'single_model' | 'agree' | 'reconciled';
export interface BrainAnswer { text: string; json?: unknown; agreement: Agreement; models: string[]; issues: string[]; ms: number }
const norm = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as any)[k]])) : typeof x === 'string' ? x.trim().toLowerCase() : x));
const JUDGE = { type: 'object', required: ['agree', 'issues', 'answer'], properties: { agree: { type: 'boolean' }, issues: { type: 'array', items: { type: 'string' } }, answer: { type: 'string' } } } as const;

async function second(router: ModelRouter, req: ModelRequest, a: RouteResult): Promise<RouteResult | null> {
  try { return await router.route({ ...req, excludeProviders: [...(req.excludeProviders || []), a.provider || ''] }); } catch { /* no other provider */ }
  try { return await router.route({ ...req, exclude: [...(req.exclude || []), a.model], temperature: 0.7 }); } catch { return null; }
}

export async function crossCheck(router: ModelRouter, req: ModelRequest): Promise<BrainAnswer> {
  const t0 = Date.now(); const a = await router.route(req); const b = await second(router, req, a);
  if (!b) return { text: a.text, json: a.json, agreement: 'single_model', models: [a.model], issues: ['only one model is configured, so this answer was not independently checked'], ms: Date.now() - t0 };
  if (req.schema && a.json !== undefined && norm(a.json) === norm(b.json)) return { text: a.text, json: a.json, agreement: 'agree', models: [a.model, b.model], issues: [], ms: Date.now() - t0 };
  const judgeReq: ModelRequest = { difficulty: 'hard', schema: JUDGE as any, system: 'You compare two independent answers to the same question. Decide whether they agree on every substantive point (facts, numbers, conclusions, code behaviour). If they disagree, work out which parts are correct and write one corrected answer. List each concrete error you found. Output JSON {"agree":boolean,"issues":string[],"answer":string}.', prompt: `QUESTION:\n${req.system ? `${req.system}\n` : ''}${req.prompt}\n\nANSWER A:\n${a.text}\n\nANSWER B:\n${b.text}` };
  let j: RouteResult | null = null; try { j = await router.route({ ...judgeReq, exclude: [a.model, b.model] }); } catch { try { j = await router.route(judgeReq); } catch { j = null; } }
  if (!j) return { text: a.text, json: a.json, agreement: 'single_model', models: [a.model, b.model], issues: ['a second answer was produced but no model was available to compare them'], ms: Date.now() - t0 };
  const v = j.json as { agree: boolean; issues: string[]; answer: string };
  if (v.agree) return { text: a.text, json: a.json, agreement: 'agree', models: [a.model, b.model, j.model], issues: [], ms: Date.now() - t0 };
  let json: unknown; if (req.schema) { try { json = JSON.parse(v.answer); } catch { json = a.json; } }
  return { text: v.answer, json, agreement: 'reconciled', models: [a.model, b.model, j.model], issues: v.issues.slice(0, 10).map(String), ms: Date.now() - t0 };
}
