import {sbtFeed} from '../../utils/sbtMarket';

export function venueFor(ticker:string,market:string,binance?:string){
  if(binance)return 'BINANCE:'+binance;
  return ['forex','energy','metals','indices','commodities'].includes(market)?sbtFeed(ticker):'';
}
export function replayTf(text:string){
  const m=/^(\d+)(m|H)$/.exec(text);
  return m?String(+m[1]*(m[2]==='H'?60:1)):text;
}
// Practice evaluation on closed trades. Once breached, a loss limit stays breached.
export function challenge(closed:{exitTime:number;pnl:number}[],initial:number){
  let profit=0,day='',daily=0,worst=0,status='In progress';
  const days=new Set<string>();
  for(const t of closed){
    const d=new Date(t.exitTime).toISOString().slice(0,10);
    if(d!==day){daily=0;day=d}
    days.add(d);
    daily+=t.pnl;profit+=t.pnl;worst=Math.min(worst,daily);
    if(daily<=-.05*initial||profit<=-.1*initial)status='Failed';
  }
  if(status!=='Failed'&&profit>=initial*.08&&days.size>=3)status='Passed';
  return {status,days:days.size,worst:-100*worst/initial,progress:100*profit/initial};
}
