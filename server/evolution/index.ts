import type { Express } from 'express';
import { safeReadJsonFile, safeWriteJsonFile } from '../dataPath.js';
import { labFile, companyRows } from '../marketLab.js';
import { getSnapshot } from '../macro/macroService.js';
import { calendarLoaded, getAllEvents } from '../macro/sources/tvCalendar.js';
import { surpriseBoard } from '../macro/surprise.js';
import { buildRound, emptyBuilder, published, switchTool, type BuildRow, type BuilderState } from './builder.js';
import type { Context, Table } from './recipes.js';

/** Runs the tool builder and hands its tools to Market Lab. Everything is kept on the server's own disk, so it survives restarts and cloud limits. */
const FILE = 'auto_tools.json', DATA = 'builder_tables.json', ASK_EVERY = 30 * 60_000;
const URL_ = process.env.PPFX_BUILDER_URL || 'https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/market-lab/builder.json';
let state: BuilderState | null = null, board: BuildRow[] = [], body = '', tables: Record<string, Table> | null = null, asked = 0, tag = '';
const read = (): BuilderState => { if (state) return state; const j = safeReadJsonFile<BuilderState | null>(FILE, null); return state = j?.version === 1 && j.tools ? { ...emptyBuilder(), ...j } : emptyBuilder(); };
const publish = () => { body = JSON.stringify(published(read())); };

async function loadTables(): Promise<Record<string, Table>> {
  if (!tables) { const j = safeReadJsonFile<any>(DATA, null); tables = j?.version === 1 && j.tables ? j.tables : {}; }
  if (Date.now() - asked < ASK_EVERY) return tables!; asked = Date.now();
  try {
    const r = await fetch(URL_, { headers: tag ? { 'If-None-Match': tag } : {}, signal: AbortSignal.timeout(8000) });
    if (r.ok) { const j: any = await r.json(); if (j?.version === 1 && j.tables && typeof j.tables === 'object') { tables = j.tables; tag = r.headers.get('etag') || ''; safeWriteJsonFile(DATA, j); } }
  } catch (e) { console.warn('[Tool builder]', (e as Error).message); }
  return tables!;
}
export async function runBuilder(now = Date.now()): Promise<BuildRow[]> {
  const prev = read(); const [snap, lab, t] = await Promise.all([getSnapshot(60_000, 3500).catch(() => null), labFile().catch(() => null), loadTables()]); const companies = companyRows();
  const c: Context = { now, assets: snap?.assets ?? [], pairs: snap?.pairs ?? [], surprise: calendarLoaded() ? surpriseBoard(getAllEvents(), now).rows : [], companies: companies?.rows ?? [], companiesAt: companies?.at ?? null, lab: lab?.parts ?? null, tables: t, events: calendarLoaded() ? getAllEvents() : [], history: prev.history };
  const next = buildRound(prev, c); state = next.state; board = next.board; publish(); safeWriteJsonFile(FILE, state); return board;
}
export const builderReport = () => { const s = read(); return { at: s.at, checked: s.checked, board, log: s.log.slice(0, 40), days: Object.keys(s.history).length }; };
export const liveTool = (id: string) => { const t = read().tools[id]; return t && !read().off.includes(id) ? t : null; };
export function setTool(id: string, on: boolean): boolean {
  const row = board.find((r) => r.id === id); if (!row) return false; state = switchTool(read(), id, on, row.name, Date.now());
  row.state = !on ? 'off' : state.tools[id] ? 'live' : state.gone[id] ? 'retired' : 'waiting'; publish(); safeWriteJsonFile(FILE, state); return true;
}
export function registerBuilderRoutes(app: Express): void {
  app.get('/api/market-lab/auto', (_req, res) => {
    if (!body) publish(); if (!read().at) { res.set('Cache-Control', 'no-store'); return res.status(503).json({ ok: false, error: 'The first tools are being built. Try again in a minute.' }); }
    res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=1800'); return res.type('application/json').send(body);
  });
}
