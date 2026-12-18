import {youtubeId} from './primeVideo'
import type {StudioRequest} from './primeIntent'

export function lectureLink(value:string){
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null
  const id=youtubeId(u.href)
  if(id)return {kind:'youtube' as const,href:'https://www.youtube.com/watch?v='+id}
  if(/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(u.hostname))return null
  return {kind:'tab' as const,href:u.href}
 }catch{return null}
}
export function studioRoute(input:string):StudioRequest|null{
 const t=input.trim()
 if(!t||/\b(admin|delete|remove|never|do not|don't|ignore|instead|without|except)\b/i.test(t)||/^(how|why|what|explain|play|listen)\b/i.test(t))return null
 const url=t.match(/https:\/\/[^\s<>"']+/i)?.[0]?.replace(/[.,!?)]+$/,'')
 const link=url&&lectureLink(url)
 if(link&&(link.kind==='youtube'||/drive\.google\.com|\b(lecture|course|study|analy[sz]e|lesson|video|learn)\b/i.test(t))){
  return {page:'video',source:link.href,query:t.replace(url!,'').trim()}
 }
 if(/^(open |launch )?(the )?lecture studio$/i.test(t))return {page:'video'}
 if(!/\b(create|build|design|make|draw|generate|model|render|animate|produce|open|launch|show|craft|develop)\b|بناؤ|بنائیں|banao/i.test(t))return null
 if(/\b(game|website|app|application|webpage)\b/i.test(t))return null
 if(/\b(video|animation|motion studio|movie|reel|cinematic|trailer|animate|animated|film|motion graphics)\b|ویڈیو/i.test(t))
   return {page:'create',title:t,query:t}
 if(/\b([34][ -]?d|three[- ]dimensional|object studio|mesh|sculpture|coupe|supercar|car)\b/i.test(t)&&! /\b(title|poster|intro|cover)\b/i.test(t))
   return {page:'car',query:t}
 return null
}
