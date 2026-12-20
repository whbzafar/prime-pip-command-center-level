import {fetchJson,fetchText} from './http.js'

export const monitored=['NFCI','WALCL','DTWEXBGS','DHHNGSP'] as const
type Observation={date:string;value:number}
type Batch={generatedAt:string;fred:Record<string,Observation[]>}
const day=86400000

export function verifiedRows(id:string,rows:Observation[],now=Date.now()){
  if(!Array.isArray(rows)||rows.length<32||rows.length>800)return []
  let previous=0
  for(const point of rows){
    const ts=Date.parse(point?.date)
    if(!Number.isFinite(ts)||ts>now||ts<=previous||new Date(ts).toISOString().slice(0,10)!==point.date||
       !Number.isFinite(point.value))return []
    previous=ts
  }
  return now-previous>(id==='DHHNGSP'?9:16)*day?[]:rows
}

export async function collectSeries(id:typeof monitored[number]){
  const start=new Date(Date.now()-584*day).toISOString().slice(0,10)
  for(const suffix of ['', '&cosd='+start.slice(0,4)+'-01-01','&cosd='+start]){
    try{
      const csv=await fetchText('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id+suffix,{timeoutMs:10000,retries:0})
      const [header,...body]=csv.trim().split(/\r?\n/)
      if(header.split(',')[1]?.trim()!==id)continue
      const parsed=body.map(line=>line.split(',')).filter(([date,v])=>date>=start && v?.trim() && v!=='.')
        .map(([date,v])=>({date,value:Number(v)}))
      const series=verifiedRows(id,parsed)
      if(series.length)return series
    }catch{/* try a dated export */}
  }
  return []
}

export function readBatch(batch:Batch,id:string,now=Date.now()){
  const age=now-Date.parse(batch?.generatedAt)
  return age>=0&&age<=24*3600000 ? verifiedRows(id,batch?.fred?.[id],now):[]
}

let pending:Promise<Batch|null>|undefined
let until=0
export async function backupSeries(id:string){
  if(!monitored.some(x=>x===id))return []
  if(!pending||Date.now()>until){
    until=Date.now()+60000
    pending=fetchJson<Batch>('https://raw.githubusercontent.com/whbzafar/prime-pip-command-center-level/yields-data/yields.json',
      {timeoutMs:10000,retries:0}).catch(()=>null)
  }
  const batch=await pending
  return batch?readBatch(batch,id):[]
}
