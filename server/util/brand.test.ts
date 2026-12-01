import { describe, it, expect } from 'vitest';
import { brandScrub, brandText } from './brand.js';
describe('white-label', () => {
  it('hides provider and model names in user-facing texts', () => {
    expect(brandText('The free AI service is busy (gemini: 503 overloaded). Add a GEMINI_API_KEY (aistudio.google.com/apikey).')).not.toMatch(/gemini|aistudio|google/i);
    expect(brandText('groq/llama-3.3-70b-versatile failed')).not.toMatch(/groq|llama/i);
    const o = brandScrub({ ok: true, model: 'gemini-3.1-flash-lite', error: 'This model models/gemini-2.5-flash-lite is no longer available', data: [1] });
    expect(o.model).toBe('Prime AI'); expect(o.error).not.toMatch(/gemini/i); expect(o.data).toEqual([1]);
  });
  it('leaves trading names alone', () => {
    expect(brandScrub({ model: 'SBT1', source: 'archive' })).toEqual({ model: 'SBT1', source: 'archive' });
  });
});
