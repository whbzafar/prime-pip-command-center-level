import { describe, it, expect } from 'vitest';
import { routeByRules, routeRequest, suggestBuild, writeDocument } from './askPrime';
import { ModelRouter } from './modelRouter';

describe('Ask Prime routing', () => {
  const cases: Array<[string, string, string?]> = [
    ['Build a trading journal app', 'build'], ['make me a snake game', 'build'], ['create a landing page for my academy', 'build'],
    ['make a 3d model of a rocket', 'model'], ['I need an STL for a phone stand', 'model'],
    ['create a 30 second video about risk management', 'video'], ['make a reel about gold', 'video'],
    ['YouTube thumbnail: Gold breaks 2700', 'image'], ['YouTube thumbnail: Gold breaks 2700, what next?', 'image'], ['what is a good thumbnail size?', 'answer'], ['design a logo for PrimePipFX', 'image'], ['ek tasveer banao gold ki', 'image'],
    ['compose an upbeat intro song', 'music'], ['lofi beat for studying', 'music'], ['gana banao trading par', 'music'], ['ایک گانا بناؤ', 'music'],
    ['write a pdf report on gold in 2026', 'document', 'pdf'], ['make a powerpoint about risk', 'document', 'pptx'], ['create an excel sheet for expenses', 'document', 'xlsx'], ['write a word document cover letter', 'document', 'docx'],
    ['delete old files in my downloads folder', 'computer'], ['open the file notes.txt on my laptop', 'computer'],
    ['write a pine script indicator for EMA cross', 'trading'], ['make an MT5 EA that trails stops', 'trading'],
    ['Write a 60-second short: why beginners lose money in gold', 'work'], ['write the script for my next YouTube video', 'work'], ['Write a 90-day plan to grow my YouTube channel', 'work'], ['translate this post into Urdu', 'work'], ['mujhe ek trading plan bana do', 'work'], ['check my code for bugs', 'work'], ['write a complaint letter to my bank', 'document', 'pdf'],
    // the list the live site was tested with on 1 January 2027: these went to the wrong place before
    ['make a 3D racing game', 'build'], ['create a QR code for my website', 'create'], ['make a 6 panel comic about a patient trader', 'create'], ['create a mind map about risk management', 'create'], ['make a voice over for my intro: welcome to PrimePipFX', 'create'],
    ['make a GIF of a bouncing gold coin', 'create'], ['make a realistic thunder sound', 'create'], ['create a floor plan for a 5 marla house', 'create'], ['design a t-shirt with a bull', 'create'], ['make a business card for a trading teacher', 'create'],
    ['create a realistic photo of an eagle over snowy mountains', 'create'], ['make an animated website for my academy', 'build'], ['make an animated logo intro', 'video'], ['create an app icon', 'image'], ['make a video about my app', 'video'], ['make a poster for my game', 'image'],
    ['write a comic script about patience', 'work'], ['what is a QR code?', 'answer'], ['make a wedding invitation card in Urdu', 'create'], ['create a printable crossword about forex words', 'create'], ['make a video game about gold mining', 'build'], ['make a certificate for my students', 'create'],
    ['What is a stop loss?', 'answer'], ['how does inflation affect gold?', 'answer'], ['sona kyun barhta hai', 'answer'],
  ];
  for (const [q, want, fmt] of cases) it(`${q} → ${want}${fmt ? ` (${fmt})` : ''}`, () => { const r = routeByRules(q); expect(r.intent).toBe(want); if (fmt) expect(r.format).toBe(fmt); });
  it('a question that could become a tool proposes one', () => { expect(suggestBuild('How do I calculate lot size for gold with 1% risk?')).toMatch(/^An interactive calculator for: .*lot size/i); expect(suggestBuild('Who founded Rome?')).toBeUndefined(); expect(routeByRules('how do I track my trades?').suggestion).toMatch(/tracker/); });
  it('asks a model only when the rules are unsure, and falls back if it fails', async () => {
    let calls = 0; const r = new ModelRouter(); r.register({ id: 'f:1', provider: 'f', tier: 1, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async () => { calls++; return JSON.stringify({ intent: 'image', reason: 'they want a picture' }); } });
    expect((await routeRequest('What is a stop loss?', r)).engine).toBe('rules'); expect(calls).toBe(0);
    const amb = await routeRequest('something nice for my channel', r); expect(amb).toMatchObject({ intent: 'image', engine: 'f:1' }); expect(calls).toBe(1);
    const bad = new ModelRouter(); bad.register({ id: 'b:1', provider: 'b', tier: 1, local: false, contextTokens: 1e5, vision: false, json: true, costPer1kUsd: 0, complete: async () => { throw new Error('down'); } }); expect((await routeRequest('something nice for my channel', bad)).engine).toBe('rules');
  });
  it('documents without a model say so plainly instead of inventing content', async () => { const d = await writeDocument('write a pdf report on gold', null); expect(d.engine).toMatch(/no model/); expect(d.markdown).toMatch(/No AI model answered/); });
});
