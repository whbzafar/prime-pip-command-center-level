import {it,expect} from 'vitest';
import {gridCell,videoRect,tapPoint,focusGesture} from './liveFocus';

it('ignores portrait letterboxing and preserves tap position across orientations',()=>{
  const portrait=videoRect(320,160,.5);
  expect(tapPoint(110,40,portrait)).toBeNull();
  expect(tapPoint(160,80,portrait)).toEqual({x:.5,y:.5});
  const landscape=videoRect(160,320,2);
  expect(tapPoint(80,100,landscape)).toBeNull();
  expect(tapPoint(160,200,landscape)).toEqual({x:1,y:1});
  expect(gridCell({x:1,y:1})).toBe('H6');
  expect(gridCell({x:0,y:0})).toBe('A1');
});
const hand=(open:boolean,x=.5)=>{
  const pts=Array.from({length:21},()=>({x,y:.5}));
  pts[17].x=x+.2;pts[4].x=x+(open ? .23 : .025);
  return pts;
};
it('requires an open hand and a steady pinch, and fires once until released',()=>{
  const detect=focusGesture();
  expect(detect(hand(false),1,0)?.pin).toBe(false);
  detect(hand(true),1,10);detect(hand(false),1,100);
  expect(detect(hand(false),1,419)?.pin).toBe(false);
  expect(detect(hand(false),1,420)?.pin).toBe(true);
  expect(detect(hand(false),1,800)?.pin).toBe(false);
  detect(hand(true),1,900);detect(hand(false),1,950);
  expect(detect(hand(false,.7),1,1300)?.pin).toBe(false);
  expect(detect(hand(false,.7),1,1640)?.pin).toBe(true);
});
it('rejects noisy or lost hands',()=>{
  const detect=focusGesture();
  detect(hand(true),1,0);detect(hand(false),1,100);
  expect(detect([],1,500)).toBeNull();
  expect(detect(hand(false),1,900)?.pin).toBe(false);
  expect(detect(hand(false,NaN),1,1000)).toBeNull();
});
