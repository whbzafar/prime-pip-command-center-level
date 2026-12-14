/**
 * PAIR OUTLOOK — three horizons (today, this week, long-term) for ANY pair or asset, built only from the live macro snapshot.
 * One scoring truth: pillar weights are the engine's own. "This week" is exactly the score shown in every pair list;
 * "Long-term" is exactly the rankings long-term score; "Today" re-weights the same pillars toward fast-moving drivers.
 * No language model writes any sentence. Gamma exposure (GEX) is added as a separate market-structure overlay, never mixed into the score.
 */
import type { AssetResult, Bias, MacroSnapshot, PairResult, PillarResult } from './types.js';
import type { L } from './brief.js';
import { biasFromScore } from './scoring.js';

export type Horizon = 'daily' | 'short' | 'long';
export interface OutlookLine extends L { tone: 'bull' | 'bear' | 'neutral' | 'info'; at?: number }
export interface HorizonBrief {
  horizon: Horizon; title: L; window: L; score: number | null; bias: Bias | null; lean: L; conviction: 'high' | 'medium' | 'low' | 'none';
  headline: L; drivers: OutlookLine[]; events: OutlookLine[]; risks: OutlookLine[]; method: L;
}
export interface Outlook { symbol: string; display: string; generatedAt: string; dataConfidence: number; horizons: HorizonBrief[]; overlay: OutlookLine[]; disclaimer: L }

const clamp = (n: number, lo = -100, hi = 100) => Math.max(lo, Math.min(hi, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
export const biasOf = (t: number): Bias => biasFromScore(t);
const LEAN: Record<Bias, L> = {
  STRONG_BULLISH: { en: 'Strongly bullish', ur: 'مضبوط تیزی' }, BULLISH: { en: 'Bullish', ur: 'تیزی' }, MILD_BULLISH: { en: 'Slightly bullish', ur: 'ہلکی تیزی' },
  NEUTRAL: { en: 'Neutral / no edge', ur: 'غیر جانبدار' }, MILD_BEARISH: { en: 'Slightly bearish', ur: 'ہلکی مندی' }, BEARISH: { en: 'Bearish', ur: 'مندی' }, STRONG_BEARISH: { en: 'Strongly bearish', ur: 'مضبوط مندی' },
};
const sg = (n: number) => (n > 0 ? `+${n.toFixed(1)}` : `${n.toFixed(1)}`);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pkt = (at: number) => { const d = new Date(at + 5 * 3600_000); const h = d.getUTCHours(); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };

/** Slow-moving pillars only (risk mood, crowd and derivatives excluded) — identical to the rankings long-term definition. */
export const SHORT_TERM_PILLARS = new Set(['risk', 'sentiment', 'derivatives', 'external']);
/** Fast-moving drivers get double weight for "Today"; weekly-published positioning is halved. */
const FAST = new Set(['risk', 'sentiment', 'derivatives', 'external', 'dollar']);
const dayFactor = (id: string) => (FAST.has(id) ? 2 : id === 'positioning' ? 0.5 : 1);

interface Used { id: string; name: string; score: number; w: number }
function pillarsUsed(a: AssetResult, h: Horizon): Used[] {
  const out: Used[] = [];
  for (const p of a.pillars as PillarResult[]) {
    if (p.score === null || p.weight <= 0 || p.coverage<=0) continue;
    if (h === 'long' && SHORT_TERM_PILLARS.has(p.id)) continue;
    out.push({ id: p.id, name: p.name, score: p.score, w: p.weight * (h==='short' ? 0.5+0.5*Math.min(1,p.coverage):1) * (h === 'daily' ? dayFactor(p.id) : 1) });
  }
  return out;
}
const blend = (u: Used[]): number | null => { const tw = u.reduce((s, x) => s + x.w, 0); return tw ? r1(clamp(u.reduce((s, x) => s + x.score * x.w, 0) / tw)) : null; };

/** Score of one asset for a horizon. "short" is the engine score itself so the number never disagrees with the lists. */
export function assetHorizon(a: AssetResult, h: Horizon): { score: number | null; used: Used[] } {
  if(a.score===null||a.confidence<25)return {score:null,used:[]};
  const used = pillarsUsed(a, h);
  if (h === 'short') return { score: a.score, used };
  return { score: blend(used), used };
}

function conviction(score: number | null, parts: Used[], conf: number): HorizonBrief['conviction'] {
  if (score === null) return 'none';
  if (Math.abs(score) < 10) return 'low';
  const tw = parts.reduce((s, u) => s + u.w, 0) || 1;
  const agree = parts.filter((u) => Math.sign(u.score) === Math.sign(score) && Math.abs(u.score) >= 5).reduce((s, u) => s + u.w, 0) / tw;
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

/** Top drivers of one asset. `sign` flips it for the quote side of a pair (a strong quote pushes the pair down). */
function driverLines(a: AssetResult, used: Used[], sign: 1 | -1, who: string, pair: string | null, n: number): OutlookLine[] {
  const tw = used.reduce((s, u) => s + u.w, 0) || 1;
  return used.slice().sort((x, y) => Math.abs(y.score * y.w) - Math.abs(x.score * x.w)).slice(0, n).map((u) => {
    const eff = u.score * sign; const flat = Math.abs(u.score) < 5; const share = Math.round((u.w / tw) * 100);
    const best = a.pillars.find((p) => p.id === u.id)?.indicators?.filter((i) => i.score !== null && i.observation).sort((x, y) => Math.abs((y.score as number) * y.effectiveWeight) - Math.abs((x.score as number) * x.effectiveWeight))[0];
    const obs = best?.observation ? ` ${best.name}: ${Math.round(best.observation.actual * 100) / 100}${best.observation.unit || ''}.` : '';
    const tgt = pair || who;
    return { tone: flat ? 'neutral' : eff > 0 ? 'bull' : 'bear',
      en: `${who} · ${u.name} (${share}% of this view): ${sg(u.score)} — ${flat ? `neutral for ${tgt}` : eff > 0 ? `supports ${tgt}` : `weighs on ${tgt}`}.${obs}`,
      ur: `${who} · ${u.name} (اس رائے کا ${share}%): ${sg(u.score)} — ${flat ? `${tgt} کے لیے غیر جانبدار` : eff > 0 ? `${tgt} کو سہارا` : `${tgt} پر دباؤ`}۔${obs}` } as OutlookLine;
  });
}

function eventLines(s: MacroSnapshot, assets: string[], now: number, toMs: number, max: number, target: string): OutlookLine[] {
  const rel = s.upcoming.filter((u) => assets.includes(u.asset) && Date.parse(u.scheduledAt) > now && Date.parse(u.scheduledAt) <= now + toMs)
    .sort((x, y) => (/high|3/i.test(y.importance) ? 1 : 0) - (/high|3/i.test(x.importance) ? 1 : 0) || Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt)).slice(0, max)
    .sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
  return rel.map((u) => { const at = Date.parse(u.scheduledAt);
    const fe = u.forecast !== null ? ` Expected ${u.forecast}${u.previous !== null ? `, last ${u.previous}` : ''}.` : u.previous !== null ? ` Last ${u.previous}.` : '';
    const fu = u.forecast !== null ? ` متوقع ${u.forecast}${u.previous !== null ? `، پچھلی ${u.previous}` : ''}۔` : u.previous !== null ? ` پچھلی ${u.previous}۔` : '';
    return { tone: 'info' as const, at, en: `${u.title} (${u.asset}) — ${pkt(at)} Pakistan time.${fe} A surprise can move ${target} within minutes.`, ur: `${u.title} (${u.asset}) — ${pkt(at)} پاکستانی وقت۔${fu} غیر متوقع نتیجہ ${target} کو منٹوں میں ہلا سکتا ہے۔` }; });
}
function recentLines(s: MacroSnapshot, assets: string[], now: number): OutlookLine[] {
  return s.releases.filter((r) => (assets.includes(r.asset) || r.impacts.some((i) => assets.includes(i.asset))) && Date.parse(r.detectedAt)<=now && now - Date.parse(r.detectedAt) <= outlookWindows(now).elapsed).slice(0, 3).map((r) => ({
    tone: (r.indicatorScore ?? 0) > 0 ? 'bull' as const : (r.indicatorScore ?? 0) < 0 ? 'bear' as const : 'neutral' as const,
    en: `Just released: ${r.indicatorName} came in at ${r.actual}${r.forecast !== null ? ` vs ${r.forecast} expected` : ''}. ${r.verdict}`, ur: `ابھی جاری ہوا: ${r.indicatorName} ${r.actual}${r.forecast !== null ? ` رہا، توقع ${r.forecast}` : ''}۔ ${r.verdict}` }));
}
function riskLines(score: number | null, parts: Used[]): OutlookLine[] {
  if (score === null || Math.abs(score) < 10) return [{ tone: 'neutral', en: 'No clear lean: the next strong data surprise decides the direction.', ur: 'کوئی واضح جھکاؤ نہیں: اگلا مضبوط ڈیٹا سمت طے کرے گا۔' }];
  const opp = parts.filter((u) => Math.sign(u.score) === -Math.sign(score) && Math.abs(u.score) >= 8).sort((x, y) => Math.abs(y.score * y.w) - Math.abs(x.score * x.w)).slice(0, 2);
  const out: OutlookLine[] = opp.map((u) => ({ tone: 'neutral' as const, en: `Against this view: ${u.name} leans the other way (${sg(u.score)}).`, ur: `اس رائے کے خلاف: ${u.name} الٹی سمت میں ہے (${sg(u.score)})۔` }));
  out.push({ tone: 'neutral', en: 'Fundamentals set the lean, not the timing: technical levels, liquidity and surprise headlines can override them for hours or days.', ur: 'بنیادی عوامل رجحان بتاتے ہیں، وقت نہیں: ٹیکنیکل لیولز، لیکویڈیٹی اور اچانک خبریں گھنٹوں یا دنوں تک انہیں الٹ سکتی ہیں۔' });
  return out;
}

export function outlookWindows(now:number){
 const day=86400000, local=now+5*3600000, elapsed=local%day;
 const weekday=(new Date(local).getUTCDay()+6)%7;
 return {elapsed,daily:day-elapsed-1,short:(7-weekday)*day-elapsed-1,long:30*day};
}
const WINDOWS: Record<Horizon, { title: L; window: L; ms: number; max: number; method: L }> = {
  daily: { title: { en: 'Today', ur: 'آج' }, window: { en: 'Until midnight PKT', ur: 'آدھی رات تک (پاکستان)' }, ms: 24 * 3600_000, max: 4,
    method: { en: 'Same pillars and weights as the live score, but fast drivers (fear, dollar momentum, crowd, derivatives) count double and weekly positioning counts half.', ur: 'وہی عوامل اور وزن جو لائیو اسکور میں ہیں، مگر تیز عوامل (خوف، ڈالر کا رجحان، بھیڑ، ڈیریویٹوز) دگنے اور ہفتہ وار پوزیشننگ آدھی گنی جاتی ہے۔' } },
  short: { title: { en: 'This week', ur: 'اس ہفتے' }, window: { en: 'Through Sunday PKT', ur: 'اتوار تک (پاکستان)' }, ms: 7 * 24 * 3600_000, max: 8,
    method: { en: 'The full live fundamental score — identical to the number shown in the pair lists.', ur: 'مکمل لائیو بنیادی اسکور — بالکل وہی نمبر جو پیئر لسٹ میں دکھایا جاتا ہے۔' } },
  long: { title: { en: 'Long-term', ur: 'طویل مدتی' }, window: { en: 'Weeks to months', ur: 'ہفتے سے مہینے' }, ms: 30 * 24 * 3600_000, max: 5,
    method: { en: 'Structural pillars only (monetary policy, inflation, labour, growth, real rates, supply/demand, institutional positioning). Fear, crowd and derivatives are excluded — identical to the rankings long-term score.', ur: 'صرف ساختی عوامل (مانیٹری پالیسی، مہنگائی، روزگار، نمو، حقیقی ریٹس، سپلائی/ڈیمانڈ، ادارہ جاتی پوزیشننگ)۔ خوف، بھیڑ اور ڈیریویٹوز شامل نہیں — ریَنکنگ کے طویل مدتی اسکور کے عین مطابق۔' } },
};

export const DISCLAIMER: L = {
  en: 'Built automatically from live public data (FRED yields, dollar index, volatility, COT, economic calendar, options gamma). It states the fundamental lean and how strong the evidence is. No method can guarantee a market outcome — it is not a price target or trade signal.',
  ur: 'یہ عوامی لائیو ڈیٹا (FRED ییلڈز، ڈالر انڈیکس، اتار چڑھاؤ، COT، معاشی کیلنڈر، آپشنز گیما) سے خودکار طور پر بنتا ہے۔ یہ بنیادی رجحان اور شواہد کی مضبوطی بتاتا ہے۔ کوئی طریقہ مارکیٹ کے نتیجے کی ضمانت نہیں دے سکتا — یہ قیمت کا ہدف یا سگنل نہیں۔',
};

/** Outlook for any symbol: FX pair (base − quote)/2, or a USD-priced asset (its score already nets out the dollar). */
export function buildOutlook(s: MacroSnapshot, symRaw: string, now = Date.now()): Outlook | null {
  const sym = symRaw.toUpperCase().replace('/', '');
  const pair: PairResult | undefined = s.pairs.find((p) => p.symbol === sym);
  const bySym = new Map(s.assets.map((a) => [a.symbol, a]));
  let base: AssetResult | undefined, quote: AssetResult | undefined, display: string, conf: number;
  if (pair) { base = bySym.get(pair.base); quote = pair.assetClass === 'FOREX' ? bySym.get(pair.quote) : undefined; display = pair.display; conf = pair.confidence; if (!base) return null; }
  else { base = bySym.get(sym); if (!base) return null; display = base.symbol; conf = base.confidence; }
  const involved = [base.symbol, ...(quote ? [quote.symbol] : []), ...(base.assetClass !== 'FOREX' ? ['USD'] : [])];

  const horizons = (['daily', 'short', 'long'] as Horizon[]).map((h): HorizonBrief => {
    const B = assetHorizon(base!, h); const Q = quote ? assetHorizon(quote, h) : null;
    let score: number | null; let parts: Used[];
    if (quote) {
      score = B.score !== null && Q?.score != null ? r1((B.score - Q.score) / 2) : null;
      if (h === 'short' && pair) score = pair.score; // includes the small retail-crowd overlay, exactly as the lists show
      parts = [...B.used, ...(Q?.used || []).map((u) => ({ ...u, score: -u.score }))];
    } else { score = h==='short' && pair ? pair.score : B.score; parts = B.used; }
    if(conf<25 || (pair && pair.score===null) || base!.score===null || quote?.score===null){score=null;parts=[]}
    const cv = conviction(score, parts, conf); const bias = score === null ? null : biasOf(score);
    const lean = bias ? LEAN[bias] : { en: 'No call', ur: 'کوئی رائے نہیں' }; const W = WINDOWS[h];
    const headline: L = score === null ? CONV.none : { en: `${display} ${W.title.en}: ${lean.en} (${sg(score)} on a -100…+100 scale). ${CONV[cv].en}`, ur: `${display} ${W.title.ur}: ${lean.ur} (${sg(score)}، پیمانہ -100…+100)۔ ${CONV[cv].ur}` };
    const drivers = quote
      ? [...driverLines(base!, B.used, 1, base!.symbol, display, 3), ...driverLines(quote, Q!.used, -1, quote.symbol, display, 3)]
      : driverLines(base!, B.used, 1, base!.symbol, null, h === 'long' ? 4 : 5);
    const events = eventLines(s, involved, now, outlookWindows(now)[h], W.max, display); if (h === 'daily') events.unshift(...recentLines(s, involved, now));
    return { horizon: h, title: W.title, window: W.window, score, bias, lean, conviction: cv, headline, drivers, events, risks: riskLines(score, parts), method: W.method };
  });
  return { symbol: sym, display, generatedAt: s.generatedAt, dataConfidence: conf, horizons, overlay: [], disclaimer: DISCLAIMER };
}

/** GEX symbol whose levels are already converted to this pair's price units (first match wins; GOLD merges GLD + IAU). */
export function gexSymbolFor(feed: Array<{ sym: string; feed?: string }>, pairSymbol: string): string | null { return feed.find((x) => x.feed === pairSymbol)?.sym ?? null; }

/** Market-structure overlay from options gamma. Not part of the fundamental score.
 *  Levels are shown as % distance from the current price (unit-free), because the options chain is in ETF units (GLD ≈ 1/12 of an XAUUSD ounce) and the
 *  server holds no live converted price. For mirrored ETFs (yen, Canadian dollar, Swiss franc: the ETF falls when the pair rises) only the regime and expected move are shown. */
export function gexOverlay(g: { symbol: string; spot: number; stale?: boolean; fetchedAt: number; convert?: { to: string; inverse?: boolean } | null; result: { regime: string; flip: number | null; callWall: number | null; putWall: number | null; expectedMove: { pct: number; abs: number; dte: number } | null; totalNet: number } }, display: string): OutlookLine[] {
  const r = g.result; const age = Math.max(0, Math.round((Date.now() - g.fetchedAt) / 60000));
  const reg: OutlookLine = r.regime === 'negative'
    ? { tone: 'info', en: `Gamma (GEX): NEGATIVE regime on ${display} — dealer hedging tends to amplify moves, so breakouts can run further and ranges are less reliable.`, ur: `گیما (GEX): ${display} پر منفی ریجیم — ڈیلرز کی ہیجنگ حرکت کو بڑھاتی ہے، اس لیے بریک آؤٹ آگے تک جا سکتے ہیں اور رینج کم قابلِ اعتماد ہوتی ہے۔` }
    : r.regime === 'positive'
      ? { tone: 'info', en: `Gamma (GEX): POSITIVE regime on ${display} — dealer hedging tends to dampen moves, so price often stays in a range and spikes get faded.`, ur: `گیما (GEX): ${display} پر مثبت ریجیم — ڈیلرز کی ہیجنگ حرکت کو دباتی ہے، اس لیے قیمت اکثر رینج میں رہتی ہے اور تیز اچھال واپس آتے ہیں۔` }
      : { tone: 'info', en: `Gamma (GEX): mixed regime on ${display} — no strong dealer-hedging edge.`, ur: `گیما (GEX): ${display} پر ملا جلا ریجیم — ڈیلرز کی ہیجنگ کا کوئی واضح اثر نہیں۔` };
  const pct = (lvl: number | null) => (lvl === null || !g.spot ? null : (lvl / g.spot - 1) * 100);
  const fmt = (v: number | null) => (v === null ? 'n/a' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`);
  const em = r.expectedMove ? { en: ` Options imply about ±${(r.expectedMove.pct * 100).toFixed(2)}% by the next expiry (${r.expectedMove.dte} d).`, ur: ` آپشنز اگلی ایکسپائری (${r.expectedMove.dte} دن) تک تقریباً ±${(r.expectedMove.pct * 100).toFixed(2)}% کی حرکت ظاہر کرتے ہیں۔` } : { en: '', ur: '' };
  const fresh = { en: `Data is ~15 min delayed${g.stale ? ' and the last refresh failed, so it may be old' : ` (refreshed ${age} min ago)`}. Levels are places to watch, not entries.`, ur: `ڈیٹا تقریباً 15 منٹ تاخیر سے ہے${g.stale ? ' اور آخری اپڈیٹ ناکام رہی، اس لیے پرانا ہو سکتا ہے' : ` (${age} منٹ پہلے اپڈیٹ)`}۔ لیولز دیکھنے کی جگہیں ہیں، انٹری نہیں۔` };
  const lv: OutlookLine = g.convert?.inverse
    ? { tone: 'info', en: `Levels are not shown for ${display}: its options market is a mirrored ETF.${em.en} ${fresh.en}`, ur: `${display} کے لیے لیولز نہیں دکھائے جاتے: اس کی آپشنز مارکیٹ الٹی چلنے والا ETF ہے۔${em.ur} ${fresh.ur}` }
    : { tone: 'info', en: `Gamma levels vs current price: flip ${fmt(pct(r.flip))}, call wall ${fmt(pct(r.callWall))}, put wall ${fmt(pct(r.putWall))}.${em.en} ${fresh.en}`, ur: `موجودہ قیمت کے مقابلے میں گیما لیولز: فلپ ${fmt(pct(r.flip))}، کال وال ${fmt(pct(r.callWall))}، پٹ وال ${fmt(pct(r.putWall))}۔${em.ur} ${fresh.ur}` };
  return [reg, lv];
}
