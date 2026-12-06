/**
 * GOLD OUTLOOK — three horizons (today, this week, long-term) built ONLY from the live macro snapshot.
 * No language model writes any sentence: every line is filled from the engine's scores, releases and schedule.
 * It states a fundamental lean and how strong the evidence is. It is not a price target and cannot guarantee a result.
 */
import type { AssetResult, Bias, MacroSnapshot, PillarResult } from './types.js';
import type { L } from './brief.js';

export type Horizon = 'daily' | 'short' | 'long';
export interface OutlookLine extends L { tone: 'bull' | 'bear' | 'neutral' | 'info'; at?: number }
export interface HorizonBrief {
  horizon: Horizon; title: L; window: L; score: number | null; bias: Bias | null; lean: L; conviction: 'high' | 'medium' | 'low' | 'none';
  headline: L; drivers: OutlookLine[]; events: OutlookLine[]; risks: OutlookLine[]; method: L;
}
export interface GoldOutlook { symbol: 'XAUUSD'; generatedAt: string; dataConfidence: number; horizons: HorizonBrief[]; disclaimer: L }

const clamp = (n: number, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
export const biasOf = (t: number): Bias => (t >= 60 ? 'STRONG_BULLISH' : t >= 30 ? 'BULLISH' : t >= 10 ? 'MILD_BULLISH' : t > -10 ? 'NEUTRAL' : t > -30 ? 'MILD_BEARISH' : t > -60 ? 'BEARISH' : 'STRONG_BEARISH');
const LEAN: Record<Bias, L> = {
  STRONG_BULLISH: { en: 'Strongly bullish', ur: 'مضبوط تیزی' }, BULLISH: { en: 'Bullish', ur: 'تیزی' }, MILD_BULLISH: { en: 'Slightly bullish', ur: 'ہلکی تیزی' },
  NEUTRAL: { en: 'Neutral / no edge', ur: 'غیر جانبدار' }, MILD_BEARISH: { en: 'Slightly bearish', ur: 'ہلکی مندی' }, BEARISH: { en: 'Bearish', ur: 'مندی' }, STRONG_BEARISH: { en: 'Strongly bearish', ur: 'مضبوط مندی' },
};
const sg = (n: number) => (n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pkt = (at: number) => { const d = new Date(at + 5 * 3600_000); const h = d.getUTCHours(); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };

const pil = (a: AssetResult, id: string): PillarResult | undefined => a.pillars.find((p) => p.id === id);
const PNAME: Record<string, L> = {
  rates: { en: 'Real rates & Fed path', ur: 'حقیقی ریٹس اور فیڈ کا راستہ' }, dollar: { en: 'Dollar momentum', ur: 'ڈالر کا رجحان' },
  risk: { en: 'Safe-haven demand (fear)', ur: 'محفوظ پناہ کی طلب (خوف)' }, inflation: { en: 'Inflation hedge', ur: 'مہنگائی سے بچاؤ' },
  positioning: { en: 'Fund positioning (COT)', ur: 'فنڈ پوزیشننگ (COT)' }, usd: { en: 'US dollar fundamentals (inverse)', ur: 'امریکی ڈالر کے بنیادی عوامل (الٹ)' },
};
/** Weights per horizon over the gold pillars; renormalised over pillars that have live data. */
const W: Record<Horizon, Record<string, number>> = {
  daily: { dollar: 30, risk: 28, rates: 27, usd: 10, positioning: 0, inflation: 5 },
  short: { rates: 28, dollar: 16, risk: 16, usd: 14, positioning: 14, inflation: 12 },
  long: { rates: 34, inflation: 22, usd: 22, positioning: 22, dollar: 0, risk: 0 },
};
export function horizonScore(a: AssetResult, h: Horizon): { score: number | null; used: Array<{ id: string; score: number; w: number }> } {
  const used: Array<{ id: string; score: number; w: number }> = [];
  for (const [id, w] of Object.entries(W[h])) { const p = pil(a, id); if (w > 0 && p && p.score !== null && p.coverage > 0) used.push({ id, score: p.score, w: w * Math.min(1, 0.4 + p.coverage) }); }
  const tw = used.reduce((s, u) => s + u.w, 0);
  return { score: tw ? r1(clamp(used.reduce((s, u) => s + u.score * u.w, 0) / tw)) : null, used };
}

/** How trustworthy the call is: data confidence and how many pillars agree with the sign. */
function conviction(score: number | null, used: Array<{ score: number; w: number }>, conf: number): HorizonBrief['conviction'] {
  if (score === null || !used.length) return 'none';
  const agree = used.filter((u) => Math.sign(u.score) === Math.sign(score) && Math.abs(u.score) >= 5).reduce((s, u) => s + u.w, 0) / used.reduce((s, u) => s + u.w, 0);
  if (Math.abs(score) < 10) return 'low';
  if (conf >= 70 && agree >= 0.7 && Math.abs(score) >= 30) return 'high';
  if (conf >= 50 && agree >= 0.55) return 'medium';
  return 'low';
}
const CONV: Record<HorizonBrief['conviction'], L> = {
  high: { en: 'High conviction — most drivers agree and data is fresh.', ur: 'اعتماد زیادہ — زیادہ تر عوامل ایک سمت میں ہیں اور ڈیٹا تازہ ہے۔' },
  medium: { en: 'Medium conviction — the lean is real but some drivers disagree or data is partly missing.', ur: 'اعتماد درمیانہ — رجحان موجود ہے مگر کچھ عوامل مختلف ہیں یا ڈیٹا ادھورا ہے۔' },
  low: { en: 'Low conviction — weak or mixed evidence. Treat it as no strong edge.', ur: 'اعتماد کم — شواہد کمزور یا ملے جلے ہیں۔ اسے کسی مضبوط برتری کے طور پر نہ لیں۔' },
  none: { en: 'Not enough live data to call a direction.', ur: 'سمت طے کرنے کے لیے کافی لائیو ڈیٹا نہیں۔' },
};

function driverLines(a: AssetResult, used: Array<{ id: string; score: number; w: number }>, n: number): OutlookLine[] {
  const tw = used.reduce((s, u) => s + u.w, 0) || 1;
  return used.slice().sort((x, y) => Math.abs(y.score * y.w) - Math.abs(x.score * x.w)).slice(0, n).map((u) => {
    const nm = PNAME[u.id] || { en: u.id, ur: u.id }; const share = Math.round((u.w / tw) * 100);
    const bull = u.score > 0; const flat = Math.abs(u.score) < 5;
    const best = pil(a, u.id)?.indicators.filter((i) => i.score !== null && i.observation).sort((x, y) => Math.abs((y.score as number) * y.effectiveWeight) - Math.abs((x.score as number) * x.effectiveWeight))[0];
    const obs = best?.observation ? ` ${best.name}: ${Math.round(best.observation.actual * 100) / 100}${best.observation.unit || ''}.` : '';
    return { tone: flat ? 'neutral' : bull ? 'bull' : 'bear',
      en: `${nm.en} (${share}% of this view): ${sg(u.score)} — ${flat ? 'neutral for gold' : bull ? 'supports gold' : 'weighs on gold'}.${obs}`,
      ur: `${nm.ur} (اس رائے کا ${share}%): ${sg(u.score)} — ${flat ? 'سونے کے لیے غیر جانبدار' : bull ? 'سونے کو سہارا' : 'سونے پر دباؤ'}۔${obs}` } as OutlookLine;
  });
}

function eventLines(s: MacroSnapshot, now: number, fromMs: number, toMs: number, max: number): OutlookLine[] {
  const rel = s.upcoming.filter((u) => (u.asset === 'XAU' || u.asset === 'USD') && Date.parse(u.scheduledAt) > now && Date.parse(u.scheduledAt) <= now + toMs && Date.parse(u.scheduledAt) >= now + fromMs)
    .sort((x, y) => (/high|3/i.test(y.importance) ? 1 : 0) - (/high|3/i.test(x.importance) ? 1 : 0) || Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt)).slice(0, max)
    .sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
  return rel.map((u) => { const at = Date.parse(u.scheduledAt); const f = u.forecast !== null ? ` Expected ${u.forecast}${u.previous !== null ? `, last ${u.previous}` : ''}.` : u.previous !== null ? ` Last ${u.previous}.` : '';
    return { tone: 'info' as const, at, en: `${u.title} (${u.asset}) — ${pkt(at)} Pakistan time.${f} A surprise can move gold within minutes.`, ur: `${u.title} (${u.asset}) — ${pkt(at)} پاکستانی وقت۔${f.replace('Expected', 'متوقع').replace('last', 'پچھلی').replace('Last', 'پچھلی')} غیر متوقع نتیجہ سونے کو منٹوں میں ہلا سکتا ہے۔` }; });
}

function recentLines(s: MacroSnapshot, now: number): OutlookLine[] {
  return s.releases.filter((r) => (r.asset === 'XAU' || r.impacts.some((i) => i.asset === 'XAU')) && now - Date.parse(r.detectedAt) < 36 * 3600_000).slice(0, 3).map((r) => ({
    tone: (r.indicatorScore ?? 0) > 0 ? 'bull' as const : (r.indicatorScore ?? 0) < 0 ? 'bear' as const : 'neutral' as const,
    en: `Just released: ${r.indicatorName} came in at ${r.actual}${r.forecast !== null ? ` vs ${r.forecast} expected` : ''}. ${r.verdict}`, ur: `ابھی جاری ہوا: ${r.indicatorName} ${r.actual}${r.forecast !== null ? ` رہا، توقع ${r.forecast}` : ''}۔ ${r.verdict}` }));
}

function riskLines(a: AssetResult, score: number | null, used: Array<{ id: string; score: number }>): OutlookLine[] {
  if (score === null || Math.abs(score) < 10) return [{ tone: 'neutral', en: 'No clear lean: the next strong data surprise or a move in real yields / the dollar decides the direction.', ur: 'کوئی واضح جھکاؤ نہیں: اگلا مضبوط ڈیٹا یا حقیقی ییلڈ / ڈالر کی حرکت سمت طے کرے گی۔' }];
  const opp = used.filter((u) => Math.sign(u.score) === -Math.sign(score) && Math.abs(u.score) >= 8).sort((x, y) => Math.abs(y.score) - Math.abs(x.score)).slice(0, 2);
  const out: OutlookLine[] = opp.map((u) => ({ tone: 'neutral' as const, en: `Against this view: ${(PNAME[u.id] || { en: u.id }).en} leans the other way (${sg(u.score)}).`, ur: `اس رائے کے خلاف: ${(PNAME[u.id] || { ur: u.id }).ur} الٹی سمت میں ہے (${sg(u.score)})۔` }));
  out.push({ tone: 'neutral', en: 'Fundamentals set the lean, not the timing: technical levels, liquidity and surprise headlines can override them for hours or days.', ur: 'بنیادی عوامل رجحان بتاتے ہیں، وقت نہیں: ٹیکنیکل لیولز، لیکویڈیٹی اور اچانک خبریں گھنٹوں یا دنوں تک انہیں الٹ سکتی ہیں۔' });
  return out;
}

export function goldOutlook(s: MacroSnapshot, now = Date.now()): GoldOutlook | null {
  const a = s.assets.find((x) => x.symbol === 'XAU'); if (!a) return null;
  const mk = (h: Horizon, title: L, window: L, ev: [number, number, number], method: L): HorizonBrief => {
    const { score, used } = horizonScore(a, h); const cv = conviction(score, used, a.confidence);
    const bias = score === null ? null : biasOf(score);
    const lean = bias ? LEAN[bias] : { en: 'No call', ur: 'کوئی رائے نہیں' };
    const headline: L = score === null ? CONV.none : { en: `${title.en}: ${lean.en} (${sg(score)} on a -100…+100 scale). ${CONV[cv].en}`, ur: `${title.ur}: ${lean.ur} (${sg(score)}، پیمانہ -100…+100)۔ ${CONV[cv].ur}` };
    const events = eventLines(s, now, ev[0], ev[1], ev[2]); if (h === 'daily') events.unshift(...recentLines(s, now));
    return { horizon: h, title, window, score, bias, lean, conviction: cv, headline, drivers: driverLines(a, used, h === 'long' ? 4 : 5), events, risks: riskLines(a, score, used), method };
  };
  return { symbol: 'XAUUSD', generatedAt: s.generatedAt, dataConfidence: a.confidence, disclaimer: {
    en: 'Built automatically from live public data (FRED yields, dollar index, volatility, COT, economic calendar). It states the fundamental lean and how strong the evidence is. No method can guarantee a market outcome — it is not a price target or trade signal.',
    ur: 'یہ عوامی لائیو ڈیٹا (FRED ییلڈز، ڈالر انڈیکس، اتار چڑھاؤ، COT، معاشی کیلنڈر) سے خودکار طور پر بنتا ہے۔ یہ بنیادی رجحان اور شواہد کی مضبوطی بتاتا ہے۔ کوئی طریقہ مارکیٹ کے نتیجے کی ضمانت نہیں دے سکتا — یہ قیمت کا ہدف یا سگنل نہیں۔' },
  horizons: [
    mk('daily', { en: 'Today', ur: 'آج' }, { en: 'Next 24 hours', ur: 'اگلے 24 گھنٹے' }, [0, 24 * 3600_000, 4], { en: 'Weights: dollar momentum 30, fear 28, real rates 27, USD fundamentals 10, inflation 5 (fast-moving drivers).', ur: 'وزن: ڈالر 30، خوف 28، حقیقی ریٹس 27، ڈالر فنڈامینٹلز 10، مہنگائی 5 (تیز چلنے والے عوامل)۔' }),
    mk('short', { en: 'This week', ur: 'اس ہفتے' }, { en: 'Next 7 days', ur: 'اگلے 7 دن' }, [0, 7 * 24 * 3600_000, 8], { en: 'Weights: real rates 28, dollar 16, fear 16, USD fundamentals 14, COT 14, inflation 12.', ur: 'وزن: حقیقی ریٹس 28، ڈالر 16، خوف 16، ڈالر فنڈامینٹلز 14، COT 14، مہنگائی 12۔' }),
    mk('long', { en: 'Long-term', ur: 'طویل مدتی' }, { en: 'Weeks to months', ur: 'ہفتے سے مہینے' }, [0, 30 * 24 * 3600_000, 5], { en: 'Structural drivers only: real rates 34, inflation 22, USD fundamentals 22, COT 22. Fear and short-term dollar noise are excluded.', ur: 'صرف ساختی عوامل: حقیقی ریٹس 34، مہنگائی 22، ڈالر فنڈامینٹلز 22، COT 22۔ خوف اور مختصر مدتی ڈالر شور شامل نہیں۔' }),
  ] };
}
