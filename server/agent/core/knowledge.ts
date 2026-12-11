import { VersionedStore, type Kv } from './persist.js';
import type { Layer } from './memory.js';

/**
 * Persistent, provenance-carrying knowledge store with HYBRID retrieval, all free and local:
 *   1. BM25 keyword ranking
 *   2. hashed character-trigram vectors (cosine) for fuzzy / multilingual-ish matching without a model download
 *   3. recency, confidence and layer weights
 * then context selection that packs the best, non-redundant items into a token budget.
 */
export interface Provenance { source: string; url?: string; quote?: string; by: string; at: number }
export interface Knowledge { id: string; userId: string; layer: Layer; project?: string; key: string; text: string; tags: string[]; confidence: 'stated' | 'verified' | 'unverified'; provenance: Provenance; links: string[] }

const STOP = new Set('the a an and or of to in is it for on with as at by be this that are was from your you i we they he she not but if then so do does did can will would should about into than also have has had'.split(' '));
const tokens = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}_.]+/gu) || []).filter((w) => w.length > 1 && !STOP.has(w));
const DIM = 256;
export function embed(text: string): Float32Array {
  const v = new Float32Array(DIM); const t = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  for (let i = 0; i + 3 <= t.length; i++) { let h = 2166136261; for (let j = 0; j < 3; j++) { h ^= t.charCodeAt(i + j); h = Math.imul(h, 16777619); } v[(h >>> 0) % DIM] += 1; }
  let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; for (let i = 0; i < DIM; i++) v[i] /= n; return v;
}
const cos = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < DIM; i++) s += a[i] * b[i]; return s; };
const LAYER_W: Record<Layer, number> = { semantic: 1.1, procedural: 1.15, project: 1.05, episodic: 0.95, failure: 1, research: 1, user: 1, working: 0.9 };
const CONF_W = { verified: 1.2, stated: 1, unverified: 0.7 } as const;

export class KnowledgeBase {
  private items = new Map<string, Knowledge>(); private vecs = new Map<string, Float32Array>(); private store: VersionedStore<Knowledge>;
  constructor(private kv: Kv) { this.store = new VersionedStore<Knowledge>(kv, 'knowledge'); }
  /** Loads everything from disk (call once at boot). */
  async hydrate() { this.items.clear(); this.vecs.clear(); for (const { id, rec } of await this.store.all()) this.index(rec.value); return this.items.size; }
  private index(k: Knowledge) { this.items.set(k.id, k); this.vecs.set(k.id, embed(`${k.key} ${k.text}`)); }
  /** Same user+layer+key replaces the old text (history kept on disk). Different text = contradiction, reported. */
  async put(k: Omit<Knowledge, 'id' | 'links' | 'tags'> & { tags?: string[]; links?: string[] }): Promise<{ item: Knowledge; contradicts?: Knowledge; created: boolean }> {
    const id = `${k.userId}:${k.layer}:${k.key}`.replace(/[^A-Za-z0-9:_.-]/g, '_').slice(0, 160);
    const prev = this.items.get(id);
    if (prev && prev.text.trim() === k.text.trim()) return { item: prev, created: false };
    const item: Knowledge = { ...k, id, tags: k.tags || [], links: k.links || [] };
    await this.store.put(id, item, { by: k.provenance.by, reason: prev ? 'updated' : 'created', source: k.provenance.source });
    this.index(item);
    return { item, contradicts: prev, created: !prev };
  }
  async forget(userId: string, id: string): Promise<boolean> {
    const it = this.items.get(id); if (!it || it.userId !== userId) return false;
    this.items.delete(id); this.vecs.delete(id); await this.store.remove(id); return true;
  }
  history(id: string) { return this.store.history(id); }
  count(userId: string) { return [...this.items.values()].filter((x) => x.userId === userId).length; }

  search(userId: string, query: string, opts: { layer?: Layer; project?: string; limit?: number } = {}): Array<{ item: Knowledge; score: number }> {
    const pool = [...this.items.values()].filter((x) => x.userId === userId && (!opts.layer || x.layer === opts.layer) && (!opts.project || x.project === opts.project));
    if (!pool.length) return [];
    const q = tokens(query); const qv = embed(query);
    // BM25
    const docs = pool.map((x) => tokens(`${x.key} ${x.text} ${x.tags.join(' ')}`)); const N = pool.length; const avg = docs.reduce((s, d) => s + d.length, 0) / N || 1;
    const df = new Map<string, number>(); for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1);
    const bm = docs.map((d) => { const tf = new Map<string, number>(); d.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1)); let s = 0; for (const w of q) { const f = tf.get(w) || 0; if (!f) continue; const idf = Math.log(1 + (N - (df.get(w) || 0) + 0.5) / ((df.get(w) || 0) + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.length / avg)); } return s; });
    const maxBm = Math.max(...bm, 1e-9); const now = Date.now();
    const scored = pool.map((x, i) => {
      const sem = Math.max(0, cos(qv, this.vecs.get(x.id)!)); const rec = 1 / (1 + (now - x.provenance.at) / (30 * 86_400_000));
      const base = 0.55 * (bm[i] / maxBm) + 0.35 * sem + 0.1 * rec;
      return { item: x, score: base * LAYER_W[x.layer] * CONF_W[x.confidence] };
    }).filter((r) => r.score > 0.12).sort((a, b) => b.score - a.score);
    return scored.slice(0, opts.limit ?? 10);
  }

  /** Intelligent context selection: best items first, skip near-duplicates, stop at the token budget, report provenance. */
  selectContext(userId: string, query: string, budgetTokens = 1200, opts: { project?: string } = {}) {
    const ranked = this.search(userId, query, { limit: 30, project: opts.project }); const chosen: Array<{ item: Knowledge; score: number }> = []; let used = 0;
    for (const r of ranked) {
      const cost = Math.ceil((r.item.text.length + r.item.key.length) / 4) + 8; if (used + cost > budgetTokens) continue;
      const v = this.vecs.get(r.item.id)!; if (chosen.some((c) => cos(v, this.vecs.get(c.item.id)!) > 0.92)) continue;
      chosen.push(r); used += cost;
    }
    return { items: chosen.map((c) => ({ id: c.item.id, layer: c.item.layer, key: c.item.key, text: c.item.text, confidence: c.item.confidence, source: c.item.provenance.source, score: Number(c.score.toFixed(3)) })), tokens: used, considered: ranked.length };
  }
}
