/**
 * Live connectivity test of every research source, run from a network that is actually allowed to reach them
 * (a GitHub-hosted runner, or the production host). Small probe queries only. Writes a JSON report; nothing is faked:
 * a source that cannot be reached is recorded with the real failure stage and the resolution.
 * Usage: npx tsx scripts/research-live-report.ts out/research-live.json
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Discovery } from '../server/agent/core/discovery';
import { MemKv } from '../server/agent/core/persist';
import { SourceFetcher, ADAPTERS } from '../server/agent/core/discoverySources';
import { probeHost } from '../server/agent/core/netDiagnose';

const out = process.argv[2] || 'out/research-live.json';
const env = { GITHUB_TOKEN: process.env.GITHUB_TOKEN, OPENALEX_MAILTO: process.env.OPENALEX_MAILTO, S2_API_KEY: process.env.S2_API_KEY, LIBRARIES_IO_API_KEY: process.env.LIBRARIES_IO_API_KEY };
const fetcher = new SourceFetcher({});
const d = new Discovery(new MemKv(), fetch, env, fetcher);
(async () => {
  const started = new Date().toISOString();
  const results = await d.verifyLive();
  const stages: Record<string, unknown> = {};
  for (const a of ADAPTERS) { try { stages[a.host] = await probeHost(a.host, 8000); } catch (e: any) { stages[a.host] = { error: String(e?.message || e).slice(0, 120) }; } }
  const rows = results.map((r) => ({ source: r.source, endpoint: r.endpoint, httpStatus: r.httpStatus, status: r.status, validation: r.validation, latencyMs: r.ms, testedAt: new Date(r.at).toISOString(), resultCount: r.count, authRequirement: r.auth, remainingRestrictions: r.restriction, diagnosis: r.diagnosis, stageProbe: stages[ADAPTERS.find((a) => a.id === r.source)!.host] }));
  const report = { generatedAt: new Date().toISOString(), started, runner: { node: process.version, platform: `${process.platform}/${process.arch}`, host: process.env.GITHUB_ACTIONS ? 'github-actions' : os.hostname(), credentialsPresent: Object.fromEntries(Object.entries(env).map(([k, v]) => [k, !!v])) }, summary: Object.fromEntries(['live_verified', 'live_failed', 'unreachable_from_this_host', 'needs_credentials'].map((k) => [k, rows.filter((r) => r.status === k).length])), sources: rows };
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 2));
  for (const r of rows) console.log(`${r.status.padEnd(28)} ${r.source.padEnd(16)} ${String(r.httpStatus ?? '-').padEnd(4)} ${String(r.latencyMs).padStart(5)} ms  ${r.resultCount} results  ${r.diagnosis?.kind}`);
  console.log(`report: ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });
