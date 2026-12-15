import {it,expect} from 'vitest'
import {visualPatch,region} from './visualPatch'
import {creatorIntent} from './creatorIntent'
import {courseInput} from '../../server/agent/courseBench'
it('uses a normalized crop in either direction',()=>{
 expect(region({x:.75,y:.5},{x:.25,y:.25})).toEqual({x:.25,y:.25,w:.5,h:.25})
})
it('permits bounded styles only',()=>{
 expect(visualPatch(JSON.stringify({'font-size':'28px',color:'#b200ce',background:'url(example)',position:'fixed',padding:'999px'}))).toEqual({'font-size':'28px',color:'#b200ce'})
 expect(()=>visualPatch('{"color":"red!important"}')).toThrow()
})
it('accepts reference crops and direct Google intent',()=>{
 expect(courseInput({mode:'style',question:'Match this',image:'data:image/jpeg;base64,/9j/'}).mode).toBe('style')
 expect(creatorIntent('Open Google')).toEqual({kind:'workspace',request:{page:'launch',query:'Google'}})
 expect(creatorIntent('Do not open Google')).toBeNull()
})
