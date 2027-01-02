import { ProStudio } from './pro.js';
import { ModelTeam } from './modelTeam.js';
import { methods } from './methods.js';
import { chooseAgent, TEAM } from './team.js';
import { webSearch } from './teamData.js';
import { fetchPublic } from './safeFetch.js';
import {profiles,experiment} from './discoveryLab.js';
import express, { Router, type Request, type Response } from 'express';
import { missingProviders, PROVIDERS, refreshModels, registerFreeProviders } from './providers.js';
import { ModelKeys } from './modelKeys.js';
import { setAiKeys } from '../aiKeys.js';
import { modelReport, mountModels } from './modelRoutes.js';
import { mountCreator } from './creatorRoutes.js';
import { getBreakingNews } from '../../routes/breakingNewsRoutes.js';
import { getRange } from '../../economicCalendarService.js';
import { getSnapshot } from '../../macro/macroService.js';
import { durableEnabled, privateGet, privateSet } from '../../durableStore.js';
import { crossCheck } from './brain.js';
import { buildProject, bundle, verifyProject, type Project } from './buildEngine.js';
import { AppTestDesk, notTried, smallServer } from './appTest.js';
import { makeModel } from './model3d.js';
import { makeVideo } from './videoMaker.js';
import { makeImage, SIZES as IMAGE_SIZES } from './imageMaker.js';
import { makeMusic } from './musicMaker.js';
import { makeSong } from './singer.js';
import { withBrowser } from './browserPool.js';
import { routeRequest, writeDocument, solveMath } from './askPrime.js';
import { LearningLoop } from './learning.js';
import { validateSpec } from './strategySpec.js';
import { generatePine } from './pineGen.js';
import { lintPine, upgradeToV6 } from './pineLint.js';
import { writePine } from './pineWriter.js';
import { readDemo, cleanFrames } from './demoReader.js';
import { TEMPLATES } from './strategyTemplates.js';
import { backtest as specBacktest, parseBars } from './strategyEngine.js';
import JSZip from 'jszip';
import { CompanionHub, ACTIONS as COMPANION_ACTIONS, READ_ONLY as COMPANION_READ_ONLY, validateArgs as companionArgs, type Device as CompanionDevice, planWithoutModel } from './companion.js';
import { MANIFEST } from './index.js';
import { verifyArithmetic, buildReport } from './verify.js';
import { scanInjection } from './guard.js';
import { getAion, recoverJobs, geminiAdapter, primeModels } from './runtime.js';
import { orchestrate } from './orchestrator.js';
import { userScope } from './skillVault.js';
import { genesis } from './genesis.js';
import { generateDocument, specFromMarkdown, DOC_FORMATS, needsUnicodeCompanion, toMarkdown } from './documents.js';
import { PdfCapabilityError, pdfHealth } from './pdfEngine.js';
import { getDataDir } from '../../dataPath.js';
import { mountMemory } from './memoryRoutes.js';
import { mountOperator, type OperatorHelpers } from './operatorRoutes.js';
import { mountMission, type MakeKind } from './missionRoutes.js';
import { mountDrive } from './primeDrive.js';
import { primeSight } from './primeSight.js';
import { probeHost } from './netDiagnose.js';

/** AION core API. Staff-only for administration; members may ask the agent and see skills they are allowed to use. */
export const coreRouter = Router();
/** What the members' own Prime button needs. Everything else of Prime Agent answers to the admin only, whatever the single function checks itself. */
const MEMBER_DOORS = /^\/core\/(?:ask|council|team\/start|operator\/[^/]+(?:\/(?:stop|steer|save|approve))?|artifacts(?:\/[^/]+(?:\/file)?)?|courses?(?:\/.*)?|teach\/.+|create(?:\/[0-9a-f]{8}-[0-9a-f-]{27}(?:\/(?:next|stop))?)?|companion\/(?:claim|next|result\/[^/]+))\/?$/i;
export const memberMayAsk = (path: string) => !/^\/core(?:\/|$)/i.test(path) || MEMBER_DOORS.test(path);
coreRouter.use((req, res, next) => { if (memberMayAsk(req.path)) return next(); deps.requireStaff(req, res).then((ok) => { if (ok) next(); }, () => { if (!res.headersSent) res.status(403).json({ ok: false, error: 'Only the administrator can do this.' }); }); });
type Deps = { requireStaff: (req: any, res: any) => Promise<boolean>; requireMember: (req: any, res: any) => Promise<boolean>; getAi: () => any | null };
let deps: Deps = { requireStaff: async () => false, requireMember: async () => false, getAi: () => null };
let booted = false;
let modelKeys: ModelKeys | null = null;
const keys = () => (modelKeys ||= new ModelKeys(getDataDir(), process.env, durableEnabled ? { get: privateGet, set: privateSet } : undefined));
setAiKeys(() => keys().settings()); // the keys added on the Prime Models page also serve Ask Prime and the other features members use
export const setCoreDeps = (d: Deps) => { deps = d; };

function aion() {
  const a = getAion(getDataDir());
  if (!booted) {
    booted = true;
    for (const [m, t] of primeModels) { try { a.router.register(geminiAdapter(() => deps.getAi(), m, t)); } catch { /* already registered */ } }
    registerFreeProviders(a.router, keys().settings);
    // Free models change names often: read each service's own list shortly after start and twice a day.
    const refresh = () => { for (const p of PROVIDERS) void refreshModels(p, keys().settings); };
    void keys().restore().then(refresh, refresh); setInterval(refresh, 12 * 3_600_000).unref?.();
    void recoverJobs(a).catch(() => undefined);
    setInterval(() => { void a.teaching.purgeExpired().catch(() => undefined); }, 3_600_000).unref?.();
  }
  return a;
}
const uid = (req: Request) => { const u: any = (req as any).currentUser; return String(u?.id || u?.username || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48); };
const hits = new Map<string, number[]>();
const limited = (k: string, n: number) => { const now = Date.now(); const a = (hits.get(k) || []).filter((t) => now - t < 60_000); a.push(now); hits.set(k, a); return a.length > n; };

coreRouter.get('/core/manifest', async (req: Request, res: Response) => {
  if (!(await deps.requireStaff(req, res))) return;
  const a = aion(); const r = await a.ready;
  res.json({ ok: true, capabilities: MANIFEST, runtime: { knowledge: r.knowledge, jobs: a.jobs.list().length, recovered: r.recovered } });
});
coreRouter.post('/core/verify/arithmetic', express.json({ limit: '10kb' }), async (req: Request, res: Response) => {
  if (!(await deps.requireStaff(req, res))) return;
  const { expr, claimed } = req.body || {};
  if (typeof expr !== 'string' || typeof claimed !== 'number') return res.status(400).json({ ok: false, error: 'expr (string) and claimed (number) required' });
  res.json({ ok: true, report: buildReport(`arithmetic: ${expr}`, [verifyArithmetic(expr, claimed)]) });
});
coreRouter.post('/core/guard/scan', express.json({ limit: '200kb' }), async (req: Request, res: Response) => {
  if (!(await deps.requireStaff(req, res))) return;
  res.json({ ok: true, findings: scanInjection(String(req.body?.text ?? '')) });
});

/** The chat agent calls this: find validated skills, combine them, run them, or report what is missing. */
coreRouter.post('/core/ask', express.json({ limit: '30kb' }), async (req: Request, res: Response) => {
  if (!(await deps.requireMember(req, res))) return;
  const id = uid(req); if (!id) return res.status(401).json({ ok: false, error: 'Sign in first.' });
  if (limited(`ask:${id}`, 30)) return res.status(429).json({ ok: false, error: 'Too many requests. Wait a moment.' });
  const message = String(req.body?.message || '').slice(0, 2000).trim(); if (!message) return res.status(400).json({ ok: false, error: 'Say what you need.' });
  const given = req.body?.inputs && typeof req.body.inputs === 'object' && !Array.isArray(req.body.inputs) ? req.body.inputs : {};
  try {
    const a = aion(); await a.ready; const skills = await a.vault.load(id);
    const out = await orchestrate({ skills, kb: a.kb, router: a.router, userId: id }, message, given);
    const bad = out.steps.find((x) => !x.ok);
    a.improve.record(id, { task: message, ok: out.status === 'answered', error: out.status === 'answered' ? undefined : (bad?.error || out.gap?.request || out.note || out.status), skills: out.steps.filter((x) => x.ok).map((x) => x.skillId), skillId: bad?.skillId }).catch(() => undefined);
    let gen; if (out.status === 'capability_gap') { try { gen = await genesis({ registry: a.registry, factory: a.factory, packages: a.packages, kb: a.kb, skills, router: a.router, discovery: a.discovery, techRegistry: a.techRegistry, userId: id }, message, Object.keys(given).length ? given : undefined); } catch { /* genesis is best-effort */ } }
    res.json({ ok: true, ...out, genesis: gen });
  } catch (e: any) { res.status(500).json({ ok: false, error: String(e?.message || 'The skill engine failed.').slice(0, 200) }); }
});

coreRouter.get('/core/skills', async (req: Request, res: Response) => {
  if (!(await deps.requireMember(req, res))) return;
  const id = uid(req); if (!id) return res.status(401).json({ ok: false });
  const a = aion(); const lib = await a.vault.load(id);
  res.json({ ok: true, skills: lib.list() });
});
coreRouter.get('/core/skills/:id/history', async (req: Request, res: Response) => {
  if (!(await deps.requireStaff(req, res))) return;
  const a = aion(); res.json({ ok: true, history: await a.vault.history('g', String(req.params.id)) });
});
coreRouter.post('/core/skills/:id/rollback', express.json({ limit: '5kb' }), async (req: Request, res: Response) => {
  if (!(await deps.requireStaff(req, res))) return;
  try { const a = aion(); const r = await a.vault.rollback('g', String(req.params.id), Number(req.body?.version), uid(req) || 'staff'); res.json({ ok: true, version: r.version }); }
  catch (e: any) { res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 160) }); }
});

/* ── Creation engine and controlled improvement ── */
const mapBars = (raw: any): any[] => (Array.isArray(raw) ? raw : []).slice(-6000).map((b: any) => ({ timestamp: Number(b?.timestamp ?? b?.time), open: Number(b?.open), high: Number(b?.high), low: Number(b?.low), close: Number(b?.close), volume: Number(b?.volume) || 0 })).filter((b: any) => [b.timestamp, b.open, b.high, b.low, b.close].every(Number.isFinite));
coreRouter.post('/core/create/from-rule', express.json({ limit: '3mb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`create:${u}`, 10)) return fail(res, 'Too many requests.', 429); try { const b = await aion().creation.fromRule(u, req.body?.rule, mapBars(req.body?.candles)); res.json({ ok: true, bundle: b }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/create/from-course', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const c = await aion().courses.get(u, String(req.body?.courseId || '')); res.json({ ok: true, bundle: await aion().creation.fromCourse(u, c) }); } catch (e) { fail(res, e); } });
coreRouter.get('/core/creations', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, items: await aion().creation.list(u) }); });
coreRouter.get('/core/creation/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, bundle: await aion().creation.get(u, String(req.params.id)) }); } catch (e) { fail(res, e, 404); } });
const scopeOf = async (req: Request, res: Response, u: string): Promise<'g' | `u:${string}` | null> => { if (req.body?.scope === 'global') { if (!(await deps.requireStaff(req, res))) return null; return 'g'; } return userScope(u); };
coreRouter.get('/core/improve/analysis', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, ...(await aion().improve.analyze(u)) }); });
coreRouter.post('/core/improve/propose', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`improve:${u}`, 6)) return fail(res, 'Too many requests.', 429); try { const sc = await scopeOf(req, res, u); if (!sc) return; res.json({ ok: true, ...(await aion().improve.propose(u, sc, String(req.body?.skillId || ''))) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/improve/replay', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const sc = await scopeOf(req, res, u); if (!sc) return; res.json({ ok: true, ...(await aion().improve.replay(u, sc, String(req.body?.skillId || ''))) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/improve/distill', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, ...(await aion().improve.distillWorkflows(u)) }); });
coreRouter.get('/core/improve/proposals', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, proposals: await aion().improve.proposals(u) }); });
coreRouter.post('/core/improve/:id/approve', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const p = (await aion().improve.proposals(u)).find((x) => x.id === req.params.id); if (p?.scope === 'g' && !(await deps.requireStaff(req, res))) return; res.json({ ok: true, ...(await aion().improve.approve(u, String(req.params.id), u)) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/improve/:id/reject', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { await aion().improve.reject(u, String(req.params.id)); res.json({ ok: true }); } catch (e) { fail(res, e); } });

/* ── OMNI: capability registry, genesis engine, tool factory, skill packages, discovery ── */
coreRouter.get('/core/registry', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, entries: await aion().registry.inventory(req.query.fresh === '1') }); });
coreRouter.post('/core/registry/:id/validate', async (req, res) => { if (!(await deps.requireStaff(req, res))) return; try { res.json({ ok: true, entry: await aion().registry.validate(String(req.params.id)) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/genesis', express.json({ limit: '30kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`genesis:${u}`, 8)) return fail(res, 'Too many requests. Wait a moment.', 429);
  try { const a = aion(); await a.ready; const msg = String(req.body?.message || '').slice(0, 2000).trim(); if (!msg) throw new Error('Say what you need.'); const skills = await a.vault.load(u);
    const { jobId, value: report } = await a.jobCenter.run(u, 'genesis', `Capability check: ${msg.slice(0, 70)}`, async (c) => {
      const r = await genesis({ registry: a.registry, factory: a.factory, packages: a.packages, kb: a.kb, skills, router: a.router, discovery: req.body?.discover === false ? undefined : a.discovery, techRegistry: a.techRegistry, userId: u }, msg, req.body?.input);
      c.setTotal(r.steps.length); for (const st of r.steps) c.step(st.n, st.name, st.state === 'done' ? 'done' : st.state === 'blocked' ? 'blocked' : 'skipped', st.detail);
      return r.status === 'blocked' ? Object.assign(r, { blocked: r.note }) : r;
    });
    res.json({ ok: true, jobId, report }); } catch (e) { fail(res, e); }
});
coreRouter.get('/core/documents/formats', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, formats: DOC_FORMATS }); });
coreRouter.post('/core/documents', express.json({ limit: '1mb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`docgen:${u}`, 40)) return fail(res, 'Too many requests. Wait a moment.', 429);
  try { const a = aion(); await a.ready; const b = req.body || {}; const format = String(b.format || '').toLowerCase();
    const spec = typeof b.markdown === 'string' ? specFromMarkdown(b.markdown.slice(0, 200_000), String(b.title || 'Untitled').slice(0, 120)) : b.spec;
    const { jobId, value } = await a.jobCenter.run(u, 'document', `Create ${format.toUpperCase()}: ${String(spec?.title || b.title || 'document').slice(0, 70)}`, async (jc) => {
      jc.setTotal(3); jc.step(1, 'Build document', 'done'); const g = await generateDocument(spec, format as any);
      g.warnings.forEach((w) => jc.warn(w)); g.checks.forEach((c) => jc.info(`${c.ok ? 'PASS' : 'FAIL'}: ${c.name} (${c.detail})`)); jc.step(2, 'Re-open and check', 'done', `${g.checks.length} checks passed; engine: ${g.engine}`);
      const meta = await a.artifacts.put(u, { name: g.name, data: g.data, kind: 'document', jobId: jc.id, description: `Generated ${g.format.toUpperCase()}` }); jc.artifact(meta.id, `Saved ${g.name}`);
      if (needsUnicodeCompanion(spec, format)) { const cm = await a.artifacts.put(u, { name: g.name.replace(/\.pdf$/, '') + ' - Unicode text.md', data: Buffer.from(toMarkdown(spec), 'utf8'), kind: 'document', jobId: jc.id, description: 'Exact Unicode source text of the PDF' }); jc.artifact(cm.id, 'Saved the exact Unicode text beside the PDF'); }
      jc.step(3, 'Save file', 'done', `${g.data.length} bytes`);
      return { id: meta.id, name: g.name, bytes: g.data.length, warnings: g.warnings, checks: g.checks, engine: g.engine };
    });
    res.json({ ok: true, jobId, ...value }); } catch (e) { fail(res, e, e instanceof PdfCapabilityError ? 422 : 400); }
});
coreRouter.get('/core/gentools', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, tools: await aion().factory.list(u) }); });
coreRouter.post('/core/gentools/:name/approve', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const t = await aion().factory.approve(u, String(req.params.name), u); res.json({ ok: true, name: t.name, state: t.state }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/gentools/:name/deprecate', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const t = await aion().factory.deprecate(u, String(req.params.name), u); res.json({ ok: true, name: t.name, state: t.state }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/gentools/:name/run', express.json({ limit: '50kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`gtrun:${u}`, 30)) return fail(res, 'Too many requests.', 429); try { res.json({ ok: true, value: await aion().factory.run(u, String(req.params.name), req.body?.input) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/packages/import', express.json({ limit: '1mb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const files: Record<string, string> = {}; for (const [k, v] of Object.entries(req.body?.files || {})) files[String(k)] = String(v); const p = await aion().packages.import(u, files, 'upload'); res.json({ ok: true, name: p.name, enabled: p.enabled, trust: p.trust, flags: p.flags }); } catch (e) { fail(res, e); } });
coreRouter.get('/core/packages', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, packages: await aion().packages.index(u) }); });
coreRouter.post('/core/packages/:name/:action', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const n = String(req.params.name), a = String(req.params.action); if (a === 'enable' || a === 'disable') { const p = await aion().packages.setEnabled(u, n, a === 'enable', u); return res.json({ ok: true, name: p.name, enabled: p.enabled }); } if (a === 'delete') { await aion().packages.remove(u, n); return res.json({ ok: true }); } if (a === 'load') return res.json({ ok: true, ...(await aion().packages.load(u, n)) }); if (a === 'export') return res.json({ ok: true, ...(await aion().packages.export(u, n)) }); fail(res, 'Unknown action.'); } catch (e) { fail(res, e); } });
coreRouter.post('/core/discover', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`discover:${u}`, 5)) return fail(res, 'Too many searches.', 429); try { const src = Array.isArray(req.body?.sources) ? req.body.sources.map(String).slice(0, 13) : undefined; const r = await aion().discovery.search(u, String(req.body?.query || ''), src as any); res.json({ ok: true, ...r }); } catch (e) { fail(res, e); } });
/* ── Work Center: persisted jobs and the artifacts they produce ── */
coreRouter.get('/core/jobs', async (req, res) => { const u = await member(req, res); if (!u) return; const a = aion(); await a.ready; res.json({ ok: true, jobs: await a.jobCenter.list(u) }); });
coreRouter.get('/core/jobs/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { const a = aion(); res.json({ ok: true, job: await a.jobCenter.get(u, String(req.params.id)), artifacts: await a.artifacts.list(u, String(req.params.id)) }); } catch (e) { fail(res, e, 404); } });
coreRouter.post('/core/jobs/:id/cancel', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { await aion().jobCenter.requestCancel(u, String(req.params.id)); res.json({ ok: true }); } catch (e) { fail(res, e, 404); } });
coreRouter.get('/core/artifacts', async (req, res) => { const u = await member(req, res); if (!u) return; const a = aion(); res.json({ ok: true, artifacts: (await a.artifacts.list(u)).map(({ userId: _u, ...m }) => m), usage: await a.artifacts.usage(u) }); });
const INLINE_OK = new Set(['text', 'image', 'audio', 'video', 'pdf']);
coreRouter.get('/core/artifacts/:id/file', async (req, res) => {
  const u = await member(req, res); if (!u) return;
  try {
    const { meta, path: p } = await aion().artifacts.open(u, String(req.params.id)); const inline = req.query.download !== '1' && INLINE_OK.has(meta.preview);
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Type', inline ? (meta.preview === 'text' ? 'text/plain; charset=utf-8' : meta.mime) : 'application/octet-stream');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.name)}`);
    res.sendFile(p, { dotfiles: 'allow', headers: {} }, (err) => { if (err && !res.headersSent) fail(res, err, 404); });
  } catch (e) { fail(res, e, 404); }
});
coreRouter.delete('/core/artifacts/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { await aion().artifacts.remove(u, String(req.params.id)); res.json({ ok: true }); } catch (e) { fail(res, e, 404); } });
coreRouter.get('/core/discover/sources', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, sources: await aion().discovery.sourceStatus() }); });
// Real network probes of every source; staff only, one at a time, because it spends other people's rate limits.
let verifying = false;
coreRouter.post('/core/discover/verify', express.json({ limit: '1kb' }), async (req, res) => { if (!(await deps.requireStaff(req, res))) return; const u2 = await member(req, res); if (!u2) return; if (verifying) return fail(res, 'A verification is already running.', 429); verifying = true; try { const only = Array.isArray(req.body?.sources) ? req.body.sources.map(String) : undefined; const { value: results } = await aion().jobCenter.run(u2, 'discovery-verify', 'Live check of discovery sources', async (jc) => { const rs = await aion().discovery.verifyLive(only as any); rs.forEach((r, i) => jc.step(i + 1, r.source, r.ok ? 'done' : 'failed', `${r.status}: ${r.detail}`)); return rs; }); res.json({ ok: true, results, sources: await aion().discovery.sourceStatus() }); } catch (e) { fail(res, e); } finally { verifying = false; } });
coreRouter.get('/core/brain/status', async (req, res) => { const u = await member(req, res); if (!u) return; const a = aion(); const live = a.router.capabilities().filter((m) => m.provider !== 'google' || !!deps.getAi()); res.json({ ok: true, models: live.map((m) => ({ id: m.id, provider: m.provider, tier: m.tier, local: m.local, vision: m.vision, stats: m.stats })), missing: [...(deps.getAi() ? [] : [{ provider: 'Google Gemini', needs: 'GEMINI_API_KEY', signup: 'https://aistudio.google.com/apikey (free)' }]), ...missingProviders(keys().settings)], crossCheckPossible: new Set(live.map((m) => m.provider)).size > 1 }); });
coreRouter.post('/core/brain/ask', express.json({ limit: '24kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`brain:${u}`, 12)) return fail(res, 'Too many questions in a minute; wait a moment.', 429); const q = String(req.body?.question || '').trim().slice(0, 8000); if (q.length < 2) return fail(res, 'Ask a question.');
  const a0 = aion(); if (!a0.router.capabilities().some((m) => m.provider !== 'google' || !!deps.getAi())) return fail(res, 'No AI model is configured on this server yet, so questions cannot be answered in words. Add any free key (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY…). Maths, images, music, video, 3D and app building still work.', 424);
  try { const a = aion(); const r = req.body?.check === false ? await a.router.route({ prompt: q, difficulty: 'normal' }).then((x) => ({ text: x.text, agreement: 'single_model' as const, models: [x.model], issues: [], ms: 0 })) : await crossCheck(a.router, { prompt: q, difficulty: 'hard', system: 'Answer accurately and completely. State uncertainty plainly. Never invent sources, numbers or quotes.' }); res.json({ ok: true, ...r }); } catch { fail(res, 'AI review is temporarily unavailable. Please retry.', 503); } });
/* ── Apps are tried out in the browser of the person who asked for them; the server's own browser is only the fallback ── */
const testDesk = new AppTestDesk();
const testApp = (u: string) => async (p: Project) => (await testDesk.test(u, p)) ?? (smallServer() ? notTried() : verifyProject(p));
coreRouter.get('/core/apptest', async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`apptest:${u}`, 60)) return res.json({ ok: true, job: null }); res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, job: testDesk.next(u) }); });
coreRouter.post('/core/apptest/:id', express.json({ limit: '64kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: testDesk.finish(u, String(req.params.id), req.body) }); });
/* ── Universal Build Engine: request → working, browser-tested project (runs as a background job) ── */
let learner: LearningLoop | null = null; const learning = () => (learner ||= new LearningLoop(aion().kv));
type BuildState = { user: string; at: number; state: 'running' | 'done' | 'failed'; steps: Array<{ name: string; detail: string; at: number }>; now?: string; draft?: { n: number; title: string; bundled: string }; result?: unknown; error?: string };
const builds = new Map<string, BuildState>(); let activeBuilds = 0;
const pruneBuilds = () => { const cut = Date.now() - 6 * 3_600_000; for (const [k, v] of builds) if (v.at < cut || builds.size > 200) builds.delete(k); };
coreRouter.post('/core/build', express.json({ limit: '16kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`build:${u}`, 4)) return fail(res, 'Too many builds in a minute; wait a moment.', 429);
  const request = String(req.body?.request || '').trim().slice(0, 6000); if (request.length < 4) return fail(res, 'Describe what to build.');
  if ([...builds.values()].some((b) => b.user === u && b.state === 'running')) return fail(res, 'You already have a build running. It will finish first.', 429);
  if (activeBuilds >= 2) return fail(res, 'The build engine is busy with other builds. Try again in a minute.', 429);
  const a = aion(); pruneBuilds();
  let base: any; const bid = String(req.body?.baseBuildId || ''); if (bid) { const b = builds.get(bid); const r: any = b?.result; if (!b || b.user !== u || !r) return fail(res, 'The build to change was not found (builds are kept for 6 hours).', 404); base = { title: r.title, kind: r.kind, summary: r.summary, files: r.files, checks: r.authorChecks || [] }; }
  const id = await new Promise<string>((resolve) => {
    void a.jobCenter.run(u, 'build', `Build: ${request.slice(0, 70)}`, async (jc) => {
      const st: BuildState = { user: u, at: Date.now(), state: 'running', steps: [] }; builds.set(jc.id, st); resolve(jc.id); activeBuilds++; let n = 0;
      try {
        const advice = await learning().adviceFor(request).catch(() => ({ lessons: [] as string[], exemplar: null })); if (advice.lessons.length || advice.exemplar) { n++; const d = `${advice.lessons.length} lesson(s) from past builds${advice.exemplar ? ` + a similar earlier build as reference` : ''}`; st.steps.push({ name: 'Recall what worked', detail: d, at: Date.now() }); jc.step(n, 'Recall what worked', 'done', d); }
        const out = await buildProject(request, { router: a.router, team: pro().team, methods: methods(), verify: testApp(u), base, lessons: advice.lessons, exemplar: advice.exemplar, onNow: (t) => { st.now = t; }, onDraft: (p) => { st.draft = { n: (st.draft?.n ?? 0) + 1, title: p.title, bundled: bundle(p) }; }, onStep: (name, detail) => { n++; st.steps.push({ name, detail, at: Date.now() }); jc.step(n, name, 'done', detail); } });
        const v = out.verification; const p = out.project; const fname = (p.title || 'project').replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().slice(0, 50) || 'project';
        v.results.forEach((r) => jc.info(`${r.ok ? 'PASS' : 'FAIL'}: ${r.name} (${r.detail})`)); v.errors.slice(0, 5).forEach((e) => jc.warn(e));
        const zip = new JSZip(); for (const f of p.files) zip.file(f.path, f.content); zip.file('PRIME-BUILD-REPORT.json', JSON.stringify({ request, engine: out.engine, rounds: out.rounds, checks: v.results, errors: v.errors, history: out.history }, null, 2));
        const saved: Record<string, string> = {};
        const put = async (key: string, name: string, data: Buffer, desc: string) => { try { const m = await a.artifacts.put(u, { name, data, kind: 'build', jobId: jc.id, description: desc }); saved[key] = m.id; jc.artifact(m.id, desc); } catch (e: any) { jc.warn(`could not save ${name}: ${String(e?.message || e).slice(0, 100)}`); } };
        await put('html', `${fname}.html`, Buffer.from(out.bundled, 'utf8'), 'Single-file version (open in any browser)');
        await put('zip', `${fname}.zip`, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), 'Project source files + test report');
        if (v.desktop) await put('desktop', `${fname} - desktop.png`, v.desktop, 'Screenshot at 1280 px'); if (v.mobile) await put('mobile', `${fname} - phone.png`, v.mobile, 'Screenshot at 390 px');
        const passed = v.results.filter((r) => r.ok).length; await learning().record(request, out, advice.lessons).catch(() => undefined);
        st.result = { ok: v.ok, title: p.title, kind: p.kind, summary: p.summary, engine: out.engine, rounds: out.rounds, history: out.history, checks: v.results, errors: v.errors.slice(0, 10), files: p.files.map((f) => ({ path: f.path, content: f.content })), authorChecks: p.checks, bundled: out.bundled, artifacts: saved, passed, total: v.results.length, ms: v.ms, review: out.review ?? null };
        st.state = 'done'; jc.step(n + 1, 'Deliver', v.ok ? 'done' : 'failed', `${passed}/${v.results.length} checks passed after ${out.rounds} repair round(s)`); return st.result;
      } catch (e: any) { st.state = 'failed'; st.error = String(e?.message || e).slice(0, 400); jc.step(n + 1, 'Build', 'failed', st.error); throw e; } finally { activeBuilds--; }
    }).catch(() => undefined);
  });
  res.json({ ok: true, buildId: id });
});
coreRouter.get('/core/learning', async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, ...(await learning().stats()) }); } catch (e) { fail(res, e, 500); } });
coreRouter.get('/core/build/:id', async (req, res) => { const u = await member(req, res); if (!u) return; const b = builds.get(String(req.params.id)); if (!b || b.user !== u) return fail(res, 'Not found (builds are kept for 6 hours; the files stay in your Files tab).', 404); const has = Number(req.query.draft) || 0; res.json({ ok: true, state: b.state, steps: b.steps, now: b.now, draft: b.state === 'running' && b.draft && b.draft.n > has ? b.draft : undefined, result: b.result ?? null, error: b.error ?? null }); });
/* ── Prime Companion: computer control on the owner's own paired computer (staff only; every change is confirmed on the device) ── */
let hub: CompanionHub | null = null; const companion = () => (hub ||= new CompanionHub(aion().kv));
const bearer = async (req: Request, res: Response): Promise<CompanionDevice | null> => { try { const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''); return await companion().auth(t); } catch (e: any) { res.status(401).json({ ok: false, error: String(e?.message || e) }); return null; } };
const staffUser = async (req: Request, res: Response) => { if (!(await deps.requireStaff(req, res))) return null; return member(req, res); };
coreRouter.post('/core/companion/pair', express.json({ limit: '1kb' }), async (req, res) => { const u = await staffUser(req, res); if (!u) return; if (limited(`cpair:${u}`, 6)) return fail(res, 'Too many pairing codes; wait a minute.', 429); res.json({ ok: true, ...companion().createPairCode(u) }); });
coreRouter.post('/core/companion/claim', express.json({ limit: '8kb' }), async (req, res) => { if (limited(`cclaim:${req.ip}`, 10)) return fail(res, 'Too many attempts.', 429); try { const r = await companion().claim(String(req.body?.code || ''), req.body || {}); res.json({ ok: true, ...r }); } catch (e) { fail(res, e, 403); } });
const nextHandler = async (req: Request, res: Response) => { const d = await bearer(req, res); if (!d) return; try { const h = companion(); const fresh = await h.touch(d, req.method === 'POST' ? req.body : undefined); const cmds = await h.next(fresh, req.method === 'POST' ? 0 : 25_000); res.json({ ok: true, commands: cmds.map((c) => ({ id: c.id, action: c.action, args: c.args })) }); } catch (e) { fail(res, e, 500); } };
coreRouter.get('/core/companion/next', nextHandler); coreRouter.post('/core/companion/next', express.json({ limit: '8kb' }), nextHandler);
coreRouter.post('/core/companion/result/:id', express.json({ limit: '4mb' }), async (req, res) => { const d = await bearer(req, res); if (!d) return; try { companion().report(d, String(req.params.id), req.body || {}); res.json({ ok: true }); } catch (e) { fail(res, e); } });
coreRouter.get('/core/companion/devices', async (req, res) => { const u = await staffUser(req, res); if (!u) return; res.json({ ok: true, devices: await companion().view(u), actions: COMPANION_ACTIONS, readOnly: COMPANION_READ_ONLY }); });
coreRouter.post('/core/companion/devices/:id/revoke', express.json({ limit: '1kb' }), async (req, res) => { const u = await staffUser(req, res); if (!u) return; try { await companion().revoke(u, String(req.params.id)); res.json({ ok: true }); } catch (e) { fail(res, e, 404); } });
coreRouter.post('/core/companion/command', express.json({ limit: '2.5mb' }), async (req, res) => { const u = await staffUser(req, res); if (!u) return; if (limited(`ccmd:${u}`, 60)) return fail(res, 'Too many commands in a minute.', 429); try { const c = await companion().enqueue(u, String(req.body?.deviceId || ''), String(req.body?.action || ''), req.body?.args || {}); res.json({ ok: true, id: c.id, state: c.state, needsConfirmation: !COMPANION_READ_ONLY.includes(c.action) }); } catch (e) { fail(res, e); } });
coreRouter.get('/core/companion/command/:id', async (req, res) => { const u = await staffUser(req, res); if (!u) return; try { res.json({ ok: true, command: companion().get(u, String(req.params.id)) }); } catch (e) { fail(res, e, 404); } });
coreRouter.get('/core/companion/history', async (req, res) => { const u = await staffUser(req, res); if (!u) return; res.json({ ok: true, commands: companion().history(u).map((c) => ({ ...c, result: undefined, hasResult: c.result !== undefined })) }); });
const PLAN_SCHEMA = { type: 'object', required: ['steps'], properties: { steps: { type: 'array', maxItems: 10, items: { type: 'object', required: ['action', 'args', 'why'], properties: { action: { type: 'string' }, args: { type: 'object', additional: true }, why: { type: 'string', maxLength: 300 } } } } } } as const;
coreRouter.post('/core/companion/plan', express.json({ limit: '16kb' }), async (req, res) => {
  const u = await staffUser(req, res); if (!u) return; const text = String(req.body?.instruction || '').trim().slice(0, 4000); if (text.length < 3) return fail(res, 'Say what to do on your computer.');
  const dev = (await companion().view(u)).find((d) => d.id === String(req.body?.deviceId || '')); if (!dev) return fail(res, 'Pick one of your paired computers.', 404);
  const root = dev.roots[0] || '~'; let steps: Array<{ action: string; args: Record<string, unknown>; why: string }> = []; let engine = 'rules';
  try { const r = await aion().router.route({ difficulty: 'normal', schema: PLAN_SCHEMA as any, system: `You control the user's own computer through these actions only: ${COMPANION_ACTIONS.join(', ')}. Args: list/stat/read/mkdir/open_file/delete {path, permanent?}; search {path, query}; write {path, content}; move/copy {from, to}; open_url {url}; browse {url, steps:[{do:"goto"|"click"|"fill"|"press"|"wait"|"text", selector?, text?, value?, key?, ms?, url?}]}; run {command}; screenshot {}. Allowed folders: ${JSON.stringify(dev.roots)}. Use absolute paths inside them. Platform: ${dev.platform}. Prefer reading/listing before changing. Never delete permanently unless the user explicitly says permanently. Never type passwords. Output JSON {"steps":[{"action","args","why"}]} with at most 10 steps.`, prompt: text }); steps = (r.json as any).steps; engine = r.model; }
  catch { steps = planWithoutModel(text, root); }
  const checked = steps.filter((s) => (COMPANION_ACTIONS as readonly string[]).includes(s.action)).map((s) => { const bad = companionArgs(s.action as any, s.args || {}); return { ...s, valid: !bad, problem: bad, asksOnComputer: !COMPANION_READ_ONLY.includes(s.action as any) }; });
  res.json({ ok: true, engine, steps: checked });
});
/* ── Media: real 3D files and server-rendered MP4 video, run as background jobs ── */
type MediaTask = { user: string; at: number; state: 'running' | 'done' | 'failed'; steps: Array<{ name: string; detail: string }>; result?: unknown; error?: string };
const media = new Map<string, MediaTask>(); let activeMedia = 0;
const startMedia = async (u: string, kind: string, title: string, fn: (say: (n: string, d: string) => void, jc: any) => Promise<unknown>) => {
  for (const [k, v] of media) if (v.at < Date.now() - 6 * 3_600_000 || media.size > 200) media.delete(k);
  const a = aion(); return new Promise<string>((resolve) => { void a.jobCenter.run(u, kind, title, async (jc) => { const t: MediaTask = { user: u, at: Date.now(), state: 'running', steps: [] }; media.set(jc.id, t); resolve(jc.id); activeMedia++; let n = 0;
    try { t.result = await fn((name, detail) => { n++; t.steps.push({ name, detail }); jc.step(n, name, 'done', detail); }, jc); t.state = 'done'; return t.result; } catch (e: any) { t.state = 'failed'; t.error = String(e?.message || e).slice(0, 400); jc.step(n + 1, 'Make', 'failed', t.error); throw e; } finally { activeMedia--; } }).catch(() => undefined); });
};
const saveTo = async (u: string, jc: any, saved: Record<string, string>, key: string, name: string, data: Buffer, desc: string) => { try { const m = await aion().artifacts.put(u, { name, data, kind: 'media', jobId: jc.id, description: desc }); saved[key] = m.id; jc.artifact(m.id, desc); } catch (e: any) { jc.warn(`could not save ${name}: ${String(e?.message || e).slice(0, 100)}`); } };
const fileBase = (t: string) => t.replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().slice(0, 50) || 'prime';
coreRouter.post('/core/media/model', express.json({ limit: '8kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`m3d:${u}`, 6)) return fail(res, 'Too many requests in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  const q = String(req.body?.request || '').trim().slice(0, 2000); if (q.length < 3) return fail(res, 'Describe the object.');
  const id = await startMedia(u, 'model3d', `3D model: ${q.slice(0, 60)}`, async (say, jc) => {
    say('Design the model', 'building it from primitive shapes'); const r = await makeModel(q, { router: aion().router }); say('Export and check', r.checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.name}`).join('; '));
    const saved: Record<string, string> = {}; const b = fileBase(r.title);
    await saveTo(u, jc, saved, 'glb', `${b}.glb`, r.glb, 'GLB 3D model (apps, games, AR, Blender)'); await saveTo(u, jc, saved, 'stl', `${b}.stl`, r.stl, 'STL for 3D printing'); await saveTo(u, jc, saved, 'obj', `${b}.obj`, Buffer.from(r.obj), 'OBJ with vertex colours'); await saveTo(u, jc, saved, 'html', `${b} - 3D viewer.html`, Buffer.from(r.viewer), 'Interactive 3D viewer page'); if (r.preview) await saveTo(u, jc, saved, 'png', `${b}.png`, r.preview, 'Rendered preview');
    return { title: r.title, engine: r.engine, parts: r.parts.length, checks: r.checks, ok: r.checks.every((c) => c.ok), artifacts: saved, viewer: r.viewer };
  }); res.json({ ok: true, taskId: id });
});
coreRouter.post('/core/media/video', express.json({ limit: '24kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`vid:${u}`, 3)) return fail(res, 'Too many videos in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  const q = String(req.body?.request || '').trim().slice(0, 8000); if (q.length < 3) return fail(res, 'Describe the video.'); const seconds = Math.max(10, Math.min(120, Number(req.body?.seconds) || 30)); const aspect = ['16:9', '9:16', '1:1'].includes(req.body?.aspect) ? req.body.aspect : '16:9';
  const id = await startMedia(u, 'video', `Video: ${q.slice(0, 60)}`, async (say, jc) => {
    const r = await makeVideo(q, { router: aion().router, seconds, aspect, onStep: say }); const saved: Record<string, string> = {}; const b = fileBase(r.plan.title);
    await saveTo(u, jc, saved, 'mp4', `${b}.mp4`, r.mp4, `MP4 video ${r.width}×${r.height}, ${r.seconds} s`); if (r.srt) await saveTo(u, jc, saved, 'srt', `${b}.srt`, Buffer.from(r.srt), 'Subtitles (SRT)'); if (r.thumb) await saveTo(u, jc, saved, 'png', `${b} - thumbnail.png`, r.thumb, 'Thumbnail');
    await saveTo(u, jc, saved, 'md', `${b} - script.md`, Buffer.from(`# ${r.plan.title}\n\n${r.plan.scenes.map((s, i) => `## ${i + 1}. ${s.heading} (${s.seconds} s)\n${s.lines.map((l) => `- ${l}`).join('\n')}\n\n> ${s.caption}`).join('\n\n')}\n`), 'Script and scene list');
    return { title: r.plan.title, engine: r.engine, narration: r.narration, seconds: r.seconds, width: r.width, height: r.height, scenes: r.plan.scenes.length, checks: r.checks, ok: r.checks.every((c) => c.ok), artifacts: saved };
  }); res.json({ ok: true, taskId: id });
});
coreRouter.post('/core/media/image', express.json({ limit: '8kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`img:${u}`, 8)) return fail(res, 'Too many requests in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  const q = String(req.body?.request || '').trim().slice(0, 3000); if (q.length < 3) return fail(res, 'Describe the image.'); const size = Object.keys(IMAGE_SIZES).includes(req.body?.size) ? req.body.size : undefined;
  const id = await startMedia(u, 'image', `Image: ${q.slice(0, 60)}`, async (say, jc) => {
    const r = await makeImage(q, { router: aion().router, size, onStep: say }); const saved: Record<string, string> = {}; const b = fileBase(r.title);
    await saveTo(u, jc, saved, 'png', `${b}.png`, r.png, `PNG ${r.width}×${r.height}`); await saveTo(u, jc, saved, 'svg', `${b}.svg`, Buffer.from(r.svg), 'Editable SVG (Figma, Illustrator, Inkscape)');
    return { title: r.title, engine: r.engine, size: r.size, width: r.width, height: r.height, rounds: r.rounds, removed: r.removed, checks: r.checks, ok: r.checks.every((c) => c.ok), artifacts: saved };
  }); res.json({ ok: true, taskId: id });
});
coreRouter.post('/core/media/music', express.json({ limit: '8kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`mus:${u}`, 6)) return fail(res, 'Too many requests in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  const q = String(req.body?.request || '').trim().slice(0, 2000); if (q.length < 2) return fail(res, 'Describe the music.'); const seconds = Math.max(10, Math.min(180, Number(req.body?.seconds) || 45));
  if (req.body?.vocals === true) {
    const sid = await startMedia(u, 'song', `Song: ${q.slice(0, 60)}`, async (say, jc) => {
      const r = await makeSong(q, { router: aion().router, seconds, onStep: say }); const saved: Record<string, string> = {}; const b = fileBase(r.comp.title);
      if (r.mp3) await saveTo(u, jc, saved, 'mp3', `${b}.mp3`, r.mp3, `Song MP3, ${r.seconds} s`); await saveTo(u, jc, saved, 'wav', `${b}.wav`, r.wav, 'Song WAV (lossless)'); await saveTo(u, jc, saved, 'vocal', `${b} - vocal only.wav`, r.vocalWav, 'Vocal stem (a cappella)');
      await saveTo(u, jc, saved, 'mid', `${b}.mid`, r.midi, 'MIDI of every part'); await saveTo(u, jc, saved, 'lrc', `${b}.lrc`, Buffer.from(r.lrc, 'utf8'), 'Timed lyrics (karaoke .lrc)');
      return { title: r.comp.title, engine: r.engine, voice: r.voice, lyrics: r.lyrics, seconds: r.seconds, bpm: r.comp.bpm, mode: r.comp.mode, mood: r.comp.mood, sections: r.comp.sections.map((s2) => `${s2.name} (${s2.bars} bars)`), checks: r.checks, ok: r.checks.every((c) => c.ok), artifacts: saved, vocals: true };
    }); return res.json({ ok: true, taskId: sid });
  }
  const id = await startMedia(u, 'music', `Music: ${q.slice(0, 60)}`, async (say, jc) => {
    const r = await makeMusic(q, { router: aion().router, seconds, onStep: say }); const saved: Record<string, string> = {}; const b = fileBase(r.comp.title);
    if (r.mp3) await saveTo(u, jc, saved, 'mp3', `${b}.mp3`, r.mp3, `MP3, ${r.seconds} s`); await saveTo(u, jc, saved, 'wav', `${b}.wav`, r.wav, 'WAV (lossless, for editing)');
    try { const m = await aion().artifacts.put(u, { name: `${b}.mid`, data: r.midi, kind: 'media', jobId: jc.id, description: 'MIDI of every part (FL Studio, Ableton, GarageBand)' }); saved.mid = m.id; jc.artifact(m.id, 'MIDI'); } catch (e: any) { jc.warn(`MIDI not saved: ${String(e?.message || e).slice(0, 80)}`); }
    return { title: r.comp.title, engine: r.engine, seconds: r.seconds, bpm: r.comp.bpm, mode: r.comp.mode, mood: r.comp.mood, sections: r.comp.sections.map((s) => `${s.name} (${s.bars} bars)`), checks: r.checks, ok: r.checks.every((c) => c.ok), artifacts: saved };
  }); res.json({ ok: true, taskId: id });
});
coreRouter.get('/core/discovery-lab', async(req,res)=>{
 if(!await member(req,res))return;
 res.json({ok:true,profiles});
});
coreRouter.post('/core/discovery-lab',express.json({limit:'8kb'}),async(req,res)=>{
 const u=await member(req,res); if(!u)return;
 if(limited('discovery-lab:'+u,60))return fail(res,'Please pause before exploring more ideas.',429);
 try{res.json({ok:true,plan:experiment(req.body?.goal,req.body?.id)})}catch(e){fail(res,e,400)}
});
/** Starts the shared browser in the background while the person is still typing (on a slow server, start-up costs ~20 s). */
coreRouter.post('/core/warm', express.json({ limit: '1kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`warm:${u}`, 6)) return res.json({ ok: true, skipped: 'rate' }); const profile = req.body?.profile === 'webgl' ? 'webgl' : 'plain'; void withBrowser(profile, async () => undefined).catch(() => undefined); res.json({ ok: true, warming: profile }); });
coreRouter.post('/core/route', express.json({ limit: '16kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`ask:${u}`, 30)) return fail(res, 'Too many requests in a minute.', 429); const text = String(req.body?.text || '').trim().slice(0, 8000); if (text.length < 2) return fail(res, 'Ask or describe something.'); try { res.json({ ok: true, route: await routeRequest(text, aion().router) }); } catch (e) { fail(res, e, 500); } });
coreRouter.post('/core/math', express.json({ limit: '8kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`math:${u}`, 40)) return fail(res, 'Too many requests in a minute.', 429); const text = String(req.body?.text || '').trim().slice(0, 2000); if (!text) return fail(res, 'Ask a maths question.'); try { res.json({ ok: true, ...(await solveMath(text, aion().router)) }); } catch (e) { fail(res, e, 422); } });
coreRouter.post('/core/media/document', express.json({ limit: '24kb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`adoc:${u}`, 6)) return fail(res, 'Too many requests in a minute.', 429); const text = String(req.body?.request || '').trim().slice(0, 8000); if (text.length < 3) return fail(res, 'Describe the document.');
  const format = ['pdf', 'docx', 'pptx', 'xlsx', 'md'].includes(req.body?.format) ? req.body.format : 'pdf';
  const id = await startMedia(u, 'document', `Document: ${text.slice(0, 60)}`, async (say, jc) => {
    const who = chooseAgent(text, TEAM.filter((x) => x.expert).map((x) => x.id)); say('Write', `${who.name} takes this`); const w = await writeDocument(text, aion().router, modelReady() ? () => pro().work({ userId: u, goal: text, expert: who.expert!, light: !isStaffReq(req), say }) : undefined); say('Lay out', `${format.toUpperCase()} from ${w.markdown.length} characters`);
    const spec = specFromMarkdown(w.markdown, w.title); const g = await generateDocument(spec, format as any); const saved: Record<string, string> = {};
    await saveTo(u, jc, saved, format, g.name, g.data, `${format.toUpperCase()} document`); if (needsUnicodeCompanion(spec, format)) await saveTo(u, jc, saved, 'md', `${g.name.replace(/\.pdf$/, '')} - Unicode text.md`, Buffer.from(toMarkdown(spec), 'utf8'), 'Exact Unicode text');
    return { title: w.title, engine: w.engine, format, checks: g.checks.map((c: any) => ({ name: c.name, ok: c.ok, detail: c.detail })), ok: g.checks.every((c: any) => c.ok), warnings: g.warnings, artifacts: saved, preview: w.markdown.slice(0, 4000) };
  }); res.json({ ok: true, taskId: id });
});
/* ── Show & Build: a screen demo becomes a plan, then Pine Script / a backtest / an app ── */
const modelReady = (vision = false) => aion().router.capabilities().some((m) => (!vision || m.vision) && (m.provider !== 'google' || !!deps.getAi()));
coreRouter.get('/core/show/status', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, model: modelReady(), vision: modelReady(true), howToEnableVision: modelReady(true) ? null : 'Add a free GEMINI_API_KEY (aistudio.google.com/apikey), OPENROUTER_API_KEY (openrouter.ai/keys) or GITHUB_MODELS_TOKEN on the server. Without one, describe the idea in words.' }); });
coreRouter.post('/core/show/read', async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`show:${u}`, 6)) return fail(res, 'Too many requests in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  let frames: string[]; try { frames = cleanFrames(req.body?.frames); } catch (e) { return fail(res, e); }
  if (frames.length && !modelReady(true)) return fail(res, 'The screen can only be read by a vision-capable AI model, and none is configured on this server. Add a free GEMINI_API_KEY, OPENROUTER_API_KEY or GITHUB_MODELS_TOKEN, or describe the idea in words (the box below works without any image).', 424);
  if (!modelReady()) return fail(res, 'No AI model is configured on this server yet. Add any free key (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY…).', 424);
  const narration = String(req.body?.narration || '').slice(0, 6000), goal = String(req.body?.goal || '').slice(0, 1500); const want = ['strategy', 'indicator', 'app'].includes(req.body?.want) ? req.body.want : 'auto';
  if (!frames.length && narration.length + goal.length < 12) return fail(res, 'Share your screen or describe the idea first.');
  const id = await startMedia(u, 'show', `Read demo (${frames.length} frame${frames.length === 1 ? '' : 's'})`, async (say) => { say('Look', frames.length ? `reading ${frames.length} frame(s) from your screen` : 'reading your description'); const r = await readDemo({ frames, narration, goal, want }, aion().router); say('Plan', `${r.kind}, confidence ${Math.round(r.confidence * 100)}%`); return r; });
  res.json({ ok: true, taskId: id });
});
coreRouter.get('/core/strategy/templates', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, templates: TEMPLATES }); });
coreRouter.post('/core/strategy/pine', async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`pine:${u}`, 30)) return fail(res, 'Too many requests in a minute.', 429);
  const v = validateSpec(req.body?.spec); if (!v.ok) return res.status(422).json({ ok: false, error: 'The rules are not complete yet.', problems: v.errors });
  const as = req.body?.as === 'indicator' ? 'indicator' : v.spec.kind; const out = generatePine(v.spec, as); const lint = lintPine(out.code);
  if (!lint.ok) return fail(res, `Internal check failed on the generated script: ${lint.errors[0].message}`, 500);
  const saved: Record<string, string> = {}; try { const m = await aion().artifacts.put(u, { name: `${fileBase(v.spec.name)} - ${as}.pine`, data: Buffer.from(out.code, 'utf8'), kind: 'media', description: `Pine Script v6 ${as} (paste into TradingView)` }); saved.pine = m.id; } catch { /* the code is returned anyway */ }
  res.json({ ok: true, spec: v.spec, as, code: out.code, lint, artifacts: saved, note: 'Passed the Prime Agent v6 checks. TradingView has not compiled it: paste it into the Pine Editor and press Add to chart.' });
});
coreRouter.post('/core/strategy/lint', async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`lint:${u}`, 60)) return fail(res, 'Too many requests in a minute.', 429);
  const code = String(req.body?.code || ''); if (code.trim().length < 10) return fail(res, 'Paste a Pine script.'); if (code.length > 120_000) return fail(res, 'Script too long (limit 120,000 characters).');
  const up = req.body?.upgrade ? upgradeToV6(code) : { code, changes: [] as string[] }; res.json({ ok: true, lint: lintPine(up.code), code: up.code, changes: up.changes });
});
coreRouter.post('/core/strategy/write', async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`pinew:${u}`, 6)) return fail(res, 'Too many requests in a minute.', 429); if (activeMedia >= 2) return fail(res, 'The media engine is busy; try again in a minute.', 429);
  if (!modelReady()) return fail(res, 'No AI model is configured on this server yet. Add any free key (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY…). The structured generator (/strategy/pine) works without one.', 424);
  const request = String(req.body?.request || '').trim().slice(0, 5000); if (request.length < 8) return fail(res, 'Describe the indicator or strategy to write.'); const existing = typeof req.body?.existing === 'string' ? req.body.existing.slice(0, 20000) : undefined;
  const id = await startMedia(u, 'pine', `Pine Script: ${request.slice(0, 60)}`, async (say, jc) => {
    say('Write', 'drafting Pine Script v6'); const w = await writePine(request, aion().router, { existing }); say('Check', w.ok ? 'passed the v6 checks' : `${w.lint.errors.length} problem(s) left`);
    const saved: Record<string, string> = {}; await saveTo(u, jc, saved, 'pine', `${fileBase(request)}.pine`, Buffer.from(w.code, 'utf8'), 'Pine Script v6 (paste into TradingView)');
    return { code: w.code, ok: w.ok, lint: w.lint, rounds: w.rounds, model: w.model, upgrades: w.upgrades, note: w.note, artifacts: saved };
  }); res.json({ ok: true, taskId: id });
});
coreRouter.post('/core/strategy/backtest', async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`bt:${u}`, 12)) return fail(res, 'Too many backtests in a minute.', 429);
  const v = validateSpec(req.body?.spec); if (!v.ok) return res.status(422).json({ ok: false, error: 'The rules are not complete yet.', problems: v.errors });
  const csv = String(req.body?.csv || ''); if (csv.length < 500) return fail(res, 'Upload price history first: in TradingView use Export chart data, in MetaTrader use Export on the History Center. A CSV with time, open, high, low, close is enough. I will not invent data.'); if (csv.length > 16_000_000) return fail(res, 'The file is too large (limit 16 MB). Export a shorter range.');
  try { const { bars, skipped } = parseBars(csv); const r = specBacktest(v.spec, bars, { costPoints: Number(req.body?.costPoints) || 0 }); res.json({ ok: true, skippedRows: skipped, report: r, disclaimer: 'Uses your uploaded prices and simple fills (entries at the next open, stop wins if both levels sit in one bar). TradingView will differ because of its own data, spreads and warm-up.' }); }
  catch (e) { fail(res, e, 422); }
});
coreRouter.get('/core/media/:id', async (req, res) => { const u = await member(req, res); if (!u) return; const t = media.get(String(req.params.id)); if (!t || t.user !== u) return fail(res, 'Not found (kept for 6 hours; the files stay in your Files tab).', 404); res.json({ ok: true, state: t.state, steps: t.steps, result: t.result ?? null, error: t.error ?? null }); });
coreRouter.get('/core/techreg', async (req, res) => { const u = await member(req, res); if (!u) return; try { const all = await aion().techRegistry.list(); const cap = typeof req.query.capability === 'string' ? req.query.capability : ''; res.json({ ok: true, entries: cap ? all.filter((e) => e.capabilities.includes(cap)) : all }); } catch (e) { fail(res, e, 500); } });
coreRouter.get('/core/techreg/resolve', async (req, res) => { const u = await member(req, res); if (!u) return; try { const cap = String(req.query.capability || '').slice(0, 60); if (!cap) return fail(res, 'capability is required.'); const { resolveBlocker, hostProfile } = await import('./techRegistry.js'); const { hasGpu } = await import('./registry.js'); res.json({ ok: true, resolution: resolveBlocker(cap, await aion().techRegistry.list(), hostProfile(await hasGpu())) }); } catch (e) { fail(res, e, 500); } });
coreRouter.post('/core/techreg/review', express.json({ limit: '2kb' }), async (req, res) => { if (!(await deps.requireStaff(req, res))) return; const u = await member(req, res); if (!u) return; try { const st = String(req.body?.status || ''); if (!['not_reviewed', 'metadata_screened', 'human_approved', 'rejected'].includes(st)) return fail(res, 'Invalid status.'); res.json({ ok: true, entry: await aion().techRegistry.setReview(String(req.body?.id || '').slice(0, 80), st as any, u) }); } catch (e) { fail(res, e); } });
coreRouter.get('/core/discover/audit', async (req, res) => { if (!(await deps.requireStaff(req, res))) return; res.json({ ok: true, entries: aion().discovery.audit(Math.min(200, Number(req.query.n) || 50)) }); });
coreRouter.get('/core/discover/list', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, records: await aion().discovery.list(u) }); });
coreRouter.post('/core/discover/decide', express.json({ limit: '2kb' }), async (req, res) => { if (!(await deps.requireStaff(req, res))) return; const u = await member(req, res); if (!u) return; try { res.json({ ok: true, record: await aion().discovery.decide(u, String(req.body?.id || ''), req.body?.approve === true, u, req.body?.pinned ? String(req.body.pinned) : undefined) }); } catch (e) { fail(res, e); } });

/* ── Teaching Studio: consented screen + voice lessons ── */
const fail = (res: Response, e: any, code = 400) => res.status(code).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
const member = async (req: Request, res: Response) => { if (!(await deps.requireMember(req, res))) return ''; const id = uid(req); if (!id) { res.status(401).json({ ok: false, error: 'Sign in first.' }); return ''; } return id; };
/* ── Course intelligence: material the user supplies (transcript/SRT/VTT/PDF/public page) ── */
coreRouter.post('/core/course/ingest', express.json({ limit: '14mb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return; if (limited(`course:${u}`, 6)) return fail(res, 'Too many uploads this minute.', 429);
  try { const b = req.body || {}; const pdf = b.pdfBase64 ? Buffer.from(String(b.pdfBase64), 'base64') : undefined; if (pdf && pdf.length > 10_000_000) throw new Error('PDF is larger than 10 MB.');
    const { value: c } = await aion().jobCenter.run(u, 'course-ingest', `Course: ${String(b.title || 'Untitled course').slice(0, 80)}`, async (jc) => { jc.info(`Reading ${pdf ? 'a PDF' : b.url ? 'a public web page' : 'pasted text'}`); const out = await aion().courses.ingest(u, { title: String(b.title || 'Untitled course'), kind: b.kind, text: typeof b.text === 'string' ? b.text.slice(0, 2_000_000) : undefined, pdf, url: b.url ? String(b.url).slice(0, 500) : undefined, name: b.name ? String(b.name).slice(0, 120) : undefined, rightsAck: b.rightsAck === true }); jc.step(1, 'Extract concepts', 'done', `${out.concepts.length} concepts from ${out.words} words${out.usedModel ? '' : ' (rule-based, no AI model)'}`); return out; });
    res.json({ ok: true, course: { id: c.id, title: c.title, words: c.words, source: c.source, flags: c.flags, usedModel: c.usedModel, concepts: c.concepts.map((k) => ({ id: k.id, term: k.term, definition: k.definition, kind: k.kind, cites: k.cites })), edges: c.edges.slice(0, 60) } });
  } catch (e) { fail(res, e); }
});
coreRouter.get('/core/courses', async (req, res) => { const u = await member(req, res); if (!u) return; res.json({ ok: true, courses: await aion().courses.list(u) }); });
coreRouter.get('/core/course/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { const c = await aion().courses.get(u, String(req.params.id)); res.json({ ok: true, course: { ...c, chunks: undefined, chunkCount: c.chunks.length } }); } catch (e) { fail(res, e, 404); } });
coreRouter.post('/core/course/:id/quiz', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, questions: await aion().courses.quiz(u, String(req.params.id), Math.min(20, Number(req.body?.n) || 8)) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/course/:id/grade', express.json({ limit: '20kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const a: Record<string, number> = {}; for (const [k, v] of Object.entries(req.body?.answers || {})) a[String(k)] = Number(v); res.json({ ok: true, ...(await aion().courses.grade(u, String(req.params.id), a)) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/course/:id/draft-skill', express.json({ limit: '2kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, ...(await aion().courses.toSkillDraft(u, String(req.params.id), String(req.body?.conceptId || ''))) }); } catch (e) { fail(res, e); } });
coreRouter.delete('/core/course/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { await aion().courses.remove(u, String(req.params.id)); res.json({ ok: true }); } catch (e) { fail(res, e, 404); } });
coreRouter.post('/core/teach/start', express.json({ limit: '10kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const s = await aion().teaching.start(u, String(req.body?.title || ''), req.body?.consent || {}); res.json({ ok: true, id: s.id, consent: s.consent }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/teach/:id/events', express.json({ limit: '4mb' }), async (req, res) => { const u = await member(req, res); if (!u) return; if (limited(`teach:${u}`, 240)) return fail(res, 'Too many events, slow down.', 429); try { res.json({ ok: true, ...(await aion().teaching.addEvents(String(req.params.id), u, Array.isArray(req.body?.events) ? req.body.events : [])) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/teach/:id/end', express.json({ limit: '5kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { const { value } = await aion().jobCenter.run(u, 'lesson-analysis', 'Analyse a taught lesson', async (jc) => { const r = await aion().teaching.end(String(req.params.id), u); jc.step(1, 'Analyse lesson', 'done', (r as any).usedModel ? 'AI model answered' : 'no AI model answered; sentences only'); return r; }); res.json({ ok: true, ...value }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/teach/:id/save-concepts', express.json({ limit: '5kb' }), async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, ...(await aion().teaching.saveConcepts(String(req.params.id), u, Array.isArray(req.body?.indexes) ? req.body.indexes.map(Number) : undefined)) }); } catch (e) { fail(res, e); } });
coreRouter.post('/core/teach/:id/assess', express.json({ limit: '3mb' }), async (req, res) => {
  const u = await member(req, res); if (!u) return;
  try {
    const wantGlobal = req.body?.scope === 'global'; if (wantGlobal && !(await deps.requireStaff(req, res))) return;
    const candles = (Array.isArray(req.body?.candles) ? req.body.candles : []).slice(-6000).map((b: any) => ({ timestamp: Number(b?.timestamp ?? b?.time), open: Number(b?.open), high: Number(b?.high), low: Number(b?.low), close: Number(b?.close) })).filter((b: any) => [b.timestamp, b.open, b.high, b.low, b.close].every(Number.isFinite) && b.high >= b.low).sort((x: any, y: any) => x.timestamp - y.timestamp);
    const examples = (Array.isArray(req.body?.examples) ? req.body.examples : []).slice(0, 60).map((e: any) => ({ time: +e.time, expected: !!e.expected, note: e.note ? String(e.note).slice(0, 200) : undefined }));
    res.json({ ok: true, ...(await aion().teaching.assess(String(req.params.id), u, Number(req.body?.ruleIndex) || 0, candles, examples, { scope: wantGlobal ? 'global' : 'user' })) });
  } catch (e) { fail(res, e); }
});
coreRouter.get('/core/teach/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { res.json({ ok: true, ...(await aion().teaching.get(String(req.params.id), u)) }); } catch (e) { fail(res, e, 404); } });
coreRouter.delete('/core/teach/:id', async (req, res) => { const u = await member(req, res); if (!u) return; try { await aion().teaching.delete(String(req.params.id), u); res.json({ ok: true }); } catch (e) { fail(res, e, 404); } });
/* ── Memory Studio: your own photos and words become a labelled reconstruction film (routes live in memoryRoutes.ts) ── */
mountMemory(coreRouter, { member, limited, fail, startMedia, busy: () => activeMedia >= 2, router: () => aion().router, modelReady, dataDir: getDataDir });
/* ── Prime Sight: what Prime sees of its own terminal (owner only) ── */
coreRouter.get('/core/sight', async (req, res) => {
  const u = await staffUser(req, res); if (!u) return; if (limited(`sight:${u}`, 60)) return fail(res, 'Too many requests.', 429);
  res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, ...primeSight.report() });
});
// Diagnose only services the terminal was actually seen calling, so this cannot be used to probe other machines.
coreRouter.post('/core/sight/diagnose', express.json({ limit: '1kb' }), async (req, res) => {
  const u = await staffUser(req, res); if (!u) return; if (limited(`sightd:${u}`, 10)) return fail(res, 'Too many checks. Wait a minute.', 429);
  const host = String(req.body?.host || ''); if (!primeSight.report().links.some((l) => l.host === host)) return fail(res, 'Prime has not seen the terminal use that service recently.', 422);
  try { const r = await probeHost(host); res.json({ ok: true, host, stages: r.stages.map((s) => ({ stage: s.stage, ok: s.ok, ms: s.ms })), diagnosis: r.diagnosis }); } catch (e) { fail(res, e); }
});
const isStaffReq = (req: Request) => { const x: any = (req as any).currentUser; return !!x && (x.role === 'ADMIN' || x.role === 'DEVELOPER' || !!x.isDeveloper); };
/* ── Prime Pro: every connected model gets the job it does best, and finished work is written twice, reviewed and improved ── */
let proStudio: ProStudio | null = null;
const pro = (): ProStudio => (proStudio ||= new ProStudio({ team: new ModelTeam(aion().router, () => aion().kv), methods: methods(), kv: () => aion().kv, search: (q, signal) => webSearch(deps.getAi(), q, signal), open: async (url, signal) => { const f = await fetchPublic(url, { signal }); return { title: f.title, url: f.url, text: f.text }; } }));
const operatorHelpers: OperatorHelpers = {
  pro,
  sight: () => { const r = primeSight.report(); return { summary: r.summary, findings: r.findings, server: r.server, areas: r.areas, links: r.links.slice(0, 20) }; },
  team: {
    router: () => (modelReady() ? aion().router : null), ai: () => deps.getAi(),
    saveCode: async (u, name, code) => { const a = aion(); await a.ready; const m = await a.artifacts.put(u, { name: `${name.replace(/\.[A-Za-z0-9]{1,5}$/, '')}.pine`, data: Buffer.from(code, 'utf8'), kind: 'code', description: 'Pine Script written by Prime\'s Pine coder' }); return { id: m.id, name: m.name }; },
    news: async () => (await getBreakingNews()).items as any, calendar: (from, to) => getRange(from, to), snapshot: () => getSnapshot() as any,
    sight: () => primeSight.report(), probe: async (host) => { const r = await probeHost(host); return { host, stages: r.stages.map((s) => ({ stage: s.stage, ok: s.ok, ms: s.ms })), diagnosis: r.diagnosis }; },
    models: () => { const r = modelReport({ router: () => aion().router, keys, googleReady: () => !!deps.getAi() }); return { ready: r.ready, total: r.total, models: r.models.map((m) => ({ name: m.name, state: m.state, answered: m.answered, failed: m.failed, avgMs: m.avgMs })) }; },
  },
  isStaff: isStaffReq,
  member, staffMember: staffUser, limited, fail, router: () => aion().router, modelReady,
  saveDocument: async (u, title, markdown, format) => { const a = aion(); await a.ready; const spec = specFromMarkdown(markdown, title); const g = await generateDocument(spec, format as any); const m = await a.artifacts.put(u, { name: g.name, data: g.data, kind: 'document', description: `Made by Prime Operator (${g.format.toUpperCase()})` }); return { id: m.id, name: g.name, bytes: g.data.length, pages: g.pages, text: toMarkdown(spec) }; },
  computer: {
    devices: async (u) => (await companion().view(u)).map((d) => ({ id: d.id, name: d.name, online: d.online, roots: d.roots })),
    run: async (u, deviceId, action, args, signal) => { const c = await companion().enqueue(u, deviceId, action, args); const t0 = Date.now(); for (;;) { if (signal.aborted) throw new Error('stopped'); const x = companion().get(u, c.id); if (x.state === 'done') return x.result; if (x.state === 'declined') throw new Error('You declined this on the computer.'); if (x.state === 'failed' || x.state === 'expired') throw new Error(x.error || 'the computer could not do it'); if (Date.now() - t0 > 85_000) throw new Error('the computer did not answer in time (it may be waiting for you to confirm on it)'); await new Promise((r) => setTimeout(r, 800)); } },
  },
};
const { operator, role } = mountOperator(coreRouter, operatorHelpers);
/* ── Prime Drive: Prime sees the owner's screen and uses the mouse and keyboard (owner only; the computer asks and enforces the rules) ── */
mountModels(coreRouter, { router: () => aion().router, team: () => pro().team, keys, staff: async (q, s) => (await staffUser(q, s)) || '', member, isStaff: isStaffReq, limited, fail: (s, e, c) => fail(s, e, c), googleReady: () => !!deps.getAi() });
mountCreator(coreRouter, { team: () => pro().team, keys, artifacts: () => aion().artifacts, staff: async (q, s) => (await staffUser(q, s)) || '', member, isStaff: isStaffReq, limited, fail: (s, e, c) => fail(s, e, c), ready: () => modelReady() });
const drive = mountDrive(coreRouter, {
  staffMember: staffUser, limited, fail, router: () => (modelReady(true) ? aion().router : null),
  devices: async (u) => (await companion().view(u)).map((d) => ({ id: d.id, name: d.name, online: d.online, capabilities: d.capabilities })),
  send: async (u, deviceId, action, args, signal) => {
    const c = await companion().enqueue(u, deviceId, action, args, true); const t0 = Date.now();
    for (;;) {
      if (signal.aborted) throw new Error('stopped'); const x = companion().get(u, c.id);
      if (!['queued', 'sent'].includes(x.state)) { const { result, state, error } = x; x.result = undefined; x.args = {}; if (state === 'done') return result; if (state === 'declined') return { declined: true }; throw new Error(error || 'the computer could not do it'); } // pictures and typed text are dropped at once
      if (Date.now() - t0 > 5 * 60_000) throw new Error('The computer did not answer in time. It may be waiting for your "y" in the Prime Companion window.');
      await new Promise((r) => setTimeout(r, 250));
    }
  },
});
/* ── Prime Mission: Prime does a whole job himself with every module he has, and proves it with evidence (owner only) ── */
type Made = { title: string; files: [string, Buffer, string][]; checks: { name: string; ok: boolean }[] };
const MAKERS: Record<MakeKind, (q: string, say: (n: string, d: string) => void, u: string) => Promise<Made>> = {
  picture: async (q, say) => { const r = await makeImage(q, { router: aion().router, onStep: say }); return { title: r.title, files: [['png', r.png, `PNG ${r.width}×${r.height}`], ['svg', Buffer.from(r.svg), 'Editable SVG']], checks: r.checks }; },
  music: async (q, say) => { const r = await makeMusic(q, { router: aion().router, seconds: 45, onStep: say }); return { title: r.comp.title, files: r.mp3 ? [['mp3', r.mp3, `MP3, ${r.seconds} s`]] : [['wav', r.wav, 'WAV']], checks: r.checks }; },
  video: async (q, say) => { const r = await makeVideo(q, { router: aion().router, seconds: 30, onStep: say }); return { title: r.plan.title, files: [['mp4', r.mp4, `MP4 video, ${r.seconds} s`]], checks: r.checks }; },
  '3d_model': async (q) => { const r = await makeModel(q, { router: aion().router }); return { title: r.title, files: [['glb', r.glb, 'GLB 3D model'], ['stl', r.stl, 'STL for 3D printing'], ['obj', Buffer.from(r.obj), 'OBJ']], checks: r.checks }; },
  app: async (q, say, u) => { const r = await buildProject(q, { router: aion().router, team: pro().team, methods: methods(), verify: testApp(u), onStep: say }); return { title: r.project.title, files: [['html', Buffer.from(r.bundled, 'utf8'), 'Single-file app (open in any browser)']], checks: r.verification.results }; },
};
mountMission(coreRouter, {
  base: operatorHelpers, operator, role, kv: () => aion().kv,
  recall: (u, q) => aion().kb.search(u, q, { limit: 6 }).map((x) => ({ key: x.item.key.slice(0, 120), text: x.item.text.slice(0, 900), source: x.item.provenance.source })),
  skill: async (u, message, inputs) => { const a = aion(); await a.ready; const o = await orchestrate({ skills: await a.vault.load(u), kb: a.kb, router: a.router, userId: u }, message, inputs); if (o.status !== 'answered') throw new Error(o.status === 'needs_input' ? `The skill needs: ${o.needs?.map((n) => n.input).join(', ')}` : 'Prime has no tested skill for this yet.'); return { result: o.result, skills: o.steps.map((x) => x.skillId) }; },
  make: (u, kind, q) => new Promise((done, no) => {
    const app = kind === 'app'; if (app ? activeBuilds >= 2 : activeMedia >= 2) return no(new Error('The studio is busy with other work. Try again in a minute.')); if (app) activeBuilds++;
    void startMedia(u, app ? 'build' : kind, `${kind.replace('_', ' ')}: ${q.slice(0, 60)}`, async (say, jc) => {
      try {
        const r = await MAKERS[kind](q, say, u); const saved: Record<string, string> = {}; const b = fileBase(r.title); for (const [ext, data, what] of r.files) await saveTo(u, jc, saved, ext, `${b}.${ext}`, data, what);
        const files = Object.entries(saved).map(([ext, id]) => ({ id, name: `${b}.${ext}` })); if (!files.length) throw new Error('The file was made but could not be saved.'); done({ title: r.title, files, checks: r.checks.map((c) => ({ name: c.name, ok: c.ok })) }); return { title: r.title, artifacts: saved };
      } catch (e) { no(e); throw e; } finally { if (app) activeBuilds--; }
    });
  }),
  screen: {
    ready: async (u) => modelReady(true) && (await companion().view(u)).some((d) => d.online && d.capabilities.includes('drive')),
    run: async (u, goal, signal) => {
      const run = await drive.start(u, { goal }); const halt = () => { try { drive.stop(u, run.id); } catch { /* already over */ } }; signal.addEventListener('abort', halt, { once: true });
      try { while (['asking', 'working'].includes(drive.get(u, run.id).state)) await new Promise((r) => setTimeout(r, 400)); } finally { signal.removeEventListener('abort', halt); }
      const end = drive.get(u, run.id); const did = end.steps.filter((s) => s.kind !== 'say').slice(-20).map((s) => s.text); if (end.state !== 'done') throw new Error(`${end.answer || 'It did not work.'}${did.length ? ` Done so far: ${did.slice(-6).join('; ')}` : ''}`); return { answer: end.answer, did };
    },
  },
});
export { userScope };
