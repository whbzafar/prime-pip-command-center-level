import {it,expect} from 'vitest'
import {prepareTools,samplePinch} from '../../src/utils/agentReel'
import {agentTopic,demoOrder} from '../../src/utils/agentTopic'
import {cards} from '../../src/components/agent/PrimeCatalog'
import {urduCut} from '../../src/utils/urduDirector'
import {getTopics} from '../../src/utils/topicContent'
import {editions,channels} from '../../src/utils/reelEditions'

it('covers every public tool exactly once, in storyboard order',()=>{
 const cut=urduCut(agentTopic,4,2,'test music')
 expect([...demoOrder].sort()).toEqual(cards.map(c=>c[0]).sort())
 expect(cut.scenes.map(s=>s.target)).toEqual(agentTopic.features.map(s=>s.split(' · ')[0]))
 expect(new Set(cut.scenes.map(s=>s.target)).size).toBe(cards.length)
})
it('builds an edited project, sound and assembly and evaluates sample gestures',async()=>{
 const result=prepareTools(0)
 expect(result.parts.length).toBeGreaterThan(10)
 expect(result.project.html).toContain('Orbit Academy')
 expect(result.project.html).toContain('#69ebc4')
 expect(result.category.id).toBe('BACKTESTING')
 expect(result.wav.size).toBeGreaterThan(44000)
 expect(result.video.kind).toBe('youtube')
 expect(result.url).toBe('https://primepipfx.site/')
 expect(samplePinch(0).held).toBe(false)
 expect(samplePinch(.5).held).toBe(true)
 expect(samplePinch(1).held).toBe(false)
})
it('prepares distinct Roman copy without the admin panel',()=>{
 for(const topic of [...getTopics(),agentTopic]){
  expect(topic.id).not.toMatch(/admin/i)
  const pack=editions(topic,urduCut(topic),[])
  expect(new Set(channels.map(id=>pack[id].description)).size).toBe(5)
  for(const id of channels){
   expect(pack[id].title.length).toBeLessThanOrEqual(100)
   expect(pack[id].description).not.toMatch(/[\u0600-\u06ff]/)
  }
  expect(pack.pinterest.description.length).toBeLessThanOrEqual(500)
 }
})

it("keeps a custom selection in production order",()=>{
 const names=["Music player","Projects"]
 expect(urduCut(agentTopic,0,-1,"",names).scenes.map(x=>x.target)).toEqual(["Projects","Music player"])
 expect(()=>urduCut(agentTopic,0,-1,"",[])).toThrow()
})
