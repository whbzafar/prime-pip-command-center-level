import crypto from 'crypto';
import type { Kv } from './persist.js';
import type { ModelRouter } from './modelRouter.js';
import type { KnowledgeBase } from './knowledge.js';
import { SkillLibrary, type Skill } from './skillLibrary.js';
import { SkillVault, userScope } from './skillVault.js';
import { untrusted } from './guard.js';
import { validateRule, type Rule } from '../rule.js';
import { scanRule } from '../scan.js';
import type { Bar } from '../backtest.js';
import type { Genome } from './genome.js';

/* ───────────── consent, masking, ambiguity (pure) ───────────── */
export interface Consent { acknowledged: boolean; screen: boolean; mic: boolean; storeRecording: boolean; maskSensitive: boolean; retentionDays: number; acceptedAt: number }
export interface TEvent { t: number; kind: 'speech' | 'keyframe' | 'note' | 'action'; text?: string; frame?: { w: number; h: number; score: number; bbox?: { x: number; y: number; w: number; h: number } | null; jpegB64?: string; description?: string } }

const SENSITIVE: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b(?:\d[ -]?){13,19}\b/g, '[number]'],
  [/\b(?:sk|pk|api|key|token|secret)[-_][A-Za-z0-9_-]{12,}\b/gi, '[secret]'],
  [/\b(password|passcode|pin)\s*(is|:|=)?\s*\S+/gi, '$1 [hidden]'],
  [/\b[A-Za-z0-9+/_-]{32,}\b/g, '[secret]'],
];
export function maskSensitive(text: string): string { return SENSITIVE.reduce((t, [re, to]) => t.replace(re, to), String(text ?? '')); }

const VAGUE = /\b(strong|strongly|big|large|small|tiny|huge|decent|good|clean|clear|significant|fast|quick|quickly|recent|recently|near|close to|around|roughly|some|a few|several|many|enough|usually|sometimes|maybe|a bit|too much)\b/i;
const HAS_NUM = /\d/;
export function detectAmbiguity(text: string): string[] {
  const out: string[] = []; const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 8);
  for (const s of sentences) {
    const m = VAGUE.exec(s);
    if (m && /\b(candle|bar|move|pips?|points?|stop|target|entry|sweep|break|retrace|volume|trend|zone|wick|body|level)\b/i.test(s) && !HAS_NUM.test(s)) out.push(`You said "${m[0]}" (in "${s.slice(0, 90)}"). What exact measure or number should I use?`);
  }
  if (/\bstop\b/i.test(text) && !/\bstop[^.]{0,40}\d/i.test(text)) out.push('Where exactly does the stop go (a number of pips/points, ATR multiple, or a structure level)?');
  if (/\b(target|take profit|tp)\b/i.test(text) && !/\b(target|take profit|tp)[^.]{0,40}\d/i.test(text)) out.push('What is the target (a fixed number of pips/points, or a multiple of risk like 2R)?');
  if (!/\b(\d+\s?(m|min|minutes?|h|hours?|d|days?)\b|[MHD]\d{1,2}\b|daily|weekly|hourly)/i.test(text) && text.length > 80) out.push('Which timeframe(s) does this apply to?');
  return [...new Set(out)].slice(0, 6);
}
/** Same quantity stated with different numbers (e.g. stop 10 then stop 15) is a contradiction to resolve, not to average. */
export function detectContradictions(text: string): string[] {
  const seen = new Map<string, Set<string>>(); const re = /\b(stop(?: loss)?|target|risk|rsi|ema|lookback|swing|atr)\b[^\d\n.]{0,25}(\d+(?:\.\d+)?)/gi; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) { const k = m[1].toLowerCase(); (seen.get(k) || seen.set(k, new Set()).get(k)!).add(m[2]); }
  return [...seen.entries()].filter(([, v]) => v.size > 1).map(([k, v]) => `You gave different values for "${k}": ${[...v].join(' and ')}. Which one is right (or when does each apply)?`);
}

/* ───────────── timeline alignment (pure) ───────────── */
export interface Moment { startMs: number; endMs: number; speech: string[]; frameIndex?: number; visual?: string }
/** Attaches each spoken segment to the nearest keyframe within the window, so explanations stay tied to what was on screen. */
export function alignMoments(events: TEvent[], windowMs = 6000): Moment[] {
  const frames = events.map((e, i) => ({ e, i })).filter((x) => x.e.kind === 'keyframe');
  const moments = new Map<number, Moment>(); const loose: Moment[] = [];
  for (const { e, i } of frames) moments.set(i, { startMs: e.t, endMs: e.t, speech: [], frameIndex: i, visual: e.frame?.description });
  for (const e of events) {
    if (e.kind !== 'speech' && e.kind !== 'note') continue; const txt = String(e.text || '').trim(); if (!txt) continue;
    let best: { d: number; i: number } | null = null;
    for (const f of frames) { const d = Math.abs(f.e.t - e.t); if (d <= windowMs && (!best || d < best.d)) best = { d, i: f.i }; }
    if (best) { const m = moments.get(best.i)!; m.speech.push(txt); m.startMs = Math.min(m.startMs, e.t); m.endMs = Math.max(m.endMs, e.t); }
    else loose.push({ startMs: e.t, endMs: e.t, speech: [txt] });
  }
  return [...moments.values(), ...loose].sort((a, b) => a.startMs - b.startMs);
}

/* ───────────── service ───────────── */
export interface Candidates { concepts: Array<{ title: string; text: string; momentIdx: number[] }>; rules: Array<{ rule: Rule; evidence: string }>; steps: string[]; questions: string[]; usedModel: boolean }
export interface Session { id: string; userId: string; title: string; consent: Consent; startedAt: number; endedAt?: number; status: 'active' | 'ended' | 'deleted'; events: TEvent[]; extraction?: Candidates }
export interface LabeledExample { time: number; expected: boolean; note?: string }

const CATALOGUE = 'Condition types (JSON, all params are numbers): price_above_ema{period}, price_below_ema{period}, ema_cross_up|ema_cross_down{fast,slow}, rsi_below|rsi_above{period,level}, breakout_high|breakout_low{lookback}, atr_above_avg{period,mult}, hours_utc{from,to}, liquidity_sweep_low|liquidity_sweep_high{swing,lookback}, bos_up|bos_down|choch_up|choch_down{swing}, fvg_retest_bull|fvg_retest_bear{maxAge}, ob_retest_bull|ob_retest_bear{swing,maxAge}, macd_cross_up|macd_cross_down{fast,slow,signal}, bb_below_lower|bb_above_upper{period,mult}, adx_above{period,level}, stoch_below|stoch_above{period,level}, engulfing_bull|engulfing_bear{}, pinbar_bull|pinbar_bear{ratio}. Rule = {name,direction:"long"|"short",entry:[conditions],stop:{atrPeriod,atrMult},targetR,maxBars}. Use ONLY these types. If the teacher did not give a number, omit the rule and ask in questions.';
const MAX_EVENTS = 6000, MAX_JPEG = 220_000, MAX_RAM_FRAMES = 30;

export class TeachingService {
  private ram = new Map<string, Map<number, string>>(); // transient keyframes (never persisted unless the teacher consented to recording)
  constructor(private kv: Kv, private kb: KnowledgeBase, private vault: SkillVault, private router?: ModelRouter) {}
  private key(id: string) { return `teach/${id}`; }
  private async load(id: string, userId: string): Promise<Session> { const s = await this.kv.get<Session>(this.key(id)); if (!s || s.userId !== userId || s.status === 'deleted') throw new Error('Session not found'); return s; }

  async start(userId: string, title: string, c: Partial<Consent>): Promise<Session> {
    if (c.acknowledged !== true) throw new Error('Explicit consent is required before any capture.');
    if (!c.screen && !c.mic) throw new Error('Choose at least one input (screen or microphone).');
    const consent: Consent = { acknowledged: true, screen: !!c.screen, mic: !!c.mic, storeRecording: !!c.storeRecording, maskSensitive: c.maskSensitive !== false, retentionDays: Math.min(90, Math.max(1, Number(c.retentionDays) || 7)), acceptedAt: Date.now() };
    const s: Session = { id: crypto.randomUUID(), userId, title: String(title || 'Lesson').slice(0, 80), consent, startedAt: Date.now(), status: 'active', events: [] };
    await this.kv.set(this.key(s.id), s); return s;
  }
  async addEvents(id: string, userId: string, evs: TEvent[]): Promise<{ accepted: number; rejected: number }> {
    const s = await this.load(id, userId); const ended = s.status !== 'active'; // after the lesson only typed answers to clarification questions are accepted
    let ok = 0, bad = 0;
    for (const e of evs.slice(0, 200)) {
      if (ended && e.kind !== 'note') { bad++; continue; }
      if (s.events.length >= MAX_EVENTS) { bad++; continue; }
      const t = Number(e.t); if (!Number.isFinite(t) || t < 0) { bad++; continue; }
      if (e.kind === 'speech' || e.kind === 'note') {
        if (e.kind === 'speech' && !s.consent.mic) { bad++; continue; }
        let text = String(e.text || '').slice(0, 2000); if (!text.trim()) { bad++; continue; } if (s.consent.maskSensitive) text = maskSensitive(text);
        s.events.push({ t, kind: e.kind, text }); ok++;
      } else if (e.kind === 'keyframe') {
        if (!s.consent.screen || !e.frame) { bad++; continue; }
        const jpeg = typeof e.frame.jpegB64 === 'string' && e.frame.jpegB64.length <= MAX_JPEG ? e.frame.jpegB64 : undefined;
        const idx = s.events.length; s.events.push({ t, kind: 'keyframe', frame: { w: Math.min(4000, +e.frame.w || 0), h: Math.min(4000, +e.frame.h || 0), score: Math.min(1, Math.max(0, +e.frame.score || 0)), bbox: e.frame.bbox || null, ...(s.consent.storeRecording && jpeg ? { jpegB64: jpeg } : {}) } });
        if (jpeg && !s.consent.storeRecording) { const m = this.ram.get(id) || this.ram.set(id, new Map()).get(id)!; if (m.size < MAX_RAM_FRAMES) m.set(idx, jpeg); }
        ok++;
      } else if (e.kind === 'action') { s.events.push({ t, kind: 'action', text: maskSensitive(String(e.text || '')).slice(0, 300) }); ok++; } else bad++;
    }
    await this.kv.set(this.key(id), s); return { accepted: ok, rejected: bad };
  }

  /** Ends the session and extracts candidate knowledge. Clarification questions come back with the candidates. */
  async end(id: string, userId: string): Promise<Candidates> {
    const s = await this.load(id, userId); if (s.status === 'active') { s.status = 'ended'; s.endedAt = Date.now(); }
    // describe the most informative transient frames with a vision model (if one is available), then drop the pixels
    const frames = this.ram.get(id);
    if (frames && this.router) {
      const picks = [...frames.entries()].sort((a, b) => (s.events[b[0]].frame?.score || 0) - (s.events[a[0]].frame?.score || 0)).slice(0, 8);
      for (const [i, jpeg] of picks) {
        try { const r = await this.router.route({ difficulty: 'easy', images: [jpeg], system: 'Describe only what is visible on this trading/chart screen: instrument, timeframe, drawn levels, indicators, candle pattern, labels. 2 sentences. Do not guess hidden information.', prompt: 'What is on this screen?' }); s.events[i].frame!.description = r.text.slice(0, 400); } catch { /* describe is best-effort */ }
      }
    }
    this.ram.delete(id);
    const out = await this.extract(s); s.extraction = out; await this.kv.set(this.key(id), s); return out;
  }
  private async extract(s: Session): Promise<Candidates> {
    const moments = alignMoments(s.events); const speech = moments.flatMap((m) => m.speech).join('\n');
    const questions = [...detectAmbiguity(speech), ...detectContradictions(speech)];
    const out: Candidates = { concepts: [], rules: [], steps: [], questions, usedModel: false };
    if (!speech.trim()) { out.questions.unshift('I did not receive any spoken explanation. Please explain what you are doing as you do it.'); return out; }
    if (this.router) {
      const body = moments.slice(0, 60).map((m, i) => `#${i} [${Math.round(m.startMs / 1000)}s] screen: ${m.visual || '(not described)'} | said: ${m.speech.join(' ').slice(0, 400)}`).join('\n');
      try {
        const r = await this.router.route({ difficulty: 'hard', schema: { type: 'object', required: ['concepts'], properties: { concepts: { type: 'array', maxItems: 12, items: { type: 'object', required: ['title', 'text'], properties: { title: { type: 'string', maxLength: 100 }, text: { type: 'string', maxLength: 600 }, moments: { type: 'array', items: { type: 'number' } } } } }, rules: { type: 'array', maxItems: 4, items: { type: 'object' } }, steps: { type: 'array', maxItems: 20, items: { type: 'string' } }, questions: { type: 'array', maxItems: 6, items: { type: 'string' } } } },
          system: `You extract what a teacher taught. Use ONLY what the teacher said or showed. Never add outside knowledge. ${CATALOGUE} Output JSON {"concepts":[{"title","text","moments":[#]}],"rules":[rule objects],"steps":[ordered procedure steps],"questions":[things that are unclear or contradictory]}.`,
          prompt: untrusted(body, `teaching-session:${s.id}`) });
        const j: any = r.json; out.usedModel = true;
        out.concepts = (j.concepts || []).map((c: any) => ({ title: String(c.title).slice(0, 100), text: String(c.text).slice(0, 600), momentIdx: Array.isArray(c.moments) ? c.moments.filter((n: any) => Number.isInteger(n)) : [] }));
        out.steps = (j.steps || []).map(String).slice(0, 20);
        for (const raw of j.rules || []) { const v = validateRule(raw); if ('rule' in v) out.rules.push({ rule: safeName(v.rule), evidence: speech.slice(0, 240) }); else v.questions.forEach((q) => out.questions.push(q.ask)); }
        (j.questions || []).forEach((q: any) => out.questions.push(String(q).slice(0, 300)));
      } catch { /* fall back below */ }
    }
    if (!out.usedModel) { // deterministic fallback: keep teacher's own sentences that state conditions
      const sents = speech.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 15);
      out.concepts = sents.filter((x) => /\b(if|when|always|never|must|only|after|before|then)\b/i.test(x)).slice(0, 12).map((x, i) => ({ title: `Teacher statement ${i + 1}`, text: x.slice(0, 600), momentIdx: [] }));
      out.questions.push('No AI model was available, so I only kept your own sentences. I could not build a testable rule automatically.');
    }
    out.questions = [...new Set(out.questions)].slice(0, 10); return out;
  }

  /** Stores the teacher-confirmed concepts as semantic knowledge with provenance back to this session. */
  async saveConcepts(id: string, userId: string, indexes?: number[]) {
    const s = await this.load(id, userId); const ex = s.extraction; if (!ex) throw new Error('Nothing extracted yet.');
    const moments = alignMoments(s.events); let n = 0;
    for (const [i, c] of ex.concepts.entries()) {
      if (indexes && !indexes.includes(i)) continue;
      const at = moments[c.momentIdx[0]]?.startMs;
      await this.kb.put({ userId, layer: 'semantic', key: c.title, text: c.text, confidence: 'stated', tags: ['taught'], provenance: { source: `teaching:${s.id}${at !== undefined ? `@${Math.round(at / 1000)}s` : ''}`, quote: c.text.slice(0, 160), by: userId, at: Date.now() } }); n++;
    }
    if (ex.steps.length) await this.kb.put({ userId, layer: 'procedural', key: `procedure: ${s.title}`, text: ex.steps.map((x, i) => `${i + 1}. ${x}`).join('\n'), confidence: 'stated', tags: ['taught', 'steps'], provenance: { source: `teaching:${s.id}`, by: userId, at: Date.now() } });
    return { saved: n, procedureSaved: ex.steps.length > 0 };
  }

  /**
   * Practical assessment on UNSEEN real examples labelled by the teacher ("this candle is a valid setup, that one is not").
   * Each example only sees candles up to its own bar. The skill is validated only if every held-out example agrees.
   */
  async assess(id: string, userId: string, ruleIndex: number, candles: Bar[], examples: LabeledExample[], opts: { scope?: 'user' | 'global' } = {}) {
    const s = await this.load(id, userId); const cand = s.extraction?.rules[ruleIndex]; if (!cand) throw new Error('Unknown rule candidate.');
    if (candles.length < 120) throw new Error('Provide at least 120 candles of history.');
    const pos = examples.filter((e) => e.expected).length, neg = examples.length - pos;
    if (examples.length < 6 || pos < 2 || neg < 2) throw new Error('Label at least 6 examples: 2+ valid setups and 2+ non-setups.');
    const rows = examples.map((e) => ({ e, i: candles.findIndex((b) => b.timestamp === e.time) })).map((r) => ({ ...r, i: r.i >= 0 ? r.i : -1 }));
    const missing = rows.filter((r) => r.i < 40); if (missing.length) throw new Error(`${missing.length} example time(s) are not candle open times in the data (or too early).`);
    // stratified split: every 3rd example of each class is held out; the rest are "practice"
    const heldFlag = new Map<LabeledExample, boolean>(); [true, false].forEach((cls) => rows.filter((r) => r.e.expected === cls).forEach((r, k, arr) => heldFlag.set(r.e, arr.length >= 3 ? k % 3 === 2 : k === arr.length - 1)));
    const genome: Genome = { id: 'rule-signal', version: 1, goal: `Detect "${cand.rule.name}" on the last closed candle`, output: 's', provenance: `teaching:${s.id}`, permissions: [], nodes: [{ id: 's', op: 'ruleSignal', args: { rule: cand.rule, bars: '$in.bars', index: '$in.index' } }] };
    const tests = rows.map((r) => ({ input: { bars: candles.slice(Math.max(0, r.i - 250), r.i + 1), index: Math.min(250, r.i) }, expected: r.e.expected, heldOut: heldFlag.get(r.e) || false, note: r.e.note }));
    const sk: Omit<Skill, 'state' | 'version' | 'history' | 'lastEvaluation'> = { id: `rule-${slug(cand.rule.name)}-${crypto.randomBytes(3).toString('hex')}`, name: cand.rule.name, domain: 'trading-rule', description: `Detects the taught setup "${cand.rule.name}" (${cand.rule.direction}) on a closed candle`, objectives: [`Match the teacher on ${examples.length} labelled examples`], inputs: { bars: 'bars', index: 'number' }, outputs: 'boolean', preconditions: ['bars must be real closed candles in time order'], dependencies: [], procedure: genome, exceptions: [], failureConditions: ['fewer than ~60 candles before index'], permissions: [], sources: [`teaching:${s.id}`], tests };
    const lib = new SkillLibrary(); const skill = lib.add(sk); ['learned', 'practiced', 'tested'].forEach((st) => lib.transition(skill.id, st as any));
    const ev = lib.evaluate(skill.id)!;
    const results = tests.map((t, k) => { const sc = scanRule(cand.rule, t.input.bars as Bar[], t.input.index as number); return { time: rows[k].e.time, expected: t.expected, got: sc.ready, heldOut: t.heldOut, ok: sc.ready === t.expected, why: sc.checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.text}`), note: t.note }; });
    const wrong = results.filter((r) => !r.ok);
    const scope = opts.scope === 'global' ? 'g' as const : userScope(userId);
    if (!wrong.length && ev.accuracy === 1 && ev.heldOutAccuracy === 1) {
      lib.transition(skill.id, 'validated'); await this.vault.save(scope, lib.get(skill.id)!, userId, 'validated on teacher-labelled unseen examples', `teaching:${s.id}`);
      await this.kb.put({ userId, layer: 'procedural', key: `skill: ${skill.name}`, text: `Validated trading-rule skill ${skill.id}: ${cand.rule.entry.map((c) => c.type).join(' + ')} (${cand.rule.direction})`, confidence: 'verified', provenance: { source: `teaching:${s.id}`, by: userId, at: Date.now() } });
      return { status: 'validated' as const, skillId: skill.id, evaluation: ev, results };
    }
    await this.vault.save(scope, lib.get(skill.id)!, userId, 'draft: disagrees with teacher labels', `teaching:${s.id}`);
    return { status: 'needs_correction' as const, skillId: skill.id, evaluation: ev, results, mismatches: wrong.map((w) => ({ time: w.time, teacherSaid: w.expected ? 'valid setup' : 'not a setup', ruleSaid: w.got ? 'setup' : 'no setup', conditions: w.why, note: w.note })), advice: 'The rule does not match your labels on these candles. Tell me which condition is wrong or missing, then I will rebuild and retest it.' };
  }

  async delete(id: string, userId: string) { const s = await this.load(id, userId); this.ram.delete(id); s.status = 'deleted'; s.events = []; s.extraction = undefined; await this.kv.set(this.key(id), s); }
  /** Retention: raw events/frames of ended sessions are erased after the consented number of days. */
  async purgeExpired(now = Date.now()): Promise<number> {
    let n = 0; for (const { key, value } of await this.kv.list('teach/')) { const s = value as Session; if (s.status === 'ended' && s.endedAt && now - s.endedAt > s.consent.retentionDays * 86_400_000) { s.events = []; s.status = 'deleted'; await this.kv.set(key, s); n++; } }
    return n;
  }
  async get(id: string, userId: string) { const s = await this.load(id, userId); return { id: s.id, title: s.title, status: s.status, consent: s.consent, events: s.events.length, extraction: s.extraction }; }
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'rule';
const safeName = (r: Rule): Rule => ({ ...r, name: r.name.replace(/^[@$]+/, '').slice(0, 60) || 'Taught rule' });
