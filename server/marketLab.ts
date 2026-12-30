import type { Express } from 'express';
import { safeReadJsonFile, safeWriteJsonFile } from './dataPath.js';
import { calendarLoaded, getAllEvents } from './macro/sources/tvCalendar.js';
import { surpriseBoard } from './macro/surprise.js';

/**
 * MARKET LAB — the server only hands out a file that GitHub's machines have prepared (scripts/collect-market-lab.mjs), so opening the
 * category costs it nothing. The economic surprise index is the exception: it follows the live calendar and takes a few milliseconds.
 */
const URL_ = process.env.PPFX_MARKET_LAB_URL || 'https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/market-lab/market-lab.json';
const FILE = 'market_lab.json', ASK_EVERY = 15 * 60_000, KEEP = 7 * 86_400_000;
let text = '', tag = '', asked = 0, loading: Promise<void> | null = null;
export const usable = (j: any, now = Date.now()) => j?.version === 1 && !!j.parts && typeof j.parts === 'object' && now - Date.parse(j.generatedAt) < KEEP && Date.parse(j.generatedAt) <= now + 600_000;

function load(): Promise<void> {
  return loading ??= (async () => {
    asked = Date.now();
    if (!text) { const j = safeReadJsonFile<any>(FILE, null); if (usable(j)) text = JSON.stringify(j); }
    const r = await fetch(URL_, { headers: tag ? { 'If-None-Match': tag } : {}, signal: AbortSignal.timeout(12_000) }); if (r.status === 304) return; if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json(); if (!usable(j)) throw new Error('unexpected file'); text = JSON.stringify(j); tag = r.headers.get('etag') || ''; safeWriteJsonFile(FILE, j);
  })().catch((e) => console.warn('[Market Lab]', (e as Error).message)).finally(() => { loading = null; });
}
export function registerMarketLabRoutes(app: Express): void {
  app.get('/api/market-lab', async (_req, res) => {
    const due = Date.now() - asked > ASK_EVERY; if (!text) await load(); else if (due) void load(); // the page never waits for a newer file
    if (!text) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'The market data is being fetched for the first time. Try again in a minute.' }); }
    res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=3600'); return res.type('application/json').send(text);
  });
  app.get('/api/market-lab/surprise', (_req, res) => {
    if (!calendarLoaded()) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'The calendar is still loading. Try again in a minute.' }); }
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600'); return res.json({ ok: true, ...surpriseBoard(getAllEvents()) });
  });
}
