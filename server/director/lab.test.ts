import { describe, it, expect } from 'vitest';
import { researchPrompt, scriptPrompt, packPrompt } from './lab.js';
describe('content lab prompts', () => {
  it('research uses live search, forbids invented stats and asks for structured angles', () => {
    const p = researchPrompt('gold before NFP', ['YouTube', 'TikTok'], 'English');
    expect(p).toContain('Google Search'); expect(p).toContain('Do not invent'); expect(p).toContain('trendingAngles'); expect(p).toContain('YouTube, TikTok');
  });
  it('script asks for 5 scored hooks, fits the length, no profit promises, Roman Urdu for voice-over', () => {
    const p = scriptPrompt({ topic: 't', platform: 'reels', seconds: 45, lang: 'Roman Urdu', tone: '' });
    expect(p).toContain('exactly 5'); expect(p).toContain('45 seconds'); expect(p).toContain('guaranteed profit'); expect(p).toContain('Roman Urdu');
  });
  it('posting pack covers every platform', () => {
    const p = packPrompt('script text here that is long enough', 'topic', 'English');
    for (const x of ['YouTube', 'TikTok', 'Instagram Reels', 'Facebook', 'LinkedIn', 'X']) expect(p).toContain(x);
  });
});

import { parseRss } from './lab.js';
it('reads Google News RSS items with links', () => {
  const x = '<rss><channel><item><title><![CDATA[Gold jumps before NFP &amp; Fed]]></title><link>https://news.example/a</link><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate><source url="x">Reuters</source></item></channel></rss>';
  expect(parseRss(x)).toEqual([{ title: 'Gold jumps before NFP & Fed', url: 'https://news.example/a', date: 'Mon, 01 Dec 2026 10:00:00 GMT', source: 'Reuters' }]);
});
