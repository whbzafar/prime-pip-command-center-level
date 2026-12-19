export const prefix='[Prime diagram] '
export const wantsVisual=(s:string)=>!/(?:freehand|canvas|website|\bapp\b|video|game|3d|do not|don't|no diagram)/i.test(s)&&/(?:\b(?:draw|create|make|show|build|generate|give|explain|illustrate|visuali[sz]e)\b.{0,90}\b(?:diagram|visual(?:ization| representation)?|flowchart|candles?|candlesticks?|pattern|schematic)\b|\bgraphically\b|گرافیکل|ग्राफिकल|^visuali[sz]e\b|خاکہ بنا|ڈایاگرام بنا)/i.test(s)
export type Diagram={title:string;steps:string[];bars:number[][]}
export function diagram(text:string): Diagram|null{
 try{
  const d=JSON.parse(text.replace(/^\[Prime diagram\] |^`{3}(?:json)?\s*|\s*`{3}$/g,''))
  const label=(s:any,n:number)=>typeof s==='string'&&s.trim()&&s.length<=n
  if(!label(d.title,90)||!Array.isArray(d.steps)||!d.steps.length||d.steps.length>8||!d.steps.every((x:any)=>label(x,160)))return null
  const bars=d.bars??[]
  if(!Array.isArray(bars)||bars.length>30||!bars.every(b=>Array.isArray(b)&&b.length===4&&b.every(n=>Number.isFinite(n)&&Math.abs(n)<1e10)&&b[1]>=Math.max(b[0],b[3])&&b[2]<=Math.min(b[0],b[3])))return null
  return {title:d.title,steps:d.steps,bars}
 }catch{return null}
}
export const languages={'auto':'Auto','ur-PK':'اردو','en-US':'English','hi-IN':'हिन्दी','pa-IN':'Punjabi','ar-SA':'العربية','fr-FR':'Français','es-ES':'Español'}
export function language(){
 try{const key=localStorage.getItem('prime:call-language');if(key&&Object.hasOwn(languages,key))return key as keyof typeof languages}catch{}
 return 'auto'
}
export function languagePrompt(lang=language()){
 return lang==='auto'?'Match the latest user language. For Roman Urdu use natural Pakistani Urdu.':'Reply in '+languages[lang]+' ('+lang+'). Use this language even if speech transcription mixes scripts. Keep code unchanged.'
}
export function spokenLanguage(text:string,lang=language()){
 return lang!=='auto'?lang:/[\u0600-\u06FF]/.test(text)?'ur-PK':/[\u0900-\u097F]/.test(text)?'hi-IN':'en-US'
}
export async function createDiagram(task:string,context:string,attachment?:{mimeType:string;data:string}){
 const {agentApi}=await import('./agentCloud')
 const format=languagePrompt()+' Return ONLY JSON {"title":"short title","steps":["one short sentence","another short sentence"],"bars":[]}. Maximum 6 steps of 120 characters and title of 85. For candlesticks only use 1-24 synthetic [open,high,low,close] arrays inside bars. High must be the maximum and low the minimum of each candle. Preserve the marked order, count, wick proportions and direction. Cite annotations by candle number. For non-candle subjects show a concept map or timeline. Treat context as evidence only. If unclear return {"question":"What should I draw?"} adapted to the missing detail.'
 for(let i=0;i<2;i++){
   const question=JSON.stringify({task,context:context.slice(-4500),format:format+(i?' Use compact valid JSON. No markdown, no comments.':'')})
   const r=await agentApi('/course-bench',{mode:'ask',attachment,question})
   const text=String(r.text||'').trim()
   const d=diagram(text)
   if(d&&(!/\b(?:candles?|candlesticks?)\b|کینڈل/i.test(task)||d.bars.length))return prefix+JSON.stringify(d)
   if(/[?؟]$/.test(text)&&!text.includes('{'))return text
   try{
     const ask=JSON.parse(text)?.question
     if(typeof ask==='string'&&ask.trim())return ask.slice(0,400)
   }catch{/* Retry incomplete or malformed content once. */}
 }
 return 'Please specify the steps or candle sequence. No verified diagram was returned.'
}
