import {describe,it,expect} from 'vitest'
import {instructions,position,original,modify} from './MotionLayout'
describe('Motion Studio layout',()=>{
  it('moves both layers independently and keeps the original for undo',()=>{
    const next=instructions(original,'object',false,false,false,'Move title up and object left 15%')
    expect(next.title.y).toBeCloseTo(-.1)
    expect(next.object.x).toBeCloseTo(-.15)
    expect(original.object.x).toBe(0)
  })
  it('centers a portrait caption and limits dragging',()=>{
    const next=instructions(original,'title',true,false,false,'center it')
    expect(position(next,'title',true,false).y).toBeCloseTo(.5)
    const edge=modify(next,'title',true,false,-3,2)
    expect(position(edge,'title',true,false).x).toBeCloseTo(.04)
    expect(position(edge,'title',true,false).y).toBeCloseTo(.96)
  })
  it('scales a film without adding an invisible caption',()=>{
    expect(instructions(original,'object',false,true,false,'bigger').object.scale).toBe(1.25)
    expect(()=>instructions(original,'object',false,true,false,'move title left')).toThrow()
  })
})
