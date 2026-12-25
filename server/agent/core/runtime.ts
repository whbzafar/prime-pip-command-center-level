import path from 'path';
import { FileKv } from './persist.js';
import { SkillVault } from './skillVault.js';
import { KnowledgeBase } from './knowledge.js';
import { PersistentJobStore } from './jobStore.js';
import { TaskEngine } from './taskEngine.js';
import { ModelBusy, ModelRouter, type ModelAdapter, MODEL_WAIT } from './modelRouter.js';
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
export const primeModels = [
  ['gemini-3.8-flash', 3],
  ['gemini-3.1-flash-lite', 2],
  ['gemini-flash-latest', 2],
  ['gemini-flash-lite-latest', 1],
  ['gemma-4-31b-it', 2],
] as const;

export function geminiAdapter(getAi: () => any, model: string, tier: 1 | 2 | 3): ModelAdapter {
  const open = model.startsWith('gemma'); // Google's open models take their instructions inside the message and have no JSON switch
  return { id: `gemini:${model}`, provider: 'google', maker: 'Google', tier, local: false, contextTokens: 100_000, vision: true, json: true, costPer1kUsd: 0, available: () => !!getAi(),
    complete: async (req) => {
      const ai = getAi(); if (!ai) throw new Error('Gemini is not configured');
      const prompt = open && req.system ? `${req.system}\n\n${req.prompt}` : req.prompt;
      let r: any;
      try { r = await ai.models.generateContent({ model, contents: req.images?.length ? [{ role: 'user', parts: [{ text: prompt }, ...req.images.map((d) => ({ inlineData: { mimeType: 'image/jpeg', data: d } }))] }] : prompt, config: { temperature: 0.2, httpOptions: { timeout: req.maxMs ?? MODEL_WAIT }, ...(req.system && !open ? { systemInstruction: req.system } : {}), ...(req.schema && !open ? { responseMimeType: 'application/json' } : {}) } }); }
      catch (e: any) { const m = String(e?.message || e); if (e?.status === 429 || /RESOURCE_EXHAUSTED|\b429\b/.test(m)) throw new ModelBusy(m.slice(0, 160), 45_000); throw e; }
      const text = String(r?.text || '').trim();
      if (!text) throw Error('Empty model response');
      return text;
    } };
}
