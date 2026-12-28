import React,{useEffect,useState} from 'react'
import {FedPanel} from './FedPanel'
import type {loadPolicy} from '../../server/macro/policyWatch'
import './policyWatch.css'

type Board=Awaited<ReturnType<typeof loadPolicy>>&{calendarAt:number}
type Bank=Board['banks'][number]
const BondHistory=React.lazy(()=>import('./BondHistory'))
const names=['Cut','Hold','Hike']
const pct=(v:number)=>v.toFixed(2)+'%'
const direction=(v:number)=>names[1+Math.sign(v)]
const bp=(x:number)=>Math.round(x*100)
const change=(x:number)=>bp(x)===0?'Hold':(x>0?'+':'')+bp(x)+' bp'
const when=(s:string)=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const rate=(b:Bank)=>!b.rows.length?'—':(b.low===null?'':b.low.toFixed(2)+'–')+pct(b.rows[0].rate)
function outlook(b:Bank){
 if(b.stale)return 'Awaiting update'
 if(b.forecast!==null)return direction(b.forecast-b.rows[0].rate)+' · forecast'
 const total=b.counts.reduce((a,x)=>a+x,0),high=Math.max(...b.counts)
 if(total<10||b.counts.filter(x=>x===high).length>1)return 'No clear signal'
 return names[b.counts.indexOf(high)]+' · history'
}
function History({bank}:{bank:Bank}){
 const [years,span]=useState(5)
 const rows=bank.rows.filter(r=>!years||Date.now()-Date.parse(r.date)<=years*365.25*86400000)
 const plot=rows.slice().reverse(),values=plot.map(r=>r.rate)
 const min=Math.min(...values),max=Math.max(...values)
 const start=Date.parse(plot[0]?.date),duration=Date.parse(rows[0]?.date)-start
 const y=(v:number)=>max===min?72:128-112*(v-min)/(max-min)
 return <div className="pw-history">
 <div className="pw-line"><h4>Decision history</h4><div>{[1,5,0].map(n=><button key={n} aria-pressed={n===years} onClick={()=>span(n)}>{n?n+'Y':'All'}</button>)}</div></div>
 {duration>0&&<><svg role="img" aria-label={'Policy rate over time from '+when(plot[0].date)+' to '+when(rows[0].date)} viewBox="0 0 500 150">
 {[...new Set([min,(max+min)/2,max])].map(x=><g key={x}><text x="0" y={y(x)+5} fill="#bdd4ee" fontSize="14">{pct(x)}</text><path d={'M64 '+y(x)+'H498'} stroke="#90a8d13d" strokeDasharray="4 5"/></g>)}
 <path d={plot.map((r,i)=>(i?'H':'M')+(64+432*(Date.parse(r.date)-start)/duration)+(i?'V':' ')+y(r.rate)).join(' ')} fill="none" stroke="#5ce5d7" strokeWidth={2.5}/></svg>
 <div className="pw-line"><small>{when(plot[0].date)}</small><small>{when(rows[0].date)}</small></div></>}
 <div className="pw-scroll" tabIndex={0}><table><thead><tr><th>Decision · UTC</th><th>Rate</th><th>Change</th></tr></thead>
 <tbody>{rows.map((r,i)=><tr key={r.date}><td>{when(r.date)}</td><td>{pct(r.rate)}</td><td>{bank.rows[i+1]?change(r.rate-bank.rows[i+1].rate):'—'}</td></tr>)}</tbody></table></div>
 <small>{rows.length} records · Change vs previous listed rate. Some meetings may be missing. {bank.code==='USD'?'History uses the upper bound.':''}</small>
 </div>
}
function Drivers({b}:{b:Bank}){
 const c=b.code
 const metric=c==='USD'?b.pce:b.cpi
 const unit=c==='USD'?'PCE':c==='EUR'?'HICP':'CPI'
 const [lo,hi]=c==='CHF'?[0,2]:c==='AUD'?[2,3]:c==='CAD'||c==='NZD'?[1,3]:[2,2]
 const goal=c==='CHF'?'Price stability · 0% to below 2%':lo===hi?'Target · 2%':'Target band · '+lo+'–'+hi+'% (midpoint '+(lo+hi)/2+'%)'
 const above=metric&&(metric.value>hi||c==='CHF'&&metric.value===2)
 const below=metric&&metric.value<lo
 return <section className="pw-note">
 <h4>What moves the policy rate?</h4>
 <strong>{unit} inflation · {goal}</strong>
 {metric?<p>Latest YoY · {pct(metric.value)} on {when(metric.date)}. {above?'Above the benchmark. Persistent price pressure can delay cuts or favour a hike.':below?'Below the benchmark. If demand is weak, easing becomes more plausible.':'At the target or inside its range. Look for persistence and labour-market changes.'}</p>:<p>Recent {unit} release unavailable. No target comparison.</p>}
 {b.core&&<p>Core inflation · {pct(b.core.value)} YoY on {when(b.core.date)}. Persistent underlying inflation can keep rates elevated.</p>}
 <p><b>Upward pressure</b> · Faster wage growth, resilient demand or rising import costs can push prices higher.</p>
 <p><b>Downward pressure</b> · Rising unemployment, weaker spending or tighter credit can reduce demand.</p>
 <small>Medium-term benchmarks, not automatic triggers. A single release cannot determine the next decision. Dates refer to releases.</small>
 </section>
}
function Details({b}:{b:Bank;key?:string}){
 const [last,prev]=b.rows,total=b.counts.reduce((a,x)=>a+x,0)
 return <div className="pw-detail"><div>
 <a target="_blank" rel="noreferrer" href={b.url}>{b.name} ↗</a>
 <h3>{rate(b)}</h3><p>{b.low!==null?'Fed funds target range':b.label}</p>
 {last&&<p>Announced {when(last.date)} {prev&&' · '+change(last.rate-prev.rate)}</p>}
 <div className="pw-note"><small>Next decision · {b.next?when(b.next):'Date pending'}</small>
 <h4>{outlook(b)}</h4>
 {b.stale?<p>{b.conflict?'Sources disagree. Check the bank before using this rate.':b.waiting?'Waiting for the latest decision.':'No recent rate verified.'}</p>:b.forecast!==null?<p>Calendar forecast {pct(b.forecast)} versus {pct(last.rate)} now. {change(b.forecast-last.rate)}.</p>:<p>No calendar forecast yet. {total&&prev?'After a '+direction(last.rate-prev.rate).toLowerCase()+', these were the next recorded outcomes in '+total+' past cases.':'Too few comparable decisions.'}</p>}
 {!b.stale&&total>0&&b.forecast===null&&<><div className="pw-bars">{b.counts.map((n,i)=><i key={i} style={{flex:n}}/>)}</div>
 <div className="pw-line">{b.counts.map((n,i)=><span key={i}>{names[i]} {n}</span>)}</div><small>Historical counts only. These are not market odds.</small></>}
 </div>
 <Drivers b={b}/><h4>Recent changes</h4>
 {[b.cpi,b.jobs].map((x,i)=><p key={i}>{i?'Unemployment':'Inflation YoY'} · {x?<><b>{pct(x.value)}</b>{x.previous!==null?' vs '+pct(x.previous):''} <small>· {when(x.date)}</small><br/>
 {x.previous!==null&&x.value!==x.previous?(i?x.value>x.previous?'Rising unemployment can support a cut.':'A tighter labour market can reduce pressure to cut.':x.value>x.previous?'Rising inflation can favour higher rates.':'Cooling inflation can give room to ease.'):''}</>:'Recent data unavailable'}</p>)}
 <p>Also watch · {b.watch}.</p>
 </div><History bank={b}/></div>
}
export function PolicyWatch(){
 const [board,set]=useState<Board>(),[error,fail]=useState(false),[code,select]=useState('USD'),[loading,busy]=useState(false)
 const [yields,show]=useState(false)
 const [version,reload]=useState(0)
 useEffect(()=>{
   const controller=new AbortController()
   let running=false
   async function load(){
     if(document.hidden||running)return
     running=true;busy(true)
     try{
       const r=await fetch('/api/macro/policy-watch',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'})
       const j=await r.json()
       if(!r.ok||j.data?.banks?.length!==8||!j.data.banks.some((x:Bank)=>x.rows.length))throw Error()
       if(!controller.signal.aborted){set(j.data);fail(false)}
     }catch{if(!controller.signal.aborted)fail(true)}finally{running=false;if(!controller.signal.aborted)busy(false)}
   }
   void load()
   const timer=setInterval(load,60000)
   document.addEventListener('visibilitychange',load)
   return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',load)}
 },[version])
 const selected=board?.banks.find(b=>b.code===code)
 return <><section className="pw">
 <div className="pw-line"><div><small>Scenario Lab / Monetary policy</small><h3>{yields?'Government bond yields':'Central bank rates'}</h3></div><button disabled={loading} onClick={()=>reload(v=>v+1)}>{loading?'Checking…':'Refresh'}</button></div>
 <div className="pw-line" style={{justifyContent:'flex-start'}}><button aria-pressed={!yields} onClick={()=>show(false)}>Policy rates</button><button aria-pressed={yields} onClick={()=>show(true)}>Yields</button></div>
 <p>{yields?'Choose a currency to inspect its yield curve and historical trend.':'Latest announced rates · Select a currency for its history and next meeting. Changes may take effect later.'}</p>
 {board&&!yields&&<small>Checked {new Date(board.checked).toLocaleString()} · Checks every minute while visible</small>}
 {error&&!yields&&<p role="alert">Refresh failed. {board?'Showing the previous snapshot.':'Retry shortly.'}</p>}
 {board&&!yields&&(board.delayed||!board.calendarAt||board.checked-board.calendarAt>1800000)&&<p role="status">Partial update · {board.delayed?'Archive pending or delayed. ':''}{!board.calendarAt||board.checked-board.calendarAt>1800000?'Calendar refresh unconfirmed.':''}</p>}
 {yields?<><div className="pw-currencies" style={{margin:'16px 0'}}>{['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF'].map(c=><button key={c} aria-pressed={code===c} onClick={()=>select(c)}>{c}</button>)}</div>
 <React.Suspense fallback={<p>Opening yields…</p>}><BondHistory key={code} code={code} version={version}/></React.Suspense></>:<>
 <div className="pw-grid">{board?.banks.map(b=><button key={b.code} aria-pressed={code===b.code} onClick={()=>select(b.code)}>
 <strong>{b.code}</strong><b>{rate(b)}</b><span>{outlook(b)}</span><small>{b.next?when(b.next):'Date pending'}</small></button>)}</div>
 {selected&&<Details key={selected.code} b={selected}/>}
 <details><summary>How to read the outlook & sources</summary>
 <p>Forecast compares the next published calendar estimate with the current benchmark. Without one, history shows the most frequent next move after the same direction at that bank. Ties and fewer than 10 cases have no signal. Gaps above 130 days are excluded. Inflation and jobs are context, not inputs to the historical count or a statement of the bank’s reasoning.</p>
 <p>Announcement dates in UTC. Schedules can change. 100 basis points (bp) = 1 percentage point. The USD tab shows futures pricing separately and uses a separate source.</p>
 </details>
 <p>Sources · <a href="https://interestratedecision.com/" target="_blank" rel="noreferrer">InterestRateDecision.com</a> · decisions and dates {board?.archiveAsOf?'as of '+new Date(board.archiveAsOf).toISOString().slice(0,10):''} · <a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noreferrer">TradingView calendar</a> · latest releases and estimates.</p>
 </>}</section>{!yields&&code==='USD'&&<FedPanel/>}</>
}
