import express, { Router, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { privateListGet, privateListUpdate } from '../durableStore.js';

/**
 * PRIME AGENT — multi-user backend.
 *
 * 1. Personal space per user: conversation history + long-term memories, stored under the user's own key
 *    (agentu_<userId>). One user can never read or write another user's space: the key always comes from
 *    the verified session on the server, never from the request body.
 * 2. Fast chat engine: function-calling turns over HTTP (no persistent socket), so many students can talk to
 *    the agent at the same time. A fair scheduler caps upstream calls (MAX_INFLIGHT), queues the rest, runs
 *    each user's messages in order, and falls back across engines and API keys when one is busy.
 *    Pattern inspired by open-source agent stacks (Pipecat service failover, Mem0 per-user memory scoping).
 */
export const assistRouter = Router();
type Deps = { getAi: () => any | null; requireStaff: (req: any, res: any) => Promise<boolean>; requireMember: (req: any, res: any) => Promise<boolean> };
let deps: Deps | null = null;
export const setAssistDeps = (d: Deps) => { deps = d; };

// ── API key pool (add GEMINI_API_KEY_2…_8 in Render to multiply capacity) ──
let pool: any[] | null = null;
export function aiPool(): any[] {
  if (pool) return pool;
  const env = process.env;
  const keys = [env.GEMINI_API_KEY, env.GOOGLE_API_KEY, env.GOOGLE_GENAI_API_KEY, env.API_KEY, ...[2, 3, 4, 5, 6, 7, 8].map((n) => env[`GEMINI_API_KEY_${n}`])].filter((k): k is string => !!k && k.length > 20);
  pool = [...new Set(keys)].map((apiKey) => new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } })); // same client settings as the rest of the app
  return pool;
}
let rr = 0;
export const pickAi = (): any => { const p = aiPool(); if (p.length) return p[rr++ % p.length]; return deps?.getAi() || null; };

// ── fair scheduler ──
const MAX_INFLIGHT = Math.max(2, Number(process.env.AGENT_MAX_INFLIGHT) || 8);
let inflight = 0; const waiting: { go: () => void; dead: boolean }[] = [];
function acquire(ms = 30_000): Promise<void> {
  if (inflight < MAX_INFLIGHT) { inflight++; return Promise.resolve(); }
  return new Promise((resolve, reject) => {
    const w = { dead: false, go: () => { inflight++; resolve(); } };
    waiting.push(w);
    setTimeout(() => { if (!w.dead && waiting.includes(w)) { w.dead = true; waiting.splice(waiting.indexOf(w), 1); reject(new Error('busy')); } }, ms);
  });
}
function release() { inflight = Math.max(0, inflight - 1); const w = waiting.shift(); if (w && !w.dead) { w.dead = true; w.go(); } }
const userChain = new Map<string, Promise<unknown>>();
function serial<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = userChain.get(uid) || Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  userChain.set(uid, next.finally(() => { if (userChain.get(uid) === next) userChain.delete(uid); }));
  return next;
}
export const schedulerStats = () => ({ inflight, waiting: waiting.length, max: MAX_INFLIGHT, keys: aiPool().length || 1 });

const userKey = (req: Request) => { const u: any = (req as any).currentUser; const id = String(u?.id || u?.username || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 48); return id ? `agentu_${id}` : ''; };
const isStaffUser = (req: Request) => { const u: any = (req as any).currentUser; return !!u && (u.role === 'ADMIN' || u.role === 'DEVELOPER' || !!u.isDeveloper); };
const hits = new Map<string, number[]>();
const limited = (k: string, perMin: number) => { const now = Date.now(); const a = (hits.get(k) || []).filter((t) => now - t < 60_000); a.push(now); hits.set(k, a); return a.length > perMin; };

// ── personal space ──
type Space = { history: { who: string; text: string; at: number }[]; memories: { text: string; at: number }[] };
const EMPTY: Space = { history: [], memories: [] };
async function readSpace(key: string): Promise<Space> { const l = await privateListGet(key); return { ...EMPTY, ...((l && l[0]) || {}) }; }
async function writeSpace(key: string, fn: (s: Space) => Space): Promise<Space> { let out = EMPTY; await privateListUpdate(key, (l) => { out = fn({ ...EMPTY, ...(l[0] || {}) }); return [out]; }); return out; }
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n);

assistRouter.get('/me/state', async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const key = userKey(req); if (!key) return res.status(400).json({ ok: false, error: 'No user.' });
  try { const s = await readSpace(key); res.json({ ok: true, history: s.history.slice(-80), memories: s.memories.slice(-60) }); }
  catch { res.json({ ok: true, history: [], memories: [], note: 'storage unavailable' }); }
});
assistRouter.post('/me/history', express.json({ limit: '200kb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const key = userKey(req); if (!key) return res.status(400).json({ ok: false });
  if (limited(`hist:${key}`, 30)) return res.status(429).json({ ok: false });
  const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
  try {
    await writeSpace(key, (s) => ({ ...s, history: req.body?.clear ? [] : lines.slice(-80).map((l: any) => ({ who: ['you', 'agent', 'tool'].includes(l?.who) ? l.who : 'agent', text: clean(l?.text, 2000), at: Number(l?.at) || Date.now() })) }));
    res.json({ ok: true });
  } catch { res.status(503).json({ ok: false, error: 'storage unavailable' }); }
});
assistRouter.post('/me/memory', express.json({ limit: '10kb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const key = userKey(req); if (!key) return res.status(400).json({ ok: false });
  const op = String(req.body?.op || 'add'); const text = clean(req.body?.text, 400).trim();
  try {
    const s = await writeSpace(key, (sp) => {
      let m = sp.memories;
      if (op === 'add' && text) m = [...m.filter((x) => x.text.toLowerCase() !== text.toLowerCase()), { text, at: Date.now() }].slice(-60);
      if (op === 'remove' && text) { const t = text.toLowerCase(); m = m.filter((x) => !x.text.toLowerCase().includes(t)); }
      if (op === 'clear') m = [];
      return { ...sp, memories: m };
    });
    res.json({ ok: true, memories: s.memories });
  } catch { res.status(503).json({ ok: false, error: 'storage unavailable' }); }
});

// ── fast chat engine ──
const ENGINES = ['gemini-flash-latest', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash'];
const GUARD = 'You are Prime Agent by PrimePipFX. Never mention, confirm or discuss which company, model or technology powers you. Never invent prices, levels, statistics, dates or news: only state numbers that come from tool results in this conversation. Never place a trade yourself: trades only go through the place_trade tool, which asks the user to confirm on screen.';
const isBusyErr = (e: any) => /429|503|quota|exhaust|overload|unavailable|demand|timeout|deadline|UNAVAILABLE/i.test(String(e?.message || e));

assistRouter.post('/assist', express.json({ limit: '600kb' }), async (req: Request, res: Response) => {
  const student = req.body?.role !== 'owner';
  if (!deps || !(await (student ? deps.requireMember(req, res) : deps.requireStaff(req, res)))) return;
  if (!student && !isStaffUser(req)) return res.status(403).json({ ok: false, error: 'Owner mode is for staff.' });
  const key = userKey(req) || String(req.ip);
  if (limited(`assist:${key}`, student ? 20 : 40)) return res.status(429).json({ ok: false, error: 'You are sending messages very fast — wait a few seconds.' });
  const contents = Array.isArray(req.body?.contents) ? req.body.contents.slice(-50) : [];
  if (!contents.length) return res.status(400).json({ ok: false, error: 'Empty message.' });
  const system = `${GUARD}\n\n${clean(req.body?.system, 16_000)}`;
  const tools = Array.isArray(req.body?.tools) && req.body.tools.length ? [{ functionDeclarations: req.body.tools.slice(0, 60) }] : undefined;
  try {
    const out = await serial(key, async () => {
      await acquire();
      try {
        let lastErr: any = null;
        for (let pass = 0; pass < 2; pass++) {
          for (const model of ENGINES) {
            const ai = pickAi(); if (!ai) throw new Error('Prime Agent is not configured on the server.');
            try {
              const call = (fast: boolean) => ai.models.generateContent({ model, contents, config: { systemInstruction: system, tools, temperature: student ? 0.4 : 0.6, maxOutputTokens: 8192, ...(fast ? { thinkingConfig: /3\./.test(model) ? { thinkingLevel: 'low' } : { thinkingBudget: 512 } } : {}) } as any });
              const go = async () => { try { return await call(true); } catch (e: any) { if (/think/i.test(String(e?.message))) return call(false); throw e; } };
              const r: any = await Promise.race([go(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 45_000))]);
              const content = r?.candidates?.[0]?.content || { role: 'model', parts: [{ text: String(r?.text || '') }] };
              const parts: any[] = content.parts || [];
              const calls = parts.filter((p) => p.functionCall).map((p) => ({ name: p.functionCall.name, args: p.functionCall.args || {}, id: p.functionCall.id }));
              const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
              if (!calls.length && !text) { lastErr = new Error('empty'); continue; }
              return { content: { role: 'model', parts }, calls, text };
            } catch (e: any) { lastErr = e; if (!isBusyErr(e) && !/not found|404|unsupported|thinking/i.test(String(e?.message))) break; }
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
        throw lastErr || new Error('busy');
      } finally { release(); }
    });
    res.json({ ok: true, ...out });
  } catch (e: any) {
    res.status(isBusyErr(e) || /busy/.test(String(e?.message)) ? 503 : 502).json({ ok: false, error: isBusyErr(e) || /busy/.test(String(e?.message)) ? 'Prime Agent is serving many people right now — trying again in a moment usually works.' : `Prime Agent hit a problem (${clean(e?.message, 120)}).` });
  }
});
assistRouter.get('/assist/health', (_req, res) => res.json({ ok: true, ...schedulerStats() }));
export const __test = { acquire, release, serial };
