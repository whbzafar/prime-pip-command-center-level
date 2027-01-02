// Group consecutive independent reads only. All other calls are ordering barriers.
type Call = {name:string; args?:any; id?:string}
const reads = new Set(['world_lookup','market_brief','economic_calendar','market_news','research_h1'])
function independent(c:Call) {
  return reads.has(c.name) || (c.name==='sbt_model' && ['rules','count','rank'].includes(c.args?.kind))
}
export async function runPrimeBatch<T>(calls:Call[], execute:(call:Call)=>Promise<T>, stopped:()=>boolean) {
  const results:T[]=[]
  for(let i=0;i<calls.length;) {
    if(stopped()) return null
    const first=calls[i++]
    if(!independent(first)) {
      results.push(await execute(first))
      continue
    }
    const batch=[first]
    while(i<calls.length && batch.length<3 && independent(calls[i])) batch.push(calls[i++])
    const jobs=new Map<string,Promise<T>>()
    const outputs=await Promise.all(batch.map(c=>{
      const key=JSON.stringify([c.name,c.args??{}])
      if(!jobs.has(key)) jobs.set(key,execute(c))
      return jobs.get(key)!
    }))
    results.push(...outputs)
  }
  return stopped()?null:results
}
