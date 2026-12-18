import type {PairState,LevelEvent} from './levelEvents.js'
import {contextText,lines,plan,priority,space} from './position.js'
import {m5Frame} from './sbtScanner.js'
import {sbtFeed} from '../../src/utils/sbtMarket.js'

const step=300000
export function candidate(p:PairState,price:number){
 const c=p.context,h4=c?.H4
 if(!c?.Weekly||!c.Daily||!h4?.dir||p.trend!==-h4.dir||p.stale||!p.digits||!p.pip)return
 const side=h4.dir>0?1:-1
 const h1=[p.level1Done?null:p.level1,p.level2]
 for(const level of [1,2] as const){
   const z=level===1?h4.level1:h4.level2
   if(!z?.modelReady||!z.pd||price<z.bottom||price>z.top||priority(c,price,price)!==side)continue
   if(h1.some(b=>b&&b.top>=z.bottom&&z.top>=b.bottom))continue
   const distances=h1.flatMap(b=>b&&space(side,z,b)>0?[space(side,z,b)]:[])
   if(!distances.length)continue
   const breakeven=(side>0?z.top:z.bottom)+side*Math.min(...distances)
   return {side,level,z,breakeven} as const
 }
}
export function watchM5(publish:(e:LevelEvent)=>void,current:(p:PairState)=>boolean){
 const attempts=new Map<string,number>(),touch=new Map<string,{id:string;at:number;last:number;triggered:boolean}>()
 return (p:PairState,price:number,now:number)=>{
   const signal=candidate(p,price),symbol=p.symbol
   if(!signal){touch.delete(symbol);return}
   const {side,level,z,breakeven}=signal
   const id=[symbol,side,level,z.top,z.bottom].join('-')
   let seen=touch.get(symbol)
   if(!seen||seen.id!==id){
     seen={id,at:now,last:now,triggered:false};touch.set(symbol,seen)
   }
   seen.last=now
   const end=Math.floor(now/step)*step
   if(seen.triggered||seen.at>=end||now-end>90000||(attempts.get(symbol)||0)>=end)return
   attempts.set(symbol,end)
   const active=seen
   void m5Frame(symbol,end,end+step).then(result=>{
     if(!result||!current(p)||touch.get(symbol)!==active||Date.now()-active.last>30000)return
     const {state,h1:bars}=result
     const bar=bars.at(-1)!
     if(!state.shift||state.trend!==side||bar.low>z.top||bar.high<z.bottom||
        (side>0?bar.high>=breakeven:bar.low<=breakeven)||priority(p.context!,bar.high,bar.low)!==side)return
     const risk=plan(side,bar.close,z.pd,p.pip!,p.digits!,z)
     if(!risk)return
     const title=p.display+' M5 '+(side>0?'BUY':'SELL')+' | H4 Level '+level
     const contextLabel=contextText(p.context)
     const event:LevelEvent={id:id+'-M5-'+end,kind:'ACTIVATED',symbol,display:p.display,side,level,time:end,title,
       text:'',speech:title,frame:'M5',feed:sbtFeed(symbol),liveBar:bar,contextLabel,models:['H4 model','M5 MSS'],
       zoneTop:z.top,zoneBottom:z.bottom,breakeven,...risk}
     event.text=lines(event)+' | BE at '+breakeven.toFixed(p.digits)+' | '+contextLabel
     active.triggered=true
     publish(event)
   }).catch(()=>{})
 }
}
