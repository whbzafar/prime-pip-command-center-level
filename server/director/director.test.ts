import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PLATFORMS, aspectMatches } from './platforms.js';
import { STYLES, recommendStyle } from './styles.js';
import { applyAi, directPlan, retimeFromNarration, validatePlan } from './plan.js';
import { analyzeBuffer, parseAnalysis, scoreQc, type Metrics } from './qc.js';

const SCRIPT = 'Gold just moved after the Federal Reserve kept interest rates at 5 percent. Here is why this matters for your trades. First, rates drive the dollar. Second, the dollar drives gold. Open the Command Center dashboard and check the XAUUSD chart. Support held at 2650 and buyers stepped in. Manage your risk before every entry. Follow PrimePipFx to learn more.';
const base = (): Metrics => ({ duration: 40, vcodec: 'h264', acodec: 'aac', w: 1080, h: 1920, fps: 30, black: [], freeze: [], silence: [], lufs: -14.2, truePeak: -1.6 });

describe('styles and platforms', () => {
  it('has the seven editing styles', () => expect(Object.keys(STYLES)).toHaveLength(7));
  it('recommends a newsroom style for rate-decision news and viral for shorts hooks', () => {
    expect(recommendStyle('Breaking: the Fed rate decision and CPI inflation report today', 'youtube').id).toBe('financial-newsroom');
    expect(recommendStyle("Stop making this mistake, nobody tells you the secret", 'tiktok').id).toBe('viral-social');
  });
  it('matches aspect ratios within 2%', () => { expect(aspectMatches(1080, 1920, PLATFORMS.reels)).toBe(true); expect(aspectMatches(1920, 1080, PLATFORMS.reels)).toBe(false); expect(aspectMatches(1920, 1080, PLATFORMS.facebook)).toBe(true); });
});

describe('director plan', () => {
  const plan = directPlan(SCRIPT, { style: 'trading-analysis', platform: 'reels' });
  it('builds contiguous scenes from the narration, hook first, brand last', () => {
    expect(plan.scenes[0].role).toBe('hook'); expect(plan.scenes.at(-1)!.role).toBe('brand');
    plan.scenes.forEach((s, i) => { if (i) expect(s.start).toBeCloseTo(plan.scenes[i - 1].end, 2); expect(s.end).toBeGreaterThan(s.start); });
    expect(plan.durationSec).toBeCloseTo(plan.scenes.at(-1)!.end, 2);
  });
  it('derives scene length from word count, not a fixed template', () => {
    const a = directPlan('Short line here.', { style: 'educational-explainer', platform: 'reels' }).scenes[0]; const b = directPlan('This is a much longer sentence that has many more words in it so it must run longer.', { style: 'educational-explainer', platform: 'reels' }).scenes[0];
    expect(b.end - b.start).toBeGreaterThan(a.end - a.start);
  });
  it('keeps transitions within the style budget and mostly plain cuts', () => {
    const non = plan.scenes.slice(0, -1).filter((s) => s.transitionOut.type !== 'cut').length; expect(non).toBeLessThanOrEqual(Math.floor((plan.scenes.length - 1) * STYLES['trading-analysis'].transitionBudget));
  });
  it('charts must use real data only; screen scenes are owned footage', () => {
    for (const s of plan.scenes) { if (s.visual.kind === 'chart') expect(s.visual.dataPolicy).toBe('real-source-only'); if (s.visual.kind === 'screen') expect(s.visual.license).toBe('owned'); }
    expect(plan.scenes.some((s) => s.visual.kind === 'screen')).toBe(true);
  });
  it('marks the Urdu script as right-to-left', () => { const u = directPlan('گولڈ آج اوپر گیا۔ اس کی وجہ فیڈ کا فیصلہ ہے۔ رسک کا خیال رکھیں۔', { style: 'financial-newsroom', platform: 'reels' }); expect(u.rtl).toBe(true); expect(u.lang).toBe('ur'); });
  it('validatePlan strips invented numbers, bad values and too many transitions', () => {
    const p = JSON.parse(JSON.stringify(plan)); p.scenes[1].visual.query = 'gold price 9999 chart'; p.scenes[1].emphasis = ['notinscene']; p.scenes.forEach((s: any) => { s.transitionOut = { type: 'whip', ms: 220 }; s.motion.zoomTo = 5; });
    const v = validatePlan(p); expect(v.plan.scenes[1].visual.query).not.toContain('9999'); expect(v.plan.scenes[1].emphasis).toEqual([]); expect(v.plan.scenes.every((s) => s.motion.zoomTo <= STYLES[p.style as 'trading-analysis'].zoomMax)).toBe(true);
    expect(v.plan.scenes.slice(0, -1).filter((s) => s.transitionOut.type !== 'cut').length).toBeLessThanOrEqual(Math.floor((p.scenes.length - 1) * 0.4)); expect(v.fixes.length).toBeGreaterThan(0);
  });
  it('applyAi ignores values that are not allowed', () => {
    const p = applyAi(plan, { scenes: [{ i: 2, kind: 'hologram', query: 'rates 7777', transition: 'spin', emphasis: ['rates', 'zzz'], reason: 'ok' }] });
    expect(p.source).toBe('ai+rules'); expect(['hologram']).not.toContain(p.scenes[1].visual.kind); expect(p.scenes[1].visual.query).not.toContain('7777'); expect(p.scenes[1].transitionOut.type).not.toBe('spin');
  });
  it('retimeFromNarration adopts the real voiceover lengths', () => {
    const n = plan.scenes.length - 1; const t = retimeFromNarration(plan, Array(n).fill(3)); expect(t.timing).toBe('measured'); expect(t.scenes[0].end - t.scenes[0].start).toBeCloseTo(3.15, 1);
  });
});

describe('quality control scoring', () => {
  const plan = directPlan(SCRIPT, { style: 'trading-analysis', platform: 'reels' });
  it('approves a clean video that matches its plan', () => { const r = scoreQc(base(), 'reels', plan); expect(r.blockers).toEqual([]); expect(r.score).toBeGreaterThanOrEqual(85); expect(r.decision).toBe('approve'); expect(r.calibrated).toBe(false); });
  it('without a plan only measured categories count and low coverage needs review', () => { const r = scoreQc(base(), 'reels', null); expect(r.categories.captions.measured).toBe(false); expect(r.coverage).toBeLessThan(100); expect(r.coverage).toBeGreaterThanOrEqual(45); });
  it('blocks wrong aspect ratio, clipping, long black frames and missing audio', () => {
    expect(scoreQc({ ...base(), w: 1920, h: 1080 }, 'reels', plan).decision).toBe('blocked');
    expect(scoreQc({ ...base(), truePeak: 0.8 }, 'reels', plan).decision).toBe('blocked');
    expect(scoreQc({ ...base(), black: [{ start: 3, end: 7, dur: 4 }] }, 'reels', plan).decision).toBe('blocked');
    expect(scoreQc({ ...base(), acodec: undefined }, 'reels', plan).decision).toBe('blocked');
  });
  it('sends quiet or off-target audio to review with an audio repair option', () => { const r = scoreQc({ ...base(), lufs: -22 }, 'reels', plan); expect(r.decision).toBe('review'); expect(r.checks.find((c) => c.id === 'loudness')?.repair).toBe('audio'); });
  it('flags captions outside the safe area', () => { const p = JSON.parse(JSON.stringify(plan)); p.captionY = 0.95; expect(scoreQc(base(), 'reels', p).checks.find((c) => c.id === 'caption-safe')?.status).toBe('fail'); });
});

describe('ffmpeg analysis', () => {
  it('parses detector output', () => {
    const m = parseAnalysis(`Duration: 00:00:12.50, start: 0\n Stream #0:0: Video: h264 (High), yuv420p, 1080x1920, 30 fps\n Stream #0:1: Audio: aac, 48000 Hz\n[blackdetect @ 0x1] black_start:0 black_end:1.2 black_duration:1.2\n[freezedetect @ 0x2] lavfi.freezedetect.freeze_start: 3.5\n[freezedetect @ 0x2] lavfi.freezedetect.freeze_duration: 2.1\n[silencedetect @ 0x3] silence_end: 6.4 | silence_duration: 1.6\n[Parsed_volumedetect_0 @ 0x4] max_volume: -0.9 dB\n[Parsed_volumedetect_0 @ 0x4] mean_volume: -17.3 dB\n[Parsed_ebur128_5 @ 0x5] Summary:\n  Integrated loudness:\n    I:         -14.2 LUFS\n  True peak:\n    Peak:       -1.4 dBFS\n`);
    expect(m.duration).toBeCloseTo(12.5); expect(m.w).toBe(1080); expect(m.black[0].dur).toBe(1.2); expect(m.freeze[0]).toMatchObject({ start: 3.5, dur: 2.1 }); expect(m.silence[0].dur).toBe(1.6); expect(m.lufs).toBe(-14.2); expect(m.truePeak).toBe(-1.4); expect(m.maxVolume).toBe(-0.9);
  });
  const ff = spawnSync('ffmpeg', ['-version']).status === 0;
  it.skipIf(!ff)('measures a real generated video', async () => {
    const f = join(tmpdir(), `qc-test-${Date.now()}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f]);
    expect(r.status).toBe(0); const m = await analyzeBuffer(readFileSync(f)); unlinkSync(f);
    expect(m.w).toBe(1080); expect(m.h).toBe(1920); expect(m.acodec).toBe('aac'); expect(m.duration).toBeGreaterThan(3.5); expect(typeof m.lufs).toBe('number');
    expect(scoreQc(m, 'reels', null).checks.find((c) => c.id === 'aspect')?.status).toBe('pass');
  }, 60_000);
});
