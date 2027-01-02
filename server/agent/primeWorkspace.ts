import express, { Router } from 'express';
import { isActiveCommunityMember, type StoredUser } from '../authService.js';
import { readSubscriberSbtTrial } from '../pine/sbtTrial.js';
import { sbtGrants } from '../pine/sbtGrants.js';
import { getLiveLevels } from '../sbt/liveLevels.js';
import { cachedTvBars } from '../tvFeed.js';
import { sbtFeed, sbtTicker } from '../../src/utils/sbtMarket.js';
import {validateRule} from './rule.js';
import { closedHistory, evaluateHypothesis, modelReport, compareRules } from './primeResearch.js';

type Gate = (req: express.Request, res: express.Response) => Promise<boolean>;
const staff = (u: StoredUser) => u.role === 'ADMIN' || u.role === 'DEVELOPER' || u.isDeveloper;

export async function indicatorAccess(u: StoredUser) {
  if (!u?.id || u.subscriptionStatus === 'SUSPENDED') return 'locked';
  const member = isActiveCommunityMember(u);
  if (staff(u) || (member && await sbtGrants.has(u.id))) return 'full';
  if (!member && !(Date.parse(u.trialEndsAt || '') > Date.now())) return 'locked';
  return await readSubscriberSbtTrial(u.id) > Date.now() ? 'trial' : 'locked';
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
    if(kind==='frequency'||kind==='history'){
      if(kind==='history'&&(!u||await indicatorAccess(u)==='locked'))return res.status(403).json({ok:false,error:'Activate SBT to view model locations.'})
      const symbol=sbtTicker(String(req.body.symbol||''))
      const frame=String(req.body.frame||'').toUpperCase()
      const number=Number(req.body.number)
      if(!Number.isInteger(number)||number<1||number>10||!/^[A-Z0-9]{3,15}$/.test(symbol))
        return res.status(400).json({ok:false,error:'Choose a market and a model from 1 to 10.'})
      const {chartResearch}=await import('./chartResearch.js')
      const report=await chartResearch(symbol,frame,kind==='history'&&req.body.extended===true)
      if(kind==='history'){
        if(!report?.events)return res.status(503).json({ok:false,error:'Chart events could not be verified. Retry shortly.'})
        const until=req.body.until??report.to
        if(!Number.isSafeInteger(until)||until<report.from)return res.status(422).json({ok:false,error:'Replay is outside the available SBT sample.'})
        const candles=report.candles.filter(c=>c.time<=until)
        const events=report.events.filter(e=>e.index<candles.length)
        return res.json({ok:true,feed:sbtFeed(symbol),frame,candles,events,from:report.from,to:candles[candles.length-1].time,bars:candles.length-300})
      }
      if(report)return res.json({ok:true,feed:sbtFeed(symbol),frame,number,count:report.counts[number-1],counts:report.counts,
        from:report.from,to:report.to,bars:report.bars,method:'Positive indicator counter events. Includes both variants. Excludes the latest candle.'})
      const pair=frame==='H1'&&getLiveLevels()?.pairs.find(p=>p.symbol===symbol)
      if(pair&&pair.ok&&!pair.stale){
        const events=new Set((pair.signals||[]).filter(s=>Number.isFinite(s.time)&&s.models?.some(m=>['SBT '+number,'SBT '+number+'A','SBT '+number+'B'].includes(m))).map(s=>[s.time,s.dir,s.level].join('/')))
        if(events.size)return res.json({ok:true,count:null,retained:events.size,feed:sbtFeed(symbol),frame,number})
      }
      return res.json({ok:true,count:null})
    }
    if (!['models','compare','test'].includes(kind)) return res.status(400).json({ok:false,error:'Choose models, compare or test.'});
    try {
      if (kind === 'models' && await indicatorAccess(u) !== 'full')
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
