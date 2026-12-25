#!/usr/bin/env node
// Probes a live deployment and reports which features are actually live. Public endpoints only, no credentials.
// Usage: node scripts/prod-verify.mjs https://primepipfx.site out/prod-check.json [expected-sha]
import fs from 'node:fs';
import path from 'node:path';

const base = (process.argv[2] || 'https://primepipfx.site').replace(/\/+$/, ''); const out = process.argv[3] || 'out/prod-check.json'; const sha = process.argv[4] || ''; const light = process.argv[5] === 'light'; // light: version, pages and routes only, nothing that makes the small server work hard
const get = async (p, init = {}) => { const t0 = Date.now(); try { const r = await fetch(base + p, { redirect: 'follow', signal: AbortSignal.timeout(60_000), ...init }); const body = await r.text(); return { status: r.status, ms: Date.now() - t0, body, type: r.headers.get('content-type') || '' }; } catch (e) { return { status: 0, ms: Date.now() - t0, body: '', error: String(e?.cause?.code || e?.message || e) }; } };
// The build the site serves, compared with the newest published one.
const readJson = async (u) => { try { return await (await fetch(u, { signal: AbortSignal.timeout(20_000), cache: 'no-store' })).json(); } catch { return {}; } };
const repo = process.env.GITHUB_REPOSITORY || 'whbzafar/prime-pip-command-center-level';
const version = { live: (await readJson(`${base}/version.json?t=${Date.now()}`)).build ?? null, published: (await readJson(`https://raw.githubusercontent.com/${repo}/render-deploy/dist/version.json`)).build ?? null };
version.newest = !!version.live && version.live === version.published;
// Markers that only exist once a given commit is live (newest first).
const MARKERS = [
  ['a014035 Singer (sung vocals)', 'Sing it: add a sung vocal'],
  ['a78fc9d Ask Prime, Image/Music makers, maths', 'Ask Prime anything'],
  ['a8443c5 learning loop', 'Learning from its own results'],
  ['e3f0f80 Prime Media (3D files, MP4 video)', 'real 3D model files and MP4 videos'],
  ['6296326 Prime Companion (My Computer)', 'let Prime work on your own laptop'],
  ['7726fd1 Prime Builder + multi-model brain', 'tested in a real browser'],
];
const report = { checkedAt: new Date().toISOString(), base, workflowSha: sha, version, pages: {}, api: {}, bundle: {}, live: [], notLive: [] };
const home = await get('/'); report.pages['/'] = { status: home.status, ms: home.ms, error: home.error };
const assets = new Set([...home.body.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])); const seen = new Set(); let js = '';
while (!light && assets.size && seen.size < 120) { const a = [...assets][0]; assets.delete(a); if (seen.has(a)) continue; seen.add(a); const r = await get(a); if (r.status !== 200) continue; js += r.body; for (const m of r.body.matchAll(/["'(/](assets\/[A-Za-z0-9._-]+\.js)["')]/g)) { const p = `/${m[1]}`; if (!seen.has(p)) assets.add(p); } }
report.bundle = { scripts: seen.size, bytes: js.length };
if (!light) for (const [label, text] of MARKERS) (js.includes(text) ? report.live : report.notLive).push(label);
for (const p of ['/api/health', ...(light ? [] : ['/api/health/pdf', '/api/health/media']), '/companion/prime-companion.mjs', '/fonts/pdf/SHA256SUMS.txt']) { const r = await get(p); report.pages[p] = { status: r.status, ms: r.ms, type: r.type, error: r.error, sample: r.body.replace(/\s+/g, ' ').slice(0, p.startsWith('/api/health/') ? 1500 : 160) }; }
// Unauthenticated calls: 401/403 means the route exists on the live server, 404 means that code is not deployed yet.
for (const p of ['/api/agent/core/route', '/api/agent/core/build', '/api/agent/core/media/image', '/api/agent/core/media/music', '/api/agent/core/math', '/api/agent/core/companion/pair', '/api/agent/core/media/model', '/api/agent/core/council', '/api/agent/core/mission/start', '/api/agent/core/drive/start']) { const r = await get(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); report.api[p] = { status: r.status, exists: r.status !== 404 && r.status !== 0 }; }
// server-side changes that have no page text: the shared browser and the speech engine show up in the health reports
if (!light) try { const pdf = JSON.parse((await get('/api/health/pdf')).body || '{}'); report.serverSide = { ...(report.serverSide || {}), sharedBrowser: !!pdf.pool, pdfRenderMs: pdf.renderMs, browserReadyMs: pdf.browserReadyMs ?? null, pool: pdf.pool ?? null }; } catch { /* reported above */ }
if (!light) try { const m = JSON.parse((await get('/api/health/media')).body || '{}'); report.serverSide = { ...(report.serverSide || {}), speech: m.speech ?? 'not reported (older build)', mp3Encoder: m.encoders?.mp3 ?? null }; } catch { /* reported above */ }
report.summary = version.newest ? 'the newest published version is live' : version.live && version.published ? `an older version is live (${version.live}); the newest is ${version.published}` : report.live.length === MARKERS.length ? 'all new features are live' : report.live.length ? `partly live: newest live is "${report.live[0]}"` : report.pages['/'].status === 200 ? 'site is up but none of the new features are live yet' : 'site did not answer';
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log(report.summary); console.log('version', JSON.stringify(version)); console.log(JSON.stringify({ live: report.live, notLive: report.notLive, api: report.api, serverSide: report.serverSide }, null, 1));
for (const [p, v] of Object.entries(report.pages)) console.log(p, v.status, `${v.ms}ms`, v.error || '');
