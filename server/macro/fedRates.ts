import {releaseCache} from './usReleaseCache.js'
export const source='https://markets.newyorkfed.org/api/rates/unsecured/effr/last/5.json'
export interface Rate {date:string;effective:number;low:number;high:number}
export function parseRates(raw:any):Rate[]{
  if(!Array.isArray(raw?.refRates))throw Error('Missing rates')
  const dates=new Set<string>()
  const rates:Rate[]=[]
  for(const row of raw.refRates){
    if(row?.type!=='EFFR')continue
    const {effectiveDate:date,percentRate:effective,targetRateFrom:low,targetRateTo:high}=row
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||Date.parse(date)>Date.now()||![effective,low,high].every(Number.isFinite)||low>high||dates.has(date))throw Error('Invalid dated rate')
    dates.add(date);rates.push({date,effective,low,high})
  }
  if(!rates.length)throw Error('No EFFR')
  return rates.sort((a,b)=>b.date.localeCompare(a.date))
}
const cache=releaseCache('effr',parseRates)
const previous=cache.read()
let saved=previous?{checked:previous.checked,rates:previous.value}:undefined
let pending:Promise<void>|undefined
let retry=0
export async function fedRates(){
  if((!saved||Date.now()-saved.checked>=300000)&&Date.now()>=retry){
    pending??=fetch(source,{signal:AbortSignal.timeout(35000)}).then(async r=>{
      if(!r.ok)throw Error()
      const raw=await r.json(),rates=parseRates(raw)
      if(saved&&rates[0].date<saved.rates[0].date)throw Error()
      saved={rates,checked:Date.now()};retry=0;void cache.save(raw)
    }).catch(()=>{retry=Date.now()+60000}).finally(()=>{pending=undefined})
    if(!saved)await Promise.race([pending,new Promise<void>(resolve=>setTimeout(resolve,9500))])
  }
  if(!saved)throw Error('NY Fed temporarily unavailable')
  return {...saved,source,delayed:!!retry||Date.now()-saved.checked>600000||Date.now()-Date.parse(saved.rates[0].date)>5*86400000}
}
