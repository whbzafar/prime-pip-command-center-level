import {expect,it} from 'vitest';
import {chartWindow} from './sbtWindow';
it('matches scanner depth without truncating explicit date ranges or other indicators',()=>{
 expect(chartWindow(true,{})).toBe(1200);
 expect(chartWindow(true,{visWin:false})).toBe(5000);
 expect(chartWindow(true,{useDR:true})).toBe(5000);
 expect(chartWindow(false,{})).toBe(5000);
});
