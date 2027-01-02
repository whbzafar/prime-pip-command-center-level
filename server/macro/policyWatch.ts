import {dates,records} from './decisionSeed.js'
import type {TvEvent} from './sources/tvCalendar.js'

const banks=[
 ['USD','fed','US','Federal Reserve','Fed funds target · upper bound','https://www.federalreserve.gov/monetarypolicy/openmarket.htm','Jobs and core PCE inflation'],
 ['EUR','ecb','EU','European Central Bank','Deposit facility','https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html','Services inflation and wage growth'],
 ['GBP','boe','GB','Bank of England','Bank Rate','https://www.bankofengland.co.uk/monetary-policy/the-interest-rate-bank-rate','Pay growth and services prices'],
 ['JPY','boj','JP','Bank of Japan','Short-term policy rate','https://www.boj.or.jp/en/mopo/mpmdeci/index.htm','Wage settlements and underlying inflation'],
 ['CAD','boc','CA','Bank of Canada','Overnight target','https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/','Core inflation and excess demand'],
 ['AUD','rba','AU','Reserve Bank of Australia','Cash rate target','https://www.rba.gov.au/statistics/cash-rate/','Trimmed mean inflation and labour demand'],
 ['NZD','rbnz','NZ','Reserve Bank of New Zealand','Official cash rate','https://www.rbnz.govt.nz/monetary-policy/about-monetary-policy/the-official-cash-rate','Domestic inflation and spare capacity'],
 ['CHF','snb','CH','Swiss National Bank','SNB policy rate','https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy','Franc strength and imported inflation']
] as const
const day=86400000
type Row={date:string;rate:number}
const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=-5&&v<=30
const iso=(t:number)=>new Date(t).toISOString().slice(0,10)
export function parseArchive(csv:string,json:any,now:number){
 const asOf=Date.parse(json?.asOf)
 if(!Number.isFinite(asOf)||asOf>now+300000||!Array.isArray(json.rates)||!csv.startsWith('bank,bank_name,time_utc,date,rate,change_bp'))throw Error('Invalid rate archive')
 const series:Record<string,Row[]>={}
 for(const line of csv.trim().split(/\r?\n/).slice(1)){
   const [id,,time,date,value]=line.split(',')
   if(!banks.some(b=>b[1]===id)||!value?.trim())continue
   const at=Date.parse(time),rate=Number(value)
   if(!valid(rate)||!Number.isFinite(at)||at>now||iso(at)!==date)continue
   const list = series[id] ??= []
   const existing = list.find(row=>row.date===date)
   if(existing && existing.rate!==rate)throw Error('Conflicting rates in archive')
   if(!existing)list.push({date,rate})
 }
 const calendar:Record<string,{next:number|null;rate:number;low:number|null}>={}
 for(const [,id] of banks){
   const v=json.rates.find((x:any)=>x.bank===id),next=Date.parse(v?.nextDecision)
   if(!valid(v?.rate)||!series[id]?.length)throw Error('Incomplete archive')
   calendar[id]={next:Number.isFinite(next)?next:null,rate:v.rate,low:id==='fed'&&valid(v.rangeLow)&&v.rangeLow<=v.rate?v.rangeLow:null}
 }
 return {series,calendar,asOf}
}
type Archive=ReturnType<typeof parseArchive>
export function pattern(rows:Row[]){
 const counts=[0,0,0]
 const move=(i:number)=>Math.sign(rows[i].rate-rows[i+1].rate)
 const gap=(i:number)=>Date.parse(rows[i].date)-Date.parse(rows[i+1].date)
 if(rows.length>=3&&gap(0)<=130*day){
   for(let i=1;i<rows.length-1;i++){
     if(gap(i)>130*day||gap(i-1)>130*day||move(i)!==move(0))continue
     counts[1+move(i-1)]++
   }
 }
 return counts
}
export function policyBoard(events:TvEvent[],archive:Archive|undefined,now:number){
 return banks.map(([code,id,country,name,label,url,watch])=>{
   const local=events.filter(e=>e.country===country).sort((a,b)=>b.timestamp-a.timestamp)
   const decisions=local.filter(e=>id==='ecb'?e.key==='deposit facility rate':
     [id+' interest rate decision','interest rate decision','interest rate',...(id==='rbnz'?['official cash rate']:id==='rba'?['cash rate']:id==='boe'?['bank rate']:[])].includes(e.key))
   const history=new Map<string,number>()
   for(const row of archive?.series[id]||[])history.set(row.date,row.rate)
   const recent=decisions.filter(e=>e.timestamp<=now&&valid(e.actual))
   const latest=recent[0],meta=archive?.calendar[id]
   const latestDate=latest?iso(latest.timestamp):''
   const archiveLatest=Array.from(history.keys()).sort().at(-1)
   const sameDayConflict=!!latest&&recent.some(e=>iso(e.timestamp)===latestDate&&e.actual!==latest.actual)
   const archiveConflict=!!latest&&history.has(latestDate)&&history.get(latestDate)!==latest.actual
   for(const e of [...recent].reverse())history.set(iso(e.timestamp),e.actual!)
   const rows=Array.from(history,([date,rate])=>({date,rate})).sort((a,b)=>b.date.localeCompare(a.date))
   const current=rows[0]
   // Older disagreements cannot invalidate a later decision. A newer release supersedes an old archive.
   const conflict=!!current&&((current.date===latestDate&&(sameDayConflict||archiveConflict))||
     (!!meta&&archiveLatest===current.date&&meta.rate!==current.rate))
   const upcoming=decisions.filter(e=>e.timestamp>now&&e.actual==null).at(-1)
   const options=[upcoming?.timestamp,meta?.next].filter((t):t is number=>!!t&&t>now&&t-now<150*day)
   const dates=new Set(options.map(iso))
   const scheduleConflict=dates.size>1
   const next=dates.size===1?iso(options[0]):null
   const waiting=decisions.some(e=>e.actual==null&&e.timestamp<=now&&(!current||iso(e.timestamp)>current.date))||
     (!!meta?.next&&meta.next<=now&&(!current||iso(meta.next)>current.date))
   const stale=!current||waiting||conflict||now-Date.parse(current.date)>(id==='snb'?115:84)*day
   const forecast=!stale&&upcoming&&iso(upcoming.timestamp)===next&&valid(upcoming.forecast)?upcoming.forecast:null
   function factor(key:string){
     // The calendar strips “s.a.” from normalized keys. Headline CPI and
     // seasonally adjusted CPI are separate series even at the same timestamp.
     const matches=local.filter(x=>x.key===key&&x.timestamp<=now&&now-x.timestamp<(id==='rbnz'?125:70)*day&&valid(x.actual))
     const adjusted=(x:TvEvent)=>/\s+s\.?a\.?$/i.test(x.title?.trim()||'')
     const e=matches.find(x=>!adjusted(x))??(key==='unemployment rate'?matches[0]:undefined)
     if(e&&matches.some(x=>x.timestamp===e.timestamp&&adjusted(x)===adjusted(e)&&x.actual!==e.actual))return null
     return e?{date:iso(e.timestamp),value:e.actual!,previous:valid(e.previous)?e.previous:null}:null
   }
   return {code,name,label,url,watch,rows,next,scheduleConflict,forecast,stale,conflict,waiting,
     low:meta&&meta.rate===current?.rate&&!stale?meta.low:null,
     counts:pattern(rows),pce:code==='USD'?factor('pce price index yoy'):null,corePce:code==='USD'?factor('core pce price index yoy'):null,core:factor('core inflation rate yoy'),cpi:factor('inflation rate yoy'),jobs:factor('unemployment rate')}
 })
}
function initial():Archive|undefined{
 if(Date.parse(dates.asOf)>Date.now())return
 const csv=records.split('\n').map(row=>{const [id,date,value]=row.split(' ');return [id,'',date+'T00:00:00Z',date,value,''].join(',')})
 return parseArchive('bank,bank_name,time_utc,date,rate,change_bp\n'+csv.join('\n'),dates,Date.now())
}
let saved:Archive|undefined=initial(),pending:Promise<void>|undefined,retry=0,failed=false
const root='https://raw.githubusercontent.com/Interest-Rate-Decision/central-bank-interest-rates/main/data/'
let cache:{at:number;source?:Archive;banks:ReturnType<typeof policyBoard>}|undefined
export async function loadPolicy(events:()=>TvEvent[]){
 if(Date.now()>=retry){
   pending??=(async()=>{
     try{
       const signal=AbortSignal.timeout(45000)
       const [a,b]=await Promise.all(['decisions.csv','rates.json'].map(n=>fetch(root+n,{signal})))
       if(!a.ok||!b.ok)throw Error()
       const fresh=parseArchive(await a.text(),await b.json(),Date.now())
       if(saved&&fresh.asOf<saved.asOf)throw Error()
       saved=fresh;failed=false;retry=Date.now()+1800000
     }catch{failed=true;retry=Date.now()+60000}
   })().finally(()=>{pending=undefined})
   if(!saved)await Promise.race([pending,new Promise<void>(resolve=>setTimeout(resolve,500))])
 }
 const checked=Date.now()
 if(!cache||cache.source!==saved||checked-cache.at>30000)cache={at:checked,source:saved,banks:policyBoard(events(),saved,checked)}
 return {checked:cache.at,archiveAsOf:saved?.asOf??null,delayed:failed||!saved||checked-saved.asOf>7*day,banks:cache.banks.map(b=>({...b}))}
}
