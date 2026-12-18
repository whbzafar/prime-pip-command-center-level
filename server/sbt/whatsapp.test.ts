import { describe, expect, it } from 'vitest';
import { normalizePhone, setupCaption } from '../whatsapp';
import { renderSetupImage } from '../setupChart';
import { browserAvailable, cleanSetupModel, renderSetupShot } from '../setupShot';

describe('WhatsApp numbers', () => {
  it('normalises Pakistani and international formats', () => {
    expect(normalizePhone('03406671495')).toBe('923406671495');
    expect(normalizePhone('+92 340 6671495')).toBe('923406671495');
    expect(normalizePhone('00923406671495')).toBe('923406671495');
    expect(normalizePhone('3406671495')).toBe('923406671495');
    expect(normalizePhone('0501234567', 'United Arab Emirates')).toBe('971501234567');
    expect(normalizePhone('+447911123456')).toBe('447911123456');
    expect(normalizePhone('12345')).toBeNull(); expect(normalizePhone('')).toBeNull(); expect(normalizePhone(undefined)).toBeNull();
  });
});
describe('setup message', () => {
  const ev: any = { id: 'x', kind: 'ACTIVATED', symbol: 'XAUUSD', display: 'XAUUSD', side: 1, level: 2, time: Date.UTC(2026, 11, 4, 9), price: 4286.2, stop: 4277.2, target: 4304.2, zoneTop: 4287.2, zoneBottom: 4281.2, models: ['SBT 7A', 'SBT 9B'] };
  it('matches confirmed position levels and broker', () => {
    const t = setupCaption({...ev,frame:'H1',digits:2});
    expect(t).toContain('H1 | Level 2');
    expect(t).toContain('FOREX.com');
    expect(t).toContain('BUY')
    expect(t).toContain('Entry 4286.20 | SL 4277.20 | TP 4304.20 | 1:2')
    expect(t).toContain('Verify independently')
  });
  it('keeps SBT marks and removes private metadata and order annotations', () => {
    const model = cleanSetupModel({
      labels: [{ text: '1' }, { text: 'PPFXOUT#internal' }, { text: 'Entry price' }, { text: 'SBT 7A' }],
      boxes: [{ text: 'L2 / Overlap' }, { text: 'Stop loss' }],
      lines: [{ title: 'MSS Line' }, { title: 'Take Profit' }],
      priceLines: [{ price: 99 }], trades: [{ price: 99 }],
    });
    expect(model.labels).toEqual([{ text: '1' }, { text: 'SBT 7A' }]);
    expect(model.boxes).toEqual([{ text: 'L2 / Overlap' }]);
    expect(model.lines).toEqual([{ title: 'MSS Line' }]);
    expect(model.priceLines).toEqual([]);
    expect(model.trades).toEqual([]);
  });
  it('requires a Premium browser and never falls back to a reconstruction', async () => {
    const bars = Array.from({ length: 30 }, (_, i) => ({
      time: Date.UTC(2026, 11, 1) + i * 3_600_000,
      open: 1.06 + i / 1000, high: 1.065 + i / 1000, low: 1.058 + i / 1000, close: 1.064 + i / 1000,
    }));
    const model = {
      title: 'SBT fixture', backgrounds: [], barColors: [], candles: [], markers: [], hlines: [], plots: [], overlay: true, series: [], lines: [], tables: [], linefills: [], polylines: [], fills: [],
      boxes: [{ left: bars[20].time, right: bars[29].time, xloc: 'bar_time', top: 1.087, bottom: 1.08, bgColor: '#d9d1f3', text: 'L2 / SBT 7A' }],
      labels: [1, 2, 3].map((number, i) => ({
        x: i + 23, xloc: 'bar_index', y: bars[i + 23].low, text: String(number), style: 'label_up',
      })),
    };
    const trade = {feed:'FOREXCOM:EURUSD',digits:5,liveBar:bars.at(-1)} as any
    await expect(renderSetupShot('FOREXCOM:GBPUSD',bars,model,5,Infinity,trade)).rejects.toThrow('Chart and alert differ')
    await expect(renderSetupShot(trade.feed,bars,model,5,Infinity,{...trade,liveBar:{...trade.liveBar,low:1}})).rejects.toThrow('Chart and alert differ')
    if(!browserAvailable()){
      await expect(renderSetupShot('FOREXCOM:EURUSD',bars,model,5)).rejects.toThrow('Premium browser capture unavailable')
      return
    }
    const result = await renderSetupShot('FOREXCOM:EURUSD', bars, model, 5, Date.now() + 15_000);
    expect(result.subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(result.length).toBeGreaterThan(15_000);
  },20000);
  it('draws a PNG picture', async () => {
    const bars = Array.from({ length: 60 }, (_, i) => ({ time: Date.UTC(2026, 11, 1) + i * 3_600_000, open: 4200 + i, high: 4206 + i, low: 4195 + i, close: 4203 + i }));
    const img = await renderSetupImage({ symbol: 'XAUUSD', display: 'XAUUSD', side: 1, level: 2, kind: 'ACTIVATED', models: ['SBT 7A'], price: 4260, stop: 4250, target: 4280, zoneTop: 4262, zoneBottom: 4256, asOf: bars[59].time + 3_600_000 }, bars);
    expect(img.subarray(0, 4).toString('hex')).toBe('89504e47'); expect(img.length).toBeGreaterThan(20_000);
  });
});
