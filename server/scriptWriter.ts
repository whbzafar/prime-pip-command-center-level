import { compliant } from './socialAgent.js';
import { COMPAT } from './agent/assist.js';

export interface ScriptScene { say: string; caption: string; focus: 'left' | 'center' | 'right'; zoom: number; scroll: number; urdu?: string }
export interface TopicScript { hooks: string[]; hooksUrdu?: string[]; scenes: ScriptScene[]; cta: string; ctaUrdu?: string; caption: string; hashtags: string[]; title: string; keywords: string[]; source: 'gemini' | 'free-ai' }
export interface ScriptRequest { topic: { id: string; title: string; short: string; overview: string; features: string[] }; platform: string; language: 'en' | 'roman-urdu'; angle?: string; seed?: number; trendNote?: string }

const PLAYBOOK = `PLATFORM PLAYBOOK (short-form retention rules):
- Viewers decide in 1.5-3 seconds. The first on-screen words matter more than the first spoken words because many people watch muted. The first frame must already show the real feature working, never a logo or a greeting.
- Structure: HOOK 0-3s (a specific promise or a surprising fact the video then pays off), CONTEXT 3-8s (one line: who this is for), VALUE (show the feature working, one function per scene), PAYOFF + CTA at the end.
- Hook formulas that work: counter-intuitive claim, pain point, curiosity gap, "stop doing X", direct audience call-out. Two formulas together beat one. The hook must name the benefit in plain words, not hype.
- Pace: a new visual or action every 2-4 seconds. Short sentences, concrete words, one idea per scene, no filler, no "in this video". Put the keyword someone would search in the on-screen text (SEO).
- Show, don't tell: every scene says what the viewer is SEEING happen (a click, a number changing, a chart loading), in the order a real user would do it.
- Every function appears exactly ONCE. Never repeat a function, a sentence or a caption. Cover every function listed for the topic.
- Ending: the last scene closes the promise made in the hook (the payoff), then the CTA. Finish on something that makes people replay or save, never on a fade-out sentence like "thanks for watching".
- Never promise profit, never imply guaranteed results, no "get rich", no income claims, no view or follower promises. Present it as a TOOL for planning, risk and learning.
- Avoid the same hook twice. Each scene must show something real from this specific feature.`;

/** One scene per listed function (4 to 7, so a short stays under a minute), so every function is covered once. */
export function sceneCountFor(featureCount: number): number { return Math.min(7, Math.max(4, featureCount || 4)); }

export function buildPrompt(r: ScriptRequest): string {
  const ur = r.language === 'roman-urdu';
  const n = sceneCountFor(r.topic.features.length);
  const lang = ur
    ? 'LANGUAGE: "hooks", "caption" and each scene "caption" and "say" are in ROMAN URDU (Urdu written in English letters, the everyday Pakistani style students use, mixing English trading words like gold, chart, lot size). Hashtags stay in English. ALSO give the spoken narration in URDU SCRIPT (standard, warm, conversational Pakistani Urdu, written for a female narrator): "hooksUrdu" (the 5 hooks, same order), each scene "urdu" (max 14 words), and "ctaUrdu".'
    : 'LANGUAGE: clear, simple, energetic English for an international audience of forex and gold (XAUUSD) traders.';
  const sceneUrdu = ur ? ',"urdu":"spoken narration in Urdu script, max 14 words"' : '';
  const extra = ur ? ',"hooksUrdu":[5 Urdu-script hooks],"ctaUrdu":"Urdu-script call to action"' : '';
  return `You are a senior short-form video strategist and scriptwriter for PrimePipFX, a trading terminal built by Wahab Zafar. ${PLAYBOOK}

TOPIC (this video is ONLY about this feature): ${r.topic.title}
What it is: ${r.topic.short}
Details: ${r.topic.overview}
Key features (show each exactly once, none twice): ${r.topic.features.join(' | ')}
${r.trendNote ? r.trendNote + '\n' : ''}Platform: ${r.platform}. ${r.angle ? `Angle: ${r.angle}.` : ''} Variation seed ${r.seed || 1} (make it clearly different from other seeds).
${lang}

Return ONLY JSON:
{"hooks":[5 different on-screen hooks, max 9 words each],
 "scenes":[exactly ${n} objects. Each scene covers a DIFFERENT function from the key features, in the order a user would use them. The LAST scene delivers the payoff promised by the hooks {"say": spoken line max 14 words explaining one real thing this feature does, "caption": big on-screen text max 5 words, "focus":"left"|"center"|"right","zoom":1.0-1.4,"scroll":0-0.6${sceneUrdu}}],
 "cta": short call to action mentioning primepipfx.site,
 "caption": the post caption for ${r.platform} (hook line, 2-3 short value lines, CTA, ends with: Educational content, not financial advice. Trading carries risk.),
 "title": SEO title max 70 chars,
 "hashtags":[8 hashtags without #],
 "keywords":[6 search phrases]${extra}}`;
}

const wordSet = (t: string) => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []));
/** Drops a scene that repeats an earlier one (same caption, or most of the same words), so no function is shown twice. */
export function dropRepeats(scenes: ScriptScene[]): ScriptScene[] {
  const kept: ScriptScene[] = [];
  for (const s of scenes) {
    const cap = s.caption.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const w = wordSet(s.say);
    const dup = kept.some((k) => {
      if (k.caption.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === cap) return true;
      const kw = wordSet(k.say); const inter = [...w].filter((x) => kw.has(x)).length; const uni = new Set([...w, ...kw]).size;
      return uni > 0 && inter / uni >= 0.7;
    });
    if (!dup) kept.push(s);
  }
  return kept;
}

export function parseScript(txt: string, source: TopicScript['source']): TopicScript | null {
  try {
    const j = JSON.parse(String(txt).replace(/^```json|```$/g, '').trim());
    const rawScenes: ScriptScene[] = (Array.isArray(j.scenes) ? j.scenes : []).slice(0, 10).map((s: any) => ({
      say: String(s.say || '').slice(0, 140), caption: String(s.caption || '').slice(0, 48),
      focus: (['left', 'center', 'right'].includes(s.focus) ? s.focus : 'center') as ScriptScene['focus'],
      zoom: Math.min(1.5, Math.max(1, Number(s.zoom) || 1.1)), scroll: Math.min(0.8, Math.max(0, Number(s.scroll) || 0)),
      urdu: s.urdu ? String(s.urdu).slice(0, 240) : undefined,
    })).filter((s: ScriptScene) => s.say && s.caption);
    const scenes = dropRepeats(rawScenes).slice(0, 7);
    const hooks: string[] = (Array.isArray(j.hooks) ? j.hooks : []).map((h: any) => String(h).slice(0, 80)).filter(Boolean).slice(0, 6);
    if (scenes.length < 3 || hooks.length < 2 || !j.caption) return null;
    const hooksUrdu = Array.isArray(j.hooksUrdu) ? j.hooksUrdu.map((h: any) => String(h).slice(0, 120)).filter(Boolean).slice(0, 6) : undefined;
    const all = `${hooks.join(' ')} ${scenes.map((s) => `${s.say} ${s.caption}`).join(' ')} ${j.caption} ${j.title || ''} ${j.cta || ''}`;
    if (!compliant(all)) return null;
    let caption = String(j.caption).trim(); if (!/not financial advice/i.test(caption)) caption += '\n\nEducational content, not financial advice. Trading carries risk.';
    return {
      hooks, hooksUrdu, scenes, cta: String(j.cta || 'Try it at primepipfx.site').slice(0, 80), ctaUrdu: j.ctaUrdu ? String(j.ctaUrdu).slice(0, 160) : undefined,
      caption, title: String(j.title || '').slice(0, 100),
      hashtags: (Array.isArray(j.hashtags) ? j.hashtags : []).map((h: any) => String(h).replace(/[^\p{L}\p{N}_]/gu, '')).filter((h: string) => h.length > 1).slice(0, 12),
      keywords: (Array.isArray(j.keywords) ? j.keywords : []).map(String).slice(0, 8), source,
    };
  } catch { return null; }
}

const timeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** Gemini first (when a key is set), then the free keyless text API. Null when both fail, so the app uses its built-in writer. */
export async function writeScript(ai: any, r: ScriptRequest): Promise<TopicScript | null> {
  const prompt = buildPrompt(r);
  if (ai) for (const model of ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite']) {
    try { const res: any = await timeout(ai.models.generateContent({ model, contents: prompt, config: { temperature: 1, responseMimeType: 'application/json' } }), 25000); const s = parseScript(res.text, 'gemini'); if (s) return s; } catch { /* next */ }
  }
  // free OpenAI-compatible providers, each used only when its key is set in Render (Groq, Cerebras, OpenRouter, GitHub Models)
  for (const c of COMPAT) {
    const key = c.key(); if (!key) continue;
    for (const model of c.models) {
      try {
        const res = await timeout(fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 1, max_tokens: 2500, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }) }), 30000);
        if (!res.ok) continue; const j: any = await res.json(); const s = parseScript(String(j?.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, ''), 'free-ai'); if (s) return s;
      } catch { /* next */ }
    }
  }
  for (const model of ['openai', 'mistral']) {
    try {
      const res = await timeout(fetch('https://text.pollinations.ai/openai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, jsonMode: true, seed: r.seed || 1, messages: [{ role: 'user', content: prompt }] }) }), 30000);
      if (!res.ok) continue; const j: any = await res.json(); const s = parseScript(j?.choices?.[0]?.message?.content || '', 'free-ai'); if (s) return s;
    } catch { /* next */ }
  }
  return null;
}
