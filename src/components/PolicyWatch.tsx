import React,{useEffect,useState} from 'react'
import {FedPanel,useOdds,type Odds} from './FedPanel'
import type {loadPolicy} from '../../server/macro/policyWatch'
import './policyWatch.css'
import {RateDrivers} from './RateDrivers'

type Board=Awaited<ReturnType<typeof loadPolicy>>&{calendarAt:number}
type Bank=Board['banks'][number]
const BondHistory=React.lazy(()=>import('./BondHistory'))
const names=['Cut','Hold','Hike']
const pct=(v:number)=>v.toFixed(2)+'%'
const direction=(v:number)=>names[1+Math.sign(v)]
const bp=(x:number)=>Math.round(x*100)
const change=(x:number)=>bp(x)===0?'Hold':(x>0?'+':'')+bp(x)+' bp'
const when=(s:string)=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const rate=(b:Bank)=>b.stale||!b.rows.length?'—':(b.low===null?'':b.low.toFixed(2)+'–')+pct(b.rows[0].rate)
export function validOdds(o:Odds,now=Date.now()){
 const values=[o.cut,o.hold,o.hike]
 const stamp=Date.parse(o.day)
 return values.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&Math.abs(o.cut+o.hold+o.hike-1)<=0.015&&
  !o.delayed&&Number.isFinite(o.asOf)&&o.asOf<=now+300000&&now-o.asOf<=7200000&&stamp<=o.asOf&&now-stamp<=172800000&&Date.parse(o.date)+86400000>now
}
function market(b:Bank,o?:Odds|null){
 if(!o||!validOdds(o)||b.code!=='USD'||b.stale||o.date!==b.next)return null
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
function inflationBenchmark(b:Bank){
 const c=b.code
 const metric=c==='USD'?b.pce:b.cpi
 const unit=c==='USD'?'PCE':c==='EUR'?'HICP':'CPI'
 const [lo,hi]=c==='CHF'?[0,2]:c==='AUD'?[2,3]:c==='CAD'||c==='NZD'?[1,3]:[2,2]
 const above=metric&&(metric.value>hi||c==='CHF'&&metric.value===2)
 const below=metric&&metric.value<lo
 return {metric,unit,lo,hi,above,below}
}
const urduMoves=['شرح میں کمی','شرح برقرار رہنے','شرح میں اضافے']
const urduWatch:Record<string,string>={
 USD:'روزگار اور خوراک و توانائی کے بغیر مہنگائی (بنیادی PCE)',
 EUR:'خدمات کی قیمتوں اور اجرتوں میں تبدیلی',
 GBP:'تنخواہوں اور خدمات کی قیمتوں میں تبدیلی',
 JPY:'اجرتوں کے نئے معاہدوں اور بنیادی مہنگائی',
 CAD:'بنیادی مہنگائی اور اشیا و خدمات کی طلب',
 AUD:'شدید اتار چڑھاؤ سے ہٹ کر مہنگائی (Trimmed Mean) اور ملازمتوں کی طلب',
 NZD:'ملکی مہنگائی اور معیشت میں پیداوار بڑھانے کی گنجائش',
 CHF:'سوئس فرانک کی قدر اور درآمدی قیمتوں'
}
const urduBanks:Record<string,string>={USD:'امریکی فیڈرل ریزرو',EUR:'یورپی مرکزی بینک',GBP:'بینک آف انگلینڈ',JPY:'بینک آف جاپان',CAD:'بینک آف کینیڈا',AUD:'ریزرو بینک آف آسٹریلیا',NZD:'ریزرو بینک آف نیوزی لینڈ',CHF:'سوئس نیشنل بینک'}
const isolate=(value:string)=>'\u2066'+value+'\u2069'
const amount=(v:number)=>isolate(pct(v))
const urDate=(iso:string)=>new Date(iso).toLocaleDateString('ur-PK',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
export function buildUrduSummary(b:Bank,o?:Odds|null):string[]{
 const [last,prev]=b.rows
 const {metric,unit,lo,hi,above,below}=inflationBenchmark(b)
 const lines:string[]=[]
 const lead=market(b,o)
 if(b.stale||!last){
   return [b.conflict?'شرح سود کے ذرائع میں اختلاف ہے۔ تصدیق تک شرح اور اگلے فیصلے کا اندازہ روک دیا گیا ہے۔':b.waiting?'نئے فیصلے کی تصدیق باقی ہے۔ پچھلی شرح کو موجودہ شرح نہ سمجھیں۔':'تازہ شرح کی تصدیق نہیں ہو سکی۔ اگلے فیصلے کا اندازہ دستیاب نہیں۔']
 }
 const action=!prev?'فیصلہ جاری کیا':last.rate===prev.rate?'شرح سود برقرار رکھی':'شرح سود میں '+Math.abs(bp(last.rate-prev.rate))+' بیسس پوائنٹس '+(last.rate>prev.rate?'کا اضافہ کیا':'کی کمی کی')
 const label=b.code==='USD'?(b.low===null?'ہدف کی بالائی حد':'شرح سود کی ہدفی حد'):b.code==='EUR'?'ڈپازٹ کی شرح':b.code==='JPY'?'رات بھر کے قرض کی ہدفی شرح تقریباً':'اعلان کردہ شرح سود'
 lines.push(urduBanks[b.code]+' نے '+urDate(last.date)+' کو '+action+'۔ '+label+' '+isolate(rate(b))+' ہے۔')
 const meeting=b.next?'اگلے فیصلے کی متوقع تاریخ '+urDate(b.next)+' ہے۔ ':b.scheduleConflict?'اگلے اجلاس کی تاریخ پر ذرائع متفق نہیں۔ ':'اگلے اجلاس کی تاریخ کی تصدیق باقی ہے۔ '
 if(lead&&o){
   const move=lead.name==='Cut'?'شرح میں 25 بیسس پوائنٹس کی کمی':lead.name==='Hike'?'شرح میں 25 بیسس پوائنٹس کے اضافے':'شرح برقرار رہنے'
   lines.push(meeting+urDate(o.day)+' کے فیوچرز کے مطابق تین ممکنہ نتائج میں '+move+' کا امکان سب سے زیادہ ہے ('+isolate(lead.percent+'%')+')۔ یہ آزاد تخمینہ ہے، سرکاری CME FedWatch کا عدد نہیں۔')
 }else if(b.forecast!==null&&b.next){
   lines.push(meeting+'کیلنڈر کے مطابق '+urduMoves[1+Math.sign(b.forecast-last.rate)]+' کا اندازہ ہے۔ متوقع '+(b.code==='USD'?'بالائی حد':'شرح')+' '+amount(b.forecast)+' ہے۔ یہ حتمی فیصلہ نہیں۔')
 }else{
   lines.push(meeting+'اگلی شرح کا قابلِ اعتماد تخمینہ دستیاب نہیں۔ پچھلے فیصلوں کی گنتی سے آئندہ فیصلے کا امکان معلوم نہیں ہوتا۔')
 }
 const target=b.code==='CHF'?'قیمتوں کے استحکام کی حد صفر سے شروع ہوتی ہے اور 2% سے کم رہتی ہے':lo===hi?'ہدف '+hi+'% ہے':'ہدف کی حد '+lo+'% سے '+hi+'% ہے اور اس کا وسط '+(lo+hi)/2+'% ہے'
 const context=above?'اگر مہنگائی مسلسل زیادہ رہے تو شرح میں کمی مؤخر ہو سکتی ہے یا اضافے کا دباؤ بڑھ سکتا ہے۔':below?'اگر طلب بھی کمزور ہو تو شرح میں کمی کی گنجائش بن سکتی ہے۔':'مہنگائی ہدف کی حد میں ہے۔ صرف اس عدد سے اگلے فیصلے کا رخ واضح نہیں ہوتا۔'
 let prices=metric?urDate(metric.date)+' کی رپورٹ کے مطابق سالانہ مہنگائی ('+unit+') '+amount(metric.value)+' تھی۔ '+target+'۔ '+context:'حالیہ '+unit+' دستیاب نہیں۔ '+target+'۔'
 if(metric&&metric.previous!==null)prices+=' پچھلی رپورٹ میں یہ '+amount(metric.previous)+' تھی۔'
 const core=b.code==='USD'?b.corePce:b.core
 if(core)prices+=' '+urDate(core.date)+' کو شائع ہونے والی بنیادی مہنگائی ('+unit+') '+amount(core.value)+' تھی۔'
 else if(b.code==='USD')prices+=' بنیادی PCE کا حالیہ عدد دستیاب نہیں۔'
 lines.push(prices)
 const jobs=b.jobs
 let employment=jobs?urDate(jobs.date)+' کی رپورٹ میں بے روزگاری کی شرح '+amount(jobs.value)+' تھی۔ ':'بے روزگاری کا تازہ عدد دستیاب نہیں۔ '
 if(jobs&&jobs.previous!==null){
   employment+=jobs.value>jobs.previous?'پہلے یہ '+amount(jobs.previous)+' تھی۔ بڑھتی بے روزگاری شرح سود میں کمی کی وجہ بن سکتی ہے۔ ':jobs.value<jobs.previous?'پہلے یہ '+amount(jobs.previous)+' تھی۔ روزگار میں بہتری سے شرح سود کم کرنے کا دباؤ گھٹ سکتا ہے۔ ':'پچھلی رپورٹ میں بھی یہی شرح تھی۔ '
 }
 lines.push(employment+'اب '+urduWatch[b.code]+' پر نظر رکھیں۔')
 return lines
}
function UrduSummary({b,cached,partial,o}:{b:Bank;o?:Odds|null;cached:boolean;partial:boolean}){
 return <section className="pw-note" lang="ur" dir="rtl" style={{textAlign:'right',borderInlineStart:'3px solid #79e8de',fontFamily:'"Noto Naskh Arabic","Noto Sans Arabic",Arial,system-ui,sans-serif'}}>
 <h4 style={{color:'#79e8de',fontSize:18,lineHeight:1.8}}>آسان اردو میں خلاصہ</h4>
 {(cached||partial)&&<p role="status" style={{fontSize:14,lineHeight:1.9}}>{cached?'تازہ معلومات نہیں مل سکیں۔ پچھلا ریکارڈ نیچے موجود ہے۔ دوبارہ تصدیق تک اگلے فیصلے کا اندازہ نہیں دکھایا جائے گا۔':'کچھ ذرائع کی تازہ معلومات کی مکمل تصدیق نہیں ہو سکی۔'}</p>}
 {!cached&&buildUrduSummary(b,o).map((line,i)=><p key={i} style={{fontSize:14,lineHeight:1.95}}>{line}</p>)}
 <small>یہ معاشی ڈیٹا کی وضاحت ہے، مرکزی بینک کے اگلے فیصلے کی ضمانت نہیں۔</small>
 </section>
}

function Drivers({b}:{b:Bank}){
 const c=b.code
 const {metric,unit,lo,hi,above,below}=inflationBenchmark(b)
 const core=c==='USD'?b.corePce:b.core
 const goal=c==='CHF'?'Price stability · 0% to below 2%':lo===hi?'Target · 2%':'Target band · '+lo+'–'+hi+'% (midpoint '+(lo+hi)/2+'%)'
 return <section className="pw-note">
 <h4>What moves the policy rate?</h4>
 <strong>{unit} inflation · {goal}</strong>
 {metric?<p>Latest YoY · {pct(metric.value)} on {when(metric.date)}. {above?'Above the benchmark. Persistent price pressure can delay cuts or favour a hike.':below?'Below the benchmark. If demand is weak, easing becomes more plausible.':'At the target or inside its range. Look for persistence and labour-market changes.'}</p>:<p>Recent {unit} release unavailable. No target comparison.</p>}
 {core&&<p>Core {unit} inflation · {pct(core.value)} YoY on {when(core.date)}. Persistent underlying inflation can keep rates elevated.</p>}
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
 {last&&!b.stale&&<p>Announced {when(last.date)} {prev&&' · '+change(last.rate-prev.rate)}</p>}
 <UrduSummary b={b} o={o} cached={cached} partial={partial}/>
 <Summary b={b} o={o}/>
 <div className="pw-note"><small>Next decision · {b.next?when(b.next):'Date pending'}</small>
 <h4>{outlook(b,o)}</h4>
 {b.stale?<p>{b.conflict?'Sources disagree. Check the bank before using this rate.':b.waiting?'Waiting for the latest decision.':'No recent rate verified.'}</p>:b.forecast!==null?<p>Calendar forecast {pct(b.forecast)} versus {pct(last.rate)} now. {change(b.forecast-last.rate)}.</p>:<p>Historical comparison only. {total&&prev?'After a '+direction(last.rate-prev.rate).toLowerCase()+', these were the next recorded outcomes in '+total+' past cases.':'Too few comparable decisions.'}</p>}
 {!b.stale&&total>0&&b.forecast===null&&<><div className="pw-bars">{b.counts.map((n,i)=><i key={i} style={{flex:n}}/>)}</div>
 <div className="pw-line">{b.counts.map((n,i)=><span key={i}>{names[i]} {n}</span>)}</div><small>Historical counts only. These are not market odds.</small></>}
 </div>
 <Drivers b={b}/><h4>Recent changes</h4>
 {[inflationBenchmark(b).metric,b.jobs].map((x,i)=><p key={i}>{i?'Unemployment':inflationBenchmark(b).unit+' inflation YoY'} · {x?<><b>{pct(x.value)}</b>{x.previous!==null?' vs '+pct(x.previous):''} <small>· {when(x.date)}</small><br/>
 {x.previous!==null&&x.value!==x.previous?(i?x.value>x.previous?'Rising unemployment can support a cut.':'A tighter labour market can reduce pressure to cut.':x.value>x.previous?'Rising inflation can favour higher rates.':'Cooling inflation can give room to ease.'):''}</>:'Recent data unavailable'}</p>)}
 <p>Also watch · {b.watch}.</p>
 </div><div><History bank={b}/><RateDrivers code={b.code}/></div></div>
}
const validValue=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>=-5&&x<=30
const validDate=(s:string)=>Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export function validBoard(data:Board,now=Date.now()){
 const banks=data?.banks
 return Number.isFinite(data?.checked)&&Math.abs(now-data.checked)<300000&&Array.isArray(banks)&&banks.length===8&&
   Object.keys(urduBanks).every(code=>banks.some(b=>b?.code===code))&&banks.some(b=>b.rows?.length)&&
   banks.every(b=>Array.isArray(b.rows)&&typeof b.stale==='boolean'&&(b.rows.length||b.stale)&&
     b.rows.every((r,i)=>validValue(r.rate)&&validDate(r.date)&&Date.parse(r.date)<=now&&(!i||b.rows[i-1].date>r.date))&&
     (b.low===null||validValue(b.low)&&b.low<=b.rows[0]?.rate)&&(b.next===null||validDate(b.next))&&
     (b.forecast===null||validValue(b.forecast)&&!!b.next&&!b.stale)&&Array.isArray(b.counts)&&b.counts.length===3&&b.counts.every(n=>Number.isInteger(n)&&n>=0)&&
     [b.pce,b.cpi,b.core,b.corePce??null,b.jobs].every(m=>m===null||m&&validDate(m.date)&&Date.parse(m.date)<=now&&validValue(m.value)&&(m.previous===null||validValue(m.previous))))
}
let lastBoard:Board|undefined
export function PolicyWatch(){
 const [board,set]=useState<Board|undefined>(()=>lastBoard&&Date.now()-lastBoard.checked<60000?lastBoard:undefined),[error,fail]=useState(false),[code,select]=useState('USD'),[loading,busy]=useState(false)
 const [yields,show]=useState(false)
 const [version,reload]=useState(0)
 const odds=useOdds(version)
 const o=!error&&odds&&validOdds(odds)?odds:null
 useEffect(()=>{
   const controller=new AbortController()
   let running=false
   async function load(){
     if(document.hidden||running)return
     running=true;busy(true)
     try{
       const r=await fetch('/api/macro/policy-watch',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'})
       const j=await r.json()
       if(!r.ok||!validBoard(j.data)||lastBoard&&j.data.checked<lastBoard.checked)throw Error()
       if(!controller.signal.aborted){lastBoard=j.data;set(j.data);fail(false)}
     }catch{if(!controller.signal.aborted)fail(true)}finally{running=false;if(!controller.signal.aborted)busy(false)}
   }
   void load()
   const timer=setInterval(load,60000)
   window.addEventListener('online',load)
   document.addEventListener('visibilitychange',load)
   return ()=>{controller.abort();clearInterval(timer);window.removeEventListener('online',load);document.removeEventListener('visibilitychange',load)}
 },[version])
 const banks=board?.banks.map(b=>error?{...b,next:null,forecast:null,stale:true}:b)
 const selected=banks?.find(b=>b.code===code)
 return <><section className="pw">
 <div className="pw-line"><div><small>Scenario Lab / Monetary policy</small><h3>{yields?'Government bond yields':'Central bank rates'}</h3></div><button disabled={loading} onClick={()=>reload(v=>v+1)}>{loading?'Checking…':'Refresh'}</button></div>
 <div className="pw-line" style={{justifyContent:'flex-start'}}><button aria-pressed={!yields} onClick={()=>show(false)}>Policy rates</button><button aria-pressed={yields} onClick={()=>show(true)}>Yields</button></div>
 <p>{yields?'Choose a currency to inspect its yield curve and historical trend.':'Latest announced rates · Select a currency for its history and next meeting. Changes may take effect later.'}</p>
 {board&&!yields&&<small>Checked {new Date(board.checked).toLocaleString()} · Checks every minute while visible</small>}
 {error&&!yields&&<p role="alert">Refresh failed. {board?'Showing the previous snapshot.':'Retry shortly.'}</p>}
 {board&&!yields&&(board.delayed||!board.calendarAt||board.checked-board.calendarAt>1800000)&&<p role="status">Partial update · {board.delayed?'Archive pending or delayed. ':''}{!board.calendarAt||board.checked-board.calendarAt>1800000?'Calendar refresh unconfirmed.':''}</p>}
 {yields?<><div className="pw-currencies" style={{margin:'16px 0'}}>{['USD','EUR','GBP','JPY','CAD','AUD','NZD','CHF'].map(c=><button key={c} aria-pressed={code===c} onClick={()=>select(c)}>{c}</button>)}</div>
 <React.Suspense fallback={<p>Opening yields…</p>}><BondHistory key={code} code={code} version={version}/></React.Suspense></>:<>
 <div className="pw-grid">{banks?.map(b=><button key={b.code} aria-pressed={code===b.code} onClick={()=>select(b.code)}>
 <strong>{b.code}</strong><b>{rate(b)}</b><span>{outlook(b,o)}</span><small>{b.next?when(b.next):'Date pending'}</small></button>)}</div>
 {selected&&board&&<Details o={o} key={selected.code} b={selected} cached={error} partial={board.delayed||!board.calendarAt||board.checked-board.calendarAt>1800000}/>}
 <details><summary>How to read the outlook & sources</summary>
 <p>Forecast compares the next published calendar estimate with the current benchmark. Current US futures pricing takes priority when meeting dates agree. History counts subsequent outcomes after similar moves. Gaps above 130 days are excluded. Inflation and jobs are context, not inputs to the historical count or a statement of the bank’s reasoning.</p>
 <p>Announcement dates in UTC. Schedules can change. 100 basis points (bp) = 1 percentage point. The USD tab shows futures pricing separately and uses a separate source.</p>
 </details>
 <p>Sources · <a href="https://interestratedecision.com/" target="_blank" rel="noreferrer">InterestRateDecision.com</a> · decisions and dates {board?.archiveAsOf?'as of '+new Date(board.archiveAsOf).toISOString().slice(0,10):''} · <a href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noreferrer">TradingView calendar</a> · latest releases and estimates.</p>
 </>}</section>{!yields&&code==='USD'&&<FedPanel version={version} odds={selected&&!selected.stale&&selected.next===o?.date?o:null}/>}</>
}
