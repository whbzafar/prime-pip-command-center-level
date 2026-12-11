import { describe, it, expect } from 'vitest';
import { SourceFetcher, NetworkUnreachable, parse, ADAPTERS, HOSTS } from './discoverySources';
import { Discovery } from './discovery';
import { MemKv } from './persist';

// These tests prove PARSING, RATE LIMITING, RETRY, CACHING and PROVENANCE against sample payloads.
// They do NOT prove a live service still answers in this shape: that is what discovery.live.test.ts and Discovery.verifyLive are for.
const resp = (body: string, status = 200, headers: Record<string, string> = {}) => new Response(body, { status, headers });
const clock = () => { let t = 1_000_000; const sleeps: number[] = []; return { now: () => t, sleep: async (ms: number) => { sleeps.push(ms); t += ms; }, sleeps, tick: (ms: number) => { t += ms; } }; };

describe('parsers (sample payloads in each service\'s documented shape)', () => {
  it('github / agent-skills', () => { const r = parse.github(JSON.stringify({ items: [{ full_name: 'a/b', html_url: 'https://github.com/a/b', description: 'd', license: { spdx_id: 'MIT' }, stargazers_count: 5, pushed_at: '2026-01-01T00:00:00Z', archived: false }] }), 'agent-skills'); expect(r[0]).toMatchObject({ source: 'agent-skills', name: 'a/b', license: 'MIT', stars: 5 }); });
  it('huggingface', () => { const r = parse.huggingface(JSON.stringify([{ id: 'o/m', tags: ['license:apache-2.0', 'tts'], downloads: 9, likes: 2, lastModified: '2026-02-01T00:00:00Z' }])); expect(r[0]).toMatchObject({ name: 'o/m', license: 'apache-2.0', downloads: 9 }); });
  it('arxiv atom', () => { expect(parse.arxiv('<feed><entry><id>http://arxiv.org/abs/1</id><title>T</title><summary> s </summary><updated>2025-01-01</updated></entry></feed>')[0]).toMatchObject({ name: 'T', kind: 'paper' }); });
  it('openalex', () => { expect(parse.openalex(JSON.stringify({ results: [{ display_name: 'W', id: 'https://openalex.org/W1', publication_year: 2024, cited_by_count: 3 }] }))[0]).toMatchObject({ name: 'W', stars: 3 }); });
  it('semantic scholar', () => { expect(parse.semanticscholar(JSON.stringify({ data: [{ title: 'P', url: 'https://www.semanticscholar.org/paper/x', abstract: 'a', year: 2023, citationCount: 7 }] }))[0]).toMatchObject({ name: 'P', stars: 7 }); });
  it('crossref', () => { expect(parse.crossref(JSON.stringify({ message: { items: [{ title: ['C'], URL: 'https://doi.org/10.1/x', publisher: 'Pub', 'is-referenced-by-count': 4 }] } }))[0]).toMatchObject({ name: 'C', stars: 4 }); });
  it('openreview (v2 value-wrapped and plain fields)', () => { expect(parse.openreview(JSON.stringify({ notes: [{ forum: 'abc', content: { title: { value: 'O' }, abstract: { value: 'x' } } }, { id: 'def', content: { title: 'P2' } }] })).map((x) => x.name)).toEqual(['O', 'P2']); });
  it('zenodo', () => { expect(parse.zenodo(JSON.stringify({ hits: { hits: [{ metadata: { title: 'Z', description: '<p>hi</p>', license: { id: 'cc-by-4.0' }, resource_type: { type: 'dataset' } }, links: { self_html: 'https://zenodo.org/records/1' }, stats: { downloads: 3 } }] } }))[0]).toMatchObject({ name: 'Z', kind: 'dataset', license: 'cc-by-4.0', description: 'hi' }); });
  it('mcp registry (wrapped and flat entries)', () => { const r = parse.mcp(JSON.stringify({ servers: [{ server: { name: 'io.x/y', description: 'd', repository: { url: 'https://github.com/x/y' } } }, { name: 'io.z/w', description: 'e' }] })); expect(r.map((x) => x.name)).toEqual(['io.x/y', 'io.z/w']); expect(r[0].url).toBe('https://github.com/x/y'); });
  it('modelscope', () => { expect(parse.modelscope(JSON.stringify({ Data: { Model: { Models: [{ Path: 'iic', Name: 'cosyvoice', Description: 'tts', License: 'Apache License 2.0', Downloads: 10 }] } } }))[0]).toMatchObject({ name: 'iic/cosyvoice', downloads: 10 }); });
  it('libraries.io and software heritage', () => { expect(parse.librariesio(JSON.stringify([{ platform: 'Pypi', name: 'sympy', package_manager_url: 'https://pypi.org/project/sympy', licenses: 'BSD-3-Clause', stars: 99 }]))[0].name).toBe('Pypi:sympy'); expect(parse.softwareheritage(JSON.stringify([{ url: 'https://github.com/x/y' }]))[0].kind).toBe('archive'); });
  it('drops entries without a name or an http(s) link, never throws on empty', () => { expect(parse.github(JSON.stringify({ items: [{ full_name: '', html_url: 'javascript:alert(1)' }, { full_name: 'a/b', html_url: 'javascript:alert(1)' }] }))).toEqual([]); expect(parse.zenodo('{}')).toEqual([]); });
  it('every adapter has a host that the fetcher allows', () => { for (const a of ADAPTERS) expect(HOSTS[a.host], a.id).toBeTruthy(); expect(ADAPTERS.map((a) => a.id).length).toBe(13); });
});

describe('SourceFetcher', () => {
  it('refuses non-https and unlisted hosts', async () => {
    const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => resp('{}')) as any });
    await expect(f.request('github', 'http://api.github.com/x')).rejects.toThrow(/approved/); await expect(f.request('github', 'https://evil.example/x')).rejects.toThrow(/approved/);
  });
  it('spaces requests to one host by its minimum interval and records provenance', async () => {
    const c = clock(); const f = new SourceFetcher({ fetch: (async () => resp('<feed></feed>')) as any, sleep: c.sleep, now: c.now, cacheTtlMs: 0, skipAddressCheck: true });
    await f.request('arxiv', 'https://export.arxiv.org/api/query?a=1'); const r = await f.request('arxiv', 'https://export.arxiv.org/api/query?a=2');
    expect(c.sleeps.length).toBe(1); expect(c.sleeps[0]).toBeGreaterThanOrEqual(3000); expect(r.prov).toMatchObject({ source: 'arxiv', status: 200, cached: false, attempts: 1 }); expect(new Date(r.prov.fetchedAt).getTime()).toBeGreaterThan(0);
  });
  it('retries 429 honouring Retry-After, then succeeds', async () => {
    const c = clock(); let n = 0; const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => (++n < 3 ? resp('', 429, { 'retry-after': '2' }) : resp('{"ok":1}'))) as any, sleep: c.sleep, now: c.now });
    const r = await f.request('crossref', 'https://api.crossref.org/works?query=x'); expect(r.prov.attempts).toBe(3); expect(c.sleeps.filter((s) => s === 2000).length).toBe(2);
  });
  it('waits for a GitHub rate-limit reset when it is short, refuses when it is long', async () => {
    const c = clock(); let n = 0; const soon = String(Math.floor((c.now() + 5000) / 1000)); const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => (++n < 2 ? resp('', 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': soon }) : resp('{}'))) as any, sleep: c.sleep, now: c.now });
    await expect(f.request('github', 'https://api.github.com/search/repositories?q=a')).resolves.toBeTruthy();
    const far = String(Math.floor((c.now() + 600_000) / 1000)); const g = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => resp('', 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': far })) as any, sleep: c.sleep, now: c.now });
    await expect(g.request('github', 'https://api.github.com/search/repositories?q=b')).rejects.toThrow(/rate limit/);
  });
  it('retries once WITHOUT credentials when a token is rejected (401), so a stale key cannot break public search', async () => {
    const seen: Array<string | undefined> = []; const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async (_u: string, i: any) => { seen.push(i.headers.Authorization); return i.headers.Authorization ? resp('{"message":"Bad credentials"}', 401) : resp('{"items":[]}'); }) as any, sleep: async () => {} });
    const r = await f.request('github', 'https://api.github.com/search/repositories?q=a', { headers: { Authorization: 'Bearer stale' } }); expect(seen).toEqual(['Bearer stale', undefined]); expect(r.prov.status).toBe(200);
  });
  it('serves repeat requests from cache and says so in the provenance', async () => {
    const c = clock(); let n = 0; const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => { n++; return resp('{}'); }) as any, sleep: c.sleep, now: c.now });
    await f.request('zenodo', 'https://zenodo.org/api/records?q=a'); const r = await f.request('zenodo', 'https://zenodo.org/api/records?q=a'); expect(n).toBe(1); expect(r.prov.cached).toBe(true);
    c.tick(11 * 60_000); await f.request('zenodo', 'https://zenodo.org/api/records?q=a'); expect(n).toBe(2);
  });
  it('reports an unreachable host distinctly after retries, and bounds response size', async () => {
    const c = clock(); const f = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); }) as any, sleep: c.sleep, now: c.now });
    await expect(f.request('openalex', 'https://api.openalex.org/works?search=a')).rejects.toBeInstanceOf(NetworkUnreachable);
    const big = new SourceFetcher({ skipAddressCheck: true, fetch: (async () => resp('x'.repeat(1_600_000))) as any, sleep: c.sleep, now: c.now }); await expect(big.request('openalex', 'https://api.openalex.org/works?search=b')).rejects.toThrow(/too large/);
  });
});

describe('Discovery.verifyLive / sourceStatus (honest operational status)', () => {
  const sample: Record<string, string> = {
    'api.github.com': JSON.stringify({ items: [{ full_name: 'a/b', html_url: 'https://github.com/a/b', license: { spdx_id: 'MIT' } }] }),
    'huggingface.co': JSON.stringify([{ id: 'o/m', tags: [] }]),
  };
  it('marks reachable+well-formed sources live_verified, unreachable ones unreachable, keyed ones needs_credentials, and everything else never_tested', async () => {
    const c = clock(); const f = (async (u: string) => { const h = new URL(u).hostname; if (sample[h]) return resp(sample[h]); throw new TypeError('fetch failed'); }) as any;
    const d = new Discovery(new MemKv(), f, {}, new SourceFetcher({ skipAddressCheck: true, fetch: f, sleep: c.sleep, now: c.now, maxRetries: 0 }));
    expect((await d.sourceStatus()).find((s) => s.id === 'github')!.status).toBe('never_tested');
    const res = await d.verifyLive(['github', 'huggingface', 'arxiv', 'librariesio']);
    const by = Object.fromEntries(res.map((r) => [r.source, r.status]));
    expect(by).toEqual({ github: 'live_verified', huggingface: 'live_verified', arxiv: 'unreachable_from_this_host', librariesio: 'needs_credentials' });
    const st = await d.sourceStatus(); expect(st.find((s) => s.id === 'github')!.operational).toBe(true); expect(st.find((s) => s.id === 'arxiv')!.operational).toBe(false); expect(st.find((s) => s.id === 'openalex')!.status).toBe('never_tested');
    expect((await d.sourceStatus(Date.now() + 8 * 86_400_000)).find((s) => s.id === 'github')!.status).toBe('never_tested'); // a stale pass no longer counts
  });
  it('an answer with no usable results is live_failed, not verified', async () => {
    const f = (async () => resp('{"items":[]}')) as any; const d = new Discovery(new MemKv(), f, {}, new SourceFetcher({ skipAddressCheck: true, fetch: f, sleep: async () => {} }));
    expect((await d.verifyLive(['github']))[0]).toMatchObject({ ok: false, status: 'live_failed' });
  });
  it('searching several sources collects per-source errors without failing the rest, and attaches provenance', async () => {
    const f = (async (u: string) => { if (new URL(u).hostname === 'api.github.com') return resp(sample['api.github.com']); throw new TypeError('fetch failed'); }) as any;
    const d = new Discovery(new MemKv(), f, {}, new SourceFetcher({ skipAddressCheck: true, fetch: f, sleep: async () => {}, maxRetries: 0 })); const r = await d.search('u', 'speech model', ['github', 'openalex']);
    expect(r.results.length).toBe(1); expect(r.results[0].provenance).toMatchObject({ source: 'github', status: 200, cached: false }); expect(r.errors[0]).toMatch(/^openalex: Cannot reach api.openalex.org/);
  });
});
