import type { SkillLibrary, Skill } from './skillLibrary.js';
import type { KnowledgeBase } from './knowledge.js';
import type { ModelRouter } from './modelRouter.js';
import type { RunResult } from './genome.js';

/**
 * Cognitive orchestrator. For a request it: retrieves context, finds validated skills, builds a plan (model-written when a
 * model is available, deterministic otherwise), runs it step by step, repairs failures (missing input, alternative skill),
 * reports capability gaps instead of guessing, and preserves successful plans as procedural knowledge.
 */
export interface PlanStep { skillId: string; inputs: Record<string, unknown>; feed?: { as: string } }
export interface StepOutcome { skillId: string; ok: boolean; value?: unknown; error?: string; repairedWith?: string }
export interface Outcome {
  status: 'answered' | 'needs_input' | 'capability_gap' | 'failed';
  plan: PlanStep[]; steps: StepOutcome[]; result?: unknown;
  needs?: Array<{ skillId: string; input: string; type: string }>;
  gap?: { request: string; acquire: Array<{ via: 'teaching_studio' | 'course_upload' | 'examples'; why: string }> };
  context: Array<{ id: string; key: string; source: string }>; reusedWorkflow?: string; note?: string;
}

const NUM = /-?\d+(?:\.\d+)?/g;
/** Pull inputs out of free text: "name=5", "name: [1,2,3]", or bare numbers in order for number inputs. */
export function extractInputs(skill: Skill, text: string): { found: Record<string, unknown>; missing: string[] } {
  const found: Record<string, unknown> = {}; const names = Object.keys(skill.inputs);
  for (const n of names) {
    const t = skill.inputs[n]; const m = new RegExp(`\\b${n}\\b\\s*[:=]\\s*(\\[[^\\]]*\\]|"[^"]*"|[^\\s,;]+)`, 'i').exec(text);
    if (!m) continue;
    const raw = m[1];
    try {
      if (/^\[/.test(raw)) found[n] = JSON.parse(raw); else if (/^"/.test(raw)) found[n] = JSON.parse(raw); else if (t.startsWith('number') && Number.isFinite(Number(raw))) found[n] = Number(raw); else if (t === 'string') found[n] = raw; else found[n] = raw;
    } catch { /* leave missing */ }
  }
  const stillNum = names.filter((n) => !(n in found) && skill.inputs[n] === 'number');
  const bare = (text.replace(/\[[^\]]*\]/g, ' ').match(NUM) || []).map(Number);
  const used = new Set(Object.values(found).filter((v) => typeof v === 'number') as number[]);
  const free = bare.filter((v, i) => !(used.has(v) && bare.indexOf(v) === i && false));
  if (stillNum.length && free.length >= stillNum.length) stillNum.forEach((n, i) => { found[n] = free[i]; });
  const listIn = names.find((n) => !(n in found) && skill.inputs[n] === 'number[]');
  if (listIn) { const m = /\[([^\]]*)\]/.exec(text); if (m) { const arr = m[1].split(/[,\s]+/).filter(Boolean).map(Number); if (arr.length && arr.every(Number.isFinite)) found[listIn] = arr; } }
  return { found, missing: names.filter((n) => !(n in found)) };
}

export interface OrchDeps { skills: SkillLibrary; kb: KnowledgeBase; router?: ModelRouter; userId: string; saveWorkflow?: boolean }

export async function orchestrate(deps: OrchDeps, message: string, given: Record<string, unknown> = {}): Promise<Outcome> {
  const { skills, kb, router, userId } = deps;
  const ctx = kb.selectContext(userId, message, 800);
  const context = ctx.items.map((i) => ({ id: i.id, key: i.key, source: i.source }));
  const cands = skills.find(message, 5);

  // A previously preserved workflow that matches strongly is reused (new inputs, same skill chain).
  const wf = kb.search(userId, message, { layer: 'procedural', limit: 1 })[0];
  let plan: PlanStep[] | null = null; let reused: string | undefined;
  if (wf && wf.score > 0.5) { try { const p = JSON.parse(wf.item.text) as PlanStep[]; if (Array.isArray(p) && p.length && p.every((s) => skills.get(s.skillId) && ['validated', 'available'].includes(skills.get(s.skillId)!.state))) { plan = p.map((s) => ({ ...s, inputs: {} })); reused = wf.item.key; } } catch { /* ignore a corrupt workflow */ } }

  if (!plan && router && cands.length > 1) plan = await modelPlan(router, message, cands).catch(() => null);
  if (!plan && cands.length) plan = [{ skillId: cands[0].id, inputs: {} }];

  if (!plan) {
    const gap = { request: message.slice(0, 300), acquire: [
      { via: 'teaching_studio' as const, why: 'Show and explain it live; the agent extracts the procedure and tests it on unseen examples.' },
      { via: 'course_upload' as const, why: 'Upload a transcript, PDF or lecture notes you are allowed to use.' },
      { via: 'examples' as const, why: 'Give 3+ worked examples (input and expected result) so a skill can be built and tested.' }] };
    await kb.put({ userId, layer: 'failure', key: `gap: ${message.slice(0, 60)}`, text: `No validated skill covers: ${message.slice(0, 300)}`, confidence: 'stated', provenance: { source: 'orchestrator', by: 'system', at: Date.now() } });
    return { status: 'capability_gap', plan: [], steps: [], gap, context };
  }

  const outcomes: StepOutcome[] = []; let prev: unknown; const needs: Outcome['needs'] = [];
  for (let i = 0; i < plan.length; i++) {
    const step = plan[i]; const skill = skills.get(step.skillId)!;
    const ex = extractInputs(skill, message);
    const inputs: Record<string, unknown> = { ...ex.found, ...given, ...step.inputs };
    if (step.feed && i > 0) inputs[step.feed.as] = prev;
    const miss = Object.keys(skill.inputs).filter((n) => !(n in inputs));
    if (miss.length) { miss.forEach((m) => needs.push({ skillId: skill.id, input: m, type: skill.inputs[m] })); outcomes.push({ skillId: skill.id, ok: false, error: `missing input: ${miss.join(', ')}` }); continue; }
    let r: RunResult = skills.execute(skill.id, inputs);
    let used = skill.id; let repaired: string | undefined;
    if (!r.ok) { // repair: try the next candidate skill in the same domain with the same input names
      for (const alt of cands.filter((c) => c.id !== skill.id && c.domain === skill.domain && Object.keys(c.inputs).every((n) => n in inputs))) { const r2 = skills.execute(alt.id, inputs); if (r2.ok) { r = r2; used = alt.id; repaired = alt.id; break; } }
    }
    if (!r.ok) {
      outcomes.push({ skillId: skill.id, ok: false, error: r.error });
      await kb.put({ userId, layer: 'failure', key: `run failed: ${skill.id}`, text: `Skill ${skill.id} failed with "${r.error}" on inputs ${JSON.stringify(inputs).slice(0, 200)}`, confidence: 'verified', provenance: { source: 'orchestrator', by: 'system', at: Date.now() } });
      return { status: 'failed', plan, steps: outcomes, context, reusedWorkflow: reused, note: `Step "${skill.name}" failed: ${r.error}` };
    }
    outcomes.push({ skillId: used, ok: true, value: r.value, repairedWith: repaired }); prev = r.value;
  }
  if (needs.length) return { status: 'needs_input', plan, steps: outcomes, needs, context, reusedWorkflow: reused };

  await kb.put({ userId, layer: 'episodic', key: `solved: ${message.slice(0, 60)}`, text: `Request: ${message.slice(0, 200)} -> skills ${plan.map((p) => p.skillId).join(' + ')} -> result ${JSON.stringify(prev).slice(0, 120)}`, confidence: 'verified', provenance: { source: 'orchestrator', by: 'system', at: Date.now() } });
  if (!reused && deps.saveWorkflow !== false) await kb.put({ userId, layer: 'procedural', key: `workflow: ${message.slice(0, 60)}`, text: JSON.stringify(plan.map((p) => ({ skillId: p.skillId, inputs: {}, feed: p.feed }))), confidence: 'verified', tags: ['workflow'], provenance: { source: 'orchestrator', by: 'system', at: Date.now() } });
  return { status: 'answered', plan, steps: outcomes, result: prev, context, reusedWorkflow: reused };
}

/** Ask a model to chain skills. The answer is validated: unknown skills and unknown feed targets are dropped. */
async function modelPlan(router: ModelRouter, message: string, cands: Skill[]): Promise<PlanStep[] | null> {
  const catalog = cands.map((s) => `${s.id}: ${s.description} inputs=${JSON.stringify(s.inputs)} output=${s.outputs}`).join('\n');
  const r = await router.route({ difficulty: 'normal', schema: { type: 'object', required: ['steps'], properties: { steps: { type: 'array', maxItems: 5, items: { type: 'object', required: ['skillId'], properties: { skillId: { type: 'string' }, feedAs: { type: 'string' } } } } } },
    system: 'Choose and order skills to solve the request. Only use skill ids from the catalog. Output JSON {"steps":[{"skillId":string,"feedAs"?:string}]}. feedAs names the input of this step that receives the previous step result.',
    prompt: `Catalog:\n${catalog}\n\nRequest: ${message.slice(0, 500)}` });
  const steps = (r.json as any).steps as Array<{ skillId: string; feedAs?: string }>;
  const ok = steps.filter((s) => cands.some((c) => c.id === s.skillId)); if (!ok.length) return null;
  return ok.map((s, i) => { const sk = cands.find((c) => c.id === s.skillId)!; return { skillId: s.skillId, inputs: {}, feed: i > 0 && s.feedAs && s.feedAs in sk.inputs ? { as: s.feedAs } : undefined }; });
}
