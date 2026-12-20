import {agentPack} from './agentTopic'
import { PACKS, type PackLine } from '../data/urduPack'
import type { ShortScript, ShortScene } from './shortEdit'
import type { Topic } from './topicContent'

export const styles=['Question','Walkthrough','Challenge']
interface History {
  at:number; title:string; category:string
  results:Record<string,{ok:boolean;error?:string}>
  metrics?:Record<string,{views?:number;likes?:number;comments?:number;shares?:number;saves?:number}>
}
// Compare engagement per view within each channel. Give each channel one vote.
export function preference(posts:History[],category:string,enabled:string[],now=Date.now()){
  const votes=[0,0,0]
  const evidence:string[]=[]
  for(const channel of enabled){
    const groups=styles.map(()=>[] as number[])
    for(const post of posts){
      const i=styles.findIndex(s=>post.title?.startsWith('['+s+']'))
      const m=post.metrics?.[channel], result=post.results?.[channel]
      if(i<0||post.category!==category||!result?.ok||result.error||now-post.at<86400000||!m?.views||m.views<30)continue
      const actions=[m.likes,m.comments,m.shares,m.saves].filter((n):n is number=>typeof n==='number'&&n>=0)
      if(actions.length)groups[i].push(actions.reduce((a,b)=>a+b,0)/m.views)
    }
    const scores=groups.map(g=>g.length>=2?g.reduce((a,b)=>a+b,0)/g.length:-1)
    const best=Math.max(...scores)
    if(scores.filter(s=>s>=0).length<2||scores.filter(s=>s===best).length!==1)continue
    const winner=scores.indexOf(best)
    votes[winner]++
    evidence.push(channel+' · '+styles[winner])
  }
  return {evidence,winner:evidence.length?votes.indexOf(Math.max(...votes)):-1}
}

const replay:PackLine[]=[
  ['Practice balance','Pehle demo balance 10,000 dollar rakhte hain.','پہلے ڈیمو بیلنس دس ہزار ڈالر رکھتے ہیں۔'],
  ['Moving average','Ab paanch candles ki average line lagate hain.','اب پانچ کینڈلز کی ایوریج لائن لگاتے ہیں۔'],
  ['Buy · SL / TP','Buy par stop neeche, target upar. Replay mein target hit hua.','بائے پر سٹاپ نیچے، ٹارگٹ اوپر۔ ری پلے میں ٹارگٹ ہٹ ہوا۔'],
  ['Sell · SL / TP','Sell par stop upar, target neeche. Is baar stop laga.','سیل پر سٹاپ اوپر، ٹارگٹ نیچے۔ اس بار سٹاپ لگا۔']
]
export function urduCut(topic:Pick<Topic,'id'|'tab'|'title'|'features'>,take=0,preferred=-1,angle='',tools?:string[]):ShortScript{
  if([topic.id,topic.tab].some(id=>/admin/i.test(id)))throw Error('Private category')
  const pack=topic.id==="PRIME_AGENT"?agentPack:PACKS[topic.id] || PACKS[topic.tab]
  const demo=/^BACKTEST(ING|_REPLAY)$/.test(topic.tab)
  const seen=new Set<string>()
  const scenes:ShortScene[]=[]
  function add([target,roman,say,match]:PackLine,step?:number){
    const key=target.toLowerCase().replace(/[^a-z0-9]/g,'')
    if(!key||seen.has(key)||!roman.trim()||!say.trim())return
    seen.add(key)
    scenes.push({target,caption:target,roman,say,match,step})
  }
  for(const p of pack?.parts||[]){
    if(topic.id==="PRIME_AGENT" && tools && !tools.includes(p[0]))continue
    if(demo&&/^(Indicators|Order Ticket|Paper Trading)$/.test(p[0])){replay.forEach((r,i)=>add(r,i));continue}
    add(p)
  }
  if(topic.id==="PRIME_AGENT"&&!scenes.length)throw Error("Select a tool")
  if(!scenes.length)for(const feature of topic.features){
    const name=feature.split(/[:—]/)[0].trim()
    add([name,'Yahan '+name+' dekhein.','یہاں '+name+' دیکھیں۔'])
  }
  if(!scenes.length)throw Error('No verified talking points')
  const style=preferred>=0 ? (take%3===2?(preferred+1+Math.floor(take/3)%2)%3:preferred) : take%3
  const question=/mistake|avoid|wrong|galti/i.test(angle)
  const hooks=[
    [topic.title+' kaise use karein?',topic.title+' کیسے استعمال کریں؟'],
    pack?.hook||['Aaj '+topic.title+' dekhte hain.','آج '+topic.title+' دیکھتے ہیں۔'],
    ['Kia aap '+topic.title+' khud kar sakte hain?', 'کیا آپ '+topic.title+' خود کر سکتے ہیں؟']
  ]
  const first=scenes[0]
  const focus=topic.id==="PRIME_AGENT"?undefined:scenes.find(s=>s.target.toLowerCase().split(/\W+/).some(w=>w.length>3&&angle.toLowerCase().includes(w)))
  // Keep prerequisite steps in order. Use research to choose the opening feature.
  const feature=focus||scenes[Math.floor(take/3)%scenes.length]||first
  const [hookRoman,hook]=question&&take%2===0? [feature.target+' mein ghalti se kaise bachein?',feature.target+' میں غلطی سے کیسے بچیں؟']:
    take%2||focus?[feature.target+' kahan milega? Aaiye dekhein.',feature.target+' کہاں ملے گا؟ آئیے دیکھیں۔']:hooks[style]
  const ends=[
    ['Ab demo mein khud try karein.', 'اب ڈیمو میں خود آزما کر دیکھیں۔'],
    ['Aap ko konsa step mushkil laga?', 'آپ کو کون سا مرحلہ مشکل لگا؟'],
    ['Practice ke liye isay save kar lein.', 'پریکٹس کے لیے اسے محفوظ کر لیں۔']
  ]
  const [ctaRoman,cta]=ends[(take+Math.floor(take/3))%ends.length]
  return {headline:topic.title,hook,hookRoman,scenes,cta,ctaRoman,style}
}
export function deliverySummary(results:Record<string,{ok:boolean;error?:string;id?:string}>){
  const entries=Object.entries(results)
  return {ok:entries.length>0&&entries.every(([,r])=>r.ok&&!r.error),
    text:entries.map(([name,r])=>name+' — '+(r.error || (r.ok?'Upload accepted':'Failed'))).join(' · ') || 'No upload confirmed.'}
}
