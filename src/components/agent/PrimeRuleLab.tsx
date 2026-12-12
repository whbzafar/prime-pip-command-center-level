
import React,{useRef,useState} from 'react';
import {Code2,FlaskConical} from 'lucide-react';
import type {StudioRequest} from '../../utils/primeIntent';
import {agentApi} from '../../utils/agentCloud';
import {getStoredUser} from '../../utils/authClient';
import {buildEvent} from './BuildStage';
import type {evaluateHypothesis} from '../../../server/agent/primeResearch';

type Study=ReturnType<typeof evaluateHypothesis>&{feed:string;stale?:boolean};
const date=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const showR=(n:number|null)=>n==null?'—':n.toFixed(2)+'R';
export default function PrimeRuleLab({request,close}:{request:StudioRequest;close:()=>void}){
  const account=useRef(getStoredUser()?.id);
  const [family,select]=useState(/rsi/i.test(request.query||'')?'RSI':/breakout/i.test(request.query||'')?'Breakout':'EMA');
  const [side,direction]=useState('long');
  const [busy,wait]=useState(false),[error,fail]=useState(''),[report,setReport]=useState<Study>();
  const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    const fields=new FormData(e.currentTarget);
    const num=(k:string)=>Number(fields.get(k));
    const long=side==='long';
    const entry=family==='EMA'?{type:long?'ema_cross_up':'ema_cross_down',fast:num('a'),slow:num('b')}:
      family==='RSI'?{type:long?'rsi_below':'rsi_above',period:num('a'),level:num('b')}:
      {type:long?'breakout_high':'breakout_low',lookback:num('a')};
    setReport(undefined);fail('');
    if(family==='EMA'&&num('a')>=num('b')){fail('The fast EMA needs a shorter period than the slow EMA.');return;}
    wait(true);
    try{
      const result=await agentApi('/workspace/research',{kind:'test',symbol:String(fields.get('market')).trim(),cost:num('cost'),
        rule:{name:[family,side,num('a'),family==='Breakout'?'':num('b')].join(' ').trim(),direction:side,entry:[entry],stop:{atrPeriod:14,atrMult:num('stop')},targetR:num('target'),maxBars:num('bars')}});
      setReport(result);
    }catch(e:any){fail(e.message);}finally{wait(false);}
  };
  const exportRule=async()=>{
    if(!report)return;
    wait(true);fail('');
    try{
      const files=await Promise.all((['pine','mql5'] as const).map(async target=>{
        const r=await agentApi('/export',{rule:report.rule,target});
        return {name:r.filename,content:r.code,lang:target};
      }));
      if(getStoredUser()?.id!==account.current)return;
      buildEvent({id:crypto.randomUUID(),title:report.rule.name,kind:'indicator',files,view:'code',
        steps:[{text:report.feed+' · H1 simulation',state:'ok'}],summary:['Draft for review. Verify the exported logic in a demo environment.']});
      close();
    }catch(e:any){fail(e.message);}finally{wait(false);}
  };
  return <div className="pa-rule">
    <p>Test one hypothesis on closed H1 candles. Each test starts from scratch. R is the amount risked in the simulation.</p>
    <form onSubmit={submit} onChange={()=>{fail('');setReport(undefined);}}>
      <fieldset disabled={busy}>
        <label>Market<input name="market" aria-label="Test market" defaultValue={request.symbol||'EURUSD'} required maxLength={15}/></label>
        <label>Entry rule<select value={family} onChange={e=>select(e.target.value)}><option value="EMA">EMA crossover</option><option value="RSI">RSI threshold</option><option>Breakout</option></select></label>
        <label>Direction<select value={side} onChange={e=>direction(e.target.value)}><option value="long">Long</option><option value="short">Short</option></select></label>
        <label>{family==='EMA'?'Fast period':family==='RSI'?'RSI period':'Lookback'}<input type="number" key={family} name="a" min="2" max="100" defaultValue={family==='EMA'?12:family==='RSI'?14:20} required/></label>
        {family!=='Breakout'&&<label>{family==='EMA'?'Slow period':side==='long'?'Below':'Above'}<input key={family+side} type="number" name="b" min="1" max={family==='EMA'?200:99} defaultValue={family==='EMA'?26:side==='long'?30:70} required/></label>}
        <label>Stop × ATR(14)<input name="stop" type="number" min=".2" max="20" step=".1" defaultValue="1.5" required/></label>
        <label>Target in R<input type="number" name="target" min=".2" max="20" step=".1" defaultValue="2" required/></label>
        <label>Max candles<input type="number" name="bars" min="1" max="200" defaultValue="24" required/></label>
        <label>Cost per trade in R<input name="cost" type="number" min="0" max="1" step=".01" defaultValue=".05" required/></label>
      </fieldset>
      <div className="pa-actions"><button disabled={busy}><FlaskConical/>{busy?'Working…':'Test my rule'}</button></div>
    </form>
    {error&&<p role="alert">{error}</p>}
    {report&&<div className="pa-output">
      <h3>{report.feed} · {report.bars} H1 candles</h3>
      {report.stale&&<p>Scanner snapshot flagged as stale. Review the history dates below.</p>}
      <p>First 70% and last 30% tested separately. Four additional windows show how results varied over time. Last column doubles the assumed trading cost.</p>
      <table><thead><tr><th>Period · UTC</th><th>Trades</th><th>Avg</th><th>2× cost</th></tr></thead><tbody>
        {[report.train,report.holdout,...report.periods].map((p,i)=><tr key={i}><td>{['Training','Held out'][i]||'Window '+(i-1)}<small>{date(p.from)} – {date(p.to)}</small></td>
        <td>{p.stats.trades}</td><td>{showR(p.stats.avgR)}</td><td>{showR(p.stressR)}</td></tr>)}
      </tbody></table>
      <div className="pa-held"><h4>Held-out results</h4>
        <p>{report.holdout.stats.winRate??'—'}% wins · {showR(report.holdout.stats.maxDrawdownR)} maximum drawdown</p>
        <p>{report.holdout.stats.trades<20?'Too few trades for a reliable estimate.':(report.holdout.stats.avgR||0)<=0?'The rule lost money or broke even on held-out data.':(report.holdout.stressR||0)<=0?'The positive average disappeared at twice the cost.':'Test on a different market and an untouched date range before drawing conclusions.'}</p>
      </div>
      <p>Next-bar open. Stop counted first on ties. Repeated tuning on these dates reduces the value of the held-out test. Historical simulation only.</p>
      <div className="pa-actions"><button disabled={busy} onClick={exportRule}><Code2/>Review Pine & MT5 code</button></div>
    </div>}
  </div>;
}
