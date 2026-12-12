import express, { Router } from 'express';
import { isActiveCommunityMember, readUsers, syncUsersFromDurable, type StoredUser } from '../authService.js';
import { sbtGrants } from '../pine/sbtGrants.js';
import { readSubscriberSbtTrial } from '../pine/sbtTrial.js';
import { getLiveLevels } from '../sbt/liveLevels.js';
import { cachedTvBars } from '../tvFeed.js';
import { sbtFeed, sbtTicker } from '../../src/utils/sbtMarket.js';
import { closedHistory, modelReport, compareRules } from './primeResearch.js';

type Gate = (req: express.Request, res: express.Response) => Promise<boolean>;
const staff = (u: StoredUser) => u.role === 'ADMIN' || u.role === 'DEVELOPER' || u.isDeveloper;

export async function indicatorAccess(u: StoredUser) {
  if (!u?.id || u.subscriptionStatus === 'SUSPENDED') return 'locked';
  if (staff(u) || (u.sbtFullActivatedAt && isActiveCommunityMember(u)) || await sbtGrants.has(u.id)) return 'full';
  const expiry = Date.parse(u.trialEndsAt || '');
  const end = Number.isFinite(expiry) ? expiry : isActiveCommunityMember(u) ? await readSubscriberSbtTrial(u.id) : 0;
  return end > Date.now() ? 'trial' : end ? 'expired' : 'not started';
}

export function activeDirectory(users: StoredUser[], grants: string[], query: string) {
  const ids = new Set(grants);
  const active = users.filter(u => !staff(u) && isActiveCommunityMember(u));
  const names = active.filter(u => !query || [u.name, u.username].some(s => s?.toLowerCase().includes(query.toLowerCase())));
  return { count: active.length, matches: names.length, members: names.slice(0,50).map(u => ({
    name: u.name || u.username, plan: u.isLifetime || u.subscriptionStatus === 'LIFETIME' ? 'Lifetime' : 'Active',
    sbt: !!u.sbtFullActivatedAt || ids.has(u.id),
  })) };
}

const pending = new Map<string, Promise<ReturnType<typeof closedHistory>>>();
const cache = new Map<string, ReturnType<typeof compareRules>>();
function history(feed: string, hour: number) {
  const id = feed + hour;
  const job = pending.get(id);
  if (job) return job;
  if (pending.size >= 4) throw new Error('busy');
  const work = cachedTvBars(feed, '60', 2000, 30000)
    .then(rows => closedHistory(rows, hour)).finally(() => pending.delete(id));
  pending.set(id, work);
  return work;
}
export function workspaceRouter(requireMember: Gate, requireStaff: Gate) {
  const router = Router();
  router.post('/workspace/subscribers', express.json({limit:'2kb'}), async (req, res) => {
    res.set('Cache-Control','private, no-store');
    if (!await requireStaff(req, res)) return;
    try {
      await syncUsersFromDurable();
      const directory = activeDirectory(readUsers(), await sbtGrants.list(), String(req.body?.query || '').trim().slice(0,80));
      res.json({ok:true, ...directory});
    } catch { res.status(503).json({ok:false,error:'Could not verify subscriber records.'}); }
  });
  router.post('/workspace/research', express.json({limit:'2kb'}), async (req, res) => {
    res.set('Cache-Control','private, no-store');
    if (!await requireMember(req,res)) return;
    const u = (req as any).currentUser as StoredUser;
    const kind = req.body?.kind;
    if (!['models','compare'].includes(kind)) return res.status(400).json({ok:false,error:'Choose models or compare.'});
    try {
      if (kind === 'models' && !['full','trial'].includes(await indicatorAccess(u)))
        return res.status(403).json({ok:false,error:'Model research requires active SBT access. You can still run a strategy comparison.'});
      const snapshot = getLiveLevels();
      if (!snapshot?.pairs.length) return res.status(503).json({ok:false,error:'Waiting for the first H1 snapshot.'});
      const raw = String(req.body.symbol || '').trim().toUpperCase();
      const symbol = sbtTicker(raw);
      const pair = snapshot.pairs.find(p => p.symbol === symbol);
      if ((raw || kind === 'compare') && (!pair || !/^[A-Z0-9/]{3,15}$/.test(raw)))
        return res.status(400).json({ok:false,error:'Choose a tracked market, such as EUR/USD or BTC/USDT.'});
      const hour = Math.floor(Date.now()/3600000)*3600000;
      const feed = pair ? sbtFeed(pair.symbol) : '';
      const meta = { ok:true, feed, timeframe:'H1', snapshot:snapshot.generatedAt, stale:pair?.stale };
      if (kind === 'models') {
        const bars = pair ? await history(feed,hour) : [];
        return res.json({...meta, ...modelReport(pair ? [pair] : snapshot.pairs,bars)});
      }
      const key = feed + hour;
      let report = cache.get(key);
      if (!report) {
        const bars = await history(feed,hour);
        report = cache.get(key) || compareRules(bars);
        if (cache.size >= 48) cache.delete(cache.keys().next().value!);
        cache.set(key, report);
      }
      res.json({...meta,...report});
    } catch {
      res.status(503).json({ok:false,error:'Verified H1 data is unavailable or too short. Please try again shortly.'});
    }
  });
  return router;
}
