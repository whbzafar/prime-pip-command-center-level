import { describe, it, expect } from 'vitest';
import { Discovery } from './discovery';
import { MemKv } from './persist';

// REAL network tests. Skipped unless LIVE_DISCOVERY=1. LIVE_SOURCES=github,huggingface,... limits which ones run.
// A source that cannot be reached from this machine is REPORTED as unreachable (not passed, not faked).
const on = process.env.LIVE_DISCOVERY === '1';
const only = (process.env.LIVE_SOURCES || '').split(',').map((s) => s.trim()).filter(Boolean);
describe.skipIf(!on)('live discovery', () => {
  it('probes the selected sources for real and records honest status', async () => {
    const d = new Discovery(new MemKv(), fetch, { GITHUB_TOKEN: process.env.GITHUB_TOKEN, S2_API_KEY: process.env.S2_API_KEY, LIBRARIES_IO_API_KEY: process.env.LIBRARIES_IO_API_KEY });
    const res = await d.verifyLive(only.length ? (only as any) : undefined);
    for (const r of res) console.log(`LIVE ${r.source}: ${r.status} (${r.ms} ms, ${r.count} results) ${r.detail}`);
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) expect(['live_verified', 'unreachable_from_this_host', 'needs_credentials', 'live_failed']).toContain(r.status);
    if (only.length) for (const r of res) expect(r.status, `${r.source}: ${r.detail}`).toBe('live_verified');
  }, 180_000);
});
