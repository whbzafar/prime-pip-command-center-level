import express, { Router, type Request, type Response } from 'express';
import { validateRule } from './rule.js';
import { backtest, type Bar } from './backtest.js';
import { buildPrompt, parseOutput, type ChatInput, type Mode } from './chat.js';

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

// ── Chat (learn / ask / act) — owner-only; the server's Gemini key never reaches the browser ──
type Deps = { getAi: () => any | null; requireStaff: (req: any, res: any) => Promise<boolean> };
let deps: Deps | null = null;
export function setAgentDeps(d: Deps) { deps = d; }
const MODELS = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite'];
const hits: number[] = [];

agentRouter.get('/status', async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  res.json({ ok: true, brain: Boolean(deps.getAi()), hint: deps.getAi() ? null : 'Add a free GEMINI_API_KEY (aistudio.google.com/apikey) in the server settings to turn the agent brain on.' });
});

agentRouter.post('/chat', express.json({ limit: '1mb' }), async (req: Request, res: Response) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const ai = deps.getAi();
  if (!ai) return res.status(503).json({ ok: false, error: 'The agent brain is not connected: add a free GEMINI_API_KEY in the server settings. Nothing was answered.' });
  const now = Date.now();
  while (hits.length && now - hits[0] > 60_000) hits.shift();
  if (hits.length >= 12) return res.status(429).json({ ok: false, error: 'Slow down a little — free AI limits apply. Try again in a few seconds.' });
  hits.push(now);
  const b = req.body || {};
  const mode: Mode = b.mode === 'ask' || b.mode === 'act' ? b.mode : 'learn';
  const memory = (Array.isArray(b.memory) ? b.memory : []).filter((m: any) => m && typeof m.id === 'string').slice(0, 8).map((m: any) => ({ id: String(m.id).slice(0, 40), title: String(m.title || ''), text: String(m.text || '') }));
  const history = (Array.isArray(b.history) ? b.history : []).filter((h: any) => h && (h.role === 'user' || h.role === 'agent')).slice(-8).map((h: any) => ({ role: h.role, text: String(h.text || '') }));
  const image = typeof b.image === 'string' && /^data:image\/jpeg;base64,/.test(b.image) && b.image.length < 900_000 ? b.image.split(',')[1] : undefined;
  const input: ChatInput = { mode, message: String(b.message || ''), memory, history, imageB64: image };
  if (!input.message.trim()) return res.status(400).json({ ok: false, error: 'Say something first.' });
  const contents: any = image ? [{ role: 'user', parts: [{ text: buildPrompt(input) }, { inlineData: { mimeType: 'image/jpeg', data: image } }] }] : buildPrompt(input);
  let lastErr = '';
  for (const model of MODELS) {
    try {
      const r = await Promise.race([
        ai.models.generateContent({ model, contents, config: { temperature: mode === 'act' ? 0.2 : 0.4, responseMimeType: 'application/json' } }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 40_000)),
      ]) as any;
      const text = String(r?.text || '').trim();
      if (!text) { lastErr = 'empty answer'; continue; }
      return res.json({ ok: true, model, ...parseOutput(text, mode, new Set(memory.map((m: any) => m.id))) });
    } catch (e: any) { lastErr = String(e?.message || e).slice(0, 160); }
  }
  res.status(502).json({ ok: false, error: `The free AI service did not answer (${lastErr}). Nothing was changed — try again shortly.` });
});
