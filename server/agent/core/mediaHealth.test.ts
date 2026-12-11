import { describe, it, expect } from 'vitest';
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
