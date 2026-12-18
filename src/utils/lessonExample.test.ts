import {it,expect} from 'vitest'
import {lessonExamples,colourPattern} from './lessonExample'
import {checkDraft,type Lesson} from './courseMap'
import {courseInput,courseOutput} from '../../server/agent/courseBench'

const lesson:Lesson={approved:true,source:'Screen',notes:'Green then red on candle close',diagram:[
 {tool:'red',points:[[300,100],[300,300]]},
 {tool:'pencil',points:[[100,120],[300,220]]},
 {tool:'green',points:[[100,400],[100,150]]}
]}
it('maps left to right without treating pencil annotations as candles',()=>{
 const code=colourPattern(lesson,0)
 expect(checkDraft(code,['L1'],true)).toContain('close[1] > open[1] and close[0] < open[0]')
 expect(lessonExamples(code,['L1'])[0].bars).toEqual([[600,880,570,850],[900,930,670,700]])
 const input=courseInput({mode:'pine',question:'make indicator',lessons:[lesson],illustrate:true})
 expect(courseOutput(input,code)).toEqual({text:code})
 expect(()=>courseOutput(input,code.replace('880','5'))).toThrow(/Invalid candle/)
})
it('rejects impossible prices, unapproved IDs and unsupported drawings',()=>{
 const code=colourPattern(lesson,0)
 expect(lessonExamples(code,['L2'])).toHaveLength(0)
 expect(lessonExamples(code.replace('880','1e999'),['L1'])).toHaveLength(0)
 expect(()=>colourPattern({...lesson,approved:false},0)).toThrow()
 expect(()=>colourPattern({...lesson,diagram:[]},0)).toThrow()
})

it('requires a closed bar even when the teacher specifies a candle colour',()=>{
 const input=courseInput({mode:'pine',illustrate:true,question:'overlay',lessons:[{...lesson,notes:'Mark a confirmed red candle after a green candle.'}]})
 const code=colourPattern(lesson,0)
 expect(courseOutput(input,code)).toEqual({text:code})
 expect(()=>courseOutput(input,code.replace('barstate.isconfirmed and ',''))).toThrow(/Missing close confirmation/)
})
