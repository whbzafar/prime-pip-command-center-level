import { describe, expect, it, vi } from 'vitest';
vi.mock('klinecharts', () => ({ init: () => null }));
import { parkDrawings, restoreOverlays, unparkDrawings } from './chartPersist';

const H = 3_600_000;
/** The parts of the chart library this code touches. */
function fakeChart(times: number[]) {
  let data = times.map(timestamp => ({ timestamp })); let n = 0; const list: any[] = [];
  return {
    list, load: (t: number[]) => { data = t.map(timestamp => ({ timestamp })); },
    getDataList: () => data, _chartStore: { getOverlayStore: () => ({ _instances: new Map([['candle_pane', list]]) }) },
    createOverlay: (o: any) => { list.push({ ...o, id: `o${++n}`, currentStep: -1 }); }, removeOverlay: (id?: string) => { for (let i = list.length - 1; i >= 0; i--) if (!id || list[i].id === id) list.splice(i, 1); },
  } as any;
}
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i * H);
const live = range(1000 * H, 50), old = range(100 * H, 50);
const names = (c: any) => c.list.map((o: any) => o.name).sort();

describe('drawings while another date is open', () => {
  it('takes off drawings from other dates, keeps price levels, and brings everything back', () => {
    const c = fakeChart(live);
    restoreOverlays(c, [
      { name: 'segment', points: [{ timestamp: live[5], value: 1 }, { timestamp: live[9], value: 2 }] },
      { name: 'horizontalStraightLine', points: [{ timestamp: live[5], value: 3 }] },
      { name: 'priceChannelLine', points: [{ timestamp: live[5], value: 3 }] },
    ]);
    parkDrawings(c); expect(c.list).toHaveLength(0); c.load(old); unparkDrawings(c);
    expect(names(c)).toEqual(['horizontalStraightLine']);
    c.createOverlay({ name: 'segment', points: [{ timestamp: old[2], value: 7 }] }); // drawn on the old date
    parkDrawings(c); c.load(live); unparkDrawings(c, true);
    expect(names(c)).toEqual(['horizontalStraightLine', 'priceChannelLine', 'segment', 'segment']);
  });
  it('keeps a drawing that reaches beyond the newest candle', () => {
    const c = fakeChart(live); c.createOverlay({ name: 'segment', points: [{ timestamp: live[40], value: 1 }, { dataIndex: 55, value: 2 }] });
    parkDrawings(c); c.load(old); unparkDrawings(c); expect(c.list).toHaveLength(0);
    parkDrawings(c); c.load(live); unparkDrawings(c, true);
    expect(c.list[0].points).toEqual([{ timestamp: live[40], value: 1 }, { dataIndex: 55, value: 2 }]);
  });
  it('leaves an unfinished drawing alone', () => {
    const c = fakeChart(live); c.list.push({ id: 'x', name: 'segment', currentStep: 2, points: [{ timestamp: live[1], value: 1 }] }); parkDrawings(c); expect(c.list).toHaveLength(1);
  });
});
