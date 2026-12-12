import { indicatorAccess } from './primeWorkspace.js';
import express, { Router, type Request, type Response } from 'express';
import { validateRule } from './rule.js';
import { backtest, type Bar } from './backtest.js';
import { agentSpeech } from '../voice.js';
import { scanRule, lastClosedIndex, auditTrades } from './scan.js';
import { ruleToMql5, ruleToPine, setupStats, robustness } from './codegen.js';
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
    const report = backtest(v.rule, bars, { costPerTradeR: Number.isFinite(cost) ? cost : undefined });
    res.json({ ok: true, rule: v.rule, report, stats: setupStats(report.trades) });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: 'Backtest failed.' });
  } finally { busy = false; }
});

// ── Chat (learn / ask / act) — owner-only; the server's Gemini key never reaches the browser ──
type Deps = { getAi: () => any | null; requireStaff: (req: any, res: any) => Promise<boolean>; requireMember: (req: any, res: any) => Promise<boolean> };
let deps: Deps | null = null;
export function setAgentDeps(d: Deps) { deps = d; }
// Order matters: the light model first (it answered reliably in live tests while the larger ones returned 503 "high demand").
const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const hits: number[] = [];
const assistantHits = new Map<string, number[]>();

// Kept in sync with the app's category list. Navigation targets are allow-listed below;
// the model can suggest a destination but cannot invent an app action.
const STUDENT_FEATURES = [
  ['DASHBOARD', 'Dashboard', 'Market overview, current activity and account metrics.'],
  ['JOURNAL', 'Trade Journal', 'Record and review trade decisions and outcomes.'],
  ['SBT_MODELS', 'SBT Models', 'Structure-Based Trading models and learning material.'],
  ['LOT_SIZE', 'Lot Size Calculator', 'Calculate position size from account balance and risk.'],
  ['RISK', 'Risk Management', 'Risk limits, discipline rules and exposure tools.'],
  ['PRE_TRADE_PLAN', 'Pre-Trade Plan', 'A checklist to prepare and review a trade plan.'],
  ['FUNDAMENTAL_CALENDAR', 'Live News Calendar', 'Economic events and market news calendar.'],
  ['FUNDAMENTAL_INDICATORS', 'Fundamental Indicator', 'Economic strength and currency comparison tools.'],
  ['SIGNALS', 'Premium Signals', 'Published market setups and signal information.'],
  ['PRO_TRADING', 'Premium TradingView', 'Interactive charts and market quotes.'],
  ['BACKTESTING', 'Backtesting', 'Historical charts, indicators, drawing tools and bar replay.'],
  ['META5_PREMIUM', 'Meta 5', 'View the MT5 terminal and review tickets. A bridge connection and explicit confirmation are required for orders.'],
  ['COMPOUNDING', 'Compounding Tools', 'Growth and compounding scenarios.'],
  ['PERFORMANCE', 'Performance Report', 'Win rate, risk/reward and drawdown summaries.'],
  ['REPORTS', 'Reports', 'Account and trading performance reports.'],
  ['ACCOUNTS', 'Accounts', 'Manage accounts and account settings.'],
  ['DAILY_DEV', 'Daily Development', 'Trading habits and routines.'],
  ['PSYCHOLOGY', 'Psychological Center', 'Emotional state and cognitive review.'],
  ['CALMING_TOOLS', 'Trading Tool Suite', 'Breathing, focus and preparation tools.'],
  ['MOTIVATION', 'Motivation', 'Motivational resources.'],
  ['RESEARCH', 'Academic Research', 'Academic market research search.'],
  ['FREEHAND_WORKSPACE', 'Freehand Canvas', 'Draw, diagram and mark up ideas.'],
  ['GOALS','Goals','Track your goals and progress.'],
  ['IMPROVEMENT','Improvement','Review trading habits and performance.'],
  ['STRATEGIES','Strategies','Review your saved strategies.'],
  ['PRO_LEARNING', 'Pro Trading Learning', 'Trading education and strategy lessons.'],
  ['AI_COACH','AI Coach','Review trades and lessons with the coaching tools.'],
  ['COMMUNITY', 'Contacts', 'Live Chat, friends, groups, calls and screen sharing.'],
  ['BOOK_SESSION', 'Book a Session', 'Arrange a mentorship consultation.'],
  ['SETTINGS', 'Data Export & Backup', 'Export, back up and restore account data.'],
  ['BACKTEST_REPLAY', 'Backtest Replay', 'Review historical market playback.'],
  ['CHART_ANALYSIS', 'Chart Analysis', 'Analyze and annotate market charts.'],
] as const;
const NAV_IDS = new Set<string>(STUDENT_FEATURES.map(([id]) => id));
const STAFF_NAV_IDS = new Set(['PRIME_AGENT', 'ADMIN', 'EVOLUTION']);

agentRouter.get('/catalog', async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const u = (req as any).currentUser || {};
  const staff = u.role === 'ADMIN' || u.role === 'DEVELOPER' || u.isDeveloper;
  const features = STUDENT_FEATURES.map(([id, name, description]) => ({ id, name, description }));
  res.set('Cache-Control', 'private, no-store');
  const sbt = await indicatorAccess(u).catch(() => 'unavailable');
  const trial = !staff && !u.isLifetime && !['ACTIVE','LIFETIME'].includes(u.subscriptionStatus) && Date.parse(u.trialEndsAt || '') > Date.now();
  res.json({ ok: true, plan: { status: staff ? 'STAFF' : trial ? 'TRIAL' : u.isLifetime ? 'LIFETIME' : u.subscriptionStatus || 'UNKNOWN', sbt, price: u.subscriptionPrice ?? null, expiryDate: trial ? u.trialEndsAt : u.isLifetime ? null : u.expiryDate || null }, features, ...(staff ? { staff: [{ id: 'PRIME_AGENT', name: 'Prime Agent Studio', description: 'Owner tools for teaching, strategy development and backtesting.' }, { id: 'ADMIN', name: 'Admin Panel', description: 'Owner-only account and platform controls.' }, { id: 'WALLET', name: 'Wallet', description: 'Owner preview.' }] } : {}) });
});

agentRouter.post('/assistant', express.json({ limit: '20kb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const message = String(req.body?.message || '').trim().slice(0, 2000);
  if (!message) return res.status(400).json({ ok: false, error: 'Type a question first.' });
  const user = (req as any).currentUser || {};
  const now = Date.now();
  const key = String(user.id || user.username || req.ip || 'member').slice(0, 120);
  const recent = (assistantHits.get(key) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 12) return res.status(429).json({ ok: false, error: 'You have reached the short-term message limit. Please try again in a moment.' });
  recent.push(now); assistantHits.set(key, recent);
  if (assistantHits.size > 5000) for (const [id, times] of assistantHits) if (!times.length || now - times[times.length - 1] > 60_000) assistantHits.delete(id);
  const staff = user.role === 'ADMIN' || user.role === 'DEVELOPER' || user.isDeveloper;
  const plan = `${user.subscriptionStatus || (staff ? 'STAFF' : 'ACTIVE')}${user.expiryDate ? ` (expires ${String(user.expiryDate).slice(0, 10)})` : ''}${Number.isFinite(Number(user.subscriptionPrice)) ? `; recorded price ${user.subscriptionPrice}` : ''}`;
  const features = STUDENT_FEATURES.map(([id, name, description]) => `${id} | ${name}: ${description}`).join('\n');
  const prompt = `You are Ask Prime, a concise guide inside the PrimePipFX trading education app. Answer app navigation and feature questions from this catalog. The signed-in member's verified plan is ${plan}. Explain the listed features, but honor any access or coming-soon notes and never promise features not listed. Do not infer billing periods. For navigation requests, set navigateTo only to an exact catalog ID. Never execute or claim to execute broker trades, place orders, change account security, or guarantee market outcomes. For trading education, be clear about uncertainty and simulation/backtesting. Return only JSON: {"reply":"...","navigateTo":null|"CATALOG_ID"}.\nCATALOG:\n${features}${staff ? '\nStaff modules: PRIME_AGENT, ADMIN, EVOLUTION.' : ''}\nMember asks: ${message}`;
  const ai = deps.getAi();
  if (!ai && !process.env.GROQ_API_KEY && !process.env.OPENROUTER_API_KEY) return res.status(503).json({ ok: false, error: 'The assistant service is not configured right now.' });
  const started = Date.now();
  const models = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];
  if (ai) for (const model of models) {
    try {
      const r = await Promise.race([ai.models.generateContent({ model, contents: prompt, config: { temperature: 0.2, responseMimeType: 'application/json' } }), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 18_000))]) as any;
      const text = String(r?.text || '').trim();
      if (text) {
        const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
        return res.json({ ok: true, reply: String(parsed.reply || '').slice(0, 2000), navigateTo: NAV_IDS.has(parsed.navigateTo) || (staff && STAFF_NAV_IDS.has(parsed.navigateTo)) ? parsed.navigateTo : null });
      }
    } catch { if (Date.now() - started > 35_000) break; }
  }
  for (const provider of COMPAT) {
    if (!provider.key()) continue;
    for (const model of provider.models) {
      try {
        const text = await compat(provider, model, prompt, 0.2);
        const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
        return res.json({ ok: true, reply: String(parsed.reply || '').slice(0, 2000), navigateTo: NAV_IDS.has(parsed.navigateTo) || (staff && STAFF_NAV_IDS.has(parsed.navigateTo)) ? parsed.navigateTo : null });
      } catch { /* try the next configured provider/model */ }
    }
  }
  return res.status(503).json({ ok: false, error: 'Prime could not reach an AI provider. Try again shortly.' });
});

/** OpenAI-compatible free tiers (text only). Each is used only if its key exists, and only after Gemini fails or is missing. */
const COMPAT = [
  { name: 'groq', key: () => process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
  { name: 'openrouter', key: () => process.env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions', models: ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free'] },
];
const providers = () => ({ gemini: Boolean(deps?.getAi()), groq: Boolean(process.env.GROQ_API_KEY), openrouter: Boolean(process.env.OPENROUTER_API_KEY) });

async function compat(c: typeof COMPAT[number], model: string, prompt: string, temperature: number): Promise<string> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 40_000);
  try {
    const r = await fetch(c.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key()}` },
      body: JSON.stringify({ model, temperature, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new Error(`${c.name} ${r.status}`);
    const j: any = await r.json();
    return String(j?.choices?.[0]?.message?.content || '').trim();
  } finally { clearTimeout(t); }
}

agentRouter.get('/status', async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const p = providers(); const any = p.gemini || p.groq || p.openrouter;
  res.json({ ok: true, brain: any, providers: p, vision: p.gemini, hint: any ? (p.gemini ? null : 'Prime Agent is running in text mode: screenshots are not read until the vision engine is connected.') : 'The Prime Agent engine is not connected yet. The owner needs to add the AI engine key in the server settings.' });
});

agentRouter.post('/chat', express.json({ limit: '1mb' }), async (req: Request, res: Response) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const ai = deps.getAi(); const p = providers();
  if (!p.gemini && !p.groq && !p.openrouter) return res.status(503).json({ ok: false, error: 'The Prime Agent engine is not connected yet. Nothing was answered.' });
  const now = Date.now();
  while (hits.length && now - hits[0] > 60_000) hits.shift();
  if (hits.length >= 12) return res.status(429).json({ ok: false, error: 'Slow down a little — free AI limits apply. Try again in a few seconds.' });
  hits.push(now);
  const b = req.body || {};
  const mode: Mode = b.mode === 'ask' || b.mode === 'act' || b.mode === 'auto' ? b.mode : 'learn';
  const memory = (Array.isArray(b.memory) ? b.memory : []).filter((m: any) => m && typeof m.id === 'string').slice(0, 8).map((m: any) => ({ id: String(m.id).slice(0, 40), title: String(m.title || ''), text: String(m.text || '') }));
  const history = (Array.isArray(b.history) ? b.history : []).filter((h: any) => h && (h.role === 'user' || h.role === 'agent')).slice(-8).map((h: any) => ({ role: h.role, text: String(h.text || '') }));
  const image = typeof b.image === 'string' && /^data:image\/jpeg;base64,/.test(b.image) && b.image.length < 900_000 ? b.image.split(',')[1] : undefined;
  const input: ChatInput = { mode, message: String(b.message || ''), memory, history, imageB64: image, lang: typeof b.lang === 'string' ? b.lang.slice(0, 40) : undefined };
  if (!input.message.trim()) return res.status(400).json({ ok: false, error: 'Say something first.' });
  const prompt = buildPrompt(input), temp = mode === 'act' || mode === 'auto' ? 0.2 : 0.4, ids = new Set<string>(memory.map((m: any) => String(m.id)));
  const contents: any = image ? [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: image } }] }] : prompt;
  const errs: string[] = [];
  const done = (text: string, model: string, noVision = false) => res.json({ ok: true, model, ...parseOutput(text, mode, ids), ...(noVision ? { notice: 'This answer came from the backup engine, which could not see your screenshot.' } : {}) });
  const started = Date.now();
  const transient = (m: string) => /\b(429|500|502|503|504)\b|overload|high demand|unavailable|timeout/i.test(m);
  const short = (m: string) => { const q = /"message"\s*:\s*"([^"]{0,90})/.exec(m); return (q ? q[1] : m).replace(/\s+/g, ' ').slice(0, 90); };
  if (p.gemini) {
    // Busy signals from Google are usually momentary: each model gets up to 2 tries with a short pause, inside a 45 s budget.
    for (const model of GEMINI_MODELS) {
      for (let attempt = 0; attempt < 2 && Date.now() - started < 40_000; attempt++) {
        try {
          // Short "thinking" budget: chat answers come back in a few seconds instead of waiting on long hidden reasoning.
          const think = attempt === 0 && !/lite/.test(model) ? { thinkingConfig: /3\./.test(model) ? { thinkingLevel: 'low' } : { thinkingBudget: mode === 'act' || mode === 'auto' ? 512 : 128 } } : {};
          const r = await Promise.race([ai.models.generateContent({ model, contents, config: { temperature: temp, responseMimeType: 'application/json', ...think } as any }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 14_000))]) as any;
          const text = String(r?.text || '').trim();
          if (text) return done(text, model);
          break;
        } catch (e: any) {
          const m = String(e?.message || e);
          if (attempt === 0) errs.push(`gemini: ${short(m)}`);
          if (!transient(m)) break;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
  }
  for (const c of COMPAT) {
    if (!c.key()) continue;
    for (const model of c.models) {
      try { const text = await compat(c, model, prompt, temp); if (text) return done(text, `${c.name}/${model}`, !!image); }
      catch (e: any) { errs.push(String(e?.message || e).slice(0, 80)); }
    }
  }
  res.status(502).json({ ok: false, error: `The free AI service is busy right now (${errs[0] || 'no answer'}). Nothing was changed — send it again in a moment. ` });
});

// Spoken replies: natural neural voice for the chosen language. Short texts only; a tiny per-IP limit keeps the free server healthy.
const ttsHits = new Map<string, number[]>();
agentRouter.post('/tts', express.json({ limit: '20kb' }), async (req: Request, res: Response) => {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];
  const now = Date.now(); const hits = (ttsHits.get(ip) || []).filter((t) => now - t < 60_000);
  if (hits.length >= 30) return res.status(429).json({ ok: false, error: 'Too many voice requests; wait a minute.' });
  hits.push(now); ttsHits.set(ip, hits); if (ttsHits.size > 5000) ttsHits.clear();
  const text = String(req.body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 900);
  const lang = String(req.body?.lang || 'en-US').slice(0, 10);
  if (!text) return res.status(400).json({ ok: false, error: 'No text.' });
  const out = await agentSpeech(text, lang);
  if (!out) return res.status(502).json({ ok: false, error: 'Voice service unavailable right now.' });
  res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('X-Voice', out.engine); res.setHeader('Cache-Control', 'no-store');
  res.end(out.audio);
});

// Live market watch: the client sends real candles (same source as the Rule lab) and the rules it watches.
const TF_MS: Record<string, number> = { m5: 300_000, m15: 900_000, m30: 1_800_000, h1: 3_600_000, h4: 14_400_000, d1: 86_400_000 };
agentRouter.post('/scan', express.json({ limit: '3mb' }), (req: Request, res: Response) => {
  const b = req.body || {}; const tfMs = TF_MS[String(b.tf)] || 3_600_000;
  const bars: Bar[] = (Array.isArray(b.candles) ? b.candles : []).slice(-MAX_BARS).map((c: any) => ({ timestamp: +c.timestamp, open: +c.open, high: +c.high, low: +c.low, close: +c.close }))
    .filter((c: Bar) => [c.timestamp, c.open, c.high, c.low, c.close].every(Number.isFinite)).sort((x: Bar, y: Bar) => x.timestamp - y.timestamp);
  if (bars.length < 60) return res.status(400).json({ ok: false, error: 'Not enough real candles to read the market.' });
  const i = lastClosedIndex(bars, tfMs);
  const out = [] as any[]; const problems: string[] = [];
  for (const r of (Array.isArray(b.rules) ? b.rules : []).slice(0, 12)) {
    const v = validateRule(r);
    if (!('rule' in v)) { problems.push(`${String(r?.name || 'A rule')}: ${v.questions[0]?.ask}`); continue; }
    out.push(scanRule(v.rule, bars, i));
  }
  const last = bars[bars.length - 1];
  res.json({ ok: true, price: last.close, priceTime: last.timestamp, closedBarTime: bars[i].timestamp, stale: Date.now() - last.timestamp > tfMs * 3, scans: out, problems });
});

// Export a rule as an MT5 Expert Advisor or a TradingView strategy.
agentRouter.post('/export', express.json({ limit: '50kb' }), (req: Request, res: Response) => {
  const v = validateRule(req.body?.rule);
  if (!('rule' in v)) return res.status(400).json({ ok: false, questions: v.questions });
  const target = req.body?.target === 'pine' ? 'pine' : 'mql5';
  const base = v.rule.name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'PrimeAgentRule';
  res.json({ ok: true, target, filename: `${base}.${target === 'pine' ? 'pine' : 'mq5'}`, code: target === 'pine' ? ruleToPine(v.rule) : ruleToMql5(v.rule) });
});

// Replay real (MT5) trades against a taught rule on the candles at entry time.
agentRouter.post('/audit', express.json({ limit: '4mb' }), (req: Request, res: Response) => {
  const b = req.body || {}; const v = validateRule(b.rule);
  if (!('rule' in v)) return res.status(400).json({ ok: false, error: v.questions[0]?.ask || 'Rule incomplete.' });
  const tfMs = TF_MS[String(b.tf)] || 3_600_000;
  const bars: Bar[] = (Array.isArray(b.candles) ? b.candles : []).slice(-MAX_BARS).map((c: any) => ({ timestamp: +c.timestamp, open: +c.open, high: +c.high, low: +c.low, close: +c.close })).filter((c: Bar) => [c.timestamp, c.open, c.high, c.low, c.close].every(Number.isFinite)).sort((x: Bar, y: Bar) => x.timestamp - y.timestamp);
  const trades = (Array.isArray(b.trades) ? b.trades : []).slice(0, 1000).map((t: any) => ({ openTime: +t.openTime, direction: t.direction === 'short' ? 'short' : 'long', entry: +t.entry, sl: +t.sl || undefined, exit: +t.exit || undefined, profit: +t.profit || 0, symbol: String(t.symbol || '').slice(0, 16) })).filter((t: any) => Number.isFinite(t.openTime) && Number.isFinite(t.entry));
  if (bars.length < 100 || !trades.length) return res.status(400).json({ ok: false, error: 'Need trades and real candle history.' });
  res.json({ ok: true, ...auditTrades(v.rule, bars, tfMs, trades as any) });
});

// Robustness test: settings grid + Monte Carlo drawdown range (one at a time, it is the heaviest job here).
agentRouter.post('/robustness', express.json({ limit: '3mb' }), (req: Request, res: Response) => {
  const v = validateRule(req.body?.rule);
  if (!('rule' in v)) return res.status(400).json({ ok: false, error: v.questions[0]?.ask || 'Rule incomplete.' });
  const bars: Bar[] = (Array.isArray(req.body?.candles) ? req.body.candles : []).slice(-MAX_BARS).map((c: any) => ({ timestamp: +c.timestamp, open: +c.open, high: +c.high, low: +c.low, close: +c.close })).filter((c: Bar) => [c.timestamp, c.open, c.high, c.low, c.close].every(Number.isFinite)).sort((x: Bar, y: Bar) => x.timestamp - y.timestamp);
  if (bars.length < 200) return res.status(400).json({ ok: false, error: 'Need at least 200 real candles.' });
  if (busy) return res.status(429).json({ ok: false, error: 'Another heavy test is running — try again in a few seconds.' });
  busy = true;
  try { const cost = Number(req.body?.costPerTradeR); res.json({ ok: true, ...robustness(v.rule, bars, Number.isFinite(cost) ? cost : 0.05) }); }
  catch { res.status(500).json({ ok: false, error: 'Robustness test failed.' }); } finally { busy = false; }
});
