import {releaseCache} from './usReleaseCache.js'
// CC BY 4.0. Keep source credit with the data in FedPanel.
const feed='https://predictionmarketspicks.com/api/public/fed-divergence'
const dayMs=86400000
function dateOf(day:string){
 const t=Date.parse(day)
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==day)throw Error('Invalid date')
 return t
}
export function parseMeeting(raw:any,now=Date.now()){
 const date=raw?.meeting?.date
 const meeting=dateOf(date)
 const asOf=Date.parse(raw.asOf)
 if(raw.basis!=='per_meeting'||raw.meeting.decision!=null||!Number.isFinite(asOf)||asOf>now+300000||asOf>=meeting+dayMs||meeting+dayMs<=now)throw Error('Invalid meeting')
 const rows=raw.series.filter((r:any)=>r?.venue==='futures'&&r.source==='live')
 const latest=rows.reduce((d:number,r:any)=>Math.max(d,dateOf(r.day)),0)
 if(!latest||latest>asOf)throw Error('Invalid capture')
 const day=new Date(latest).toISOString().slice(0,10)
 const prices=rows.filter((r:any)=>r.day===day)
 function quote(name:string){
   const hits=prices.filter((r:any)=>r.outcome===name)
   const p=hits[0]?.probability
   if(hits.length!==1||!Number.isFinite(p)||p<0||p>1)throw Error('Missing or invalid price')
   return p as number
 }
 const cut=quote('CUT-25'),hold=quote('HOLD'),hike=quote('HIKE-25')
 if(prices.length!==3||Math.abs(cut+hold+hike-1)>0.015)throw Error('Inconsistent odds')
 return {date,day,asOf,cut,hold,hike}
}
const cache=releaseCache('futures',parseMeeting)
let saved=cache.read()?.value
let next=0,failed=false,pending:Promise<void>|undefined
export async function meetingOdds(){
 if(Date.now()>=next){
   pending??=fetch(feed,{headers:{'User-Agent':'PrimePipFX/1.0 (+https://primepipfx.site)'},signal:AbortSignal.timeout(35000)})
    .then(async r=>{
      if(!r.ok)throw Error()
      const raw=await r.json(),value=parseMeeting(raw)
      if(saved&&(value.date<saved.date||value.day<saved.day||value.asOf<saved.asOf))throw Error()
      saved=value;failed=false;next=Date.now()+900000;void cache.save(raw)
    }).catch(()=>{failed=true;next=Date.now()+30000}).finally(()=>{pending=undefined})
   if(!saved)await Promise.race([pending,new Promise<void>(resolve=>setTimeout(resolve,9500))])
 }
 const now=Date.now()
 if(!saved||now>=Date.parse(saved.date)+dayMs||now-Date.parse(saved.day)>4*dayMs)return null
 return {...saved,delayed:failed||now-saved.asOf>7200000||now-Date.parse(saved.day)>dayMs*2}
}
