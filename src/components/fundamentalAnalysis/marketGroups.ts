import type { AssetResult } from './types';

export type Reading = Pick<AssetResult,'symbol'|'name'|'score'|'confidence'|'updatedAt'|'assetClass'|'summary'|'meta'|'topDrivers'>;
export type Group = { id:string; title:string; rows:Reading[]; positive:number; negative:number };
const PLACES: Record<string,string> = {PK:'Pakistan',US:'United States',EU:'Europe',ASIA:'Asia',GLOBAL:'Global'};
/** "STOCKS" and "PK" are codes; people read "Stocks" and "Pakistan". */
export const groupTitle = (raw:string) => PLACES[raw] || (/^[A-Z]{4,}$/.test(raw) ? raw[0]+raw.slice(1).toLowerCase() : raw);
export const validTime = (iso: string, now:number) => {
  const age = now - Date.parse(iso);
  return age >= -60_000 && age <= 15 * 60_000;
};

// Only accept dated model observations. A model computation date is not a price tick.
export function marketGroups(assets:Reading[], now:number) {
  const groups = new Map<string,Group>();
  const symbols = new Set<string>();
  let excluded=0;
  for (const a of assets) {
    if (!a?.symbol || symbols.has(a.symbol) || !validTime(a.updatedAt,now) ||
      !Number.isFinite(a.score) || Math.abs(a.score!)>100 ||
      !Number.isFinite(a.confidence) || a.confidence<50 || a.confidence>100) {
      excluded++; continue;
    }
    symbols.add(a.symbol);
    const add=(kind:string,value:unknown)=>{
      if(typeof value!=='string'|| !value.trim() || value.length>80) return;
      const title=value.trim();
      const id=kind+' · '+title;
      let g=groups.get(id);
      if(!g){g={id,title:groupTitle(title),rows:[],positive:0,negative:0};groups.set(id,g)}
      g.rows.push(a);
      if(a.score!>0)g.positive++;
      if(a.score!<0)g.negative++;
    };
    add('Market',a.assetClass);
    if(a.assetClass==='STOCKS'){
      add('Sector',a.meta?.sector);add('Region',a.meta?.region);
    }
    const drivers=Array.isArray(a.topDrivers)?a.topDrivers.filter(d=>Number.isFinite(d?.impact)):[];
    const lead=drivers.slice().sort((x,y)=>Math.abs(y.impact)-Math.abs(x.impact))[0];
    if(lead?.impact)add('Driver',lead.pillar);
    if(drivers.some(d=>d.impact>0)&&drivers.some(d=>d.impact<0))add('Review','Opposing drivers');
  }
  const views=[...groups.values()].filter(g=>g.rows.length>=2)
    .sort((a,b)=>b.rows.length-a.rows.length||a.id.localeCompare(b.id));
  for(const g of views)g.rows.sort((a,b)=>b.score!-a.score!||a.symbol.localeCompare(b.symbol));
  return {views,excluded,accepted:symbols.size};
}
