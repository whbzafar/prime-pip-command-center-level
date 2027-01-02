// Read only the chart's counter increments. No rendering data leaves the server.
const slots=[1,2,3,4,5,6,7,7,8,8,9,9,10,10]
export function observedScript(source:string,start:number){
 const signature=/^f_cnt\s*\(\s*int\s+slot\s*,\s*int\s+dir\s*,\s*int\s+d\s*\)\s*=>\s*(?:\/\/[^\n]*)?$/m
 if(!signature.test(source)||!Number.isSafeInteger(start)||!/^indicator\("/m.test(source))return null
 const instrumented=source.replace(signature,line=>[
   'var array<int> ppObserved = array.new<int>(14, 0)',line,
   '    if d > 0 and time >= '+start,
   '        array.set(ppObserved, slot, array.get(ppObserved, slot) + 1)'
 ].join('\n'))
 return instrumented+'\nif barstate.islast\n    label.new(bar_index, high, "PPFXOUT#counts:" + '+slots.map((_,i)=>'str.tostring(array.get(ppObserved, '+i+'))').join(' + "," + ')+')\n'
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
