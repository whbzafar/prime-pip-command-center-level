import {it,expect} from 'vitest';
import {closedFrameBars} from './sbtScanner';

it('keeps the newest closed H4, daily and weekly candles even when fewer than requested',()=>{
  const rows=Array.from({length:501},(_,time)=>({time}));
  expect(closedFrameBars(rows,500,1200)).toEqual(rows.slice(0,500));
  expect(closedFrameBars(rows,500,2)).toEqual([{time:498},{time:499}]);
});
