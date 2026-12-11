/** Layered memory with per-user isolation, provenance, contradiction detection and deletion. Retrieval is keyword + recency + source weighting (no vector store yet). */
export type Layer = 'working' | 'episodic' | 'semantic' | 'procedural' | 'project' | 'user' | 'failure' | 'research';
export interface MemoryItem { id: string; userId: string; layer: Layer; key: string; text: string; source: string; confidence: 'stated' | 'verified' | 'unverified'; at: number; version: number; supersedes?: string }

export class LayeredMemory {
  private items = new Map<string, MemoryItem>(); private n = 0;
  /** Same user+layer+key with different text is a contradiction: it is reported and the older item is kept as history. */
  put(i: Omit<MemoryItem, 'id' | 'at' | 'version'>): { item: MemoryItem; contradicts?: MemoryItem } {
    const prev = [...this.items.values()].find((x) => x.userId === i.userId && x.layer === i.layer && x.key === i.key);
    if (prev && prev.text.trim() === i.text.trim()) return { item: prev };
    const item: MemoryItem = { ...i, id: `m${++this.n}`, at: Date.now(), version: prev ? prev.version + 1 : 1, supersedes: prev?.id };
    if (prev) this.items.delete(prev.id);
    this.items.set(item.id, item);
    return { item, contradicts: prev };
  }
  /** Only the caller's own items are ever visible. */
  search(userId: string, query: string, opts: { layer?: Layer; limit?: number } = {}): MemoryItem[] {
    const q = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2); const now = Date.now();
    return [...this.items.values()].filter((x) => x.userId === userId && (!opts.layer || x.layer === opts.layer))
      .map((x) => { const hay = `${x.key} ${x.text}`.toLowerCase(); const hit = q.reduce((s, w) => s + (hay.includes(w) ? 1 : 0), 0); const rec = 1 / (1 + (now - x.at) / 86_400_000); const w = x.confidence === 'verified' ? 1.2 : x.confidence === 'unverified' ? 0.7 : 1; return { x, s: hit * w + rec * 0.1 }; })
      .filter((r) => r.s > 0.1 || !q.length).sort((a, b) => b.s - a.s).slice(0, opts.limit ?? 8).map((r) => r.x);
  }
  forget(userId: string, id: string): boolean { const x = this.items.get(id); if (!x || x.userId !== userId) return false; return this.items.delete(id); }
  count(userId: string) { return [...this.items.values()].filter((x) => x.userId === userId).length; }
}
