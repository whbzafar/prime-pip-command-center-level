/**
 * Instant answers for Ask Prime, with no model call: what each terminal category is for, which ones the user can open,
 * and which pairs the live fundamentals favour today. Local answers cost nothing, so they stay instant for any number of users.
 */
import { CATEGORY_SUMMARIES, isCategoryLockedInDemo } from '../data/categorySummaries';

const NAMES: Record<string, string[]> = {
  DASHBOARD: ['dashboard', 'command dashboard', 'equity'], JOURNAL: ['journal', 'trade journal'], SBT_MODELS: ['sbt', 'sbt models', 'models'],
  LOT_SIZE: ['lot size', 'lot calculator', 'position size'], RISK: ['risk management', 'risk'], PRE_TRADE_PLAN: ['pre trade', 'pre-trade', 'trade plan'],
  FUNDAMENTAL_CALENDAR: ['calendar', 'news calendar', 'economic calendar'], FUNDAMENTAL_INDICATORS: ['fundamental', 'fundamentals', 'fundamental indicators'],
  SIGNALS: ['signals', 'premium signals'], PRO_TRADING: ['premium tradingview', 'tradingview', 'pro trading'], BACKTESTING: ['backtesting', 'backtest', 'replay'],
  CHART_ANALYSIS: ['chart analysis', 'unlimited chart', 'unlimited charts'], META5_PREMIUM: ['mt5', 'meta 5', 'metatrader'], COMPOUNDING: ['compounding'],
  PERFORMANCE: ['performance', 'performance report'], DAILY_DEV: ['daily development', 'daily dev'], PSYCHOLOGY: ['psychological', 'psychology center', 'psychological center'],
  CALMING_TOOLS: ['calming', 'tool suite', 'breathing'], MOTIVATION: ['motivation'], RESEARCH: ['academic research', 'research'], FREEHAND_WORKSPACE: ['freehand', 'canvas'],
  PRO_LEARNING: ['pro learning', 'trading learning', 'learning'],
  COMMUNITY: ['contacts', 'student chat', 'live chat', 'chat with classmates', 'friends and groups'],
  BOOK_SESSION: ['book a session', 'course', 'trading course'], WALLET: ['wallet'],
};

const STRIP = /[^a-z0-9؀-ۿ ]+/g;
const norm = (s: string) => s.toLowerCase().replace(STRIP, ' ').replace(/\s+/g, ' ').trim();

/** Categories the user may open (or not), in terminal order. Admin and Prime Agent are never listed for students. */
export function accessMap(user: any) {
  const open: string[] = []; const locked: string[] = [];
  for (const id of Object.keys(CATEGORY_SUMMARIES)) {
    if (['ADMIN','EVOLUTION','PRIME_AGENT'].includes(id) || id === 'BACKTEST_REPLAY' || id === 'SETTINGS') continue;
    (isCategoryLockedInDemo(id, false, user) ? locked : open).push(id);
  }
  return { open, locked };
}

const short = (id: string) => CATEGORY_SUMMARIES[id]?.name.replace(/^\d+[a-z]?\.\s*/i, '') || id;

/** Best category for a free-text mention, or null. Longest phrase wins. */
export function findCategoryMatch(text: string): { id: string; word: string } | null {
  const t = ' ' + norm(text) + ' '; let best: { id: string; word: string } | null = null;
  for (const [id, words] of Object.entries(NAMES)) {
    if (!CATEGORY_SUMMARIES[id]) continue;
    for (const w of [...words, norm(short(id))]) { if (w.length > 2 && t.includes(' ' + w + ' ') && (!best || w.length > best.word.length)) best = { id, word: w }; }
  }
  return best;
}
export const findCategory = (text: string): string | null => findCategoryMatch(text)?.id || null;
/** Everyday words that are also trading concepts: "what is risk" is a lesson, not a question about the Risk category. */
const AMBIGUOUS = new Set(['risk', 'learning', 'chat', 'research', 'models', 'canvas', 'calming', 'course', 'friends', 'community', 'journal', 'performance', 'compounding', 'motivation', 'fundamental', 'fundamentals', 'signals', 'equity', 'replay', 'backtest', 'psychology center']);
const EXPLICIT = /\b(category|categories|section|tab|module|feature|terminal|in the app|in this app|here)\b/;

export function describeCategory(id: string, user: any): string {
  if (['ADMIN','EVOLUTION'].includes(id)) return 'Administration is unavailable through Prime Agent.';
  const c = CATEGORY_SUMMARIES[id]; if (!c) return '';
  const locked = isCategoryLockedInDemo(id, false, user);
  const access = id === 'WALLET' && locked ? 'Coming Soon.' : locked ? 'Locked on your current plan (needs a subscription).' : 'You can open it now.';
  return `**${short(id)}**: ${c.overview}\n\nKey features: ${c.keyFeatures.slice(0, 5).join('; ')}.\n\nAccess: ${access}`;
}

export function listCategories(user: any): string {
  const { open, locked } = accessMap(user);
  const line = (id: string) => `- **${short(id)}**: ${CATEGORY_SUMMARIES[id].shortDesc}`;
  return `You can open ${open.length} categories:\n${open.map(line).join('\n')}${locked.length ? `\n\nLocked on your plan: ${locked.map((id) => (id === 'WALLET' ? short(id) + ' (coming soon)' : short(id))).join(', ')}.` : ''}\n\nAsk me about any of them, or say "open <name>" and I will take you there.`;
}

const LIST_Q = /\b(what|which|list|show|tell)\b.*\b(categor(y|ies)|sections?|features?|modules?|tabs?|can i (use|open|access))\b|\bwhat can i (do|use|access|open)\b|categor(y|ies) (kya|kon|kaun)|kya kya (hai|hain|milta)|terminal (me|mein) kya/;
const WHAT_Q = /\b(what is|what's|whats|explain|tell me about|describe|purpose of|use of|how does|what does)\b|kya hai|kya hota|batao|samjhao|bataiye/;
const ACCESS_Q = /\b(do i have|can i (open|use|access)|is .* (locked|unlocked)|my plan|my access|included in my)\b/;

/** Local, instant answer for questions about the terminal itself; null when the model should answer. */
export function guideAnswer(text: string, user: any): string | null {
  const t = norm(text); if (!t || t.length > 160) return null;
  if (/\b(open|show|go to|take me|kholo|khol do|dikhao)\b/.test(t) && !WHAT_Q.test(t)) return null; // actions go to the tool path
  const m = findCategoryMatch(t);
  if (m && (!AMBIGUOUS.has(m.word) || EXPLICIT.test(t)) && (WHAT_Q.test(t) || ACCESS_Q.test(t) || /\b(for|purpose)\b/.test(t))) return describeCategory(m.id, user);
  if (LIST_Q.test(t)) return listCategories(user);
  return null;
}

const PAIRS_Q = /(which|what|best|top|good|konsi|kaun si|kaunsi|konse).*(pair|pairs|currenc|forex|trade|trades|gold|setup)|(pair|pairs).*(today|aaj|buy|sell|bullish|bearish|look)/;
export const wantsPairIdeas = (text: string) => { const t = norm(text); return t.length < 140 && PAIRS_Q.test(t) && !/\b(open|show|draw|chart)\b/.test(t); };

interface Row { symbol: string; display: string; shortTerm: number | null; longTerm: number | null; confidence: number }
export function formatPairIdeas(d: { warming?: boolean; shortTerm: { bullish: Row[]; bearish: Row[] }; longTerm: { bullish: Row[]; bearish: Row[] } }): string {
  const f = (r: Row, k: 'shortTerm' | 'longTerm') => `${r.display} (${(r[k] as number) > 0 ? '+' : ''}${(r[k] as number).toFixed(1)})`;
  const take = (a: Row[], k: 'shortTerm' | 'longTerm') => a.slice(0, 4).map((r) => f(r, k)).join(', ') || 'none strong enough';
  if (d.warming) return 'The fundamentals engine is still loading its latest prices and positioning, so scores are low-confidence right now. Please ask again in a minute.';
  return `Live fundamentals right now (scores run from -100 to +100):\n\n**Short term (days)**\n- Favoured long: ${take(d.shortTerm.bullish, 'shortTerm')}\n- Favoured short: ${take(d.shortTerm.bearish, 'shortTerm')}\n\n**Long term (weeks to months)**\n- Favoured long: ${take(d.longTerm.bullish, 'longTerm')}\n- Favoured short: ${take(d.longTerm.bearish, 'longTerm')}\n\nA pair is strongest when short and long term agree. This is fundamental bias only, not an entry signal: confirm on the chart, size your risk, and never trade money you cannot afford to lose. Say "open <pair>" for the chart or "outlook for <pair>" for its daily, short and long-term brief.`;
}

export async function pairIdeas(): Promise<string> {
  const r = await fetch('/api/macro/rankings'); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.data) throw new Error('The fundamentals feed is not answering right now.');
  return formatPairIdeas(j.data);
}
