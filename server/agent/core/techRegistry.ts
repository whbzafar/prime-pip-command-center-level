import os from 'os';
import { VersionedStore, type Kv } from './persist.js';
import type { TechRecord } from './discovery.js';

/**
 * TECHNOLOGY REGISTRY — persistent, shared record of technologies the agent has found or been told about, with the facts needed to
 * decide whether one can replace a missing capability on THIS host. Nothing here installs or runs anything.
 * Seed entries are engineer-curated pointers marked "not_yet_verified": a pointer is not evidence that it works here.
 */
export type IntegrationStatus = 'not_yet_verified' | 'verified_on_host' | 'integrated' | 'rejected';
export type SecurityReview = 'not_reviewed' | 'metadata_screened' | 'human_approved' | 'rejected';
export interface TechEntry {
  id: string; name: string; officialUrl: string; repository: string; description: string; licence: string;
  capabilities: string[]; dependencies: string[]; hardware: { gpu: 'none' | 'optional' | 'required' | 'unknown'; minRamGb: number | null; cpuFriendly: boolean | null; notes: string };
  integrationStatus: IntegrationStatus; lastVerified: string | null; limitations: string[]; supportingResearch: string[]; securityReview: SecurityReview;
  origin: 'seed' | 'discovery' | 'manual'; addedAt: string; evidence: { score: number; parts: Record<string, number> } | null; flags: string[];
}
export interface HostProfile { gpu: boolean; ramGb: number; cpus: number; platform: string }
export const hostProfile = (gpu = false): HostProfile => ({ gpu, ramGb: Math.round((os.totalmem() / 2 ** 30) * 10) / 10, cpus: os.cpus().length, platform: `${process.platform}/${process.arch}` });

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const PERMISSIVE = /^(mit|apache-2\.0|bsd-[23]-clause|isc|mpl-2\.0|unlicense|cc0-1\.0|zlib|psf)/i; const COPYLEFT = /^(l?gpl|agpl|cc-by-sa|epl|eupl)/i; const RESTRICTED = /^(cc-by-nc|other|unknown|noassertion|proprietary|)$/i;
const CPU_HINT = /\b(gguf|ggml|quantized|quantised|int4|int8|4-?bit|8-?bit|onnx|cpu|llama\.cpp|openvino|tflite|wasm|webassembly|ctranslate2)\b/i; const GPU_HINT = /\b(cuda|nvidia|a100|h100|rtx|requires gpu|gpu only)\b/i;

/** Multi-factor evidence score (0–100). Popularity is deliberately capped at 10 points so stars alone can never carry a technology. */
export function scoreEntry(e: Pick<TechEntry, 'licence' | 'description' | 'hardware' | 'supportingResearch' | 'flags'>, signals: { stars?: number; updated?: string; archived?: boolean } = {}, now = Date.now()) {
  const licence = PERMISSIVE.test(e.licence) ? 25 : COPYLEFT.test(e.licence) ? 15 : RESTRICTED.test(e.licence) ? 3 : 8;
  const ageDays = signals.updated ? (now - Date.parse(signals.updated)) / 86_400_000 : NaN; const maintenance = signals.archived ? 0 : isNaN(ageDays) ? 8 : ageDays < 180 ? 20 : ageDays < 540 ? 13 : ageDays < 1100 ? 6 : 2;
  const hardware = e.hardware.cpuFriendly === true ? 20 : e.hardware.gpu === 'optional' || e.hardware.gpu === 'none' ? 18 : e.hardware.gpu === 'required' ? 3 : 8;
  const security = Math.max(0, 15 - 5 * e.flags.length); const evidence = Math.min(10, e.supportingResearch.length * 4);
  const popularity = Math.min(10, signals.stars ? Math.round(Math.log10(signals.stars + 1) * 2.2) : 0);
  const parts = { licence, maintenance, hardware, security, evidence, popularity }; return { score: Object.values(parts).reduce((a, b) => a + b, 0), parts };
}
export function inferHardware(text: string): TechEntry['hardware'] {
  const cpu = CPU_HINT.test(text), gpu = GPU_HINT.test(text);
  return { gpu: gpu && !cpu ? 'required' : cpu ? 'optional' : 'unknown', minRamGb: null, cpuFriendly: cpu ? true : gpu ? false : null, notes: cpu ? 'CPU/quantized runtime mentioned in its own description' : gpu ? 'GPU mentioned in its own description' : 'hardware needs not stated in metadata; verify before relying on it' };
}

const seed = (name: string, officialUrl: string, repository: string, description: string, licence: string, capabilities: string[], hw: TechEntry['hardware'], limitations: string[], deps: string[] = []): TechEntry => ({
  id: slug(name), name, officialUrl, repository, description, licence, capabilities, dependencies: deps, hardware: hw, integrationStatus: 'not_yet_verified', lastVerified: null, limitations, supportingResearch: [], securityReview: 'not_reviewed', origin: 'seed', addedAt: '2026-12-11T00:00:00.000Z', evidence: null, flags: [],
});
/** Curated pointers to real, widely known projects that could replace GPU-only or missing capabilities. Licences are as published by each project; confirm before shipping. */
export const SEED: TechEntry[] = [
  seed('SymPy', 'https://www.sympy.org', 'https://github.com/sympy/sympy', 'Python computer algebra system', 'BSD-3-Clause', ['symbolic-math'], { gpu: 'none', minRamGb: 0.5, cpuFriendly: true, notes: 'pure Python' }, ['needs a Python runtime; not installed on the app server by default']),
  seed('Z3', 'https://github.com/Z3Prover/z3', 'https://github.com/Z3Prover/z3', 'SMT solver for constraint solving and verification', 'MIT', ['formal-verification', 'symbolic-math'], { gpu: 'none', minRamGb: 0.5, cpuFriendly: true, notes: 'native library' }, ['needs the z3 Python bindings or the z3 binary']),
  seed('math.js', 'https://mathjs.org', 'https://github.com/josdejong/mathjs', 'JavaScript maths library with symbolic derivative and simplify', 'Apache-2.0', ['symbolic-math'], { gpu: 'none', minRamGb: 0.2, cpuFriendly: true, notes: 'pure JavaScript, runs in this Node process' }, ['symbolic power is far smaller than SymPy (derivative/simplify only)']),
  seed('Nerdamer', 'https://nerdamer.com', 'https://github.com/jiggzson/nerdamer', 'JavaScript symbolic maths: solve, integrate, differentiate', 'MIT', ['symbolic-math'], { gpu: 'none', minRamGb: 0.2, cpuFriendly: true, notes: 'pure JavaScript' }, ['integration coverage is partial']),
  seed('llama.cpp', 'https://github.com/ggml-org/llama.cpp', 'https://github.com/ggml-org/llama.cpp', 'C/C++ inference for quantized open-weight language models on CPU', 'MIT', ['local-llm'], { gpu: 'optional', minRamGb: 4, cpuFriendly: true, notes: 'GGUF quantized models; small models run on CPU, slowly' }, ['model weights are separate downloads with their own licences']),
  seed('whisper.cpp', 'https://github.com/ggml-org/whisper.cpp', 'https://github.com/ggml-org/whisper.cpp', 'CPU speech-to-text using Whisper models', 'MIT', ['speech-to-text'], { gpu: 'optional', minRamGb: 1, cpuFriendly: true, notes: 'quantized models available' }, ['slower than real time for large models on small CPUs']),
  seed('stable-diffusion.cpp', 'https://github.com/leejet/stable-diffusion.cpp', 'https://github.com/leejet/stable-diffusion.cpp', 'Diffusion image generation in C/C++ with CPU backend and quantization', 'MIT', ['image-generation'], { gpu: 'optional', minRamGb: 4, cpuFriendly: true, notes: 'CPU works; minutes per image' }, ['quality and speed far below GPU pipelines', 'model weights carry their own licences']),
  seed('ONNX Runtime', 'https://onnxruntime.ai', 'https://github.com/microsoft/onnxruntime', 'Cross-platform inference engine with CPU execution provider', 'MIT', ['local-llm', 'speech-to-text', 'image-generation'], { gpu: 'optional', minRamGb: 1, cpuFriendly: true, notes: 'runs exported ONNX models on CPU' }, ['needs a model exported to ONNX']),
  seed('Piper', 'https://github.com/rhasspy/piper', 'https://github.com/rhasspy/piper', 'Fast local neural text-to-speech for CPU', 'MIT', ['text-to-speech'], { gpu: 'none', minRamGb: 0.5, cpuFriendly: true, notes: 'real-time on modest CPUs' }, ['the original repository was archived; check the maintained successor and each voice licence']),
  seed('OpenSCAD', 'https://openscad.org', 'https://github.com/openscad/openscad', 'Script-driven parametric CAD with STL export', 'GPL-2.0', ['3d-and-cad'], { gpu: 'none', minRamGb: 0.5, cpuFriendly: true, notes: 'command-line render' }, ['GPL: run as a separate process, do not link']),
  seed('FFmpeg', 'https://ffmpeg.org', 'https://github.com/FFmpeg/FFmpeg', 'Audio/video processing, encoding and assembly', 'LGPL-2.1', ['audio-processing', 'video-generation'], { gpu: 'none', minRamGb: 0.5, cpuFriendly: true, notes: 'procedural video (slides, motion graphics, subtitles) renders on CPU' }, ['assembles media; does not generate photoreal footage']),
];

export class TechRegistry {
  private store: VersionedStore<TechEntry>;
  constructor(kv: Kv, private now: () => number = Date.now) { this.store = new VersionedStore<TechEntry>(kv, 'techreg'); }
  /** Idempotent: adds seeds that are missing, never overwrites an entry that has been verified, reviewed or edited. */
  private seeded?: Promise<void>;
  async ensureSeeded(): Promise<void> { this.seeded ||= this.seedNow().catch((e) => { this.seeded = undefined; throw e; }); return this.seeded; }
  private async seedNow() { for (const s of SEED) { if (!(await this.store.get(s.id))) { const r = scoreEntry(s); await this.store.put(s.id, { ...s, evidence: r }, { by: 'seed', reason: 'curated pointer' }); } } }
  async list(): Promise<TechEntry[]> { await this.ensureSeeded(); return (await this.store.all()).map((x) => x.rec.value).sort((a, b) => (b.evidence?.score ?? 0) - (a.evidence?.score ?? 0)); }
  async get(id: string) { await this.ensureSeeded(); return (await this.store.get(id))?.value; }
  /** Adds or refreshes an entry from a ranked discovery result. Existing review/verification state is preserved. */
  async upsertFromDiscovery(t: TechRecord, capability?: string): Promise<TechEntry> {
    const id = slug(t.name.replace(/^[^/]+\//, '') || t.name); const cur = await this.get(id); const isPaper = ['arxiv', 'openalex', 'semanticscholar', 'crossref', 'openreview'].includes(t.source);
    const base: TechEntry = cur || { id, name: t.name, officialUrl: t.url, repository: /github|gitlab|huggingface|modelscope|zenodo/.test(t.url) ? t.url : '', description: t.description.slice(0, 400), licence: t.license || 'unknown', capabilities: [], dependencies: [], hardware: inferHardware(`${t.name} ${t.description}`), integrationStatus: 'not_yet_verified', lastVerified: null, limitations: [], supportingResearch: [], securityReview: 'metadata_screened', origin: 'discovery', addedAt: new Date(this.now()).toISOString(), evidence: null, flags: [] };
    const e: TechEntry = { ...base, capabilities: [...new Set([...base.capabilities, ...(capability ? [capability] : [])])], flags: [...new Set([...base.flags, ...t.flags])], supportingResearch: isPaper ? [...new Set([...base.supportingResearch, t.url])].slice(0, 10) : base.supportingResearch };
    if (!cur) e.limitations = ['found by automated search; nothing about it has been tested here'];
    const r = scoreEntry(e, { stars: t.stars, updated: t.updated, archived: t.archived }, this.now()); e.evidence = r;
    await this.store.put(id, e, { by: 'discovery', reason: `source ${t.source}`, source: t.url }); return e;
  }
  async markVerified(id: string, ok: boolean, note: string, by: string) { const e = await this.get(id); if (!e) throw new Error('Unknown technology.'); const n: TechEntry = { ...e, integrationStatus: ok ? 'verified_on_host' : 'not_yet_verified', lastVerified: new Date(this.now()).toISOString(), limitations: [...e.limitations, `verification note: ${note.slice(0, 160)}`].slice(-8) }; await this.store.put(id, n, { by, reason: note.slice(0, 80) }); return n; }
  async setReview(id: string, s: SecurityReview, by: string) { const e = await this.get(id); if (!e) throw new Error('Unknown technology.'); const n: TechEntry = { ...e, securityReview: s, integrationStatus: s === 'rejected' ? 'rejected' : e.integrationStatus }; await this.store.put(id, n, { by, reason: `security review: ${s}` }); return n; }
}

/** Hardware-aware blocker resolution: for a missing capability, which registered technologies could realistically run on THIS host? */
export type Fit = 'runs_on_this_host' | 'needs_more_ram' | 'needs_gpu' | 'unknown_requirements' | 'rejected';
export interface Alternative { id: string; name: string; url: string; licence: string; fit: Fit; why: string; score: number; integrationStatus: IntegrationStatus; securityReview: SecurityReview; installIsAutomatic: false }
export interface Resolution { capability: string; host: HostProfile; alternatives: Alternative[]; recommendation: string; honest: string }
export function resolveBlocker(capability: string, entries: TechEntry[], host: HostProfile = hostProfile()): Resolution {
  const alts: Alternative[] = entries.filter((e) => e.capabilities.includes(capability)).map((e) => {
    const h = e.hardware; let fit: Fit; let why: string;
    if (e.integrationStatus === 'rejected' || e.securityReview === 'rejected') { fit = 'rejected'; why = 'rejected in review'; }
    else if (h.gpu === 'required' && !host.gpu) { fit = 'needs_gpu'; why = 'its own documentation requires a GPU; this host has none'; }
    else if (h.minRamGb != null && h.minRamGb > host.ramGb) { fit = 'needs_more_ram'; why = `needs about ${h.minRamGb} GB RAM; host has ${host.ramGb} GB`; }
    else if (h.cpuFriendly === true || h.gpu === 'none' || h.gpu === 'optional' || (h.gpu === 'required' && host.gpu)) { fit = 'runs_on_this_host'; why = h.gpu === 'required' ? 'needs a GPU and this host has one' : h.notes || 'CPU path available'; }
    else { fit = 'unknown_requirements'; why = 'hardware needs are not stated; test before relying on it'; }
    return { id: e.id, name: e.name, url: e.officialUrl, licence: e.licence, fit, why, score: e.evidence?.score ?? 0, integrationStatus: e.integrationStatus, securityReview: e.securityReview, installIsAutomatic: false as const };
  });
  const rank: Record<Fit, number> = { runs_on_this_host: 0, unknown_requirements: 1, needs_more_ram: 2, needs_gpu: 3, rejected: 4 }; alts.sort((a, b) => rank[a.fit] - rank[b.fit] || b.score - a.score);
  const best = alts.find((a) => a.fit === 'runs_on_this_host');
  return { capability, host, alternatives: alts, recommendation: best ? `${best.name} (${best.licence}) is the best-fitting registered option for this host. It still needs your approval and a real test before use.` : alts.length ? 'Registered options exist but none is known to fit this host; see each reason.' : 'No registered technology covers this capability yet. Run a discovery search to add candidates.', honest: 'These are candidates from metadata. Nothing has been downloaded, installed or run, and none is claimed to work until verified on this host.' };
}
