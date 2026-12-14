import { it, expect } from 'vitest';
import { importBars } from './importBars';
const csv = 'time,open,high,low,close\n1600000000,1,2,0,1\n1600000060,2,3,1,2';
it('accepts closed historical bars', () => expect(importBars(csv, 60000)).toHaveLength(2));
it('rejects invalid prices, duplicate bars and incompatible intervals', () => {
  for (const bad of [csv.replace('2,3,1', '2,1,1'), csv.replace('0060', '0000')])
    expect(() => importBars(bad, 60000)).toThrow();
  expect(() => importBars(csv, 3600000)).toThrow();
});
