import {getStoredUser} from '../utils/authClient'

export const owner=()=>String(getStoredUser()?.id||'guest')
export const drawingKey=(ticker:string)=>'ppfx:drawings:v2:'+JSON.stringify([owner(),ticker])
type Remote=Record<string,{doc:unknown;at:number}>
type Job={user:string;t:string;json:string;at:number;attempt:number;timer?:number}
let cache:{ticker:string;user:string;request:Promise<Remote|null>;expires:number}|undefined
const queue=new Map<string,Job>()
const stamp=(t:string)=>drawingKey(t)+':at'
export function localAt(t:string){try{return Number(localStorage.getItem(stamp(t)))||0}catch{return 0}}
export function markLocal(t:string,at=Math.max(Date.now(),localAt(t)+1)){
  try{localStorage.setItem(stamp(t),String(at))}catch{}
  return at
}
export function fetchRemote(force=false,ticker=""):Promise<Remote|null>{
  const user=owner()
  if(!force&&cache?.ticker===ticker&&cache?.user===user&&cache.expires>Date.now())return cache.request
  const request=fetch('/api/charts/drawings?ticker='+encodeURIComponent(ticker),{credentials:'include',cache:'no-store'})
    .then(r=>r.ok?r.json():null).then(j=>j?.ok&&owner()===user?j.docs as Remote:null)
    .catch(()=>null).then(docs=>{
      if(!docs&&cache?.request===request)cache=undefined
      return docs
    })
  cache={ticker,user,request,expires:Date.now()+15000}
  return request
}
function schedule(key:string,job:Job,ms:number){
  window.clearTimeout(job.timer)
  queue.set(key,job)
  job.timer=window.setTimeout(()=>void send(key,job),ms)
}
function status(job:Job,message:string){
 if(typeof window?.dispatchEvent==='function')window.dispatchEvent(new CustomEvent('ppfx-sync-status',{detail:{user:job.user,t:job.t,message}}))
}
export function pendingDrawing(t:string){return queue.get(drawingKey(t))}
async function send(key:string,job:Job,closing=false){
  if(queue.get(key)!==job)return
  if(owner()!==job.user){queue.delete(key);return}
  const {t,json,at}=job
  window.clearTimeout(job.timer)
  job.timer=undefined
  try{
    const body=JSON.stringify({doc:JSON.parse(json),at})
    const res=await fetch('/api/charts/drawings/'+encodeURIComponent(t),{
      method:'PUT',credentials:'include',keepalive:closing&&new Blob([body]).size<60000,
      headers:{'Content-Type':'application/json'},body
    })
    if(res.status===409||res.status===413||res.status===400){
      if(queue.get(key)===job){
        queue.delete(key)
        cache=undefined
        status(job,res.status===409?'Newer cloud version · reopen pair to compare':res.status===413?'Cloud limit · export this chart':'Cloud save rejected · check device clock and symbol')
      }
      return
    }
    if(!res.ok||!(await res.json()).ok)throw Error('Sync failed')
    if(queue.get(key)===job){queue.delete(key);status(job,'')}
    if(cache?.user===job.user)cache=undefined
  }catch{
    if(queue.get(key)===job){
      status(job,'Cloud save pending · retrying')
      job.attempt=Math.min(6,job.attempt+1)
      schedule(key,job,1500*2**job.attempt)
    }
  }
}
export function pushRemote(t:string,json:string,at=localAt(t)||Date.now()){
  const key=drawingKey(t),old=queue.get(key)
  if(old&&old.at>=at)return
  window.clearTimeout(old?.timer)
  schedule(key,{user:owner(),t,json,at,attempt:0},450)
}
export function flushRemote(){
  for(const [key,job] of queue)if(job.timer!==undefined)void send(key,job,true)
}
if(typeof window!=='undefined')window.addEventListener('online',flushRemote)
