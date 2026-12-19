import { PACKS } from '../data/urduPack'
import type { ShortScript } from './shortEdit'
import type { Topic } from './topicContent'

export function urduCut(topic: Pick<Topic,'id'|'tab'|'title'|'features'>): ShortScript {
  const pack=PACKS[topic.id] || PACKS[topic.tab]
  const lines=pack?.parts.filter(p=>/[\u0600-\u06ff]/.test(p[2])) || []
  const scenes=lines.slice(0,3).map(([caption,,say])=>({say,target:caption,caption}))
  if (!scenes.length) {
    const points=topic.features.filter(x=>x.trim()).slice(0,3)
    const cues=['سب سے پہلے یہ حصہ دیکھیں','اب اس کے ساتھ یہ معلومات بھی دیکھیں','آخر میں اس نکتے کو نوٹ کریں']
    points.forEach((target,i)=>scenes.push({target,caption:target,say:cues[i]+'۔ '+target+'۔'}))
  }
  if (!scenes.length) throw Error('This category has no verified talking points. Choose another category.')
  return {
    headline:topic.title,
    hook:pack?.hook[1] || 'آج ہم دیکھیں گے کہ '+topic.title+' کو کیسے استعمال کیا جائے۔',
    scenes,
    cta:'اب ڈیمو میں خود آزما کر دیکھیں۔ یہ صرف تعلیمی مثال ہے، سرمایہ کاری کا مشورہ نہیں۔'
  }
}
export function deliverySummary(results:Record<string,{ok:boolean;error?:string;id?:string}>){
  const entries=Object.entries(results)
  return {ok:entries.length>0&&entries.every(([,r])=>r.ok&&!r.error),
    text:entries.map(([name,r])=>name+' — '+(r.error || (r.ok?'Upload accepted':'Failed'))).join(' · ') || 'No upload confirmed.'}
}
