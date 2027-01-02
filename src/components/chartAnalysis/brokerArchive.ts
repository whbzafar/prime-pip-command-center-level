type Bar={time:number;open:number;high:number;low:number;close:number;volume?:number}
export function connectHistory<T extends Bar>(older:T[],fresh:T[]){
 if(!fresh.length||!older.length)return fresh
 const i=older.findIndex(b=>b.time===fresh[0].time)
 if(i<=0)return fresh
 const prefix=older.slice(0,i)
 if(prefix.some((b,k)=>!Number.isSafeInteger(b.time)||b.time>=fresh[0].time||k>0&&b.time<=prefix[k-1].time||![b.high,b.low,b.open,b.close].every(Number.isFinite)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)))return fresh
 return prefix.concat(fresh)
}
// Only extend a window if the same user's exact feed and interval overlap. Never bridge gaps.
export async function retainWindow<T extends Bar>(key:string,rows:T[]):Promise<T[]>{
 if(!rows.length||typeof indexedDB==='undefined')return rows
 return new Promise<T[]>(resolve=>{
   const fallback=setTimeout(()=>resolve(rows),800)
   const finish=(r:T[])=>{clearTimeout(fallback);resolve(r)}
   try{
    const req=indexedDB.open('ppfx-broker-history',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('windows')
    req.onerror=req.onblocked=()=>finish(rows)
    req.onsuccess=()=>{
      const db=req.result
      try{
        const tx=db.transaction('windows','readwrite')
        const store=tx.objectStore('windows')
        tx.onabort=()=>finish(rows)
        const get=store.get(key)
        get.onsuccess=()=>{
          try{
            const old:T[]=Array.isArray(get.result)?get.result:[]
            const merged=connectHistory(old,rows).slice(-50000)
            if(!old.length||rows[rows.length-1].time>=old[old.length-1].time)store.put(merged,key)
            finish(merged)
          }catch{finish(rows)}
        }
      }catch{finish(rows)}finally{db.close()}
    }
   }catch{finish(rows)}
 })
}
