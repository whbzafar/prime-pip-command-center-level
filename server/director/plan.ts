import { PLATFORMS, type PlatformId } from './platforms.js';
import { STYLES, type StyleId, type TransitionType } from './styles.js';

/* The AI Director's edit plan. Timing and structure come from rules (honest, repeatable); the AI only chooses creative details per scene
   (visual, emphasis, transition, reason), and every AI answer is validated against the same rules before it is used. */
export type Role = 'hook' | 'intro' | 'explain' | 'data' | 'proof' | 'conclusion' | 'cta' | 'brand';
export type VisualKind = 'screen' | 'chart' | 'infographic' | 'broll' | 'kinetic-text' | 'brand';
export type Sfx = 'none' | 'hit' | 'pop' | 'whoosh';
export interface Scene {
  id: string; role: Role; start: number; end: number; text: string; words: number;
  visual: { kind: VisualKind; query: string; /** Charts may only show numbers from a real data source, never invented ones. */ dataPolicy: 'real-source-only' | 'none'; license: 'owned' | 'licensed-or-generated' | 'none' };
  motion: { zoomFrom: number; zoomTo: number; panX: number };
  emphasis: string[]; captionChunks: string[];
  transitionOut: { type: TransitionType; ms: number }; sfx: Sfx; refreshAt: number[]; reason: string;
}
export interface Plan {
  version: 1; style: StyleId; platform: PlatformId; lang: 'en' | 'ur' | 'mixed'; rtl: boolean; durationSec: number;
  timing: 'estimated' | 'measured'; source: 'rules' | 'ai+rules'; scenes: Scene[];
  brand: { name: string; outro: boolean; watermark: boolean }; captionY: number; notes: string[];
}

const ROLES: Role[] = ['hook', 'intro', 'explain', 'data', 'proof', 'conclusion', 'cta', 'brand'];
const KINDS: VisualKind[] = ['screen', 'chart', 'infographic', 'broll', 'kinetic-text', 'brand'];
const TRANS_MS: Record<TransitionType, number> = { cut: 0, dissolve: 500, 'fade-black': 600, push: 350, slide: 350, whip: 220, 'zoom-through': 300 };
const SFXS: Sfx[] = ['none', 'hit', 'pop', 'whoosh'];
const STOP = new Set('the a an and or but if then so of to in on at for with by from as is are was were be been being it its this that these those you your we our they their i he she his her not no do does did have has had will would can could should may might just very more most than into over about what when where which who how also there here out up down off too only own same such'.split(' '));
const r2 = (n: number) => Math.round(n * 100) / 100; const r3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export function detectLang(text: string): 'en' | 'ur' | 'mixed' {
  const letters = Array.from(text).filter((c) => /\p{L}/u.test(c)); if (!letters.length) return 'en';
  const ar = letters.filter((c) => /[؀-ۿ]/.test(c)).length / letters.length;
  return ar > 0.5 ? 'ur' : ar > 0.05 ? 'mixed' : 'en';
}
const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);
export const sceneSeconds = (words: number, lang: 'en' | 'ur' | 'mixed') => Math.max(1.2, words / (lang === 'ur' ? 2.3 : lang === 'mixed' ? 2.4 : 2.6) + 0.3);

export function splitSentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?۔؟])\s+/).map((s) => s.trim()).filter(Boolean);
}
/** Splits a long sentence at commas/semicolons (or in the middle) so no scene is longer than the style allows. */
function splitLong(sentence: string, maxWords: number): string[] {
  const w = wordsOf(sentence); if (w.length <= maxWords) return [sentence];
  const parts = sentence.split(/(?<=[,;:،])\s+/).filter(Boolean);
  const out: string[] = []; let cur = '';
  for (const p of parts.length > 1 ? parts : [sentence]) {
    const merged = cur ? `${cur} ${p}` : p;
    if (cur && wordsOf(merged).length > maxWords) { out.push(cur); cur = p; } else cur = merged;
  }
  if (cur) out.push(cur);
  return out.flatMap((s) => { const ws = wordsOf(s); if (ws.length <= maxWords) return [s]; const n = Math.ceil(ws.length / maxWords), size = Math.ceil(ws.length / n); return Array.from({ length: n }, (_, i) => ws.slice(i * size, (i + 1) * size).join(' ')); });
}
export function chunkCaption(text: string, maxWords: number): string[] {
  const out: string[] = []; let cur: string[] = [];
  for (const w of wordsOf(text)) { cur.push(w); if (cur.length >= maxWords || /[,.;:!?،۔؟]$/.test(w)) { out.push(cur.join(' ')); cur = []; } }
  if (cur.length) out.push(cur.join(' ')); return out;
}

const LEX = new Set('fed fomc inflation cpi nfp gdp rates rate gold xauusd dollar risk liquidity breakout support resistance trend profit loss stop entry session volatility yield yields recession bank central'.split(' '));
const clean = (w: string) => w.replace(/^[^\p{L}\p{N}%$]+|[^\p{L}\p{N}%$]+$/gu, '');
function pickEmphasis(text: string): string[] {
  const scored = wordsOf(text).map((raw, i) => { const w = clean(raw); const lw = w.toLowerCase(); let s = 0;
    if (/\d/.test(w)) s += 3; if (/^[A-Z]{3,}$/.test(w)) s += 2; if (LEX.has(lw)) s += 2; if (STOP.has(lw) || w.length < 3) s = 0; return { w, s, i }; }).filter((x) => x.s > 0);
  const seen = new Set<string>();
  return scored.sort((a, b) => b.s - a.s || a.i - b.i).filter((x) => !seen.has(x.w.toLowerCase()) && seen.add(x.w.toLowerCase())).slice(0, 3).sort((a, b) => a.i - b.i).map((x) => x.w);
}
function topicWords(text: string, n = 4): string {
  const f = new Map<string, number>();
  for (const raw of wordsOf(text.toLowerCase())) { const w = clean(raw); if (w.length > 3 && !STOP.has(w) && !/\d/.test(w)) f.set(w, (f.get(w) || 0) + 1 + (LEX.has(w) ? 1 : 0)); }
  return [...f.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map((e) => e[0]).join(' ');
}
function visualFor(role: Role, text: string): { kind: VisualKind; query: string } {
  if (role === 'brand') return { kind: 'brand', query: 'brand outro' };
  const t = text.toLowerCase(); const q = topicWords(text);
  if (role === 'hook') return { kind: 'kinetic-text', query: q };
  if (/\b(dashboard|command center|platform|tool|feature|tab|click|calculator|scanner|app|screen|open|select)\b/.test(t)) return { kind: 'screen', query: q || 'app screen' };
  if (/\b(step|steps|first|second|third|rules?|ways|reasons|types|stages|checklist|compare|versus|vs)\b/.test(t)) return { kind: 'infographic', query: q };
  if (/\b(price|rates?|yields?|inflation|cpi|gdp|index|dxy|dollar|gold|xauusd|chart|trend|support|resistance|percent|growth)\b|%|\d/.test(t)) return { kind: 'chart', query: q };
  if (/\b(bank|fed|federal|news|markets?|traders?|economy|government|announcement|investors?|office|city)\b/.test(t)) return { kind: 'broll', query: q };
  return { kind: 'kinetic-text', query: q };
}
const policyFor = (k: VisualKind): Scene['visual'] => ({ kind: k, query: '', dataPolicy: k === 'chart' ? 'real-source-only' : 'none', license: k === 'broll' ? 'licensed-or-generated' : k === 'screen' || k === 'brand' ? 'owned' : 'none' });

function motionFor(role: Role, idx: number, zmax: number): Scene['motion'] {
  const d = zmax - 1; const dir = idx % 2 ? -1 : 1; let from = 1, to = 1;
  if (role === 'hook') to = 1 + d * 0.8; else if (role === 'intro') to = 1 + d * 0.5; else if (role === 'explain') { from = 1 + (dir > 0 ? d * 0.2 : d * 0.6); to = 1 + (dir > 0 ? d * 0.6 : d * 0.2); }
  else if (role === 'data' || role === 'proof') to = 1 + d * 0.3; else if (role === 'conclusion') { from = 1 + d * 0.6; to = 1; } else if (role === 'cta') to = 1 + d * 0.4;
  return { zoomFrom: r3(from), zoomTo: r3(to), panX: role === 'data' || role === 'brand' ? 0 : r3(0.02 * dir) };
}
const share = (a: string, b: string) => { const A = new Set(wordsOf(a)), B = wordsOf(b); return B.filter((w) => A.has(w)).length; };

/** Chooses which scene boundaries get a real transition (the rest stay plain cuts), most meaningful boundaries first, within the style's budget. */
function assignTransitions(scenes: Scene[], style: StyleId): void {
  const S = STYLES[style]; const n = scenes.length - 1; if (n < 1) return;
  const score = (a: Scene, b: Scene) => b.role === 'brand' ? 3 : b.role === 'conclusion' || b.role === 'cta' ? 3 : a.role === 'hook' ? 3 : (a.role === 'data') !== (b.role === 'data') ? 2 : a.role !== b.role ? 1 : 0.5;
  const order = scenes.slice(0, n).map((s, i) => ({ i, sc: score(s, scenes[i + 1]) })).sort((x, y) => y.sc - x.sc || x.i - y.i);
  const keep = new Set(order.slice(0, Math.floor(n * S.transitionBudget)).map((o) => o.i)); let k = 0;
  scenes.forEach((s, i) => {
    if (i < n && keep.has(i)) { const type = scenes[i + 1].role === 'brand' && S.transitions.includes('fade-black') ? 'fade-black' : S.transitions[k++ % S.transitions.length]; s.transitionOut = { type, ms: TRANS_MS[type] }; }
    else s.transitionOut = { type: 'cut', ms: 0 };
  });
}
function assignSfx(scenes: Scene[], style: StyleId): void {
  const lvl = STYLES[style].sfxLevel;
  scenes.forEach((s, i) => {
    s.sfx = 'none'; if (!lvl) return;
    const prev = scenes[i - 1]?.transitionOut.type;
    if (s.role === 'hook') s.sfx = 'hit'; else if (prev === 'whip' || prev === 'zoom-through' || (lvl === 2 && prev === 'push')) s.sfx = 'whoosh'; else if (lvl === 2 && s.role === 'data' && s.emphasis.length) s.sfx = 'pop';
  });
}
function retime(scenes: Scene[], style: StyleId): void {
  let t = 0; const S = STYLES[style];
  for (const s of scenes) {
    const dur = s.end - s.start; s.start = r2(t); s.end = r2(t + dur); t = s.end;
    s.refreshAt = []; for (let x = S.maxHold; x < dur - 0.8; x += S.maxHold) s.refreshAt.push(r2(x));
  }
}

export interface PlanOpts { style: StyleId; platform: PlatformId; brandName?: string }
/** Rule-based plan: scene splits and timing come from the narration itself (words per second), never from a fixed template. */
export function directPlan(script: string, opts: PlanOpts): Plan {
  const S = STYLES[opts.style], P = PLATFORMS[opts.platform], lang = detectLang(script);
  const wps = lang === 'ur' ? 2.3 : lang === 'mixed' ? 2.4 : 2.6, maxWords = Math.max(6, Math.floor(S.sceneSec[1] * wps)), minWords = Math.max(3, Math.floor(S.sceneSec[0] * wps * 0.7));
  const units = splitSentences(script).flatMap((s) => splitLong(s, maxWords));
  const texts: string[] = [];
  for (const u of units) { const last = texts.length - 1; if (last >= 0 && (wordsOf(texts[last]).length < minWords) && wordsOf(`${texts[last]} ${u}`).length <= maxWords) texts[last] = `${texts[last]} ${u}`; else texts.push(u); }
  if (texts.length > 1 && wordsOf(texts[texts.length - 1]).length < Math.max(3, minWords / 2) && wordsOf(`${texts[texts.length - 2]} ${texts[texts.length - 1]}`).length <= maxWords + 4) texts.splice(-2, 2, `${texts[texts.length - 2]} ${texts[texts.length - 1]}`);
  const n = texts.length; const scenes: Scene[] = []; let prev: Scene | null = null;
  texts.forEach((text, i) => {
    const lt = text.toLowerCase();
    const role: Role = i === 0 ? 'hook' : i === n - 1 ? (/\b(follow|visit|join|subscribe|link|comment|share|enrol|enroll|learn more|sign up|click)\b/.test(lt) ? 'cta' : 'conclusion')
      : i === 1 && n >= 5 ? 'intro' : /\d|%|\b(price|rates?|yields?|inflation|chart|index)\b/.test(lt) ? 'data' : /\b(because|according|report|study|history|example|proof|shows?)\b/.test(lt) ? 'proof' : 'explain';
    const v = visualFor(role, text); const words = wordsOf(text).length; const dur = sceneSeconds(words, lang);
    let visual: Scene['visual'] = { ...policyFor(v.kind), query: v.query }; let reason = '';
    if (prev && prev.visual.kind === visual.kind && (visual.kind === 'chart' || visual.kind === 'broll') && share(prev.visual.query, visual.query) >= 2) { visual = { ...policyFor('kinetic-text'), query: v.query }; reason = 'Switched to typography to avoid repeating the same visual.'; }
    const sc: Scene = { id: `s${i + 1}`, role, start: 0, end: dur, text, words, visual, motion: motionFor(role, i, S.zoomMax), emphasis: pickEmphasis(text), captionChunks: chunkCaption(text, P.maxCaptionWords), transitionOut: { type: 'cut', ms: 0 }, sfx: 'none', refreshAt: [], reason: reason || ROLE_REASON[role] };
    scenes.push(sc); prev = sc;
  });
  scenes.push({ id: `s${n + 1}`, role: 'brand', start: 0, end: 2.5, text: '', words: 0, visual: { ...policyFor('brand'), query: 'brand outro' }, motion: motionFor('brand', n, S.zoomMax), emphasis: [], captionChunks: [], transitionOut: { type: 'cut', ms: 0 }, sfx: 'none', refreshAt: [], reason: ROLE_REASON.brand });
  assignTransitions(scenes, opts.style); retime(scenes, opts.style); assignSfx(scenes, opts.style);
  return { version: 1, style: opts.style, platform: opts.platform, lang, rtl: lang === 'ur', durationSec: scenes[scenes.length - 1].end, timing: 'estimated', source: 'rules', scenes,
    brand: { name: opts.brandName || 'PrimePipFx', outro: true, watermark: true }, captionY: P.captionY, notes: ['Scene lengths are estimated from word count. Call retimeFromNarration() with the real voiceover durations before rendering.'] };
}
const ROLE_REASON: Record<Role, string> = { hook: 'Opens with the strongest line to hold attention in the first seconds.', intro: 'Sets context before the detail.', explain: 'Carries one idea per scene.', data: 'Shows the figure being discussed (real data only).', proof: 'Backs the claim with a reason or example.', conclusion: 'Closes the idea.', cta: 'Tells the viewer the next step.', brand: 'Brand identity and sign-off.' };

/** Replaces estimated scene lengths with the real narration length of each scene once the voiceover exists. */
export function retimeFromNarration(plan: Plan, seconds: number[]): Plan {
  const p: Plan = JSON.parse(JSON.stringify(plan)); const narrated = p.scenes.filter((s) => s.role !== 'brand');
  narrated.forEach((s, i) => { const d = seconds[i]; if (Number.isFinite(d) && d > 0.3) s.end = s.start + clamp(d + 0.15, 1, 20); });
  retimeKeepingDurations(p); p.timing = 'measured'; p.notes = p.notes.filter((n) => !n.startsWith('Scene lengths are estimated')); return validatePlan(p).plan;
}
function retimeKeepingDurations(p: Plan) { retime(p.scenes, p.style); p.durationSec = p.scenes[p.scenes.length - 1]?.end ?? 0; }

/** Makes any plan (rules, AI, or hand-edited) safe: contiguous times, allowed values only, transition budget, no invented numbers. */
export function validatePlan(input: Plan): { plan: Plan; fixes: string[] } {
  const p: Plan = JSON.parse(JSON.stringify(input)); const fixes: string[] = []; const S = STYLES[p.style]; const P = PLATFORMS[p.platform];
  const script = p.scenes.map((s) => s.text).join(' ').toLowerCase(); const scriptNums = new Set(script.match(/\d+(?:[.,]\d+)?/g) || []);
  p.scenes.forEach((s, i) => {
    s.id = s.id || `s${i + 1}`; if (!ROLES.includes(s.role)) { s.role = 'explain'; fixes.push(`${s.id}: unknown role reset`); }
    const lo = s.role === 'brand' ? 1.5 : 1, hi = s.role === 'brand' ? 6 : 15; const d = clamp((Number(s.end) - Number(s.start)) || 2, lo, hi); s.end = s.start + d;
    if (!KINDS.includes(s.visual?.kind)) { s.visual = { ...policyFor('kinetic-text'), query: '' }; fixes.push(`${s.id}: unknown visual reset`); }
    const pol = policyFor(s.visual.kind); s.visual = { ...pol, query: String(s.visual.query || '').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) };
    const bad = (s.visual.query.match(/\d+(?:[.,]\d+)?/g) || []).filter((x) => !scriptNums.has(x)); if (bad.length) { s.visual.query = s.visual.query.replace(/\d+(?:[.,]\d+)?/g, (x) => (scriptNums.has(x) ? x : '')).replace(/\s+/g, ' ').trim(); fixes.push(`${s.id}: removed numbers that are not in the script`); }
    const z = (x: number) => r3(clamp(Number(x) || 1, 1, S.zoomMax)); s.motion = { zoomFrom: z(s.motion?.zoomFrom), zoomTo: z(s.motion?.zoomTo), panX: r3(clamp(Number(s.motion?.panX) || 0, -0.05, 0.05)) };
    const txt = s.text.toLowerCase(); s.emphasis = (s.emphasis || []).filter((w) => typeof w === 'string' && w && txt.includes(w.toLowerCase())).slice(0, 3);
    s.captionChunks = s.text ? chunkCaption(s.text, P.maxCaptionWords) : []; s.words = wordsOf(s.text).length;
    if (!SFXS.includes(s.sfx)) s.sfx = 'none'; s.reason = String(s.reason || '').slice(0, 160);
    const t = s.transitionOut?.type; s.transitionOut = TRANS_MS[t as TransitionType] === undefined || i === p.scenes.length - 1 ? { type: 'cut', ms: 0 } : { type: t, ms: TRANS_MS[t] };
  });
  const bounds = p.scenes.slice(0, -1).map((s, i) => ({ i, t: s.transitionOut.type })).filter((x) => x.t !== 'cut'); const cap = Math.max(0, Math.floor((p.scenes.length - 1) * S.transitionBudget));
  if (bounds.length > cap) { bounds.slice(cap).forEach((b) => { p.scenes[b.i].transitionOut = { type: 'cut', ms: 0 }; }); fixes.push(`Too many transitions for ${S.name}: kept ${cap}, the rest are plain cuts`); }
  retime(p.scenes, p.style); p.durationSec = p.scenes[p.scenes.length - 1]?.end ?? 0; p.rtl = p.lang === 'ur' || p.rtl; p.captionY = clamp(Number(p.captionY) || P.captionY, 0.3, 0.95);
  return { plan: p, fixes };
}

/** Merges the AI's creative choices into a rule plan. Anything the AI sends that is not an allowed value is ignored. */
export function applyAi(plan: Plan, ai: any): Plan {
  const p: Plan = JSON.parse(JSON.stringify(plan)); const list = Array.isArray(ai?.scenes) ? ai.scenes : [];
  p.scenes.forEach((s, i) => {
    const a = list.find((x: any) => Number(x?.i) === i + 1) || list[i]; if (!a || s.role === 'brand') return;
    if (s.role !== 'hook' && KINDS.includes(a.kind) && a.kind !== 'brand') { s.visual = { ...policyFor(a.kind), query: s.visual.query }; }
    if (typeof a.query === 'string' && a.query.trim()) s.visual.query = a.query;
    if (Array.isArray(a.emphasis)) s.emphasis = a.emphasis.filter((w: any) => typeof w === 'string');
    if (typeof a.transition === 'string' && TRANS_MS[a.transition as TransitionType] !== undefined && STYLES[p.style].transitions.concat('cut').includes(a.transition)) s.transitionOut = { type: a.transition, ms: TRANS_MS[a.transition as TransitionType] };
    if (typeof a.reason === 'string' && a.reason.trim()) s.reason = a.reason.trim();
  });
  p.source = 'ai+rules'; return validatePlan(p).plan;
}
export function directorPrompt(plan: Plan, platformName: string): string {
  const S = STYLES[plan.style];
  const rows = plan.scenes.filter((s) => s.role !== 'brand').map((s, i) => `${i + 1}. [${s.role}] "${s.text}"`).join('\n');
  return `You are a film editor planning a short video for ${platformName}. Style: ${S.name} (${S.blurb}). Language of the script: ${plan.lang}.
For each numbered scene choose the visual that best matches THAT sentence, the words to emphasise, and whether a transition into the next scene is worth it.
Rules: never invent numbers, prices, statistics or quotes. Visuals must be directly relevant to the sentence, never filler. Prefer plain cuts; use at most ${Math.floor((plan.scenes.length - 1) * S.transitionBudget)} non-cut transitions in total.
Allowed kind: screen (app screen recording), chart (only when real data will be supplied), infographic, broll (licensed or generated only), kinetic-text. Allowed transition: cut, ${S.transitions.join(', ')}.
Scenes:
${rows}
Reply with JSON only: {"scenes":[{"i":1,"kind":"...","query":"2-4 plain words","emphasis":["word"],"transition":"cut","reason":"one short sentence"}]}`;
}
