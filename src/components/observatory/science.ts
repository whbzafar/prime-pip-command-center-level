import type {Trade} from '../../types'

export const worlds = [
  ['Mercury',87.97,0xbab2aa], ['Venus',224.7,0xfec788], ['Earth',365.256,0x599fff],
  ['Mars',686.98,0xe88354], ['Jupiter',4332.59,0xefbd96], ['Saturn',10759.22,0xffe2aa],
  ['Uranus',30688.5,0x88e6ea], ['Neptune',60182,0x5471fa],
] as const
export const angle=(days:number,period:number)=>360*((days%period)/period)
export const myJournal=(owner:string|undefined,trades:Trade[])=>owner?trades.filter(t=>t.userId===owner&&!!t.date)
  .sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)):[]
export interface Sample{at:number;speed:number;source:string;density:number}
export function observations(raw:unknown,now:number):Sample[]{
  if(!Array.isArray(raw))return []
  const valid:Sample[]=[]
  for(const row of raw){
    if(!row?.active||row.active!==true||row.overall_quality!==0||typeof row.source!=='string'||!Number.isFinite(row.proton_speed)||row.proton_speed<=0||!Number.isFinite(row.proton_density)||row.proton_density<0)continue
    const at=Date.parse(String(row.time_tag).replace(/Z?$/,'Z'))
    if(Number.isFinite(at)&&at<=now&&now-at<86400000)valid.push({at,source:row.source,speed:row.proton_speed,density:row.proton_density})
  }
  return valid.sort((a,b)=>a.at-b.at).slice(-60)
}
export const places=['Shadow','Galaxy','Orbits','Time cube'] as const
export type View=typeof places[number]
