import { VersionedStore, type Kv } from './persist.js';

/**
 * TECHNOLOGY DISCOVERY — searches approved public sources and RANKS what it finds. It never downloads, installs or runs anything.
 * Every result is untrusted metadata. A human must approve a record before anything is pinned or installed (outside this module).
 */
const HOSTS = new Set(['api.github.com', 'huggingface.co', 'export.arxiv.org', 'api.openalex.org', 'api.semanticscholar.org']);
const PERMISSIVE = /^(mit|apache-2\.0|bsd-2-clause|bsd-3-clause|isc|mpl-2\.0|unlicense|cc0-1\.0|openrail\+*|bigscience-openrail-m|cc-by-4\.0)$/i;
const RESTRICTED = /^(gpl|agpl|lgpl|cc-by-nc|cc-by-sa|other|unknown|noassertion|proprietary)/i;
export interface Found { source: 'github' | 'huggingface' | 'arxiv' | 'openalex'; name: string; url: string; description: string; license: string; stars?: number; downloads?: number; updated?: string; archived?: boolean }
export interface Evaluation extends Found { score: number; licenseVerdict: 'permissive' | 'restricted' | 'unknown'; maintenance: 'active' | 'stale' | 'unknown'; flags: string[] }
export interface TechRecord extends Evaluation { id: string; userId: string; status: 'candidate' | 'approved' | 'rejected'; approvedBy?: string; pinned?: string; foundAt: number; query: string }

async function get(f: typeof fetch, url: string): Promise<string> {
  const u = new URL(url); if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw new Error(`Host not on the approved list: ${u.hostname}`);
  const r = await f(url, { headers: { 'User-Agent': 'PrimePipDiscovery/1.0', Accept: 'application/json, application/atom+xml' }, signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error(`${u.hostname} answered ${r.status}`);
  const t = await r.text(); if (t.length > 1_500_000) throw new Error('Response too large.'); return t;
}
export async function searchGitHub(q: string, f: typeof fetch = fetch): Promise<Found[]> {
  const j = JSON.parse(await get(f, `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=8`));
  return (j.items || []).map((i: any) => ({ source: 'github' as const, name: String(i.full_name), url: String(i.html_url), description: String(i.description || '').slice(0, 240), license: String(i.license?.spdx_id || 'unknown'), stars: Number(i.stargazers_count) || 0, updated: i.pushed_at, archived: !!i.archived }));
}
export async function searchHuggingFace(q: string, f: typeof fetch = fetch): Promise<Found[]> {
  const j = JSON.parse(await get(f, `https://huggingface.co/api/models?search=${encodeURIComponent(q)}&sort=downloads&limit=8`));
  return (Array.isArray(j) ? j : []).map((m: any) => ({ source: 'huggingface' as const, name: String(m.id), url: `https://huggingface.co/${m.id}`, description: (m.tags || []).slice(0, 8).join(', '), license: String((m.tags || []).find((t: string) => t.startsWith('license:'))?.slice(8) || 'unknown'), downloads: Number(m.downloads) || 0, updated: m.lastModified }));
}
export async function searchArxiv(q: string, f: typeof fetch = fetch): Promise<Found[]> {
  const x = await get(f, `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&max_results=6&sortBy=relevance`); const out: Found[] = [];
  for (const e of x.split('<entry>').slice(1)) { const t = /<title>([\s\S]*?)<\/title>/.exec(e)?.[1], id = /<id>([\s\S]*?)<\/id>/.exec(e)?.[1], s = /<summary>([\s\S]*?)<\/summary>/.exec(e)?.[1], up = /<updated>([\s\S]*?)<\/updated>/.exec(e)?.[1]; if (t && id) out.push({ source: 'arxiv', name: t.replace(/\s+/g, ' ').trim().slice(0, 160), url: id.trim(), description: (s || '').replace(/\s+/g, ' ').trim().slice(0, 240), license: 'paper (not code)', updated: up }); }
  return out;
}
export function evaluate(f: Found, now = Date.now()): Evaluation {
  const flags: string[] = []; const lic = f.license.toLowerCase();
  const licenseVerdict = f.source === 'arxiv' ? 'unknown' : PERMISSIVE.test(lic) ? 'permissive' : RESTRICTED.test(lic) || lic === '' ? 'restricted' : 'unknown';
  if (licenseVerdict !== 'permissive' && f.source !== 'arxiv') flags.push(`licence "${f.license}" needs a manual check before use (model weights can have a different licence from the code)`);
  const ageDays = f.updated ? (now - Date.parse(f.updated)) / 86_400_000 : NaN; const maintenance = Number.isNaN(ageDays) ? 'unknown' : ageDays < 365 ? 'active' : 'stale';
  if (maintenance === 'stale') flags.push('no update in over a year'); if (f.archived) flags.push('repository is archived');
  if (f.source === 'huggingface') flags.push('model weights: check size and hardware needs before any download');
  const pop = Math.log10(1 + (f.stars || 0) + (f.downloads || 0) / 100) / 5;
  const score = Math.max(0, Math.min(1, 0.35 * (licenseVerdict === 'permissive' ? 1 : licenseVerdict === 'unknown' ? 0.4 : 0.1) + 0.3 * (maintenance === 'active' ? 1 : maintenance === 'unknown' ? 0.4 : 0.1) + 0.35 * Math.min(1, pop)) - (f.archived ? 0.3 : 0));
  return { ...f, score: +score.toFixed(3), licenseVerdict, maintenance, flags };
}
export class Discovery {
  private store: VersionedStore<TechRecord>;
  constructor(kv: Kv, private f: typeof fetch = fetch) { this.store = new VersionedStore<TechRecord>(kv, 'tech'); }
  async search(userId: string, query: string, sources: Array<'github' | 'huggingface' | 'arxiv'> = ['github', 'huggingface', 'arxiv']): Promise<{ results: TechRecord[]; errors: string[] }> {
    const q = query.trim().slice(0, 120); if (q.length < 3) throw new Error('Query is too short.'); const errors: string[] = []; const all: Found[] = [];
    await Promise.all(sources.map(async (s) => { try { all.push(...(await (s === 'github' ? searchGitHub : s === 'huggingface' ? searchHuggingFace : searchArxiv)(q, this.f))); } catch (e: any) { errors.push(`${s}: ${String(e?.message || e).slice(0, 120)}`); } }));
    const results: TechRecord[] = []; for (const r of all.map((x) => evaluate(x)).sort((a, b) => b.score - a.score)) { const id = `${userId.replace(/[^A-Za-z0-9_-]/g, '_')}:${r.source}:${r.name}`.replace(/[^A-Za-z0-9:_.-]/g, '_').slice(0, 150); const cur = (await this.store.get(id))?.value; const rec: TechRecord = cur ? { ...cur, ...r, status: cur.status, approvedBy: cur.approvedBy, pinned: cur.pinned } : { ...r, id, userId, status: 'candidate', foundAt: Date.now(), query: q }; await this.store.put(id, rec, { by: 'discovery', reason: cur ? 'refreshed' : 'found', source: r.url }); results.push(rec); }
    return { results, errors };
  }
  async list(userId: string) { return (await this.store.all()).map((x) => x.rec.value).filter((t) => t.userId === userId).sort((a, b) => b.score - a.score); }
  /** Approval records a decision and the exact version the human pinned. It does not install anything. */
  async decide(userId: string, id: string, approve: boolean, by: string, pinned?: string) { const t = (await this.store.get(id))?.value; if (!t || t.userId !== userId) throw new Error('Record not found.'); if (approve && !pinned) throw new Error('Approval needs a pinned version (tag, commit or model revision).'); t.status = approve ? 'approved' : 'rejected'; t.approvedBy = by; t.pinned = approve ? pinned!.slice(0, 80) : undefined; await this.store.put(id, t, { by, reason: approve ? 'approved' : 'rejected' }); return t; }
}
