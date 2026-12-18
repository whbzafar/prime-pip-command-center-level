import type { LevelEvent } from './levelEvents.js'
import { sbtFeed } from '../../src/utils/sbtMarket.js'
export type Frame='M5'|'H1'|'H4'|'Daily'|'Weekly'
export type Band={top:number;bottom:number;modelReady:boolean;pd?:number}
export type Structure={close?:number;previousClose?:number;blocked?:Band;blockedLevel?:1|2;dir:number;level1:Band|null;level2:Band|null;time:number;shift:boolean}
export type Context=Partial<Record<'Weekly'|'Daily'|'H4',Structure>>
export const period=(frame?:Frame)=>frame==='M5'?300000:3600000
export function plan(side:number,entry:number,pd:number|undefined,pip:number,digits:number,zone:{top:number;bottom:number}){
 if(![entry,pd,pip,zone.top,zone.bottom].every(x=>Number.isFinite(x)&&Number(x)>0)||zone.top<zone.bottom||Math.abs(side)!==1||!Number.isInteger(digits)||digits<0||digits>10)return null
 if(side===1?Number(pd)>=zone.bottom:Number(pd)<=zone.top)return null
 const scale=10**digits, p=Math.round(entry*scale),s=Math.round((pd!-side*2*pip)*scale),t=p+2*(p-s)
 if((p-s)*side<=0||s<=0||t<=0||![p,s,t].every(Number.isSafeInteger))return null
 return {price:p/scale,stop:s/scale,target:t/scale,digits,pip,pd}
}
export function confirmed(e:LevelEvent){
 const b=e.liveBar
 if(!b||e.kind!=='ACTIVATED'||!e.level||!['H1','M5'].includes(e.frame||'')||e.feed!==sbtFeed(e.symbol)||e.time!==b.time+period(e.frame)||!e.side)return false
 const p=plan(e.side,b.close,e.pd,e.pip!,e.digits!,{top:e.zoneTop!,bottom:e.zoneBottom!})
 return !!p&&p.price===e.price&&p.stop===e.stop&&p.target===e.target
}
export function lines(e:Pick<LevelEvent,'price'|'stop'|'target'|'digits'>){
 const price=(x?:number)=>x?.toFixed(e.digits??5)
 return 'Entry '+price(e.price)+' | SL '+price(e.stop)+' | TP '+price(e.target)+' | 1:2'
}
export function contextText(c?:Context){
 return (['Weekly','Daily','H4'] as const).map(k=>k+' '+(c?.[k]?.dir===1?'up':c?.[k]?.dir===-1?'down':'-')).join(' / ')
}
export function priority(c:Context,high:number,low:number){
 for(const k of ['Weekly','Daily','H4'] as const){
  const f=c[k]
  if(f?.dir&&f.blocked)return f.dir
  if(f?.dir&&[f.level1,f.level2].some(z=>z&&high>=z.bottom&&low<=z.top))return f.dir
 }
 return 0
}
// A touch keeps the opposing H1 direction blocked even after a wick leaves the zone.
export function updateGates(context:Context,prev:Context|undefined,trend:number,high:number,low:number){
 for(const key of ['Weekly','Daily','H4'] as const){
   const f=context[key],old=prev?.[key]
   if(!f?.dir||f.dir===trend)continue
   const beyond=(z:Band,v?:number)=>v!=null&&(f.dir<0?v>z.top:v<z.bottom)
   const cleared=(z:Band,l:1|2)=>beyond(z,f.close)&&(l===1||beyond(z,f.previousClose))
   if(old?.dir===f.dir&&old.blocked&&old.blockedLevel&&!cleared(old.blocked,old.blockedLevel)){
     f.blocked=old.blocked;f.blockedLevel=old.blockedLevel
   }
   for(const level of [1,2] as const){
     const z=level===1?f.level1:f.level2
     if(z&&high>=z.bottom&&low<=z.top&&!cleared(z,level)){
       f.blocked=z;f.blockedLevel=level
     }
   }
 }
}
export function space(side:number,from:Band,to:Band){
 return side>0?to.bottom-from.top:from.bottom-to.top
}
