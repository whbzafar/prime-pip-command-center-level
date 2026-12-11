# AION — Prime Agent upgrade: audit, architecture, status

Terminal: `npx tsx scripts/aion.ts manifest | verify "<expr>" <claimed> | scan "<text>" | demo`
Tests: `npx vitest run server/agent/core`   API (staff only): `GET /api/agent/core/manifest`, `POST /api/agent/core/verify/arithmetic`, `POST /api/agent/core/guard/scan`

## 1. Audit of the existing agent (Phase 0)
| Area | What exists | State |
|---|---|---|
| Chat engine | `server/agent/chat.ts`: modes learn / ask / act / auto, JSON-only replies, notes as memory, strict action whitelist | Works, tested |
| Per-user memory | `assist.ts` + `conversations.ts`: personal space per verified session, versioned chats | Works, tested |
| Capacity | `assist.ts`: Gemini key pool, fair scheduler, failover to compatible engines | Works |
| Rules / backtest | `rule.ts`, `backtest.ts`, `scan.ts`, `smc.ts` | Works, tested; one backtest at a time |
| Code generation | `codegen.ts`: rule to Pine and MQL5, robustness stats | Works, tested |
| Studio | `studio.ts` (page builder, sandboxed HTML) | Works, tested |
| Voice | `voice.ts` | Works |
| UI | `src/components/PrimeAgentChat.tsx` | Works |
| Missing | Tool registry with approvals, executable skill store, model-agnostic router, resumable jobs, verification engine, injection defence, honest capability manifest | **Added in `server/agent/core`** |
| Not built | Screen/voice demonstration capture, course ingestion, vector/graph memory, local inference, weight training | See status table |

Existing behaviour and user data were not changed. New code lives only in `server/agent/core/`, `scripts/aion.ts`, `docs/`, plus two lines in `server.ts` that mount the staff-only route.

## 2. Architecture (new core)
| Module | Purpose |
|---|---|
| `expr.ts` | Safe exact arithmetic (no `eval`) |
| `schema.ts` | Typed input/output validation for tools and models |
| `guard.ts` | Untrusted-content wrapping, injection scan, protected-settings guard for any optimiser |
| `toolRegistry.ts` | Tools declare schema, scopes, side effects, credentials, rate limit, cost, errors. New tools are `pending_review`; money/publish/delete/trade need a fresh human approval per call; live trading is off |
| `genome.ts` | Dynamic Cognitive Genome: versioned graphs of typed operators, budgets, candidate comparison, library that keeps only held-out-validated graphs |
| `skillLibrary.ts` | Skills as executable, tested records with lifecycle discovered → learned → practiced → tested → validated → available → deprecated |
| `modelRouter.ts` | Provider-agnostic routing: capability + context + budget filter, local-first, fallback, JSON validation, cost/latency stats |
| `taskEngine.ts` | Dependency graph, retries, budgets, cancellation, resume from checkpoints |
| `verify.ts` | Exact arithmetic, look-ahead/repainting detector, overfit sanity check, claim classification, reports |
| `memory.ts` | Eight memory layers, per-user isolation, contradiction detection, deletion |
| `index.ts` | Capability manifest (the single source of truth for what is real) |

## 3. Capability status
See `MANIFEST` in `server/agent/core/index.ts` (printed by `aion.ts manifest`). Summary:
- **Implemented and tested:** tool registry, injection scanner (heuristic), optimiser guard, skill library, model router, task engine, verification.
- **Implemented, not fully validated:** layered memory (keyword retrieval only), the existing trading chat agent.
- **Experimental:** cognitive genome. No evidence yet that it beats fixed workflows on unfamiliar tasks; no novelty claim made.
- **Planned:** live screen/voice learning, course ingestion, model-weight training (LoRA etc.).
- **Blocked:** local model inference (server too small), live trading (disabled by design).

## 4. Limits and rules kept
- No claim of AGI, superiority over other assistants, or profitability. No benchmark has been run yet (ARC-AGI, SWE-bench, GAIA, WebArena, OSWorld are future work).
- The injection scanner is pattern-based and can be evaded; tool results must also stay in data-only positions in prompts.
- The in-memory stores reset on restart; persistent stores are the next step before relying on resume across restarts.
- Paywalls, DRM and CAPTCHAs are never bypassed; course learning will use user-authorised uploads/transcripts only.

## 5. Next phases (each needs its own tests before being marked implemented)
1. Persist skills, jobs and memory in the existing durable store; wire the router to the Gemini key pool and expose chat actions that call validated skills.
2. Teaching Studio: consented screen/voice capture with scene-change sampling, OCR, rule extraction with clarification questions.
3. Course ingestion from uploaded transcripts/PDFs, with citations and mastery tests.
4. Trading lab: rules to Pine/MQL5 with look-ahead check and walk-forward validation wired into `verify.ts`.
5. Benchmarks and a fair baseline comparison before any performance claim.

## 6. Rollback
All changes are additive. To remove: delete `server/agent/core/`, `scripts/aion.ts`, this file, and the two `coreRouter` lines in `server.ts`.
