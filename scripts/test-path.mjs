import {readFileSync,writeFileSync,unlinkSync,readdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const dist='node_modules/@luxalgo/vela/dist/'
const file=readdirSync(dist).find(x=>x.startsWith('chunk-')&&x.endsWith('.js')&&readFileSync(dist+x,'utf8').includes('var DrawingInteraction = class'))
const temp=dist+'prime-test-'+process.pid+'.mjs'
try{
writeFileSync(temp,readFileSync(dist+file,'utf8')+'\nexport { DrawingInteraction as PrimeInteraction };')
const {PrimeInteraction}=await import(pathToFileURL(temp))
const events=[]
const draw=new PrimeInteraction({projector:()=>({paneIdAtY:()=> 'price',pxToPoint:(x,y)=>({time:x,price:y}),xOf:x=>x,yOf:y=>y}),activeTool:()=> 'path',toolDefaults:()=>({}),drawings:()=>[],changed(){},emit(e){if(e.kind==='create')e.savedId='saved';events.push(structuredClone(e))}})
const click=(x,y)=>{draw.down(x,y);draw.up(x,y)}
click(1,5);click(3,15)
assert.equal(events[0].kind,'create')
assert.equal(events[0].doc.anchors.length,2)
click(15,30)
assert.equal(events[1].kind,'edit')
assert.equal(events[1].doc.id,'saved')
assert.equal(events[1].doc.anchors.length,3)
draw.finishPlacing(false)
assert.equal(events.filter(e=>e.kind==='create').length,1)
draw.down(5,1);draw.up(10,50)
assert.equal(events.filter(e=>e.kind==='create').length,2)
console.log('Path click, extend, finish, drag passed')
}finally{unlinkSync(temp)}