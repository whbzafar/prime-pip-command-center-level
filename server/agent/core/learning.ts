import { VersionedStore, type Kv } from './persist.js';
import type { BuildResult } from './buildEngine.js';

/**
 * LEARNING LOOP — Prime Agent improves from its own measured results, not from claims.
 *  • Every build is recorded: which checks failed first time, which errors appeared, how many repairs it took.
 *  • A failure pattern seen in ≥2 builds becomes an active LESSON, added to future build instructions automatically.
 *  • Each lesson keeps its own before/after failure rate, so anyone can see whether it actually helped.
 *  • Builds that passed every check become EXEMPLARS, retrieved for similar future requests as a worked reference.
 */
export interface Lesson { suspendedUntil?: number; id: string; pattern: string; guidance: string; seen: number; activeSince: number | null; before: { runs: number; fails: number }; after: { runs: number; fails: number } }
export interface Exemplar { id: string; request: string; title: string; kind: string; words: string[]; index: string; files: Array<{ path: string; bytes: number }>; at: number }
export interface BuildRecord { at: number; request: string; kind: string; engine: string; firstTryOk: boolean; finalOk: boolean; rounds: number; firstFails: string[] }

/** Failure pattern → the concrete instruction that prevents it. Matched against first-try failures and error text. */
export const PATTERNS: Array<{ id: string; test: (fails: string[], errors: string[]) => boolean; guidance: string }> = [
  { id: 'null-element', test: (_f, e) => e.some((x) => /null|undefined \(reading|is not defined|Cannot read properties/i.test(x)), guidance: 'Every getElementById/querySelector must target an element that exists in your HTML with exactly that id/class; define every function and variable before it is used; run scripts after the DOM exists (script at the end of body or DOMContentLoaded).' },
  { id: 'js-errors', test: (f) => f.includes('loads without JavaScript errors'), guidance: 'Mentally execute the page load from top to bottom before answering; there must be zero console errors, including in event handlers that run at start-up.' },
  { id: 'blank', test: (f) => f.some((x) => /blank screen/.test(x)), guidance: 'Show real content immediately on load (headings, controls, a first drawn canvas frame); never leave the first screen empty until the user clicks.' },
  { id: 'phone-overflow', test: (f) => f.some((x) => /phone screen/.test(x)), guidance: 'Phone width 360-390px must not scroll sideways: no fixed widths above 340px, use max-width:100%, flex-wrap, grid with minmax(0,1fr), canvas width:100% height:auto, long words break (overflow-wrap:anywhere).' },
  { id: 'no-title', test: (f) => f.includes('has a page title'), guidance: 'Always set a descriptive <title> in <head>.' },
  { id: 'behaviour', test: (f) => f.some((x) => !/JavaScript errors|blank screen|phone screen|page title|page loads/.test(x)), guidance: 'Behaviour checks must use the exact ids in your HTML; after setting a value dispatch an "input" or "change" event; submit forms with form.requestSubmit(); await a short delay before asserting; a feature that a check exercises must really be implemented.' },
];

const words = (s: string) => [...new Set(s.toLowerCase().match(/[a-z؀-ۿ]{3,}/g) || [])].filter((w) => !['the', 'and', 'with', 'for', 'that', 'this', 'make', 'build', 'create', 'please', 'app', 'website'].includes(w)).slice(0, 40);
const jaccard = (a: string[], b: string[]) => { const A = new Set(a), B = new Set(b); let i = 0; A.forEach((x) => { if (B.has(x)) i++; }); return i / (A.size + B.size - i || 1); };

export class LearningLoop {
  private lessons: VersionedStore<Lesson>; private ex: VersionedStore<Exemplar>; private log: VersionedStore<BuildRecord[]>;
  constructor(kv: Kv, private now: () => number = Date.now) { this.lessons = new VersionedStore<Lesson>(kv, 'learn-lesson'); this.ex = new VersionedStore<Exemplar>(kv, 'learn-exemplar'); this.log = new VersionedStore<BuildRecord[]>(kv, 'learn-log'); }
  async activeLessons(): Promise<Lesson[]> { return (await this.lessons.all()).map((x) => x.rec.value).filter((l) => l.activeSince !== null); }
  /** Guidance and a worked reference to add to the next build's instructions. */
  async adviceFor(request: string): Promise<{ lessons: string[]; exemplar: Exemplar | null }> {
    const ls = (await this.activeLessons()).sort((a, b) => b.seen - a.seen).slice(0, 6).map((l) => l.guidance);
    const w = words(request); let best: Exemplar | null = null; let score = 0.2; for (const e of (await this.ex.all()).map((x) => x.rec.value)) { const s = jaccard(w, e.words); if (s > score) { score = s; best = e; } }
    return { lessons: ls, exemplar: best };
  }
  async record(request: string, r: BuildResult, usedLessons: string[]): Promise<BuildRecord> {
    const firstFails = r.history[0]?.failed || []; const errors = r.verification.errors; const firstTryOk = firstFails.length === 0 && r.rounds === 0 && r.verification.ok;
    const rec: BuildRecord = { at: this.now(), request: request.slice(0, 200), kind: r.project.kind, engine: r.engine, firstTryOk, finalOk: r.verification.ok, rounds: r.rounds, firstFails };
    const prev = (await this.log.get('all'))?.value || []; await this.log.put('all', [...prev, rec].slice(-500), { by: 'learning', reason: 'build recorded' });
    for (const p of PATTERNS) {
      const hit = p.test(firstFails, errors); const cur = (await this.lessons.get(p.id))?.value || { id: p.id, pattern: p.id, guidance: p.guidance, seen: 0, activeSince: null, before: { runs: 0, fails: 0 }, after: { runs: 0, fails: 0 } };
      const was = cur.activeSince !== null && usedLessons.includes(cur.guidance); const n: Lesson = { ...cur, guidance: p.guidance, seen: cur.seen + (hit ? 1 : 0) };
      if (was) n.after = { runs: n.after.runs + 1, fails: n.after.fails + (hit ? 1 : 0) }; else n.before = { runs: n.before.runs + 1, fails: n.before.fails + (hit ? 1 : 0) };
      // Re-evaluate repeatedly unsuccessful guidance with fresh observations.
      if (was && n.after.runs >= 8 && n.after.fails/n.after.runs >= 0.75) {
        n.activeSince = null;
        n.suspendedUntil = this.now() + 86400000;
      } else if (hit && n.activeSince === null && n.seen >= 2 && this.now() >= (n.suspendedUntil || 0)) {
        n.activeSince = this.now();
        n.after = {runs:0,fails:0};
        delete n.suspendedUntil;
      }
      if (hit || was || n.seen) await this.lessons.put(p.id, n, { by: 'learning', reason: hit ? 'pattern observed' : 'run counted' });
    }
    if (r.verification.ok && r.project.files.length) {
      const idx = r.project.files.find((f) => f.path === 'index.html')?.content || ''; const id = `${r.project.kind}-${words(request).slice(0, 4).join('-') || 'build'}`.slice(0, 60);
      await this.ex.put(id, { id, request: request.slice(0, 300), title: r.project.title, kind: r.project.kind, words: words(`${request} ${r.project.title}`), index: idx.slice(0, 4000), files: r.project.files.map((f) => ({ path: f.path, bytes: Buffer.byteLength(f.content) })), at: this.now() }, { by: 'learning', reason: 'passed every check' });
      const all = (await this.ex.all()).map((x) => x.rec.value).sort((a, b) => b.at - a.at); for (const old of all.slice(60)) await this.ex.remove(old.id);
    }
    return rec;
  }
  async stats() {
    const log = (await this.log.get('all'))?.value || []; const n = log.length; const rate = (xs: BuildRecord[]) => (xs.length ? Math.round((xs.filter((x) => x.firstTryOk).length / xs.length) * 100) : null);
    const fails = new Map<string, number>(); log.forEach((r) => r.firstFails.forEach((f) => fails.set(f, (fails.get(f) || 0) + 1)));
    return { builds: n, firstTryPassRate: rate(log), last20FirstTryPassRate: rate(log.slice(-20)), finalPassRate: n ? Math.round((log.filter((x) => x.finalOk).length / n) * 100) : null, avgRepairs: n ? Math.round((log.reduce((a, r) => a + r.rounds, 0) / n) * 100) / 100 : null,
      topFirstTryFailures: [...fails.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
      lessons: (await this.lessons.all()).map((x) => x.rec.value).map((l) => ({ id: l.id, active: l.activeSince !== null, seen: l.seen, guidance: l.guidance, failRateBefore: l.before.runs ? Math.round((l.before.fails / l.before.runs) * 100) : null, failRateAfter: l.after.runs ? Math.round((l.after.fails / l.after.runs) * 100) : null, runsAfter: l.after.runs })),
      exemplars: (await this.ex.all()).length };
  }
}
