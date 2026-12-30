import type {OHLCV} from '@luxalgo/vela'
const windows=new Map<string,{at:number;bars:OHLCV[]}>()
export function rememberWindow(key:string,bars:OHLCV[]){
 if(bars.length<300)return
 const prev=windows.get(key)
 if(prev&&Date.now()-prev.at<30000&&prev.bars.length>bars.length&&prev.bars.at(-1)!.time>=bars.at(-1)!.time)return
 windows.delete(key)
 windows.set(key,{at:Date.now(),bars})
 if(windows.size>10)windows.delete(windows.keys().next().value!)
}
export function readWindow(key:string,count:number){
 const entry=windows.get(key)
 if(count<300||!entry||entry.bars.length<count||Date.now()-entry.at>=30000)return
 return {at:entry.at,bars:entry.bars.slice(-count).map(b=>({...b}))}
}
