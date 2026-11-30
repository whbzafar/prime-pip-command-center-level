import express, { Router, type Request, type Response } from 'express';
import { validateRule } from './rule.js';
import { backtest, type Bar } from './backtest.js';

/**
 * Prime Agent API — stateless compute. Lessons live in the user's own browser (they can export / delete them),
 * so nothing here can touch other students' data. Backtests run one at a time so a heavy request can never
 * starve the rest of the app on the small server.
 */
export const agentRouter = Router();
const MAX_BARS = 6000;
let busy = false;

agentRouter.post('/validate', express.json({ limit: '50kb' }), (req: Request, res: Response) => {
  const v = validateRule(req.body?.rule);
  res.json('rule' in v ? { ok: true, rule: v.rule } : { ok: false, questions: v.questions });
});

agentRouter.post('/backtest', express.json({ limit: '2mb' }), (req: Request, res: Response) => {
  const v = validateRule(req.body?.rule);
  if (!('rule' in v)) return res.status(400).json({ ok: false, questions: v.questions });
  const raw = req.body?.candles;
  if (!Array.isArray(raw) || raw.length < 50) return res.status(400).json({ ok: false, error: 'Send at least 50 candles.' });
  if (raw.length > MAX_BARS) return res.status(400).json({ ok: false, error: `Send at most ${MAX_BARS} candles.` });
  const bars: Bar[] = [];
  for (const c of raw) {
    const b = { timestamp: Number(c?.timestamp ?? c?.time), open: Number(c?.open), high: Number(c?.high), low: Number(c?.low), close: Number(c?.close) };
    if (![b.timestamp, b.open, b.high, b.low, b.close].every(Number.isFinite) || b.high < b.low) return res.status(400).json({ ok: false, error: 'Candles contain invalid values.' });
    bars.push(b);
  }
  bars.sort((x, y) => x.timestamp - y.timestamp);
  if (busy) return res.status(429).json({ ok: false, error: 'Another backtest is running — try again in a few seconds.' });
  busy = true;
  try {
    const cost = Number(req.body?.costPerTradeR);
    res.json({ ok: true, rule: v.rule, report: backtest(v.rule, bars, { costPerTradeR: Number.isFinite(cost) ? cost : undefined }) });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: 'Backtest failed.' });
  } finally { busy = false; }
});
