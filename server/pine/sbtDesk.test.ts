import { describe, expect, it, vi } from 'vitest';
import { createSbtDesk, holdFor } from './sbtDesk';
import { createPanelBoard } from './panelBoard';
import type { RunInput, RunOutput } from './pineRunner';

const H = 3_600_000, T0 = 1_760_000_400_000 - (1_760_000_400_000 % H);
const span: Record<string, number> = { '60': H, '240': 4 * H, D: 24 * H, W: 168 * H, M: 720 * H };
const PANEL = ['indicator("SBT")', 'f_trendTF() =>', '    1', 'var array<string> mtfTf = array.new_string()', 'var array<int> mtfT = array.new_int()',
  'if higher', '    request.security(syminfo.tickerid, tf, f_trendTF())', 'else', '    request.security(syminfo.tickerid, tf, f_trendTF())', 'plot(close)'].join('\n');
const candles = (tf: string, now: number, n = 420, live = 0) => { const s = span[tf]; const last = Math.floor(now / s) * s;
  return Array.from({ length: n }, (_, i) => { const time = last - (n - 1 - i) * s; const c = 100 + Math.sin(time / s / 7); return [time, c, c + 1, c - 1, i === n - 1 ? c + live : c, 5]; }); };

function setup(cost = 4000) {
  let now = T0 + 10 * 60_000; let direction = 1; const runs: RunInput[] = [];
  const run = vi.fn(async (i: RunInput): Promise<RunOutput> => { runs.push(i); now += i.panelFrame ? 3000 : i.bars.length < 300 ? 800 : cost; await Promise.resolve();
    return i.panelFrame ? { ok: true, direction, ms: 3000 } : { ok: true, ms: cost, model: { bars: i.bars.length, panel: i.panel } }; });
  const keep = vi.fn(); const board = createPanelBoard(() => now);
  const desk = createSbtDesk({ run, now: () => now, keep }, board);
  const input = (o: { live?: number; symbol?: string; inputs?: any } = {}): RunInput => ({ source: PANEL, market: { symbol: o.symbol ?? 'XAUUSD', timeframe: '60' }, bars: candles('60', now, 420, o.live) as any, inputs: o.inputs ?? {}, props: {},
    series: Object.fromEntries(['240', 'D', 'W', 'M'].map(tf => [`${o.symbol ?? 'XAUUSD'}|${tf}`, candles(tf, now, 420, o.live)])) });
  const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
  return { desk, run, runs, keep, input, settle, tick: (ms: number) => { now += ms; }, turn: (d: number) => { direction = d; }, kinds: () => runs.map(r => r.panelFrame ?? (r.bars.length < 300 ? 'short' : 'chart')) };
}

describe('shared SBT desk', () => {
  it('works the panel out once and then needs a single run per update', async () => {
    const t = setup(); const first = await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' });
    expect(t.kinds()).toEqual(['M', 'W', 'D', '240', 'chart']);
    expect(first.model.panel).toEqual({ M: 1, W: 1, D: 1, '240': 1 });
    t.runs.length = 0; t.tick(holdFor(4000) + 1000);
    await t.desk.calculate(t.input({ live: 0.2 }), { scope: 'FX:XAUUSD' });
    expect(t.kinds()).toEqual(['chart']);
  });
  it('gives a result that is still right to the next viewer without calculating, and names it so it is not sent twice', async () => {
    const t = setup(); const a = await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' }); t.runs.length = 0; t.tick(5000);
    const b = await t.desk.calculate(t.input({ live: 0.3 }), { scope: 'FX:XAUUSD', first: true, paint: vi.fn() });
    expect(t.runs).toHaveLength(0); expect(b.model).toBe(a.model); expect(b.mark).toBe(a.mark); expect(a.mark).toBeTruthy();
  });
  it('recalculates when a candle closes, when settings change and when the structure turns', async () => {
    const t = setup(); await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' }); t.runs.length = 0;
    await t.desk.calculate(t.input({ inputs: { maxScan: 500 } }), { scope: 'FX:XAUUSD' }); expect(t.kinds()).toContain('chart');
    t.runs.length = 0; t.tick(H); await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' }); expect(t.kinds()).toContain('chart');
    await t.settle(); t.tick(20 * 60_000); t.turn(-1); await t.desk.calculate(t.input({ live: 0.4 }), { scope: 'FX:XAUUSD' }); await t.settle();
    t.runs.length = 0; const turned = await t.desk.calculate(t.input({ live: 0.4 }), { scope: 'FX:XAUUSD' });
    expect(turned.model.panel['240']).toBe(-1);
  });
  it('never shares between scopes, pairs or settings', async () => {
    const t = setup(); await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' });
    for (const [o, scope] of [[{}, 'user:7|FX:XAUUSD'], [{ symbol: 'EURUSD' }, 'FX:EURUSD'], [{ inputs: { a: 1 } }, 'FX:XAUUSD']] as const) { t.runs.length = 0; await t.desk.calculate(t.input(o), { scope }); expect(t.kinds()).toContain('chart'); }
  });
  it('shows a new chart in steps and an opened one at once', async () => {
    const t = setup(); const seen: string[] = []; const o = { scope: 'FX:XAUUSD', first: true, preview: true, paint: (_m: any, stage: string) => seen.push(stage) };
    await t.desk.calculate(t.input(), o); expect(seen).toEqual(['preview', 'structure']);
    expect(t.kinds()).toEqual(['short', 'chart', 'M', 'W', 'D', '240', 'chart']);
    t.tick(H); t.runs.length = 0; seen.length = 0; await t.desk.calculate(t.input(), o); expect(seen).toEqual(['ready']); // the candle that has just closed
  });
  it('lets people on the same chart share one set of candles, so their runs are one run', async () => {
    const t = setup(); const a = t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' }); const b = t.desk.calculate(t.input({ live: 0.1 }), { scope: 'FX:XAUUSD' });
    await Promise.all([a, b]); const charts = t.runs.filter(r => !r.panelFrame);
    expect(new Set(charts.map(r => r.bars)).size).toBe(1);
  });
  it('asks for series it does not have, and does not keep an incomplete panel', async () => {
    const t = setup(); const i = t.input(); delete i.series!['XAUUSD|D']; const out = await t.desk.calculate(i, { scope: 'FX:XAUUSD' });
    expect(out.need?.map(n => n.timeframe)).toEqual(['D']); expect(t.runs).toHaveLength(0);
    t.run.mockImplementation(async r => r.panelFrame ? { ok: false, ms: 1 } : { ok: true, ms: 1, model: {} }); await t.desk.calculate(t.input(), { scope: 'FX:XAUUSD' });
    expect(t.desk.size()).toBe(0); expect(t.keep).not.toHaveBeenCalled();
  });
  it('spends a fixed share of the processor whatever a run costs', () => {
    expect(holdFor(500)).toBe(20_000); expect(holdFor(6000)).toBe(48_000); expect(holdFor(6000, 4)).toBe(96_000); expect(holdFor(90_000, 9)).toBe(300_000);
  });
});

describe('structure board', () => {
  it('keeps a direction until its candle closes and survives a restart', () => {
    let now = T0; const b = createPanelBoard(() => now); const req = (at = now, live = 0) => ({ scope: 'FX:XAUUSD', symbol: 'XAUUSD', tf: '240', inputs: { tfD: true, maxScan: 1000 }, script: 's', rows: candles('240', at, 50, live) });
    expect(b.state(req()).status).toBe('missing'); b.put(req(), -1); expect(b.state(req())).toEqual({ status: 'good', direction: -1 });
    now += 7 * 60_000; expect(b.state(req(now, 0.5)).status).toBe('aging'); expect(b.state({ ...req(now), inputs: { tfD: false, maxScan: 1000 } }).direction).toBe(-1);
    expect(b.state(req(T0 + 4 * H)).status).toBe('aging'); expect(b.state(req(T0 + 12 * H)).status).toBe('missing');
    const again = createPanelBoard(() => now); again.restore(JSON.parse(JSON.stringify(b.save()))); expect(again.state(req(T0)).direction).toBe(-1);
    expect(b.put(req(), 5)).toBe(false);
  });
});
