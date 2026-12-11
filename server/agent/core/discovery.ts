import { VersionedStore, type Kv } from './persist.js';
import { ADAPTERS, adapter, SourceFetcher, NetworkUnreachable, NeedsCredentials, type Found, type SourceId, type Provenance } from './discoverySources.js';
export type { Found, SourceId, Provenance } from './discoverySources.js';

/**
 * TECHNOLOGY DISCOVERY — searches approved public sources and RANKS what it finds. It never downloads, installs or runs anything.
 * Every result is untrusted metadata. A human must approve a record before anything is pinned or installed (outside this module).
 * Source adapters, rate limiting, retry, caching and provenance live in discoverySources.ts.
 */
const PERMISSIVE = /^(mit|apache-2\.0|bsd-2-clause|bsd-3-clause|isc|mpl-2\.0|unlicense|cc0-1\.0|openrail\+*|bigscience-openrail-m|cc-by-4\.0)$/i;
const RESTRICTED = /^(gpl|agpl|lgpl|cc-by-nc|cc-by-sa|other|unknown|noassertion|proprietary)/i;
const isPaper = (s: string) => ['arxiv', 'openalex', 'semanticscholar', 'crossref', 'openreview'].includes(s);
export interface Evaluation extends Found { score: number; licenseVerdict: 'permissive' | 'restricted' | 'unknown'; maintenance: 'active' | 'stale' | 'unknown'; flags: string[] }
export interface TechRecord extends Evaluation { id: string; userId: string; status: 'candidate' | 'approved' | 'rejected'; approvedBy?: string; pinned?: string; foundAt: number; query: string }
export type SourceStatus = 'live_verified' | 'live_failed' | 'unreachable_from_this_host' | 'needs_credentials' | 'never_tested';
export interface LiveResult { source: SourceId; ok: boolean; at: number; ms: number; count: number; detail: string; status: SourceStatus }
const VERIFY_FRESH_MS = 7 * 86_400_000;

// Thin single-source helpers kept for callers/tests that pass their own fetch (no rate limiting needed for one call).
const one = (id: SourceId) => (q: string, f: typeof fetch = fetch) => adapter(id)!.search(new SourceFetcher({ fetch: f, sleep: async () => {}, maxRetries: 0 }), q, {});
export const searchGitHub = one('github'); export const searchHuggingFace = one('huggingface'); export const searchArxiv = one('arxiv');
export function evaluate(f: Found, now = Date.now()): Evaluation {
  const flags: string[] = []; const lic = f.license.toLowerCase();
  const licenseVerdict = isPaper(f.source) ? 'unknown' : PERMISSIVE.test(lic) ? 'permissive' : RESTRICTED.test(lic) || lic === '' ? 'restricted' : 'unknown';
  if (licenseVerdict !== 'permissive' && !isPaper(f.source) && f.source !== 'softwareheritage') flags.push(`licence "${f.license}" needs a manual check before use (model weights can have a different licence from the code)`);
  const ageDays = f.updated ? (now - Date.parse(f.updated)) / 86_400_000 : NaN; const maintenance = Number.isNaN(ageDays) ? 'unknown' : ageDays < 365 ? 'active' : 'stale';
  if (maintenance === 'stale') flags.push('no update in over a year'); if (f.archived) flags.push('repository is archived');
  if (f.source === 'huggingface') flags.push('model weights: check size and hardware needs before any download');
  const pop = Math.log10(1 + (f.stars || 0) + (f.downloads || 0) / 100) / 5;
  const score = Math.max(0, Math.min(1, 0.35 * (licenseVerdict === 'permissive' ? 1 : licenseVerdict === 'unknown' ? 0.4 : 0.1) + 0.3 * (maintenance === 'active' ? 1 : maintenance === 'unknown' ? 0.4 : 0.1) + 0.35 * Math.min(1, pop)) - (f.archived ? 0.3 : 0));
  return { ...f, score: +score.toFixed(3), licenseVerdict, maintenance, flags };
}
export class Discovery {
  private store: VersionedStore<TechRecord>; private live: VersionedStore<LiveResult>; private fetcher: SourceFetcher;
  constructor(kv: Kv, f: typeof fetch = fetch, private env: Record<string, string | undefined> = {}, fetcher?: SourceFetcher) { this.store = new VersionedStore<TechRecord>(kv, 'tech'); this.live = new VersionedStore<LiveResult>(kv, 'techlive'); this.fetcher = fetcher || new SourceFetcher({ fetch: f }); }
  async search(userId: string, query: string, sources: SourceId[] = ['github', 'huggingface', 'arxiv']): Promise<{ results: TechRecord[]; errors: string[] }> {
    const q = query.trim().slice(0, 120); if (q.length < 3) throw new Error('Query is too short.'); const errors: string[] = []; const all: Found[] = [];
    const ids = [...new Set(sources)].filter((x) => adapter(x));
    await Promise.all(ids.map(async (id) => { try { all.push(...(await adapter(id)!.search(this.fetcher, q, this.env))); } catch (e: any) { errors.push(`${id}: ${String(e?.message || e).slice(0, 140)}`); } }));
    const results: TechRecord[] = []; for (const r of all.map((x) => evaluate(x)).sort((a, b) => b.score - a.score)) { const id = `${userId.replace(/[^A-Za-z0-9_-]/g, '_')}:${r.source}:${r.name}`.replace(/[^A-Za-z0-9:_.-]/g, '_').slice(0, 150); const cur = (await this.store.get(id))?.value; const rec: TechRecord = cur ? { ...cur, ...r, status: cur.status, approvedBy: cur.approvedBy, pinned: cur.pinned } : { ...r, id, userId, status: 'candidate', foundAt: Date.now(), query: q }; await this.store.put(id, rec, { by: 'discovery', reason: cur ? 'refreshed' : 'found', source: r.url }); results.push(rec); }
    return { results, errors };
  }
  /** Runs a REAL probe query against each source and records the outcome. A source is only "live_verified" after this succeeds with well-formed results. */
  async verifyLive(only?: SourceId[]): Promise<LiveResult[]> {
    const out: LiveResult[] = [];
    for (const a of ADAPTERS.filter((x) => !only || only.includes(x.id))) {
      const t0 = Date.now(); let r: LiveResult;
      try {
        const xs = await a.search(this.fetcher, a.probe, this.env); const wellFormed = xs.length > 0 && xs.every((x) => x.name && /^https?:\/\//.test(x.url) && x.provenance?.status === 200);
        r = { source: a.id, ok: wellFormed, at: Date.now(), ms: Date.now() - t0, count: xs.length, status: wellFormed ? 'live_verified' : 'live_failed', detail: wellFormed ? `${xs.length} well-formed results, first: ${xs[0].name.slice(0, 60)}` : xs.length ? 'results were missing a name, link or a 200 status' : 'the service answered but returned no results for the probe query (response shape may have changed)' };
      } catch (e: any) {
        const unreachable = e instanceof NetworkUnreachable, creds = e instanceof NeedsCredentials;
        r = { source: a.id, ok: false, at: Date.now(), ms: Date.now() - t0, count: 0, status: creds ? 'needs_credentials' : unreachable ? 'unreachable_from_this_host' : 'live_failed', detail: String(e?.message || e).slice(0, 200) };
      }
      await this.live.put(a.id, r, { by: 'verifyLive', reason: r.status }); out.push(r);
    }
    return out;
  }
  /** Honest status per source: only a recent successful live probe counts as operational. */
  async sourceStatus(now = Date.now()) {
    const rows = [];
    for (const a of ADAPTERS) {
      const l = (await this.live.get(a.id))?.value; let status: SourceStatus = l ? l.status : a.needsKey && !this.env[a.needsKey] ? 'needs_credentials' : 'never_tested';
      if (l?.status === 'live_verified' && now - l.at > VERIFY_FRESH_MS) status = 'never_tested';
      rows.push({ id: a.id, label: a.label, host: a.host, kind: a.kind, status, operational: status === 'live_verified', lastTest: l ? { at: l.at, ok: l.ok, ms: l.ms, count: l.count, detail: l.detail } : null });
    }
    return rows;
  }
  async list(userId: string) { return (await this.store.all()).map((x) => x.rec.value).filter((t) => t.userId === userId).sort((a, b) => b.score - a.score); }
  /** Approval records a decision and the exact version the human pinned. It does not install anything. */
  async decide(userId: string, id: string, approve: boolean, by: string, pinned?: string) { const t = (await this.store.get(id))?.value; if (!t || t.userId !== userId) throw new Error('Record not found.'); if (approve && !pinned) throw new Error('Approval needs a pinned version (tag, commit or model revision).'); t.status = approve ? 'approved' : 'rejected'; t.approvedBy = by; t.pinned = approve ? pinned!.slice(0, 80) : undefined; await this.store.put(id, t, { by, reason: approve ? 'approved' : 'rejected' }); return t; }
}
