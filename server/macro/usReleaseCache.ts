import {getDataDir} from '../dataPath.js'
import {readFileSync} from 'node:fs'
import {writeFile,rename} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

// Only validated public responses. Parse again on restart, preserving the original check time.
export function releaseCache<T>(key:'effr'|'futures',parse:(input:unknown)=>T){
 const file=()=>join(getDataDir(),'macro-'+key+'.json')
 return {
   read(){
     try{
       const {checked,raw}=JSON.parse(readFileSync(file(),'utf8'))
       if(Number.isFinite(checked)&&checked<=Date.now()&&Date.now()-checked<7*86400000)
         return {checked,value:parse(raw)}
     }catch{/* cold start or invalid snapshot */}
   },
   async save(raw:unknown){
     try{
       const dest=file(),tmp=dest+'.'+randomUUID()
       await writeFile(tmp,JSON.stringify({checked:Date.now(),raw}))
       await rename(tmp,dest)
     }catch{/* an unavailable disk must not invalidate a successful response */}
   }
 }
}
