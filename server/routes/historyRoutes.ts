import { Router, type Request, type Response } from 'express';
import { archiveBefore, getManifest } from '../history/archive.js';
import { forexcomBefore, forexcomStatus } from '../history/forexcom.js';
import { oandaBefore, oandaStatus } from '../history/oanda.js';
import { TF_LIST, dukaBefore, fillGoldGaps, listDukaInstruments, yahooAny, yahooBefore, type Tf } from '../history/historyService.js';

export const historyRouter = Router();


// Fast path: remember each answer in memory (15 s for the live edge, 10 min for old history) and let
// simultaneous identical requests share one upstream fetch, so re-opening a chart is instant.
const CANDLE_MEM = new Map<string, { t: number; ttl: number; body: any }>();
const CANDLE_RUNNING = new Map<string, Promise<any>>();
/**
 * How old an answer for the live edge may be and still be given at once. The sources need 3 to 10 seconds on this server, so a chart
 * or a price row that was opened before now shows its last candles immediately while the newer ones are fetched for the next look.
 * Never more than about one candle behind, and seconds only for the small price requests.
 */
export const staleFor = (tf: string, count: number) => count <= 5 ? 12_000 : tf === 'm1' || tf === 'm5' ? 60_000 : 5 * 60_000;
/** Fetch the newer candles without anybody waiting for them. */
function refreshCandles(key: string, query: Request['query']) {
  if (CANDLE_RUNNING.has(key)) return;
  const headers: Record<string, unknown> = {};
  const job = new Promise<any>(resolve => {
    const res: any = { statusCode: 200, destroyed: false, setHeader: (k: string, v: unknown) => { headers[k] = v; }, getHeader: (k: string) => headers[k], once: () => res,
      status: (n: number) => { res.statusCode = n; return res; },
      json: (body: any) => {
        if (body?.ok && Array.isArray(body.candles) && body.candles.length) { CANDLE_MEM.delete(key); CANDLE_MEM.set(key, { t: Date.now(), ttl: 5000, body }); }
        resolve({ body, status: res.statusCode, cache: headers['Cache-Control'] }); return res;
      } };
    void answerCandles({ query, method: 'GET' } as unknown as Request, res as Response).catch(() => resolve(null));
  });
  CANDLE_RUNNING.set(key, job);
  void job.finally(() => { if (CANDLE_RUNNING.get(key) === job) CANDLE_RUNNING.delete(key); });
}
historyRouter.use('/candles', (req: Request, res: Response, next) => {
  if (req.method !== 'GET') return next();
  const q = req.query;
  const before = Number(q.before) || Date.now();
  const live = before >= Date.now() && before <= Date.now() + 65_000 || !q.before;
  const b = live ? 'latest' : before; // Never share a later range with a historical query.
  const key = JSON.stringify([q.src, q.id, q.tf, q.count, q.alt, q.arch, q.feed, b]);
  const hit = CANDLE_MEM.get(key);
  if (hit && Date.now() - hit.t < hit.ttl) return res.json(hit.body);
  if (hit && live && Date.now() - hit.t < staleFor(String(q.tf), Number(q.count) || 500)) { refreshCandles(key, q); return res.json(hit.body); }
  const pending = CANDLE_RUNNING.get(key);
  if (pending) {
    void pending.then(result => {
      if (res.destroyed) return;
      if (!result) return next();
      if (result.cache) res.setHeader('Cache-Control',result.cache);
      res.status(result.status).json(result.body);
    });
    return;
  }
  let finish!: (value: any) => void;
  const job = new Promise(resolve => { finish = resolve; });
  CANDLE_RUNNING.set(key,job);
  const settle = (value:any) => {
    if (CANDLE_RUNNING.get(key) === job) CANDLE_RUNNING.delete(key);
    finish(value);
  };
  res.once('close', () => settle(null));
  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    if (body && body.ok && Array.isArray(body.candles) && body.candles.length) {
      if (CANDLE_MEM.size > 300) CANDLE_MEM.delete(CANDLE_MEM.keys().next().value as string);
      CANDLE_MEM.set(key, { t: Date.now(), ttl: live || before > Date.now()-3*86_400_000 ? 5000 : 600_000, body });
    }
    settle({body,status:res.statusCode,cache:res.getHeader('Cache-Control')});
    return origJson(body);
  }) as any;
  next();
});

/**
 * GET /api/history/candles?src=duka|yahoo&id=<instrument|symbol>&tf=m1..mn1&before=<ms>&count=<n>
 * Returns up to `count` candles strictly before `before` (default: now).
 */
/** Never let one slow upstream (archive mirror, Dukascopy, Yahoo) hold the chart hostage: give up after ms and fall through to the next source. */
function withDeadline<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error(`${what} timed out`)), ms); })]).finally(() => clearTimeout(t));
}

const answerCandles = async (req: Request, res: Response) => {
  const src = String(req.query.src || '');
  const id = String(req.query.id || '').trim();
  const tf = String(req.query.tf || '') as Tf;
  const before = Number(req.query.before) || Date.now();
  const count = Math.min(5000, Math.max(1, Number(req.query.count) || 500));
  if (!id || !TF_LIST.includes(tf) || (src !== 'duka' && src !== 'yahoo')) {
    return res.status(400).json({ ok: false, error: 'Required: src=duka|yahoo, id, tf (m1,m5,m15,m30,h1,h4,d1,w1,mn1)' });
  }
  const alt = String(req.query.alt || '').trim(); // Yahoo symbol used if the primary source fails
  const arch = String(req.query.arch || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); // archive ticker
  try {
    let r: { candles: any[]; reachedStart: boolean } = { candles: [], reachedStart: false };
    let used = src;
    let primaryError: string | null = null;
    // 0) FOREX.com prices (forex + commodities) when the owner has configured API access — same candles they trade on.
    if (src === 'duka' && req.query.feed !== 'duka') {
      let fxSrc = 'forexcom';
      let fx = await forexcomBefore(id, tf, before, count);
      if (!fx?.candles.length) { fx = await oandaBefore(id, tf, before, count); fxSrc = 'oanda'; }
      if (fx && fx.candles.length) {
        res.setHeader('Cache-Control', before < Date.now() - 3 * 86_400_000 ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=5, s-maxage=10, stale-while-revalidate=30');
        return res.json({ ok: true, src: fxSrc, id, tf, candles: fx.candles, reachedStart: fx.reachedStart, fallback: false });
      }
    }
    // Overlap slow upstreams for the visible page only. Preserve source priority.
    const edge = before >= Date.now()-5000 && count >= 20 && src === 'duka';
    const direct = () => dukaBefore(id.toLowerCase(), tf, before, count, edge ? 4500 : 7000);
    const backup = () => withDeadline(yahooAny(alt, tf, before, count), 10_000, 'Yahoo');
    const fastPrimary = edge && arch ? direct() : null;
    const fastBackup = edge && alt ? backup() : null;
    // A preferred source can win before the speculative promises settle.
    fastPrimary?.catch(()=>{});
    fastBackup?.catch(()=>{});
    // 1) Deep-history archive (Dukascopy datafeed mirrored by GitHub Actions) — full depth on Vercel.
    let archive: ReturnType<typeof archiveBefore> | undefined;
    if (src === 'duka' && arch) {
      try {
        // Live right edge: Dukascopy itself first (same feed as the archive, minutes behind), Yahoo as backup.
        archive = archiveBefore(arch, tf, before, count, async (native, after, until) => {
          const n = Math.min(5000, Math.ceil((until - after) / ({ m1: 60_000, h1: 3_600_000, d1: 86_400_000 } as const)[native]) + 5);
          const [d, y] = await Promise.all([
            dukaBefore(id.toLowerCase(), native as Tf, until, n, edge ? 3000 : 6000).then((r) => r.candles).catch(() => [] as any[]),
            alt ? yahooAny(alt, native, until, n).then((r) => r.candles).catch(() => [] as any[]) : Promise.resolve([] as any[]),
          ]);
          // Dukascopy publishes each hour once it is complete; Yahoo covers the still-forming minutes after that.
          if (!d.length) return y;
          const last = d[d.length - 1];
          const tailY = y.filter((c: any) => c.timestamp > last.timestamp);
          // Only stitch the backup feed on when it prices the same market (futures vs spot would jump the chart).
          const ref = y.filter((c: any) => c.timestamp <= last.timestamp).pop();
          const same = ref && Math.abs(ref.close - last.close) / last.close < 0.0015;
          if (same) return d.concat(tailY);
          // The backup prices a different instrument (e.g. a futures contract vs spot gold). Never mix the two
          // as-is, but when both overlap, shift the newest bars by the exact gap at the join so the chart
          // keeps moving live instead of freezing at the last archive build.
          if (ref && tailY.length && Math.abs(ref.close - last.close) / last.close < 0.02) {
            const off = last.close - ref.close;
            return d.concat(tailY.map((c: any) => ({ ...c, open: c.open + off, high: c.high + off, low: c.low + off, close: c.close + off })));
          }
          return d;
        });
        const a = await withDeadline(archive, edge ? 4000 : 9000, 'Archive');
        if (a && a.candles.length) {
          const historicA = before < Date.now() - 3 * 86_400_000;
          res.setHeader('Cache-Control', historicA ? 'public, max-age=86400, s-maxage=604800' : 'public, max-age=5, s-maxage=10, stale-while-revalidate=30');
          return res.json({ ok: true, src: 'archive', id, tf, candles: a.candles, reachedStart: a.reachedStart, live: a.live, fallback: false });
        }
      } catch (err: any) { primaryError = `Archive: ${err?.message || err}`; }
    }
    try {
      r = src === 'duka' ? await (fastPrimary ?? direct()) : await yahooBefore(id, tf, before, count);
    } catch (err: any) {
      primaryError = `${src === 'duka' ? 'Dukascopy' : 'Yahoo'}: ${err?.message || err}`;
      r = { candles: [], reachedStart: false };
    }
    // Primary failed, or returned nothing although history should exist → automatic fallback.
    if ((primaryError || (!r.candles.length && !r.reachedStart)) && alt && src === 'duka') {
      try { r = await (fastBackup ?? backup()); used = 'yahoo'; }
      catch (err: any) { primaryError = [primaryError, err?.message].filter(Boolean).join(' / '); }
    }
    // The preferred archive can still succeed after both direct providers refuse access.
    if (!r.candles.length && archive && edge) {
      const recovered = await withDeadline(archive, 12000, 'Archive recovery').catch(() => null);
      if (recovered?.candles.length) {
        res.setHeader('Cache-Control', 'public, max-age=5');
        return res.json({ok:true,src:'archive',id,tf,...recovered,fallback:false});
      }
    }
    if (!r.candles.length && primaryError) throw new Error(primaryError);
    if (used === 'yahoo' && /^xauusd$/i.test(id) && r.candles.length) { try { r = { ...r, candles: (await withDeadline(fillGoldGaps(r.candles, tf), edge ? 1200 : 10_000, 'Gap fill')).slice(-count) }; } catch { /* unfilled holes are still honest */ } }
    const historic = before < Date.now() - 3 * 86_400_000;
    // Completed past ranges never change: cache them at the edge. Backup-source answers are cached
    // briefly only, so deeper archive history replaces them as soon as it is available.
    // Never cache an empty or backup-source answer for long: the archive keeps growing and a transient
    // archive miss must not be replayed to everyone from the edge.
    res.setHeader('Cache-Control', !r.candles.length ? 'no-store'
      : !historic ? 'public, max-age=5, s-maxage=10, stale-while-revalidate=30'
      : used === src ? 'public, max-age=86400, s-maxage=2592000, immutable' : 'public, max-age=0, s-maxage=60');
    res.json({ ok: true, src: used, id, tf, candles: r.candles, reachedStart: r.reachedStart, fallback: used !== src, archiveNote: primaryError || undefined });
  } catch (err: any) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ ok: false, error: err?.message || 'History source unavailable' });
  }
};
historyRouter.get('/candles', answerCandles);

/** GET /api/history/forexcom — is the FOREX.com feed configured and working? (no secrets) */
historyRouter.get('/forexcom', (_req: Request, res: Response) => { res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, forexcom: forexcomStatus(), oanda: oandaStatus() }); });
historyRouter.get('/feeds', (_req: Request, res: Response) => { res.setHeader('Cache-Control', 'no-store'); res.json({ ok: true, forexcom: forexcomStatus(), oanda: oandaStatus() }); });

/** GET /api/history/archive?ticker=EURUSD — what the deep-history archive holds for an instrument. */
historyRouter.get('/archive', async (req: Request, res: Response) => {
  const t = String(req.query.ticker || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = t ? await getManifest(t) : null;
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  if (!m) return res.json({ ok: false, error: `No archive yet for ${t || '?'}` });
  res.json({ ok: true, ticker: t, minuteFrom: m.m1Months[0] || null, minuteMonths: m.m1Months.length, minuteComplete: m.m1Complete,
    minutePending: m.m1Pending ?? null, hourlyYears: m.h1Years, dailyYears: m.d1Years ?? null,
    lastCandle: new Date(m.lastCandle * 1000).toISOString(), builtAt: new Date(m.builtAt * 1000).toISOString(), source: m.source });
});

/** GET /api/history/instruments — every Dukascopy instrument with its first available dates. */
historyRouter.get('/instruments', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  res.json({ ok: true, instruments: listDukaInstruments() });
});
