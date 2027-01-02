// Read only the chart's counter increments. No rendering data leaves the server.
const slots=[1,2,3,4,5,6,7,7,8,8,9,9,10,10]
export function observedScript(source:string,start:number){
 const signature=/^f_cnt\s*\(\s*int\s+slot\s*,\s*int\s+dir\s*,\s*int\s+d\s*\)\s*=>\s*(?:\/\/[^\n]*)?$/m
 if(!signature.test(source)||!Number.isSafeInteger(start)||!/^indicator\("/m.test(source))return null
 const instrumented=source.replace(signature,line=>[
   'var array<int> ppObserved = array.new<int>(14, 0)','var array<string> ppObservedTimes = array.new<string>()',line,
   '    if d > 0 and time >= '+start,
   '        array.set(ppObserved, slot, array.get(ppObserved, slot) + 1)',
   '        array.push(ppObservedTimes, str.tostring(slot) + "," + str.tostring(dir) + "," + str.tostring(time))'
 ].join('\n'))
 return instrumented+'\nif barstate.islast\n    label.new(bar_index, high, "PPFXOUT#counts:" + '+slots.map((_,i)=>'str.tostring(array.get(ppObserved, '+i+'))').join(' + "," + ')+')\n    label.new(bar_index, high, "PPFXOUT#events:" + array.join(ppObservedTimes, ";"))\n'
}
export function readCounts(labels:unknown){
 if(!Array.isArray(labels))return null
 const raw=[...labels].reverse().find(x=>typeof x?.text==='string'&&x.text.startsWith('PPFXOUT#counts:'))?.text
 if(!raw||!/^PPFXOUT#counts:\d+(,\d+){13}$/.test(raw))return null
 const counts=Array<number>(10).fill(0)
 raw.split(':')[1].split(',').forEach((v:string,i:number)=>counts[slots[i]-1]+=Number(v))
 return counts.every(Number.isSafeInteger)?counts:null
}
export const frames:Record<string,string>={M1:'1',M3:'3',M5:'5',M15:'15',M30:'30',H1:'60',H2:'120',H3:'180',H4:'240',D1:'D',W1:'W',MN1:'M'}

export type EventBar={time:number;high:number;low:number;open:number;close:number}
export function validBars(bars:EventBar[],now=Date.now()){
 return bars.length>300&&bars.every((b,i)=>Number.isSafeInteger(b.time)&&b.time>0&&b.time<=now&&
   (!i||bars[i-1].time<b.time)&&[b.open,b.high,b.low,b.close].every(Number.isFinite)&&
   b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close))
}
export function readEvents(labels:unknown,bars:EventBar[],counts:number[]){
 if(!Array.isArray(labels)||counts.length!==10||!validBars(bars))return null
 const prefix='PPFXOUT#events:'
 const raw=[...labels].reverse().find(x=>typeof x?.text==='string'&&x.text.startsWith(prefix))?.text.slice(prefix.length)
 if(typeof raw!=='string')return null
 const times=new Map(bars.map((b,i)=>[b.time,i]))
 const totals=Array(10).fill(0)
 const events:{index:number;model:number;dir:number;variant:string}[]=[]
 for(const row of raw?raw.split(';'):[]){
   if(!/^([0-9]|1[0-3]),-?1,\d+$/.test(row))return null
   const [slot,dir,time]=row.split(',').map(Number)
   const index=times.get(time)
   if(index===undefined||index<300)return null
   const model=slots[slot]
   totals[model-1]++
   events.push({index,model,dir,variant:slot<6?'':slot%2?'B':'A'})
 }
 return totals.every((n,i)=>counts[i]===n)?events:null
}
