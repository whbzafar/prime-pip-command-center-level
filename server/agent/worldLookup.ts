import {publicQuestion} from '../../src/utils/primeQuestions.js';
import type {webSearch} from './core/teamData.js';

type Evidence={checked:string;answer:string;sources:{title:string;url:string;date?:string;excerpt?:string}[]};
const safe=(s:string,n:number)=>String(s||'').replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,n);
export function lookupService(search:typeof webSearch){
  // In-flight coalescing only. Never persist questions or reuse yesterday's result.
  const pending=new Map<string,Promise<Evidence>>();
  return async (ai:any,value:unknown):Promise<Evidence>=>{
    const q=publicQuestion(value);
    if(!q)throw Error('Invalid public query');
    const share=pending.get(q);
    if(share)return share;
    if(pending.size>=20)throw Error('Busy');
    const task=(async()=>{
      const signal=AbortSignal.timeout(12000);
      const deadline=new Promise<never>((_,reject)=>signal.addEventListener('abort',()=>reject(Error('Timeout')),{once:true}));
      const checked=new Date().toISOString();
      const result=await Promise.race([search(ai,q,signal),deadline]);
      const seen=new Set<string>();
      const sources=result.results.flatMap(r=>{
        try{
          const u=new URL(r.url);
          if(u.protocol!=='https:'||u.username||u.password||seen.has(u.href)||!r.title)return [];
          seen.add(u.href);
          return [{title:safe(r.title,140),url:u.href,date:r.date?.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'),excerpt:r.text?safe(r.text,320):undefined}];
        }catch{return []}
      }).slice(0,5);
      if(!sources.length)throw Error('No sources');
      return {checked,answer:result.via==='Google Search'?safe(result.summary,2200):'',sources};
    })();
    pending.set(q,task);
    try{return await task}finally{pending.delete(q)}
  };
}
