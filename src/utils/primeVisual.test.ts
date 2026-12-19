import {it,expect,vi} from 'vitest'
import {diagram,prefix,wantsVisual,spokenLanguage,languagePrompt} from './primeVisual'
import {liveSession} from './liveSession'
it('shows diagrams in chat unless a dedicated editor was requested',()=>{
 expect(wantsVisual('Trading kisne ijad ki hai mujhe graphically form ke andar likhkar de.')).toBe(true)
 expect(wantsVisual('Show a visual representation of the last concept')).toBe(true)
 expect(wantsVisual('Draw an arrow in Freehand Canvas')).toBe(false)
 expect(wantsVisual('make a video about a pattern')).toBe(false)
 const d={title:'Example',steps:['first','second'],bars:[[10,13,9,12]]}
 expect(diagram(prefix+JSON.stringify(d))).toEqual(d)
 expect(diagram(JSON.stringify({...d,bars:[[10,8,9,12]]}))).toBeNull()
 expect(diagram('<script>')).toBeNull()
})
it('uses selected Urdu for voice and Roman Urdu answers',()=>{
 expect(spokenLanguage('yeh hai','ur-PK')).toBe('ur-PK')
 expect(languagePrompt('ur-PK')).toContain('ur-PK')
 expect(spokenLanguage('اردو','auto')).toBe('ur-PK')
})
it('drops late audio after interrupt and releases the next reply',async()=>{
 const s:any=liveSession
 const play=vi.spyOn(s,'play').mockImplementation(()=>{})
 const push=(serverContent:any)=>s.onMessage({data:JSON.stringify({serverContent})})
 const chunk={modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm',data:'AAAA'}}]}}
 try{
  await push(chunk)
  s.interrupt()
  await push(chunk)
  expect(play).toHaveBeenCalledTimes(1)
  await push({turnComplete:true})
  await push(chunk)
  expect(play).toHaveBeenCalledTimes(2)
 }finally{play.mockRestore();s.generating=false;s.skipping=false}
})

it('recovers a malformed diagram from a plain chat retry',async()=>{
 const api=await import('./agentCloud')
 const data={title:'Example',steps:['one','two'],bars:[]}
 const call=vi.spyOn(api,'agentApi').mockResolvedValueOnce({text:'invalid'}).mockResolvedValueOnce({text:JSON.stringify(data)})
 try{
  const {createDiagram}=await import('./primeVisual')
  expect(diagram(await createDiagram('show a diagram',''))).toEqual(data)
  expect(call).toHaveBeenCalledTimes(2)
  expect(call.mock.calls[0][1]).not.toHaveProperty('diagram')
 }finally{call.mockRestore()}
})
