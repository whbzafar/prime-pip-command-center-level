import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import { medianF0, readWav, lyricsFromText, songTitle, makeSong } from './singer';
import { wav } from './musicMaker';
import { routeByRules } from './askPrime';

let ok = true; try { execFileSync('espeak-ng', ['--version']); execFileSync('ffmpeg', ['-version']); } catch { ok = false; }
const sine = (f: number, sec = 0.5, sr = 22050) => { const x = new Float32Array(Math.round(sec * sr)); for (let i = 0; i < x.length; i++) x[i] = 0.6 * Math.sin(2 * Math.PI * f * i / sr) + 0.2 * Math.sin(4 * Math.PI * f * i / sr); return x; };

describe('singer building blocks', () => {
  it('pitch detector is accurate to a few cents across the vocal range (no octave errors)', () => { for (const f of [82.4, 110, 146.8, 196, 261.6, 392]) { const got = medianF0(sine(f), 22050); expect(Math.abs(1200 * Math.log2(got / f))).toBeLessThan(15); } });
  it('reads the WAV files it writes', () => { const x = sine(220, 0.2, 44100); const w = readWav(wav(x, x)); expect(w.sr).toBe(44100); expect(w.x.length).toBe(x.length); expect(w.x[100]).toBeCloseTo(x[100], 3); });
  it('takes lyrics and a title from the request', () => { expect(lyricsFromText('make a song about discipline: plan the trade. Trade the plan!')).toEqual(['plan the trade', 'Trade the plan']); expect(songTitle('compose a song about trading discipline: plan the trade')).toBe('Trading discipline'); });
  it('Ask Prime sends sung requests to the singer and plain music to the instrumental maker', () => { expect(routeByRules('make a song with lyrics about gold')).toMatchObject({ intent: 'music', vocals: true }); expect(routeByRules('gana banao trading par')).toMatchObject({ intent: 'music', vocals: true }); expect(routeByRules('lofi beat for studying').vocals).toBeUndefined(); });
});
describe.skipIf(!ok)('a real sung song', () => {
  it('sings every word in tune, on time, over the instrumental, with timed lyrics', async () => {
    const r = await makeSong('song about patience: wait for the setup. Protect your capital.', { router: null, seconds: 20 });
    expect(r.checks.filter((c) => !c.ok)).toEqual([]); expect(r.voice).toMatch(/robotic/); expect(r.lrc).toMatch(/^\[ti:Patience\]/); expect(r.lrc).toMatch(/\[\d\d:\d\d\.\d\d\]wait for the setup/i);
    expect(r.sung).toBeGreaterThan(8); expect(r.vocalWav.toString('ascii', 0, 4)).toBe('RIFF'); expect(r.mp3!.length).toBeGreaterThan(50_000);
  }, 180_000);
});
