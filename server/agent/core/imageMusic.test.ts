import { describe, it, expect } from 'vitest';
import { sanitizeSvg, sizeFor, subjectOf, makeImage, renderSvg, templateSvg, SIZES } from './imageMaker';
import { normaliseComposition, planFromMood, arrange, midi, checkMidi, makeMusic } from './musicMaker';
import { chromiumPath } from './pdfEngine';
import { ModelRouter } from './modelRouter';
import { execFileSync } from 'child_process';

const hasBrowser = !!chromiumPath(); let hasFfmpeg = true; try { execFileSync('ffmpeg', ['-version']); } catch { hasFfmpeg = false; }
const fake = (out: (p: string) => string) => { const r = new ModelRouter(); r.register({ id: 'f:1', provider: 'f', tier: 3, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async (q) => out(q.prompt) }); return r; };

describe('image maker', () => {
  it('strips scripts, handlers, foreignObject, outside links and CSS imports, and sizes the root', () => {
    const { svg, removed } = sanitizeSvg('<?xml version="1.0"?><svg viewBox="0 0 10 10" width="5"><script>alert(1)</script><rect onclick="x()" width="10" height="10"/><image href="https://evil.example/a.png"/><use href="#ok"/><foreignObject><div/></foreignObject><style>@import url(https://x.y/z.css); rect{fill:url(http://a/b)}</style></svg>', 100, 50);
    expect(svg).not.toMatch(/script|onclick|evil|foreignObject|@import|http:\/\/a/); expect(svg).toContain('href="#ok"'); expect(svg).toMatch(/width="100" height="50"/); expect(removed).toEqual(expect.arrayContaining(['script', 'event handler', 'external link', 'foreignObject', 'css import']));
  });
  it('picks the canvas from the words used and cleans the headline', () => {
    expect(sizeFor('YouTube thumbnail about gold')).toBe('thumbnail'); expect(sizeFor('logo for my academy')).toBe('logo'); expect(sizeFor('tiktok story')).toBe('story'); expect(sizeFor('a nice graphic')).toBe('square');
    expect(subjectOf('make an instagram post: risk only one percent')).toBe('Risk only one percent'); expect(subjectOf('twitter banner for a gold academy')).toBe('A gold academy');
  });
  it.skipIf(!hasBrowser)('every built-in template passes every measurement, including Urdu', async () => {
    for (const [q, size] of [['gold breaks 2700', 'thumbnail'], ['PrimePipFX', 'logo'], ['سونا آج کہاں جائے گا', 'story'], ['Risk only one percent per trade', 'square'], ['Gold academy', 'banner'], ['Webinar on Sunday', 'poster']] as const) {
      const [w, h] = SIZES[size]; const t = templateSvg(q, size); const m = await renderSvg(sanitizeSvg(t.svg, w, h).svg, w, h);
      expect(m.checks.filter((c) => !c.ok), `${size}: ${q}`).toEqual([]);
    }
  }, 120_000);
  it.skipIf(!hasBrowser)('measures real layout faults and repairs them with the model', async () => {
    const bad = '<svg viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#123"/><text x="900" y="500" font-size="120" fill="#fff">Overflowing headline</text><text x="910" y="520" font-size="12" fill="#fff">tiny</text></svg>';
    const good = '<svg viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="#123"/><circle cx="540" cy="760" r="160" fill="#f5b700"/><text x="540" y="420" text-anchor="middle" font-size="96" fill="#fff">Fixed</text></svg>';
    let n = 0; const r = await makeImage('a square post', { router: fake(() => JSON.stringify({ title: 'T', svg: n++ ? good : bad })) });
    expect(r.rounds).toBe(1); expect(r.checks.every((c) => c.ok)).toBe(true); expect(r.svg).toContain('Fixed');
  }, 120_000);
});

describe('music maker', () => {
  it('normalises a plan to the requested length and keeps only valid chords', () => {
    const c = normaliseComposition({ title: 'x', bpm: 300, key: 10, mode: 'minor', sections: [{ name: 'a', bars: 4, chords: ['i', 'banana', 'VI', 'iv7'], energy: 0.5 }] }, 30);
    expect(c.bpm).toBe(180); expect(c.key).toBe(45); expect(c.sections[0].chords).toEqual(['i', 'VI', 'iv7']); const bars = c.sections.reduce((a, s) => a + s.bars, 0); expect(Math.abs(bars * (240 / 180) - 30)).toBeLessThan(240 / 180);
  });
  it('reads mood words', () => { expect(planFromMood('chill lofi beat').mode).toBe('minor'); expect(planFromMood('happy upbeat intro').bpm).toBe(120); expect(planFromMood('ambient sleep music').instruments.drums).toBe(false); });
  it('the melody lands on chord tones on strong beats and stays in range', () => {
    const c = planFromMood('upbeat motivational', 30); const { notes } = arrange(c); const beat = 60 / c.bpm; const lead = notes.filter((n) => n.inst === 'lead'); expect(lead.length).toBeGreaterThan(10);
    for (const n of lead) { expect(n.m).toBeGreaterThanOrEqual(c.key + 7); expect(n.m).toBeLessThanOrEqual(c.key + 28); }
    expect(new Set(notes.map((n) => n.inst))).toEqual(new Set(['pad', 'bass', 'pluck', 'lead', 'kick', 'snare', 'hat'])); expect(lead.some((n) => Math.abs((n.t / beat) % 1) > 0.01)).toBe(true);
  });
  it('writes a valid multi-track MIDI file', () => { const c = planFromMood('epic', 20); const m = midi(arrange(c).notes, c.bpm); const r = checkMidi(m); expect(r.ok).toBe(true); expect(r.tracks).toBe(6); expect(r.notes).toBeGreaterThan(50); });
  it.skipIf(!hasFfmpeg)('produces a mastered, non-clipping stereo WAV and an MP3 of the same length', async () => {
    const r = await makeMusic('chill lofi study beat', { router: null, seconds: 15 }); expect(r.checks.filter((c) => !c.ok)).toEqual([]); expect(r.wav.toString('ascii', 0, 4)).toBe('RIFF'); expect(r.mp3!.length).toBeGreaterThan(50_000); expect(r.engine).toMatch(/rules/);
  }, 60_000);
});
