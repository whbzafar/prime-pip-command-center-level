import express, { Router, type Request, type Response } from 'express';
import { MANIFEST } from './index.js';
import { verifyArithmetic, buildReport } from './verify.js';
import { scanInjection } from './guard.js';

/** AION core API — staff only. Read-mostly: capability manifest and the pure verification helpers. */
export const coreRouter = Router();
let requireStaff: (req: any, res: any) => Promise<boolean> = async () => false;
export const setCoreDeps = (d: { requireStaff: (req: any, res: any) => Promise<boolean> }) => { requireStaff = d.requireStaff; };

coreRouter.get('/core/manifest', async (req: Request, res: Response) => {
  if (!(await requireStaff(req, res))) return;
  res.json({ ok: true, capabilities: MANIFEST });
});
coreRouter.post('/core/verify/arithmetic', express.json({ limit: '10kb' }), async (req: Request, res: Response) => {
  if (!(await requireStaff(req, res))) return;
  const { expr, claimed } = req.body || {};
  if (typeof expr !== 'string' || typeof claimed !== 'number') return res.status(400).json({ ok: false, error: 'expr (string) and claimed (number) required' });
  res.json({ ok: true, report: buildReport(`arithmetic: ${expr}`, [verifyArithmetic(expr, claimed)]) });
});
coreRouter.post('/core/guard/scan', express.json({ limit: '200kb' }), async (req: Request, res: Response) => {
  if (!(await requireStaff(req, res))) return;
  res.json({ ok: true, findings: scanInjection(String(req.body?.text ?? '')) });
});
