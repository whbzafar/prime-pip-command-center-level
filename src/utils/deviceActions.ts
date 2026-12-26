const sites = {
  Google:['https://www.google.com/','search','q'],
  YouTube:['https://www.youtube.com/','results','search_query'],
  Maps:['https://www.google.com/maps/','search/?api=1','query'],
  Facebook:['https://www.facebook.com/','search/top/','q'],
  Instagram:['https://www.instagram.com/','explore/search/keyword/','q'],
  TikTok:['https://www.tiktok.com/','search','q'],
  Pinterest:['https://www.pinterest.com/','search/pins/','q'],
  GitHub:['https://github.com/','search','q'],
  Wikipedia:['https://en.wikipedia.org/','w/index.php','search'],
  LinkedIn:['https://www.linkedin.com/','search/results/all/','keywords'],
  X:['https://x.com/','search','q'],
  Reddit:['https://www.reddit.com/','search/','q'],
  Bing:['https://www.bing.com/','search','q'],
  TradingView:['https://www.tradingview.com/'],
  Gmail:['https://mail.google.com/'],
  'Google Drive':['https://drive.google.com/'],
  WhatsApp:['https://web.whatsapp.com/'],
  Canva:['https://www.canva.com/'],
  ChatGPT:['https://chatgpt.com/'],
  Amazon:['https://www.amazon.com/','s','k']
}
type Site=keyof typeof sites
export const supportedSites=Object.keys(sites) as Site[]
const aliases:Record<string,Site>={fb:'Facebook',yt:'YouTube',insta:'Instagram',twitter:'X',googlemaps:'Maps',drive:'Google Drive',whatsappweb:'WhatsApp','فیس بک':'Facebook','یوٹیوب':'YouTube','گوگل':'Google','फेसबुक':'Facebook','यूट्यूब':'YouTube','गूगल':'Google'}
function identify(name:string){
  const key=name.trim().toLowerCase().replace(/^www\./,'').replace(/\.com$/,'')
  return Object.hasOwn(aliases,key)?aliases[key]:supportedSites.find(s=>s.toLowerCase().replaceAll(' ','')===key.replaceAll(' ',''))
}
export type DeviceAction =
  | {kind:'connect'}
  | {kind:'address';url:string}
  | {kind:'pc'|'share'|'audio'; text:string}
  | {kind:'web'; site:Site; text:string; follow?:boolean}

export function parseDevice(input:string):DeviceAction|null {
  const t=input.trim().replace(/^(?:(?:hey prime|prime|please|plz|can you|could you|kindly)[, ]+)+/i,'').replace(/[.!?۔]+$/,'').trim()
  if(!t || t.length>500)return null
  const app=t.replace(/[।۔]+$/,'').replace(/\s+/g,' ').replace(/^(?:open|launch|start|run)\s+/i,'').replace(/\s+(?:open (?:karo|karen|karein)|kholo|khol do|ओपन कर(?:ें|ो)|खोलें|खोलो|اوپن کریں|کھولو|کھولیں)$/i,'')
  if(app!==t&&/^(?:(?:google )?chrome|गूगल क्रोम|گوگل کروم|notepad|calculator|paint)$/i.test(app)){
    return {kind:'pc',text:'Open '+(/chrome|क्रोम|کروم/i.test(app)?'Google Chrome':app.toLowerCase())}
  }
  const link=t.match(/^(?:(?:open|visit|go to|show me|launch) )?((?:https:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#][^\s]*)?)$/i)
  if(link&&!identify(link[1])){
    try{
      const url=new URL(/^https:/i.test(link[1])?link[1]:'https://'+link[1])
      const host=url.hostname.replace(/^www\./,'')
      const brand=identify(host.split('.')[0])
      if(brand&&host.split('.').length>2&&!new URL(sites[brand][0]).hostname.endsWith(host))return null
      if(!/\.(?:local|internal|localhost|home|lan)$/i.test(url.hostname)&&!url.username&&!url.password)return {kind:'address',url:url.href}
    }catch{return null}
  }
  if(/^(connect|control|use) (my )?(device|computer|pc|laptop)$/i.test(t))return {kind:'connect'}
  if(/^(?:use (?:my )?(?:computer|pc|laptop) to |open (?:notepad|calculator|file explorer|excel|powerpoint|word|chrome|paint|vs code|app|application)\b)/i.test(t))return {kind:'pc',text:t}
  if(/^(?:open (?:my |the )?file |scroll (?:up|down)$|next tab$|previous tab$|type ["“]|on my (?:pc|computer) )/i.test(t))return {kind:'pc',text:t}
  const share=t.match(/^share text (.+)$/i)
  if(share)return {kind:'share',text:share[1]}
  const audio=!/ on youtube$/i.test(t)&&t.match(/^play (?:my |local )?(?:song|track|audio|recording|file) (.+)$/i)
  if(audio)return {kind:'audio',text:audio[1]}
  const clean=t.replace(/^(?:open|launch|go to|visit|take me to|show me) (?:the )?/i,'').replace(/ (?:kholo|khol do|open karo|کھولو|کھولیں|खोलो|please)$/i,'')
  const site=identify(clean)
  if(site&&clean!==t)return {kind:'web',site,text:''}
  const parts=clean.match(/^(.{1,28}?) (?:par|pe|پر) (.+) (?:search karo|search karen|سرچ کرو|chalao)$/i)
    || clean.match(/^search (.{1,28}?) for (.+)$/i)
    || clean.match(/^(.{1,28}?),? (?:and |then |and then )?(?:search|find|play) (?:for )?(.+)$/i)
  if(parts){
    const target=identify(parts[1])
    if(target&&sites[target][1])return {kind:'web',site:target,text:parts[2]}
  }
  const suffix=clean.match(/^(?:search(?: for)?|find|play|look up) (.+) (?:on|in|using) (.{1,28})$/i)
  if(suffix){
    const target=identify(suffix[2])
    if(target&&sites[target][1])return {kind:'web',site:target,text:suffix[1]}
  }
  if(/^search (?:my|our|the|your) /i.test(t))return null
  if(/^search (?:for )?(?:my |our |your |the )?(?:files?|documents?|email|inbox|history|chats?|passwords?|account|journal|trades?)\b/i.test(t))return null
  const query=t.match(/^(?:search for|google search|look up|search) (.+)$/i)
  return query?{kind:'web',site:'Google',text:query[1],follow:!/^google/i.test(t)}:null
}
export function destination(a:Extract<DeviceAction,{kind:'web'}>){
  const [home,path,key]=sites[a.site]
  const url=new URL(a.text&&path?home+path:home)
  if(a.text&&key)url.searchParams.set(key,a.text)
  return url.href
}
export function requestDevice(input:string,source:'typed'|'review'|'desktop'|'speech'='review'){
  const detail={input,source,status:'Device controls are unavailable in this session.'}
  window.dispatchEvent(new CustomEvent('prime-device-request',{detail}))
  return detail.status
}
