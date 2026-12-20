import { describe, it, expect } from 'vitest';
import { buildPrompt, dropRepeats, parseScript, sceneCountFor } from '../scriptWriter.js';

const topic = { id: 't', title: 'Gold bias', short: 's', overview: 'o', features: ['Bias score', 'Drivers list', 'Calendar link', 'Alerts', 'Risk note'] };
const sc = (say: string, caption: string) => ({ say, caption, focus: 'center', zoom: 1.1, scroll: 0.2 });

describe('script writer', () => {
  it('asks for one scene per function and a payoff ending', () => {
    expect(sceneCountFor(5)).toBe(5); expect(sceneCountFor(1)).toBe(4); expect(sceneCountFor(20)).toBe(7);
    const p = buildPrompt({ topic, platform: 'TikTok', language: 'en' });
    expect(p).toContain('exactly 5 objects'); expect(p).toMatch(/exactly ONCE/); expect(p).toMatch(/payoff/i);
  });
  it('drops a scene that repeats an earlier function', () => {
    const out = dropRepeats([sc('Open the bias score for gold now', 'Bias score'), sc('Open the bias score for gold today', 'Gold score'), sc('See the drivers behind it', 'Bias score'), sc('Check the calendar link', 'Calendar')] as any);
    expect(out.map((s) => s.caption)).toEqual(['Bias score', 'Calendar']);
  });
  it('keeps distinct scenes and still rejects a script with too few', () => {
    const lines = ['Open gold and read the bias score at once', 'Tap drivers to see why the score moved', 'Jump to the calendar for the next release', 'Set an alert so you never miss a move', 'Finish with the risk note before any trade'];
    const scenes = ['Bias score', 'Drivers list', 'Calendar link', 'Alerts', 'Risk note'].map((c, i) => sc(lines[i], c));
    const ok = parseScript(JSON.stringify({ hooks: ['Gold in ten seconds', 'Stop guessing gold'], scenes, cta: 'primepipfx.site', caption: 'Hook\nEducational content, not financial advice. Trading carries risk.', title: 'T', hashtags: ['gold'], keywords: ['gold'] }), 'free-ai');
    expect(ok?.scenes).toHaveLength(5);
    const bad = parseScript(JSON.stringify({ hooks: ['a1', 'a2'], scenes: [sc('same line here', 'Same'), sc('same line here', 'Same'), sc('same line here', 'Same')], caption: 'c' }), 'free-ai');
    expect(bad).toBeNull();
  });
});
