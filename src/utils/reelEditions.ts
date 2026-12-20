import type {Topic} from './topicContent'
import type {ShortScript} from './shortEdit'
import {noFree} from './noFree'
import {preference} from './urduDirector'

export const channels=['facebook','instagram','youtube','pinterest','tiktok'] as const
export type Channel=typeof channels[number]
type Copy={title:string;description:string;tags:string[]}
export type Editions=Record<Channel,Copy>
export function editions(t:Topic,s:ShortScript,posts:Parameters<typeof preference>[0]):Editions{
  const title=noFree(t.title)
  const hook=noFree(s.hookRoman||title)
  const steps=s.scenes.map(scene=>noFree(scene.caption))
  const points=s.scenes.map(scene=>noFree(scene.roman||scene.caption))
  const url='https://primepipfx.site'
  const topicTag=title.replace(/[^a-z0-9]/gi,'')
  const tags=[...new Set([topicTag,'PrimePipFX','RomanUrdu',...t.tags.slice(0,2)])].filter(Boolean)
  const hash=tags.map(tag=>'#'+tag).join(' ')
  const note=t.id==='PRIME_AGENT'?'Sample project · PrimePipFX':'Sirf taleem ke liye. Trading mein nuksan ho sakta hai.'
  const opening=(channel:Channel)=>{
    const winner=preference(posts,t.id,[channel]).winner
    if(winner===1)return title+' · '+steps[0]+' se '+steps.at(-1)+' tak'
    if(winner===2)return 'Kia aap '+steps[0]+' khud kar sakte hain?'
    return winner===0?title+' kaise use karein?':hook
  }
  const youtube=opening('youtube')
  const bullets=points.map((p,i)=>(i+1)+'. '+p).join('\n')
  const list=steps.join('  →  ')
  return {
    youtube:{title:((youtube.toLowerCase().startsWith(title.toLowerCase())?youtube:title+' | '+youtube)+' #Shorts').slice(0,98),description:[bullets,url,note,hash].join('\n\n'),tags},
    facebook:{title:title+' · Urdu demo',description:[opening('facebook'),bullets,'Aap kis step ki tafseel chahte hain?',url,note,'#PrimePipFX #'+topicTag].join('\n\n'),tags},
    instagram:{title,description:[opening('instagram'),list,'Agli practice ke liye save karein. Link bio mein hai.',note,hash].join('\n\n'),tags},
    pinterest:{title:(title+' | Step-by-step Urdu guide').slice(0,100),description:[opening('pinterest'),list.slice(0,340),'Is guide ko apne learning board par save karein.',note].join('\n'),tags},
    tiktok:{title,description:[opening('tiktok'),steps[0]+(steps.length>1?' ya '+steps.at(-1):' ka demo kaisa laga')+'? Comment mein batayein.',note,hash].join('\n'),tags}
  }
}