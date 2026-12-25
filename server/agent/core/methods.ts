import fs from 'node:fs';
import path from 'node:path';

/**
 * PRIME'S WORKING METHODS — how professionals do a job, as reading material for the AI models. About 200 methods for design, code, data, security,
 * writing, teaching, business, research, trading and more. Most come from ECC (github.com/affaan-m/ecc, MIT, some parts Apache-2.0), shortened;
 * the rest were written for Prime. scripts/build-prime-methods.mjs makes the two files. Only the short list stays in memory; a text is read when it is needed.
 */
export interface Method { id: string; name: string; group: string; about: string; from: string; licence: string; heads: string; at: number; size: number }
interface Row { m: Method; words: Map<string, number>; length: number }
const STOP = new Set('the a an and or of to in on for with is are be this that it as by at from your you my me i we our can use when using how what which into not no do does make please want need write create build give help about more very good best new some any all also so if then than them they their there here was were will would should could have has had'.split(' '));
/** Plain word stems: "strategies", "strategy" and "strategic" meet, without a language package. */
export const stems = (t: string) => (t.toLowerCase().match(/[a-z][a-z0-9+#]{1,}|[\u0600-\u06ff]{2,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/(ies|ied)$/, 'y').replace(/(ing|ers|er|ed|es|s|ly)$/, '') : w.replace(/s$/, '')).slice(0, 14)).filter((w) => w.length > 1);
/** Words people use for a field that the methods name differently, Roman Urdu included. */
const SAME: Record<string, string> = { website: 'landing page web frontend design', site: 'web page frontend', app: 'web app single page frontend', game: 'game design browser', youtube: 'youtube channel video script growth', tiktok: 'short video youtube channel', reels: 'short video script', instagram: 'content short video', cv: 'letters applications cv', resume: 'letters applications cv', job: 'cv cover letter applications', darkhwast: 'letters applications formal', translate: 'translation localisation', urdu: 'translation localisation urdu', tarjuma: 'translation localisation', contract: 'contracts terms lease', lease: 'contracts terms', exam: 'exam preparation study plan', paper: 'exam preparation', ppsc: 'exam preparation mcq', course: 'lesson course design', class: 'lesson course design', quiz: 'lesson quiz course', excel: 'spreadsheet financial model', budget: 'spreadsheet budgets', gold: 'market briefing trading xauusd', xauusd: 'market briefing trading gold', forex: 'trading risk position', lot: 'position size risk', backtest: 'honest backtest strategy', strategy: 'trading plan strategy', journal: 'trade journal review', speech: 'speech presentation', slides: 'presentation slide', pitch: 'pitch presentation investor', price: 'pricing offers', pricing: 'pricing offers packages', business: 'business plan', sql: 'database postgres mysql query', database: 'database schema postgres', security: 'security review', wifi: 'network homelab', network: 'network configuration', seo: 'seo search', ads: 'marketing campaign copy', marketing: 'marketing campaign', math: 'maths solve', physics: 'physics solve step', prove: 'solve maths', learn: 'explain lesson', explain: 'explain simple words', decide: 'decision compare', choose: 'decision options', stock: 'inventory demand', warehouse: 'inventory logistics', shipping: 'logistics freight carrier', import: 'customs trade', customs: 'customs tariff', nodejs: 'backend node', node: 'backend api', flutter: 'dart flutter', unity: 'game design', android: 'android kotlin', ios: 'swift swiftui' };

export class MethodLibrary {
  private rows: Row[] | null = null; private seen = new Map<string, number>(); private mean = 1; private texts = new Map<string, string>(); private base: string;
  source: { name: string; url: string; licence: string } | null = null;
  constructor(dir?: string) { this.base = dir ?? [path.join(process.cwd(), 'data'), path.join(process.cwd(), 'dist', '..', 'data')].find((d) => fs.existsSync(path.join(d, 'prime-methods.json'))) ?? path.join(process.cwd(), 'data'); }
  private load(): Row[] {
    if (this.rows) return this.rows; this.rows = [];
    try {
      const j = JSON.parse(fs.readFileSync(path.join(this.base, 'prime-methods.json'), 'utf8')); this.source = { name: j.source.name, url: j.source.url, licence: j.source.licence };
      for (const m of j.methods as Method[]) { const words = new Map<string, number>(); const add = (t: string, w: number) => { for (const s of stems(t)) words.set(s, (words.get(s) ?? 0) + w); }; add(m.name, 4); add(m.about, 2); add(m.heads, 0.5); for (const s of words.keys()) this.seen.set(s, (this.seen.get(s) ?? 0) + 1); this.rows.push({ m, words, length: [...words.values()].reduce((a, b) => a + b, 0) }); }
      this.mean = this.rows.reduce((a, r) => a + r.length, 0) / (this.rows.length || 1);
    } catch (e: any) { console.warn('[methods] The library could not be read; Prime works without it:', String(e?.message || e).slice(0, 140)); }
    return this.rows;
  }
  get size() { return this.load().length; }
  get(id: string) { return this.load().find((r) => r.m.id === id)?.m; }
  list() { return this.load().map((r) => r.m); }
  /** The methods that fit a task best (BM25). Nothing is returned when nothing really fits. */
  find(query: string, limit = 8): { method: Method; score: number }[] {
    const rows = this.load(); const said = stems(query); const q = new Map<string, number>(); for (const w of said) q.set(w, 1);
    for (const w of query.toLowerCase().match(/[a-z]+/g) ?? []) for (const x of stems(SAME[w] ?? SAME[w.replace(/s$/, '')] ?? '')) if (!q.has(x)) q.set(x, 0.7);
    const n = rows.length; const out = rows.map(({ m, words, length }) => { let score = 0; for (const [w, weight] of q) { const f = words.get(w); if (!f) continue; const df = this.seen.get(w) ?? 1; score += weight * Math.log(1 + (n - df + 0.5) / (df + 0.5)) * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (length / this.mean)))); } return { method: m, score }; });
    out.sort((a, b) => b.score - a.score); const best = out[0]?.score ?? 0; return out.filter((x) => x.score > Math.max(2.5, best * 0.3)).slice(0, limit);
  }
  private async text(id: string): Promise<string> {
    const had = this.texts.get(id); if (had !== undefined) return had; const m = this.get(id); if (!m) return ''; let out = '';
    try { const f = await fs.promises.open(path.join(this.base, 'prime-methods.txt'), 'r'); try { const b = Buffer.alloc(m.size); await f.read(b, 0, m.size, m.at); out = b.toString('utf8').trim(); } finally { await f.close(); } } catch { /* the work goes on without this method */ }
    if (this.texts.size >= 12) this.texts.delete(this.texts.keys().next().value!); this.texts.set(id, out); return out;
  }
  /** The parts of a method that matter for this task, in their own order, within a length. */
  async excerpt(id: string, query: string, max = 4000): Promise<string> {
    const t = await this.text(id); if (t.length <= max) return t; const parts = t.split(/\n(?=#{2,4} )/); const q = new Set(stems(query));
    const rated = parts.map((p, i) => { const s = stems(p); let hit = 0; for (const w of s) if (q.has(w)) hit++; const head = /^#+ (.+)/.exec(p)?.[1] ?? ''; return { p, i, v: (hit / Math.sqrt(s.length + 20)) + (/principle|rule|quality|checklist|non-negotiable|gate|avoid|mistake|anti|order|structure|method|standard|core/i.test(head) ? 0.9 : 0) + (i === 0 ? 1.2 : 0) + (/```/.test(p) && p.length > 1500 ? -0.6 : 0) }; }).sort((a, b) => b.v - a.v);
    const take: { p: string; i: number }[] = []; let used = 0; for (const x of rated) { if (used + x.p.length > max) { if (!take.length) take.push({ p: x.p.slice(0, max), i: x.i }); continue; } take.push(x); used += x.p.length + 1; } return take.sort((a, b) => a.i - b.i).map((x) => x.p).join('\n').slice(0, max);
  }
}
let lib: MethodLibrary | null = null;
export const methods = () => (lib ||= new MethodLibrary());
