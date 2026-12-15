import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { mediaHealth, cachedMediaHealth, _resetMediaHealthCache } from './mediaHealth';

describe('mediaHealth (real ffmpeg, no mocks)', () => {
  it('encodes a 2 s H.264/AAC MP4 and reads back duration, size, frames and audio', async () => {
    const h = await mediaHealth();
    expect(h.ffmpeg.present && h.ffprobe.present).toBe(true);
    expect(h.smoke.ok).toBe(true);
    expect(h.smoke.width).toBe(320); expect(h.smoke.height).toBe(240);
    expect(h.smoke.hasAudio).toBe(true);
    expect(h.smoke.frames).toBeGreaterThanOrEqual(18);
    expect(h.ok).toBe(true);
  }, 60000);
  it('caches the result', async () => {
    _resetMediaHealthCache();
    const a = await cachedMediaHealth(); const b = await cachedMediaHealth();
    expect(b).toBe(a);
  }, 60000);
});

describe('mediaHealth says WHY a tool failed', () => {
  const withPath = async (dir: string, fn: () => Promise<void>) => { const old = process.env.PATH; process.env.PATH = dir; process.env.PRIME_MEDIA_TOOL_TIMEOUT_MS = '600'; try { await fn(); } finally { process.env.PATH = old; delete process.env.PRIME_MEDIA_TOOL_TIMEOUT_MS; } };
  it('an installed tool that is too slow is reported as overloaded, not missing', async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'slowff-')); for (const t of ['ffmpeg', 'ffprobe']) { fs.writeFileSync(path.join(d, t), '#!/bin/sh\nsleep 3\n'); fs.chmodSync(path.join(d, t), 0o755); }
    await withPath(`${d}:/bin:/usr/bin`, async () => { const h = await mediaHealth(); expect(h.ffmpeg).toMatchObject({ present: true, timedOut: true }); expect(h.smoke.detail).toMatch(/did not answer within 1 s \(it is installed; the server is overloaded\)/); });
  }, 30_000);
  it('a tool that is not on the machine is reported as not installed', async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'noff-')); await withPath(d, async () => { const h = await mediaHealth(); expect(h.ffmpeg.present).toBe(false); expect(h.smoke.detail).toMatch(/ffmpeg is not installed/); });
  }, 30_000);
});
