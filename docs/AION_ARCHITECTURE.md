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

## 3. Capability status (updated after phases 1-6)
`MANIFEST` in `server/agent/core/index.ts` is the source of truth (`npx tsx scripts/aion.ts manifest`). Summary:
- **Implemented and tested:** persistent versioned storage (files on the `appdata` volume), hybrid retrieval, orchestrator over validated skills, Teaching Studio backend, course intelligence, creation engine, controlled improvement, tool registry, injection scanner (heuristic), optimiser guard, skill library, model router, task engine, verification.
- **Implemented, not validated:** Teaching Studio browser UI (screen capture + Web Speech) and Course Studio UI: compiled and wired, never run in a real browser session by me; the existing trading chat agent.
- **Experimental:** cognitive genome. No evidence it beats fixed workflows on unfamiliar tasks.
- **Planned:** model-weight training (LoRA etc.).
- **Blocked:** local model inference (server too small), live trading (disabled by design).

### Modules (server/agent/core)
| Phase | Module | What it does |
|---|---|---|
| 1 | persist, skillVault, knowledge, jobStore, runtime | Atomic file store, versions + rollback, per-user isolation, hybrid retrieval, resumable jobs |
| 2 | orchestrator | Plan, reuse workflow, repair, capability-gap report, preserve solution |
| 3 | vision, teaching | Consent, masking, adaptive keyframes, alignment, extraction, assessment on unseen labelled candles |
| 4 | course | Transcript/SRT/VTT/PDF/public page to cited concepts, graph, quiz, mastery, skill draft |
| 5 | creation | Rule to Pine/MQL5/doc with independent checks; study guides |
| 6 | improvement | Failure analysis, replay, workflow distillation, proposal-only optimiser, human approval, rollback |

## 4. Limits and rules kept
- No claim of AGI, superiority over other assistants, or profitability. No benchmark has been run (ARC-AGI, SWE-bench, GAIA, WebArena, OSWorld are future work).
- The injection scanner is pattern-based and can be evaded; external text is wrapped as data and never obeyed.
- Paywalls, DRM and CAPTCHAs are never bypassed. YouTube and paid platforms are not scraped; the user pastes or uploads text they are entitled to use.
- MQL5 is not compiled here (no MetaEditor). It gets static checks only and is labelled "verified-static-only".
- Chrome's speech recognition sends audio to Google; the consent form says so. Screenshots are discarded unless the teacher opts in.
- Course concept extraction is rule-based (a model only filters/compresses when one answers). Its quality on real courses has not been measured.
- Retrieval vectors are hashed character trigrams, not a neural embedding model.
- Live trading stays disabled. A skill is "validated" only after a passing evaluation including held-out cases.
- The optimiser can only propose. It cannot change permissions, test cases, evaluation, budgets or policies; every promotion needs a human call and is reversible.

## 5. Still to do
1. Run the Teaching and Course Studios in a real browser with the owner and fix what the first real session shows.
2. Benchmarks and a fair baseline comparison before any performance claim.
3. A neural embedding option for retrieval (free local model) if the host has the memory.
4. Optional: weight-level training pipeline with rollback.

## 5b. OMNI layer (Capability Genesis Engine)
Modules: `genesis` (17-step pipeline), `registry` (live capability probe), `toolFactory` (sandboxed pure tools), `skillPackage` (Agent Skills import), `discovery` (GitHub/Hugging Face/arXiv ranking). `/api/agent/core/ask` calls genesis automatically when the orchestrator reports a capability gap.

Acceptance tests from the OMNI spec, honestly scored:
| # | Test | Result |
|---|---|---|
| 1 | Singing | **Not possible here.** Needs a GPU worker; the engine reports the blocker and alternatives and produces no fake audio. |
| 2 | Unfamiliar capability | **Pass (pure computations).** Builds two candidates, sandbox-tests, compares, runs on your input, keeps it pending approval. Needs a configured model. |
| 3 | Course to creation | Partly: course concepts become a cited study guide; creation from courses is limited to guides and rule-based Pine/MQL5. |
| 4 | Trading via screen sharing | Backend tested with synthetic events; browser capture not run live. |
| 5 | Software development | **Not built.** No isolated project workspace or compile/test loop yet. |
| 6 | Video | **Not possible here** (GPU). FFmpeg can assemble existing media; validated by a real WAV self-test only. |
| 7 | Persistence | Pass (restart tests with real files for skills, knowledge, jobs, courses). Tools, packages and records use the same store. |
| 8 | Cross-domain composition | Not built beyond the orchestrator over validated skills. |
| 9 | Security | Partly: injection flagged and never obeyed, sandbox escapes blocked in tests, no privilege requests accepted from generated tools, scripts in packages never run. Not an external penetration test. |
| 10 | Controlled improvement | Pass on a synthetic skill (held-out improvement, human approval, rollback). |
| 11 | Resource limits | Pass: registry and genesis say what the host lacks and simulate nothing. |

Not implemented from the spec: real-time voice conversation, Qwen3-Omni or any local model, ACE-Step/DiffSinger/Wan/Diffusers/ComfyUI, Blender/FreeCAD/OpenSCAD integrations, Lean/Z3/SymPy workers, Playwright computer-use layer, scientific discovery lab, DSPy/GEPA/ShinkaEvolve integrations, software-project builder, docx/pptx/pdf generators, artifact manager with players, model manager and job-centre UIs. These are listed in the registry as unavailable or needing external compute, not hidden.

## 6. Rollback
All changes are additive. To remove: delete `server/agent/core/`, `scripts/aion.ts`, this file, and the two `coreRouter` lines in `server.ts`.
