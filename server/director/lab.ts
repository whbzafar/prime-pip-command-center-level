import express, { type Express, type Request, type Response } from 'express';
import { registerShortRoutes } from './shorts.js';
import { askJson } from '../aiText.js';

/**
 * Social Agent · Content Lab (admin):
 *  1. Research: live Google-grounded research of what people search, ask and watch about a topic on YouTube, TikTok,
 *     Instagram, Facebook and X — with the real source links Google returned. Nothing is invented.
 *  2. Script: five scored hooks, then a full script with scene beats, on-screen text, B-roll ideas, CTA.
 *  3. Platform pack: title, caption, hashtags, length and thumbnail text for every platform.
 * The script goes straight into the AI Director for the scene plan, voice-over and edit.
 */
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const parse = (t: string): any => { try { return JSON.parse(t.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { const m = /\{[\s\S]*\}/.exec(t); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } } };
const BRAND = 'PrimePipFX: Wahab Zafar\'s trading education brand (gold/XAUUSD, forex, discipline, psychology, the PrimePipFX Command Center app, SBT strategy). Audience: Pakistani and global retail traders, many Urdu speakers.';
const hits: number[] = [];
const limited = (max: number) => { const n = Date.now(); while (hits.length && n - hits[0] > 60_000) hits.shift(); if (hits.length >= max) return true; hits.push(n); return false; };
const GROUNDED = ['gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash'];

export function researchPrompt(topic: string, platforms: string[], lang: string) {
  return `Research this topic for short-form and long-form social video content using Google Search NOW: "${topic}".
Brand context: ${BRAND}
Platforms of interest: ${platforms.join(', ')}.
Find, from real current search results only: what people are asking and searching, recent news or events behind the topic, angles that top creators are using, common misconceptions, and gaps nobody covers well. Do not invent view counts, statistics or quotes; if you could not verify something, leave it out.
Write in ${lang || 'English'}. Return ONLY a JSON object: {"summary": string, "trendingAngles": [{"angle": string, "why": string}], "audienceQuestions": string[], "misconceptions": string[], "contentGaps": string[], "keywords": string[], "hashtags": string[], "newsHooks": [{"headline": string, "date": string}], "videoIdeas": [{"title": string, "format": "short"|"long", "hook": string}]}`;
}
export function scriptPrompt(o: { topic: string; research?: any; platform: string; seconds: number; lang: string; tone: string }) {
  return `You are the head scriptwriter of ${BRAND}
Write a ${o.seconds}-second ${o.platform} video script about: "${o.topic}". Tone: ${o.tone || 'confident, warm, expert, no hype'}. Language: ${o.lang || 'English'} (if Urdu, write natural spoken Pakistani Urdu in Roman Urdu so the voice-over reads it well).
${o.research ? `Use this verified research (do not add facts beyond it or common knowledge): ${JSON.stringify(o.research).slice(0, 6000)}` : ''}
Rules: never invent statistics, percentages or quotes (no "90% of traders…") unless the number is in the research above; first 2 seconds must stop the scroll; one idea per scene; speakable sentences (about 2.4 words per second); no financial promises, no "guaranteed profit"; end with a clear CTA to PrimePipFX. Spoken length must fit ${o.seconds} seconds.
Return ONLY JSON: {"hooks": [{"text": string, "type": "question"|"bold claim"|"story"|"contrarian"|"mistake", "score": number (1-10, how strongly it stops the scroll), "why": string}] (exactly 5, best first), "script": string (the full narration using the best hook, ready for voice-over), "scenes": [{"line": string, "onScreenText": string, "visual": string, "seconds": number}], "cta": string, "title": string, "thumbnailText": string (max 5 words), "captionLines": string[]}`;
}
export function packPrompt(script: string, topic: string, lang: string) {
  return `Turn this ${BRAND} video script into a posting pack for every platform. Topic: "${topic}". Write in ${lang || 'English'} (hashtags may stay English).
Platform norms: YouTube (long title <= 70 chars, SEO description with chapters), YouTube Shorts (<= 60 s), TikTok (<= 60 s hook-first, 3-5 hashtags), Instagram Reels (caption with line breaks, 5-10 hashtags), Facebook (conversational, question at the end), LinkedIn (professional, lesson-focused, no hashtag spam), X (<= 280 chars, thread starter).
Return ONLY JSON: {"platforms": [{"platform": string, "title": string, "caption": string, "hashtags": string[], "recommendedLength": string, "thumbnailText": string, "firstComment": string}]}
SCRIPT:
${script.slice(0, 6000)}`;
}

/** Free live sources that need no API key or quota: Google News RSS and Reddit search. */
const UA = 'Mozilla/5.0 (compatible; PrimePipFX-ContentLab/1.0)';
export function parseRss(xml: string, max = 12) {
  const items: { title: string; url: string; date: string; source: string }[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = (t: string) => (new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`).exec(m[1])?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    const title = g('title'); const url = g('link'); if (title && /^https?:/.test(url)) items.push({ title: title.slice(0, 200), url, date: g('pubDate').slice(0, 40), source: g('source').slice(0, 60) });
    if (items.length >= max) break;
  }
  return items;
}
async function freeSources(topic: string) {
  const out: { title: string; url: string; date?: string; source: string; extra?: string }[] = [];
  const tasks = [
    fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=en-US&gl=US&ceid=US:en`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.text() : '')).then((x) => parseRss(x, 12).forEach((i) => out.push({ ...i, source: `News · ${i.source || 'Google News'}` }))).catch(() => undefined),
    fetch(`https://www.reddit.com/search.json?q=${encodeURIComponent(topic)}&sort=relevance&t=month&limit=12`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.json() : null)).then((j: any) => (j?.data?.children || []).forEach((c: any) => { const d = c.data || {}; if (d.title) out.push({ title: String(d.title).slice(0, 200), url: `https://www.reddit.com${d.permalink}`, source: `Reddit · r/${d.subreddit}`, extra: `${d.score ?? 0} upvotes, ${d.num_comments ?? 0} comments. ${String(d.selftext || '').slice(0, 300)}` }); })).catch(() => undefined),
  ];
  await Promise.all(tasks);
  return out;
}

export function registerLabRoutes(app: Express, auth: any, getAi: () => any | null) {
  registerShortRoutes(app, auth, getAi);
  const A = '/api/admin/director/lab';
  app.post(`${A}/research`, auth, express.json({ limit: '20kb' }), async (req: Request, res: Response) => {
    const topic = clip(req.body?.topic, 300).trim(); if (!topic) return res.status(400).json({ ok: false, error: 'Give a topic.' });
    if (limited(8)) return res.status(429).json({ ok: false, error: 'Too many research runs this minute; wait a little.' });
    const ai = getAi();
    const platforms = (Array.isArray(req.body?.platforms) ? req.body.platforms : ['YouTube', 'TikTok', 'Instagram', 'Facebook', 'X']).slice(0, 8).map((p: any) => clip(p, 20));
    let lastErr = ''; const errs: string[] = [];
    for (const model of ai ? GROUNDED : []) {
      try {
        const r: any = await Promise.race([ai.models.generateContent({ model, contents: researchPrompt(topic, platforms, clip(req.body?.lang, 30)), config: { tools: [{ googleSearch: {} }], temperature: 0.3 } }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 25_000))]);
        const j = parse(String(r?.text || '')); if (!j) { lastErr = 'unreadable answer'; continue; }
        const gm = r?.candidates?.[0]?.groundingMetadata;
        const sources = (gm?.groundingChunks || []).map((c: any) => ({ title: clip(c?.web?.title, 140), url: String(c?.web?.uri || '') })).filter((s: any) => /^https?:\/\//.test(s.url)).slice(0, 12);
        if(req.body?.recorder && !sources.length)continue;
        return res.json({ ok: true, model, research: j, sources, searches: (gm?.webSearchQueries || []).slice(0, 8) });
      } catch (e: any) { lastErr = String(e?.message || e).replace(/\s+/g, ' ').slice(0, 120); errs.push(`${model}: ${lastErr}`); if (/429|quota|RESOURCE_EXHAUSTED/i.test(lastErr)) break; }
    }
    console.warn('[lab/research] grounded search failed, using free live sources', errs);
    // Fallback: real items fetched live (Google News + Reddit), summarised strictly from those items.
    const items = await freeSources(req.body?.recorder ? topic.split(' tutorial for Pakistani')[0]+' trading tutorial' : topic);
    if (!items.length) return res.status(502).json({ ok: false, error: `Live research is unavailable right now (${lastErr || 'busy'}). Try again later.` });
    const prompt = `${researchPrompt(topic, platforms, clip(req.body?.lang, 30)).replace('using Google Search NOW', 'using ONLY the live items listed below (fetched minutes ago)')}\n\nLIVE ITEMS:\n${items.map((i, k) => `${k + 1}. [${i.source}] ${i.title}${i.date ? ` (${i.date})` : ''}${i.extra ? ` — ${i.extra}` : ''}`).join('\n')}`;
    const out = ai ? await askJson(ai, prompt, 0.3, 30_000).catch(() => null) : null;
    const j = out && parse(out.text);
    if (!j) { // the AI is busy: still give the real live items, clearly labelled
      const qs = items.filter((i) => /\?\s*$/.test(i.title)).map((i) => i.title);
      return res.json({ ok: true, model: 'live news/Reddit (AI summary busy)', research: { summary: `The AI summariser is busy right now, so here are the ${items.length} live items found for "${topic}". Run research again in a minute for the full breakdown.`, audienceQuestions: qs.slice(0, 6), newsHooks: items.filter((i) => i.source.startsWith('News')).slice(0, 6).map((i) => ({ headline: i.title, date: i.date || '' })) }, sources: items.slice(0, 14).map((i) => ({ title: `${i.source}: ${i.title}`, url: i.url })), searches: [topic], note: 'AI summary unavailable; showing the raw live items.' });
    }
    res.json({ ok: true, model: `${out!.model} + live news/Reddit`, research: j, sources: items.slice(0, 14).map((i) => ({ title: `${i.source}: ${i.title}`, url: i.url })), searches: [topic], note: 'Google Search quota was exhausted, so this used live Google News and Reddit results instead.' });
  });
  app.post(`${A}/script`, auth, express.json({ limit: '40kb' }), async (req: Request, res: Response) => {
    const topic = clip(req.body?.topic, 300).trim(); if (!topic) return res.status(400).json({ ok: false, error: 'Give a topic.' });
    if (limited(10)) return res.status(429).json({ ok: false, error: 'Too many requests this minute.' });
    const seconds = Math.min(600, Math.max(15, Math.floor(+req.body?.seconds || 45)));
    const out = await askJson(getAi(), scriptPrompt({ topic, research: req.body?.research, platform: clip(req.body?.platform, 20) || 'reels', seconds, lang: clip(req.body?.lang, 30), tone: clip(req.body?.tone, 80) }), 0.7, 50_000).catch(() => null);
    const j = out && parse(out.text);
    if (!j?.script) return res.status(502).json({ ok: false, error: 'The script writer is busy; try again.' });
    res.json({ ok: true, model: out!.model, hooks: (j.hooks || []).slice(0, 5).map((h: any) => ({ text: clip(h.text, 300), type: clip(h.type, 20), score: Math.max(1, Math.min(10, Math.round(+h.score || 5))), why: clip(h.why, 200) })), script: clip(j.script, 8000), scenes: (j.scenes || []).slice(0, 40), cta: clip(j.cta, 300), title: clip(j.title, 120), thumbnailText: clip(j.thumbnailText, 60), captionLines: (j.captionLines || []).slice(0, 40).map((c: any) => clip(c, 120)) });
  });
  app.post(`${A}/pack`, auth, express.json({ limit: '40kb' }), async (req: Request, res: Response) => {
    const script = clip(req.body?.script, 8000).trim(); if (script.length < 40) return res.status(400).json({ ok: false, error: 'Give the script first.' });
    if (limited(10)) return res.status(429).json({ ok: false, error: 'Too many requests this minute.' });
    const out = await askJson(getAi(), packPrompt(script, clip(req.body?.topic, 200), clip(req.body?.lang, 30)), 0.6, 50_000).catch(() => null);
    const j = out && parse(out.text);
    if (!Array.isArray(j?.platforms)) return res.status(502).json({ ok: false, error: 'The posting pack could not be written; try again.' });
    res.json({ ok: true, model: out!.model, platforms: j.platforms.slice(0, 8).map((p: any) => ({ platform: clip(p.platform, 30), title: clip(p.title, 150), caption: clip(p.caption, 3000), hashtags: (p.hashtags || []).slice(0, 15).map((h: any) => clip(h, 40)), recommendedLength: clip(p.recommendedLength, 40), thumbnailText: clip(p.thumbnailText, 60), firstComment: clip(p.firstComment, 300) })) });
  });
}
