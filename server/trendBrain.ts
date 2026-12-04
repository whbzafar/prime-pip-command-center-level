// Trend Brain: free, cached trend intelligence for short-form video (all platforms).
// Sources: Google Trends daily RSS (PK + US), a per-platform playbook, and the app's own performance analytics.
// Everything fails soft: with no network the playbook alone still produces a strong brief.

export type Platform = 'tiktok' | 'instagram' | 'youtube' | 'facebook';

export interface PlatformPlaybook {
  hookSeconds: number; idealLength: [number, number]; captionRule: string; hashtagCount: number;
  formats: string[]; edit: { cutEverySec: number; captions: string; punch: boolean; loopEnding: boolean; progressBar: boolean };
}

export const PLAYBOOK: Record<Platform, PlatformPlaybook> = {
  tiktok: { hookSeconds: 1.5, idealLength: [18, 35], captionRule: 'One-line hook, keyword in the first 5 words, 3-5 hashtags, end with a comment question.', hashtagCount: 5,
    formats: ['3 mistakes', 'myth vs truth', 'POV walk-through', 'stop doing X', 'before / after the tool', 'part 1 of a series'],
    edit: { cutEverySec: 2.2, captions: 'karaoke word-by-word', punch: true, loopEnding: true, progressBar: true } },
  instagram: { hookSeconds: 2, idealLength: [20, 40], captionRule: 'Hook line, 2-3 value lines, save/share CTA, 5-8 hashtags. Searchable keywords in the caption and on screen.', hashtagCount: 6,
    formats: ['save-worthy checklist', 'myth vs truth', 'screen walk-through', '3 mistakes', 'tool demo with result'],
    edit: { cutEverySec: 2.6, captions: 'big bold phrases', punch: true, loopEnding: true, progressBar: true } },
  youtube: { hookSeconds: 2.5, idealLength: [25, 55], captionRule: 'Title with the search phrase first, description with 2 keyword sentences, 3 hashtags.', hashtagCount: 3,
    formats: ['how to in 30 seconds', 'mistake explained', 'tool tour', 'question then answer'],
    edit: { cutEverySec: 3, captions: 'clean subtitles', punch: false, loopEnding: true, progressBar: true } },
  facebook: { hookSeconds: 2.5, idealLength: [20, 45], captionRule: 'Plain-language hook, one idea, soft CTA, 2-3 hashtags. Captions on screen (most watch muted).', hashtagCount: 3,
    formats: ['story hook', 'tip list', 'tool demo', 'myth vs truth'],
    edit: { cutEverySec: 3, captions: 'large burned-in captions', punch: false, loopEnding: false, progressBar: true } },
};

export interface TrendItem { title: string; traffic?: string; geo: string }
export interface TrendBrief {
  at: number; platform: Platform; trends: TrendItem[]; formats: string[]; hookStyles: string[];
  hashtags: string[]; editPlan: PlatformPlaybook['edit'] & { hookSeconds: number; idealLength: [number, number] };
  promptNote: string; sources: string[];
}

let cache: { at: number; items: TrendItem[]; live: boolean } | null = null;
const TTL = 45 * 60_000;

function parseRss(xml: string, geo: string): TrendItem[] {
  const out: TrendItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const t = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(m[1])?.[1]?.trim();
    const tr = /<ht:approx_traffic>([^<]+)<\/ht:approx_traffic>/.exec(m[1])?.[1]?.trim();
    if (t) out.push({ title: t.slice(0, 80), traffic: tr, geo });
    if (out.length >= 12) break;
  }
  return out;
}

async function fetchTrends(): Promise<{ items: TrendItem[]; live: boolean }> {
  if (cache && Date.now() - cache.at < TTL) return cache;
  const items: TrendItem[] = [];
  for (const geo of ['PK', 'US']) {
    try {
      const r = await fetch(`https://trends.google.com/trending/rss?geo=${geo}`, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 PrimePipFX' } });
      if (r.ok) items.push(...parseRss(await r.text(), geo));
    } catch { /* offline or blocked: playbook still works */ }
  }
  cache = { at: Date.now(), items, live: items.length > 0 };
  return cache;
}

const FINANCE = /gold|xau|dollar|usd|fed|rate|inflation|oil|bitcoin|btc|stock|market|forex|nfp|cpi|trump|economy|bank|silver|gdp|tariff|rupee|psx|sbp/i;

/** Builds a brief for one platform. `winning` are hook styles that performed best in the app's own analytics. */
export async function buildBrief(platform: Platform, winning: string[] = []): Promise<TrendBrief> {
  const pb = PLAYBOOK[platform] || PLAYBOOK.tiktok; const t = await fetchTrends();
  const trends = [...t.items.filter((x) => FINANCE.test(x.title)), ...t.items.filter((x) => !FINANCE.test(x.title))].slice(0, 8);
  const hookStyles = [...new Set([...winning.slice(0, 3), 'counter-intuitive claim', 'pain point', 'curiosity gap', 'stop doing X', 'direct audience call-out'])].slice(0, 6);
  const hashtags = ['xauusd', 'gold', 'forextrading', 'tradingtips', 'smartmoney', 'learntotrade', 'riskmanagement', 'primepipfx'].slice(0, pb.hashtagCount + 3);
  const live = trends.filter((x) => FINANCE.test(x.title)).map((x) => x.title).slice(0, 4);
  const promptNote = [
    `TREND BRIEF for ${platform}: hook must land in ${pb.hookSeconds}s; ideal length ${pb.idealLength[0]}-${pb.idealLength[1]}s.`,
    `Formats working now: ${pb.formats.join(', ')}. Pick ONE and say which in the first scene.`,
    live.length ? `Live finance topics people are searching right now: ${live.join('; ')}. Tie the hook to one only if it truly fits the feature.` : '',
    winning.length ? `Hook styles that performed best for this channel: ${winning.slice(0, 3).join(', ')}.` : '',
    `Caption rule: ${pb.captionRule}`,
    'End with a loop: the last line should make the first line make sense again, and ask one comment question.',
  ].filter(Boolean).join('\n');
  return { at: Date.now(), platform, trends, formats: pb.formats, hookStyles, hashtags, editPlan: { ...pb.edit, hookSeconds: pb.hookSeconds, idealLength: pb.idealLength }, promptNote, sources: t.live ? ['Google Trends (PK, US)', 'platform playbook'] : ['platform playbook'] };
}
