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
  { id: 'live-screen-learning', area: 'Perception', status: 'planned', note: 'Needs browser screen-capture consent UI, frame sampling and OCR; not built.' },
  { id: 'course-ingestion', area: 'Learning', status: 'planned', note: 'Needs authorised transcript/upload pipeline; no paywall or DRM bypass will be built.' },
  { id: 'local-model-inference', area: 'Models', status: 'blocked', note: 'Needs a GPU/CPU host with enough RAM; the current free server is too small.' },
  { id: 'live-trading', area: 'Trading', status: 'blocked', note: 'Disabled by design; requires separate authorisation, broker permissions and risk limits.' },
  { id: 'model-weight-training', area: 'Learning', status: 'planned', note: 'Separate controlled pipeline with rollback; memory updates are not training.' },
];

export function createRuntime() {
  return { tools: new ToolRegistry(), skills: new SkillLibrary(), router: new ModelRouter(), genomes: new GenomeLibrary(), memory: new LayeredMemory() };
}
