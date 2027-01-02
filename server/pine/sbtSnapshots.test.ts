import { describe, expect, it, vi } from 'vitest';
import { createReadyResults, type Deps, type Recipe } from './sbtSnapshots';
import { runScriptInProcess } from './pineRunner';

const MIN = 60_000, H = 60 * MIN;
const gold: Recipe = { feed: 'FOREXCOM:XAUUSD', ticker: 'XAUUSD', inputs: { a: 1 }, props: {} };
const SRC = `//@version=6
indicator("SBT fixture", overlay=true)
h = request.security(syminfo.tickerid, "240", close)
plot(ta.sma(close, 5) + nz(h) * 0)
if barstate.islast
    box.new(bar_index - 5, high, bar_index, low)`;
const span: Record<string, number> = { '15': 15 * MIN, '30': 30 * MIN, '60': H, '240': 4 * H, D: 24 * H, W: 168 * H, M: 744 * H, '5': 5 * MIN, '3': 3 * MIN, '1': MIN };
const T0 = 1_760_000_400_000;
function setup(over: Partial<Deps> = {}) {
  let now = T0, disk: any = null, closed = false;
  const candles = (tf: string, count = 300) => {
    const s = span[tf]; const last = Math.floor((closed ? T0 : now) / s) * s;
    return Array.from({ length: count }, (_, i) => { const time = last - (count - 1 - i) * s; const c = 100 + Math.sin(time / s / 9); return { time, open: c, high: c + 1, low: c - 1, close: c, volume: 1 }; });
  };
  const deps: Deps = {
    bars: async (_f, tf) => candles(tf), run: vi.fn(async (i: any) => ({ ok: true, ms: 1, model: { tf: i.market.timeframe, last: i.bars.at(-1).time } })) as any,
    context: async (_f: any, _t: any, _h: any, s: any) => s, idle: () => true, roomy: () => false, now: () => now,
    load: () => disk && JSON.parse(disk), save: d => { disk = JSON.stringify(d); }, ...over,
  };
  return { deps, candles, api: createReadyResults(deps), tick: (ms: number) => { now += ms; }, close: () => { closed = true; }, disk: () => disk as string };
}
const prepareAll = async (api: any, n = 12) => { const done: string[] = []; for (let i = 0; i < n; i++) { const tf = await api.step(SRC); if (tf) done.push(tf); } return done; };

describe('ready SBT results', () => {
  it('prepares each gold timeframe once, then waits for the next candle', async () => {
    const t = setup();
    expect(await t.api.step(SRC)).toBeNull(); // nobody has opened the chart yet
    t.api.learn(gold, 'u1');
    expect((await prepareAll(t.api)).sort()).toEqual(['15', '240', '30', '60', 'D', 'M', 'W']);
    expect(await prepareAll(t.api)).toEqual([]);
    expect(t.api.find(SRC, '240', gold, t.candles('240'))?.model.tf).toBe('240');
    t.tick(15 * MIN);
    expect(await prepareAll(t.api)).toContain('15');
  });
  it('covers M1, M3 and M5 on a larger server only', async () => {
    const t = setup({ roomy: () => true }); t.api.learn(gold, 'u1');
    expect(await prepareAll(t.api, 20)).toEqual(expect.arrayContaining(['1', '3', '5']));
  });
  it('serves the current or the just-closed candle and never an older one', async () => {
    const t = setup(); t.api.learn(gold, 'u1'); await prepareAll(t.api);
    t.tick(15 * MIN); expect(t.api.find(SRC, '15', gold, t.candles('15'))).toBeTruthy();
    t.tick(15 * MIN); expect(t.api.find(SRC, '15', gold, t.candles('15'))).toBeNull();
  });
  it('also prepares the higher timeframes of other pairs people really open, and keeps what a chart has just calculated', async () => {
    const t = setup(); const euro: Recipe = { feed: 'FOREXCOM:EURUSD', ticker: 'EURUSD', inputs: {}, props: {} };
    t.api.learn(euro, 'u1', '240'); t.api.learn(euro, 'u2', '1'); expect(await prepareAll(t.api)).toEqual(['240']); expect(t.api.find(SRC, '240', euro, t.candles('240'))).toBeTruthy();
    t.api.remember(SRC, '15', euro, t.candles('15'), { own: true }); expect(t.api.find(SRC, '15', euro, t.candles('15'))?.model).toEqual({ own: true });
    t.api.remember(SRC, '15', { ...euro, feed: 'user:7|FOREXCOM:EURUSD' }, t.candles('15'), { mine: true }); expect(t.api.find(SRC, '15', euro, t.candles('15'))?.model).toEqual({ own: true });
    t.tick(3 * 86_400_000 + H); expect(await prepareAll(t.api)).toEqual([]); // nobody has looked at it for three days
  });
  it('never mixes scripts, settings, feeds or pairs', async () => {
    const t = setup(); t.api.learn(gold, 'u1'); await prepareAll(t.api);
    const b = t.candles('60');
    expect(t.api.find(SRC, '60', gold, b)).toBeTruthy();
    expect(t.api.find(SRC + '\n//v2', '60', gold, b)).toBeNull();
    expect(t.api.find(SRC, '60', { ...gold, inputs: { a: 2 } }, b)).toBeNull();
    expect(t.api.find(SRC, '60', { ...gold, feed: 'OANDA:XAUUSD' }, b)).toBeNull();
    expect(t.api.find(SRC, '60', { ...gold, feed: 'FOREXCOM:EURUSD' }, b)).toBeNull();
  });
  it('gives way to people, survives a restart, and stores no source or user id', async () => {
    let idle = false; const t = setup({ idle: () => idle }); t.api.learn(gold, 'user-secret');
    expect(await t.api.step(SRC)).toBeNull();
    idle = true; await prepareAll(t.api);
    expect(createReadyResults(t.deps).find(SRC, '60', gold, t.candles('60'))).toBeTruthy();
    expect(t.disk()).not.toMatch(/user-secret|request\.security/);
  });
  it('does not keep recalculating a closed market, or save a failed run', async () => {
    const t = setup(); t.close(); t.api.learn(gold, 'u1'); await prepareAll(t.api);
    const runs = (t.deps.run as any).mock.calls.length; t.tick(40 * H);
    for (let i = 0; i < 30; i++) { t.tick(MIN); await t.api.step(SRC); }
    expect((t.deps.run as any).mock.calls.length).toBe(runs);
    const f = setup({ run: async () => ({ ok: false, ms: 1 }) }); f.api.learn(gold, 'u1'); await prepareAll(f.api);
    expect(f.api.size()).toBe(0);
  });
  it('is the same drawing as a direct calculation on the same candles', async () => {
    const t = setup(); const series = { 'XAUUSD|240': t.candles('240') };
    const api = createReadyResults({ ...t.deps, run: runScriptInProcess, context: async () => series }); api.learn(gold, 'u1');
    await prepareAll(api);
    const direct = await runScriptInProcess({ source: SRC, market: { symbol: 'XAUUSD', timeframe: '60' }, bars: t.candles('60'), inputs: gold.inputs, props: {}, series });
    const strip = (m: any) => JSON.parse(JSON.stringify(m, (k, v) => k === 'id' ? undefined : v));
    expect(direct.model.boxes.length).toBe(1);
    expect(strip(api.find(SRC, '60', gold, t.candles('60'))!.model)).toEqual(strip(direct.model));
  });
});
