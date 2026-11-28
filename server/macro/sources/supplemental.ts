/**
 * SUPPLEMENTAL INDICATORS — real published statistics that the TradingView calendar does not carry
 * (Swiss and New Zealand core inflation). The OECD feed was retired in 2025, so a GitHub job collects the
 * national series and the app injects them as calendar-shaped events so the normal scoring path applies.
 * Nothing is estimated: if the download fails, the indicator simply stays "missing".
 */
import { fetchJson, markFailure, markSuccess, registerSource, setSourceNote } from './http.js';
import type { TvEvent } from './tvCalendar.js';

export const SUPP_SOURCE_ID = 'oecd_supplemental';
registerSource(SUPP_SOURCE_ID, 'Swiss & New Zealand core inflation', 'https://www.bfs.admin.ch/',
  'Core inflation (YoY) for Switzerland (Federal Statistical Office, monthly) and New Zealand (Stats NZ, quarterly), collected by a GitHub job because the OECD feed was retired.');

const SNAPSHOT_URL = process.env.PPFX_YIELDS_SNAPSHOT_URL
  || 'https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json';
interface Spec { key: string; country: string; currency: string; title: string; lagDays: number; period: 'M' | 'Q'; maxAgeDays: number; url: string }
const SPECS: Spec[] = [
  { key: 'CH_CORE', country: 'CH', currency: 'CHF', title: 'Core Inflation Rate YoY', lagDays: 12, period: 'M', maxAgeDays: 75, url: 'https://www.bfs.admin.ch/bfs/en/home/statistics/prices/consumer-price-index.html' },
  { key: 'NZ_CORE', country: 'NZ', currency: 'NZD', title: 'Core Inflation Rate YoY', lagDays: 20, period: 'Q', maxAgeDays: 200, url: 'https://www.stats.govt.nz/indicators/consumers-price-index-cpi/' },
];

const store = new Map<string, TvEvent>();
export const getSupplementalEvents = (): TvEvent[] => [...store.values()];

export async function refreshSupplemental(): Promise<void> {
  const notes: string[] = []; let ok = 0;
  try {
    const j: any = await fetchJson<any>(SNAPSHOT_URL, { timeoutMs: 20_000, retries: 1, headers: { Accept: 'application/json' } });
    for (const s of SPECS) {
      const pts: Array<{ date: string; value: number }> = ((j?.series?.[s.key] as Array<[string, number]>) || []).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(v) && Math.abs(v) < 60).map(([date, value]) => ({ date, value }));
      if (pts.length < 3) { notes.push(`${s.currency} failed: only ${pts.length} points`); continue; }
      const last = pts[pts.length - 1]; const ageDays = (Date.now() - Date.parse(last.date)) / 86_400_000;
      if (ageDays > s.maxAgeDays) { notes.push(`${s.currency} stale (last ${last.date}); not used`); continue; }
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]; const span = s.period === 'Q' ? 92 : 31;
        const ts = Math.min(Date.parse(p.date) + (span + s.lagDays) * 86_400_000, Date.now());
        const prev = i > 0 ? pts[i - 1].value : null;
        const id = `supp:${s.country}:core:${p.date}`;
        store.set(id, {
          id, title: s.title, indicator: 'CORE CPI YY', key: s.title.toLowerCase(), indicatorKey: 'core cpi yy', country: s.country, currency: s.currency,
          timestamp: ts, iso: new Date(ts).toISOString(), period: p.date.slice(0, 7), actual: p.value, forecast: null, previous: prev, unit: '%', scale: '',
          importance: 1, source: String(j?.sources?.[s.key] || 'Core inflation (via TradingView)'), sourceUrl: s.url, ticker: s.key,
        });
      }
      ok++; notes.push(`${s.currency} latest ${last.date} = ${last.value}%`);
    }
  } catch (e: any) { notes.push(`snapshot failed: ${String(e?.message || e).slice(0, 80)}`); }
  setSourceNote(SUPP_SOURCE_ID, notes.join(' | '));
  if (ok) markSuccess(SUPP_SOURCE_ID, store.size);
  else markFailure(SUPP_SOURCE_ID, notes.join(' | ') || 'no data');
}
