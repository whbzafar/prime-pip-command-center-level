import type { AssetResult, PairResult } from '../macro/types.js';
import type { SurpriseRow } from '../macro/surprise.js';
import type { TvEvent } from '../macro/sources/tvCalendar.js';
import type { Lab } from '../../src/components/marketLab/lab.js';
import type { AutoColumn, AutoGroup, AutoRow } from '../../src/components/marketLab/auto.js';
import type { CategoryBrief, Two } from '../../src/data/briefs.js';
import { groupTitle } from '../../src/components/fundamentalAnalysis/marketGroups.js';
import { passes, PRESETS, sorted, type Company } from '../../src/components/marketLab/screener.js';

/**
 * RECIPES of the tool builder. A recipe is a question a trader asks, the data it needs, and how the answer is put together.
 * It never invents: when data is missing, too old or too thin it returns `wait` with the reason, and the tool is not shown.
 */
export interface Table { ok: boolean; at?: string; asOf?: string; maxAgeDays?: number; source?: string; rows?: any[]; title?: Two; columns?: AutoColumn[]; error?: string }
export interface Context {
  now: number; assets: AssetResult[]; pairs: PairResult[]; surprise: SurpriseRow[]; companies: Company[]; companiesAt: string | null; lab: Lab['parts'] | null; tables: Record<string, Table>; events: TvEvent[];
  /** Scores of earlier days, kept by the builder itself: day → symbol → score. */
  history: Record<string, Record<string, number>>;
}
export type Outcome = { rows: AutoRow[]; asOf: string; source: string } | { wait: string };
export interface Recipe { id: string; group: AutoGroup; name: Two; question: Two; brief: Omit<CategoryBrief, 'name'>; columns: AutoColumn[]; least?: number; build: (c: Context) => Outcome }

const DAY = 86_400_000, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const col = (id: string, name: string, kind: AutoColumn['kind'] = 'text', digits?: number): AutoColumn => ({ id, name, kind, ...(digits === undefined ? {} : { digits }) });
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const newest = (l: (string | null | undefined)[]) => l.filter((x): x is string => !!x).sort().at(-1) ?? '';
/** The table if it is complete and young enough, otherwise the reason. */
export function young(c: Context, id: string): Table | string {
  const t = c.tables[id]; if (!t?.rows?.length || !t.asOf) return t?.error ? `The source did not answer: ${t.error}` : 'This data is collected for the first time.';
  const at = Date.parse(t.asOf.length === 7 ? `${t.asOf}-28` : t.asOf); const age = Math.floor((c.now - at) / DAY); return age > (t.maxAgeDays ?? 7) ? `The newest value is ${age} days old, at most ${t.maxAgeDays ?? 7} are allowed.` : t;
}
const before = (rows: [string, number][], days: number) => { const last = rows.at(-1); if (!last) return null; const t = Date.parse(last[0]) - days * DAY; let v: number | null = null; for (const [d, x] of rows) { if (Date.parse(d) > t) break; v = x; } return v; };
/** Share of the earlier values that were not higher, in percent. */
export const rank = (values: number[], v: number) => Math.round((values.filter((x) => x <= v).length / values.length) * 100);
const step = (en: string, ur: string): Two => [en, ur];

const NAMES: Record<string, string> = { XAUUSD: 'Gold', XAGUSD: 'Silver', USOIL: 'US oil', US30: 'US30', US500: 'US500', US100: 'NAS100', GER40: 'GER40' };
const COUNTRY: Record<string, string> = { USA: 'United States', DEU: 'Germany', ITA: 'Italy', FRA: 'France', RUS: 'Russia', CHN: 'China', CHE: 'Switzerland', IND: 'India', JPN: 'Japan', TUR: 'Türkiye', NLD: 'Netherlands', POL: 'Poland', PRT: 'Portugal', UZB: 'Uzbekistan', SAU: 'Saudi Arabia', GBR: 'United Kingdom', KAZ: 'Kazakhstan', ESP: 'Spain', AUT: 'Austria', THA: 'Thailand', SGP: 'Singapore', BEL: 'Belgium', PHL: 'Philippines', EGY: 'Egypt', SWE: 'Sweden', ZAF: 'South Africa', MEX: 'Mexico', LBY: 'Libya', GRC: 'Greece', KOR: 'South Korea', ROU: 'Romania', HUN: 'Hungary', BRA: 'Brazil', AUS: 'Australia', DNK: 'Denmark', PAK: 'Pakistan', ARG: 'Argentina', FIN: 'Finland', CZE: 'Czechia', QAT: 'Qatar', ARE: 'Emirates', JOR: 'Jordan', IDN: 'Indonesia', MYS: 'Malaysia', KGZ: 'Kyrgyzstan' };
const MODEL = 'Fundamental scores of this terminal';

export const RECIPES: Recipe[] = [
  {
    id: 'agree', group: 'currencies', name: ['Pairs where everything agrees', 'جہاں سب ایک طرف ہیں'], question: ['Which pairs have the economy and the latest news on the same side?', 'کن جوڑوں میں معیشت اور تازہ خبریں ایک ہی طرف ہیں؟'],
    columns: [col('pair', 'Pair'), col('reading', 'Direction', 'reading'), col('score', 'Score', 'score'), col('news', 'News gap', 'signed', 0)],
    brief: { what: ['It lists only the currency pairs where the fundamental score and the news surprises of the last 90 days point the same way.', 'صرف وہ کرنسی جوڑے جن میں فنڈامینٹل اسکور اور پچھلے 90 دن کی خبریں ایک ہی سمت بتاتی ہیں۔'],
      how: [step('Take the first pairs of the list. They have the clearest picture.', 'فہرست کے پہلے جوڑے لیں۔ ان کی تصویر سب سے واضح ہے۔'), step('“News gap” shows how much better the news of the first currency was than of the second.', '“News gap” بتاتا ہے کہ پہلی کرنسی کی خبریں دوسری سے کتنی بہتر تھیں۔'), step('Then look for your entry in the chart.', 'پھر چارٹ میں اپنی انٹری ڈھونڈیں۔')],
      why: [step('Two independent signs are better than one.', 'دو الگ نشانیاں ایک سے بہتر ہیں۔')], note: ['It shows a direction, not an entry.', 'یہ سمت بتاتا ہے، انٹری نہیں۔'] },
    build: (c) => {
      const s = new Map(c.surprise.filter((r) => r.growth !== null && r.count >= 8).map((r) => [r.currency, r.growth!])); if (s.size < 5) return { wait: `Only ${s.size} currencies have enough news results.` };
      const rows = c.pairs.filter((p) => p.assetClass === 'FOREX' && p.score !== null && Math.abs(p.score) >= 12 && p.confidence >= 50 && s.has(p.base) && s.has(p.quote)).map((p) => ({ p, gap: s.get(p.base)! - s.get(p.quote)! })).filter(({ p, gap }) => Math.sign(gap) === Math.sign(p.score!) && Math.abs(gap) >= 20)
        .sort((a, b) => Math.abs(b.p.score!) - Math.abs(a.p.score!)).map(({ p, gap }) => ({ pair: p.display, reading: p.score! > 0 ? 'Bullish' : 'Bearish', side: Math.sign(p.score!), score: p.score, news: gap }));
      return { rows, asOf: iso(c.now), source: `${MODEL} and economic calendar` };
    },
  },
  {
    id: 'crowd', group: 'currencies', name: ['The crowd stands on the other side', 'ہجوم دوسری طرف کھڑا ہے'], question: ['Where do most private traders bet against the fundamentals?', 'کہاں زیادہ تر عام ٹریڈر فنڈامینٹلز کے خلاف ہیں؟'],
    columns: [col('market', 'Market'), col('reading', 'Fundamentals', 'reading'), col('score', 'Score', 'score'), col('crowd', 'Crowd buying', 'percent', 0)],
    brief: { what: ['Markets where the fundamental score is clear, but at least 60% of the private traders stand on the other side.', 'وہ مارکیٹس جہاں فنڈامینٹل اسکور واضح ہے مگر کم از کم 60 فیصد عام ٹریڈر الٹی طرف ہیں۔'],
      how: [step('Read the direction of the fundamentals first, then the share of the crowd that buys.', 'پہلے فنڈامینٹلز کی سمت پڑھیں، پھر دیکھیں کتنے لوگ خرید رہے ہیں۔'), step('Trade only when your chart confirms the direction of the fundamentals.', 'ٹریڈ تبھی لیں جب چارٹ فنڈامینٹلز کی سمت کی تصدیق کرے۔')],
      why: [step('The crowd is often late. Such markets can move strongly when it has to close its trades.', 'ہجوم اکثر دیر سے آتا ہے۔ جب اسے ٹریڈ بند کرنی پڑے تو مارکیٹ تیزی سے چلتی ہے۔')] },
    build: (c) => {
      const with_ = c.pairs.filter((p) => p.retailSentiment && p.score !== null); if (with_.length < 5) return { wait: 'The positions of private traders are not available right now.' };
      const rows = with_.filter((p) => Math.abs(p.score!) >= 10 && (p.score! > 0 ? p.retailSentiment!.shortPct : p.retailSentiment!.longPct) >= 60).sort((a, b) => Math.abs(b.score!) - Math.abs(a.score!)).map((p) => ({ market: p.display, reading: p.score! > 0 ? 'Bullish' : 'Bearish', side: Math.sign(p.score!), score: p.score, crowd: round(p.retailSentiment!.longPct, 0) }));
      return { rows, asOf: iso(c.now), source: `${MODEL} and positions of private traders` };
    },
  },
  {
    id: 'news48', group: 'currencies', least: 2, name: ['Big news in the next two days', 'اگلے دو دن کی بڑی خبریں'], question: ['Which currencies have big news soon, and which are quiet?', 'کن کرنسیوں پر جلد بڑی خبر ہے، اور کون سی خاموش ہیں؟'],
    columns: [col('currency', 'Currency'), col('high', 'Big releases', 'number', 0), col('all', 'All releases', 'number', 0), col('next', 'Next big one'), col('when', 'When (UTC)')],
    brief: { what: ['It counts the economic releases of every currency for the next 48 hours.', 'یہ اگلے 48 گھنٹوں میں ہر کرنسی کی معاشی خبریں گنتا ہے۔'],
      how: [step('Currencies with big releases move suddenly. Use a small size or wait.', 'جن کرنسیوں پر بڑی خبر ہے وہ اچانک ہلتی ہیں۔ چھوٹا سائز لیں یا انتظار کریں۔'), step('Currencies without big releases follow the chart more calmly.', 'جن پر بڑی خبر نہیں وہ چارٹ کے مطابق سکون سے چلتی ہیں۔')],
      why: [step('You choose the calm pairs and avoid the surprise.', 'آپ پرسکون جوڑے چنتے ہیں اور اچانک جھٹکے سے بچتے ہیں۔')] },
    build: (c) => {
      const soon = c.events.filter((e) => e.timestamp > c.now && e.timestamp <= c.now + 2 * DAY); if (!c.events.length) return { wait: 'The calendar is still loading.' };
      const rows = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'CNY'].map((currency) => { const l = soon.filter((e) => e.currency === currency), big = l.filter((e) => e.importance >= 1).sort((a, b) => a.timestamp - b.timestamp); return { currency, high: big.length, all: l.length, next: big[0]?.title.slice(0, 60) ?? 'none', when: big[0] ? `${iso(big[0].timestamp).slice(8)}.${iso(big[0].timestamp).slice(5, 7)}. ${big[0].iso.slice(11, 16)}` : '' }; }).sort((a, b) => b.high - a.high || b.all - a.all);
      return rows.some((r) => r.all) ? { rows, asOf: iso(c.now), source: 'Economic calendar of this terminal' } : { wait: 'No releases are planned for the next two days.' };
    },
  },
  {
    id: 'moves', group: 'markets', name: ['Whose score changed most this week', 'اس ہفتے کس کا اسکور سب سے زیادہ بدلا'], question: ['Where has the fundamental picture turned?', 'فنڈامینٹل تصویر کہاں بدلی ہے؟'],
    columns: [col('market', 'Market'), col('reading', 'Change', 'reading'), col('was', 'A week ago', 'score'), col('now', 'Now', 'score'), col('change', 'Difference', 'signed')],
    brief: { what: ['It compares today’s fundamental scores with those of a week ago and shows the biggest changes.', 'یہ آج کے فنڈامینٹل اسکور کا ایک ہفتہ پہلے سے موازنہ کر کے سب سے بڑی تبدیلیاں دکھاتا ہے۔'],
      how: [step('A market that turns from minus to plus deserves a fresh look at the chart.', 'جو مارکیٹ منفی سے مثبت ہو جائے، اس کا چارٹ دوبارہ دیکھیں۔'), step('Press the market in Fundamental Indicators to read what has changed.', 'کیا بدلا، یہ پڑھنے کے لیے Fundamental Indicators میں مارکیٹ کھولیں۔')],
      why: [step('Changes matter more than high numbers. You see them early.', 'اونچے نمبر سے زیادہ تبدیلی اہم ہے۔ آپ اسے جلدی دیکھ لیتے ہیں۔')] },
    build: (c) => {
      const days = Object.keys(c.history).sort(); const want = iso(c.now - 7 * DAY); const day = days.filter((d) => d <= want).at(-1); if (!day) { const n = days.length; return { wait: `The builder keeps the scores of every day since it started. ${n} of 8 days are there.` }; } if (Date.parse(want) - Date.parse(day) > 5 * DAY) return { wait: 'Scores of a week ago are missing.' };
      const old = c.history[day]; const rows = c.assets.filter((a) => a.assetClass !== 'STOCKS' && a.score !== null && a.confidence >= 50 && Number.isFinite(old[a.symbol])).map((a) => ({ market: a.name, was: old[a.symbol], now: a.score!, change: round(a.score! - old[a.symbol]) })).filter((r) => Math.abs(r.change) >= 3).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 15).map((r) => ({ ...r, reading: r.change > 0 ? 'Better' : 'Worse', side: Math.sign(r.change) }));
      return { rows, asOf: iso(c.now), source: `${MODEL}, saved every day` };
    },
  },
  {
    id: 'awake', group: 'markets', least: 5, name: ['Markets that are waking up', 'جاگتی ہوئی مارکیٹس'], question: ['Which markets move more than usual, and which are asleep?', 'کون سی مارکیٹس معمول سے زیادہ چل رہی ہیں اور کون سی سو رہی ہیں؟'],
    columns: [col('market', 'Market'), col('reading', 'State', 'reading'), col('times', 'Against usual', 'percent', 0), col('last', 'Daily range, 5 days', 'percent', 2), col('usual', 'Usual, 60 days', 'percent', 2)],
    brief: { what: ['It compares the daily range of the last five days with the usual range of the last 60 days.', 'یہ پچھلے پانچ دن کی روزانہ حرکت کا پچھلے 60 دن کی عام حرکت سے موازنہ کرتا ہے۔'],
      how: [step('100% is a normal market. 130% means it moves a third more than usual.', '100 فیصد عام مارکیٹ ہے۔ 130 فیصد یعنی معمول سے ایک تہائی زیادہ حرکت۔'), step('In lively markets make your stop wider and your size smaller.', 'تیز مارکیٹ میں اسٹاپ کھلا رکھیں اور سائز چھوٹا۔'), step('In sleepy markets do not expect far targets.', 'سست مارکیٹ میں دور کے ہدف کی امید نہ رکھیں۔')],
      why: [step('Your stop and target fit the market of today, not of last month.', 'آپ کا اسٹاپ اور ہدف آج کی مارکیٹ کے مطابق ہوتا ہے، پچھلے مہینے کے نہیں۔')] },
    build: (c) => {
      const p = c.lab?.hours; const m = Object.entries(p?.markets ?? {}).filter(([, x]) => x.range?.adr60 > 0 && x.range.close > 0); if (!m.length) return { wait: 'The ranges of the markets are not loaded yet.' }; const at = Math.max(...m.map(([, x]) => x.range.last.t)); if (c.now - at > 8 * DAY) return { wait: `The newest day is ${iso(at)}.` };
      const rows = m.map(([s, x]) => { const times = Math.round((x.range.adr5 / x.range.adr60) * 100); return { market: NAMES[s] ?? s, times, last: round((x.range.adr5 / x.range.close) * 100, 2), usual: round((x.range.adr60 / x.range.close) * 100, 2), reading: times >= 120 ? 'Lively' : times <= 75 ? 'Asleep' : 'Normal', side: 0 }; }).sort((a, b) => b.times - a.times);
      return { rows, asOf: iso(at), source: p?.source ?? '' };
    },
  },
  {
    id: 'goldcheck', group: 'markets', least: 4, name: ['Gold check', 'گولڈ کی جانچ'], question: ['What helps gold right now, and what weighs on it?', 'اس وقت گولڈ کو کیا فائدہ دے رہا ہے اور کیا نقصان؟'],
    columns: [col('what', 'Reason'), col('reading', 'Effect on gold', 'reading'), col('now', 'Now'), col('was', 'Before'), col('note', 'Why it matters')],
    brief: { what: ['It gathers the main reasons for the gold price in one table and says for each if it helps or weighs.', 'یہ گولڈ کی قیمت کی اہم وجوہات ایک جدول میں جمع کرتا ہے اور ہر ایک کا اثر بتاتا ہے۔'],
      how: [step('Count the reasons that help and those that weigh.', 'گنیں کہ کتنی وجوہات فائدہ دے رہی ہیں اور کتنی نقصان۔'), step('Real yield and dollar are the most important ones.', 'اصل ییلڈ اور ڈالر سب سے اہم ہیں۔'), step('If most reasons agree, the direction is clearer.', 'اگر زیادہ تر وجوہات ایک طرف ہوں تو سمت زیادہ واضح ہے۔')],
      why: [step('You see the whole gold picture in ten seconds.', 'دس سیکنڈ میں گولڈ کی پوری تصویر نظر آ جاتی ہے۔')], note: ['Gold can move against these reasons for days.', 'گولڈ کئی دن ان وجوہات کے خلاف بھی چل سکتا ہے۔'] },
    build: (c) => {
      const s = c.lab?.pulse?.series ?? {}; const rows: AutoRow[] = [], dates: string[] = [], sources = new Set<string>(); const effect = (side: number) => (side > 0 ? 'Helps' : side < 0 ? 'Weighs' : 'Neutral');
      const add = (what: string, side: number, now: string, was: string, note: string, date: string, source: string) => { rows.push({ what, reading: effect(side), side, now, was, note }); dates.push(date); sources.add(source); };
      const fred = 'Federal Reserve (FRED)'; const y = s.DFII10, yb = y && before(y, 30); if (y?.length && yb !== null && yb !== undefined) { const v = y.at(-1)!; const d = v[1] - yb; add('Real 10-year yield', d < -0.05 ? 1 : d > 0.05 ? -1 : 0, `${v[1].toFixed(2)}%`, `${yb.toFixed(2)}% a month ago`, 'Bonds that pay less after inflation make gold more attractive', v[0], fred); }
      const u = s.DTWEXBGS, ub = u && before(u, 30); if (u?.length && ub) { const v = u.at(-1)!; const d = (v[1] / ub - 1) * 100; add('US dollar', d < -0.5 ? 1 : d > 0.5 ? -1 : 0, v[1].toFixed(1), `${ub.toFixed(1)} a month ago`, 'A weaker dollar makes gold cheaper for the rest of the world', v[0], fred); }
      const i = s.T10YIE, ib = i && before(i, 30); if (i?.length && ib !== null && ib !== undefined) { const v = i.at(-1)!; const d = v[1] - ib; add('Expected inflation', d > 0.05 ? 1 : d < -0.05 ? -1 : 0, `${v[1].toFixed(2)}%`, `${ib.toFixed(2)}% a month ago`, 'People buy gold when they fear rising prices', v[0], fred); }
      const g = young(c, 'gold'); if (typeof g !== 'string') { const l = g.rows!.filter((r) => typeof r.quarter === 'number'); const sum = round(l.reduce((a, r) => a + r.quarter, 0), 0); if (l.length >= 10) add('Central banks', sum > 20 ? 1 : sum < -20 ? -1 : 0, `${sum > 0 ? '+' : ''}${sum} tonnes`, 'in three months', 'They buy large amounts and keep them for years', `${g.asOf}-28`, 'IMF'); }
      const f = s.STLFSI4, fb = f && before(f, 30); if (f?.length && fb !== null && fb !== undefined) { const v = f.at(-1)!; add('Stress in the markets', v[1] > 0.5 ? 1 : v[1] < fb - 0.3 ? -1 : 0, v[1].toFixed(2), `${fb.toFixed(2)} a month ago, 0 is normal`, 'In fear, money flows into gold', v[0], fred); }
      const a = c.assets.find((x) => x.symbol === 'XAU'); if (a && a.score !== null && a.confidence >= 50) add('Score of this terminal', a.score >= 10 ? 1 : a.score <= -10 ? -1 : 0, `${a.score > 0 ? '+' : ''}${a.score}`, 'from −100 to +100', 'All fundamental figures for gold together', iso(c.now), MODEL);
      return rows.length ? { rows, asOf: newest(dates.filter((d) => Date.parse(d) <= c.now)), source: [...sources].join(', ') } : { wait: 'The US data is not loaded yet.' };
    },
  },
  {
    id: 'centralgold', group: 'markets', least: 10, name: ['Gold of the central banks', 'مرکزی بینکوں کا سونا'], question: ['Which countries buy gold and which sell?', 'کون سے ملک سونا خرید رہے ہیں اور کون بیچ رہے ہیں؟'],
    columns: [col('country', 'Country'), col('reading', 'In 12 months', 'reading'), col('year', 'Change, 12 months (t)', 'signed'), col('quarter', 'Change, 3 months (t)', 'signed'), col('tonnes', 'Holds (tonnes)', 'number', 0), col('month', 'Month', 'date')],
    brief: { what: ['The official gold reserves of about 40 countries, from the International Monetary Fund.', 'تقریباً 40 ملکوں کے سرکاری سونے کے ذخائر، انٹرنیشنل مانیٹری فنڈ سے۔'],
      how: [step('The biggest buyers of the last twelve months stand at the top, the sellers at the bottom.', 'پچھلے بارہ مہینوں کے سب سے بڑے خریدار اوپر ہیں، بیچنے والے نیچے۔'), step('Compare three months with twelve months to see if buying gets faster.', 'تین مہینے کا بارہ مہینے سے موازنہ کریں کہ خریداری تیز ہو رہی ہے یا نہیں۔')],
      why: [step('Central banks are among the largest buyers of gold. Their direction supports the price for a long time.', 'مرکزی بینک سونے کے سب سے بڑے خریداروں میں ہیں۔ ان کی سمت قیمت کو لمبے عرصے تک سہارا دیتی ہے۔')], note: ['Countries report one to three months late.', 'ملک ایک سے تین مہینے دیر سے رپورٹ کرتے ہیں۔'] },
    build: (c) => { const t = young(c, 'gold'); if (typeof t === 'string') return { wait: t }; const rows = t.rows!.filter((r) => COUNTRY[r.country] && typeof r.year === 'number').sort((a, b) => b.year - a.year || b.tonnes - a.tonnes).map((r) => ({ country: COUNTRY[r.country], reading: r.year > 0.4 ? 'Buys' : r.year < -0.4 ? 'Sells' : 'Unchanged', side: r.year > 0.4 ? 1 : r.year < -0.4 ? -1 : 0, year: r.year, quarter: r.quarter, tonnes: r.tonnes, month: r.at })); return { rows, asOf: t.asOf!, source: t.source! }; },
  },
  {
    id: 'fear', group: 'mood', least: 3, name: ['Fear or calm', 'ڈر یا سکون'], question: ['How nervous are shares, options, politics and crypto today?', 'آج شیئرز، آپشنز، سیاست اور کرپٹو میں کتنی گھبراہٹ ہے؟'],
    columns: [col('gauge', 'Gauge'), col('reading', 'Reading', 'reading'), col('now', 'Now', 'number', 2), col('month', 'A month ago', 'number', 2), col('place', 'More nervous than on … of days', 'percent', 0), col('date', 'Date', 'date')],
    brief: { what: ['Several fear gauges from different markets in one table, each compared with its own past.', 'مختلف مارکیٹس کے ڈر کے پیمانے ایک جدول میں، ہر ایک کا اپنے ماضی سے موازنہ۔'],
      how: [step('Look at the last column but one: 90% means the market is more nervous than on 90 of 100 days.', 'آخر سے پہلا کالم دیکھیں: 90 فیصد یعنی مارکیٹ 100 میں سے 90 دنوں سے زیادہ گھبرائی ہوئی ہے۔'), step('When most gauges show fear, gold and the dollar are often wanted and shares fall fast.', 'جب زیادہ تر پیمانے ڈر دکھائیں تو سونا اور ڈالر مانگ میں ہوتے ہیں اور شیئرز تیزی سے گرتے ہیں۔'), step('Extreme fear is also where many falls have ended.', 'حد سے زیادہ ڈر پر اکثر گراوٹ ختم بھی ہوئی ہے۔')],
      why: [step('You know the mood before you choose the direction.', 'سمت چننے سے پہلے آپ مارکیٹ کا مزاج جان لیتے ہیں۔')] },
    build: (c) => {
      const rows: AutoRow[] = [], sources = new Set<string>(); const word = (p: number) => (p >= 90 ? 'Fear' : p >= 70 ? 'Nervous' : p <= 15 ? 'Very calm' : 'Normal'), side = (p: number) => (p >= 70 ? -1 : 0);
      /** `calmHigh`: for a gauge where a high number means greed. */
      const add = (gauge: string, series: [string, number][], source: string, smooth = 1, calmHigh = false, maxAge = 12) => { const l: [string, number][] = smooth === 1 ? series : series.flatMap((x, i) => (i >= smooth - 1 ? [[x[0], mean(series.slice(i - smooth + 1, i + 1).map((y) => y[1]))] as [string, number]] : [])); if (l.length < 30) return; const v = l.at(-1)!; if (c.now - Date.parse(v[0]) > maxAge * DAY) return; const m = before(l, 30); const p = rank(l.map((x) => x[1]), v[1]), place = calmHigh ? 100 - p : p; rows.push({ gauge, reading: word(place), side: side(place), now: round(v[1], 2), month: m === null ? null : round(m, 2), place, date: v[0] }); sources.add(source); };
      const v = c.lab?.vix?.terms?.find((t) => t.id === 'VIX'); if (v) add('US shares (VIX)', v.rows, 'Cboe'); const s = c.lab?.pulse?.series; if (s?.STLFSI4) add('US financial stress', s.STLFSI4, 'Federal Reserve (FRED)', 1, false, 16);
      const pc = young(c, 'putcall'); if (typeof pc !== 'string') add('Options on shares, put/call, 10 days', pc.rows!.map((r) => [r.date, r.shares]), 'Cboe', 10); const po = young(c, 'policy'); if (typeof po !== 'string') add('Politics in US newspapers, 30 days', po.rows!.map((r) => [r.date, r.value]), 'Baker, Bloom and Davis', 30, false, 20); const cr = young(c, 'crypto'); if (typeof cr !== 'string') add('Crypto (0 fear, 100 greed)', cr.rows!.map((r) => [r.date, r.value]), 'alternative.me', 1, true);
      return rows.length ? { rows, asOf: newest(rows.map((r) => String(r.date))), source: [...sources].join(', ') } : { wait: 'The gauges are not loaded yet.' };
    },
  },
  {
    id: 'insiders', group: 'shares', least: 5, name: ['What managers do with their own shares', 'مینیجر اپنے شیئرز کا کیا کر رہے ہیں'], question: ['In which companies do managers buy with their own money?', 'کن کمپنیوں میں مینیجر اپنے پیسوں سے خرید رہے ہیں؟'],
    columns: [col('company', 'Company'), col('reading', 'Last 90 days', 'reading'), col('bought', 'Bought', 'dollars'), col('buyers', 'Buyers', 'number', 0), col('sold', 'Sold', 'dollars'), col('last', 'Newest trade', 'date')],
    brief: { what: ['Real purchases and sales by directors and managers of large US companies in the last 90 days.', 'بڑی امریکی کمپنیوں کے ڈائریکٹرز اور مینیجرز کی پچھلے 90 دن کی اصل خرید و فروخت۔'],
      how: [step('Buying is the strong sign: they pay with their own money.', 'خریداری مضبوط نشانی ہے: وہ اپنے پیسے لگاتے ہیں۔'), step('Several buyers in one company say more than one buyer.', 'ایک کمپنی میں کئی خریدار ایک خریدار سے زیادہ اہم ہیں۔'), step('Selling says little. Managers often sell to pay taxes or to spread their money.', 'فروخت کا مطلب کم ہے۔ مینیجر اکثر ٹیکس یا دوسری وجہ سے بیچتے ہیں۔')],
      why: [step('Nobody knows a company better than the people who run it.', 'کمپنی کو اسے چلانے والوں سے بہتر کوئی نہیں جانتا۔')], note: ['Shares given as salary and options are left out.', 'تنخواہ میں ملے شیئرز اور آپشنز شامل نہیں۔'] },
    build: (c) => { const t = young(c, 'insiders'); if (typeof t === 'string') return { wait: t }; const name = new Map(c.companies.map((x) => [x.symbol, x.name])); const rows = t.rows!.map((r) => ({ company: name.get(r.symbol) ? `${name.get(r.symbol)} (${r.symbol})` : r.symbol, reading: r.bought > 0 ? (r.bought > r.sold ? 'Buying' : 'Both') : 'Selling only', side: r.bought > 0 ? 1 : 0, bought: r.bought || null, buyers: r.buyers || null, sold: r.sold || null, last: newest([r.lastBuy, r.lastSell]) })).sort((a, b) => (b.bought ?? 0) - (a.bought ?? 0) || (b.sold ?? 0) - (a.sold ?? 0)); return { rows, asOf: t.asOf!, source: t.source! }; },
  },
  {
    id: 'shorted', group: 'shares', least: 8, name: ['Shares many bet against', 'جن شیئرز کے خلاف شرط لگی ہے'], question: ['Which shares are sold short most, and is it growing?', 'کن شیئرز پر سب سے زیادہ شارٹ ہے، اور کیا یہ بڑھ رہا ہے؟'],
    columns: [col('company', 'Company'), col('reading', 'Bets against it', 'reading'), col('days', 'Days to buy back', 'number', 1), col('change', 'Change in two weeks (%)', 'signed'), col('shares', 'Shares sold short', 'number', 0)],
    brief: { what: ['The official count of shares sold short, published twice a month by the US authority FINRA.', 'شارٹ کیے گئے شیئرز کی سرکاری گنتی، جو امریکی ادارہ FINRA مہینے میں دو بار جاری کرتا ہے۔'],
      how: [step('“Days to buy back”: how many normal trading days all short sellers would need to get out.', '“Days to buy back”: تمام شارٹ سیلرز کو نکلنے میں کتنے عام ٹریڈنگ دن لگیں گے۔'), step('Above five days is a lot. Good news can then push the price up very fast.', 'پانچ دن سے زیادہ بہت ہے۔ تب اچھی خبر قیمت کو بہت تیزی سے اوپر لے جا سکتی ہے۔'), step('A strong rise in two weeks shows growing doubt about the company.', 'دو ہفتوں میں تیز اضافہ کمپنی پر بڑھتے شک کی نشانی ہے۔')],
      why: [step('You are not surprised by a sudden squeeze.', 'اچانک تیزی آپ کو حیران نہیں کرتی۔')] },
    build: (c) => { const t = young(c, 'shorts'); if (typeof t === 'string') return { wait: t }; const name = new Map(c.companies.map((x) => [x.symbol, x.name])); const rows = t.rows!.filter((r) => typeof r.days === 'number').sort((a, b) => b.days - a.days).slice(0, 25).map((r) => ({ company: name.get(r.symbol) ? `${name.get(r.symbol)} (${r.symbol})` : r.symbol, reading: r.change >= 10 ? 'Growing' : r.change <= -10 ? 'Shrinking' : 'Steady', side: r.change >= 10 ? -1 : r.change <= -10 ? 1 : 0, days: r.days, change: r.change, shares: r.shares })); return { rows, asOf: t.asOf!, source: t.source! }; },
  },
  {
    id: 'reports', group: 'shares', least: 3, name: ['Company results in the next days', 'اگلے دنوں کے کمپنی نتائج'], question: ['Which companies report soon, and what is expected?', 'کون سی کمپنیاں جلد نتائج دیں گی اور کیا توقع ہے؟'],
    columns: [col('company', 'Company'), col('date', 'Day', 'date'), col('when', 'Time'), col('size', 'Size', 'dollars', 0), col('reading', 'Expected profit', 'reading'), col('growth', 'Against last year (%)', 'signed', 0), col('score', 'Score', 'score')],
    brief: { what: ['Large companies that report in the next ten days, with the expected profit compared to a year ago.', 'بڑی کمپنیاں جو اگلے دس دن میں نتائج دیں گی، متوقع منافع کا پچھلے سال سے موازنہ۔'],
      how: [step('Do not open a new trade in a share just before its report.', 'نتائج سے ٹھیک پہلے اس شیئر میں نئی ٹریڈ نہ کھولیں۔'), step('A high expectation is easy to disappoint. Watch the first hour after the report.', 'اونچی توقع آسانی سے ٹوٹتی ہے۔ نتیجے کے بعد پہلا گھنٹہ دیکھیں۔')],
      why: [step('You know the dangerous days for US100 and US500 before they come.', 'US100 اور US500 کے خطرناک دن آپ پہلے سے جانتے ہیں۔')] },
    build: (c) => {
      const p = c.lab?.earnings; if (!p?.next?.length) return { wait: 'No earnings calendar is loaded.' }; const today = iso(c.now), end = iso(c.now + 10 * DAY); const score = new Map(c.assets.filter((a) => a.assetClass === 'STOCKS' && a.score !== null).map((a) => [a.symbol, a.score]));
      const rows = p.next.filter((r) => r.date >= today && r.date <= end && r.cap >= 5).sort((a, b) => a.date.localeCompare(b.date) || b.cap - a.cap).slice(0, 30).map((r) => { const g = r.forecast !== null && r.before !== null && r.before > 0 ? Math.round((r.forecast / r.before - 1) * 100) : null; return { company: `${r.name.replace(/,? (Inc\.?|Corp\.?|Corporation|Limited|Ltd\.?|plc|N\.V\.|S\.A\.)$/i, '')} (${r.symbol})`, date: r.date, when: r.when === 'before' ? 'before the open' : r.when === 'after' ? 'after the close' : '', size: r.cap * 1e9, reading: g === null ? 'No comparison' : g > 5 ? 'Higher' : g < -5 ? 'Lower' : 'About the same', side: g === null ? 0 : g > 5 ? 1 : g < -5 ? -1 : 0, growth: g, score: score.get(r.symbol) ?? null }; });
      return { rows, asOf: iso(Date.parse(p.at ?? '') || c.now), source: p.source ?? '' };
    },
  },
  {
    id: 'sectors', group: 'shares', least: 5, name: ['Healthiest sectors', 'سب سے صحت مند شعبے'], question: ['Which parts of the economy have the strongest companies?', 'معیشت کے کن حصوں میں سب سے مضبوط کمپنیاں ہیں؟'],
    columns: [col('sector', 'Sector'), col('reading', 'State', 'reading'), col('middle', 'Middle score', 'score'), col('good', 'Companies above zero', 'percent', 0), col('n', 'Companies', 'number', 0), col('best', 'Strongest')],
    brief: { what: ['It puts all companies of a sector together and shows how strong the sector is as a whole.', 'یہ ایک شعبے کی تمام کمپنیوں کو ملا کر دکھاتا ہے کہ پورا شعبہ کتنا مضبوط ہے۔'],
      how: [step('“Middle score” is the score of the company in the middle, so one star cannot distort it.', '“Middle score” درمیان والی کمپنی کا اسکور ہے، اس لیے ایک ستارہ تصویر نہیں بگاڑتا۔'), step('Look for sectors where most companies are above zero.', 'ایسے شعبے دیکھیں جہاں زیادہ تر کمپنیاں زیرو سے اوپر ہوں۔')],
      why: [step('Strong companies in a strong sector are easier to hold.', 'مضبوط شعبے کی مضبوط کمپنی رکھنا آسان ہوتا ہے۔')] },
    build: (c) => { const by = new Map<string, AssetResult[]>(); for (const a of c.assets) { const s = a.assetClass === 'STOCKS' && a.score !== null && a.confidence >= 50 ? a.meta?.sector : null; if (typeof s === 'string' && s) (by.get(s) ?? by.set(s, []).get(s)!).push(a); } if (!by.size) return { wait: 'The company scores are not loaded yet.' };
      const rows = [...by].filter(([, l]) => l.length >= 4).map(([sector, l]) => { const m = round(median(l.map((a) => a.score!))); const best = l.reduce((x, y) => (y.score! > x.score! ? y : x)); return { sector, middle: m, good: Math.round((l.filter((a) => a.score! > 0).length / l.length) * 100), n: l.length, best: best.name, reading: m >= 25 ? 'Strong' : m <= -10 ? 'Weak' : 'Mixed', side: m >= 25 ? 1 : m <= -10 ? -1 : 0 }; }).sort((a, b) => b.middle - a.middle); return { rows, asOf: iso(c.now), source: `${MODEL}, company statements` }; },
  },
  {
    id: 'squeeze', group: 'shares', least: 3, name: ['Doubted, but growing', 'شک کے باوجود ترقی'], question: ['Which companies grow although many bet against them?', 'کون سی کمپنیاں ترقی کر رہی ہیں حالانکہ بہت لوگ ان کے خلاف ہیں؟'],
    columns: [col('company', 'Company'), col('days', 'Days to buy back', 'number', 1), col('sales', 'Sales growth', 'percent', 0), col('year', 'Price, one year (%)', 'signed', 0), col('reading', 'Bets against it', 'reading')],
    brief: { what: ['Companies whose sales grow by at least 10% while short sellers would need three and a half days or more to get out.', 'وہ کمپنیاں جن کی فروخت کم از کم 10 فیصد بڑھ رہی ہے جبکہ شارٹ سیلرز کو نکلنے میں ساڑھے تین دن یا زیادہ لگیں گے۔'],
      how: [step('Find out why others doubt the company before you decide.', 'فیصلے سے پہلے جانیں کہ دوسرے کمپنی پر شک کیوں کرتے ہیں۔'), step('Watch the day of the next report. Then short sellers often have to buy.', 'اگلے نتیجے کا دن دیکھیں۔ تب شارٹ سیلرز کو اکثر خریدنا پڑتا ہے۔')],
      why: [step('Good figures and many doubters are the fuel of a fast rise.', 'اچھے اعداد اور بہت سے شک کرنے والے تیز اضافے کا ایندھن ہیں۔')], note: ['It can also fall. The doubters are sometimes right.', 'قیمت گر بھی سکتی ہے۔ شک کرنے والے کبھی کبھی درست ہوتے ہیں۔'] },
    build: (c) => { const t = young(c, 'shorts'); if (typeof t === 'string') return { wait: t }; const s = new Map(t.rows!.map((r) => [r.symbol.replace('.', '-'), r])); if (!c.companies.length) return { wait: 'The company figures are not loaded yet.' }; const rows = c.companies.flatMap((x) => { const r = s.get(x.symbol) ?? s.get(x.symbol.replace('.', '-')); return r && r.days >= 3.5 && x.sales !== null && x.sales >= 10 ? [{ company: `${x.name} (${x.symbol})`, days: r.days, sales: x.sales, year: x.year, reading: r.change >= 10 ? 'Growing' : r.change <= -10 ? 'Shrinking' : 'Steady', side: 0 }] : []; }).sort((a, b) => b.days - a.days); return { rows, asOf: t.asOf!, source: `${t.source!} and company statements` }; },
  },
];

/** Searches the builder tries for every region by itself: a region with at least four fitting companies gets its own tool, the others wait. */
const WISH: Record<string, { name: Two; what: Two; why: Two }> = {
  growth: { name: ['Growing fast', 'تیزی سے بڑھتی کمپنیاں'], what: ['Companies whose sales and profit both grew by at least 15% in a year', 'وہ کمپنیاں جن کی فروخت اور منافع دونوں ایک سال میں کم از کم 15 فیصد بڑھے'], why: ['Growth is what lifts a share over the years.', 'ترقی ہی شیئر کو سالوں میں اوپر لے جاتی ہے۔'] },
  value: { name: ['Low price for the profit', 'منافع کے لحاظ سے سستی'], what: ['Companies that cost at most 15 times their yearly profit while the profit is not falling', 'وہ کمپنیاں جن کی قیمت سالانہ منافع کے 15 گنا سے زیادہ نہیں اور منافع گر نہیں رہا'], why: ['You pay little for real profit.', 'آپ اصل منافع کے لیے کم قیمت دیتے ہیں۔'] },
  quality: { name: ['Strong and little debt', 'مضبوط اور کم قرض'], what: ['Companies with a high profit margin, a high return and little debt', 'وہ کمپنیاں جن کا منافع زیادہ اور قرض کم ہے'], why: ['Such companies survive bad years more easily.', 'ایسی کمپنیاں برے سال آسانی سے گزار لیتی ہیں۔'] },
  dividend: { name: ['Pays its owners', 'مالکان کو ادائیگی'], what: ['Companies that pay a dividend of at least 3% while the profit is not falling', 'وہ کمپنیاں جو کم از کم 3 فیصد ڈیویڈنڈ دیتی ہیں اور منافع گر نہیں رہا'], why: ['You earn something even when the price stands still.', 'قیمت نہ بڑھے تب بھی کچھ آمدنی ہوتی ہے۔'] },
};
export function regionRecipes(companies: Company[]): Recipe[] {
  const regions = [...new Set(companies.map((x) => x.region))].filter((r) => r && r !== 'GLOBAL').sort();
  return regions.flatMap((region) => PRESETS.filter((p) => WISH[p.id]).map((p): Recipe => {
    const w = WISH[p.id], place = groupTitle(region);
    return { id: `${p.id}-${region.toLowerCase()}`, group: 'shares', least: 4, name: [`${w.name[0]}: ${place}`, `${w.name[1]}: ${place}`], question: [`${w.what[0]}.`, `${w.what[1]}۔`],
      columns: [col('company', 'Company'), col('sector', 'Sector'), col('sales', 'Sales growth', 'percent', 0), col('profit', 'Profit growth', 'percent', 0), col('pe', 'P/E', 'number', 1), col('dividend', 'Dividend', 'percent', 1), col('debt', 'Debt', 'percent', 0), col('year', 'Price, one year (%)', 'signed', 0)],
      brief: { what: [`${w.what[0]}. Region: ${place}.`, `${w.what[1]}۔ علاقہ: ${place}۔`], how: [step('Take three names from the list and read more about them.', 'فہرست سے تین نام لیں اور ان کے بارے میں مزید پڑھیں۔'), step('Open the stock screener to change the limits yourself.', 'حدیں خود بدلنے کے لیے اسٹاک اسکرینر کھولیں۔')], why: [step(w.why[0], w.why[1])], note: ['This is a search, not a recommendation to buy.', 'یہ تلاش ہے، خریدنے کا مشورہ نہیں۔'] },
      build: (c) => { if (!c.companiesAt) return { wait: 'The company figures are not loaded yet.' }; const l = sorted(c.companies.filter((x) => passes(x, { region, sector: 'ALL', text: '', rules: p.rules })), p.sort, p.sort === 'pe'); return { rows: l.slice(0, 25).map((x) => ({ company: `${x.name} (${x.symbol})`, sector: x.sector, sales: x.sales, profit: x.profit, pe: x.pe, dividend: x.dividend, debt: x.debt, year: x.year })), asOf: iso(Date.parse(c.companiesAt)), source: 'Company statements, Yahoo Finance' }; } };
  }));
}

/** A collected table that no recipe knows yet still becomes a tool: the builder finds the unused data and shows it as it is, with its source and date. */
const KNOWN = ['insiders', 'shorts', 'gold', 'putcall', 'policy', 'crypto'];
export function unusedRecipes(tables: Record<string, Table>): Recipe[] {
  return Object.entries(tables).filter(([id, t]) => !KNOWN.includes(id) && t.title && t.columns?.length).map(([id, t]): Recipe => ({ id: `data-${id}`, group: 'new', name: t.title!, question: ['New data that no other page shows yet.', 'نیا ڈیٹا جو ابھی کسی اور صفحے پر نہیں۔'], columns: t.columns!,
    brief: { what: [`A new list from the source “${t.source ?? id}”.`, `ایک نئی فہرست، ذریعہ: “${t.source ?? id}”۔`], how: [step('Read the names of the columns first, then the newest line.', 'پہلے کالموں کے نام پڑھیں، پھر تازہ ترین لائن۔'), step('The date below the table shows how fresh it is.', 'جدول کے نیچے تاریخ بتاتی ہے کہ ڈیٹا کتنا تازہ ہے۔')], why: [step('New data appears here first.', 'نیا ڈیٹا سب سے پہلے یہاں آتا ہے۔')] },
    build: (c) => { const y = young(c, id); return typeof y === 'string' ? { wait: y } : { rows: y.rows!.slice(0, 40), asOf: y.asOf!, source: y.source ?? '' }; } }));
}
export const allRecipes = (c: Context): Recipe[] => [...RECIPES, ...regionRecipes(c.companies), ...unusedRecipes(c.tables)];
