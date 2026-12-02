/**
 * /api/pine — private Pine Script indicators.
 *
 *   GET    /api/pine/scripts          active members: published/authorized scripts, NO source
 *   POST   /api/pine/student-scripts  active members: save a validated rule as a private indicator
 *   PUT    /api/pine/scripts          admin only — create / update { id?, source, name?, published? }
 *   DELETE /api/pine/scripts/:id      admin only
 *   POST   /api/pine/prepare          { id } → inputs schema + metadata (never the source)
 *   POST   /api/pine/run              { id, market, bars, inputs?, props?, series? } → drawn output only
 *
 * Every route needs a signed-in user. Only administrators ever receive script source.
 */
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { deleteScript, getScript, pineStoreBackend, readScripts, toPublic, upsertScript, upsertStudentRuleScript } from '../pine/pineStore.js';
import { needsFor, prepareScript, runScript } from '../pine/pineRunner.js';
import { isGrantable, sbtGrants, type GrantStore } from '../pine/sbtGrants.js';
import { ruleToPine } from '../agent/codegen.js';
import { validateRule } from '../agent/rule.js';

type UserLike = { id: string; username?: string; role?: string; isDeveloper?: boolean } | null;

export const isPineAdmin = (u: UserLike) => Boolean(u && (u.isDeveloper || u.role === 'ADMIN' || u.role === 'DEVELOPER'));

/** Error text a student may see: first line only, no code excerpts. */
const studentError = (msg: string) => String(msg || 'The indicator could not run.').split('\n')[0].slice(0, 160);

export function createPineRouter(getUser: (req: Request) => Promise<UserLike>, grants: GrantStore = sbtGrants, requireMember?: RequestHandler) {
  const r = Router();

  const auth = async (req: Request, res: Response) => {
    const user = await getUser(req).catch(() => null);
    if (!user) { res.status(401).json({ ok: false, error: 'Please sign in to use indicators.' }); return null; }
    return user;
  };

  r.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  const memberAccess: RequestHandler = requireMember || ((_req, res) => { res.status(403).json({ ok: false, error: 'An active subscription is required.' }); });

  r.post('/student-scripts', memberAccess, async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    const validated = validateRule(req.body?.rule);
    if (validated.ok === false) return res.status(400).json({ ok: false, error: 'The strategy rule is incomplete.', questions: validated.questions });
    try {
      const saved = await upsertStudentRuleScript({ name: validated.rule.name, source: ruleToPine(validated.rule) }, user.id);
      return res.json({ ok: true, script: toPublic(saved) });
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'Could not save this indicator.' });
    }
  });

  r.get('/scripts', memberAccess, async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    try {
      const rows = await readScripts();
      if (isPineAdmin(user)) return res.json({ ok: true, isAdmin: true, backend: pineStoreBackend(), scripts: rows.filter((s) => !s.ownerId || s.ownerId === user.id) });
      const granted = await grants.has(user.id).catch(() => false);
      return res.json({ ok: true, isAdmin: false, sbtGranted: granted, scripts: rows.filter((s) => s.ownerId === user.id || s.published || (granted && isGrantable(s))).map(toPublic) });
    } catch (err: any) {
      return res.status(503).json({ ok: false, error: 'Indicator library is temporarily unavailable.', detail: isPineAdmin(user) ? err?.message : undefined });
    }
  });

  r.put('/scripts', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    if (!isPineAdmin(user)) return res.status(403).json({ ok: false, error: 'Only the administrator can add or change indicator code.' });
    try {
      const rec = await upsertScript(req.body || {}, user.username || user.id);
      return res.json({ ok: true, script: rec });
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'Could not save the script.' });
    }
  });

  r.delete('/scripts/:id', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    if (!isPineAdmin(user)) return res.status(403).json({ ok: false, error: 'Only the administrator can delete indicators.' });
    try { await deleteScript(req.params.id); return res.json({ ok: true }); }
    catch (err: any) { return res.status(500).json({ ok: false, error: err?.message }); }
  });

  // Administrator: who has the SBT indicator switched on
  r.get('/grants', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    if (!isPineAdmin(user)) return res.status(403).json({ ok: false, error: 'Only the administrator can see this.' });
    return res.json({ ok: true, ids: await grants.list() });
  });
  r.put('/grants/:userId', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    if (!isPineAdmin(user)) return res.status(403).json({ ok: false, error: 'Only the administrator can give out the indicator.' });
    const ids = await grants.set(String(req.params.userId), Boolean(req.body?.granted));
    return res.json({ ok: true, ids });
  });

  const loadAllowed = async (user: UserLike, id: string) => {
    const s = await getScript(String(id || ''));
    if (!s) return null;
    if (s.ownerId) return s.ownerId === user?.id ? s : null;
    if (!s.published && !isPineAdmin(user)) {
      // an unpublished SBT indicator the administrator switched on for this very student
      if (!(isGrantable(s) && (await grants.has(user.id).catch(() => false)))) return null;
    }
    return s;
  };

  r.post('/prepare', memberAccess, async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    const s = await loadAllowed(user, req.body?.id).catch(() => null);
    if (!s) return res.status(404).json({ ok: false, error: 'Indicator not found.' });
    try {
      const prepared = await prepareScript(s.source, String(req.body?.instanceId || s.id));
      return res.json({ ok: true, prepared, name: s.name, updatedAt: s.updatedAt, needs: needsFor(s.source) });
    } catch (err: any) {
      return res.status(422).json({ ok: false, error: isPineAdmin(user) ? err?.message : studentError(err?.message) });
    }
  });

  r.post('/run', memberAccess, async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    const s = await loadAllowed(user, req.body?.id).catch(() => null);
    if (!s) return res.status(404).json({ ok: false, error: 'Indicator not found.' });
    const b = req.body || {};
    const out = await runScript({
      source: s.source,
      market: { symbol: String(b.market?.symbol || '').replace(/^[A-Z]+:/i, ''), timeframe: String(b.market?.timeframe || '60'), symbolInfo: b.market?.symbolInfo },
      bars: b.bars,
      inputs: b.inputs,
      props: b.props,
      series: b.series,
    });
    if (!out.ok && !isPineAdmin(user)) { out.error = studentError(out.error || ''); out.line = null; }
    return res.status(out.ok ? 200 : 422).json(out);
  });

  return r;
}
