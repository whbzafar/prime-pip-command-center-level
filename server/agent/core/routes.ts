import express, { Router, type Request, type Response } from 'express';
import { MANIFEST } from './index.js';
import { verifyArithmetic, buildReport } from './verify.js';
import { scanInjection } from './guard.js';
import { getAion, recoverJobs, geminiAdapter } from './runtime.js';
import { orchestrate } from './orchestrator.js';
import { userScope } from './skillVault.js';
import { getDataDir } from '../../dataPath.js';

/** AION core API. Staff-only for administration; members may ask the agent and see skills they are allowed to use. */
export const coreRouter = Router();
type Deps = { requireStaff: (req: any, res: any) => Promise<boolean>; requireMember: (req: any, res: any) => Promise<boolean>; getAi: () => any | null };
let deps: Deps = { requireStaff: async () => false, requireMember: async () => false, getAi: () => null };
let booted = false;
export const setCoreDeps = (d: Deps) => { deps = d; };

function aion() {
  const a = getAion(getDataDir());
  if (!booted) {
    booted = true;
    for (const [m, t] of [['gemini-2.5-flash-lite', 1], ['gemini-2.5-flash', 2]] as const) { try { a.router.register(geminiAdapter(() => deps.getAi(), m, t)); } catch { /* already registered */ } }
    void recoverJobs(a).catch(() => undefined);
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
    res.json({ ok: true, ...out });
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
export { userScope };
