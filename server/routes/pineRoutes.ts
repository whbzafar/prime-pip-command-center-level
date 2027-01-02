import {brokerContext} from '../pine/brokerContext.js';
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
import { readyResults, startReadyResults } from '../pine/sbtSnapshots.js';
import { cachedSettings, needsFor, prepareScript, runScript, type RunInput, type RunOutput } from '../pine/pineRunner.js';
import { sbtDesk } from '../pine/sbtDesk.js';
import { servedCandles } from '../tvFeed.js';
import { sbtGrants, type GrantStore } from '../pine/sbtGrants.js';
import { readSubscriberSbtTrial, startSubscriberSbtTrial } from '../pine/sbtTrial.js';
import { isActiveCommunityMember, type StoredUser } from '../authService.js';

type UserLike = ({ id: string; username?: string; role?: string; isDeveloper?: boolean } &
  Partial<Pick<StoredUser, 'subscriptionStatus' | 'expiryDate' | 'isLifetime' | 'trialEndsAt' | 'sbtFullActivatedAt'>>) | null;

export const isPineAdmin = (u: UserLike) => Boolean(u && (u.isDeveloper || u.role === 'ADMIN' || u.role === 'DEVELOPER'));

const studentError = 'The indicator could not run right now.';
const isSbt = (s: { name: string; id?:string }) => s.id === 'ppfx_sbt_chart' || s.id === 'ppfx_sbt_levels' || /\bSBT\b/i.test(s.name);

export function createPineRouter(getUser: (req: Request) => Promise<UserLike>, grants: GrantStore = sbtGrants) {
  const r = Router();

  const auth = async (req: Request, res: Response) => {
    const user = await getUser(req).catch(() => null);
    if (!user) { res.status(401).json({ ok: false, error: 'Please sign in to use indicators.' }); return null; }
    return user;
  };

  r.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  // Only an explicit SBT grant entitles a terminal subscriber to permanent access.
  // A library prefetch or API probe must never start the trial.
  async function sbtAccess(user: NonNullable<UserLike>, start = false): Promise<number | null> {
    if (user.subscriptionStatus === 'SUSPENDED') return null;
    if (isPineAdmin(user)) return 0;
    const member = isActiveCommunityMember(user as StoredUser);
    if (member && await grants.has(user.id)) return 0;
    const now = Date.now();
    const signupEnd = Date.parse(user.trialEndsAt || '');
    if (!member && !(signupEnd > now)) return null;
    const cap = member ? Infinity : signupEnd;
    const expiry = start
      ? await startSubscriberSbtTrial(user.id, now, cap)
      : await readSubscriberSbtTrial(user.id);
    const end = Math.min(expiry, cap);
    return end > Date.now() ? end : null;
  }
  const current = (rows: Awaited<ReturnType<typeof readScripts>>) =>
    rows.find(s => s.id === 'ppfx_sbt_chart') ?? rows.find(s => s.id === 'ppfx_sbt_levels') ?? rows.filter(isSbt).sort((a,b)=>b.updatedAt-a.updatedAt)[0];

  const library = async (req: Request, res: Response) => {
    const user = await auth(req, res); if (!user) return;
    try {
      const admin = isPineAdmin(user);
      const rows = await readScripts();
      const sbt = current(rows);
      const access = sbt ? await sbtAccess(user, req.method === 'POST') : null;
      const granted = access !== null;
      const scripts = rows.filter(s => isSbt(s) ? granted && s.id === sbt?.id : admin || s.published)
        .map(s => admin && !isSbt(s) ? s : toPublic(s));
      // Include the same public schema as /prepare only for the entitled chart.
      // Never expose the interpreter token or the private script.
      let sbtSchema;
      if (granted && sbt && req.query.prepare === 'sbt') {
        const prepared = cachedSettings(sbt.source);
        if(prepared) {
          sbtSchema = {id:sbt.id,updatedAt:sbt.updatedAt,prepared,needs:needsFor(sbt.source)};
        } else {
          // Never delay access checks for a cold compiler.
          setImmediate(()=>void prepareScript(sbt.source,'ind_'+sbt.id).catch(()=>{}));
        }
      }
      return res.json({ ok:true, sbtSchema, isAdmin:admin, backend:admin ? pineStoreBackend() : undefined,
        sbtGranted:granted, sbtTrialEndsAt:access || null, serverTime:Date.now(), scripts });
    } catch (err: any) {
      return res.status(503).json({ ok: false, error: 'Indicator library is temporarily unavailable.', detail: isPineAdmin(user) ? err?.message : undefined });
    }
  };
  r.get('/scripts', library);
  r.post('/scripts/trial', library);

  r.put('/scripts', async (req, res) => {
    const user = await auth(req, res); if (!user) return;
    if (!isPineAdmin(user)) return res.status(403).json({ ok: false, error: 'Only the administrator can add or change indicator code.' });
    try {
      if (['ppfx_sbt_chart','ppfx_sbt_levels'].includes(req.body?.id)) return res.status(403).json({error:'Use private SBT upload.'});
      if (req.body?.id && isSbt(await getScript(String(req.body.id)) ?? {name:''})) return res.status(403).json({error:'Use private SBT upload.'});
      const rec = await upsertScript(req.body || {}, user.username || user.id);
      return res.json({ ok: true, script: isSbt(rec) ? toPublic(rec) : rec });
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
    if (!s || !user || user.subscriptionStatus === 'SUSPENDED') return null;
    if (isSbt(s)) {
      if (s.id !== current(await readScripts())?.id) return null;
      const expiresAt = await sbtAccess(user);
      return expiresAt === null ? null : {script:s, expiresAt};
    } else if (!isPineAdmin(user) && !s.published) return null;
    return {script:s, expiresAt:0};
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
      return res.status(422).json({ ok: false, error: isPineAdmin(user) && !isSbt(s) ? err?.message : studentError });
    }
  });

  r.post('/run', async (req, res) => {
    const t0 = Date.now();
    const user = await auth(req, res); if (!user) return;
    const allowed = await loadAllowed(user, req.body?.id).catch(() => null);
    if (!allowed) return res.status(404).json({ ok: false, error: 'Indicator not found.' });
    const { script: s, expiresAt } = allowed;
    const b = req.body || {};
    if(res.destroyed)return;
    const lifetime = new AbortController();
    res.once('close', () => lifetime.abort());
    const ticker = String(b.market?.symbol || '').replace(/^[A-Z]+:/i, '');
    // A finished result prepared for this candle is painted first; the calculation for the live candle still follows below.
    let sentReady = false;
    if (isSbt(s) && b.brokerFeed && b.stream === true && /^TRADINGVIEW:/i.test(b.market?.symbol)) {
      const recipe = { feed: String(b.brokerFeed), ticker, symbolInfo: b.market?.symbolInfo, inputs: b.inputs || {}, props: b.props || {} };
      const hit = readyResults.find(s.source, String(b.market?.timeframe || '60'), recipe, b.bars);
      if (hit) {
        sentReady = true;
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'private, no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('Server-Timing', `ready;dur=${Date.now() - t0}`);
        res.write(JSON.stringify({ ok: true, previewBars: b.bars.length, ready: true, model: hit.model }) + '\n');
      }
      if (b.series === undefined || !Object.keys(b.series).length) readyResults.learn(recipe, String(user.id), String(b.market?.timeframe || '60'));
    }
    const series = isSbt(s) && b.brokerFeed && /^TRADINGVIEW:/i.test(b.market?.symbol)
      ? await brokerContext(b.brokerFeed, ticker, needsFor(s.source,b.market?.timeframe,b.inputs||{}), b.series || {})
      : b.series;
    if (lifetime.signal.aborted) return;
    const tContext = Date.now();
    const input = {
      source: s.source,
      market: { symbol: ticker, timeframe: String(b.market?.timeframe || '60'), symbolInfo: b.market?.symbolInfo },
      bars: b.bars,
      inputs: b.inputs,
      props: b.props,
      series,
    };
    // The SBT chart goes through the shared desk: provisional drawings are sent as soon as they exist, the final one follows.
    if (isSbt(s)) {
      const streaming = b.stream === true;
      const open = () => {
        if (res.headersSent) return;
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'private, no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
      };
      const feed = String(b.brokerFeed || '').toUpperCase();
      const shared = !!feed && /^TRADINGVIEW:/i.test(b.market?.symbol) && !Object.keys(b.series || {}).length && servedCandles(feed, input.market.timeframe, b.bars);
      const full = await sbtDesk.calculate(input as RunInput, {
        scope: shared ? feed : `user:${user.id}|${feed}`, signal: lifetime.signal, first: streaming, painted: sentReady, preview: b.preview === true,
        paint: streaming ? (model, stage, bars) => {
          if (res.destroyed || (expiresAt && expiresAt <= Date.now())) return;
          open();
          res.write(JSON.stringify({ ok: true, previewBars: bars, ...(stage === 'preview' ? {} : { ready: true, stage }), model }) + '\n');
        } : undefined,
      }).catch(() => ({ ok: false, retryable: true, ms: 0 } as RunOutput));
      if (lifetime.signal.aborted || res.destroyed) return;
      const late = expiresAt && expiresAt <= Date.now();
      const body = late ? { ok: false, error: 'Indicator trial expired.' }
        : full.ok && full.mark && full.mark === b.have ? { ok: true, same: true, mark: full.mark }
        : full.ok ? { ok: true, model: full.model, mark: full.mark, need: full.need, ms: full.ms, warnings: [], alerts: [] }
          : { ok: false, error: full.retryable ? 'Indicator engine busy. Please retry.' : studentError, retryable: full.retryable };
      if (res.headersSent) return res.end(JSON.stringify(body) + '\n');
      res.setHeader('Server-Timing', `setup;dur=${tContext - t0}, run;dur=${Date.now() - tContext}, total;dur=${Date.now() - t0}`);
      return res.status(late ? 404 : full.ok ? 200 : full.retryable ? 503 : 422).json(body);
    }
    const out = await runScript(input, lifetime.signal);
    if (res.destroyed) return;
    // Visible in the browser's Network tab (Timing → Server-Timing): where each calculation's time went. Numbers only.
    const tDone = Date.now();
    res.setHeader('Server-Timing', `setup;dur=${tContext - t0}, run;dur=${tDone - tContext}, total;dur=${tDone - t0}`);
    if (tDone - t0 > 2500) console.log(`[Pine] slow request ${ticker} ${b.market?.timeframe}: setup ${tContext - t0} ms, engine ${tDone - tContext} ms${out.need ? ' (needs series)' : ''}`);
    if (out.retryable) return res.status(503).json({ok:false,error:"Indicator engine busy. Please retry."});
    if (expiresAt && expiresAt <= Date.now()) return res.status(404).json({ ok: false, error: 'Indicator trial expired.' });
    if (!out.ok && !isPineAdmin(user)) return res.status(422).json({ok:false,error:studentError});
    return res.status(out.ok ? 200 : 422).json(out);
  });

  startReadyResults(async () => current(await readScripts())?.source);
  return r;
}
