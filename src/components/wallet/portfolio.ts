import type {Balance,Net} from '../../utils/walletBalance';

export type Watch = {id:string; label:string; net:Net; address:string};
export type Quotes = Record<string,Balance | null>;
export const networks:Net[]=['TRC20','ERC20','BEP20'];
export const identity = (w:Watch) => w.net+':'+(w.net==='TRC20'?w.address:w.address.toLowerCase());

export function readWatch(key:string):Watch[] {
  try {
    const items=JSON.parse(localStorage.getItem(key)||'[]');
    const seen=new Set<string>();
    return items.filter((w:Watch)=>{
      if(!w || !networks.includes(w.net) || typeof w.id!=='string' || typeof w.label!=='string' ||
         !(w.net==='TRC20'?/^T[1-9A-HJ-NP-Za-km-z]{33}$/:/^0x[0-9a-f]{40}$/i).test(w.address)) return false;
      const key=identity(w);
      if(seen.has(key))return false;
      seen.add(key);
      return true;
    }).slice(0,12);
  } catch { return []; }
}

export function summary(list:Watch[],prices:Quotes) {
  const rows=list.map(w=>prices[identity(w)]).filter((v):v is Balance=>!!v && Number.isFinite(v.usdt) && v.usdt>=0);
  return {count:rows.length, total:rows.length?rows.reduce((sum,r)=>sum+r.usdt,0):null,
    complete:rows.length===list.length && list.length>0, at:rows.length?Math.min(...rows.map(r=>r.at)):null};
}
