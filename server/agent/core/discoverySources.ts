/**
 * DISCOVERY SOURCES — one adapter per public source, behind a single fetcher that enforces:
 * an https-only host allowlist, per-host rate limiting, retry with Retry-After/backoff, a response cache, size and time limits, and provenance for every result.
 * Everything returned is untrusted metadata. Nothing here downloads, installs or runs discovered code.
 *
 * A source is only reported "live_verified" when a REAL request to it succeeded and returned well-formed results (see Discovery.verifyLive).
 * Parsers are tested offline against sample payloads; that proves parsing, not that the live service still answers in that shape.
 */
import dns from 'dns/promises';
import net from 'net';
import { classifyError, classifyHttp, invalidResponse, needsCredentials, refineDnsFailure, type Diagnosis, type DiagKind, type ProbeDeps } from './netDiagnose.js';
export type SourceId = 'github' | 'agent-skills' | 'huggingface' | 'arxiv' | 'openalex' | 'semanticscholar' | 'crossref' | 'openreview' | 'zenodo' | 'mcp-registry' | 'modelscope' | 'librariesio' | 'softwareheritage';
export type Kind = 'code' | 'model' | 'paper' | 'dataset' | 'tool' | 'archive';
export interface Found { source: SourceId; kind?: Kind; name: string; url: string; description: string; license: string; stars?: number; downloads?: number; updated?: string; archived?: boolean; provenance?: Provenance }
export interface Provenance { source: SourceId; requestUrl: string; fetchedAt: string; status: number; cached: boolean; attempts: number }

export const HOSTS: Record<string, { minIntervalMs: number }> = {
  'api.github.com': { minIntervalMs: 2200 }, 'huggingface.co': { minIntervalMs: 500 }, 'export.arxiv.org': { minIntervalMs: 3100 }, 'api.openalex.org': { minIntervalMs: 300 },
  'api.semanticscholar.org': { minIntervalMs: 1100 }, 'api.crossref.org': { minIntervalMs: 300 }, 'api2.openreview.net': { minIntervalMs: 500 }, 'zenodo.org': { minIntervalMs: 600 },
  'registry.modelcontextprotocol.io': { minIntervalMs: 300 }, 'www.modelscope.cn': { minIntervalMs: 800 }, 'libraries.io': { minIntervalMs: 1100 }, 'archive.softwareheritage.org': { minIntervalMs: 1000 },
};
const MAX_BYTES = 1_500_000;
/** Per-source request budget per hour (a hard ceiling in addition to the per-host spacing). */
export const HOURLY_QUOTA: Record<string, number> = { default: 300, 'api.github.com': 120, 'export.arxiv.org': 60, 'api.semanticscholar.org': 100 };
export class SourceError extends Error { constructor(message: string, public diagnosis: Diagnosis) { super(message); this.name = 'SourceError'; } }
export class NetworkUnreachable extends SourceError { constructor(host: string, diagnosis: Diagnosis) { super(`Cannot reach ${host}: ${diagnosis.detail}`, diagnosis); this.name = 'NetworkUnreachable'; } }
export class NeedsCredentials extends SourceError { constructor(what: string) { super(`${what} needs an API key that is not configured.`, needsCredentials(what)); this.name = 'NeedsCredentials'; } }
export interface AuditEntry { at: string; source: string; host: string; method: string; path: string; status: number; ms: number; cached: boolean; outcome: DiagKind; bytes: number }

/** Blocks loopback, private, link-local, CGNAT and metadata ranges (IPv4 and IPv6, including IPv4-mapped). */
export function isPrivateAddress(ip: string): boolean {
  const a = ip.toLowerCase().replace(/^\[|\]$/g, ''); const m = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return isPrivateAddress(m[1]);
  if (net.isIPv4(a)) { const [x, y] = a.split('.').map(Number); return x === 10 || x === 127 || x === 0 || (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 100 && y >= 64 && y <= 127) || (x === 192 && y === 0) || (x === 198 && (y === 18 || y === 19)) || x >= 224; }
  if (net.isIPv6(a)) return a === '::1' || a === '::' || /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || /^ff/.test(a);
  return true; // not an IP at all: refuse
}
export interface FetcherOpts { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number; cacheTtlMs?: number; maxRetries?: number; timeoutMs?: number; lookup?: (host: string) => Promise<string[]>; audit?: (e: AuditEntry) => void; probeDeps?: ProbeDeps; skipAddressCheck?: boolean }
export class SourceFetcher {
  private cache = new Map<string, { at: number; body: string; status: number }>(); private last = new Map<string, number>(); private used = new Map<string, number[]>(); private addr = new Map<string, number>(); private ring: AuditEntry[] = [];
  private f: typeof fetch; private sleep: (ms: number) => Promise<void>; private now: () => number; private ttl: number; private retries: number; private timeout: number; private lookup: (h: string) => Promise<string[]>; private sink?: (e: AuditEntry) => void; private pd?: ProbeDeps; private skipAddr: boolean;
  constructor(o: FetcherOpts = {}) {
    this.f = o.fetch || fetch; this.sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))); this.now = o.now || Date.now; this.ttl = o.cacheTtlMs ?? 600_000; this.retries = o.maxRetries ?? 2; this.timeout = o.timeoutMs ?? 12_000;
    this.lookup = o.lookup || (async (h) => (await dns.lookup(h, { all: true })).map((x) => x.address)); this.sink = o.audit; this.pd = o.probeDeps; this.skipAddr = !!o.skipAddressCheck;
  }
  /** The most recent request this fetcher started (used by live tests to record the exact endpoint and status). */
  lastRequest: { url: string; status: number } = { url: '', status: 0 };
  auditLog(n = 100) { return this.ring.slice(-n); }
  private record(e: Omit<AuditEntry, 'at'>) { const x = { at: new Date(this.now()).toISOString(), ...e }; this.ring.push(x); if (this.ring.length > 500) this.ring.shift(); try { this.sink?.(x); } catch { /* audit must never break a request */ } }
  /** SSRF defence for allow-listed hosts: refuse if the name resolves to a private/loopback/metadata address (checked at most every 5 min per host). */
  private async checkAddress(host: string) {
    if (this.skipAddr || this.now() - (this.addr.get(host) || 0) < 300_000) return; let ips: string[] = [];
    try { ips = await this.lookup(host); } catch { return; } // resolution errors are reported (and classified) by the request itself
    if (ips.some(isPrivateAddress)) throw new SourceError(`${host} resolves to a private or loopback address; refused.`, { kind: 'network_policy', stage: 'dns', detail: `${host} → ${ips.slice(0, 3).join(', ')}`, resolution: 'The approved host name resolved to an internal address (possible DNS tampering). Request refused.', retryable: false });
    this.addr.set(host, this.now());
  }
  private quota(host: string) { const lim = HOURLY_QUOTA[host] ?? HOURLY_QUOTA.default; const cutoff = this.now() - 3_600_000; const u = (this.used.get(host) || []).filter((t) => t > cutoff); if (u.length >= lim) throw new SourceError(`${host}: hourly request budget (${lim}) used; try later.`, { kind: 'rate_limited', stage: 'config', detail: `local hourly quota ${lim} reached`, resolution: 'This server limits its own request rate to each source. Wait, or raise HOURLY_QUOTA if you hold a higher API tier.', retryable: true }); u.push(this.now()); this.used.set(host, u); }
  async request(source: SourceId, url: string, init: { method?: string; body?: string; headers?: Record<string, string>; expect?: 'json' | 'xml' } = {}): Promise<{ body: string; prov: Provenance }> {
    let u = new URL(url); if (u.protocol !== 'https:' || !HOSTS[u.hostname]) throw new Error(`Host not on the approved list: ${u.hostname}`); if (u.username || u.password) throw new Error('Credentials in URLs are not allowed.');
    const method = init.method || 'GET'; const key = `${method} ${url} ${init.body || ''}`; const hit = this.cache.get(key); const t0 = this.now(); const home = u.hostname; const expect = init.expect || (source === 'arxiv' ? 'xml' : 'json');
    if (hit && this.now() - hit.at < this.ttl) { this.record({ source, host: home, method, path: u.pathname, status: hit.status, ms: 0, cached: true, outcome: 'ok', bytes: hit.body.length }); return { body: hit.body, prov: { source, requestUrl: url, fetchedAt: new Date(hit.at).toISOString(), status: hit.status, cached: true, attempts: 0 } }; }
    let attempts = 0; let headers = { ...(init.headers || {}) }; let droppedAuth = false; let hops = 0; let cur = url;
    for (;;) {
      u = new URL(cur); this.lastRequest = { url: cur, status: 0 }; await this.checkAddress(u.hostname); const wait = (this.last.get(u.hostname) || 0) + HOSTS[u.hostname].minIntervalMs - this.now(); if (wait > 0) await this.sleep(wait);
      this.last.set(u.hostname, this.now()); attempts++; if (hops === 0) this.quota(u.hostname);
      let r: Response;
      try { r = await this.f(cur, { method, body: init.body, redirect: 'manual', headers: { 'User-Agent': 'PrimePipDiscovery/1.0 (+https://primepipfx.site)', Accept: 'application/json, application/atom+xml', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...headers }, signal: AbortSignal.timeout(this.timeout) }); }
      catch (e: any) {
        let d = classifyError(e); if (d.kind === 'unknown') d = { ...d, kind: 'connection_failed', stage: 'tcp', resolution: 'The request failed before any HTTP answer arrived (no further detail from the runtime). Run the live check from the production host or CI to see the exact stage.', retryable: true }; if (d.kind === 'dns_failure') { const refined = await refineDnsFailure(u.hostname, this.pd).catch(() => null); if (refined && refined.kind === 'network_policy') d = refined; }
        if (d.retryable && d.kind !== 'dns_failure' && attempts <= this.retries) { await this.sleep(400 * 2 ** (attempts - 1)); continue; }
        this.record({ source, host: u.hostname, method, path: u.pathname, status: 0, ms: this.now() - t0, cached: false, outcome: d.kind, bytes: 0 }); throw new NetworkUnreachable(u.hostname, d);
      }
      this.lastRequest.status = r.status;
      // Redirects are followed by hand so every hop is checked against the allow-list; credentials never travel to another host.
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        const loc = r.headers.get('location'); if (!loc || ++hops > 3) throw new SourceError(`${home}: too many or empty redirects.`, invalidResponse('redirect loop or missing Location', r.status)); const next = new URL(loc, cur);
        if (next.protocol !== 'https:' || !HOSTS[next.hostname]) throw new SourceError(`Redirect to a host that is not approved was refused: ${next.hostname}`, { kind: 'network_policy', stage: 'http', httpStatus: r.status, detail: `redirect → ${next.hostname}`, resolution: 'The service redirected outside the approved host list. Refused for safety.', retryable: false });
        if (next.hostname !== u.hostname) { const { Authorization: _a, 'x-api-key': _k, ...rest } = headers; headers = rest; } cur = next.toString(); continue;
      }
      if (r.status === 401 && !droppedAuth && (headers.Authorization || headers['x-api-key'])) { const { Authorization: _a, 'x-api-key': _k, ...rest } = headers; headers = rest; droppedAuth = true; continue; }
      if ((r.status === 429 || r.status === 403 || r.status >= 500) && attempts <= this.retries) {
        const d = classifyHttp(r.status, r.headers); const reset = Number(r.headers.get('x-ratelimit-reset'));
        const waitMs = d.retryAfterSec ? d.retryAfterSec * 1000 : r.status === 403 && d.kind === 'rate_limited' && reset ? Math.max(0, reset * 1000 - this.now()) : r.status === 403 ? -1 : 500 * 2 ** (attempts - 1);
        if (waitMs >= 0) { if (waitMs > 20_000) { this.record({ source, host: u.hostname, method, path: u.pathname, status: r.status, ms: this.now() - t0, cached: false, outcome: 'rate_limited', bytes: 0 }); throw new SourceError(`${u.hostname} rate limit: retry in ${Math.ceil(waitMs / 1000)} s`, { ...d, kind: 'rate_limited' }); } await this.sleep(waitMs); continue; }
      }
      const snippet = r.ok ? '' : (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 100);
      if (!r.ok) { const d = classifyHttp(r.status, r.headers, snippet); this.record({ source, host: u.hostname, method, path: u.pathname, status: r.status, ms: this.now() - t0, cached: false, outcome: d.kind, bytes: 0 }); throw new SourceError(`${u.hostname} answered ${r.status}`, d); }
      const declared = Number(r.headers.get('content-length')); if (declared > MAX_BYTES) throw new SourceError('Response too large.', invalidResponse(`declared ${declared} bytes exceeds the ${MAX_BYTES} limit`, r.status));
      const body = await r.text(); if (body.length > MAX_BYTES) throw new SourceError('Response too large.', invalidResponse(`${body.length} bytes exceeds the ${MAX_BYTES} limit`, r.status));
      const head = body.trimStart().slice(0, 1); const ct = (r.headers.get('content-type') || '').toLowerCase();
      const bad = expect === 'json' ? !(head === '{' || head === '[') || /text\/html/.test(ct) : head !== '<' || /text\/html/.test(ct) && !/<feed|<\?xml/i.test(body.slice(0, 200));
      if (bad) { this.record({ source, host: u.hostname, method, path: u.pathname, status: r.status, ms: this.now() - t0, cached: false, outcome: 'invalid_response', bytes: body.length }); throw new SourceError(`${u.hostname} returned a ${/html/.test(ct) ? 'web page' : 'non-' + expect + ' body'} instead of ${expect.toUpperCase()}.`, invalidResponse(`expected ${expect.toUpperCase()}, got ${ct || 'unknown'} starting "${body.trimStart().slice(0, 30).replace(/\s+/g, ' ')}"`, r.status)); }
      this.cache.set(key, { at: this.now(), body, status: r.status }); if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value as string);
      this.record({ source, host: u.hostname, method, path: u.pathname, status: r.status, ms: this.now() - t0, cached: false, outcome: 'ok', bytes: body.length });
      return { body, prov: { source, requestUrl: url, fetchedAt: new Date(this.now()).toISOString(), status: r.status, cached: false, attempts } };
    }
  }
}

// ---- parsers (pure; unit-tested offline) ----
const s = (v: unknown, n = 240) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : undefined; };
const tag = (e: string, t: string) => new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(e)?.[1];
const okUrl = (u: string) => /^https?:\/\//i.test(u);
const clean = (xs: Found[]) => xs.filter((x) => x.name && okUrl(x.url));

export const parse = {
  github: (t: string, src: SourceId = 'github'): Found[] => clean((JSON.parse(t).items || []).map((i: any) => ({ source: src, kind: 'code' as Kind, name: s(i.full_name, 120), url: s(i.html_url, 300), description: s(i.description), license: s(i.license?.spdx_id || 'unknown', 40), stars: num(i.stargazers_count), updated: s(i.pushed_at || i.updated_at, 30), archived: !!i.archived }))),
  huggingface: (t: string): Found[] => { const j = JSON.parse(t); return clean((Array.isArray(j) ? j : []).map((m: any) => ({ source: 'huggingface' as const, kind: 'model' as Kind, name: s(m.id || m.modelId, 120), url: `https://huggingface.co/${s(m.id || m.modelId, 120)}`, description: (m.tags || []).slice(0, 8).join(', '), license: s(((m.tags || []).find((x: string) => /^license:/.test(x)) || 'license:unknown').slice(8), 40), downloads: num(m.downloads), stars: num(m.likes), updated: s(m.lastModified, 30) }))); },
  arxiv: (x: string): Found[] => clean(x.split('<entry>').slice(1).map((e) => ({ source: 'arxiv' as const, kind: 'paper' as Kind, name: s(tag(e, 'title'), 200), url: s(tag(e, 'id'), 200), description: s(tag(e, 'summary')), license: 'unknown', updated: s(tag(e, 'updated'), 30) }))),
  openalex: (t: string): Found[] => clean((JSON.parse(t).results || []).map((w: any) => ({ source: 'openalex' as const, kind: 'paper' as Kind, name: s(w.display_name || w.title, 200), url: s(w.doi || w.id, 300), description: s(`${w.publication_year || ''} · cited ${w.cited_by_count ?? 0} times`), license: s(w.primary_location?.license || w.open_access?.oa_status || 'unknown', 40), stars: num(w.cited_by_count), updated: s(w.updated_date || w.publication_date, 30) }))),
  semanticscholar: (t: string): Found[] => clean((JSON.parse(t).data || []).map((p: any) => ({ source: 'semanticscholar' as const, kind: 'paper' as Kind, name: s(p.title, 200), url: s(p.url, 300), description: s(p.abstract || `${p.year || ''} ${p.venue || ''}`), license: 'unknown', stars: num(p.citationCount), updated: p.year ? `${p.year}-01-01` : undefined }))),
  crossref: (t: string): Found[] => clean(((JSON.parse(t).message || {}).items || []).map((w: any) => ({ source: 'crossref' as const, kind: 'paper' as Kind, name: s((w.title || [])[0], 200), url: s(w.URL, 300), description: s(`${(w['container-title'] || [])[0] || ''} · ${w.publisher || ''}`), license: 'unknown', stars: num(w['is-referenced-by-count']), updated: s((w.indexed || {})['date-time'], 30) }))),
  openreview: (t: string): Found[] => clean((JSON.parse(t).notes || []).map((n: any) => ({ source: 'openreview' as const, kind: 'paper' as Kind, name: s(n.content?.title?.value || n.content?.title, 200), url: `https://openreview.net/forum?id=${s(n.forum || n.id, 40)}`, description: s(n.content?.abstract?.value || n.content?.abstract), license: 'unknown', updated: n.mdate ? new Date(n.mdate).toISOString() : undefined }))),
  zenodo: (t: string): Found[] => clean(((JSON.parse(t).hits || {}).hits || []).map((h: any) => ({ source: 'zenodo' as const, kind: (h.metadata?.resource_type?.type === 'software' ? 'code' : 'dataset') as Kind, name: s(h.metadata?.title, 200), url: s(h.links?.self_html || h.links?.html, 300), description: s(String(h.metadata?.description || '').replace(/<[^>]+>/g, ' ')), license: s(h.metadata?.license?.id || 'unknown', 40), downloads: num(h.stats?.downloads), updated: s(h.updated, 30) }))),
  mcp: (t: string): Found[] => { const j = JSON.parse(t); const list: any[] = j.servers || j.items || (Array.isArray(j) ? j : []); return clean(list.map((e: any) => { const v = e.server || e; return { source: 'mcp-registry' as const, kind: 'tool' as Kind, name: s(v.name, 120), url: s(v.repository?.url || v.websiteUrl || v.website_url || `https://registry.modelcontextprotocol.io/v0/servers?search=${encodeURIComponent(s(v.name, 80))}`, 300), description: s(v.description), license: 'unknown', updated: s(e._meta?.['io.modelcontextprotocol.registry/official']?.updatedAt || e.updated_at, 30) }; })); },
  modelscope: (t: string): Found[] => { const m = (((JSON.parse(t).Data || {}).Model || {}).Models || []) as any[]; return clean(m.map((x) => ({ source: 'modelscope' as const, kind: 'model' as Kind, name: s(`${x.Path || ''}/${x.Name || ''}`.replace(/^\//, ''), 120), url: `https://www.modelscope.cn/models/${s(x.Path, 60)}/${s(x.Name, 60)}`, description: s(x.Description || x.ChineseName), license: s(x.License || 'unknown', 40), downloads: num(x.Downloads), stars: num(x.Stars), updated: x.LastUpdatedTime ? new Date(x.LastUpdatedTime * 1000).toISOString() : undefined }))); },
  librariesio: (t: string): Found[] => clean((Array.isArray(JSON.parse(t)) ? JSON.parse(t) : []).map((p: any) => ({ source: 'librariesio' as const, kind: 'code' as Kind, name: s(`${p.platform}:${p.name}`, 120), url: s(p.package_manager_url || p.repository_url || p.homepage, 300), description: s(p.description), license: s(p.licenses || 'unknown', 40), stars: num(p.stars), updated: s(p.latest_release_published_at, 30) }))),
  softwareheritage: (t: string): Found[] => clean((Array.isArray(JSON.parse(t)) ? JSON.parse(t) : []).map((o: any) => ({ source: 'softwareheritage' as const, kind: 'archive' as Kind, name: s(o.url, 200), url: s(o.url, 300), description: 'Archived origin (existence and provenance only; no licence or maintenance data)', license: 'unknown' }))),
};

// ---- adapters ----
export interface Adapter { id: SourceId; host: string; label: string; kind: Kind; needsKey?: string; probe: string; search(f: SourceFetcher, q: string, env: Record<string, string | undefined>): Promise<Found[]> }
const E = encodeURIComponent;
const withProv = (xs: Found[], prov: Provenance) => xs.map((x) => ({ ...x, provenance: prov }));
export const ADAPTERS: Adapter[] = [
  { id: 'github', host: 'api.github.com', label: 'GitHub repositories', kind: 'code', probe: 'speech synthesis', async search(f, q, env) { const r = await f.request('github', `https://api.github.com/search/repositories?q=${E(q)}&sort=stars&per_page=8`, { headers: env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {} }); return withProv(parse.github(r.body), r.prov); } },
  { id: 'agent-skills', host: 'api.github.com', label: 'Agent Skills (GitHub topic)', kind: 'tool', probe: 'skills', async search(f, q, env) { const r = await f.request('agent-skills', `https://api.github.com/search/repositories?q=${E(q + ' topic:agent-skills')}&sort=stars&per_page=8`, { headers: env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {} }); return withProv(parse.github(r.body, 'agent-skills').map((x) => ({ ...x, kind: 'tool' as Kind })), r.prov); } },
  { id: 'huggingface', host: 'huggingface.co', label: 'Hugging Face models', kind: 'model', probe: 'whisper', async search(f, q) { const r = await f.request('huggingface', `https://huggingface.co/api/models?search=${E(q)}&sort=downloads&limit=8`); return withProv(parse.huggingface(r.body), r.prov); } },
  { id: 'arxiv', host: 'export.arxiv.org', label: 'arXiv papers', kind: 'paper', probe: 'singing voice synthesis', async search(f, q) { const r = await f.request('arxiv', `https://export.arxiv.org/api/query?search_query=all:${E(q)}&max_results=6&sortBy=relevance`); return withProv(parse.arxiv(r.body), r.prov); } },
  { id: 'openalex', host: 'api.openalex.org', label: 'OpenAlex works', kind: 'paper', probe: 'speech synthesis', async search(f, q, env) { const r = await f.request('openalex', `https://api.openalex.org/works?search=${E(q)}&per-page=6${env.OPENALEX_MAILTO ? `&mailto=${E(env.OPENALEX_MAILTO)}` : ''}`); return withProv(parse.openalex(r.body), r.prov); } },
  { id: 'semanticscholar', host: 'api.semanticscholar.org', label: 'Semantic Scholar papers', kind: 'paper', probe: 'diffusion models', async search(f, q, env) { const r = await f.request('semanticscholar', `https://api.semanticscholar.org/graph/v1/paper/search?query=${E(q)}&limit=6&fields=title,url,abstract,year,venue,citationCount`, { headers: env.S2_API_KEY ? { 'x-api-key': env.S2_API_KEY } : {} }); return withProv(parse.semanticscholar(r.body), r.prov); } },
  { id: 'crossref', host: 'api.crossref.org', label: 'Crossref works', kind: 'paper', probe: 'speech synthesis', async search(f, q, env) { const r = await f.request('crossref', `https://api.crossref.org/works?query=${E(q)}&rows=6${env.OPENALEX_MAILTO ? `&mailto=${E(env.OPENALEX_MAILTO)}` : ''}`); return withProv(parse.crossref(r.body), r.prov); } },
  { id: 'openreview', host: 'api2.openreview.net', label: 'OpenReview submissions', kind: 'paper', probe: 'diffusion', async search(f, q) { const r = await f.request('openreview', `https://api2.openreview.net/notes/search?term=${E(q)}&content=all&source=all&limit=6`); return withProv(parse.openreview(r.body), r.prov); } },
  { id: 'zenodo', host: 'zenodo.org', label: 'Zenodo records', kind: 'dataset', probe: 'speech dataset', async search(f, q) { const r = await f.request('zenodo', `https://zenodo.org/api/records?q=${E(q)}&size=6&sort=bestmatch`); return withProv(parse.zenodo(r.body), r.prov); } },
  { id: 'mcp-registry', host: 'registry.modelcontextprotocol.io', label: 'MCP Registry servers', kind: 'tool', probe: 'github', async search(f, q) { const r = await f.request('mcp-registry', `https://registry.modelcontextprotocol.io/v0/servers?search=${E(q)}&limit=8`); return withProv(parse.mcp(r.body), r.prov); } },
  { id: 'modelscope', host: 'www.modelscope.cn', label: 'ModelScope models', kind: 'model', probe: 'speech', async search(f, q) { const r = await f.request('modelscope', 'https://www.modelscope.cn/api/v1/dolphin/models', { method: 'PUT', body: JSON.stringify({ PageSize: 8, PageNumber: 1, SortBy: 'Default', Target: '', SingleCriterion: [], Name: q }) }); return withProv(parse.modelscope(r.body), r.prov); } },
  { id: 'librariesio', host: 'libraries.io', label: 'Libraries.io packages', kind: 'code', needsKey: 'LIBRARIES_IO_API_KEY', probe: 'sympy', async search(f, q, env) { if (!env.LIBRARIES_IO_API_KEY) throw new NeedsCredentials('Libraries.io'); const r = await f.request('librariesio', `https://libraries.io/api/search?q=${E(q)}&per_page=8&api_key=${E(env.LIBRARIES_IO_API_KEY)}`); return withProv(parse.librariesio(r.body), { ...r.prov, requestUrl: r.prov.requestUrl.replace(/api_key=[^&]+/, 'api_key=***') }); } },
  { id: 'softwareheritage', host: 'archive.softwareheritage.org', label: 'Software Heritage archive', kind: 'archive', probe: 'piper', async search(f, q) { const r = await f.request('softwareheritage', `https://archive.softwareheritage.org/api/1/origin/search/${E(q)}/?limit=8`); return withProv(parse.softwareheritage(r.body), r.prov); } },
];
/** What each source needs, stated plainly (shown in the live-test record). */
export const AUTH: Record<SourceId, string> = {
  github: 'optional: GITHUB_TOKEN raises 60/h to 5000/h', 'agent-skills': 'optional: GITHUB_TOKEN raises 60/h to 5000/h', huggingface: 'none for public model search (HF token raises limits)', arxiv: 'none (max 1 request per 3 s)', openalex: 'optional: OPENALEX_MAILTO (polite pool)',
  semanticscholar: 'optional: S2_API_KEY (shared pool is rate-limited)', crossref: 'optional: OPENALEX_MAILTO (polite pool)', openreview: 'none for public notes', zenodo: 'none for public records (token raises limits)', 'mcp-registry': 'none', modelscope: 'none for public listing', librariesio: 'REQUIRED: LIBRARIES_IO_API_KEY (free key)', softwareheritage: 'none (anonymous rate limit applies)',
};
export const adapter = (id: string) => ADAPTERS.find((a) => a.id === id);
