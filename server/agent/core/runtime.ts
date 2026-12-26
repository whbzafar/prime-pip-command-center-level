import { joinParts } from './providers.js';
import path from 'path';
import { FileKv } from './persist.js';
import { SkillVault } from './skillVault.js';
import { KnowledgeBase } from './knowledge.js';
import { PersistentJobStore } from './jobStore.js';
import { TaskEngine } from './taskEngine.js';
import { FIRST_WORD, ModelBusy, ModelRouter, type ModelAdapter, MODEL_WAIT } from './modelRouter.js';
import { ToolRegistry } from './toolRegistry.js';
import { TeachingService } from './teaching.js';
import { CourseService } from './course.js';
import { CreationService } from './creation.js';
import { ImprovementService } from './improvement.js';
import { CapabilityRegistry } from './registry.js';
import { ToolFactory } from './toolFactory.js';
import { SkillPackages } from './skillPackage.js';
import { Discovery } from './discovery.js';
import { TechRegistry } from './techRegistry.js';
import { JobCenter } from './jobCenter.js';
import { ArtifactStore } from './artifacts.js';

/** Process-wide AION runtime. Data lives under <data dir>/aion (the app's persistent volume). */
export interface Aion { jobCenter: JobCenter; artifacts: ArtifactStore; vault: SkillVault; kb: KnowledgeBase; jobs: PersistentJobStore; engine: TaskEngine; router: ModelRouter; tools: ToolRegistry; teaching: TeachingService; courses: CourseService; creation: CreationService; improve: ImprovementService; registry: CapabilityRegistry; factory: ToolFactory; packages: SkillPackages; discovery: Discovery; techRegistry: TechRegistry; kv: FileKv; ready: Promise<{ knowledge: number; jobs: number; recovered: string[] }> }
let inst: Aion | null = null;

export function getAion(dataDir: string): Aion {
  if (inst) return inst;
  const kv = new FileKv(path.join(dataDir, 'aion'));
  const jobs = new PersistentJobStore(kv); const engine = new TaskEngine(jobs); const kb = new KnowledgeBase(kv);
  const vault = new SkillVault(kv); const router = new ModelRouter();
  const jobCenter = new JobCenter(kv); const artifacts = new ArtifactStore(kv, path.join(dataDir, 'aion-artifacts'));
  inst = { jobCenter, artifacts, vault, kb, jobs, engine, router, tools: new ToolRegistry(), teaching: new TeachingService(kv, kb, vault, router), courses: new CourseService(kv, kb, router), creation: new CreationService(kv), improve: new ImprovementService(kv, kb, vault), registry: new CapabilityRegistry(dataDir), factory: new ToolFactory(kv), packages: new SkillPackages(kv), discovery: new Discovery(kv, fetch, { GITHUB_TOKEN: process.env.GITHUB_TOKEN, OPENALEX_MAILTO: process.env.OPENALEX_MAILTO, S2_API_KEY: process.env.S2_API_KEY, LIBRARIES_IO_API_KEY: process.env.LIBRARIES_IO_API_KEY }), techRegistry: new TechRegistry(kv), kv,
    ready: (async () => { const knowledge = await kb.hydrate(); await inst!.techRegistry.ensureSeeded().catch(() => undefined); const n = await jobs.hydrate(); await jobCenter.markInterrupted().catch(() => 0); return { knowledge, jobs: n, recovered: [] as string[] }; })() };
  return inst;
}
/** Call after step kinds are registered so interrupted jobs resume. */
export async function recoverJobs(a: Aion) { const r = await a.ready; r.recovered = await a.jobs.recover(a.engine); return r; }

/** Gemini through the app's existing free key pool. Registered by the server; never called without a configured client. */
/** Google counts the free answers of a day for each model on its own (about 20 for a big one), so the earlier big ones stand behind the newest. Names that Google only forwards to another model (3.7, 3.5) bring nothing and are left out. */
export const primeModels = [
  ['gemini-helium', 3],
  ['gemini-4-hydrogen', 3],
  ['gemini-3.8-flash', 3],
  ['gemini-3.6-flash', 3],
  ['gemini-3.5-flash-lite', 2],
  ['gemini-3.1-flash-lite', 2],
  ['gemini-flash-latest', 2],
  ['gemini-flash-lite-latest', 1],
  ['gemma-4-31b-it', 2],
] as const;

/** Long work arrives piece by piece. A model that has not begun after a while, or that goes quiet, gives the work back; one that reached its length limit goes on. */
async function longAnswer(ai: any, model: string, contents: any, config: any, total: number): Promise<string> {
  const began = Date.now(); let all = ''; let turns: any = contents;
  for (let round = 0; round < 3; round++) {
    const ac = new AbortController(); let text = '', reason = ''; let why = ''; let alarm = setTimeout(() => { why = `had written nothing after ${Math.round(FIRST_WORD / 1000)} s`; ac.abort(); }, Math.min(FIRST_WORD, total)); const end = setTimeout(() => { why = 'took too long'; ac.abort(); }, Math.max(1000, total - (Date.now() - began)));
    const stopped = new Promise<never>((_, no) => ac.signal.addEventListener('abort', () => no(new ModelBusy(`${model} ${why}`, 5 * 60_000)), { once: true })); stopped.catch(() => undefined);
    try {
      const stream: any = await Promise.race([ai.models.generateContentStream({ model, contents: turns, config: { ...config, abortSignal: ac.signal } }), stopped]); const it = stream[Symbol.asyncIterator]();
      for (;;) { const x: any = await Promise.race([it.next(), stopped]); if (x.done) break; const t = String(x.value?.text ?? ''); reason = x.value?.candidates?.[0]?.finishReason || reason; text += t; if (t || x.value?.candidates?.[0]?.content?.parts?.length) { /* a model that is thinking is at work too */ clearTimeout(alarm); alarm = setTimeout(() => { why = 'stopped writing'; ac.abort(); }, text ? 50_000 : 110_000); } }
    } catch (e: any) { if (round === 0 && config.thinkingConfig && (e?.status === 400 || /thinking/i.test(String(e?.message)))) { const { thinkingConfig: _t, ...plain } = config; config = plain; round = -1; continue; } if (all) break; throw e; } finally { clearTimeout(alarm); clearTimeout(end); }
    all = all ? joinParts(all, text) : text.trim(); if (reason !== 'MAX_TOKENS' || config.responseMimeType || !text) break;
    turns = [...(Array.isArray(contents) ? contents : [{ role: 'user', parts: [{ text: contents }] }]), { role: 'model', parts: [{ text: all }] }, { role: 'user', parts: [{ text: 'Go on exactly where you stopped. Do not repeat anything and do not comment.' }] }];
  }
  return all.trim();
}

export function geminiAdapter(getAi: () => any, model: string, tier: 1 | 2 | 3): ModelAdapter {
  const open = model.startsWith('gemma'); // Google's open models take their instructions inside the message and have no JSON switch
  return { id: `gemini:${model}`, provider: 'google', maker: 'Google', tier, local: false, contextTokens: 100_000, vision: true, json: true, costPer1kUsd: 0, available: () => !!getAi(),
    complete: async (req) => {
      const ai = getAi(); if (!ai) throw new Error('Gemini is not configured');
      const prompt = open && req.system ? `${req.system}\n\n${req.prompt}` : req.prompt;
      const total = req.maxMs ?? MODEL_WAIT; const contents = req.images?.length ? [{ role: 'user', parts: [{ text: prompt }, ...req.images.map((d) => ({ inlineData: { mimeType: 'image/jpeg', data: d } }))] }] : prompt;
      const think: { thinkingConfig?: { thinkingLevel: string } } = req.think && /^gemini-(?:[3-9]|\d\d|helium)/.test(model) ? { thinkingConfig: { thinkingLevel: req.think.toUpperCase() } } : {};
      const config = { temperature: req.temperature ?? 0.2, httpOptions: { timeout: total }, ...(req.system && !open ? { systemInstruction: req.system } : {}), ...(req.schema && !open ? { responseMimeType: 'application/json' } : {}) }; let text = '';
      try {
        if (total > 60_000 && typeof ai.models.generateContentStream === 'function') text = await longAnswer(ai, model, contents, { ...config, ...(think.thinkingConfig ? { thinkingConfig: { ...think.thinkingConfig, includeThoughts: true } } : {}) }, total);
        else {
          const once = (c: object) => ai.models.generateContent({ model, contents, config: c }); const plain = (e: any) => { if (req.think && (e?.status === 400 || /thinking/i.test(String(e?.message)))) return once(config); throw e; };
          const got: any = await once({ ...config, ...think }).catch(plain); text = String(got?.text || '').trim(); if (!text) throw Error(`Empty model response${got?.candidates?.[0]?.finishReason ? ` (${got.candidates[0].finishReason})` : ''}`);
        }
      } catch (e: any) { if (e instanceof ModelBusy) throw e; const m = String(e?.message || e); if (e?.status === 429 || /RESOURCE_EXHAUSTED|\b429\b/.test(m)) throw new ModelBusy(m.slice(0, 160), /per.?day/i.test(m) ? 3_600_000 : 45_000); if (e?.status === 503 || /UNAVAILABLE|overloaded|\b503\b/i.test(m)) throw new ModelBusy(m.slice(0, 160), 30_000); throw e; }
      if (!text) throw Error('Empty model response');
      return text;
    } };
}
