import express, { Router, type Request, type Response } from 'express';
import { privateListGet, privateListUpdate } from '../durableStore.js';
import { validateRule } from './rule.js';

/**
 * Prime Agent Studio — the owner's teaching becomes shared knowledge:
 *  1. Cloud memory: notes + rules stored on the server (sealed / Redis), synced to every device of the owner.
 *  2. Playbook: the AI writes a structured strategy book ONLY from those notes and rules.
 *  3. Student tutor: paying students ask questions; answers come only from the owner's lessons, in their language.
 *  4. Journal coach: hard numbers from the trader's own journal first, then the AI explains them against the owner's rules.
 */
export interface Note { id: string; title: string; text: string; tags: string[]; at: number; source?: string }
export interface Memory { notes: Note[]; lessons: any[]; playbook: any | null; tutorOn: boolean; updatedAt: number }
const EMPTY: Memory = { notes: [], lessons: [], playbook: null, tutorOn: false, updatedAt: 0 };
const STORE = 'agent_memory_owner';

type Deps = { getAi: () => any | null; requireStaff: (req: any, res: any) => Promise<boolean>; requireMember: (req: any, res: any) => Promise<boolean> };
let deps: Deps | null = null;
export function setStudioDeps(d: Deps) { deps = d; }
export const studioRouter = Router();

// ── storage ──
let cache: { m: Memory; at: number } | null = null;
export async function loadMemory(): Promise<Memory> {
  if (cache && Date.now() - cache.at < 15_000) return cache.m;
  const list = await privateListGet(STORE);
  const m: Memory = { ...EMPTY, ...((list && list[0]) || {}) };
  cache = { m, at: Date.now() }; return m;
}
async function saveMemory(fn: (m: Memory) => Memory): Promise<Memory> {
  const out = await privateListUpdate(STORE, (list) => [fn({ ...EMPTY, ...(list[0] || {}) })]);
  cache = { m: out[0], at: Date.now() }; return out[0];
}

/** Union by id; on a clash the newer copy wins. Deleted ids are removed everywhere. */
export function mergeNotes(a: Note[], b: Note[], deleted: string[] = []): Note[] {
  const map = new Map<string, Note>();
  for (const n of [...a, ...b]) { if (!n || typeof n.id !== 'string') continue; const cur = map.get(n.id); if (!cur || (n.at || 0) >= (cur.at || 0)) map.set(n.id, n); }
  const del = new Set(deleted);
  return [...map.values()].filter((n) => !del.has(n.id)).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 800);
}
const cleanNote = (n: any): Note | null => (n && typeof n.id === 'string' && typeof n.text === 'string' ? { id: n.id.slice(0, 60), title: String(n.title || '').slice(0, 120), text: n.text.slice(0, 4000), tags: Array.isArray(n.tags) ? n.tags.slice(0, 8).map((t: any) => String(t).slice(0, 30)) : [], at: Number(n.at) || Date.now(), source: String(n.source || 'taught').slice(0, 12) } : null);

// ── retrieval (Unicode-aware, same idea as the browser) ──
const STOP = new Set('the a an and or of to in on at is are was were be it this that for with as by from if then when how what why do does i you we they my your not no can will ka ki ke hai hain ko se me main aur ya kya'.split(' '));
const toks = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((t) => t.length > 1 && !STOP.has(t));
export function retrieve(notes: Note[], q: string, k = 8): Note[] {
  const qt = [...new Set(toks(q))]; if (!qt.length) return notes.slice(0, Math.min(k, 4));
  const docs = notes.map((n) => ({ n, head: new Set(toks(`${n.title} ${n.tags.join(' ')}`)), body: new Set(toks(n.text)) }));
  const df = (t: string) => docs.filter((d) => d.head.has(t) || d.body.has(t)).length;
  return docs.map((d) => { let s = 0; for (const t of qt) { const idf = Math.log(1 + notes.length / (1 + df(t))); if (d.head.has(t)) s += 3 * idf; if (d.body.has(t)) s += idf; } return { n: d.n, s }; })
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.n);
}

// ── AI (Gemini first, then free OpenAI-compatible backups) ──
const GEMINI = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const COMPAT = [
  { name: 'groq', key: () => process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
  { name: 'openrouter', key: () => process.env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions', models: ['meta-llama/llama-3.3-70b-instruct:free'] },
];
export async function think(prompt: string, temp = 0.3, budgetMs = 50_000, perCallMs = 30_000): Promise<{ text: string; model: string }> {
  const started = Date.now(); const errs: string[] = [];
  const ai = deps?.getAi();
  if (ai) for (const model of GEMINI) {
    const left = budgetMs - (Date.now() - started); if (left < 5_000) break;
    try {
      const r: any = await Promise.race([ai.models.generateContent({ model, contents: prompt, config: { temperature: temp, responseMimeType: 'application/json' } }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), Math.min(perCallMs, left)))]);
      const text = String(r?.text || '').trim(); if (text) return { text, model };
    } catch (e: any) { errs.push(String(e?.message || e).slice(0, 80)); }
  }
  for (const c of COMPAT) {
    if (!c.key()) continue;
    for (const model of c.models) {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 40_000);
      try {
        const r = await fetch(c.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key()}` }, body: JSON.stringify({ model, temperature: temp, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }) });
        if (!r.ok) throw new Error(`${c.name} ${r.status}`);
        const j: any = await r.json(); const text = String(j?.choices?.[0]?.message?.content || '').trim();
        if (text) return { text, model: `${c.name}/${model}` };
      } catch (e: any) { errs.push(String(e?.message || e).slice(0, 80)); } finally { clearTimeout(t); }
    }
  }
  throw new Error(`The free AI service is busy (${errs[0] || 'no key configured'}). Try again in a moment.`);
}
const json = (t: string): any => { try { return JSON.parse(t.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { const m = /\{[\s\S]*\}/.exec(t); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } } };
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const ruleText = (r: any) => `${clip(r?.name, 80)} (${r?.direction === 'short' ? 'SELL' : 'BUY'}): ${(r?.entry || []).map((c: any) => JSON.stringify(c)).join(' AND ')}; stop ${r?.stop?.atrMult}×ATR(${r?.stop?.atrPeriod}); target ${r?.targetR}R; time stop ${r?.maxBars} candles`;

// Simple per-key rate limit.
const hits = new Map<string, number[]>();
const limited = (key: string, max: number) => { const now = Date.now(); const h = (hits.get(key) || []).filter((t) => now - t < 60_000); if (h.length >= max) return true; h.push(now); hits.set(key, h); if (hits.size > 5000) hits.clear(); return false; };
const isStaff = (req: Request) => { const u: any = (req as any).currentUser; return !!u && (u.role === 'ADMIN' || u.role === 'DEVELOPER' || !!u.isDeveloper); };
const who = (req: Request) => String((req as any).currentUser?.id || req.headers['x-forwarded-for'] || req.ip || '').split(',')[0];

// Student sessions are stored separately from the owner's teaching memory and keyed only by the
// authenticated account. A client-supplied user id is never used for storage selection.
const studentStore = (req: Request) => {
  const id = String((req as any).currentUser?.id || '');
  return id ? `agent_student_${createHash('sha256').update(id).digest('hex').slice(0, 32)}` : '';
};
const STUDENT_CHAT_LIMIT = 30;
const cleanStudentChat = (raw: any, id: string) => {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !raw || typeof raw !== 'object' || raw.id !== id || !Array.isArray(raw.lines)) return null;
  return {
    id,
    title: clip(raw.title || 'New chat', 100),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
    greeted: !!raw.greeted,
    lines: raw.lines.slice(-80).filter((line: any) => line && ['you', 'agent', 'tool'].includes(line.who) && typeof line.text === 'string')
      .map((line: any) => ({ who: line.who, text: clip(line.text, 1500), at: Number(line.at) || Date.now() })),
  };
};
const loadStudentRecord = async (key: string) => {
  const rows = await privateListGet(key);
  if (rows === null) throw new Error('storage unavailable');
  return rows[0] && typeof rows[0] === 'object' ? rows[0] : { chats: [], notes: [] };
};

// Each subscribed student has private cloud-backed chat history and learned notes.
studioRouter.get('/student/memory', async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const key = studentStore(req); if (!key) return res.status(401).json({ ok: false, error: 'Sign in to load your private memory.' });
  try {
    const record = await loadStudentRecord(key);
    res.json({ ok: true, memory: { notes: Array.isArray(record.notes) ? record.notes.slice(0, 100) : [], chats: Array.isArray(record.chats) ? record.chats.slice(0, STUDENT_CHAT_LIMIT) : [], deletedChats: Array.isArray(record.deletedChats) ? record.deletedChats : [], rules: Array.isArray(record.rules) ? record.rules.slice(0, 100) : [] } });
  } catch { res.status(503).json({ ok: false, error: 'Your private memory could not be loaded. The local copy is unchanged.' }); }
});
studioRouter.post('/student/memory', express.json({ limit: '3mb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const key = studentStore(req); if (!key) return res.status(401).json({ ok: false, error: 'Sign in to save your private memory.' });
  const notes = (Array.isArray(req.body?.notes) ? req.body.notes : []).map(cleanNote).filter(Boolean).slice(0, 100) as Note[];
  const deleted = new Set<string>((Array.isArray(req.body?.deleted) ? req.body.deleted : []).filter((id: unknown): id is string => typeof id === 'string').slice(0, 1000));
  const chats = (Array.isArray(req.body?.chats) ? req.body.chats : []).slice(0, STUDENT_CHAT_LIMIT).map((chat: any) => cleanStudentChat(chat, String(chat?.id || ''))).filter(Boolean);
  const deletedChats = new Set<string>((Array.isArray(req.body?.deletedChats) ? req.body.deletedChats : [])
    .filter((id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id)).slice(0, 2000));
  const rules = (Array.isArray(req.body?.rules) ? req.body.rules : []).slice(0, 100).flatMap((l: any) => {
    const validated = validateRule(l?.rule);
    if (!l || !('rule' in validated)) return [];
    return [{ id: clip(l.id || validated.rule.name, 80), savedAt: Number(l.savedAt) || Date.now(), notes: clip(l.notes, 1000), rule: validated.rule }];
  });
  const hasChats = Array.isArray(req.body?.chats);
  const hasRules = Array.isArray(req.body?.rules);
  try {
    const out = await privateListUpdate(key, (rows) => {
      const current = rows[0] && typeof rows[0] === 'object' ? rows[0] : { chats: [], notes: [] };
      const allDeletedChats = new Set<string>([
        ...(Array.isArray(current.deletedChats) ? current.deletedChats.filter((id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id)) : []),
        ...deletedChats,
      ]);
      const byChat = new Map<string, any>();
      for (const chat of [...(Array.isArray(current.chats) ? current.chats : []), ...(hasChats ? chats : [])]) {
        if (allDeletedChats.has(chat?.id)) continue;
        const old = byChat.get(chat?.id);
        if (chat?.id && (!old || (chat.updatedAt || 0) >= (old.updatedAt || 0))) byChat.set(chat.id, chat);
      }
      const byRule = new Map<string, any>();
      for (const lesson of [...(Array.isArray(current.rules) ? current.rules : []), ...(hasRules ? rules : [])]) {
        const name = lesson?.rule?.name;
        const old = byRule.get(name);
        if (name && (!old || (lesson.savedAt || 0) >= (old.savedAt || 0))) byRule.set(name, lesson);
      }
      return [{
        notes: mergeNotes(Array.isArray(current.notes) ? current.notes : [], notes, [...deleted]).slice(0, 100),
        chats: [...byChat.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, STUDENT_CHAT_LIMIT),
        deletedChats: [...allDeletedChats],
        rules: [...byRule.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).slice(0, 100),
      }];
    });
    const saved = out[0] || { notes: [], chats: [] };
    res.json({ ok: true, memory: { notes: saved.notes, chats: saved.chats, deletedChats: saved.deletedChats || [], rules: saved.rules || [] } });
  } catch { res.status(503).json({ ok: false, error: 'Your private memory could not be saved. Your local copy is unchanged.' }); }
});

// ── 1. cloud memory ──
studioRouter.get('/memory', async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  try { res.json({ ok: true, memory: await loadMemory() }); } catch { res.status(503).json({ ok: false, error: 'Cloud storage is not available right now; your notes stay safe in this browser.' }); }
});
studioRouter.post('/memory/sync', express.json({ limit: '4mb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const b = req.body || {};
  const notes = (Array.isArray(b.notes) ? b.notes : []).map(cleanNote).filter(Boolean) as Note[];
  const deleted = (Array.isArray(b.deleted) ? b.deleted : []).map(String).slice(0, 2000);
  const lessons = Array.isArray(b.lessons) ? b.lessons.slice(0, 200) : null;
  try {
    const m = await saveMemory((cur) => {
      const byName = new Map<string, any>(); for (const l of [...(cur.lessons || []), ...(lessons || [])]) if (l?.rule?.name) { const old = byName.get(l.rule.name); if (!old || (l.savedAt || 0) >= (old.savedAt || 0)) byName.set(l.rule.name, l); }
      const delLessons = new Set((Array.isArray(b.deletedLessons) ? b.deletedLessons : []).map(String));
      return { ...cur, notes: mergeNotes(cur.notes, notes, deleted), lessons: [...byName.values()].filter((l) => !delLessons.has(l.rule.name)).sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0)).slice(0, 200), updatedAt: Date.now() };
    });
    res.json({ ok: true, memory: m });
  } catch { res.status(503).json({ ok: false, error: 'Cloud storage is not available right now; your notes stay safe in this browser.' }); }
});

// ── 2. playbook ──
export function playbookPrompt(notes: Note[], lessons: any[], lang: string) {
  return `You are writing the official trading playbook of Wahab, founder of PrimePipFX (gold / XAUUSD trader), for his students.
Use ONLY the teacher's notes and rules below. Never invent methods, numbers, win rates or market facts. If something important is missing (e.g. no invalidation is defined), list it under "gaps" instead of guessing.
Write in ${lang || 'English'} (keep JSON keys in English). Plain, confident, practical. Group related notes into chapters.
Return ONLY JSON: {"title": string, "intro": string, "chapters": [{"title": string, "summary": string, "rules": string[] (exact conditions, numbers as taught), "example": string (a step-by-step worked example built strictly from the taught rules, labelled as illustrative), "mistakes": string[], "checklist": string[]}], "riskRules": string[], "gaps": string[]}

TEACHER NOTES:
${notes.slice(0, 60).map((n, i) => `${i + 1}. ${clip(n.title, 120)}: ${clip(n.text, 900)}`).join('\n') || '(none)'}

TESTABLE RULES:
${lessons.slice(0, 20).map((l) => `- ${ruleText(l.rule)}${l.lastVerdict ? ` (backtest verdict: ${l.lastVerdict})` : ''}`).join('\n') || '(none)'}`;
}
studioRouter.post('/playbook', express.json({ limit: '50kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  if (limited('playbook', 3)) return res.status(429).json({ ok: false, error: 'Please wait a minute before writing the playbook again.' });
  const m = await loadMemory().catch(() => EMPTY);
  if (!m.notes.length && !m.lessons.length) return res.status(400).json({ ok: false, error: 'Teach the agent a few lessons first; the playbook is written only from what you taught.' });
  try {
    const { text, model } = await think(playbookPrompt(m.notes, m.lessons, clip(req.body?.lang, 40)), 0.3, 70_000);
    const p = json(text);
    if (!p || !Array.isArray(p.chapters) || !p.chapters.length) throw new Error('The AI returned an unreadable playbook. Try again.');
    const playbook = { title: clip(p.title, 160) || 'PrimePipFX Playbook', intro: clip(p.intro, 2000),
      chapters: p.chapters.slice(0, 20).map((c: any) => ({ title: clip(c.title, 140), summary: clip(c.summary, 1500), rules: (c.rules || []).slice(0, 15).map((x: any) => clip(x, 400)), example: clip(c.example, 2500), mistakes: (c.mistakes || []).slice(0, 10).map((x: any) => clip(x, 300)), checklist: (c.checklist || []).slice(0, 12).map((x: any) => clip(x, 200)) })),
      riskRules: (p.riskRules || []).slice(0, 12).map((x: any) => clip(x, 300)), gaps: (p.gaps || []).slice(0, 12).map((x: any) => clip(x, 300)),
      at: Date.now(), model, basedOn: { notes: m.notes.length, rules: m.lessons.length } };
    await saveMemory((cur) => ({ ...cur, playbook }));
    res.json({ ok: true, playbook });
  } catch (e: any) { res.status(502).json({ ok: false, error: e?.message || 'Could not write the playbook.' }); }
});
studioRouter.post('/tutor/settings', express.json({ limit: '5kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  try { const m = await saveMemory((cur) => ({ ...cur, tutorOn: !!req.body?.tutorOn })); res.json({ ok: true, tutorOn: m.tutorOn }); } catch { res.status(503).json({ ok: false, error: 'Storage unavailable.' }); }
});

// ── 3. student tutor ──
export function tutorPrompt(q: string, notes: Note[], lessons: any[], history: { role: string; text: string }[], lang: string) {
  return `You are Prime Tutor, the teaching assistant of Wahab (founder of PrimePipFX) for his paying students.
Answer ONLY from Wahab's lessons below. If the lessons do not cover the question, say clearly that Wahab has not taught this yet and suggest asking him in the community. Never invent strategies, prices, signals or predictions. Never tell a student to buy or sell now; explain the method instead. Remind about risk when relevant.
Reply in ${lang || 'the language the student writes in'}, in the SAME script the student used: if the question is in Urdu script (اردو), answer in Urdu script; if in Roman Urdu, answer in Roman Urdu; if in English, English. 2-6 short sentences, friendly, like a patient teacher. Plain text (it may be read aloud).
Return ONLY JSON: {"answer": string, "covered": boolean, "sources": string[] (titles of the lessons used), "followUp": string (one short question to check the student understood, or "")}

WAHAB'S LESSONS:
${notes.map((n) => `- ${clip(n.title, 120)}: ${clip(n.text, 900)}`).join('\n') || '(no lessons yet)'}
${lessons.length ? `\nHIS TESTABLE RULES:\n${lessons.slice(0, 8).map((l) => `- ${ruleText(l.rule)}`).join('\n')}` : ''}

CONVERSATION:
${history.slice(-6).map((h) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${clip(h.text, 500)}`).join('\n') || '(start)'}

Student asks: ${clip(q, 1500)}`;
}
studioRouter.get('/tutor/status', async (_req, res) => {
  try { const m = await loadMemory(); res.json({ ok: true, on: m.tutorOn, lessons: m.notes.length, playbook: m.playbook ? { title: m.playbook.title, chapters: m.playbook.chapters.map((c: any) => c.title) } : null }); } catch { res.json({ ok: true, on: false, lessons: 0, playbook: null }); }
});
studioRouter.get('/tutor/playbook', async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  const m = await loadMemory().catch(() => EMPTY);
  if ((!m.tutorOn && !isStaff(req)) || !m.playbook) return res.status(404).json({ ok: false, error: 'The playbook has not been published yet.' });
  res.json({ ok: true, playbook: m.playbook });
});
studioRouter.post('/tutor/ask', express.json({ limit: '30kb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  if (limited(`tutor:${who(req)}`, 8)) return res.status(429).json({ ok: false, error: 'Please wait a few seconds between questions.' });
  const m = await loadMemory().catch(() => EMPTY);
  if (!m.tutorOn && !isStaff(req)) return res.status(403).json({ ok: false, error: 'The tutor is not open yet. Wahab will switch it on soon.' });
  const q = clip(req.body?.question, 1500).trim(); if (!q) return res.status(400).json({ ok: false, error: 'Ask a question first.' });
  const history = (Array.isArray(req.body?.history) ? req.body.history : []).slice(-6).map((h: any) => ({ role: h?.role === 'user' ? 'user' : 'tutor', text: clip(h?.text, 500) }));
  const ctx = retrieve(m.notes, `${q} ${history.map((h: any) => h.text).join(' ')}`, 8);
  try {
    const { text, model } = await think(tutorPrompt(q, ctx, m.lessons, history, clip(req.body?.lang, 40)), 0.3, 50_000, 14_000);
    const j = json(text) || { answer: clip(text, 1500) };
    res.json({ ok: true, answer: clip(j.answer, 2500), covered: j.covered !== false, sources: (j.sources || []).slice(0, 5).map((s: any) => clip(s, 120)), followUp: clip(j.followUp, 300), model });
  } catch (e: any) { res.status(502).json({ ok: false, error: e?.message || 'The tutor could not answer.' }); }
});

// ── 4. journal coach ──
export interface JTrade { date?: string; time?: string; instrument?: string; direction?: string; session?: string; result?: string; rMultiple?: number; profitLoss?: number; riskPercent?: number; strategy?: string; sbtModel?: string; preEmotion?: string; ruleViolation?: string; violatedRules?: string[]; mistakeReason?: string; grade?: string; entryPrice?: number; stopLoss?: number; takeProfit?: number; notes?: string }
const n = (x: any) => (Number.isFinite(+x) ? +x : null);
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Hard numbers from the journal. Deterministic, so the coach never makes up statistics. */
export function journalStats(trades: JTrade[]) {
  const t = trades.filter((x) => x && (x.result || n(x.rMultiple) !== null));
  const R = (x: JTrade) => n(x.rMultiple) ?? 0;
  const group = (key: (x: JTrade) => string | undefined) => {
    const g = new Map<string, JTrade[]>(); for (const x of t) { const k = (key(x) || '').trim(); if (!k || k === 'NONE' || k === 'None') continue; g.set(k, [...(g.get(k) || []), x]); }
    return [...g.entries()].map(([k, v]) => ({ key: k, trades: v.length, winRate: r2((v.filter((x) => x.result === 'WIN' || R(x) > 0).length / v.length) * 100), totalR: r2(v.reduce((s, x) => s + R(x), 0)) })).sort((a, b) => b.trades - a.trades).slice(0, 8);
  };
  const wins = t.filter((x) => x.result === 'WIN' || R(x) > 0);
  const broke = t.filter((x) => (x.violatedRules && x.violatedRules.length) || (x.ruleViolation && !/^(none|no)/i.test(x.ruleViolation)));
  const clean = t.filter((x) => !broke.includes(x));
  const ruleCount = new Map<string, number>(); for (const x of broke) for (const v of x.violatedRules || []) ruleCount.set(v, (ruleCount.get(v) || 0) + 1);
  const overRisk = t.filter((x) => (n(x.riskPercent) ?? 0) > 2);
  const noStop = t.filter((x) => n(x.entryPrice) !== null && (n(x.stopLoss) ?? 0) === 0);
  let streak = 0, worst = 0; for (const x of [...t].reverse()) { if (R(x) < 0) { streak++; worst = Math.max(worst, streak); } else streak = 0; }
  // Revenge trading: a trade opened the same day right after a loss
  let afterLoss = 0, afterLossLoss = 0; const sorted = [...t].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  for (let i = 1; i < sorted.length; i++) if (sorted[i].date === sorted[i - 1].date && R(sorted[i - 1]) < 0) { afterLoss++; if (R(sorted[i]) < 0) afterLossLoss++; }
  return {
    trades: t.length, winRate: t.length ? r2((wins.length / t.length) * 100) : null, totalR: r2(t.reduce((s, x) => s + R(x), 0)), avgR: t.length ? r2(t.reduce((s, x) => s + R(x), 0) / t.length) : null,
    ruleBreaks: { trades: broke.length, totalR: r2(broke.reduce((s, x) => s + R(x), 0)), cleanTrades: clean.length, cleanTotalR: r2(clean.reduce((s, x) => s + R(x), 0)), top: [...ruleCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([rule, count]) => ({ rule, count })) },
    overRisk: overRisk.length, noStop: noStop.length, worstLosingStreak: worst,
    afterLoss: { trades: afterLoss, losses: afterLossLoss },
    bySession: group((x) => x.session), byEmotion: group((x) => x.preEmotion), bySetup: group((x) => x.sbtModel || x.strategy), byMistake: group((x) => x.mistakeReason),
  };
}
export function coachPrompt(stats: ReturnType<typeof journalStats>, recent: JTrade[], notes: Note[], lessons: any[], lang: string, student: boolean) {
  return `You are Prime Coach, a strict but caring trading performance coach${student ? ' for a PrimePipFX student' : ' for Wahab, founder of PrimePipFX'}.
Use ONLY the journal statistics and trades below plus the teacher's rules. Every number you mention must come from STATS exactly. Do not invent anything. Do not predict the market.
Find: which of the taught rules were broken and what it cost in R, the biggest leak (session, emotion, setup, revenge trading, over-risking, missing stops), what works best, and ONE concrete rule for the next 10 trades.
Reply in ${lang || 'English'} (keep JSON keys in English).
Return ONLY JSON: {"headline": string, "speech": string (60-120 words, spoken to the trader directly, warm and direct, plain text), "findings": [{"title": string, "detail": string, "severity": "high"|"medium"|"good"}], "brokenRules": [{"rule": string, "evidence": string}], "nextRule": string}

STATS: ${JSON.stringify(stats)}

LAST TRADES (newest first): ${JSON.stringify(recent.slice(0, 25).map((x) => ({ d: x.date, s: x.session, dir: x.direction, res: x.result, R: x.rMultiple, risk: x.riskPercent, setup: x.sbtModel || x.strategy, emo: x.preEmotion, broke: x.violatedRules, why: x.mistakeReason, note: clip(x.notes, 120) })))}

TEACHER'S RULES:
${notes.slice(0, 15).map((nn) => `- ${clip(nn.title, 100)}: ${clip(nn.text, 400)}`).join('\n') || '(no taught notes)'}
${lessons.slice(0, 8).map((l) => `- ${ruleText(l.rule)}`).join('\n')}`;
}
const cleanTrades = (arr: any): JTrade[] => (Array.isArray(arr) ? arr : []).slice(0, 300).map((x: any) => ({
  date: clip(x?.date, 10), time: clip(x?.time, 5), instrument: clip(x?.instrument, 16), direction: clip(x?.direction, 8), session: clip(x?.session, 24), result: clip(x?.result, 10),
  rMultiple: n(x?.rMultiple) ?? undefined, profitLoss: n(x?.profitLoss) ?? undefined, riskPercent: n(x?.riskPercent) ?? undefined, strategy: clip(x?.strategy, 40), sbtModel: clip(x?.sbtModel, 40),
  preEmotion: clip(x?.preEmotion, 24), ruleViolation: clip(x?.ruleViolation, 24), violatedRules: Array.isArray(x?.violatedRules) ? x.violatedRules.slice(0, 8).map((v: any) => clip(v, 80)) : [],
  mistakeReason: clip(x?.mistakeReason, 40), grade: clip(x?.grade, 4), entryPrice: n(x?.entryPrice) ?? undefined, stopLoss: n(x?.stopLoss) ?? undefined, takeProfit: n(x?.takeProfit) ?? undefined, notes: clip(x?.notes, 200),
}));
studioRouter.post('/coach', express.json({ limit: '1mb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  if (limited(`coach:${who(req)}`, 3)) return res.status(429).json({ ok: false, error: 'Please wait a minute before the next review.' });
  const trades = cleanTrades(req.body?.trades);
  const stats = journalStats(trades);
  if (stats.trades < 3) return res.status(400).json({ ok: false, error: 'Log at least 3 closed trades in your journal first.', stats });
  const m = await loadMemory().catch(() => EMPTY);
  try {
    const { text, model } = await think(coachPrompt(stats, trades, m.notes, m.lessons, clip(req.body?.lang, 40), !!req.body?.student), 0.3, 55_000, 20_000);
    const j = json(text) || {};
    res.json({ ok: true, stats, model, headline: clip(j.headline, 200), speech: clip(j.speech, 1500),
      findings: (j.findings || []).slice(0, 8).map((f: any) => ({ title: clip(f.title, 120), detail: clip(f.detail, 500), severity: ['high', 'medium', 'good'].includes(f.severity) ? f.severity : 'medium' })),
      brokenRules: (j.brokenRules || []).slice(0, 8).map((b: any) => ({ rule: clip(b.rule, 160), evidence: clip(b.evidence, 300) })), nextRule: clip(j.nextRule, 300) });
  } catch (e: any) { res.status(502).json({ ok: false, error: e?.message || 'The coach could not review right now.', stats }); }
});

// ── 5. Realtime voice + screen (Gemini Live). The browser talks to Google directly with a short-lived token, so answers start in well under a second. ──
export const LIVE_MODELS = ['gemini-3.1-flash-live-preview', 'gemini-3.8-live', 'gemini-2.5-flash-native-audio-preview-12-2025'];
const geminiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.API_KEY || process.env.GOOGLE_GENAI_API_KEY || '';
studioRouter.post('/live/token', express.json({ limit: '5kb' }), async (req, res) => {
  // Staff get the owner agent; subscribed students get the student agent (fewer starts per minute).
  const student = req.body?.role === 'student';
  if (!deps || !(await (student ? deps.requireMember(req, res) : deps.requireStaff(req, res)))) return;
  if (limited(`live:${who(req)}`, student ? 5 : 10)) return res.status(429).json({ ok: false, error: 'Too many calls started; wait a minute.' });
  const key = geminiKey(); if (!key) return res.status(503).json({ ok: false, error: 'GEMINI_API_KEY is not set on the server.' });
  const want = String(req.body?.model || ''); const model = LIVE_MODELS.includes(want) ? want : LIVE_MODELS[0];
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1alpha' } });
    const now = Date.now();
    const token: any = await (ai as any).authTokens.create({ config: { uses: 1, expireTime: new Date(now + 30 * 60_000).toISOString(), newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(), httpOptions: { apiVersion: 'v1alpha' } } });
    res.json({ ok: true, token: token.name, model, models: LIVE_MODELS });
  } catch (e: any) { res.status(502).json({ ok: false, error: `Could not start a live session: ${String(e?.message || e).slice(0, 160)}` }); }
});

// ── 6. Course learning: a class video (YouTube), a page, a PDF/text/image, or pasted notes → structured lesson notes. ──
export function coursePrompt(label: string) {
  return `You are Prime Agent studying a trading course class for Wahab (PrimePipFX). Source: ${label}.
Extract what the instructor ACTUALLY teaches, in clear standalone notes in English, keeping exact numbers, timeframes, conditions, entries, stops, targets, invalidations and the reasons given. One note per distinct concept. Do not add your own trading ideas. If the class teaches a mechanical setup, also describe it as candidate rule text.
Return ONLY JSON: {"classTitle": string, "summary": string, "notes": [{"title": string, "text": string, "tags": string[]}], "setups": [{"name": string, "direction": "long"|"short"|"both", "conditions": string[], "stop": string, "target": string}], "openQuestions": string[]}`;
}
const pageText = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
studioRouter.post('/course/ingest', express.json({ limit: '28mb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  if (limited('course', 6)) return res.status(429).json({ ok: false, error: 'Please wait a minute between classes.' });
  const ai = deps.getAi(); if (!ai) return res.status(503).json({ ok: false, error: 'GEMINI_API_KEY is not set on the server.' });
  const b = req.body || {}; const url = String(b.url || '').trim(); const label = clip(b.label || url || b.fileName || 'pasted notes', 200);
  let parts: any[] = [{ text: coursePrompt(label) }];
  try {
    if (/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) parts.push({ fileData: { fileUri: url, mimeType: 'video/*' } });
    else if (/^https?:\/\//i.test(url)) {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 PrimePipFX-Agent' }, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) return res.status(400).json({ ok: false, error: `That page answered ${r.status}. If the course needs a login, paste the class text or upload the file instead.` });
      const t = pageText(await r.text()).slice(0, 120_000);
      if (t.length < 200) return res.status(400).json({ ok: false, error: 'That page has almost no readable text (it may need a login or be a video player). Paste the text or upload the file.' });
      parts.push({ text: `CLASS PAGE TEXT:\n${t}` });
    } else if (typeof b.fileB64 === 'string' && b.fileB64.length > 100) {
      const mime = String(b.mime || '');
      if (!/^(application\/pdf|text\/|image\/|audio\/|video\/)/.test(mime)) return res.status(400).json({ ok: false, error: 'Upload a PDF, text, image, audio or short video file.' });
      if (mime.startsWith('text/')) parts.push({ text: `CLASS FILE:\n${Buffer.from(b.fileB64, 'base64').toString('utf8').slice(0, 150_000)}` });
      else parts.push({ inlineData: { mimeType: mime, data: b.fileB64 } });
    } else if (typeof b.text === 'string' && b.text.trim().length > 30) parts.push({ text: `CLASS NOTES / TRANSCRIPT:\n${b.text.slice(0, 150_000)}` });
    else return res.status(400).json({ ok: false, error: 'Give a YouTube link, a page link, a file, or paste the class text.' });
    let out: any = null, model = '', lastErr = '';
    for (const m of GEMINI) {
      try {
        const r: any = await Promise.race([ai.models.generateContent({ model: m, contents: [{ role: 'user', parts }], config: { temperature: 0.2, responseMimeType: 'application/json' } }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 150_000))]);
        out = json(String(r?.text || '')); model = m; if (out?.notes?.length) break;
      } catch (e: any) { lastErr = String(e?.message || e).slice(0, 160); if (!/429|500|503|overload|unavailable|timeout|not found|404/i.test(lastErr)) break; }
    }
    if (!out?.notes?.length) return res.status(502).json({ ok: false, error: `Could not study that class${lastErr ? `: ${lastErr}` : ''}. For private videos, upload the file or paste the transcript.` });
    const now = Date.now();
    const notes: Note[] = out.notes.slice(0, 40).map((n: any, i: number) => cleanNote({ id: `${now}-c${i}`, title: `${clip(out.classTitle, 50) ? clip(out.classTitle, 50) + ' · ' : ''}${clip(n.title, 70)}`, text: n.text, tags: [...(n.tags || []), 'course'], at: now - i, source: 'course' })).filter(Boolean) as Note[];
    res.json({ ok: true, model, classTitle: clip(out.classTitle, 160), summary: clip(out.summary, 2000), notes, setups: (out.setups || []).slice(0, 10), openQuestions: (out.openQuestions || []).slice(0, 10).map((q: any) => clip(q, 300)) });
  } catch (e: any) { res.status(502).json({ ok: false, error: e?.message || 'Course study failed.' }); }
});

// ── 7. Trade committee: before acting on a setup, a bull analyst, a bear analyst and a risk manager argue from
//      Wahab's rules and the REAL condition values; the chair decides take / wait / skip. Never places a trade. ──
export function committeePrompt(setup: any, price: number | null, notes: Note[], lang: string) {
  return `You are the PrimePipFX trade committee for Wahab's gold (XAUUSD) setups. Three members speak, then the chair decides.
BULL analyst: the strongest honest case FOR taking this setup, using only the facts below and Wahab's rules.
BEAR analyst: the strongest honest case AGAINST it (missing conditions, weak history, poor location, news risk he taught you about).
RISK manager: checks Wahab's risk rules (taught: 1% risk per trade, 1:2 reward:risk unless his notes say otherwise), stop placement and whether the plan fits.
CHAIR: decides "take", "wait" or "skip" with one clear reason. Never invent prices, news or statistics; use only the numbers given. This is education, not financial advice.
Reply in ${lang || 'English'} (keep JSON keys in English). Each member 1-3 sentences, plain text that can be read aloud.
Return ONLY JSON: {"bull": string, "bear": string, "risk": string, "verdict": "take"|"wait"|"skip", "reason": string, "speech": string (the chair's 2-3 sentence summary to say aloud)}

SETUP: ${JSON.stringify({ name: setup?.name, direction: setup?.direction, met: `${setup?.met}/${setup?.total}`, ready: setup?.ready, checks: (setup?.checks || []).map((c: any) => `${c.ok ? 'OK' : 'MISSING'}: ${clip(c.text, 200)}`), plan: setup?.plan, history: setup?.history })}
LIVE PRICE: ${price ?? 'unknown'}

WAHAB'S RULES AND LESSONS:
${notes.slice(0, 20).map((n) => `- ${clip(n.title, 100)}: ${clip(n.text, 400)}`).join('\n') || '(none taught yet)'}`;
}
studioRouter.post('/committee', express.json({ limit: '40kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  if (limited(`committee:${who(req)}`, 6)) return res.status(429).json({ ok: false, error: 'Please wait a few seconds.' });
  const setup = req.body?.setup; if (!setup?.name) return res.status(400).json({ ok: false, error: 'No setup given.' });
  const m = await loadMemory().catch(() => EMPTY);
  const notes = retrieve(m.notes, `${setup.name} risk stop target ${(setup.checks || []).map((c: any) => c.text).join(' ')}`, 12);
  try {
    const { text, model } = await think(committeePrompt(setup, Number.isFinite(+req.body?.price) ? +req.body.price : null, notes.length ? notes : m.notes, clip(req.body?.lang, 40)), 0.4, 45_000, 18_000);
    const j = json(text) || {};
    const verdict = ['take', 'wait', 'skip'].includes(j.verdict) ? j.verdict : 'wait';
    res.json({ ok: true, model, bull: clip(j.bull, 600), bear: clip(j.bear, 600), risk: clip(j.risk, 600), verdict, reason: clip(j.reason, 400), speech: clip(j.speech, 700) });
  } catch (e: any) { res.status(502).json({ ok: false, error: e?.message || 'The committee could not meet.' }); }
});

// ── 8. MT5 Bridge: a small program on Wahab's own Windows PC (next to MT5) polls this server with a private token.
//      It can only: deploy+compile an EA, report the account/positions/history, and place/close orders that the
//      owner confirmed in the app. Real accounts are refused unless the bridge is started with --allow-real. ──
import { createHash, randomBytes } from 'node:crypto';
type Job = { id: string; type: 'deploy_ea' | 'place_order' | 'close_position' | 'get_history'; payload: any; status: 'pending' | 'sent' | 'done' | 'failed'; result?: any; at: number };
const bridge: { lastSeen: number; account: any; positions: any[]; jobs: Job[]; version: string } = { lastSeen: 0, account: null, positions: [], jobs: [], version: '' };
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
let bridgeHash: string | null = null;
async function loadBridgeHash() { if (bridgeHash !== null) return bridgeHash; const l = await privateListGet('agent_bridge').catch(() => null); bridgeHash = (l && l[0]?.hash) || ''; return bridgeHash; }
const bridgeAuth = async (req: Request) => { const t = String(req.headers['x-bridge-token'] || ''); const h = await loadBridgeHash(); return !!t && !!h && sha(t) === h; };
const addJob = (type: Job['type'], payload: any) => { const j: Job = { id: randomBytes(6).toString('hex'), type, payload, status: 'pending', at: Date.now() }; bridge.jobs = [j, ...bridge.jobs].slice(0, 40); return j; };
export const bridgeConnected = () => Date.now() - bridge.lastSeen < 20_000;

studioRouter.post('/bridge/pair', express.json({ limit: '2kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const token = randomBytes(24).toString('hex');
  try { await privateListUpdate('agent_bridge', () => [{ hash: sha(token), at: Date.now() }]); bridgeHash = sha(token); }
  catch { return res.status(503).json({ ok: false, error: 'Secure storage unavailable; try again.' }); }
  const origin = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  res.json({ ok: true, token, script: bridgeScript(origin, token) });
});
studioRouter.get('/bridge/status', async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  res.json({ ok: true, paired: !!(await loadBridgeHash()), connected: bridgeConnected(), lastSeen: bridge.lastSeen || null, version: bridge.version, account: bridge.account, positions: bridge.positions, jobs: bridge.jobs.slice(0, 15).map((j) => ({ id: j.id, type: j.type, status: j.status, at: j.at, result: j.type === 'get_history' && j.result?.trades ? { trades: j.result.trades.length } : j.result, summary: j.type === 'place_order' ? `${j.payload.side} ${j.payload.lots} ${j.payload.symbol}` : j.type === 'deploy_ea' ? j.payload.filename : j.type === 'close_position' ? `ticket ${j.payload.ticket}` : 'history' })) });
});
studioRouter.get('/bridge/job/:id', async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return;
  const j = bridge.jobs.find((x) => x.id === req.params.id); if (!j) return res.status(404).json({ ok: false, error: 'Unknown job.' });
  res.json({ ok: true, job: j });
});
const needBridge = (res: Response) => { if (!bridgeConnected()) { res.status(409).json({ ok: false, error: 'The MT5 Bridge is not connected. Start it on your PC (MT5 Bridge panel).' }); return false; } return true; };
studioRouter.post('/bridge/deploy', express.json({ limit: '300kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return; if (!needBridge(res)) return;
  const filename = String(req.body?.filename || '').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60); const code = String(req.body?.code || '');
  if (!/\.mq5$/.test(filename) || code.length < 50 || code.length > 250_000) return res.status(400).json({ ok: false, error: 'Need a .mq5 file.' });
  res.json({ ok: true, jobId: addJob('deploy_ea', { filename, code }).id });
});
studioRouter.post('/bridge/order', express.json({ limit: '4kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return; if (!needBridge(res)) return;
  const b = req.body || {};
  if (b.confirm !== true) return res.status(400).json({ ok: false, error: 'Orders need an explicit confirmation from you.' });
  const side = b.side === 'sell' ? 'sell' : b.side === 'buy' ? 'buy' : ''; const lots = +b.lots; const symbol = String(b.symbol || '').replace(/[^A-Za-z0-9._#-]/g, '').slice(0, 20);
  if (!side || !symbol || !(lots > 0 && lots <= 100)) return res.status(400).json({ ok: false, error: 'Need symbol, buy/sell and lots (0.01–100).' });
  const sl = +b.sl || 0, tp = +b.tp || 0;
  if (!(sl > 0)) return res.status(400).json({ ok: false, error: 'A stop loss is required.' });
  res.json({ ok: true, jobId: addJob('place_order', { symbol, side, lots, sl, tp, comment: 'PrimeAgent' }).id });
});
studioRouter.post('/bridge/close', express.json({ limit: '2kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return; if (!needBridge(res)) return;
  const ticket = Math.floor(+req.body?.ticket); if (!(ticket > 0) || req.body?.confirm !== true) return res.status(400).json({ ok: false, error: 'Need a ticket and your confirmation.' });
  res.json({ ok: true, jobId: addJob('close_position', { ticket }).id });
});
studioRouter.post('/bridge/history', express.json({ limit: '2kb' }), async (req, res) => {
  if (!deps || !(await deps.requireStaff(req, res))) return; if (!needBridge(res)) return;
  res.json({ ok: true, jobId: addJob('get_history', { days: Math.min(365, Math.max(1, Math.floor(+req.body?.days || 90))) }).id });
});
// ── endpoints used by the bridge program itself ──
studioRouter.post('/bridge/poll', express.json({ limit: '300kb' }), async (req, res) => {
  if (!(await bridgeAuth(req))) return res.status(401).json({ ok: false, error: 'Bad bridge token. Pair again from the MT5 Bridge panel.' });
  bridge.lastSeen = Date.now(); bridge.version = clip(req.body?.version, 20);
  if (req.body?.account && typeof req.body.account === 'object') bridge.account = req.body.account;
  if (Array.isArray(req.body?.positions)) bridge.positions = req.body.positions.slice(0, 100);
  const jobs = bridge.jobs.filter((j) => j.status === 'pending' && Date.now() - j.at < 10 * 60_000).slice(0, 5);
  jobs.forEach((j) => { j.status = 'sent'; });
  res.json({ ok: true, jobs: jobs.map((j) => ({ id: j.id, type: j.type, payload: j.payload })) });
});
studioRouter.post('/bridge/result', express.json({ limit: '2mb' }), async (req, res) => {
  if (!(await bridgeAuth(req))) return res.status(401).json({ ok: false });
  const j = bridge.jobs.find((x) => x.id === String(req.body?.id || '')); if (!j) return res.status(404).json({ ok: false });
  j.status = req.body?.ok ? 'done' : 'failed'; j.result = req.body?.result ?? null;
  res.json({ ok: true });
});

export function bridgeScript(origin: string, token: string) {
  return `# PrimePipFX Prime Agent - MT5 Bridge  (run on the Windows PC where MetaTrader 5 is open)
# Setup once:  pip install MetaTrader5 requests
# Run:         python prime_mt5_bridge.py            (demo accounts only)
#              python prime_mt5_bridge.py --allow-real   (also real accounts - only if you are sure)
# It only does what you confirm in the PrimePipFX app: deploy+compile robots, report your account, place/close confirmed orders.
import sys, os, time, json, subprocess, datetime
import requests
import MetaTrader5 as mt5

SERVER = ${JSON.stringify(origin)}
TOKEN = ${JSON.stringify(token)}
ALLOW_REAL = "--allow-real" in sys.argv
VERSION = "1.0"
H = {"x-bridge-token": TOKEN, "Content-Type": "application/json"}

def log(*a): print(datetime.datetime.now().strftime("%H:%M:%S"), *a, flush=True)

if not mt5.initialize():
    log("Could not connect to MetaTrader 5. Open MT5, log in, enable Algo Trading, then run this again.", mt5.last_error()); sys.exit(1)
ti = mt5.terminal_info(); ai = mt5.account_info()
log("Connected to MT5:", ti.name, "| account", ai.login, ai.server, "| REAL" if ai.trade_mode == mt5.ACCOUNT_TRADE_MODE_REAL else "| demo")

def account():
    a = mt5.account_info()
    return {"login": a.login, "server": a.server, "currency": a.currency, "balance": a.balance, "equity": a.equity, "margin": a.margin, "free_margin": a.margin_free, "leverage": a.leverage, "real": a.trade_mode == mt5.ACCOUNT_TRADE_MODE_REAL} if a else None

def positions():
    out = []
    for p in (mt5.positions_get() or []):
        out.append({"ticket": p.ticket, "symbol": p.symbol, "side": "buy" if p.type == 0 else "sell", "lots": p.volume, "open": p.price_open, "sl": p.sl, "tp": p.tp, "price": p.price_current, "profit": p.profit, "time": int(p.time) * 1000, "comment": p.comment})
    return out

def real_blocked():
    a = mt5.account_info()
    return a is not None and a.trade_mode == mt5.ACCOUNT_TRADE_MODE_REAL and not ALLOW_REAL

def deploy(p):
    folder = os.path.join(mt5.terminal_info().data_path, "MQL5", "Experts", "PrimeAgent"); os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, p["filename"])
    with open(path, "w", encoding="utf-8") as f: f.write(p["code"])
    editor = os.path.join(mt5.terminal_info().path, "metaeditor64.exe")
    if not os.path.exists(editor): return True, {"saved": path, "compiled": False, "note": "MetaEditor not found; open the file in MetaEditor and press Compile."}
    logf = path[:-4] + ".log"
    subprocess.run([editor, "/compile:" + path, "/log:" + logf], timeout=120)
    text = ""
    for enc in ("utf-16", "utf-8", "latin-1"):
        try:
            with open(logf, "r", encoding=enc) as f: text = f.read(); break
        except Exception: pass
    ok = os.path.exists(path[:-4] + ".ex5") and (" 0 error" in text or "0 errors" in text)
    return ok, {"saved": path, "compiled": ok, "log": text[-1500:], "next": "In MT5: Navigator > Expert Advisors > PrimeAgent > drag it onto an XAUUSD chart (demo first)."}

def order(p):
    if real_blocked(): return False, {"error": "Real account: refused. Restart the bridge with --allow-real only if you are sure."}
    sym = p["symbol"]
    if not mt5.symbol_select(sym, True): return False, {"error": "Symbol not found in MT5: " + sym}
    tick = mt5.symbol_info_tick(sym); buy = p["side"] == "buy"
    req = {"action": mt5.TRADE_ACTION_DEAL, "symbol": sym, "volume": float(p["lots"]), "type": mt5.ORDER_TYPE_BUY if buy else mt5.ORDER_TYPE_SELL,
           "price": tick.ask if buy else tick.bid, "sl": float(p["sl"]), "tp": float(p.get("tp") or 0), "deviation": 30, "magic": 770077, "comment": p.get("comment", "PrimeAgent"),
           "type_time": mt5.ORDER_TIME_GTC, "type_filling": mt5.ORDER_FILLING_IOC}
    r = mt5.order_send(req)
    if r is None: return False, {"error": str(mt5.last_error())}
    return r.retcode == mt5.TRADE_RETCODE_DONE, {"retcode": r.retcode, "comment": r.comment, "ticket": r.order, "price": r.price}

def close(p):
    if real_blocked(): return False, {"error": "Real account: refused without --allow-real."}
    pos = mt5.positions_get(ticket=int(p["ticket"]))
    if not pos: return False, {"error": "Position not found"}
    x = pos[0]; tick = mt5.symbol_info_tick(x.symbol); buy = x.type == 1
    r = mt5.order_send({"action": mt5.TRADE_ACTION_DEAL, "symbol": x.symbol, "volume": x.volume, "type": mt5.ORDER_TYPE_BUY if buy else mt5.ORDER_TYPE_SELL, "position": x.ticket,
                        "price": tick.ask if buy else tick.bid, "deviation": 30, "magic": 770077, "comment": "PrimeAgent close", "type_time": mt5.ORDER_TIME_GTC, "type_filling": mt5.ORDER_FILLING_IOC})
    if r is None: return False, {"error": str(mt5.last_error())}
    return r.retcode == mt5.TRADE_RETCODE_DONE, {"retcode": r.retcode, "comment": r.comment}

def history(p):
    end = datetime.datetime.now() + datetime.timedelta(days=1); start = end - datetime.timedelta(days=int(p.get("days", 90)))
    deals = mt5.history_deals_get(start, end) or []
    opens = {}; trades = []
    for d in deals:
        if d.entry == mt5.DEAL_ENTRY_IN: opens[d.position_id] = d
        elif d.entry in (mt5.DEAL_ENTRY_OUT, mt5.DEAL_ENTRY_INOUT) and d.position_id in opens:
            o = opens[d.position_id]
            trades.append({"openTime": int(o.time) * 1000, "closeTime": int(d.time) * 1000, "symbol": o.symbol, "direction": "long" if o.type == 0 else "short", "volume": o.volume,
                           "entry": o.price, "exit": d.price, "profit": round(d.profit + d.commission + d.swap, 2), "sl": 0})
    return True, {"trades": trades, "note": "times are broker server time"}

RUN = {"deploy_ea": deploy, "place_order": order, "close_position": close, "get_history": history}
log("Bridge running. Leave this window open. Ctrl+C to stop.")
while True:
    try:
        r = requests.post(SERVER + "/api/agent/bridge/poll", headers=H, data=json.dumps({"version": VERSION, "account": account(), "positions": positions()}), timeout=20)
        if r.status_code == 401: log("Token rejected - pair again in the app."); time.sleep(30); continue
        for job in r.json().get("jobs", []):
            fn = RUN.get(job["type"])
            try: ok, res = fn(job["payload"]) if fn else (False, {"error": "unknown job"})
            except Exception as e: ok, res = False, {"error": str(e)}
            log(job["type"], "OK" if ok else "FAILED", json.dumps(res)[:300])
            requests.post(SERVER + "/api/agent/bridge/result", headers=H, data=json.dumps({"id": job["id"], "ok": ok, "result": res}), timeout=30)
    except Exception as e:
        log("connection problem:", e)
    time.sleep(2)
`;
}

// ── 9. Close look: a full-resolution capture with a labelled grid (Set-of-Mark prompting) so positions, drawings,
//      handwriting and the cursor are described precisely. Used by the realtime agent's look_closely tool. ──
const VISION_COMPAT = [
  { name: 'groq', key: () => process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', models: ['meta-llama/llama-4-scout-17b-16e-instruct'] },
  { name: 'openrouter', key: () => process.env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions', models: ['qwen/qwen2.5-vl-72b-instruct:free', 'meta-llama/llama-4-scout:free'] },
];
const VISION = ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.8-flash'];
export function visionPrompt(question: string, context: string) {
  return `You are Prime Agent's eyes. This is a full-resolution capture of Wahab's screen${context ? ` (${context})` : ''}.
A labelled grid is drawn on top: columns A-H from left to right, rows 1-6 from top to bottom (cell "C4" = third column, fourth row). Use these cells for every position.
First answer his question directly and precisely: "${question || 'What is on the screen?'}"
Then list, carefully and only what is really visible:
1. Every hand-drawn mark (circle, ellipse, arrow, line, trendline, rectangle/zone, cross, tick, highlight, freehand stroke): its colour, its grid cell(s), its size, and what it encloses or points at.
2. Hand-drawn or typed candles: how many, each one bullish or bearish (by colour or by open/close), the sequence left to right, wicks, and the pattern they form (e.g. engulfing, pin bar, sweep of a low).
3. All text and numbers, transcribed exactly (including handwriting; say "unclear" when you cannot read it).
4. The mouse cursor or a magenta "YOU ARE HERE" crosshair if present: its cell and what it is over.
5. For charts: symbol, timeframe, the price scale near the drawings, and what the drawings mark on the chart.
Never guess: say "not visible" or "unsure" instead of inventing. Plain text, short lines, reply in English unless the question is in another language.`;
}
studioRouter.post('/vision', express.json({ limit: '8mb' }), async (req, res) => {
  if (!deps || !(await deps.requireMember(req, res))) return;
  if (limited(`vision:${who(req)}`, 12)) return res.status(429).json({ ok: false, error: 'Too many close looks this minute.' });
  const img = String(req.body?.image || ''); const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(img);
  if (!m || m[2].length > 7_500_000) return res.status(400).json({ ok: false, error: 'Need a screen image.' });
  const ai = deps.getAi(); if (!ai) return res.status(503).json({ ok: false, error: 'The vision engine is not connected.' });
  const prompt = visionPrompt(clip(req.body?.question, 500), clip(req.body?.context, 200));
  let lastErr = ''; const t0 = Date.now();
  const call = (model: string, fast: boolean) => ai.models.generateContent({ model, contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: m[1], data: m[2] } }] }], config: { temperature: 0.1, maxOutputTokens: 900, ...(fast ? { thinkingConfig: /3\./.test(model) ? { thinkingLevel: 'low' } : { thinkingBudget: 0 } } : {}) } as any });
  const one = async (model: string) => {
    const tryIt = async () => { try { return await call(model, true); } catch (e: any) { if (/think/i.test(String(e?.message))) return call(model, false); throw e; } };
    const r: any = await Promise.race([tryIt(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 22_000))]);
    const text = String(r?.text || '').trim(); if (!text) throw new Error('empty'); console.log(`[vision] ${model} ${Date.now() - t0}ms`); return text;
  };
  // Race two engines at a time: the first good answer wins, so one slow engine never stalls the call.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < VISION.length; i += 2) {
      try { const text = await Promise.any(VISION.slice(i, i + 2).map(one)); return res.json({ ok: true, answer: text.slice(0, 4000) }); }
      catch (e: any) { lastErr = String(e?.errors?.[0]?.message || e?.message || e).slice(0, 120); }
      if (Date.now() - t0 > 40_000) break;
    }
    // Free backup engines (used only when their keys are set).
    for (const c of VISION_COMPAT) {
      if (!c.key()) continue;
      for (const model of c.models) {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20_000);
        try {
          const r = await fetch(c.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.key()}` }, body: JSON.stringify({ model, temperature: 0.1, max_tokens: 900, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: img } }] }] }) });
          const j: any = await r.json().catch(() => ({})); const text = String(j?.choices?.[0]?.message?.content || '').trim();
          if (text) { console.log(`[vision] ${c.name}/${model} ${Date.now() - t0}ms`); return res.json({ ok: true, answer: text.slice(0, 4000) }); }
          lastErr = String(j?.error?.message || r.status).slice(0, 120);
        } catch (e: any) { lastErr = String(e?.message || e).slice(0, 120); } finally { clearTimeout(tm); }
      }
    }
    if (pass === 0 && Date.now() - t0 < 30_000) await new Promise((r) => setTimeout(r, 2_500)); else break;
  }
  res.status(502).json({ ok: false, error: /503|demand|overload|UNAVAILABLE/i.test(lastErr) ? 'The vision engine is very busy right now. Try again in a few seconds.' : `Could not look closely right now (${lastErr || 'busy'}).` });
});
