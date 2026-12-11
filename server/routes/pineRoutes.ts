/**
 * /api/pine — private Pine Script indicators.
 *
 *   GET    /api/pine/scripts          admin: every script WITH source · others: published scripts, NO source
 *   PUT    /api/pine/scripts          admin only — create / update { id?, source, name?, published? }
 *   DELETE /api/pine/scripts/:id      admin only
 *   POST   /api/pine/prepare          { id } → inputs schema + metadata (never the source)
 *   POST   /api/pine/run              { id, market, bars, inputs?, props?, series? } → drawn output only
 *
 * Every route needs a signed-in user. Only administrators ever receive script source.
 */
import { Router, type Request, type Response } from 'express';
import { deleteScript, getScript, pineStoreBackend, readScripts, toPublic, upsertScript } from '../pine/pineStore.js';
import { needsFor, prepareScript, runScript } from '../pine/pineRunner.js';
import { sbtGrants, type GrantStore } from '../pine/sbtGrants.js';
import { isActiveCommunityMember, type StoredUser } from '../authService.js';
import { startSubscriberSbtTrial } from '../pine/sbtTrial.js';

type UserLike = ({ id: string; username?: string; role?: string; isDeveloper?: boolean } &
  Partial<Pick<StoredUser, 'subscriptionStatus' | 'expiryDate' | 'isLifetime' | 'trialEndsAt' | 'sbtFullActivatedAt'>>) | null;

export const isPineAdmin = (u: UserLike) => Boolean(u && (u.isDeveloper || u.role === 'ADMIN' || u.role === 'DEVELOPER'));

const studentError = 'The indicator could not run right now.';
const isSbt = (s: { name: string }) => /\bSBT\b/i.test(s.name);

export function createPineRouter(getUser: (req: Request) => Promise<UserLike>, grants: GrantStore = sbtGrants, subscriberTrial = startSubscriberSbtTrial) {
  const r = Router();

  const auth = async (req: Request, res: Response) => {
    const user = await getUser(req).catch(() => null);
    if (!user) { res.status(401).json({ ok: false, error: 'Please sign in to use indicators.' }); return null; }
    return user;
  };

  r.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  async function sbtAccess(user: NonNullable<UserLike>) {
    if (user.subscriptionStatus === 'SUSPENDED') return { permanent: false, expiresAt: 0 };
    const paid = isActiveCommunityMember(user as StoredUser);
    if (paid && user.sbtFullActivatedAt) return { permanent: true, expiresAt: 0 };
    if (await grants.has(user.id)) return { permanent: true, expiresAt: 0 };
    const signupExpiry = Date.parse(user.trialEndsAt || '');
    if (Number.isFinite(signupExpiry)) return { permanent: false, expiresAt: signupExpiry };
    const expiresAt = paid ? await subscriberTrial(user.id) : 0;
    return { permanent: false, expiresAt };
  }

  r.get('/scripts', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    try {
      const rows = await readScripts();
      if (isPineAdmin(user)) return res.json({ ok: true, isAdmin: true, backend: pineStoreBackend(), scripts: rows });
      const access = rows.some(isSbt) ? await sbtAccess(user) : { permanent: false, expiresAt: 0 };
      const now = Date.now();
      return res.json({
        ok: true, isAdmin: false, sbtGranted: access.permanent, serverTime: now,
        sbtTrialEndsAt: access.expiresAt > now ? access.expiresAt : null,
        scripts: rows.filter(s => isSbt(s) ? access.permanent || access.expiresAt > now : s.published).map(toPublic),
      });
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
    if (isPineAdmin(user)) return { script: s, expiresAt: 0 };
    if (!user || user.subscriptionStatus === 'SUSPENDED') return null;
    if (!isSbt(s)) return s.published ? { script: s, expiresAt: 0 } : null;
    const access = await sbtAccess(user);
    return access.permanent || access.expiresAt > Date.now() ? { script: s, expiresAt: access.expiresAt } : null;
  };

  r.post('/prepare', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    const allowed = await loadAllowed(user, req.body?.id).catch(() => null);
    if (!allowed) return res.status(404).json({ ok: false, error: 'Indicator not found.' });
    const { script: s, expiresAt } = allowed;
    try {
      const prepared = await prepareScript(s.source, String(req.body?.instanceId || s.id));
      if (expiresAt && expiresAt <= Date.now()) return res.status(404).json({ ok: false, error: 'Indicator trial expired.' });
      return res.json({ ok: true, prepared, name: s.name, updatedAt: s.updatedAt, needs: needsFor(s.source) });
    } catch (err: any) {
      return res.status(422).json({ ok: false, error: isPineAdmin(user) ? err?.message : studentError });
    }
  });

  r.post('/run', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    const allowed = await loadAllowed(user, req.body?.id).catch(() => null);
    if (!allowed) return res.status(404).json({ ok: false, error: 'Indicator not found.' });
    const { script: s, expiresAt } = allowed;
    const b = req.body || {};
    const out = await runScript({
      source: s.source,
      market: { symbol: String(b.market?.symbol || '').replace(/^[A-Z]+:/i, ''), timeframe: String(b.market?.timeframe || '60'), symbolInfo: b.market?.symbolInfo },
      bars: b.bars,
      inputs: b.inputs,
      props: b.props,
      series: b.series,
    });
    if (expiresAt && expiresAt <= Date.now()) return res.status(404).json({ ok: false, error: 'Indicator trial expired.' });
    if (!out.ok && !isPineAdmin(user)) { out.error = studentError; out.line = null; }
    return res.status(out.ok ? 200 : 422).json(out);
  });

  return r;
}
