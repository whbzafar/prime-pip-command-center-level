import React,{useEffect,useState} from 'react'
import {FedPanel,useOdds,type Odds} from './FedPanel'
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
function market(b:Bank,o?:Odds|null){
 if(!o||b.code!=='USD'||b.stale||o.delayed||o.date!==b.next||Date.now()-o.asOf>7200000||Date.parse(o.date)+86400000<=Date.now())return null
 const prices=[o.cut,o.hold,o.hike],high=Math.max(...prices)
 return prices.filter(p=>p===high).length===1?{name:names[prices.indexOf(high)],percent:Number((100*high).toFixed(1))}:null
}
function outlook(b:Bank,o?:Odds|null){
 if(b.stale)return 'Awaiting update'
 const leader=market(b,o)
 if(leader)return leader.name+' '+leader.percent+'% · futures'
 if(b.forecast!==null)return direction(b.forecast-b.rows[0].rate)+' · forecast'
 return 'Forecast pending'
}
function Summary({b,o}:{b:Bank;o?:Odds|null}){
 const lead=market(b,o)
 const {metric:p,lo:low,above:rise}=inflationBenchmark(b)
 const jobs=b.jobs
 return <section className="pw-note" aria-label="Policy summary">
 <h4>Summary · {b.code}</h4>
 {lead&&o?<><p><b>{lead.percent}% {lead.name.toLowerCase()}</b> for {when(o.date)}. {lead.name==='Hold'?'No change leads.':'The leading move is 25 basis points.'} Cut {+(o.cut*100).toFixed(1)}%, hold {+(o.hold*100).toFixed(1)}%, hike {+(o.hike*100).toFixed(1)}%.</p>
 <small>PredictionMarketsPicks · {o.day} · Independent estimate from CME futures. Only three outcomes are priced here. Official FedWatch may differ.</small></>:<p>{b.stale?'Waiting for a verified rate.':b.forecast!==null?'The calendar points to '+pct(b.forecast)+' at the next meeting.':'No verified next-meeting estimate. Past results are shown separately.'}</p>}
 {p&&<p>{b.code==='USD'?'PCE':'Headline'} inflation was {pct(p.value)} year over year ({when(p.date)}). {rise?'Above the benchmark, persistent inflation can make a hike more likely.':p.value<low?'Below the benchmark, persistent weakness can support a cut.':'This is within the benchmark. Inflation alone gives no clear direction.'}</p>}
 {jobs&&jobs.previous!==null&&<p>Unemployment {jobs.value===jobs.previous?'held at '+pct(jobs.value):'moved from '+pct(jobs.previous)+' to '+pct(jobs.value)}. {jobs.value<jobs.previous?'A resilient jobs market can reduce the urgency to cut.':jobs.value>jobs.previous?'A weakening jobs market can weigh against a hike.':'This reading adds little directional evidence.'}</p>}
 <p>Watch {b.watch.toLowerCase()}. These figures give context. They do not calculate the odds or establish the bank’s reasons.</p>
 <details><summary>Commissions & overnight costs</summary><p>A rate change does not automatically change a broker’s commission. Floating margin interest and overnight financing may change. For FX, check both currencies, the trade direction and your broker’s swap schedule.</p></details>
 </section>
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
function historicalLeader(b:Bank){
 const total=b.counts.reduce((a,x)=>a+x,0),high=Math.max(...b.counts)
 return total<10||b.counts.filter(x=>x===high).length>1?null:b.counts.indexOf(high)
}
function inflationBenchmark(b:Bank){
 const c=b.code
 const metric=c==='USD'?b.pce:b.cpi
 const unit=c==='USD'?'PCE':c==='EUR'?'HICP':'CPI'
 const [lo,hi]=c==='CHF'?[0,2]:c==='AUD'?[2,3]:c==='CAD'||c==='NZD'?[1,3]:[2,2]
 const above=metric&&(metric.value>hi||c==='CHF'&&metric.value===2)
 const below=metric&&metric.value<lo
 return {metric,unit,lo,hi,above,below}
}
const urduMoves=['شرح سود کم کرنا','شرح سود برقرار رکھنا','شرح سود بڑھانا']
const urduWatch:Record<string,string>={
 USD:'ملازمتیں اور بنیادی PCE مہنگائی',
 EUR:'خدمات کی مہنگائی اور اجرتوں میں اضافہ',
 GBP:'تنخواہوں اور خدمات کی قیمتوں میں اضافہ',
 JPY:'تنخواہوں کے معاہدے اور بنیادی مہنگائی',
 CAD:'بنیادی مہنگائی اور طلب کا دباؤ',
 AUD:'بنیادی مہنگائی (Trimmed Mean) اور ملازمتوں کی طلب',
 NZD:'ملکی مہنگائی اور معیشت کی کم استعمال ہونے والی صلاحیت',
 CHF:'فرانک کی مضبوطی اور درآمدی مہنگائی'
}
// Use the same bank snapshot, inflation benchmark and outlook rules as the English panel.
// History is a frequency, not a forecast; inflation and jobs are context, not a scoring model.
function buildUrduSummary(b:Bank,o?:Odds|null):string[]{
 const [last,prev]=b.rows
 const total=b.counts.reduce((a,x)=>a+x,0)
 const {metric,unit,lo,hi,above,below}=inflationBenchmark(b)
 const lines:string[]=[]
 const lead=market(b,o)
 if(b.stale||!last){
   lines.push(b.conflict?'شرح سود کے ذرائع میں فرق ہے۔ تازہ تصدیق تک اگلے فیصلے کا اندازہ نہیں دیا جا سکتا۔':b.waiting?'مرکزی بینک کے تازہ فیصلے کا انتظار ہے۔ ابھی اگلے فیصلے کے بارے میں نتیجہ نہیں نکالا جا سکتا۔':'شرح سود کی تازہ تصدیق دستیاب نہیں، اس لیے اگلے فیصلے کا اندازہ نہیں دیا جا سکتا۔')
 }else if(lead&&o){
   lines.push('موجودہ شرح سود '+rate(b)+' ہے۔ '+o.date+' کے اجلاس کے لیے فیوچرز کے مطابق سب سے زیادہ امکان '+urduMoves[names.indexOf(lead.name)]+' ہے ('+lead.percent+'٪)۔ یہ آزاد تخمینہ ہے، سرکاری فیڈ واچ کا عدد نہیں۔')
 }else if(b.forecast!==null){
   const move=urduMoves[1+Math.sign(b.forecast-last.rate)]
   lines.push('موجودہ شرح سود '+rate(b)+' ہے۔ کیلنڈر میں اگلی شرح سود '+(b.low!==null?'کی بالائی حد کا':'کا')+' اندازہ '+pct(b.forecast)+' ہے، یعنی '+move+'۔ یہ صرف اندازہ ہے، حتمی فیصلہ نہیں۔')
 }else{
   const leader=historicalLeader(b)
   const start='موجودہ شرح سود '+rate(b)+' ہے۔ اگلے فیصلے کا کیلنڈر اندازہ ابھی دستیاب نہیں۔'
   if(total&&prev){
     const previousMove=last.rate>prev.rate?'شرح بڑھائی گئی تھی':last.rate<prev.rate?'شرح کم کی گئی تھی':'شرح برقرار رکھی گئی تھی'
     const history='پچھلی بار '+previousMove+'۔ ماضی میں ایسے '+total+' مواقع کے بعد '+b.counts[0]+' بار شرح کم ہوئی، '+b.counts[1]+' بار برقرار رہی اور '+b.counts[2]+' بار بڑھی۔'
     lines.push(start+' '+history+' '+(leader!==null?'تاریخی رجحان: '+urduMoves[leader]+'۔':'تاریخ سے بھی واضح رجحان نہیں ملتا۔')+' یہ صرف پرانا ریکارڈ ہے، مارکیٹ کی پیش گوئی نہیں۔')
   }else lines.push(start+' موازنہ کرنے کے لیے کافی تاریخی فیصلے نہیں ہیں۔')
 }
 const target=b.code==='CHF'?'قیمتوں کے استحکام کے لیے مہنگائی 0% یا اس سے زیادہ اور 2% سے کم ہونی چاہیے':lo===hi?'ہدف '+hi+'% ہے':'ہدف '+lo+'% سے '+hi+'% ہے'
 let inflation=metric?unit+' کے مطابق سالانہ مہنگائی '+pct(metric.value)+' ہے، جبکہ '+target+'۔ '+(above?'مہنگائی زیادہ ہے، اس لیے شرح سود کم کرنا مشکل ہو سکتا ہے یا اضافے کا دباؤ بڑھ سکتا ہے۔':below?'مہنگائی ہدف سے کم ہے؛ اگر معیشت بھی کمزور ہو تو شرح سود کم کرنے کی گنجائش بن سکتی ہے۔':'مہنگائی ہدف کے مطابق ہے؛ اگلا فیصلہ مزید معاشی ڈیٹا پر منحصر ہے۔'):'حالیہ '+unit+' مہنگائی کا ڈیٹا دستیاب نہیں، اس لیے ہدف سے موازنہ نہیں ہو سکتا۔'
 if(metric&&metric.previous!==null)inflation+=' پچھلی رپورٹ میں یہ '+pct(metric.previous)+' تھی۔'
 if(b.core)inflation+=' بنیادی مہنگائی '+pct(b.core.value)+' ہے۔'
 lines.push(inflation)
 const jobs=b.jobs
 let employment=jobs?'بے روزگاری '+pct(jobs.value)+' ہے۔ ':'بے روزگاری کا تازہ ڈیٹا دستیاب نہیں۔ '
 if(jobs&&jobs.previous!==null){
   employment+=jobs.value>jobs.previous?'پہلے '+pct(jobs.previous)+' تھی؛ بے روزگاری بڑھنے سے شرح سود کم کرنے کی گنجائش بن سکتی ہے۔ ':jobs.value<jobs.previous?'پہلے '+pct(jobs.previous)+' تھی؛ بے روزگاری کم ہونے سے شرح سود کم کرنے کا دباؤ کم ہو سکتا ہے۔ ':'پہلے بھی اتنی ہی تھی؛ کوئی تبدیلی نہیں۔ '
 }
 employment+='اب '+(urduWatch[b.code]??'مہنگائی اور روزگار')+' پر نظر رکھیں۔'
 lines.push(employment)
 return lines
}
function UrduSummary({b,cached,partial,o}:{b:Bank;o?:Odds|null;cached:boolean;partial:boolean}){
 return <section className="pw-note" lang="ur" dir="rtl" style={{textAlign:'right',borderInlineStart:'3px solid #79e8de',fontFamily:'"Noto Naskh Arabic","Noto Sans Arabic",Arial,system-ui,sans-serif'}}>
 <h4 style={{color:'#79e8de',fontSize:18,lineHeight:1.8}}>آسان اردو میں خلاصہ</h4>
 {(cached||partial)&&<p role="status" style={{fontSize:14,lineHeight:1.9}}>{cached?'تازہ ڈیٹا حاصل نہیں ہو سکا؛ پچھلا ریکارڈ دکھایا جا رہا ہے۔':'کچھ ذرائع کی تازہ معلومات کی مکمل تصدیق نہیں ہو سکی۔'}</p>}
 {buildUrduSummary(b,o).map((line,i)=><p key={i} style={{fontSize:14,lineHeight:1.95}}>{line}</p>)}
 <small>یہ معاشی ڈیٹا کی وضاحت ہے، مرکزی بینک کے اگلے فیصلے کی ضمانت نہیں۔</small>
 </section>
}

function Drivers({b}:{b:Bank}){
 const c=b.code
 const {metric,unit,lo,hi,above,below}=inflationBenchmark(b)
 const goal=c==='CHF'?'Price stability · 0% to below 2%':lo===hi?'Target · 2%':'Target band · '+lo+'–'+hi+'% (midpoint '+(lo+hi)/2+'%)'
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
function Details({b,o,cached,partial}:{b:Bank;cached:boolean;partial:boolean;key?:string;o?:Odds|null}){
 const [last,prev]=b.rows,total=b.counts.reduce((a,x)=>a+x,0)
 return <div className="pw-detail"><div>
 <a target="_blank" rel="noreferrer" href={b.url}>{b.name} ↗</a>
 <h3>{rate(b)}</h3><p>{b.low!==null?'Fed funds target range':b.label}</p>
 {last&&<p>Announced {when(last.date)} {prev&&' · '+change(last.rate-prev.rate)}</p>}
 <UrduSummary b={b} o={o} cached={cached} partial={partial}/>
 <Summary b={b} o={o}/>
 <div className="pw-note"><small>Next decision · {b.next?when(b.next):'Date pending'}</small>
 <h4>{outlook(b,o)}</h4>
 {b.stale?<p>{b.conflict?'Sources disagree. Check the bank before using this rate.':b.waiting?'Waiting for the latest decision.':'No recent rate verified.'}</p>:b.forecast!==null?<p>Calendar forecast {pct(b.forecast)} versus {pct(last.rate)} now. {change(b.forecast-last.rate)}.</p>:<p>Historical comparison only. {total&&prev?'After a '+direction(last.rate-prev.rate).toLowerCase()+', these were the next recorded outcomes in '+total+' past cases.':'Too few comparable decisions.'}</p>}
 {!b.stale&&total>0&&b.forecast===null&&<><div className="pw-bars">{b.counts.map((n,i)=><i key={i} style={{flex:n}}/>)}</div>
 <div className="pw-line">{b.counts.map((n,i)=><span key={i}>{names[i]} {n}</span>)}</div><small>Historical counts only. These are not market odds.</small></>}
 </div>
 <Drivers b={b}/><h4>Recent changes</h4>
 {[b.cpi,b.jobs].map((x,i)=><p key={i}>{i?'Unemployment':'Inflation YoY'} · {x?<><b>{pct(x.value)}</b>{x.previous!==null?' vs '+pct(x.previous):''} <small>· {when(x.date)}</small><br/>
 {x.previous!==null&&x.value!==x.previous?(i?x.value>x.previous?'Rising unemployment can support a cut.':'A tighter labour market can reduce pressure to cut.':x.value>x.previous?'Rising inflation can favour higher rates.':'Cooling inflation can give room to ease.'):''}</>:'Recent data unavailable'}</p>)}
 <p>Also watch · {b.watch}.</p>
 </div><History bank={b}/></div>
}
let lastBoard:Board|undefined
export function PolicyWatch(){
 const [board,set]=useState<Board|undefined>(()=>lastBoard&&Date.now()-lastBoard.checked<60000?lastBoard:undefined),[error,fail]=useState(false),[code,select]=useState('USD'),[loading,busy]=useState(false)
 const [yields,show]=useState(false)
 const [version,reload]=useState(0)
 const odds=useOdds(version)
 const o=error?null:odds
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
       if(!controller.signal.aborted){lastBoard=j.data;set(j.data);fail(false)}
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
 <strong>{b.code}</strong><b>{rate(b)}</b><span>{outlook(b,o)}</span><small>{b.next?when(b.next):'Date pending'}</small></button>)}</div>
 {selected&&board&&<Details o={o} key={selected.code} b={selected} cached={error} partial={board.delayed||!board.calendarAt||board.checked-board.calendarAt>1800000}/>}
 <details><summary>How to read the outlook & sources</summary>
 <p>Forecast compares the next published calendar estimate with the current benchmark. Current US futures pricing takes priority when meeting dates agree. History counts subsequent outcomes after similar moves. Gaps above 130 days are excluded. Inflation and jobs are context, not inputs to the historical count or a statement of the bank’s reasoning.</p>
 <p>Announcement dates in UTC. Schedules can change. 100 basis points (bp) = 1 percentage point. The USD tab shows futures pricing separately and uses a separate source.</p>
 </details>
 <p>Sources · <a href="https://interestratedecision.com/" target="_blank" rel="noreferrer">InterestRateDecision.com</a> · decisions and dates {board?.archiveAsOf?'as of '+new Date(board.archiveAsOf).toISOString().slice(0,10):''} · <a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noreferrer">TradingView calendar</a> · latest releases and estimates.</p>
 </>}</section>{!yields&&code==='USD'&&<FedPanel odds={board?.banks.find(b=>b.code==="USD")?.next===o?.date?o:null}/>}</>
}
