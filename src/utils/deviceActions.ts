export type DeviceAction =
  | {kind:'connect'}
  | {kind:'pc'|'share'; text:string}
  | {kind:'web'; site:'Google'|'YouTube'|'Maps'; text:string}

export function parseDevice(input:string):DeviceAction|null {
  const t=input.trim().replace(/^(?:please|plz|can you|could you)\s+/i,'').replace(/[.!]+$/,'').trim()
  if(!t || t.length>500)return null
  if(/^(connect|control|use) (my )?(device|computer|pc|laptop)$/i.test(t))return {kind:'connect'}
  if(/^(?:use (?:my )?(?:computer|pc|laptop) to |open (?:notepad|calculator|file explorer)\b)/i.test(t))return {kind:'pc',text:t}
  const share=t.match(/^share text (.+)$/i)
  if(share)return {kind:'share',text:share[1]}
  const clean=t.replace(/^(open|launch|go to) /i,'').replace(/^(google|youtube|google maps) (kholo|کھولو|खोलो)$/i,'$1')
  const match=clean.match(/^(google maps|maps|google|youtube)(?: (?:and )?(?:search|find)(?: for)? (.+))?$/i)
    || clean.match(/^search (google maps|maps|google|youtube) for (.+)$/i)
    || clean.match(/^(google|youtube|maps) (?:par|pe) (.+) search (?:karo|karen)$/i)
  if(match && (match[2]||clean!==t))return {kind:'web',site:/maps/i.test(match[1])?'Maps':/youtube/i.test(match[1])?'YouTube':'Google',text:match[2]||''}
  const query=t.match(/^search for (.+)$/i)
  return query?{kind:'web',site:'Google',text:query[1]}:null
}
export function destination(a:Extract<DeviceAction,{kind:'web'}>){
  const [home,path,key]=a.site==='Maps'?['https://www.google.com/maps','/search/?api=1','query']:a.site==='YouTube'?['https://www.youtube.com','/results','search_query']:['https://www.google.com','/search','q']
  const url=new URL(home+(a.text?path:''))
  if(a.text)url.searchParams.set(key,a.text)
  return url.href
}
export function requestDevice(input:string,source:'typed'|'review'|'desktop'='review'){
  const detail={input,source,status:'Device controls are unavailable in this session.'}
  window.dispatchEvent(new CustomEvent('prime-device-request',{detail}))
  return detail.status
}
