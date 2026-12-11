import os from 'os';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { createRequire } from 'module';

/**
 * CAPABILITY REGISTRY — what this machine can REALLY do right now. Availability is probed at run time (binaries, libraries,
 * RAM, GPU), never assumed. A capability is "ready_tested" only after its self-test actually ran and passed here.
 * The catalogue lists technologies the owner asked us to investigate; most heavy ones are honestly marked as needing
 * external compute because this server has no GPU.
 */
export type CapStatus = 'ready_tested' | 'available_not_validated' | 'requires_authorization' | 'requires_external_compute' | 'experimental' | 'unavailable' | 'deprecated';
export interface Requirement { binaries?: string[]; nodeModules?: string[]; pyModules?: string[]; gpu?: boolean; ramGb?: number; authorization?: string }
export interface CapDef { id: string; domain: string; description: string; tech: string[]; requires: Requirement; cost: 'free' | 'free-tier-limited' | 'paid'; time: string; limitations: string; alternatives: string[]; selfTest?: (dir: string) => Promise<{ ok: boolean; detail: string }>; builtin?: 'tested' | 'unvalidated' | 'experimental' }
export interface CapEntry { id: string; domain: string; description: string; tech: string[]; status: CapStatus; reason: string; hardware: string; cost: CapDef['cost']; time: string; limitations: string; alternatives: string[]; validatedAt?: number; version: string }

const run = (cmd: string, args: string[], ms = 4000) => new Promise<{ ok: boolean; out: string }>((res) => { try { execFile(cmd, args, { timeout: ms, maxBuffer: 1 << 20 }, (e, so, se) => res({ ok: !e, out: String(so || se || '').slice(0, 400) })); } catch { res({ ok: false, out: '' }); } });
const hasBinary = async (b: string) => (await run('which', [b])).ok;
const hasPy = async (m: string) => (await run('python3', ['-c', `import ${m}`], 8000)).ok;
const nodeReq = createRequire(path.join(process.cwd(), 'package.json')); // not import.meta.url: undefined in the CJS server bundle
const hasNodeModule = (m: string) => { try { nodeReq.resolve(m); return true; } catch { try { return fs.existsSync(path.join(process.cwd(), 'node_modules', m)); } catch { return false; } } };
export const hasGpu = async () => (await hasBinary('nvidia-smi')) && (await run('nvidia-smi', ['-L'])).ok;

export const ffmpegSelfTest = async (dir: string) => {
  const f = path.join(dir, `selftest-${Date.now()}.wav`);
  try {
    const g = await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-ar', '22050', f], 15000); if (!g.ok) return { ok: false, detail: 'ffmpeg could not generate a test tone' };
    const size = fs.statSync(f).size; const p = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f], 8000); const d = parseFloat(p.out);
    return size > 10_000 && d > 0.9 && d < 1.2 ? { ok: true, detail: `generated and re-read a ${d.toFixed(2)} s WAV (${size} bytes)` } : { ok: false, detail: `unexpected file (size ${size}, duration ${p.out.trim()})` };
  } catch (e: any) { return { ok: false, detail: String(e?.message || e).slice(0, 120) }; } finally { try { fs.unlinkSync(f); } catch { /* none */ } }
};

export const CATALOGUE: CapDef[] = [
  { id: 'trading-rule-codegen', domain: 'trading', description: 'Rules to Pine/MQL5/docs with look-ahead and out-of-sample checks', tech: ['built-in'], requires: {}, cost: 'free', time: 'seconds', limitations: 'Supported rule vocabulary only. MQL5 is not compiled here.', alternatives: [], builtin: 'tested' },
  { id: 'course-learning', domain: 'learning', description: 'Transcripts, SRT/VTT, PDFs, public pages to cited concepts, quizzes, draft skills', tech: ['built-in', 'pdf-parse'], requires: { nodeModules: ['pdf-parse'] }, cost: 'free', time: 'seconds', limitations: 'No YouTube or paywalled scraping. Rule-based extraction unless a model answers.', alternatives: [], builtin: 'tested' },
  { id: 'teaching-studio', domain: 'learning', description: 'Consented screen and voice lessons with assessment on unseen examples', tech: ['built-in'], requires: {}, cost: 'free', time: 'minutes', limitations: 'Browser capture UI never exercised in a real browser session.', alternatives: [], builtin: 'unvalidated' },
  { id: 'pure-tool-construction', domain: 'engineering', description: 'Generate small pure JavaScript tools and test them in a sandbox', tech: ['worker_threads', 'vm'], requires: {}, cost: 'free', time: 'seconds', limitations: 'Pure functions only: no network, files, dependencies or privileges. Needs a model to write the code.', alternatives: [], builtin: 'tested' },
  { id: 'audio-processing', domain: 'audio', description: 'Convert, normalise, trim, mix and verify audio; burn subtitles; assemble video from existing media', tech: ['FFmpeg'], requires: { binaries: ['ffmpeg', 'ffprobe'] }, cost: 'free', time: 'seconds', limitations: 'Processes media; it does not compose music or voices.', alternatives: [], selfTest: ffmpegSelfTest },
  { id: 'speech-to-text', domain: 'audio', description: 'Transcribe speech locally', tech: ['Whisper'], requires: { pyModules: ['whisper'], ramGb: 4 }, cost: 'free', time: 'minutes per hour of audio on CPU', limitations: 'Not installed here. The browser Web Speech API is used for live capture instead (sends audio to Google in Chrome).', alternatives: ['Browser Web Speech API', 'WhisperAI connector with your own account'] },
  { id: 'text-to-speech', domain: 'audio', description: 'Narration voices', tech: ['Piper', 'Kokoro'], requires: { binaries: ['piper'] }, cost: 'free', time: 'seconds', limitations: 'Piper is not installed here; voices must be downloaded and their licences checked.', alternatives: ['Browser speechSynthesis (robotic, not exportable as a file)'] },
  { id: 'singing-and-music', domain: 'audio', description: 'Original songs with vocals and accompaniment', tech: ['ACE-Step 1.5', 'DiffSinger'], requires: { gpu: true, ramGb: 16 }, cost: 'free-tier-limited', time: 'minutes per song on a GPU', limitations: 'Needs a GPU worker. This server has none, so no audio is faked here. Voice cloning needs documented consent.', alternatives: ['Write lyrics and arrangement here, render on a rented/own GPU or a hosted service you authorise'] },
  { id: 'video-generation', domain: 'video', description: 'Generated video clips', tech: ['Wan 2.2', 'ComfyUI', 'Diffusers'], requires: { gpu: true, ramGb: 24 }, cost: 'free-tier-limited', time: 'minutes per clip on a GPU', limitations: 'GPU required. Not available on this server.', alternatives: ['Assemble existing images/audio into video with FFmpeg', 'Remotion for programmatic motion graphics (needs a render worker)'] },
  { id: 'image-generation', domain: 'visual', description: 'Generated images', tech: ['Diffusers', 'ComfyUI'], requires: { gpu: true, ramGb: 12 }, cost: 'free-tier-limited', time: 'seconds on a GPU', limitations: 'GPU required here. SVG and charts can be produced without one.', alternatives: ['SVG/HTML graphics generated as code', 'sharp for resizing and format conversion'] },
  { id: 'image-processing', domain: 'visual', description: 'Resize, convert and compose images', tech: ['sharp'], requires: { nodeModules: ['sharp'] }, cost: 'free', time: 'milliseconds', limitations: 'Editing only, no generation.', alternatives: [] },
  { id: 'spreadsheet-files', domain: 'documents', description: 'Read and write .xlsx', tech: ['xlsx'], requires: { nodeModules: ['xlsx'] }, cost: 'free', time: 'seconds', limitations: 'Formula recalculation is not performed by this library.', alternatives: [] },
  { id: 'browser-automation', domain: 'computer-use', description: 'Controlled browser sessions', tech: ['Playwright'], requires: { nodeModules: ['playwright-core'], authorization: 'Per-site permission; never bypasses logins, CAPTCHAs or paywalls' }, cost: 'free', time: 'seconds', limitations: 'Needs a browser binary on the host; actions with consequences need your approval.', alternatives: [] },
  { id: 'symbolic-math', domain: 'science', description: 'Symbolic algebra and calculus', tech: ['SymPy'], requires: { pyModules: ['sympy'] }, cost: 'free', time: 'seconds', limitations: 'Not installed here. Exact arithmetic on expressions is available through the built-in verifier.', alternatives: ['Built-in exact arithmetic verifier'] },
  { id: 'formal-verification', domain: 'science', description: 'Constraint solving and proofs', tech: ['Z3', 'Lean 4'], requires: { pyModules: ['z3'] }, cost: 'free', time: 'seconds', limitations: 'Not installed here.', alternatives: [] },
  { id: 'local-llm', domain: 'models', description: 'Run an open-weight language model on this host', tech: ['llama.cpp', 'Ollama', 'Qwen3-Omni'], requires: { binaries: ['ollama'], ramGb: 16 }, cost: 'free', time: 'varies', limitations: 'Needs RAM and ideally a GPU. Qwen3-Omni in full needs a GPU server.', alternatives: ['Gemini free key pool already used by the app'] },
  { id: '3d-and-cad', domain: 'engineering', description: 'Parametric 3D models and STL export', tech: ['OpenSCAD', 'Blender', 'FreeCAD'], requires: { binaries: ['openscad'] }, cost: 'free', time: 'seconds', limitations: 'Not installed here. Designs are not engineering-certified.', alternatives: ['Three.js scenes generated as code'] },
  { id: 'live-trading', domain: 'trading', description: 'Automatic order execution', tech: [], requires: { authorization: 'Disabled by design' }, cost: 'free', time: '-', limitations: 'Never enabled by the agent.', alternatives: ['Generate the EA and run it yourself in MT5 on demo first'] },
];

export class CapabilityRegistry {
  private cache: { at: number; entries: CapEntry[] } | null = null; private validated = new Map<string, { at: number; detail: string }>();
  constructor(private dataDir: string, private opts: { gpu?: () => Promise<boolean>; ramGb?: () => number; probe?: { binary?: (b: string) => Promise<boolean>; py?: (m: string) => Promise<boolean>; node?: (m: string) => boolean } } = {}) {}
  private async eval(c: CapDef, gpu: boolean, ramGb: number): Promise<CapEntry> {
    const p = this.opts.probe || {}; const bin = p.binary || hasBinary, py = p.py || hasPy, nm = p.node || hasNodeModule; const r = c.requires; const miss: string[] = [];
    for (const b of r.binaries || []) if (!(await bin(b))) miss.push(`binary ${b}`);
    for (const m of r.nodeModules || []) if (!nm(m)) miss.push(`package ${m}`);
    for (const m of r.pyModules || []) if (!(await py(m))) miss.push(`python module ${m}`);
    const hw = [r.gpu ? 'GPU' : '', r.ramGb ? `${r.ramGb} GB RAM` : ''].filter(Boolean).join(', ') || 'CPU only';
    const base = { id: c.id, domain: c.domain, description: c.description, tech: c.tech, hardware: hw, cost: c.cost, time: c.time, limitations: c.limitations, alternatives: c.alternatives, version: '1' };
    if (c.id === 'live-trading') return { ...base, status: 'requires_authorization', reason: 'Disabled by design; only you can enable it, in code.' };
    if (r.gpu && !gpu) return { ...base, status: 'requires_external_compute', reason: 'No GPU on this host. It cannot run here; no output will be simulated.' };
    if (r.ramGb && ramGb < r.ramGb && !miss.length) return { ...base, status: 'requires_external_compute', reason: `Needs about ${r.ramGb} GB RAM; this host has ${ramGb.toFixed(1)} GB.` };
    if (miss.length) return { ...base, status: 'unavailable', reason: `Missing: ${miss.join(', ')}.` };
    if (r.authorization) return { ...base, status: 'requires_authorization', reason: r.authorization };
    if (c.builtin === 'tested') return { ...base, status: 'ready_tested', reason: 'Built in and covered by automated tests.' };
    if (c.builtin === 'experimental') return { ...base, status: 'experimental', reason: 'Built in, no evidence yet.' };
    if (c.selfTest) { const v = this.validated.get(c.id); return v ? { ...base, status: 'ready_tested', reason: `Self-test passed: ${v.detail}`, validatedAt: v.at } : { ...base, status: 'available_not_validated', reason: 'Present on this host; run its self-test to validate.' }; }
    return { ...base, status: 'available_not_validated', reason: c.builtin === 'unvalidated' ? 'Built in but not exercised end to end.' : 'Present on this host but no self-test has run.' };
  }
  async inventory(force = false): Promise<CapEntry[]> {
    if (!force && this.cache && Date.now() - this.cache.at < 60_000) return this.cache.entries;
    const gpu = this.opts.gpu ? await this.opts.gpu() : await hasGpu(); const ram = this.opts.ramGb ? this.opts.ramGb() : os.totalmem() / 2 ** 30;
    const entries: CapEntry[] = []; for (const c of CATALOGUE) entries.push(await this.eval(c, gpu, ram)); this.cache = { at: Date.now(), entries }; return entries;
  }
  /** Runs a capability's real self-test on this host and records the result. */
  async validate(id: string): Promise<CapEntry> {
    const c = CATALOGUE.find((x) => x.id === id); if (!c) throw new Error('Unknown capability.'); if (!c.selfTest) throw new Error('This capability has no self-test.');
    const cur = (await this.inventory(true)).find((e) => e.id === id)!; if (cur.status === 'unavailable' || cur.status === 'requires_external_compute') return cur;
    fs.mkdirSync(path.join(this.dataDir, 'aion', 'tmp'), { recursive: true }); const r = await c.selfTest(path.join(this.dataDir, 'aion', 'tmp'));
    if (r.ok) this.validated.set(id, { at: Date.now(), detail: r.detail }); else this.validated.delete(id); const e = (await this.inventory(true)).find((x) => x.id === id)!; return r.ok ? e : { ...e, status: 'available_not_validated', reason: `Self-test failed: ${r.detail}` };
  }
  async get(id: string) { return (await this.inventory()).find((e) => e.id === id); }
}
