import crypto from 'crypto';

/**
 * MEMORY SCRIPT — the structured form of one remembered moment (Memory Studio, Track A).
 * The script is what the film is made from. It holds only what the person told us, plus clearly marked suggestions.
 * Guards that make invention visible instead of silent:
 *  - A detail counts as "you" only if its evidence text really appears in what the person wrote (checked in code, not trusted from a model).
 *  - Anything else is "suggested": confidence capped at 0.5, never shown in the film unless the person accepts it.
 *  - Scene captions written by a model must come from the person's own words, otherwise they are replaced or the scene is dropped.
 *  - Confidence (0 to 1) sets how soft a scene looks in the film: sure moments are sharp, partly remembered ones are veiled.
 */
export const MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'still'] as const;
export type Motion = (typeof MOTIONS)[number];
export const MOODS = ['warm', 'tender', 'calm', 'bright', 'sombre'] as const;
export type Mood = (typeof MOODS)[number];
export interface Detail { id: string; text: string; source: 'you' | 'suggested'; evidence?: string; confidence: number }
export interface Person { id: string; name?: string; relation?: string; photoIds: string[]; confidence: number }
export interface SceneSpec { id: string; caption: string; photoId?: string; seconds: number; motion: Motion; detailIds: string[]; confidence: number; variant: number; focus?: { x: number; y: number } }
export interface Field { text: string; confidence: number }
export interface MemoryScript { title: string; mood: Mood; place?: Field; time?: Field; people: Person[]; details: Detail[]; scenes: SceneSpec[]; open: string[] }
export interface ScriptContext {
  /** Everything the person wrote or said so far (story plus answers). Used to check evidence. */
  userText: string;
  /** Photo ids that exist in the vault. */
  photoIds: string[];
  /** True when a human edited the script in the app: their declared sources are kept as given. False for model output. */
  humanEdit?: boolean;
}
export interface ScriptResult { ok: boolean; script?: MemoryScript; errors: string[]; notes: string[] }

export const LIMITS = { scenes: 12, details: 40, people: 8, open: 6, caption: 160, detail: 240, title: 80, field: 80, seconds: [3, 12] as const };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const conf = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : d);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const slug = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) : '');
/** Lower-case, strip punctuation and marks, collapse spaces. Works for Latin, Arabic-script and Devanagari text. */
export const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[\p{P}\p{S}\p{M}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s: string) => norm(s).split(' ').filter((t) => t.length > 1);

/** Does the evidence text appear in what the person wrote? */
export function evidenceFound(evidence: string | undefined, userText: string): boolean {
  if (!evidence) return false; const e = norm(evidence); if (e.length < 3) return false; return norm(userText).includes(e);
}
/** Is a caption made of the person's own words? Exact quote, or at least 70% of its words appear in what they wrote. */
export function captionIsTheirs(caption: string, userText: string): boolean {
  const c = norm(caption); if (!c) return false; const u = norm(userText); if (u.includes(c)) return true;
  const ct = tokens(caption); if (!ct.length) return false; const pool = new Set(tokens(userText)); return ct.filter((t) => pool.has(t)).length / ct.length >= 0.7;
}
/** 0 sharp, 1 slightly veiled, 2 clearly veiled (partly remembered). */
export function softLevel(c: number): 0 | 1 | 2 { return c >= 0.75 ? 0 : c >= 0.5 ? 1 : 2; }

export function validateMemoryScript(raw: unknown, ctx: ScriptContext): ScriptResult {
  const errors: string[] = [], notes: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['The memory script must be an object.'], notes };
  const r = raw as Record<string, any>; const human = !!ctx.humanEdit; const photos = new Set(ctx.photoIds);
  const mood: Mood = (MOODS as readonly string[]).includes(r.mood) ? r.mood : 'warm'; if (r.mood && mood !== r.mood) notes.push(`Mood "${String(r.mood).slice(0, 20)}" is not one of ${MOODS.join(', ')}; used warm.`);
  const title = str(r.title, LIMITS.title) || 'A memory';
  const field = (v: any): Field | undefined => { const t = str(v?.text, LIMITS.field); return t ? { text: t, confidence: conf(v?.confidence, 0.6) } : undefined; };

  // details
  const details: Detail[] = []; const ids = new Set<string>(); let auto = 0; const nextId = (p: string) => { let id: string; do id = `${p}${++auto}`; while (ids.has(id)); return id; };
  for (const d of Array.isArray(r.details) ? r.details.slice(0, LIMITS.details) : []) {
    const text = str(d?.text, LIMITS.detail); if (!text) continue; let id = slug(d?.id); if (!id || ids.has(id)) id = nextId('d'); ids.add(id);
    const evidence = str(d?.evidence, LIMITS.detail) || undefined; let source: Detail['source'] = d?.source === 'you' ? 'you' : 'suggested'; let c = conf(d?.confidence, 0.6);
    if (!human) {
      if (source === 'you' && !evidenceFound(evidence, ctx.userText)) { source = 'suggested'; notes.push(`"${text.slice(0, 40)}" was marked as yours but its evidence is not in what you wrote, so it is only a suggestion.`); }
      if (source === 'suggested') c = Math.min(c, 0.5);
    } else if (source === 'suggested') c = Math.min(c, 0.5);
    details.push({ id, text, source, evidence, confidence: c });
  }
  const detailIds = new Set(details.map((d) => d.id));

  // people (identity comes from the person's words only, never from a face)
  const people: Person[] = []; const pids = new Set<string>();
  for (const p of Array.isArray(r.people) ? r.people.slice(0, LIMITS.people) : []) {
    const name = str(p?.name, 40) || undefined, relation = str(p?.relation, 40) || undefined; if (!name && !relation) continue; let id = slug(p?.id); if (!id || pids.has(id)) id = `p${pids.size + 1}`; pids.add(id);
    people.push({ id, name, relation, photoIds: (Array.isArray(p?.photoIds) ? p.photoIds : []).filter((x: unknown) => typeof x === 'string' && photos.has(x)).slice(0, 8), confidence: conf(p?.confidence, 0.7) });
  }

  // scenes
  const scenes: SceneSpec[] = []; const sids = new Set<string>();
  for (const s of Array.isArray(r.scenes) ? r.scenes : []) {
    if (scenes.length >= LIMITS.scenes) { notes.push(`Only the first ${LIMITS.scenes} scenes are kept.`); break; }
    let caption = str(s?.caption, LIMITS.caption); const dIds = (Array.isArray(s?.detailIds) ? s.detailIds : []).filter((x: unknown) => typeof x === 'string' && detailIds.has(x)).slice(0, 8) as string[];
    if (!human && caption && !captionIsTheirs(caption, ctx.userText)) {
      const fb = dIds.map((i) => details.find((d) => d.id === i)).find((d) => d && d.source === 'you');
      if (fb) { notes.push(`A scene caption was not in your words; replaced with "${fb.text.slice(0, 40)}".`); caption = fb.text.slice(0, LIMITS.caption); } else { notes.push('A scene was dropped because its caption was not in your words.'); continue; }
    }
    const photoId = typeof s?.photoId === 'string' && photos.has(s.photoId) ? s.photoId : undefined; if (!caption && !photoId) continue;
    let id = slug(s?.id); if (!id || sids.has(id)) id = `s${sids.size + 1}`; sids.add(id);
    const motion: Motion = (MOTIONS as readonly string[]).includes(s?.motion) ? s.motion : MOTIONS[scenes.length % 4];
    const linked = dIds.map((i) => details.find((d) => d.id === i)!).filter(Boolean); const base = conf(s?.confidence, linked.length ? linked.reduce((a, d) => a + d.confidence, 0) / linked.length : 0.6);
    const fx = Number(s?.focus?.x), fy = Number(s?.focus?.y); const focus = Number.isFinite(fx) && Number.isFinite(fy) ? { x: clamp(fx, 0, 1), y: clamp(fy, 0, 1) } : undefined;
    scenes.push({ id, caption, photoId, focus, seconds: clamp(Math.round(Number(s?.seconds) || 5), LIMITS.seconds[0], LIMITS.seconds[1]), motion, detailIds: dIds, confidence: base, variant: clamp(Math.round(Number(s?.variant) || 0), 0, 99) });
  }
  if (!scenes.length) errors.push('The film needs at least one scene with words or a photo from you.');
  const open = (Array.isArray(r.open) ? r.open : []).map((q: unknown) => str(q, 160)).filter(Boolean).slice(0, LIMITS.open);
  if (errors.length) return { ok: false, errors, notes };
  return { ok: true, errors, notes, script: { title, mood, place: field(r.place), time: field(r.time), people, details, scenes, open } };
}

/** Counts used on the film's closing card and in the provenance file. */
export function provenanceCounts(s: MemoryScript) {
  const you = s.details.filter((d) => d.source === 'you').length, suggested = s.details.length - you;
  return { details: s.details.length, fromYou: you, suggestedLeftOut: suggested, scenes: s.scenes.length, withPhoto: s.scenes.filter((x) => x.photoId).length };
}
export function scriptHash(s: MemoryScript): string { return crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16); }
