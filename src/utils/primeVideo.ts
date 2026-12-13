/** Only a single public video ID crosses the API boundary, never a supplied host, query or playlist. */
export function youtubeId(input: string): string | null {
  try {
    const u = new URL(input);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    let id: string | null = null;
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
    else if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)) {
      id = u.pathname === '/watch' ? u.searchParams.get('v') :
        /^\/(?:shorts|live|embed|v)\/([^/]+)\/?$/.exec(u.pathname)?.[1] ?? null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export const studyPrompt='Return up to eight study cards based on the supplied video. Use one short question | answer [mm:ss] per line, with an actual supporting timestamp.';

export function studyLines(answer: string): string[] {
  const cards = new Map<string, string>();
  for (const line of answer.split(/\r?\n/)) {
    const fields = line.trim().replace(/^[\s>*#•-]*\|?/, '').replace(/\|\s*$/, '').split('|')
      .map(field => field.replace(/\*\*|\x60/g, '').trim());
    if (fields.length < 2 || fields.length > 3) continue;
    const question = fields[0].replace(/^(?:\d+[.)]\s*|Q:\s*)/i, '').trim();
    const reply = fields.slice(1).join(' ').replace(/^A:\s*/i,'').trim();
    if (!question || !reply || /^question$/i.test(question)) continue;
    if (!/\b(?:\d{1,2}:)?\d{1,3}:[0-5]\d\b/.test(question+' '+reply)) continue;
    const key = question.toLowerCase();
    if (!cards.has(key)) cards.set(key,question+' | '+reply);
    if (cards.size===8) break;
  }
  if(!cards.size)for(const line of answer.split(/\r?\n/)){
    const at=line.match(/\b(?:\d{1,2}:)?\d{1,3}:[0-5]\d\b/)?.[0];
    if(at&&line.length>at.length+10)cards.set(at,'What happened at '+at+'? | '+line.trim());
    if(cards.size>=8)break;
  }
  return [...cards.values()];
}
