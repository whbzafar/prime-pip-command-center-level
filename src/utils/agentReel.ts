import {telescope} from './assemble'
import {template,simpleEdit} from './projectTemplates'
import {checkFile} from './projectFiles'
import {lectureLink} from './studioRoute'
import {webTarget} from '../components/agent/projectFlowEngine'
import {pinch} from '../components/agent/gestureStage'
import {modelFilm} from '../components/agent/modelFilm'
import {soundtrack,tracks} from '../components/agent/primeAudio'
import {experiment,profiles} from '../../server/agent/core/discoveryLab'
import {titles} from '../components/agent/PrimeCatalog'
import {demoOrder} from './agentTopic'
import {getTopics} from './topicContent'

export function prepareTools(take:number){
  const parts=telescope(['blue telescope','brass telescope','red telescope'][take%3])
  const profile=profiles.filter(x=>x.field==='Education')[take%10]
  const plan=experiment('Learn the parts of a telescope',profile.id)
  const original=template('Website','A blue website called "Orbit"')
  const project=simpleEdit(original.html,original.title,'Change theme to mint and rename "Orbit Academy"')
  checkFile(project.html)
  const video=lectureLink('https://www.youtube.com/shorts/oGF5Z22W5ko')
  const url=webTarget('open primepipfx.site')
  const category=getTopics().find(t=>t.id==='BACKTESTING')
  if(!category||!url||!video||project.title===original.title||!parts.length)throw Error('Prime Agent demo check failed. No post sent.')
  return {parts,plan,project,original,video,url,category,wav:soundtrack(take%3,8),track:tracks[take%3]}
}

export function samplePinch(p:number){
  const points=Array.from({length:21},()=>({x:0,y:0}))
  points[17].x=1
  points[8].x=.85-.7*Math.sin(Math.PI*p)
  return {distance:points[8].x,held:pinch(points,1,false)}
}

export async function startDemo(take:number,labels:string[]){
  const order=labels.map(label=>demoOrder.find(k=>titles[k]===label))
  if(order.some(k=>!k))throw Error("Unknown tool in demo")
  const needsFilm=order.some(k=>k==="car"||k==="create")
  const data=prepareTools(take)
  const wave=new Int16Array(await data.wav.arrayBuffer(),44)
  const canvas=document.createElement('canvas')
  canvas.width=960;canvas.height=900
  const c=canvas.getContext('2d')!
  let film:ReturnType<typeof modelFilm>|undefined
  if(needsFilm)film=modelFilm(data.parts)
  function paint(i:number,p:number,elapsed:number){
    const key=order[i]??(needsFilm?undefined:order[i<0?0:order.length-1])
    const mint='#64f6d8'
    c.setTransform(1,0,0,1,0,0)
    c.textBaseline='top'
    const sky=c.createRadialGradient(510,390,40,510,390,620)
    sky.addColorStop(0,'#20395d');sky.addColorStop(1,'#061022')
    c.fillStyle=sky;c.fillRect(0,0,960,900)
    function label(text:string,y:number,size=46,color='#f0f7ff',x=55){
      c.fillStyle=color;c.font='bold '+size+'px Arial';c.fillText(text,x,y,900-x)
    }
    function panel(name:string,value:string,y:number){
      c.fillStyle='#07182ddb';c.fillRect(44,y,872,142)
      c.fillStyle=mint;c.fillRect(44,y,6,142)
      label(name,y+20,24,mint,78);label(value,y+64,40,'white',78)
    }
    label('PRIME AGENT    /    STUDIO DEMO',46,27,mint)
    if(key==='car'||key==='create'||!key){
      if(film)film.paint(c,960,900,key==='car'?.6+.72*p:key==='create'?.32+.36*p:p,{x:0,y:0,scale:1.15})
      else{
        label('Component view',135)
        data.parts.slice(0,8).forEach((part,n)=>{
          c.fillStyle=part.color;c.fillRect(60,240+n*64,(110+part.size[0]*120)*(1+p*.4),44)
          label(part.name,244+n*64,29,'white',420)
        })
      }
      label(data.parts.length+' parts   /   '+(film?'Telescope':'Assembly list'),800,40)
    }else if(key==='gesture'){
      const {held,distance}=samplePinch(p)
      label('Sample landmarks',155)
      c.fillStyle=held?mint:'#ffbc73'
      for(const x of [-1,1]){c.beginPath();c.arc(480+x*distance*345,450,42,0,2*Math.PI);c.fill()}
      panel('GESTURE DETECTOR',held?'Pinch detected':'Released',650)
    }else if(key==='music'){
      label(data.track,160,74)
      for(let n=0;n<104;n++){
        const height=Math.abs(wave[(Math.floor(elapsed*22050)+n*151)%wave.length])/19
        c.fillStyle=n/104<p?mint:'#7592bd';c.fillRect(64+n*8,490-height/2,5,height+4)
      }
      label('WAV   /   22,050 Hz',775,32,mint)
    }else{
      const project=p<.37?data.original:data.project
      const rows={
        projects:[['PROJECT',project.title],['CSS ACCENT',project.html.match(/--accent:(#[a-f0-9]+)/i)?.[1]||''],['HTML OUTPUT',project.html.length+' characters']],
        discovery:[['GOAL',data.plan.goal],['METHOD',data.plan.method],['MEASURE',data.plan.metric]],
        video:[['INPUT','YouTube Shorts'],['LINK CHECK',data.video.kind],['NORMALIZED LINK',data.video.href]],
        launch:[['COMMAND','Open primepipfx.site'],['LINK PREVIEW',data.url],['MODE','Preview only · no external navigation']],
        access:[['SEARCH','Backtesting'],['CATEGORY',data.category.title],['FEATURE',data.category.features[0]]]
      }[key]
      rows.forEach(([k,v],n)=>{c.globalAlpha=Math.max(.15,Math.min(1,(p*5-n)*2));panel(k,v,167+n*202);c.globalAlpha=1})
      if(key==='projects'){c.fillStyle=rows[1][1];c.fillRect(724,400,135,75)}
    }
    return canvas
  }
  return {paint,dispose:()=>film?.dispose(),wav:data.wav,has3D:!needsFilm||!!film}
}