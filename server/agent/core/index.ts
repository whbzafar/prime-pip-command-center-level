import { ToolRegistry } from './toolRegistry.js';
import { SkillLibrary } from './skillLibrary.js';
import { ModelRouter } from './modelRouter.js';
import { GenomeLibrary } from './genome.js';
import { LayeredMemory } from './memory.js';

export type Status = 'implemented_tested' | 'implemented_not_validated' | 'experimental' | 'blocked' | 'planned';
export interface CapabilityEntry { id: string; area: string; status: Status; note: string }

/** Honest capability manifest. Update an entry only when the matching tests/evidence exist. */
export const MANIFEST: CapabilityEntry[] = [
  { id: 'tool-registry', area: 'Tools & governance', status: 'implemented_tested', note: 'Typed schemas, scopes, review-before-use, per-call human approval for money/publish/delete/trade, rate limits, audit log.' },
  { id: 'untrusted-content', area: 'Security', status: 'implemented_tested', note: 'Injection-pattern scanner and data-wrapping for external content; pattern-based, not a complete defence.' },
  { id: 'optimizer-guard', area: 'Security', status: 'implemented_tested', note: 'Self-improvement patches touching permissions, budgets, evaluation, live trading or production are rejected.' },
  { id: 'skill-library', area: 'Skills', status: 'implemented_tested', note: 'Executable skills with lifecycle; validated only after passing tests incl. held-out cases; retrieval returns validated skills only.' },
  { id: 'cognitive-genome', area: 'Reasoning', status: 'experimental', note: 'Graph of typed operators with budgets and candidate comparison. Works on small computational tasks; no evidence yet that it beats fixed workflows on unfamiliar tasks.' },
  { id: 'model-router', area: 'Models', status: 'implemented_tested', note: 'Capability filter, local-first, fallback, JSON-schema output validation, cost/latency stats. Adapters for real providers are wired in the app (Gemini); local inference adapters are not.' },
  { id: 'task-engine', area: 'Long tasks', status: 'implemented_tested', note: 'Dependency graph, retries with backoff, budgets, cancellation, resume from checkpoints. Store is in-memory unless a persistent Store is supplied.' },
  { id: 'verification', area: 'Verification', status: 'implemented_tested', note: 'Exact arithmetic, look-ahead/repaint detector, out-of-sample sanity check, claim classification.' },
  { id: 'layered-memory', area: 'Memory', status: 'implemented_not_validated', note: 'Eight layers, per-user isolation, contradiction detection. Keyword retrieval only; no vectors or knowledge graph yet.' },
  { id: 'trading-chat-agent', area: 'Existing', status: 'implemented_not_validated', note: 'Existing Prime Agent: teach/ask/act chat, rules, backtest, Pine/MQL5 generation, studio.' },
  { id: 'persistent-storage', area: 'Persistence', status: 'implemented_tested', note: 'Atomic file store with versioned history and rollback for skills, knowledge, jobs, courses, creations and proposals; survives restarts (tested with a real temp directory).' },
  { id: 'hybrid-retrieval', area: 'Memory', status: 'implemented_tested', note: 'BM25 + character-trigram vectors + recency, context packing within a token budget, provenance, contradiction detection. Trigram vectors are a free approximation, not a neural embedding.' },
  { id: 'orchestrator', area: 'Orchestration', status: 'implemented_tested', note: 'Plans over validated skills, reuses saved workflows, repairs with alternates, reports capability gaps. Planning with a model needs a configured Gemini key.' },
  { id: 'teaching-studio-backend', area: 'Perception', status: 'implemented_tested', note: 'Consent, masking, adaptive keyframes, speech/frame alignment, extraction, clarification questions, assessment on unseen labelled examples. Tested with synthetic events.' },
  { id: 'teaching-studio-browser-ui', area: 'Perception', status: 'implemented_not_validated', note: 'getDisplayMedia + Web Speech UI compiles and is wired, but has not been exercised in a real browser session yet. Chrome speech recognition sends audio to Google; this is disclosed in the consent form.' },
  { id: 'course-intelligence', area: 'Learning', status: 'implemented_tested', note: 'User-supplied transcripts, SRT/VTT, PDFs and public pages (SSRF-guarded) become cited concepts, a graph, quizzes with mastery and skill DRAFTS. Does not scrape YouTube or paid platforms. Concept extraction is rule-based unless a model answers; quality on real courses is unmeasured.' },
  { id: 'creation-engine', area: 'Creation', status: 'implemented_tested', note: 'Rule to Pine/MQL5/docs with lint, Pine-engine run, replay look-ahead test and in/out-of-sample split. MQL5 is NOT compiled here. Generation is limited to the supported rule vocabulary; free-form EAs are not generated.' },
  { id: 'controlled-improvement', area: 'Improvement', status: 'implemented_tested', note: 'Failure analysis, replay, workflow distillation, optimiser that only proposes edits to skill graphs, judged on held-out cases, human approval, rollback. Cannot touch permissions, tests or policies. Effect on real usage is unmeasured.' },
  { id: 'local-model-inference', area: 'Models', status: 'blocked', note: 'Needs a GPU/CPU host with enough RAM; the current free server is too small.' },
  { id: 'genesis-engine', area: 'OMNI', status: 'implemented_tested', note: '17-step bounded pipeline: understand, probe registry, find skills/tools, construct up to two candidate pure tools, sandbox-test, compare, preserve, or report exact blockers. Needs a configured model to write candidates; candidate tests are written by the same model, so passing is evidence, not proof.' },
  { id: 'capability-registry', area: 'OMNI', status: 'implemented_tested', note: 'Probes binaries, packages, RAM and GPU at run time. FFmpeg has a real self-test (generates and re-reads a WAV). Heavy generators (songs, video, images, local LLMs) are reported as needing external compute on this host.' },
  { id: 'tool-factory-sandbox', area: 'OMNI', status: 'implemented_tested', note: 'Pure JS tools only, in a memory-capped worker + vm context with no require/process/fetch; infinite loops and memory hogs are killed (tested). Defence in depth, not a proof of isolation; human approval needed before use.' },
  { id: 'agent-skills-packages', area: 'OMNI', status: 'implemented_tested', note: 'SKILL.md import as untrusted and disabled, progressive discovery, export/delete. Bundled scripts are stored, never executed.' },
  { id: 'technology-discovery', area: 'OMNI', status: 'implemented_not_validated', note: '13 source adapters (GitHub, Agent Skills, Hugging Face, arXiv, OpenAlex, Semantic Scholar, Crossref, OpenReview, Zenodo, MCP Registry, ModelScope, Libraries.io, Software Heritage) with rate limits, retry, cache and provenance. LIVE-verified from the build sandbox: GitHub and Agent Skills only. The other hosts were not reachable from that sandbox (egress allowlist); Libraries.io needs a key. Each source is only reported operational after a real probe succeeds (run live check).' },
  { id: 'speech-singing-video-image-generation', area: 'OMNI', status: 'blocked', note: 'ACE-Step, DiffSinger, Wan, Diffusers and ComfyUI need a GPU worker that this server does not have. No audio, video or image is simulated. Planned: an external GPU worker you authorise.' },
  { id: 'live-trading', area: 'Trading', status: 'blocked', note: 'Disabled by design; requires separate authorisation, broker permissions and risk limits.' },
  { id: 'model-weight-training', area: 'Learning', status: 'planned', note: 'Separate controlled pipeline with rollback; memory updates are not training.' },
];

export function createRuntime() {
  return { tools: new ToolRegistry(), skills: new SkillLibrary(), router: new ModelRouter(), genomes: new GenomeLibrary(), memory: new LayeredMemory() };
}
