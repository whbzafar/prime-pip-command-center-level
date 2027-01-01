/**
 * Is somebody asking Prime to make a finished thing: a film, a picture, a poster, a card, a sound …? English, Roman Urdu/Hindi, Urdu and Hindi.
 * Apps, games and websites belong to the project studio, indicators and robots to the trading builders, lesson diagrams to the diagram maker.
 */
const VERB = /\b(?:make|create|generate|produce|design|draw|paint|render|record|animate|compose|prepare|give me|i (?:want|need)|send me|banao|bana(?:o|en|ein|iye|yen)?|bnao|bana\s*(?:do|dein|den|dijiye)|bna\s*do|tayyar\s*kar\w*|taiyar\s*kar\w*|chahiye|chahie)\b|بنا|تیار کر|چاہیے|चाहिए|बना/i;
/** Words that always mean a finished file. */
const THING: [string, RegExp][] = [
  ['video', /\b(?:videos?|films?|movies?|reels?|short film|youtube shorts?|animations?|animated (?!website|site|app|game)\w+|trailers?|intros?|outros?|clips?)\b|ویڈیو|فلم|वीडियो|फिल्म/i],
  ['GIF', /\bgifs?\b/i],
  ['comic', /\bcomics?(?: strips?)?\b|\bmanga\b/i],
  ['poster', /\bposters?\b|پوسٹر|पोस्टर/i], ['banner', /\bbanners?\b/i], ['flyer', /\b(?:flyers?|leaflets?|brochures?)\b/i], ['thumbnail', /\bthumbnails?\b/i], ['logo', /\blogos?\b|لوگو|लोगो/i],
  ['card', /\b(?:business|visiting|greeting|birthday|eid|wedding|name|thank[- ]?you|invitation) ?cards?\b|\binvitations?\b|کارڈ|دعوت نامہ/i], ['certificate', /\bcertificates?\b/i],
  ['infographic', /\binfographics?\b/i], ['mind map', /\b(?:mind|concept) ?maps?\b/i], ['floor plan', /\b(?:floor|house) ?plans?\b/i], ['worksheet', /\b(?:worksheets?|crosswords?|word ?search|sudoku|colou?ring (?:page|book)s?)\b/i],
  ['sound', /\b(?:sound effects?|ringtones?|sounds? of|(?:thunder|rain|ocean|wind|engine|bell|notification) sounds?)\b/i], ['voice-over', /\b(?:voice[- ]?overs?|narrations?|audio ?books?|podcasts?)\b/i],
  ['QR code', /\bqr(?: ?codes?)?\b/i], ['calendar', /\b(?:calendar files?|wall calendar|printable calendar)\b/i], ['e-book', /\b(?:e-?books?|epub)\b/i], ['sticker', /\b(?:stickers?|memes?)\b/i], ['wallpaper', /\bwallpapers?\b/i],
];
/** Pictures, unless a lesson diagram or a chart is meant. */
const PICTURE = /\b(?:pictures?|images?|photos?|photographs?|paintings?|illustrations?|art ?works?|portraits?|landscapes?|tasveer\w*|tasweer\w*|tasvir\w*)\b|تصویر|तस्वीर/i;
const CHART = /\b(?:charts?|candles?|candlesticks?|patterns?|diagrams?|flow ?charts?|support|resistance|fibonacci|indicators?|trend ?lines?|order blocks?|fvg|setup|screenshots?)\b|خاکہ/i;
const SOFTWARE = /^(?:(?!\b(?:for|about|of|with|from|on)\b).){0,70}?\b(?:games?|web ?sites?|landing pages?|web ?apps?|apps?|application|dashboards?|calculators?|simulators?|quiz|quizzes|tracker|planner)\b(?!\s*(?:icons?|logos?|posters?|thumbnails?|banners?|videos?|trailers?|intros?|ads?))/i;
const TRADING_CODE = /\b(?:pine ?script|pine|mql[45]|expert advisor|\bea\b|trading bot|robot|strategy|backtest\w*)\b(?!.{0,40}\b(?:videos?|posters?|thumbnails?|infographics?|comics?))/i;
/** The words for it are wanted, or something about it, not the thing itself. */
const WORDS = /^(?:how|what|why|when|where|which|who|is|are|does|do|did|can i|could i|should|explain|tell me|kaise|kese|kya|kyun|kab|kahan)\b|\b(?:script|caption|captions|title|titles|hashtags?|ideas?|description|lyrics|text|transcript|summary|summari[sz]e|notes) (?:for|of|from|about)\b|\b(?:write|draft|translate|summari[sz]e|open|play|watch|show me (?:the|my)|find|search|download|upload|delete|remove|edit|analy[sz]e|explain)\b.{0,30}\b(?:videos?|films?|movies?|pictures?|images?|photos?|posters?)\b|^(?:kaise|کیسے|کیا)/i;

export interface Wish { what: string; /** Nothing is said about what it should show. */ vague: boolean }
const EMPTY = new Set('a an the me my for of to on about with please prime hey can could you your i we want need some one new nice good best short small quick beautiful professional full hd 4k just now now. do dein den dijiye karo kar karen ek koi aik acha achi mujhe meri mera mere liye ke ki ka ko par pe make create generate produce design draw paint render record animate compose prepare give send banao bana banaen banaein bnao bna tayyar taiyar chahiye chahie second seconds minute minutes of in'.split(' '));

export function makeWish(text: string): Wish | null {
  const t = text.trim(); if (t.length < 5 || t.length > 2400 || !VERB.test(t) || WORDS.test(t.replace(/^(?:(?:hey|please|prime|can you|could you|kindly)[, ]+)+/i, '')) || SOFTWARE.test(t) || TRADING_CODE.test(t) || /https?:\/\/\S*(?:youtu|drive\.google)/i.test(t) || /\b(?:don['’]?t|do not|never|stop|cancel)\b/i.test(t)) return null;
  const hit = THING.find(([, re]) => re.test(t)); const what = hit?.[0] ?? (PICTURE.test(t) && !CHART.test(t) ? 'picture' : ''); if (!what) return null;
  const rest = t.toLowerCase().replace(what === 'sound' ? /\b(?:sound effects?|ringtones?|sounds?(?: of)?)\b/ : hit?.[1] ?? PICTURE, ' ').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w) => w && !EMPTY.has(w) && !/^\d+$/.test(w) && !/^(?:بنا\S*|دو|دیں|ایک|کوئی|مجھے|تیار|کریں|کرو|چاہیے|बना\S*|दो|एक|मुझे|चाहिए)$/.test(w));
  return { what, vague: rest.join('').length < 3 };
}
