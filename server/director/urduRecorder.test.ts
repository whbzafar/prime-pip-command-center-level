import {it,expect,vi} from 'vitest'
import {urduCut,deliverySummary} from '../../src/utils/urduDirector'
import {confirmedOffset,ytUpload,ttPost} from '../channels'
import {registerPublishRoutes} from '../publish'
import * as store from '../durableStore'
import {getTopics} from '../../src/utils/topicContent'
it('plans short Urdu narration for selectable categories',()=>{
 const topics=getTopics()
 expect(topics.length).toBeGreaterThan(5)
 for(const t of topics){
  const cut=urduCut(t)
  expect(cut.scenes.length).toBeGreaterThan(0)
  expect(cut.scenes.length).toBeLessThanOrEqual(3)
  for(const line of [cut.hook,...cut.scenes.map(x=>x.say),cut.cta])expect(line).toMatch(/[\u0600-\u06ff]/)
 }
})
it('does not count private or incomplete uploads as successful publication',()=>{
 expect(deliverySummary({youtube:{ok:true,error:'private'},instagram:{ok:true}}).ok).toBe(false)
 expect(deliverySummary({tiktok:{ok:true,error:'Inbox'}}).text).toContain('Inbox')
 expect(deliverySummary({}).ok).toBe(false)
 expect(deliverySummary({facebook:{ok:true}}).ok).toBe(true)
})
it('uses acknowledged bytes when YouTube accepts a partial chunk',()=>{
 expect(confirmedOffset(null,100)).toBe(0)
 expect(confirmedOffset('bytes=0-42',100)).toBe(43)
 expect(()=>confirmedOffset('bytes=0-200',100)).toThrow()
})
it('requires administrator checks for recording, staging, publishing and job results',()=>{
 const guard=vi.fn()
 const routes:any[]=[]
 const route=(...args:any[])=>routes.push(args)
 registerPublishRoutes({get:route,put:route,post:route,delete:route} as any,guard)
 const protectedRoutes=routes.filter(([url])=>/student\/social|admin\/social\/(stage|finish|meta)/.test(url))
 expect(protectedRoutes.length).toBeGreaterThan(7)
 for(const [url,first] of protectedRoutes)expect(first,url).toBe(guard)
})

it('resumes from YouTube acknowledgement and delivers TikTok to inbox without public posting',async()=>{
 const read=vi.spyOn(store,'privateListGet').mockResolvedValue([{ytRefresh:'test',ytClientId:'test',ytClientSecret:'test',ttAccess:'test',ttExp:Date.now()+3600000}] as any)
 const mock=vi.fn()
  .mockResolvedValueOnce(Response.json({access_token:'test',expires_in:1}))
  .mockResolvedValueOnce(new Response(null,{headers:{location:'https://example.invalid/upload'}}))
  .mockResolvedValueOnce(new Response(null,{status:308,headers:{range:'bytes=0-2'}}))
  .mockResolvedValueOnce(Response.json({id:'demo',status:{privacyStatus:'private'}}))
  .mockResolvedValueOnce(Response.json({data:{upload_url:'https://example.invalid/upload',publish_id:'pending'}}))
  .mockResolvedValueOnce(new Response(null,{status:201}))
  .mockResolvedValueOnce(Response.json({data:{status:'SEND_TO_USER_INBOX'}}))
 vi.stubGlobal('fetch',mock)
 try{
  expect((await ytUpload('package.json',8,{title:'demo',description:'test'})).privacy).toBe('private')
  expect(mock.mock.calls[3][1].headers['Content-Range']).toBe('bytes 3-7/8')
  expect((await ttPost('package.json',8,{title:'demo'})).privacy).toBe('DRAFT')
  expect(mock.mock.calls[4][0]).toMatch(/inbox\/video\/init/)
 }finally{vi.unstubAllGlobals();read.mockRestore()}
},15000)
