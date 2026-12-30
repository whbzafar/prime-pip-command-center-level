/**
 * INDIA BIAS ENGINE — is a stock / index bullish or bearish, by what percent, and WHY.
 * Every factor is computed only from numbers we really have (NSE index feed, Yahoo company data, World Bank/OECD economy).
 * A factor whose input is missing is left out (never guessed) and the "coverage" figure says how much of the picture was available.
 * Each factor gives a score from -1 (bearish) to +1 (bullish) and a weight. Verdict score = Σ(weight × score) / Σ(weight) × 100.
 * bullish% = 50 + score/2, bearish% = 100 − bullish%. Two horizons: short-term (days–weeks) and long-term (months–years).
 * This is a transparent rule-based reading of the data, not a prediction or investment advice.
 */
import type { Express } from 'express';
import { getIndia, INDIA_STOCKS, nseOpen, type IndexRow, type IndiaData, type StockRow } from './indiaFundamentals.js';

export type Side = 'bull' | 'bear' | 'neutral';
export interface Factor { key: string; label: string; value: string; points: number; share: number; dir: Side; plain: string }
export interface Horizon { bullishPct: number; bearishPct: number; score: number; side: Side; coverage: number; factors: Factor[] }
export interface BiasItem { kind: 'index' | 'stock'; symbol: string; name: string; group: string; last: number | null; changePct: number | null; short: Horizon; long: Horizon; asOf: string }

const clamp = (n: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, n));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const fx = (n: number, d = 1) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const sgn = (n: number, d = 1) => `${n > 0 ? '+' : ''}${fx(n, d)}`;
const SECTOR_INDEX: Record<string, string> = { 'Banks & Finance': 'NIFTY FINANCIAL SERVICES', 'IT & Tech': 'NIFTY IT', 'Energy & Materials': 'NIFTY ENERGY', Consumer: 'NIFTY FMCG', Auto: 'NIFTY AUTO', 'Pharma & Health': 'NIFTY PHARMA', 'Industrials & Infra': 'NIFTY INFRASTRUCTURE' };
/** Rough long-run "fair" P/E per index (rule of thumb, used only to say cheap / expensive). */
const FAIR_PE: Record<string, number> = { 'NIFTY 50': 22, 'NIFTY BANK': 16, 'NIFTY 100': 23, 'NIFTY 500': 24, 'NIFTY IT': 26, 'NIFTY FMCG': 40, 'NIFTY PHARMA': 30, 'NIFTY AUTO': 25, 'NIFTY FINANCIAL SERVICES': 18 };

interface Raw { key: string; label: string; value: string; s: number; w: number; plain: string }
function verdict(raws: Raw[], totalPossibleWeight: number): Horizon {
  const used = raws.filter((r) => isNum(r.s));
  const W = used.reduce((a, r) => a + r.w, 0);
  const score = W > 0 ? (used.reduce((a, r) => a + r.w * clamp(r.s), 0) / W) * 100 : 0;
  const absSum = used.reduce((a, r) => a + Math.abs(r.w * clamp(r.s)), 0) || 1;
  const bullishPct = Math.round(50 + score / 2);
  const factors: Factor[] = used.map((r) => {
    const c = r.w * clamp(r.s);
    return { key: r.key, label: r.label, value: r.value, points: Number(((c / (W || 1)) * 100).toFixed(1)), share: Math.round((Math.abs(c) / absSum) * 100), dir: (clamp(r.s) > 0.12 ? 'bull' : clamp(r.s) < -0.12 ? 'bear' : 'neutral') as Side, plain: r.plain };
  }).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return { bullishPct, bearishPct: 100 - bullishPct, score: Math.round(score), side: bullishPct >= 57 ? 'bull' : bullishPct <= 43 ? 'bear' : 'neutral', coverage: Math.round((W / totalPossibleWeight) * 100), factors };
}

function macroFactors(d: IndiaData): Raw[] {
  const out: Raw[] = []; const m = (id: string) => d.macro.find((x) => x.id === id);
  const gdp = m('gdp_yoy') || m('NY.GDP.MKTP.KD.ZG'); if (gdp) out.push({ key: 'gdp', label: 'Economic growth (GDP)', value: `${fx(gdp.value)}% (${gdp.date})`, s: clamp((gdp.value - 5) / 3), w: 1.5, plain: 'Stronger growth can support earnings, but does not guarantee them. Around 5% is treated as neutral for India.' });
  const cpi = m('cpi_yoy'); if (cpi) out.push({ key: 'inflation', label: 'Inflation', value: `${fx(cpi.value)}% (${cpi.date})`, s: clamp((5 - cpi.value) / 3), w: 1.5, plain: 'High inflation keeps interest rates high and squeezes profits; around 5% is neutral.' });
  const pol = m('policy'); if (pol && isNum(pol.prev)) out.push({ key: 'rate', label: 'RBI interest-rate direction', value: `${fx(pol.value, 2)}% (was ${fx(pol.prev, 2)}%)`, s: pol.value < pol.prev ? 0.7 : pol.value > pol.prev ? -0.7 : 0, w: 1.5, plain: 'Falling rates make loans cheaper and usually lift stocks; rising rates do the opposite.' });
  return out;
}
const MACRO_W = 4.5;

function indexBias(i: IndexRow, d: IndiaData, vix: IndexRow | undefined): BiasItem | null {
  if (i.name === 'INDIA VIX') return null;
  const breadth = isNum(i.advances) && isNum(i.declines) && i.advances + i.declines > 0 ? i.advances / (i.advances + i.declines) : null;
  const short: Raw[] = [];
  if (isNum(i.changePct)) short.push({ key: 'day', label: "Today's move", value: `${sgn(i.changePct, 2)}%`, s: i.changePct / 2, w: 3, plain: 'How far the index has moved today. Bigger green moves lean bullish, red moves lean bearish.' });
  if (isNum(i.chg30d)) short.push({ key: 'm1', label: 'Last 30 days', value: `${sgn(i.chg30d, 1)}%`, s: i.chg30d / 6, w: 2.5, plain: 'The one-month trend: rising over the last month is bullish momentum.' });
  if (isNum(i.posIn52w)) short.push({ key: 'pos', label: 'Position in 52-week range', value: `${fx(i.posIn52w, 0)}% of the way up`, s: (i.posIn52w / 100 - 0.5) * 1.6, w: 2, plain: 'Trading near the 52-week high shows strength; near the low shows weakness.' });
  if (breadth !== null) short.push({ key: 'breadth', label: 'Breadth (stocks up vs down)', value: `${i.advances} up · ${i.declines} down`, s: (breadth - 0.5) * 2, w: 2, plain: 'When most stocks in the index rise together the move is healthy.' });
  if (vix && isNum(vix.changePct)) short.push({ key: 'vix', label: 'India VIX (fear gauge) change', value: `${sgn(vix.changePct, 1)}%`, s: -clamp(vix.changePct / 8), w: 1, plain: 'A rising VIX means traders are buying protection — fear — which is bearish for stocks.' });
  const long: Raw[] = [];
  if (isNum(i.chg365d)) long.push({ key: 'y1', label: 'Last 12 months', value: `${sgn(i.chg365d, 1)}%`, s: i.chg365d / 20, w: 3, plain: 'The one-year trend: a strong year-on-year gain supports the long-term picture.' });
  if (isNum(i.pe) && FAIR_PE[i.name]) long.push({ key: 'pe', label: 'Valuation (P/E vs rule-of-thumb fair level)', value: `P/E ${fx(i.pe)} vs ~${FAIR_PE[i.name]}`, s: clamp((FAIR_PE[i.name] - i.pe) / (FAIR_PE[i.name] * 0.35)), w: 2.5, plain: 'Cheaper than its long-run average leaves room to rise; expensive leaves less room (approximate rule of thumb, not exact).' });
  if (isNum(i.posIn52w)) long.push({ key: 'pos', label: 'Position in 52-week range', value: `${fx(i.posIn52w, 0)}%`, s: (i.posIn52w / 100 - 0.5) * 1.2, w: 1, plain: 'Long-term strength: staying in the upper half of the yearly range.' });
  long.push(...macroFactors(d));
  return { kind: 'index', symbol: i.name, name: i.name.replace('NIFTY', 'Nifty'), group: 'Index', last: i.last, changePct: i.changePct, short: verdict(short, 10.5), long: verdict(long, 3 + 2.5 + 1 + MACRO_W), asOf: i.asOf };
}

function stockBias(s: StockRow, d: IndiaData, nifty: IndexRow | undefined, vix: IndexRow | undefined): BiasItem | null {
  if (!isNum(s.price)) return null;
  const sec = SECTOR_INDEX[s.group] ? d.indices.find((x) => x.name === SECTOR_INDEX[s.group]) : undefined;
  const bank = s.group === 'Banks & Finance';
  const short: Raw[] = [];
  if (isNum(s.changePct)) short.push({ key: 'day', label: "Today's move", value: `${sgn(s.changePct, 2)}%`, s: s.changePct / 3, w: 3, plain: 'How far the share price has moved today.' });
  if (isNum(s.high52) && isNum(s.low52) && s.high52 > s.low52) { const pos = (s.price - s.low52) / (s.high52 - s.low52); short.push({ key: 'pos', label: 'Position in 52-week range', value: `${fx(pos * 100, 0)}% of the way up`, s: (pos - 0.5) * 1.6, w: 2.5, plain: 'Near the yearly high shows strength; near the yearly low shows weakness.' }); }
  if (sec && isNum(sec.changePct)) short.push({ key: 'sector', label: `${sec.name.replace('NIFTY', 'Nifty')} today`, value: `${sgn(sec.changePct, 2)}%`, s: sec.changePct / 2, w: 2, plain: 'The stock’s own sector is moving — sectors pull their stocks along.' });
  if (nifty && isNum(nifty.advances) && isNum(nifty.declines) && nifty.advances + nifty.declines > 0) short.push({ key: 'breadth', label: 'Market breadth (Nifty 50)', value: `${nifty.advances} up · ${nifty.declines} down`, s: (nifty.advances / (nifty.advances + nifty.declines) - 0.5) * 2, w: 1.5, plain: 'When the whole market is rising it is easier for one stock to rise.' });
  if (vix && isNum(vix.changePct)) short.push({ key: 'vix', label: 'India VIX (fear gauge) change', value: `${sgn(vix.changePct, 1)}%`, s: -clamp(vix.changePct / 8), w: 1, plain: 'Rising fear is bearish for stocks in general.' });
  const long: Raw[] = [];
  if (s.valuation) long.push({ key: 'val', label: 'Valuation vs sector peers', value: `P/E ${isNum(s.pe) ? fx(s.pe) : '—'} vs sector median ${isNum(s.sectorPeMedian) ? fx(s.sectorPeMedian) : '—'} → ${s.valuation}`, s: s.valuation === 'cheaper' ? 0.6 : s.valuation === 'dearer' ? -0.6 : 0, w: 2, plain: 'Cheaper than similar companies gives room to rise; dearer means the good news may already be in the price.' });
  if (isNum(s.roe)) long.push({ key: 'roe', label: 'Return on equity', value: `${fx(s.roe)}%`, s: clamp((s.roe - 12) / 15), w: 2, plain: 'Profit earned on shareholders’ money. Above ~15% is strong.' });
  if (isNum(s.revGrowth)) long.push({ key: 'rev', label: 'Sales growth', value: `${sgn(s.revGrowth)}%`, s: clamp(s.revGrowth / 20), w: 1.5, plain: 'Growing sales are the base of future profit.' });
  if (isNum(s.earnGrowth)) long.push({ key: 'earn', label: 'Profit growth', value: `${sgn(s.earnGrowth)}%`, s: clamp(s.earnGrowth / 25), w: 1.5, plain: 'Rising profits tend to be followed by a rising share price.' });
  if (!bank && isNum(s.debtToEquity)) long.push({ key: 'debt', label: 'Debt vs equity', value: `${fx(s.debtToEquity, 2)}x`, s: clamp((1 - s.debtToEquity) / 1.5), w: 1.5, plain: 'Lower debt is safer; very high debt is a risk when rates are high.' });
  if (!bank && isNum(s.opMargin)) long.push({ key: 'margin', label: 'Operating margin', value: `${fx(s.opMargin)}%`, s: clamp((s.opMargin - 12) / 20), w: 1, plain: 'How much of each ₹100 of sales is left as operating profit.' });
  if (isNum(s.targetMean) && (s.analysts ?? 0) >= 3) { const up = (s.targetMean / s.price - 1) * 100; long.push({ key: 'analyst', label: 'Analyst average target', value: `${sgn(up, 1)}% vs price (${s.analysts} analysts)`, s: clamp(up / 25), w: 2, plain: 'What professional analysts expect — an opinion, not a fact.' }); }
  if (isNum(s.fcf)) long.push({ key: 'fcf', label: 'Free cash flow', value: s.fcf > 0 ? 'positive' : 'negative', s: s.fcf > 0 ? 0.4 : -0.6, w: 1, plain: 'Cash left after running and investing in the business.' });
  if (isNum(s.divYield)) long.push({ key: 'div', label: 'Dividend yield', value: `${fx(s.divYield, 2)}%`, s: clamp(s.divYield / 4) * 0.5, w: 0.5, plain: 'Cash paid to shareholders each year.' });
  long.push(...macroFactors(d));
  return { kind: 'stock', symbol: s.sym, name: s.name, group: s.group, last: s.price, changePct: s.changePct, short: verdict(short, 10), long: verdict(long, 2 + 2 + 1.5 + 1.5 + 1.5 + 1 + 2 + 1 + 0.5 + MACRO_W), asOf: new Date(s.fetchedAt || Date.now()).toISOString() };
}

export function computeIndiaBias(d: IndiaData | null): BiasItem[] {
  if (!d) return [];
  const nifty = d.indices.find((x) => x.name === 'NIFTY 50'); const vix = d.indices.find((x) => x.name === 'INDIA VIX');
  const out: BiasItem[] = [];
  for (const i of d.indices) { const b = indexBias(i, d, vix); if (b) out.push(b); }
  for (const s of d.stocks) { const b = stockBias(s, d, nifty, vix); if (b) out.push(b); }
  return out;
}
void INDIA_STOCKS;

export function registerIndiaBiasRoutes(app: Express): void {
  app.get('/api/india/bias', (_req, res) => {
    const d = getIndia();
    if (!d) return res.status(503).json({ ok: false, error: 'Indian market data is loading for the first time. Try again in a minute.' });
    res.set('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    res.json({ ok: true, marketOpen: nseOpen(), updatedAt: d.updatedAt, items: computeIndiaBias(d), method: 'Rule-based reading of real NSE / Yahoo / World Bank numbers. Factors with missing data are left out. Not investment advice.' });
  });
}
