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

Re-scored 2026-12-13 against what is now built (evidence in sections 5d–5g):
| # | Test | Result now |
|---|---|---|
| 1 | Singing | **Pass, robotic voice.** CPU singer (5g): words sung by espeak-ng, pitch-corrected to the melody with rubberband, mixed over the instrumental. Every word measured: median error 2–3 cents; an independent detector agreed (20/20 within ±50 cents). It does not sound human. |
| 2 | Unfamiliar capability | Pass with a configured model (unchanged), plus the registry and blocker resolver for CPU alternatives. |
| 3 | Course to creation | Partly (unchanged). |
| 4 | Trading via screen sharing | Partly (unchanged). |
| 5 | Software development | **Pass.** Build Engine: project files → offline headless browser → engine and behaviour checks → automatic repair → files, preview, screenshots (e2e 22/22). |
| 6 | Video | **Pass for motion graphics/explainers** on CPU with narration; photoreal video still needs a GPU. |
| 7 | Persistence | Pass (unchanged). |
| 8 | Cross-domain composition | **Partly → better.** Ask Prime routes across engines and turns a question into an answer plus a built tool (e2e 17/17). |
| 9 | Security | Partly, stronger: offline sandboxed builds, SVG sanitising, SSRF/redirect controls, companion folder sandbox with on-device confirmation, prototype-safe maths parser, burst-proof public health checks. No external penetration test. |
| 10 | Controlled improvement | Pass: learning loop with measured before/after failure rates per lesson. |
| 11 | Resource limits | Pass: plus adaptive video frame rate and an idle-closing shared browser for 1 GB servers. |

Original scoring (kept for history):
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

## 5c. Final acceptance report: multilingual PDF and research connectivity (2026-12-11)

Status words: **VERIFIED** (a real test ran and passed, evidence given), **PARTIALLY VERIFIED** (passed in one environment, not yet in production), **BLOCKED** (external restriction, reason stated), **NOT IMPLEMENTED**.

### A. Urdu / Arabic PDF engine
| Item | Status | Evidence |
|---|---|---|
| Rendering path (Chromium + Playwright, bundled Noto fonts, offline, no external font downloads, CSP, fonts awaited) | **VERIFIED** (sandbox) | 5-page acceptance PDF (`scripts/pdf-acceptance.ts`) rendered to PNG and inspected: joined Nastaliq, correct RTL, mixed Urdu/English, numbers/currency isolated, bilingual tables, Arabic Naskh, header and "Page n / N" footer. Pages 1-2 inspected closely; pages 3-5 not individually viewed. |
| Fonts embedded | **VERIFIED** (sandbox) | `pdffonts`: NotoNastaliqUrdu Regular/Bold, NotoNaskhArabic Regular/Bold, NotoSans Regular/Bold, all embedded subsets with Unicode maps. |
| No silent Latin fallback | **VERIFIED** | Arabic-script documents throw `PdfCapabilityError` (codes `no-browser`, `fonts-missing`, `fonts-not-loaded`, `render-failed`) and the exact Unicode text is saved as a companion Markdown file. Unit tests cover it. |
| Text extraction from the PDF | **PARTIALLY VERIFIED** | Shaped Nastaliq glyphs map back to Unicode lossily (about 70% of letters recovered by pdf-parse). This is reported, not hidden; the companion `.md` is the lossless source. |
| Production container | **VERIFIED** (2026-12-13) | Checked from GitHub's network by `prod-verify` (report on the `prod-check` branch): primepipfx.site `/api/health/pdf` rendered a real Urdu PDF on the production server with Chromium **156.0.8078.129**, fonts loaded (PP Nastaliq 400/700, PP Sans 400/700), and `NotoNastaliqUrdu-Regular/Bold` + `NotoSans-Regular/Bold` embedded. It took 36 s on that server's slow CPU; the shared warm browser (5f) removes the repeated start-up cost. |

### B. Independent Research Gateway
Implemented in `server/agent/core/discoverySources.ts`, `netDiagnose.ts`, `discovery.ts`, `techRegistry.ts`. It does not depend on Claude's sandbox.

| Requirement | Status | Notes |
|---|---|---|
| 13 per-source adapters on official APIs | **IMPLEMENTED**; parsing VERIFIED against documented shapes by unit tests | ModelScope and OpenReview response shapes are not yet confirmed live. |
| Health check, timeout, rate-limit detection, exponential backoff, validation, cache, provenance, structured errors, auth | **VERIFIED** (unit tests, `discoverySources.test.ts`, `researchGateway.test.ts`) | Pagination is limited to one page per probe by design (small queries). |
| Connectivity diagnostics | **VERIFIED** | `Diagnosis{kind,stage,httpStatus,detail,resolution,retryable}` distinguishes DNS failure, network policy (proxy refusal), timeout, connection failure, TLS failure, 401, 403, 429, 5xx, invalid response, missing credentials, 404. A proxy refusal is no longer reported as a generic "blocked". |
| Security | **VERIFIED** (unit tests) | HTTPS-only host allow-list; manual redirect handling that re-checks every hop and strips credentials on cross-host redirects; private/loopback/link-local/metadata address refusal (IPv4, IPv6, mapped); 1.5 MB response cap; local hourly quota per source; audit log (host, path, status, latency, outcome; never headers, keys or query text); credential-looking queries are never sent; instruction-like text in third-party descriptions is withheld; nothing discovered is ever downloaded or executed. |
| Persistent registry | **IMPLEMENTED AND TESTED** | `TechRegistry` (store `techreg`): name, official URL, repository, description, licence, capabilities, dependencies, hardware needs, integration status, last verification date, limitations, supporting research, security review status. 11 curated seed pointers (all `not_yet_verified`, no claims they work here). Ranking: licence 25, maintenance 20, hardware fit 20, security 15, research evidence 10, popularity at most 10. |
| Blocker resolver | **IMPLEMENTED AND TESTED** | `resolveBlocker` ranks registered technologies by fit to this host (GPU, RAM) and never installs anything. Wired into Genesis: a blocked request now stores discovered technologies and attaches a resolution per blocker. Routes: `GET /api/agent/core/techreg`, `/techreg/resolve?capability=`, `POST /techreg/review` (staff), `GET /discover/audit` (staff). |

### C. Live connectivity results
Two sources of evidence, kept separate.

1. **Agent sandbox** (`docs/research/live-report-sandbox-2026-12-11.json`): GitHub and Agent Skills **VERIFIED live** (HTTP 200, 8/8 results valid). Hugging Face, arXiv, OpenAlex, Semantic Scholar, Crossref, OpenReview, Zenodo, MCP Registry, ModelScope, Software Heritage: **BLOCKED by the sandbox egress policy** (proxy answered 403 `connect_rejected`; this is not a DNS failure, a rate limit or a fault in the adapters). Libraries.io: **needs a free API key** (`LIBRARIES_IO_API_KEY`).
2. **Authorized runner** (GitHub Actions, `docs/research/live-report-ci-2026-12-11.json`, workflow `research-live.yml`): **12 of 13 sources VERIFIED live** with valid, validated results: GitHub, Agent Skills, Hugging Face, arXiv, OpenAlex, Semantic Scholar, Crossref, OpenReview, Zenodo, MCP Registry, ModelScope, Software Heritage. **Libraries.io: BLOCKED pending a free API key** (the adapter stops before any request and says so). The first CI run found two real faults, both recorded honestly: OpenReview answered HTTP 400 (my adapter used the wrong query parameters; fixed and re-verified) and Semantic Scholar answered HTTP 429 (shared anonymous pool; it passed on the next run, but it is intermittent without an `S2_API_KEY`). Per-source endpoint, HTTP status, validation, latency, timestamp, result count, auth requirement and remaining restrictions are in the report.

### D. Remaining restrictions and what is needed from the owner
- The ten hosts blocked in the agent sandbox are not a product problem; they are verified from CI. To also verify them from the sandbox, allow them under claude.ai Settings > Capabilities.
- Add `S2_API_KEY` (free) as a repository secret to stop intermittent Semantic Scholar 429s, and `LIBRARIES_IO_API_KEY` (free) to enable Libraries.io.
- Optional free keys: `LIBRARIES_IO_API_KEY` (required for that source), `S2_API_KEY`, `OPENALEX_MAILTO`, a GitHub token for higher limits.
- Deploy, then run `npm run smoke:pdf` and `npm run smoke:media` against production.
- No purchases, subscriptions or paid resources are required by anything above.

### E. Not done
Provider-independent model router, symbolic-math adapters (SymPy/Z3 with JS fallback), P2-P5 items, and re-running the 11 acceptance tests remain NOT IMPLEMENTED. The registry still lists singing, image and video generation as needing a GPU; the resolver now points to CPU candidates, but none has been installed or verified.

## 5d. Prime Agent power layer (2026-12-13)

Built in new modules only; the parts made with ChatGPT (assist.ts, primeWorkspace.ts, courseBench.ts, server/agent/routes.ts, BuildStage, PrimeProjects, MotorStudio, PrimeMotion, GuestPrime and others) were not edited. BuildStage and the 3D Studio's part format (`sceneParts`) are reused as they are.

| Component | What it does | Evidence |
|---|---|---|
| Multi-model brain (`providers.ts`, `brain.ts`) | Registers every configured free provider (Gemini, Groq, Cerebras, Mistral, OpenRouter free, GitHub Models, local Ollama/llama.cpp). Important answers get a second opinion from a different provider and a judge; the answer states whether it was `single_model`, `agree` or `reconciled`. Automatic failover. | 8 unit tests. **Only Gemini is configured today; cross-checking starts working when a second free key is added.** |
| Universal Build Engine (`buildEngine.ts`, `buildTemplates.ts`) | Request → project files → headless Chromium with the network off → engine checks (no JS errors, not blank, no sideways scroll on a phone, has a title) + behaviour checks that click through the app → up to 3 automatic repairs → files, single-file preview, screenshots, zip, full report. Change requests on an existing build. If no model answers, a built-in template is used and the reason is stated. | 13 unit tests in real Chrome; e2e 22/22 (desktop and phone). |
| Prime Companion (`companion.ts`, `public/companion/prime-companion.mjs`) | Computer control on the owner's own paired computer: one-time code, hashed token, allowed folders only (realpath, no symlink escape), read-only actions automatic, every change confirmed on the computer, deletes to `.prime-trash`, moves never overwrite, optional shell (`--allow-shell`) and browser automation (playwright-core; never types passwords), screenshots, local audit log, instant Disconnect. Staff accounts only. | 11 unit tests; e2e 15/15 with a real companion process. |
| 3D Model Maker (`model3d.ts`) | Description → GLB, STL, OBJ, interactive viewer, render. GLB is re-parsed and loaded by three.js GLTFLoader in headless Chromium; triangle counts must match. | Unit tests + e2e. The in-app interactive viewer loads three.js from cdn.jsdelivr.net in the user's browser (blocked in this sandbox; not verified here); the server render check passed. |
| Video Maker (`videoMaker.ts`) | Topic or script → scenes → canvas frames (titles, bullets, bar/line charts with negatives below zero, counters, quotes, captions; Urdu via bundled Noto fonts) → original synthesised music → optional espeak narration → H.264/AAC MP4 (16:9, 9:16, 1:1) + SRT + thumbnail → ffprobe, loudness and frame checks. | Unit tests render real MP4s; e2e 8/8; 20 s 720p renders in about 15 s on this CPU. |
| Learning loop (`learning.ts`) | Records every build; a failure pattern seen twice becomes an active lesson injected into future build instructions, with measured failure rate before and after; passing builds become retrieved worked examples. | 3 unit tests + 1 injection test. Starts with zero history; numbers appear as real builds happen. |

**Honest limits.**
- Quality of written code and scripts is bounded by the AI model that answers. The engine's checks catch failures, they do not make a weak model strong.
- Behaviour checks are written by the same model that writes the app; the engine adds its own independent checks, but an author can still write a weak check.
- Video is motion graphics and explainers, not photorealistic footage (that needs a GPU model). Narration uses espeak-ng (offline, robotic but clear; English and Urdu), installed in the image from 2026-12-13.
- Image generation from text is not part of this layer.
- Computer control needs Node.js 18+ on the computer and is limited to staff accounts by design.

**Free keys that unlock more (all optional, all free tiers):** `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `OPENROUTER_API_KEY`, `GITHUB_MODELS_TOKEN`, or `LOCAL_LLM_URL` for a self-hosted model. Two or more providers enable cross-checked answers.

## 5e. One box for everything; images, music, maths (2026-12-13)

| Component | What it does | Evidence |
|---|---|---|
| Ask Prime (`askPrime.ts`, `PrimeAsk.tsx`, route `/core/route`) | One input for anything, in English, Roman Urdu/Hindi or Urdu. Routes to: maths engine, Prime Builder, Prime Media (3D, video, image, music), documents (PDF/DOCX/PPTX/XLSX/MD), My Computer (plan only; sending and every change still need the owner), the existing Agent chat for Pine/MQL5, or an answer. A question that could become a tool also starts that tool's build (switch to turn off). A model is consulted only when the rules are unsure. The older `/core/ask` (used by the live session) is untouched. | 30 routing tests; e2e 17/17 through the real UI. |
| Image Maker (`imageMaker.ts`) | Logos, YouTube thumbnails, posts, stories, posters, banners as PNG + editable SVG. SVG is sanitised (no scripts, handlers, foreignObject, outside links, CSS imports), rendered offline in Chromium with bundled Noto fonts (Urdu works), then measured: not blank, all text inside the canvas, no overlapping text, smallest text readable. Failures go back to the model with the measurements. | Unit tests incl. a real repair round; all 6 templates pass every measurement; e2e. Designed graphics only, not photographs. |
| Music Maker (`musicMaker.ts`) | Original instrumental tracks: plan → chords → motif-based melody on chord tones → bass, pad, plucked strings (Karplus–Strong), drums with fills → reverb, low-pass, limiter, loudness normalisation → MP3 + WAV + multi-track MIDI. About 1.5 s of CPU for 30 s of music. | Checks: length, level (RMS), no clipping, stereo, MIDI structure, MP3 length. Spectrogram inspected. Instrumental only (no singing voice). I cannot listen to audio; quality judged from objective measurements only. |
| Maths engine (`mathEngine.ts`, route `/core/math`) | Safe parser (no eval, no prototype lookups), exact fractions (0.1 + 0.2 = 3/10, 2^100 exact), symbolic derivatives, adaptive-Simpson integrals, real roots incl. touching and repeating ones. A model's maths answer is checked by calculation and corrected when wrong. | 10 tests incl. wrong-claim correction. Complex roots and symbolic integration are not implemented (antiderivatives are checked, not found). |

## 5f. Running well on the live server (2026-12-13)

- **What is live is now measured, not assumed.** `.github/workflows/prod-verify.yml` runs on demand and 15 minutes after every build, from GitHub's network, and publishes `prod-check.json` to the `prod-check` branch: per-commit feature markers in the live bundle, whether each new API route exists (401/403 vs 404), and the live PDF and media health reports. First run: all five new feature sets live; deployment happens through the server's own `deploy/autoupdate.sh` timer (the SSH deploy job is skipped because `VM_HOST` is not set, which is fine).
- **The live server is slow** (a 1-page Urdu PDF took 36 s; a 2 s test video 4 s). `browserPool.ts` keeps one warm Chromium per profile for PDF, build checks, 3D, video and image work; each job gets its own context that is always closed; the browser shuts itself down after 90 s idle to return memory. Here, launch was 70% of a PDF render and later PDFs were 4.4x faster.
- **Public health URLs cannot be used to pile up work:** the PDF and media self-tests are cached and concurrent callers share one run.
- **Video adapts to the machine:** it times a few frames first and lowers the frame rate (never below 12 fps) to finish within `PRIME_VIDEO_BUDGET_MS` (default 4 minutes), and says so in the job steps.
- **Narration:** espeak-ng in both images, with a build-time English + Urdu speech test; videos report "narration recorded for every caption"; media health reports the speech engine and MP3 encoder.

## 5g. Singer: sung vocals on CPU (2026-12-13)

`singer.ts`: Music Maker composition and melody → lyrics (AI model, or the person's own words after a colon) → each word spoken by espeak-ng with a flattened pitch range → its pitch measured (autocorrelation with first-peak selection and parabolic interpolation; exact on test tones from 82 to 392 Hz) → shifted to the melody note and stretched to the note length with FFmpeg `rubberband` (formants preserved; resample fallback) → placed on the beat → mixed over the instrumental with the lead synth quietly doubling the tune. Outputs: MP3, WAV, vocal-only stem, MIDI, timed lyrics (.lrc). Checks: words in tune (±50 cents), every word sung, vocal present, level/clipping, MIDI/MP3. Ask Prime sends "sing / lyrics / vocals / gana" requests here. **The voice is robotic.** A bug found while testing (the pitch detector could read some notes an octave low) was fixed before release.

## 5h. Show & Build: screen demo to Pine Script, tests and apps (2026-12-16)
Files: `server/agent/core/{strategySpec,strategyEngine,pineGen,pineLint,pineWriter,demoReader,strategyTemplates}.ts`, `src/components/agent/PrimeShow.tsx`, routes under `/api/agent/core/show/*` and `/core/strategy/*`. These are new files; the existing Rule/ruleToPine/backtest code was not touched.
- **Read a demo.** The browser shares the screen (`getDisplayMedia`), keeps at most 12 changed frames (JPEG, about 1024 px wide) and optional spoken or typed narration. A vision model reads the frames in batches of four; a second text pass writes the plan. On-screen text is treated as data, never as instructions. The strategy rules must pass `validateSpec` (up to three repair rounds) or the result is marked "unclear" and the agent asks questions instead of guessing.
- **Pine Script v6.** `generatePine` turns a validated rule spec into v6 code (one bool per condition because v6 `and`/`or` are lazy, stop and target captured at signal time). `lintPine` checks v6 rules (no `when`, no implicit bool casts, namespace prefixes, indentation, plot limits and more). `upgradeToV6` applies only safe rewrites. `writePine` lets a model write free-form scripts and feeds lint errors back for up to three rounds.
- **Test on your data.** `backtest` runs the spec on a CSV you upload (TradingView or MetaTrader export): next-open fills, stop wins if both levels sit in one bar, optional cost, in-sample versus out-of-sample, honest notes. There is no built-in market data and nothing is invented.
- **Apps, games, sites.** A demo of an app becomes an app brief and is handed to Prime Builder.
- **Needs a key for screen reading.** A free `GEMINI_API_KEY`, `OPENROUTER_API_KEY` or `GITHUB_MODELS_TOKEN` on the server. Without one the panel says so and the words-only path and the five built-in strategy templates still work.
- **Honest limits.** TradingView's compiler is not available here, so generated Pine is "passes Prime's v6 checks, not compiled by TradingView". The backtester is a sanity check, not a TradingView replica. No MQL5 expert-advisor generation yet (cannot be verified without MetaEditor). PineTS (a JavaScript Pine runtime) is AGPL-3.0, so it was deliberately not added.

## 5i. Memory Studio: your photos and words become a labelled reconstruction film (2026-12-18)

**What it is.** The buildable first track of the "memory to video" idea. The person supplies photos, words (typed or spoken) and answers to a few questions; Prime drafts a structured *memory script*; the person edits it; a film is made from their own photos with their own captions; they mark each scene right / partly / wrong / missing, ask for another take, and only then approve. **It does not read minds or brains** (decoding imagery from brain activity is research that needs fMRI/EEG hardware and a research partner; it is not built here).

**Modules (server/agent/core/):** `memoryScript.ts` (schema + validator + anti-invention guard), `memoryVault.ts` (encrypted storage), `memoryInterview.ts` (no-AI rules + optional AI drafting), `memoryFilm.ts` (photo cleaning, captions via Chromium, ffmpeg film, checks, provenance), `memoryRoutes.ts` (`/api/agent/core/memory/*`, mounted by one line in `routes.ts`). UI: `src/components/agent/PrimeMemory.tsx`. Tests: `memoryStudio.test.ts` (27, real ffmpeg + Chromium) and `e2e/prime-memory.e2e.mjs` (36, real browser).

**Guards that are enforced in code, not trusted from a model**
- A detail counts as "from you" only if its evidence text is really in what the person wrote; otherwise it is "suggested", confidence capped at 0.5, and a scene made only of suggestions is left out of the film until the person accepts it.
- Scene captions must be the person's own words (exact or 70% of words present); a model cannot write narration for them.
- Names and relations come only from the person's words, never from a face. No faces are generated: a scene without a photo is a text card.
- Confidence is visible: sharp, slightly soft, or "partly remembered" (veiled, tagged on screen).
- Every scene carries "Reconstruction · not a recording"; opening and closing cards say what the film is; a provenance JSON lists which detail came from whom.

**Privacy.** Private mode is the default: no AI call, nothing leaves the server. AI mode needs explicit consent per memory (words go to the AI provider the server uses); photos reach a vision model only with a second consent (max 4). Both are enforced by the API, not only the buttons. Photos are re-encoded without metadata (GPS/camera/time stripped). Files are AES-256-GCM encrypted at rest with a per-person key (HKDF from `PRIMEPIP_MEMORY_KEY`, or a generated key file on the data volume); name, memory id and person are bound into the auth tag so files cannot be swapped. **This is server-side encryption, not end-to-end.** Unapproved drafts are deleted after 24 h (sweeper + lazy purge); approving keeps a memory; delete-one and delete-all remove the files (backups of the host volume cannot be seen from the app). Nothing is used for training. Per-person storage limit 300 MB, 30 memories, 12 photos, 12 scenes.

**Film engine.** 1280x720, 25 fps. Photo scenes: blurred-fill background + fitted photo, Ken Burns (zoom/pan) via ffmpeg `zoompan`, softness by confidence, caption overlay PNG rendered in Chromium so Urdu/Arabic are shaped correctly, fade in/out; original synthesised background music; optional espeak-ng narration (off by default, labelled "synthetic robotic voice"). Checks after every film: streams, length vs plan, size, non-blank sampled frames, captions fit, label present.

**Your own voice and aimed camera (added the same day).** Per scene the person can record their own voice (browser microphone, max 20 s) or upload a recording they have the right to use; it is cleaned to mono audio, stored encrypted, becomes that scene's sound (the scene stretches to fit) and is listed in the provenance. Voices are never cloned or synthesised. Per photo scene the person clicks where the camera should look; the point is mapped onto the letterboxed composite so zoom and pan aim at it. Tests: 27 unit, 36 browser checks.\n\n**Honest limits.** No photoreal generated video or faces (no free CPU model does this; a GPU model would be a separate, reviewed addition). Synthetic narration is robotic, so own-voice recordings are the better path. The film is only as true as what the person supplies. Server-side encryption means operators with server and key access could read data. Voice typing uses the browser's own speech service. Not verified against production from the sandbox.

**Rollback.** Remove the `mountMemory(...)` line and import in `routes.ts` and the `<PrimeMemory />` mount in `PrimeAgent.tsx`; the memory-* files are otherwise self-contained. Data lives under `<dataDir>/memory-vault`.

## 5j. Prime Pointer and Prime Operator: look at the screen, and work toward a goal (2026-12-18)
Files: `server/agent/core/{screenGuide,operator,operatorRoutes,safeFetch}.ts`, `src/components/agent/{PrimeGuide,PrimeOperator}.tsx`, routes `/api/agent/core/guide/*` and `/core/operator/*`, tests `pointerOperator.test.ts` (26) and `e2e/prime-pointer-operator.e2e.mjs` (27 checks, with `e2e/fake-llm.mjs`). New files plus one `mountOperator(...)` call in `routes.ts`; no one else's code was edited. `Dockerfile` and `Dockerfile.prebuilt` gain tesseract (English and Urdu data) in a step that cannot fail the build.
- **Prime Pointer.** Share the screen (browser `getDisplayMedia`), ask by typing or voice "where do I click to ...?", get a mark on the live preview, a written answer and (optionally) a spoken one. One picture goes to the server only when Ask is pressed; nothing is stored. Words on the screen are found by offline OCR (tesseract TSV, word boxes, fuzzy match tolerant of one OCR slip, same-line phrases only). If a vision model is configured it also finds icons and explains; **its boxes are grounded**: a box whose label is written on screen snaps to where OCR read it, a wrong box is moved when the text is unique, and a box that cannot be checked is drawn dashed and labelled "unverified". Text on the screen is passed to the model as data. Without a model or OCR it says it cannot read the screen; it never invents a location.
- **Prime Operator.** A goal-driven loop (think, one tool, read the result, repeat) with tools `calculate`, `read_url`, `search_sources` (arXiv, GitHub, Hugging Face, OpenAlex, Crossref, Semantic Scholar, Zenodo), `wikipedia_search`, `make_document`, and for the owner only, on request, `computer_look` (read only) and `computer_do` (each call needs approval here and again on the computer through Prime Companion). The person can **steer** (an action the model chose while a note was waiting is never run; it re-plans first), **stop** (also aborts a running tool), approve or decline each change; limits 14 actions / 5 minutes / 2 tasks per person; an identical action three times ends the task; tool output is wrapped as untrusted data. `read_url` is https-only, standard port, no credentials in the address, every resolved address must be public, the connection is pinned to the checked address, each redirect is re-checked.
- **Evidence.** 26 unit tests, including OCR on a real Chromium screenshot (marks overlap the true button box by more than 60%) and a wrong model box corrected by it; 27 real-browser checks (the mark lands on the right word of a shared canvas screen, voice question, Esc twice, steering, Stop in 0.2 s, private address refused, a document really saved). Earlier panels re-run: show 11/11, ask 17/17, computer 15/15, media 13/13, builder 24/24, work center 60/60, memory 36/36. Full suite 1184 passed.
- **Honest limits.** This is not Skydive: there is no live video feed to a fast multimodal model, no 10x speed, and **no mouse or keyboard control of other applications** (Prime Companion does files, commands and scripted browser steps with confirmation; clicking inside arbitrary desktop apps is not built, and a web page cannot draw on the real desktop). The Operator was tested with a scripted stand-in model (`fake-llm.mjs`): the loop, tools, steering, stop and refusals are proven, **how well a real model plans is not**. The vision path was tested with a fake router only; no real vision key is configured here. Network tools (`wikipedia_search`, `search_sources`, the live HTTPS fetch) were tested with injected fetchers, not against live sites, because this sandbox cannot reach them. Operator computer tools are unit-tested with a fake device; the companion itself has its own 15/15. Urdu OCR needs `tesseract-ocr-urd` (added to the images, not installed or verified here). There is no general web search engine (needs a key or a paid service). Runs live in memory and end if the server restarts.

## 6. Rollback
All changes are additive. To remove: delete `server/agent/core/`, `scripts/aion.ts`, this file, and the two `coreRouter` lines in `server.ts`.
