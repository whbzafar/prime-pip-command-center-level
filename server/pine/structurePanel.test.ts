import {describe,it,expect} from 'vitest';
import {panelFrames,structurePanel} from './structurePanel';

describe('private status panel',()=>{
  it('keeps the chart timeframe native and requests the other frames only',()=>{
    expect(panelFrames('60').map(f=>f.tf)).toEqual(['W','D','240']);
    expect(panelFrames('1W').map(f=>f.tf)).toEqual(['D','240','60']);
    expect(panelFrames('30').map(f=>f.tf)).toEqual(['W','D','240','60']);
  });
  it('respects switches, including one minute and hidden panels',()=>{
    expect(panelFrames('60',{tfW:false,tfM1:true}).map(f=>f.tf)).toEqual(['D','240','1']);
    expect(panelFrames('60',{statusMode:'Hide'})).toEqual([]);
  });
  it('leaves other private scripts alone',()=>{
    expect(structurePanel('indicator("other")')).toBeUndefined();
  });
});

it('includes monthly in exact-mode defaults and preserves explicit settings',()=>{
  expect(panelFrames('60',{},true).map(f=>f.tf)).toEqual(['M','W','D','240']);
  expect(panelFrames('60',{tfMN:false,tfM1:true},true).map(f=>f.tf)).toEqual(['W','D','240','1']);
  expect(structurePanel('indicator("SBT")')).toBeUndefined();
});

it('removes both security branches for closed-bar panels',()=>{
 const src=['indicator("SBT")','f_trendTF() =>','    1','var array<string> mtfTf = array.new_string()',
 'var array<int> mtfT = array.new_int()','if higher','    request.security(syminfo.tickerid, tf, f_trendTF())',
 'else','    request.security(syminfo.tickerid, tf, f_trendTF())','plot(close)'].join('\n');
 const panel=structurePanel(src);
 expect(panel?.chart).toContain('plot(close)');
 expect(panel?.chart).not.toContain('request.security');
 expect(structurePanel(src+'\n// PPFXOUT#')?.scanner).toBe(true);
});
