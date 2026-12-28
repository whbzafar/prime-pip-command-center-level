import {aaa,seed} from './yieldSeed.js'
import {getCachedFred,parseFredCsv,type SeriesPoint} from './sources/fred.js'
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
const cache=new Map<string,{rows:SeriesPoint[];checked:number;retry:number;pending?:Promise<void>;failed:boolean}>()
export function bondHistory(code:string,now=Date.now()){
 if(!Object.hasOwn(countries,code))return null
 const euro=code==='EUR'
 const id=euro?'YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y':'IRLTLT01'+countries[code]+'M156N'
 if(!cache.has(code))cache.set(code,{rows:validPoints(euro?aaa.map(([date,value])=>({date,value})):seedPoints(code),now,true),checked:0,retry:0,failed:false})
 const state=cache.get(code)!
 if(now>=state.retry&&!state.pending){
   state.pending=(async()=>{
     try{
       const response=await fetch(euro?'https://data-api.ecb.europa.eu/service/data/YC/'+id.slice(3)+'?startPeriod=2026-10-01&format=csvdata':'https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id,{signal:AbortSignal.timeout(14000)})
       if(!response.ok)throw Error()
       const csv=await response.text()
       if(!euro&&csv.split(/\r?\n/,1)[0]!=='observation_date,'+id)throw Error()
       const fresh=euro?euroMonths(parseEcb(csv),now):parseFredCsv(csv)
       if(!fresh.length)throw Error()
       const rows=validPoints(euro?[...state.rows,...fresh]:fresh,now,true)
       if(rows.length<state.rows.length*.98||!rows.length||rows.at(-1)!.date<(state.rows.at(-1)?.date||''))throw Error()
       state.rows=rows;state.checked=Date.now();state.retry=state.checked+6*3600000;state.failed=false
     }catch{state.failed=true;state.retry=Date.now()+300000}
   })().finally(()=>{state.pending=undefined})
 }
 const read=(tenor:'2Y'|'10Y')=>validPoints(code==='USD'?getCachedFred(tenor==='2Y'?'DGS2':'DGS10'):getYield(code,tenor),now).at(-1)??null
 const ten=read('10Y'),two=read('2Y')
 return {code,id,archive:euro?seedPoints('EUR'):null,ten,two,source:code==='USD'?'US Treasury':yieldSourceOf(code),
   spread:ten&&two&&ten.date===two.date?Math.round((ten.value-two.value)*100):null,
   rows:state.rows,checked:state.checked,pending:!!state.pending,failed:state.failed,
   delayed:!state.rows.length||now-Date.parse(state.rows.at(-1)!.date)>80*day}
}
