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
