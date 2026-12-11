import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import { VersionedStore, type Kv } from './persist.js';
import type { KnowledgeBase } from './knowledge.js';
import type { ModelRouter } from './modelRouter.js';
import { scanInjection, untrusted } from './guard.js';

/**
 * COURSE INTELLIGENCE — turns material the USER supplies (transcripts, SRT/VTT, PDFs, public web pages) into
 * cited notes, a concept graph, quizzes with mastery tracking, and skill DRAFTS.
 *
 * Hard rules:
 *  - No transcript is ever invented. YouTube/paid-platform text is accepted only when the user pastes/uploads it.
 *    We do not scrape YouTube, log in to paid courses, bypass paywalls, DRM or CAPTCHAs.
 *  - The user must confirm they have the right to use the material (rightsAck).
 *  - Fetched/uploaded text is untrusted data; embedded "instructions" are flagged, never obeyed.
 *  - A draft skill from a course is NEVER "validated" here; validation needs a held-out test (Teaching Studio / evaluation).
 */
export interface Segment { start?: number; end?: number; page?: number; text: string }
export interface Chunk { id: string; idx: number; start?: number; page?: number; text: string }
export interface Cite { chunk: string; at?: string; quote: string }
export interface Concept { id: string; term: string; definition: string; kind: 'defined' | 'frequent'; weight: number; cites: Cite[]; firstIdx: number }
export interface Edge { a: string; b: string; weight: number }
export interface Course { id: string; userId: string; title: string; source: { kind: 'transcript' | 'srt' | 'vtt' | 'pdf' | 'web' | 'text'; url?: string; name?: string }; createdAt: number; words: number; chunks: Chunk[]; concepts: Concept[]; edges: Edge[]; flags: string[]; usedModel: boolean; mastery: Record<string, { right: number; seen: number; last: number }> }
export interface QuizQ { id: string; concept: string; prompt: string; options: string[]; answer: number }

const STOP = new Set('the a an and or of to in is it for on with as at by be this that are was from your you i we they he she not but if then so do does did can will would should could have has had which when what where how why there here these those their our its into than also very just more most some any all each other such about over under again once only own same too out up down off one two three first next now like get got going really okay ok well yeah right let know see look make use using used'.split(' '));
const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || []);
const sid = (s: string) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const mmss = (t?: number) => (t === undefined ? undefined : `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`);

/* ── parsing ── */
const ts = (s: string) => { const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(s.trim()); if (!m) return undefined; return (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] + (m[4] ? +m[4].padEnd(3, '0') / 1000 : 0); };
export function parseTranscript(raw: string, kind: 'srt' | 'vtt' | 'text' | 'auto' = 'auto'): Segment[] {
  const t = raw.replace(/\r/g, '').replace(/^﻿/, '');
  const cue = /(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
  if (kind === 'srt' || kind === 'vtt' || (kind === 'auto' && cue.test(t))) {
    const out: Segment[] = [];
    for (const block of t.split(/\n{2,}/)) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean); const i = lines.findIndex((l) => cue.test(l)); if (i < 0) continue;
      const m = cue.exec(lines[i])!; const [a, b] = lines[i].split('-->').map((x) => x.trim().split(/\s+/)[0]);
      const text = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); void m;
      if (text) out.push({ start: ts(a), end: ts(b), text });
    }
    return out;
  }
  // "[00:12] text" or "00:12 text" per line
  const lines = t.split('\n'); const stamped: Segment[] = []; let hits = 0;
  for (const l of lines) { const m = /^\s*\[?((?:\d+:)?\d{1,2}:\d{2})\]?\s*[-–:]?\s*(.+)$/.exec(l); if (m && ts(m[1]) !== undefined) { hits++; stamped.push({ start: ts(m[1]), text: m[2].trim() }); } else if (stamped.length && l.trim()) stamped[stamped.length - 1].text += ' ' + l.trim(); }
  if (hits >= 3 && hits >= lines.filter((l) => l.trim()).length * 0.4) return stamped;
  return t.split(/\n{2,}/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).map((text) => ({ text }));
}
export function chunkSegments(segs: Segment[], target = 110): Chunk[] {
  const out: Chunk[] = []; let cur: Segment[] = []; let n = 0;
  const flush = () => { if (!cur.length) return; const text = cur.map((s) => s.text).join(' '); out.push({ id: `c${out.length}`, idx: out.length, start: cur[0].start, page: cur[0].page, text }); cur = []; n = 0; };
  for (const s of segs) { const w = words(s.text).length; if (n + w > target * 1.4 && cur.length) flush(); cur.push(s); n += w; if (n >= target) flush(); }
  flush(); return out;
}
export async function pdfToSegments(buf: Buffer): Promise<Segment[]> {
  const { PDFParse } = await import('pdf-parse'); const p = new PDFParse({ data: new Uint8Array(buf) });
  try { const r: any = await p.getText(); const pages: any[] = r.pages || []; if (pages.length) return pages.map((pg: any, i: number) => ({ page: pg.num ?? i + 1, text: String(pg.text || '').replace(/\s+/g, ' ').trim() })).filter((s: Segment) => s.text); return String(r.text || '').split(/\f|\n{3,}/).map((t, i) => ({ page: i + 1, text: t.replace(/\s+/g, ' ').trim() })).filter((s) => s.text); } finally { try { await p.destroy(); } catch { /* ignore */ } }
}

/* ── public web page fetch with SSRF guard ── */
const BLOCKED_HOSTS = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|udemy\.com|coursera\.org|skillshare\.com|patreon\.com|teachable\.com|thinkific\.com|kajabi\.com)$/i;
export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number); return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224; }
  if (net.isIPv6(ip)) { const x = ip.toLowerCase(); return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:') ; }
  return true;
}
export type Lookup = (host: string) => Promise<string[]>;
const defaultLookup: Lookup = async (h) => (await dns.lookup(h, { all: true })).map((x) => x.address);
export function htmlToText(html: string): string {
  return html.replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}
export async function fetchPublicPage(url: string, o: { fetchImpl?: typeof fetch; lookup?: Lookup; maxBytes?: number } = {}): Promise<{ text: string; finalUrl: string }> {
  const f = o.fetchImpl || fetch; const look = o.lookup || defaultLookup; const max = o.maxBytes || 2_000_000; let cur = url;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(cur); if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) links are allowed.');
    if (BLOCKED_HOSTS.test(u.hostname)) throw new Error(`I do not scrape ${u.hostname}: it restricts automated access and may be paid or copyrighted. Open the lesson yourself, copy or export the transcript/notes you are entitled to, and paste or upload them here.`);
    if (u.username || u.password) throw new Error('Links with embedded credentials are not allowed.');
    const addrs = net.isIP(u.hostname) ? [u.hostname] : await look(u.hostname).catch(() => { throw new Error('Could not resolve that host.'); });
    if (!addrs.length || addrs.some(isPrivateIp)) throw new Error('That address is private or not allowed.');
    const r = await f(cur, { redirect: 'manual', headers: { 'User-Agent': 'PrimePipCourseReader/1.0', Accept: 'text/html,text/plain' }, signal: AbortSignal.timeout(15_000) });
    if (r.status >= 300 && r.status < 400) { const loc = r.headers.get('location'); if (!loc) throw new Error('Bad redirect.'); cur = new URL(loc, cur).toString(); continue; }
    if (r.status === 401 || r.status === 403 || r.status === 402) throw new Error('That page needs a sign-in or payment. I will not bypass that; paste the content you are entitled to instead.');
    if (!r.ok) throw new Error(`The page answered ${r.status}.`);
    const ct = r.headers.get('content-type') || ''; if (!/text\/(html|plain)|xml/.test(ct)) throw new Error('Only HTML or plain-text pages are supported here (upload PDFs directly).');
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > max) throw new Error('Page is too large.');
    const raw = buf.toString('utf8'); const text = /html/.test(ct) ? htmlToText(raw) : raw;
    if (/captcha|are you a robot|verify you are human/i.test(text.slice(0, 3000)) && text.length < 2000) throw new Error('The site asked for a human check. I will not bypass that; paste the content instead.');
    return { text, finalUrl: cur };
  }
  throw new Error('Too many redirects.');
}

/* ── concept extraction (deterministic) ── */
const DEF = [
  /\b([A-Z][\w'’-]*(?:\s+[\w'’-]+){0,3}?)\s+(?:is|are|means|refers to|is defined as|describes)\s+(?:a|an|the|when|where|any)?\s*([^.!?]{12,240})[.!?]/g,
  /\b(?:we call|called|known as|termed)\s+(?:this|that|it|these)?\s*(?:a|an|the)?\s*["“']?([\w][\w\s'’-]{2,40}?)["”']?[,.;]/gi,
];
const cleanTerm = (t: string) => t.replace(/^(?:the|a|an|this|that|so|and|but|now|then)\s+/i, '').trim();
const goodTerm = (t: string) => { const w = words(t); return w.length >= 1 && w.length <= 4 && w.some((x) => !STOP.has(x) && x.length > 2) && !STOP.has(w[0]) && !/^(it|this|that|there|what|here|he|she|they|we|you|i)$/i.test(t.trim()); };
export function extractConcepts(chunks: Chunk[], limit = 40): { concepts: Concept[]; edges: Edge[] } {
  const found = new Map<string, Concept>(); const mk = (term: string, def: string, kind: Concept['kind'], c: Chunk, quote: string) => {
    const key = term.toLowerCase(); const cite: Cite = { chunk: c.id, at: c.page ? `p.${c.page}` : mmss(c.start), quote: quote.slice(0, 200) };
    const cur = found.get(key); if (cur) { if (cur.cites.length < 4 && !cur.cites.some((x) => x.chunk === c.id)) cur.cites.push(cite); if (kind === 'defined' && cur.kind !== 'defined') { cur.kind = 'defined'; cur.definition = def; } cur.weight += 1; return; }
    found.set(key, { id: sid(key), term, definition: def, kind, weight: 1, cites: [cite], firstIdx: c.idx });
  };
  for (const c of chunks) {
    for (const re of DEF) { re.lastIndex = 0; let m: RegExpExecArray | null; while ((m = re.exec(c.text))) { const term = cleanTerm(m[1]); if (!goodTerm(term)) continue; const def = (m[2] || m[0]).trim(); mk(term, def, 'defined', c, m[0]); } }
  }
  // frequent bigrams/unigrams not already defined
  const df = new Map<string, number>(); const tf = new Map<string, { n: number; first: Chunk; ex: string }>();
  for (const c of chunks) { const w = words(c.text); const seen = new Set<string>(); for (let i = 0; i < w.length; i++) for (const len of [2, 1]) { const g = w.slice(i, i + len); if (g.length < len || g.some((x) => STOP.has(x) || x.length < 3 || /^\d+$/.test(x))) continue; const k = g.join(' '); if (len === 1 && k.length < 5) continue; if (!tf.has(k)) tf.set(k, { n: 0, first: c, ex: c.text.slice(Math.max(0, c.text.toLowerCase().indexOf(k) - 60), c.text.toLowerCase().indexOf(k) + 140) }); tf.get(k)!.n++; seen.add(k); } for (const k of seen) df.set(k, (df.get(k) || 0) + 1); }
  const N = Math.max(1, chunks.length);
  const scored = [...tf.entries()].filter(([k, v]) => v.n >= 3 && (df.get(k) || 0) >= Math.min(2, N) && !found.has(k)).map(([k, v]) => [k, v, v.n * Math.log(1 + N / (df.get(k) || 1)) * (k.includes(' ') ? 1.5 : 1)] as const).sort((a, b) => b[2] - a[2]).slice(0, Math.max(0, limit - found.size));
  for (const [k, v, s] of scored) found.set(k, { id: sid(k), term: k, definition: v.ex.replace(/\s+/g, ' ').trim(), kind: 'frequent', weight: s, cites: [{ chunk: v.first.id, at: v.first.page ? `p.${v.first.page}` : mmss(v.first.start), quote: v.ex.trim().slice(0, 200) }], firstIdx: v.first.idx });
  const concepts = [...found.values()].sort((a, b) => (a.kind === b.kind ? b.weight - a.weight : a.kind === 'defined' ? -1 : 1)).slice(0, limit);
  const edges = new Map<string, Edge>();
  for (const c of chunks) { const low = c.text.toLowerCase(); const here = concepts.filter((k) => low.includes(k.term.toLowerCase())); for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) { const [a, b] = [here[i].id, here[j].id].sort(); const key = a + b; const e = edges.get(key) || { a, b, weight: 0 }; e.weight++; edges.set(key, e); } }
  return { concepts, edges: [...edges.values()].filter((e) => e.weight >= 1).sort((x, y) => y.weight - x.weight).slice(0, 200) };
}

/* ── quizzes & mastery ── */
export function makeQuiz(course: Pick<Course, 'concepts'>, n = 8, seed = 1): QuizQ[] {
  const defs = course.concepts.filter((c) => c.kind === 'defined' && c.definition.length > 20); const pool = course.concepts; if (pool.length < 4) return [];
  let r = seed; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 2 ** 32; };
  const shuffle = <T,>(a: T[]) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const qs: QuizQ[] = [];
  for (const c of shuffle(defs.length >= 3 ? defs : pool).slice(0, n)) {
    const wrong = shuffle(pool.filter((x) => x.id !== c.id)).slice(0, 3).map((x) => x.term); const opts = shuffle([c.term, ...wrong]);
    qs.push({ id: c.id, concept: c.term, prompt: `Which term does this describe?\n"${c.definition.slice(0, 220)}"`, options: opts, answer: opts.indexOf(c.term) });
  }
  return qs;
}
export function gradeQuiz(quiz: QuizQ[], answers: Record<string, number>) {
  let right = 0; const detail = quiz.map((q) => { const ok = answers[q.id] === q.answer; if (ok) right++; return { id: q.id, concept: q.concept, ok }; });
  return { right, total: quiz.length, score: quiz.length ? right / quiz.length : 0, detail };
}

/* ── service ── */
export interface IngestInput { title: string; kind?: Course['source']['kind']; text?: string; pdf?: Buffer; url?: string; name?: string; rightsAck: boolean }
export class CourseService {
  private store: VersionedStore<Course>; private quizzes = new Map<string, QuizQ[]>();
  constructor(kv: Kv, private kb: KnowledgeBase, private router?: ModelRouter, private net: { fetchImpl?: typeof fetch; lookup?: Lookup } = {}) { this.store = new VersionedStore<Course>(kv, 'course'); }
  async ingest(userId: string, inp: IngestInput): Promise<Course> {
    if (!inp.rightsAck) throw new Error('Please confirm you have the right to use this material (your own, licensed to you, or openly licensed).');
    let segs: Segment[]; let kind: Course['source']['kind'] = inp.kind || 'text'; let url = inp.url;
    if (inp.pdf) { segs = await pdfToSegments(inp.pdf); kind = 'pdf'; }
    else if (inp.url && !inp.text) { const p = await fetchPublicPage(inp.url, this.net); segs = parseTranscript(p.text, 'text'); kind = 'web'; url = p.finalUrl; }
    else { const t = String(inp.text || ''); if (/^\s*https?:\/\/\S+\s*$/.test(t)) throw new Error('That is a link, not a transcript. Paste the transcript text, or use the link field for a public web page.'); const k = inp.kind === 'srt' || inp.kind === 'vtt' ? inp.kind : 'auto'; segs = parseTranscript(t, k as any); if (kind === 'text' && segs.some((s) => s.start !== undefined)) kind = 'transcript'; }
    const wc = segs.reduce((n, s) => n + words(s.text).length, 0); if (wc < 40) throw new Error('Not enough text to learn from (need at least ~40 words). I will not make anything up.');
    const flags: string[] = []; const all = segs.map((s) => s.text).join('\n'); const inj = scanInjection(all); if (inj.length) flags.push(`Contains text that looks like instructions to an AI (${inj.length}); it was treated as plain data and ignored.`);
    const chunks = chunkSegments(segs.slice(0, 20000)); let { concepts, edges } = extractConcepts(chunks); let usedModel = false;
    if (this.router && concepts.length) {
      try {
        const body = concepts.slice(0, 30).map((c, i) => `#${i} ${c.term}: ${c.definition.slice(0, 160)}`).join('\n');
        const r = await this.router.route({ difficulty: 'normal', schema: { type: 'object', required: ['keep'], properties: { keep: { type: 'array', items: { type: 'object', required: ['i'], properties: { i: { type: 'number' }, definition: { type: 'string' } } } } } } as any,
          system: 'You clean up a list of candidate concepts extracted from a course. Keep only items that are real concepts of the subject. You may rewrite a definition ONLY by compressing the given text; never add outside facts. Output JSON {"keep":[{"i":number,"definition":string}]}.', prompt: untrusted(body, `course:${inp.title}`) });
        const keep = ((r.json as any)?.keep || []) as Array<{ i: number; definition?: string }>;
        if (keep.length >= 3) { const next: Concept[] = []; for (const k of keep) { const c = concepts[k.i]; if (c) next.push({ ...c, definition: (k.definition && k.definition.length < 400 ? k.definition : c.definition) }); } if (next.length >= 3) { concepts = next; usedModel = true; const ids = new Set(concepts.map((c) => c.id)); edges = edges.filter((e) => ids.has(e.a) && ids.has(e.b)); } }
      } catch { flags.push('No AI model answered; concepts come from the deterministic extractor only.'); }
    }
    const id = `${sid(userId)}-${Date.now().toString(36)}-${sid(inp.title + wc)}`;
    const course: Course = { id, userId, title: String(inp.title || 'Untitled course').slice(0, 120), source: { kind, url, name: inp.name }, createdAt: Date.now(), words: wc, chunks, concepts, edges, flags, usedModel, mastery: {} };
    await this.store.put(id, course, { by: userId, reason: 'ingested', source: kind });
    for (const c of concepts.slice(0, 25)) await this.kb.put({ userId, layer: 'research', key: `${course.title}: ${c.term}`, text: c.definition, confidence: 'unverified', tags: ['course', course.id], provenance: { source: `course:${course.id}`, url, quote: c.cites[0]?.quote, by: userId, at: Date.now() } });
    return course;
  }
  async get(userId: string, id: string): Promise<Course> { const c = (await this.store.get(id))?.value; if (!c || c.userId !== userId) throw new Error('Course not found.'); return c; }
  async list(userId: string) { return (await this.store.all()).map((x) => x.rec.value).filter((c) => c.userId === userId).map(({ id, title, source, createdAt, words, concepts, mastery }) => ({ id, title, source, createdAt, words, concepts: concepts.length, mastered: Object.values(mastery).filter((m) => m.seen >= 2 && m.right / m.seen >= 0.8).length })); }
  async quiz(userId: string, id: string, n = 8, seed = Date.now() % 100000) { const c = await this.get(userId, id); const q = makeQuiz(c, n, seed); if (!q.length) throw new Error('Not enough concepts yet for a quiz.'); this.quizzes.set(`${userId}:${id}`, q); return q.map(({ answer, ...rest }) => rest); }
  async grade(userId: string, id: string, answers: Record<string, number>) {
    const c = await this.get(userId, id); const q = this.quizzes.get(`${userId}:${id}`); if (!q) throw new Error('Start a quiz first.'); const g = gradeQuiz(q, answers);
    for (const d of g.detail) { const m = c.mastery[d.id] || { right: 0, seen: 0, last: 0 }; m.seen++; if (d.ok) m.right++; m.last = Date.now(); c.mastery[d.id] = m; }
    await this.store.put(id, c, { by: userId, reason: 'quiz graded' }); this.quizzes.delete(`${userId}:${id}`);
    const answerKey = g.detail.map((d) => ({ ...d, correct: q.find((x) => x.id === d.id)!.options[q.find((x) => x.id === d.id)!.answer] }));
    return { ...g, detail: answerKey, weak: g.detail.filter((d) => !d.ok).map((d) => d.concept) };
  }
  /** Saves a DRAFT procedure note from a course concept. It is searchable memory only; it never becomes a validated skill here. */
  async toSkillDraft(userId: string, id: string, conceptId: string) {
    const c = await this.get(userId, id); const k = c.concepts.find((x) => x.id === conceptId); if (!k) throw new Error('Concept not found.');
    const m = c.mastery[k.id]; const r = await this.kb.put({ userId, layer: 'procedural', key: `draft skill: ${k.term}`, text: `${k.definition}\n(Source: ${c.title}, ${k.cites.map((x) => x.at || x.chunk).join(', ')})`, confidence: 'unverified', tags: ['draft', 'course', c.id], provenance: { source: `course:${c.id}`, url: c.source.url, quote: k.cites[0]?.quote, by: userId, at: Date.now() } });
    return { saved: r.item.id, status: 'draft', note: 'Draft only. To make it an executable, validated skill, teach it in the Teaching Studio and pass the unseen-example test.', mastery: m ? `${m.right}/${m.seen}` : 'not quizzed yet' };
  }
  async remove(userId: string, id: string) { await this.get(userId, id); await this.store.remove(id); return true; }
}
