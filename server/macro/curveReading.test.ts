import {test,expect} from 'vitest';
import {curveReading,parseTreasuryCsv} from './sources/fred';
test('uses only the latest complete, recent Treasury row with signed spreads in basis points',()=>{
  const csv='Date,3 Mo,2 Yr,10 Yr\n01/06/2026,4.15,4.0,4.1\n01/07/2026,N/A,4,5\n02/01/2026,1,1,1';
  const rows=parseTreasuryCsv(csv);
  expect(curveReading(rows,Date.parse('2026-01-08'))).toMatchObject({date:'2026-01-06',short:-5,long:10});
  expect(curveReading(rows,Date.parse('2026-01-16'))).toBeNull();
});