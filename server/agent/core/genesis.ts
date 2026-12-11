import type { ModelRouter } from './modelRouter.js';
import type { KnowledgeBase } from './knowledge.js';
import type { CapabilityRegistry, CapEntry } from './registry.js';
import type { ToolFactory, ToolDraft, GenTool } from './toolFactory.js';
import type { SkillPackages } from './skillPackage.js';
import type { Discovery, TechRecord } from './discovery.js';
import type { SkillLibrary } from './skillLibrary.js';
import { untrusted } from './guard.js';
import { resolveBlocker, hostProfile, type TechRegistry, type Resolution } from './techRegistry.js';

/**
 * UNIVERSAL CAPABILITY GENESIS ENGINE (UCGE). Bounded, auditable pipeline for requests nobody built a feature for.
 * It reports every one of the 17 steps as done / skipped / blocked, and states the exact blocker when it cannot deliver.
 * It never fabricates availability: heavy generators stay blocked unless the registry proves the host can run them.
 */
export type StepState = 'done' | 'skipped' | 'blocked';
export interface Step { n: number; name: string; state: StepState; detail: string }
export interface GenesisReport {
  status: 'fulfilled' | 'partly_fulfilled' | 'tool_ready_for_approval' | 'blocked' | 'needs_model';
  objective: string; deliverables: string[]; needs: string[]; steps: Step[];
  matched: { capabilities: Array<{ id: string; status: string }>; skills: string[]; tools: string[]; packages: string[] };
  blockers: Array<{ need: string; reason: string; alternatives: string[] }>;
  candidate?: { name: string; state: string; passed: number; total: number; alternativesCompared: number; reason: string };
  result?: { value: unknown; note: string }; discovered: Array<{ name: string; url: string; license: string; score: number; flags: string[] }>; resolutions?: Resolution[]; note: string;
}
export interface GenesisDeps { registry: CapabilityRegistry; factory: ToolFactory; packages: SkillPackages; kb: KnowledgeBase; skills: SkillLibrary; router?: ModelRouter; discovery?: Discovery; techRegistry?: TechRegistry; userId: string }

const KEYS: Array<[RegExp, string]> = [
  [/\b(song|sing|singing|vocals?|music|melody|instrumental)\b/i, 'singing-and-music'], [/\b(video|film|movie|animation|advert|advertisement|documentary)\b/i, 'video-generation'],
  [/\b(image|logo|poster|illustration|artwork|thumbnail)\b/i, 'image-generation'], [/\b(transcribe|speech[- ]to[- ]text|subtitles?)\b/i, 'speech-to-text'], [/\b(narrat|voice ?over|text[- ]to[- ]speech|tts)\b/i, 'text-to-speech'],
  [/\b(convert|normali[sz]e|trim|merge|mix)\b.*\b(audio|wav|mp3|mp4|video)\b|\b(audio|wav|mp3)\b.*\b(convert|normali[sz]e|trim)\b/i, 'audio-processing'],
  [/\b(stl|cad|3d model|openscad|blender)\b/i, '3d-and-cad'], [/\b(excel|xlsx|spreadsheet)\b/i, 'spreadsheet-files'], [/\b(symbolic|integral|derivative|algebra|prove|theorem)\b/i, 'symbolic-math'],
  [/\b(indicator|expert advisor|ea\b|pine|mql5|strategy|backtest)\b/i, 'trading-rule-codegen'], [/\b(course|lecture|transcript|pdf)\b/i, 'course-learning'], [/\b(browse|website|click|log ?in)\b/i, 'browser-automation'],
  [/\b(live trad|auto[- ]?trade|place orders?)\b/i, 'live-trading'], [/\b(local model|llama|ollama|qwen)\b/i, 'local-llm'],
];
const PURE = /\b(convert|calculate|compute|format|parse|validate|count|sort|dedupe|extract|normali[sz]e|round|percent|ratio|units?|checksum|slug|regex|json|csv)\b/i;

export async function understand(message: string, router?: ModelRouter) {
  const det = { objective: message.slice(0, 200), deliverables: ['an answer or file for this request'], needs: [...new Set(KEYS.filter(([r]) => r.test(message)).map(([, id]) => id))], pure: PURE.test(message) && !KEYS.some(([r]) => r.test(message)), usedModel: false };
  if (!router) return det;
  try { const r = await router.route({ difficulty: 'normal', system: 'Classify a user request. Output JSON {"objective":string,"deliverables":string[],"needs":string[],"pure":boolean}. "needs" may only contain ids from: ' + [...new Set(KEYS.map((k) => k[1]))].join(', ') + '. "pure" is true only if a small pure function (no network, no files) could solve it.', prompt: untrusted(message, 'user-request'), schema: { type: 'object', required: ['objective', 'needs'], properties: { objective: { type: 'string' }, deliverables: { type: 'array', items: { type: 'string' } }, needs: { type: 'array', items: { type: 'string' } }, pure: { type: 'boolean' } } } as any });
    const j: any = r.json; const allowed = new Set(KEYS.map((k) => k[1])); return { objective: String(j.objective || det.objective).slice(0, 240), deliverables: (j.deliverables || det.deliverables).map(String).slice(0, 6), needs: [...new Set([...(j.needs || []).map(String).filter((n: string) => allowed.has(n)), ...det.needs])], pure: !!j.pure && !det.needs.length, usedModel: true };
  } catch { return det; }
}

const DRAFT_SCHEMA = { type: 'object', required: ['name', 'purpose', 'source', 'inputSchema', 'outputSchema', 'tests'], properties: { name: { type: 'string' }, purpose: { type: 'string' }, source: { type: 'string' }, inputSchema: { type: 'object' }, outputSchema: { type: 'object' }, errors: { type: 'array', items: { type: 'string' } }, tests: { type: 'array', items: { type: 'object', required: ['input', 'expected'], properties: { input: {}, expected: {} } } } } } as any;
async function propose(router: ModelRouter, request: string, variant: number, userId: string): Promise<ToolDraft | null> {
  try {
    const r = await router.route({ difficulty: 'hard', schema: DRAFT_SCHEMA, system: `You write ONE small pure JavaScript tool. Rules: define function run(input) returning a JSON-serialisable value; no require/import/process/fetch/timers/this/eval; no dependencies. Provide inputSchema and outputSchema as JSON Schema subset objects ({type:'object',required:[...],properties:{k:{type:'number'|'string'|'boolean'|'array'|'object'}}}), snake_case name, and AT LEAST 4 tests whose expected values you computed by hand, including an edge case. ${variant ? 'Use a different algorithm than the obvious one.' : ''} Output JSON only.`, prompt: untrusted(request, 'user-request') });
    const j: any = r.json; return { name: String(j.name), purpose: String(j.purpose), source: String(j.source), inputSchema: j.inputSchema, outputSchema: j.outputSchema, dependencies: [], permissions: [], sideEffects: 'none', errors: (j.errors || []).map(String), tests: j.tests, provenance: { by: 'genesis', origin: `model-generated variant ${variant + 1}`, at: Date.now() }, userId };
  } catch { return null; }
}

export async function genesis(d: GenesisDeps, message: string, input?: unknown): Promise<GenesisReport> {
  const steps: Step[] = []; const S = (n: number, name: string, state: StepState, detail: string) => steps.push({ n, name, state, detail });
  const u = await understand(message, d.router);
  S(1, 'Understand the objective', 'done', u.usedModel ? 'model-assisted' : 'keyword rules (no model)'); S(2, 'Identify deliverables', 'done', u.deliverables.join('; '));
  const inv = await d.registry.inventory(); const capsMatched = u.needs.map((id) => inv.find((c) => c.id === id)).filter(Boolean) as CapEntry[];
  S(3, 'Determine needed knowledge, models, tools, compute', 'done', capsMatched.length ? capsMatched.map((c) => c.id).join(', ') : u.pure ? 'a small pure function' : 'no catalogued capability matched');
  S(4, 'Search the capability registry', 'done', `${inv.length} entries checked live`);
  const skillHits = d.skills.find(message, 3).map((s) => s.name); const toolHits = (await d.factory.list(d.userId)).filter((t) => t.state === 'approved' && message.toLowerCase().split(/\W+/).some((w) => w.length > 3 && `${t.name} ${t.purpose}`.toLowerCase().includes(w))).map((t) => t.name); const pkgHits = (await d.packages.search(d.userId, message)).map((p) => p.name);
  S(5, 'Retrieve validated skills', skillHits.length || toolHits.length || pkgHits.length ? 'done' : 'skipped', skillHits.length || toolHits.length || pkgHits.length ? `skills: ${skillHits.join(', ') || '-'}; approved tools: ${toolHits.join(', ') || '-'}; packages: ${pkgHits.join(', ') || '-'}` : 'none matched');
  const matched = { capabilities: capsMatched.map((c) => ({ id: c.id, status: c.status })), skills: skillHits, tools: toolHits, packages: pkgHits };
  const blockers: GenesisReport['blockers'] = capsMatched.filter((c) => !['ready_tested', 'available_not_validated', 'experimental'].includes(c.status)).map((c) => ({ need: c.id, reason: `${c.status.replace(/_/g, ' ')}: ${c.reason}`, alternatives: c.alternatives }));
  S(6, 'Identify missing capabilities', 'done', blockers.length ? blockers.map((b) => b.need).join(', ') : 'none missing');
  const base: GenesisReport = { status: 'blocked', objective: u.objective, deliverables: u.deliverables, needs: u.needs, steps, matched, blockers, discovered: [], note: '' };
  const finish = async (r: GenesisReport) => { if (r.status === 'blocked' || r.status === 'needs_model') await d.kb.put({ userId: d.userId, layer: 'failure', key: `genesis: ${u.objective.slice(0, 70)}`, text: `Blocked. ${r.blockers.map((b) => `${b.need}: ${b.reason}`).join(' | ') || r.note}`.slice(0, 500), confidence: 'verified', tags: ['genesis', 'blocker'], provenance: { source: 'genesis', by: 'genesis', at: Date.now() } }).catch(() => undefined); return r; };

  // Pure-computation path: build candidate tools and test them.
  let candidateTool: GenTool | undefined; let compared = 0;
  if (u.pure && !blockers.length && !toolHits.length) {
    if (!d.router) { S(10, 'Construct candidate tools', 'blocked', 'no AI model is configured, so nothing can be written'); S(7, 'Research technologies', 'skipped', 'not needed for a pure function'); return finish({ ...base, status: 'needs_model', note: 'This looks solvable with a small tool, but no AI model answered. Configure a Gemini key (or other model) and try again.' }); }
    S(7, 'Research suitable technologies', 'skipped', 'a pure function needs no external technology'); S(8, 'Discover repositories and services', 'skipped', 'not needed'); S(9, 'Evaluate licence, security, resources', 'done', 'pure code only: no dependencies, no permissions, sandbox-limited');
    const drafts = (await Promise.all([propose(d.router, message, 0, d.userId), propose(d.router, message, 1, d.userId)])).filter(Boolean) as ToolDraft[];
    S(10, 'Construct candidate tools', drafts.length ? 'done' : 'blocked', `${drafts.length} candidate(s) written by the model`);
    if (!drafts.length) return finish({ ...base, status: 'blocked', note: 'The model did not produce a usable candidate.' });
    const built: GenTool[] = []; for (const [i, dr] of drafts.entries()) built.push(await d.factory.build(d.userId, { ...dr, name: i ? `${dr.name}_alt`.slice(0, 41) : dr.name }));
    S(11, 'Execute candidates in an isolated sandbox', 'done', built.map((b) => `${b.name}: ${b.lastRun?.passed}/${b.lastRun?.total}`).join('; ')); S(12, 'Test functionality and reliability', 'done', built.map((b) => b.state).join(', '));
    const ok = built.filter((b) => b.state === 'sandbox_passed').sort((a, b) => (a.lastRun!.ms) - (b.lastRun!.ms)); compared = built.length; S(13, 'Compare alternatives', built.length > 1 ? 'done' : 'skipped', built.length > 1 ? `${ok.length} of ${built.length} passed; fastest kept` : 'only one candidate');
    if (!ok.length) return finish({ ...base, status: 'blocked', candidate: { name: built[0].name, state: 'failed', passed: built[0].lastRun?.passed ?? 0, total: built[0].lastRun?.total ?? 0, alternativesCompared: compared, reason: (built[0].lastRun?.failures || []).join('; ') }, note: 'No candidate passed its own tests. Failure details were saved.' });
    candidateTool = ok[0]; S(14, 'Select a validated implementation', 'done', `${candidateTool.name} (sandbox-passed, awaiting your approval for permanent use)`);
    let result: GenesisReport['result']; if (input !== undefined) { const { runSandboxed } = await import('./toolFactory.js'); const r = await runSandboxed(candidateTool.source, input, candidateTool.limits); S(15, 'Execute the task', r.ok ? 'done' : 'blocked', r.ok ? 'ran in the sandbox on your input' : String(r.error)); if (r.ok) result = { value: r.value, note: 'Computed by a sandbox-tested tool that you have not approved yet.' }; } else S(15, 'Execute the task', 'skipped', 'no input was supplied');
    S(16, 'Verify the deliverable', 'done', 'output matched the declared schema and all author-written tests; independent review is yours to do'); S(17, 'Preserve the capability', 'done', 'saved as a pending tool; approve it to make it permanent');
    return { ...base, status: 'tool_ready_for_approval', blockers: [], candidate: { name: candidateTool.name, state: candidateTool.state, passed: candidateTool.lastRun!.passed, total: candidateTool.lastRun!.total, alternativesCompared: compared, reason: 'passed all tests' }, result, note: 'Candidate tests were written by the same model that wrote the code, so passing them is evidence, not proof. Check the tests, then approve.' };
  }
  // Existing capability path.
  if (!blockers.length && (capsMatched.length || skillHits.length || toolHits.length || pkgHits.length)) {
    for (const n of [7, 8, 9, 10, 11, 12, 13, 14]) S(n, 'Build new capability', 'skipped', 'an existing capability already covers this');
    S(15, 'Execute the task', 'skipped', 'use the matching studio, skill or tool; the chat orchestrator will call it'); S(16, 'Verify the deliverable', 'skipped', 'each capability verifies its own output'); S(17, 'Preserve the capability', 'skipped', 'nothing new to keep');
    return { ...base, status: 'fulfilled', note: 'Existing capabilities cover this request.' };
  }
  // Blocked path: research alternatives, never fabricate.
  S(7, 'Research suitable technologies', d.discovery ? 'done' : 'skipped', d.discovery ? 'approved public sources searched' : 'discovery is not configured');
  let found: TechRecord[] = []; const errs: string[] = [];
  if (d.discovery && (blockers.length || !capsMatched.length)) { try { const r = await d.discovery.search(d.userId, (blockers[0]?.need || u.objective).replace(/-/g, ' ')); found = r.results.slice(0, 6); errs.push(...r.errors); } catch (e: any) { errs.push(String(e?.message || e)); } }
  // Persist what was found and resolve each blocker against the registry for THIS host (nothing is installed).
  const resolutions: Resolution[] = [];
  if (d.techRegistry) { try { for (const f of found) await d.techRegistry.upsertFromDiscovery(f, blockers[0]?.need); const all = await d.techRegistry.list(); for (const b of blockers) resolutions.push(resolveBlocker(b.need, all, hostProfile(false))); } catch (e: any) { errs.push(`registry: ${String(e?.message || e).slice(0, 100)}`); } }
  S(8, 'Discover repositories and services', found.length ? 'done' : 'skipped', found.length ? `${found.length} candidates ranked (unreviewed, nothing installed)` : errs.join('; ') || 'nothing found');
  S(9, 'Evaluate licence, security, resources', found.length ? 'done' : 'skipped', found.length ? 'licence, activity and weight-licence flags attached' : '-');
  for (const n of [10, 11, 12, 13, 14, 15, 16]) S(n, 'Construct / test / execute', 'blocked', blockers.length ? 'the required capability cannot run on this host' : 'no matching capability and the request is not a small pure computation');
  S(17, 'Preserve failure information', 'done', 'blocker saved to failure memory');
  const note = blockers.length ? 'I cannot do this on this server. The blockers and feasible alternatives are listed; nothing was simulated.' : 'No catalogued capability matches and this is not a small computation. Teach it in the Teaching Studio, upload material in the Course Studio, or import an Agent Skills package.';
  return finish({ ...base, status: 'blocked', resolutions, discovered: found.map((f) => ({ name: f.name, url: f.url, license: f.license, score: f.score, flags: f.flags })), note });
}
