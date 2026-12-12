import express, { Router } from 'express';
import { isActiveCommunityMember, type StoredUser } from '../authService.js';
import { sbtGrants } from '../pine/sbtGrants.js';
import { readSubscriberSbtTrial } from '../pine/sbtTrial.js';
import { getLiveLevels } from '../sbt/liveLevels.js';
import { cachedTvBars } from '../tvFeed.js';
import { sbtFeed, sbtTicker } from '../../src/utils/sbtMarket.js';
import {validateRule} from './rule.js';
import { closedHistory, evaluateHypothesis, modelReport, compareRules } from './primeResearch.js';

type Gate = (req: express.Request, res: express.Response) => Promise<boolean>;
const staff = (u: StoredUser) => u.role === 'ADMIN' || u.role === 'DEVELOPER' || u.isDeveloper;

export async function indicatorAccess(u: StoredUser) {
  if (!u?.id || u.subscriptionStatus === 'SUSPENDED') return 'locked';
  if (staff(u) || (u.sbtFullActivatedAt && isActiveCommunityMember(u)) || await sbtGrants.has(u.id)) return 'full';
  const expiry = Date.parse(u.trialEndsAt || '');
  const end = Number.isFinite(expiry) ? expiry : isActiveCommunityMember(u) ? await readSubscriberSbtTrial(u.id) : 0;
  return end > Date.now() ? 'trial' : end ? 'expired' : 'not started';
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
export function workspaceRouter(requireMember: Gate) {
  const router = Router();
  router.post('/workspace/research', express.json({limit:'2kb'}), async (req, res) => {
    res.set('Cache-Control','private, no-store');
    if (!await requireMember(req,res)) return;
    const u = (req as any).currentUser as StoredUser;
    const kind = req.body?.kind;
    if (!['models','compare','test'].includes(kind)) return res.status(400).json({ok:false,error:'Choose models, compare or test.'});
    try {
      if (kind === 'models' && !['full','trial'].includes(await indicatorAccess(u)))
        return res.status(403).json({ok:false,error:'Model research requires active SBT access. You can still run a strategy comparison.'});
      const snapshot = getLiveLevels();
      if (!snapshot?.pairs.length) return res.status(503).json({ok:false,error:'Waiting for the first H1 snapshot.'});
      const raw = String(req.body.symbol || '').trim().toUpperCase();
      const symbol = sbtTicker(raw);
      const pair = snapshot.pairs.find(p => p.symbol === symbol);
      if ((raw || kind !== 'models') && (!pair || !/^[A-Z0-9/]{3,15}$/.test(raw)))
        return res.status(400).json({ok:false,error:'Choose a tracked market, such as EUR/USD or BTC/USDT.'});
      const hour = Math.floor(Date.now()/3600000)*3600000;
      const feed = pair ? sbtFeed(pair.symbol) : '';
      const meta = { ok:true, feed, timeframe:'H1', snapshot:snapshot.generatedAt, stale:pair?.stale };
      if(kind==='test'){
        const v=validateRule(req.body.rule),cost=req.body.cost;
        if(!('rule' in v)||v.rule.entry.length!==1||!['ema_cross_up','ema_cross_down','rsi_above','rsi_below','breakout_high','breakout_low'].includes(v.rule.entry[0].type)||!Number.isFinite(cost)||cost<0||cost>1)
          return res.status(400).json({ok:false,error:'Check the periods, thresholds and simulated costs.'});
        const bars=await history(feed,hour);
        return res.json({...meta,...evaluateHypothesis(v.rule,bars,cost)});
      }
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
