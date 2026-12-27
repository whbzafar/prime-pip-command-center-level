import { readFileSync } from 'node:fs';
import { writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { getDataDir } from '../../dataPath.js';

// No prompts or user identifiers. Only fixed route classes and configured model IDs.
export class RouteHealth {
  private samples = new Map<string, { time: number; penalty: number }>();
  private history=new Map<string,{time:number;wins:number;losses:number;latency:number}>();
  private scheduled=false;
  private file?:string;
  constructor(scope?:'chat'|'tools'){
    if (!scope || process.env.VITEST) return;
    try {
      this.file=join(getDataDir(),'model-health-'+scope+'.json');
      this.restore(JSON.parse(readFileSync(this.file,'utf8')));
    } catch { /* first start or unavailable disk */ }
  }
  restore(rows:unknown) {
    if(!Array.isArray(rows))return;
    for(const row of rows.slice(-256)){
      if(!Array.isArray(row))continue;
      const [key,v]=row;
      if(typeof key!=='string'||key.length>200||!v||![v.time,v.wins,v.losses,v.latency].every(x=>Number.isFinite(x)&&x>=0))continue;
      if(v.time<=Date.now() && Date.now()-v.time<86400000)this.history.set(key,v);
    }
  }
  snapshot(){return [...this.history.entries()].slice(-256)}
  private persist(){
    const file=this.file;
    if(!file||this.scheduled)return;
    this.scheduled=true;
    setTimeout(async()=>{
      const tmp=file+'.'+process.pid+'.tmp';
      try {
        await writeFile(tmp,JSON.stringify(this.snapshot()),{mode:0o600});
        await rename(tmp,file);
      }catch{ /* learning must not block responses */ }
      finally{this.scheduled=false}
    },15000).unref();
  }
  record(group: string, id: string, ok: boolean, ms: number) {
    const key = group + ':' + id;
    const prev=this.history.get(key);
    const decay=prev?Math.pow(0.5,Math.max(0,Date.now()-prev.time)/21600000):0;
    this.history.delete(key);
    this.history.set(key,{time:Date.now(),wins:(prev?.wins??0)*decay+Number(ok),
      losses:(prev?.losses??0)*decay+Number(!ok),
      latency:ok?0.7*(prev?.latency??ms)+0.3*Math.min(60000,ms):prev?.latency??0});
    if(this.history.size>256)this.history.delete(this.history.keys().next().value!);
    this.persist();
    const old = this.penalty(group, id);
    // Availability dominates speed. A single slow response should not cause churn.
    const observed = ok ? Math.min(1, Math.max(0, ms) / 12000) : 6;
    this.samples.set(key, { time: Date.now(), penalty: old * 0.6 + observed * 0.4 });
  }
  penalty(group: string, id: string) {
    const s = this.samples.get(group + ':' + id);
    if (!s || Date.now() - s.time >= 300000) return 0;
    return s.penalty;
  }
  compare(group: string, a: string, b: string) {
    const rank = (id: string) => Math.floor(this.penalty(group, id) * 2);
    const score=(id:string)=>{
      const v=this.history.get(group+':'+id);
      if(!v||Date.now()-v.time>=86400000||v.wins+v.losses<2.9)return 0;
      return (v.losses+1)/(v.wins+v.losses+2)-0.35+Math.min(0.12,v.latency/100000);
    };
    return rank(a) - rank(b) || score(a)-score(b);
  }
}

export function clientOrder(count: number, cursor: number) {
  return Array.from({length: count}, (_, i) => (cursor + i) % count);
}

export function chatOrder(engines: string[], contents: any[], health: RouteHealth, streaming: boolean) {
  const last = String(contents.at(-1)?.parts?.find((x: any) => typeof x?.text === 'string')?.text || '');
  const vision = contents.some(c => c?.parts?.some((x: any) => x?.inlineData));
  const complex = /\b(build|implement|debug|code|design|strategy|indicator|analyze|analyse|explain|simulate|backtest|prove|calculate|compare|research)\b/i.test(last);
  const simple = !vision && !complex && contents.length <= 6 && last.length > 0 && last.length < 140;
  const task=/\b(pine|indicator|trading|mt5|backtest|strategy)\b/i.test(last)?'markets':
    /\b(code|debug|website|app|implement|program)\b/i.test(last)?'build':
    /\b(draw|design|render|diagram|visualize)\b/i.test(last)?'visual':'general';
  const group = (streaming ? 'stream:' : 'chat:') + (vision ? 'vision' : simple ? 'quick' : 'reason')+':'+task;
  const priority = (id: string) => Number(/lite/.test(id) === simple ? 0 : 1);
  const order = [...engines].sort((a,b) => {
    const failed = (id: string) => Number(health.penalty(group, id) >= 2);
    return failed(a) - failed(b) || priority(a) - priority(b) || health.compare(group,a,b);
  });
  return { order, group };
}
