import {attachEditor,editPreview,editorContext,editRequest} from './liveEditBridge'
import {expect,it} from 'vitest'
import {replayDiagram,describeInk,geometry,type Mark} from './lessonInk'
import {parseLessons} from './courseMap'
import {changedFrame} from './lessonWatch'

const green:Mark={tool:'green',points:[[150,500],[150,200]]}
const red:Mark={tool:'red',points:[[300,200],[300,500]]}
it('distinguishes rising and falling bodies independently of drag direction',()=>{
  const description=describeInk([green,red])
  expect(description).toContain('green x=150 O/H/L/C y=500/170/530/200')
  expect(description).toContain('red x=300 O/H/L/C y=200/170/530/500')
  expect(geometry(green).d).toContain('M150,170 V530')
})
it('restores only validated marks from course exports',()=>{
  const lesson={source:'Screen',notes:'test',approved:false,diagram:[green,red]}
  expect(parseLessons(JSON.parse(JSON.stringify([lesson])))).toEqual([lesson])
  expect(()=>parseLessons([{...lesson,diagram:[{tool:'red',points:[[0,1],['x',1]]}]}])).toThrow()
})
it('detects a small local change in an otherwise identical 192 by 108 frame',()=>{
  const old=new Uint8ClampedArray(192*108*4)
  expect(changedFrame(old,old.slice().fill(255,0,96))).toBe(true)
  expect(changedFrame(old,old.slice())).toBe(false)
})

it('replays exact paths in order without injecting extra imported properties',()=>{
  const html=replayDiagram([green,red,Object.assign({tool:'pencil' as const,points:green.points},{extra:"'><script>"})])
  expect(html).toContain(geometry(green).d)
  expect(html).toContain('M150,500 L150,200')
  expect(html.indexOf('Green candle 1')).toBeLessThan(html.indexOf('Red candle 2'))
  expect(html).not.toContain('<script>')
  expect(()=>replayDiagram([{tool:'green',points:[[1,2],[3,NaN]]}])).toThrow()
})

it('requires an active editor and propagates rejection instead of completion',async()=>{
  expect(editRequest('Please move it here')).toBe(true)
  expect(editRequest('Explain the movement')).toBe(false)
  const detach=attachEditor({read:()=>'selection',apply:async()=>{throw Error('No change')}})
  expect(editorContext()).toBe('selection')
  await expect(editPreview('move it here')).rejects.toThrow('No change')
  detach()
  await expect(editPreview('move it here')).rejects.toThrow('Open Live edit')
})
