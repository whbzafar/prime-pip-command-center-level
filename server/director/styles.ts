import type { PlatformId } from './platforms.js';

export type StyleId = 'cinematic-documentary' | 'premium-corporate' | 'viral-social' | 'educational-explainer' | 'financial-newsroom' | 'futuristic-technology' | 'trading-analysis';
export type TransitionType = 'cut' | 'dissolve' | 'fade-black' | 'push' | 'slide' | 'whip' | 'zoom-through';
export interface Style {
  id: StyleId; name: string; blurb: string;
  sceneSec: [number, number]; maxHold: number; zoomMax: number;
  transitions: TransitionType[]; /** Share of scene boundaries allowed to be anything other than a plain cut. */ transitionBudget: number;
  sfxLevel: 0 | 1 | 2; grade: string; voiceTone: 'serious' | 'energetic' | 'warm' | 'neutral'; music: 'low' | 'medium' | 'high'; captionStyle: string;
  keywords: string[];
}
export const STYLES: Record<StyleId, Style> = {
  'cinematic-documentary': { id: 'cinematic-documentary', name: 'Cinematic Documentary', blurb: 'Slow, story-led, dissolves and gentle camera drift', sceneSec: [4, 9], maxHold: 6, zoomMax: 1.12, transitions: ['dissolve', 'fade-black', 'push'], transitionBudget: 0.5, sfxLevel: 1, grade: 'filmic-warm', voiceTone: 'serious', music: 'low', captionStyle: 'clean-lower', keywords: ['history', 'story', 'journey', 'decades', 'crisis', 'war', 'evolution', 'documentary', 'years ago', 'legacy', 'era'] },
  'premium-corporate': { id: 'premium-corporate', name: 'Premium Corporate', blurb: 'Calm, polished, restrained motion', sceneSec: [4, 8], maxHold: 6, zoomMax: 1.06, transitions: ['dissolve', 'slide'], transitionBudget: 0.35, sfxLevel: 0, grade: 'clean-neutral', voiceTone: 'neutral', music: 'low', captionStyle: 'minimal', keywords: ['company', 'enterprise', 'partnership', 'quarterly', 'strategy', 'clients', 'professional', 'service', 'solutions', 'team', 'membership'] },
  'viral-social': { id: 'viral-social', name: 'Viral Social Media', blurb: 'Fast cuts, bold captions, high energy', sceneSec: [1.8, 4.5], maxHold: 3, zoomMax: 1.18, transitions: ['whip', 'zoom-through', 'slide'], transitionBudget: 0.6, sfxLevel: 2, grade: 'punchy', voiceTone: 'energetic', music: 'high', captionStyle: 'bold-highlight', keywords: ['secret', 'mistake', 'stop', 'never', 'nobody', 'shocking', 'viral', 'hack', 'you', 'mistakes', "don't", 'truth'] },
  'educational-explainer': { id: 'educational-explainer', name: 'Educational Explainer', blurb: 'Clear steps, diagrams, friendly pace', sceneSec: [3.5, 7], maxHold: 5, zoomMax: 1.08, transitions: ['slide', 'dissolve'], transitionBudget: 0.4, sfxLevel: 1, grade: 'bright-clean', voiceTone: 'warm', music: 'low', captionStyle: 'keyword-highlight', keywords: ['learn', 'explain', 'what is', 'how to', 'step', 'understand', 'lesson', 'example', 'means', 'definition', 'beginner', 'basics'] },
  'financial-newsroom': { id: 'financial-newsroom', name: 'Financial Newsroom', blurb: 'Headline-driven, data-forward, serious', sceneSec: [3, 6.5], maxHold: 5, zoomMax: 1.07, transitions: ['push', 'slide'], transitionBudget: 0.4, sfxLevel: 1, grade: 'cool-neutral', voiceTone: 'serious', music: 'low', captionStyle: 'lower-third', keywords: ['breaking', 'fed', 'rate decision', 'inflation', 'cpi', 'nfp', 'announcement', 'central bank', 'report', 'today', 'gdp', 'yields', 'fomc', 'interest rate'] },
  'futuristic-technology': { id: 'futuristic-technology', name: 'Futuristic Technology', blurb: 'Sleek motion, glow accents, tech feel', sceneSec: [2.5, 6], maxHold: 4, zoomMax: 1.14, transitions: ['zoom-through', 'whip', 'dissolve'], transitionBudget: 0.55, sfxLevel: 2, grade: 'cool-teal', voiceTone: 'neutral', music: 'medium', captionStyle: 'tech-mono', keywords: ['ai', 'future', 'automation', 'algorithm', 'machine', 'technology', 'bot', 'neural', 'quantum', 'innovation', 'agent', 'automated'] },
  'trading-analysis': { id: 'trading-analysis', name: 'Professional Trading Analysis', blurb: 'Chart-centred, precise, risk-aware', sceneSec: [3.5, 7.5], maxHold: 5, zoomMax: 1.1, transitions: ['push', 'dissolve', 'slide'], transitionBudget: 0.4, sfxLevel: 1, grade: 'high-contrast-dark', voiceTone: 'serious', music: 'low', captionStyle: 'keyword-highlight', keywords: ['xauusd', 'gold', 'support', 'resistance', 'entry', 'stop loss', 'liquidity', 'order block', 'breakout', 'trend', 'setup', 'session', 'pip', 'risk', 'candle', 'sbt', 'trade', 'trading'] },
};
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
export const isStyle = (x: unknown): x is StyleId => typeof x === 'string' && x in STYLES;

export interface Recommendation { id: StyleId; ranked: { id: StyleId; score: number }[]; reasons: string[] }
/** Picks the best style from the script's own words and the target platform. Ties go to the brand's default (trading analysis). */
export function recommendStyle(script: string, platform: PlatformId): Recommendation {
  const t = ` ${script.toLowerCase().replace(/[^\p{L}\p{N}\s$']/gu, ' ')} `;
  const scores = new Map<StyleId, number>(); const why = new Map<StyleId, string[]>();
  for (const id of STYLE_IDS) {
    let s = 0; const hits: string[] = [];
    for (const k of STYLES[id].keywords) { if (t.includes(` ${k} `) || (k.includes(' ') && t.includes(k))) { s += 2; hits.push(k); } }
    scores.set(id, s); why.set(id, hits);
  }
  const bias = (id: StyleId, n: number, reason: string) => { scores.set(id, (scores.get(id) || 0) + n); why.get(id)!.push(reason); };
  if (platform === 'shorts' || platform === 'tiktok' || platform === 'reels') bias('viral-social', 2, `${platform} favours fast pacing`);
  if (platform === 'linkedin') bias('premium-corporate', 2, 'LinkedIn favours a professional tone');
  if (platform === 'youtube') { bias('educational-explainer', 1, 'long-form suits clear explanation'); bias('cinematic-documentary', 1, 'long-form suits story pacing'); }
  bias('trading-analysis', 0.5, 'brand default');
  const ranked = STYLE_IDS.map((id) => ({ id, score: scores.get(id) || 0 })).sort((a, b) => b.score - a.score || (a.id === 'trading-analysis' ? -1 : b.id === 'trading-analysis' ? 1 : 0));
  return { id: ranked[0].id, ranked, reasons: why.get(ranked[0].id) || [] };
}
