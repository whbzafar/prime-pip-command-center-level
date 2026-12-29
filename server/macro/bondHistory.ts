import {aaa,seed} from './yieldSeed.js'
import {latestCurve,getCachedFred,parseFredCsv,type SeriesPoint} from './sources/fred.js'
import {parseEcb,getYield,yieldSourceOf} from './sources/yields.js'

const countries:Record<string,string>={USD:'US',EUR:'EZ',GBP:'GB',JPY:'JP',CAD:'CA',AUD:'AU',NZD:'NZ',CHF:'CH'}
const day=86400000
export function validPoints(rows:SeriesPoint[],now:number,monthly=false){
 const map=new Map<string,number>()
 for(const {date,value} of rows){
   const at=Date.parse(date)
   if(!Number.isFinite(at)||at>now||new Date(at).toISOString().slice(0,10)!==date||!Number.isFinite(value)||value< -5||value>30||monthly&&!date.endsWith('-01'))continue
   map.set(date,value)
 }
 return Array.from(map,([date,value])=>({date,value})).sort((a,b)=>a.date.localeCompare(b.date))
}
export function seedPoints(code:string){
 const [start,...values]=seed[code]
 return values.flatMap((n,i)=>n===null?[]:[{date:new Date(Date.UTC(0+Math.floor((start!+i)/12),(start!+i)%12,1)).toISOString().slice(0,10),value:n/10000}])
}
export function euroMonths(daily:Map<string,number>,now:number){
 const month=new Date(now).toISOString().slice(0,7)
 const groups=new Map<string,number[]>()
 for(const [date,value] of daily){
   const key=date.slice(0,7)
   if(key>=month)continue
   if(!groups.has(key))groups.set(key,[])
   groups.get(key)!.push(value)
 }
 return validPoints([...groups].filter(([,v])=>v.length>=15).map(([m,v])=>({date:m+'-01',value:v.reduce((a,b)=>a+b,0)/v.length})),now,true)
}
export function monthlyUrl(id:string){
 return id.startsWith('YC.')?'https://data-api.ecb.europa.eu/service/data/YC/'+id.slice(3)+'?startPeriod=2026-10-01&format=csvdata':'https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id
}
export const seriesFor=(code:string)=>code==='EUR'?'YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y':'IRLTLT01'+countries[code]+'M156N'
export async function fetchMonths(code:string,now:number){
 const id=seriesFor(code)
 const response=await fetch(monthlyUrl(id),{signal:AbortSignal.timeout(45000)})
 if(!response.ok)throw Error('Yield publisher offline')
 const csv=await response.text()
 if(code==='EUR'){
   if(!csv.includes('\n'+id+','))throw Error('Unexpected curve')
   return euroMonths(parseEcb(csv),now)
 }
 if(csv.split(/\r?\n/,1)[0]!=='observation_date,'+id)throw Error('Unexpected benchmark')
 return validPoints(parseFredCsv(csv),now,true)
}
type Backup={generatedAt:string;monthly?:Record<string,SeriesPoint[]>;daily?:Record<string,{source:string;two:SeriesPoint;ten:SeriesPoint}>}
const baseline:Backup={"generatedAt":"2026-12-28T18:51:37.364Z","daily":{"NZD":{"two":{"date":"2026-12-27","value":3.925},"ten":{"date":"2026-12-27","value":4.728},"source":"TradingView daily New Zealand government bond yield"},"CHF":{"two":{"date":"2026-12-28","value":0.3083},"ten":{"date":"2026-12-28","value":0.5841},"source":"TradingView daily Swiss Confederation bond yield"},"AUD":{"two":{"date":"2026-12-27","value":4.568},"ten":{"date":"2026-12-27","value":4.829},"source":"TradingView daily government bond closes"},"USD":{"two":{"date":"2026-12-28","value":4.864},"ten":{"date":"2026-12-28","value":5.04},"source":"TradingView daily government bond closes"},"CAD":{"two":{"date":"2026-12-24","value":3.241},"ten":{"date":"2026-12-24","value":3.703},"source":"TradingView daily government bond closes"},"JPY":{"two":{"date":"2026-12-27","value":1.891},"ten":{"date":"2026-12-27","value":2.72},"source":"TradingView daily government bond closes"},"GBP":{"two":{"date":"2026-12-24","value":4.6556},"ten":{"date":"2026-12-24","value":5.036},"source":"TradingView daily government bond closes"},"EUR":{"two":{"date":"2026-12-24","value":3.0220145459},"ten":{"date":"2026-12-24","value":3.2999501532},"source":"ECB euro-area AAA government yield curve"}}}
let batch:Backup|undefined,again=0,loading:Promise<void>|undefined
function backup(now:number){
 if(now>=again&&!loading)loading=(async()=>{
   try{
     const res=await fetch('https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json',{signal:AbortSignal.timeout(45000)})
     if(!res.ok)throw Error()
     const data=await res.json() as Backup
     const at=Date.parse(data.generatedAt)
     if(!Number.isFinite(at)||at>now+300000||now-at>4*day||batch&&at<Date.parse(batch.generatedAt))throw Error()
     batch=data;again=now+1800000
   }catch{again=now+180000}
 })().finally(()=>{loading=undefined})
 return batch
}
const cache=new Map<string,{rows:SeriesPoint[];checked:number;retry:number;pending?:Promise<void>;failed:boolean}>()
export function bondHistory(code:string,now=Date.now()){
 if(!Object.hasOwn(countries,code))return null
 const euro=code==='EUR'
 const id=seriesFor(code)
 if(!cache.has(code))cache.set(code,{rows:validPoints(euro?aaa.map(([date,value])=>({date,value})):seedPoints(code),now,true),checked:0,retry:0,failed:false})
 const state=cache.get(code)!
 if(now>=state.retry&&!state.pending){
   state.pending=(async()=>{
     try{
       const fresh=await fetchMonths(code,now)
       if(!fresh.length)throw Error()
       const rows=validPoints(euro?[...state.rows,...fresh]:fresh,now,true)
       if(rows.length<state.rows.length*.98||!rows.length||rows.at(-1)!.date<(state.rows.at(-1)?.date||''))throw Error()
       state.rows=rows;state.checked=Date.now();state.retry=state.checked+6*3600000;state.failed=false
     }catch{state.failed=true;state.retry=Date.now()+300000}
   })().finally(()=>{state.pending=undefined})
 }
 const read=(tenor:'2Y'|'10Y')=>validPoints(code==='USD'?getCachedFred(tenor==='2Y'?'DGS2':'DGS10'):getYield(code,tenor),now).at(-1)??null
 const copy=backup(now)
 const m=copy?.monthly?.[code]
 if(Array.isArray(m)&&Date.parse(copy!.generatedAt)>state.checked){
   const current=validPoints(m,now,true)
   if(current.length&&current.at(-1)!.date>=state.rows.at(-1)!.date){
     state.rows=validPoints([...state.rows,...current],now,true)
     state.checked=Date.parse(copy!.generatedAt);state.failed=false
   }
 }
 let ten=read('10Y'),two=read('2Y'),source=code==='USD'?'US Treasury':yieldSourceOf(code)
 const curve=code==='USD'?latestCurve():null
 if(curve&&curve.date>=(ten?.date||'')&&curve.date>=(two?.date||'')){
   ten={date:curve.date,value:curve.ten};two={date:curve.date,value:curve.two}
 }
 const pair=copy?.daily?.[code]??baseline.daily?.[code]
 if(pair?.two&&pair.ten&&pair.ten.date===pair.two.date&&(pair.ten.date>(ten?.date||'')||((!two||two.date!==ten?.date)&&pair.ten.date===ten?.date))&&pair.two.date>=(two?.date||'')&&
   validPoints([pair.ten],now).length&&validPoints([pair.two],now).length){
   ten=pair.ten;two=pair.two;source=pair.source+' · snapshot'
 }
 return {code,id,archive:euro?seedPoints('EUR'):null,ten,two,source,
   spread:ten&&two&&ten.date===two.date?Math.round((ten.value-two.value)*100):null,
   rows:state.rows,checked:state.checked,pending:!!state.pending,failed:state.failed,
   delayed:!state.rows.length||now-Date.parse(state.rows.at(-1)!.date)>80*day}
}
