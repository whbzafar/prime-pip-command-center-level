import React,{useEffect,useState} from 'react'
import type {RateDrivers as Data,DriverRow,NextDate} from '../../server/macro/rateDrivers'
import './rateDrivers.css'

/** The box under “Decision history” in the Scenario Lab: what comes out before a rate decision, when, how much it counts, and what could move the rate. */
type Board=Data&{calendarAt:number}
const kept=new Map<string,{data:Board;at:number}>()
const at=(d:string)=>new Date(d+'T00:00:00Z')
const show=(d:string,o:Intl.DateTimeFormatOptions)=>at(d).toLocaleDateString('en-GB',{...o,timeZone:'UTC'})
const short=(d:string)=>show(d,{day:'numeric',month:'short'})
const full=(d:string)=>show(d,{weekday:'short',day:'numeric',month:'short',year:'numeric'})
const level=(n:number)=>n===3?'High impact':n===2?'Medium impact':'Low impact'
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
/** The time on the viewer's own clock, with the day when it is another one there. */
export function yourTime(n:NextDate):string{
 if(!n.at)return ''
 const d=new Date(n.at),day=d.toLocaleDateString('en-CA')
 return d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+(day===n.date?'':' on '+d.toLocaleDateString('en-GB',{day:'numeric',month:'short'}))
}
const order=(a:DriverRow,b:DriverRow)=>(a.next?.date||'9999').localeCompare(b.next?.date||'9999')||(a.next?.at||0)-(b.next?.at||0)||b.impact-a.impact
export function splitRows(d:Pick<Data,'rows'|'decision'>){
 const rows=[...d.rows].sort(order),day=d.decision.next?.date
 return {before:day?rows.filter(r=>r.next&&r.next.date<=day):rows,after:day?rows.filter(r=>!r.next||r.next.date>day):[]}
}
function Impact({n}:{n:number}){
 return <span className={'rd-impact rd-i'+n}><i aria-hidden="true">{[1,2,3].map(x=><b key={x} data-on={x<=n}/>)}</i>{level(n)}</span>
}
function Release({r,normal,today}:{r:DriverRow;normal:Data['normal'];today:string;key?:string}){
 const n=r.next,l=r.last
 return <li className="rd-row">
 <div className="rd-date">{n?<><small>{n.basis==='usual'?'about':show(n.date,{weekday:'short'})}</small><strong>{short(n.date)}</strong>{n.date===today?<em>today</em>:null}<small title={n.basis==='usual'?'Not fixed yet. Worked out from last year’s date':n.basis==='official'?'Official date of the publisher':'Your time'}>{n.basis==='calendar'?yourTime(n):n.basis==='official'?'official':'not fixed yet'}</small></>:<small>Date pending</small>}</div>
 <div className="rd-body">
 <h5>{r.name}</h5>
 <p className="rd-when"><b>{r.perYear}× a year</b> {r.usual}{r.note?'. '+r.note[0].toUpperCase()+r.note.slice(1):''}</p>
 <p>{r.why}</p>
 <p className="rd-last">{l?<>Last <b>{l.text}</b> on {short(l.day)}{l.expected?', expected '+l.expected:''}{l.before?', before '+l.before:''}</>:'The result is not part of the free data feed.'}</p>
 </div>
 <div className="rd-side"><Impact n={r.impact}/><span className="rd-fine">Higher reading → rates may go {r.sign>0?'▲':'▼'}</span>
 {l&&l.push!==0&&<span className={'rd-fine '+(l.push>0?'rd-up':'rd-down')}>{l.push>0?'Latest suggests higher rates':'Latest suggests lower rates'}</span>}
 {r.moved&&normal&&<span className="rd-fine" title={'Average move of the '+normal.tenor+' government bond yield on the last '+r.moved.n+' release days. Average of all days: '+normal.bp+' bp.'}>Yield moved {r.moved.bp} bp</span>}</div>
 </li>
}
function Releases({d}:{d:Board}){
 const [rest,more]=useState(false),{before,after}=splitRows(d),n=d.decision.next
 return <>
 <p>{!n?'Decision date pending. Reports are listed by expected date.':before.length?<><b>{before.length} {before.length===1?'release comes':'releases come'} out</b> by the next decision date. Times are local.</>:'Nothing on this list comes out before the next decision.'}</p>
 <ol className="rd-list">{before.map(r=><Release key={r.id} r={r} normal={d.normal} today={d.today}/>)}
 <li className="rd-decision"><strong>{d.bank} decides</strong><span>{n?full(n.date)+(n.at?', '+yourTime(n):''):'Date pending'}</span><small>{d.decision.perYear} decisions a year</small></li>
 {rest&&after.map(r=><Release key={r.id} r={r} normal={d.normal} today={d.today}/>)}</ol>
 {after.length>0&&<button aria-expanded={rest} onClick={()=>more(!rest)}>{rest?'Hide what comes after the decision':'Show '+after.length+(after.length===1?' release':' releases')+' after the decision'}</button>}
 <p className="rd-fine rd-note">“Latest” shows which way the latest result pointed, compared with the forecast or, without one, with the figure before it.{d.normal&&<> One basis point (bp) is 0.01 percentage points. “Yield moved” shows how far the {d.normal.tenor} government bond yield really went, on average, on the release days of the past year. On a normal day it moves {d.normal.bp} basis points. Other news of the same day is included.</>}</p>
 </>
}
function Year({d}:{d:Board}){
 const now=Number(d.today.slice(5,7))-1,rows=[...d.rows].sort((a,b)=>a.slot-b.slot||b.impact-a.impact)
 return <>
 <p>All releases of {d.year}, in the order they appear in a month.</p>
 <div className="rd-scroll" tabIndex={0}><table className="rd-year"><thead><tr><th>Day of the month</th>{months.map((m,i)=><th key={m} data-now={i===now}>{m}</th>)}</tr></thead>
 <tbody>{[d.decision,...rows].map(r=><tr key={r.id} className={r.id==='decision'?'rd-bank':''}><th scope="row">{r.name}<small>{r.perYear}× a year</small></th>
 {r.perYear===52?<td colSpan={12} className="rd-weekly">{r.usual}</td>:r.year.map((c,i)=><td key={i} data-now={i===now} className={c?'rd-'+c.kind:''}>{c?c.days.map(x=><span key={x}>{x}</span>):'–'}</td>)}</tr>)}</tbody></table></div>
 <p className="rd-legend"><span className="rd-set">12</span> fixed date <span className="rd-done">12</span> published <span className="rd-usual">12</span> not fixed yet, day of last year</p>
 </>
}
const leans=['Strong case for lower rates','Supports lower rates','No clear signal','Supports higher rates','Strong case for higher rates']
const points=(n:number)=>Math.abs(n)+(Math.abs(n)===1?' percentage point':' percentage points')
function Moves({d}:{d:Board}){
 const up=d.gauges.filter(g=>g.lean>0).length,down=d.gauges.filter(g=>g.lean<0).length,r=d.record
 return <>
 {d.gauges.length?<p><b className="rd-up">{up} supporting higher rates</b> · <b className="rd-down">{down} supporting lower rates</b> · {d.gauges.length-up-down} unclear. Each report counts once. The scale shows how strongly it points in either direction. It cannot tell us the size or chance of a rate change.</p>:<p>No recent readings available. The examples below explain what to look for.</p>}
 <div className="rd-head" aria-hidden="true"><span>Lower</span><span></span><span>Unclear</span><span></span><span>Higher</span></div>
 {d.gauges.map(g=><div key={g.id} className="rd-gauge" role="img" aria-label={g.name+' '+g.now+'. '+leans[g.lean+2]}>
 <div><strong>{g.name} <small>{short(g.day)}</small></strong><span><b>{g.now}</b> <em className={g.lean>0?'rd-up':g.lean<0?'rd-down':''}>{leans[g.lean+2]}</em></span></div>
 <div className="rd-track" data-half={g.hike===null}><i style={{left:g.place+'%'}}/></div>
 <div className="rd-limits">{([[15,g.bigCut],[35,g.cut],[65,g.hike],[85,g.bigHike]] as const).map(([x,t])=>t&&<small key={x} style={{left:x+'%'}}>{t}</small>)}</div>
 {g.say&&<p className="rd-fine">{g.say[0].toUpperCase()+g.say.slice(1)}</p>}
 </div>)}
 <div className="rd-shocks">{[true,false].map(u=><section key={String(u)}><h5 className={u?'rd-up':'rd-down'}>{u?'▲ What could push rates up':'▼ What could pull rates down'}</h5>
 <ul>{d.shocks.filter(s=>s.up===u).map(s=><li key={s.what}>{s.what}<small>First seen in: {s.watch}</small></li>)}</ul></section>)}</div>
 {r&&(r.hike||r.cut)&&<p><b>Largest past changes.</b> The biggest changes in a single decision by {d.bank} since {r.since}: {r.hike&&<>up {points(r.hike.step)} ({show(r.hike.date,{day:'numeric',month:'short',year:'numeric'})})</>}{r.hike&&r.cut&&', '}{r.cut&&<>down {points(r.cut.step)} ({show(r.cut.date,{day:'numeric',month:'short',year:'numeric'})})</>}.</p>}
 <p className="rd-fine">The limits on the scales are rough guides, taken from the bank’s inflation goal and from past cycles. Central banks have no fixed trigger, and this is not a forecast.</p>
 </>
}
const ur=(s:string)=>'\u2066'+s+'\u2069'
const urDay=(d:string)=>at(d).toLocaleDateString('ur-PK',{day:'numeric',month:'long',timeZone:'UTC'})
export function urduLines(d:Pick<Data,'rows'|'decision'|'gauges'>):string[]{
 const {before}=splitRows(d),n=d.decision.next,up=d.gauges.filter(g=>g.lean>0).length,down=d.gauges.filter(g=>g.lean<0).length
 const big=before.filter(r=>r.next&&r.impact===3).slice(0,4)
 return [
 n?`شرح سود کا اگلا فیصلہ ${urDay(n.date)} کو ہے۔ اس سے پہلے اس فہرست کی ${before.length} رپورٹیں آئیں گی۔`:'اگلے فیصلے کی تاریخ ابھی معلوم نہیں۔',
 ...(big.length?[`سب سے زیادہ اثر والی رپورٹیں: ${big.map(r=>ur(r.name)+' ('+urDay(r.next!.date)+')').join('، ')}۔`]:[]),
 `اس وقت ${up} اشارے شرح بڑھنے کی طرف اور ${down} اشارے شرح کم ہونے کی طرف ہیں۔ یہ وضاحت ہے، پیش گوئی نہیں۔`,
 ]
}
const views=[['moves','Why rates change'],['order','Upcoming reports'],['year','Year calendar']] as const
export function RateDrivers({code,version=0}:{code:string;version?:number;key?:string}){
 const [d,set]=useState<Board|undefined>(()=>{const old=kept.get(code);return old&&Date.now()-old.at<60000?old.data:undefined}),[failed,fail]=useState(false),[view,go]=useState<(typeof views)[number][0]>('moves')
 useEffect(()=>{
   const stop=new AbortController()
   let busy=false
   async function load(){
     if(document.hidden||busy||stop.signal.aborted)return
     busy=true
     try{
       const r=await fetch('/api/macro/rate-drivers/'+code,{cache:'no-store',signal:AbortSignal.any([stop.signal,AbortSignal.timeout(20000)])}),j=await r.json()
       if(!r.ok||j.data?.code!==code||!j.data.decision||!j.data.today||![j.data.rows,j.data.gauges,j.data.sources,j.data.shocks,j.data.decision.year].every(Array.isArray))throw Error()
       if(!stop.signal.aborted){kept.set(code,{data:j.data,at:Date.now()});set(j.data);fail(false)}
     }catch{if(!stop.signal.aborted)fail(true)}finally{busy=false}
   }
   void load()
   const timer=setInterval(load,60000)
   window.addEventListener('online',load)
   document.addEventListener('visibilitychange',load)
   return ()=>{stop.abort();clearInterval(timer);window.removeEventListener('online',load);document.removeEventListener('visibilitychange',load)}
 },[code,version])
 return <section className="rd" aria-label={'Rate indicators '+code}>
 <div className="rd-title"><h4>Before the {code} rate decision</h4>{d?.decision.next&&<span>Next decision <b>{full(d.decision.next.date)}</b></span>}</div>
 <div className="rd-tabs">{views.map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>go(id)}>{label}</button>)}</div>
 {!d?<p role="status">{failed?'The indicators could not be loaded. They are tried again every minute while visible.':'Loading the release calendar…'}</p>:<>
 {(failed||!d.calendarAt||Date.now()-d.calendarAt>1800000)&&<p role="status">Refresh delayed. Check the dates before using these readings.</p>}
 {view==='order'?<Releases d={d}/>:view==='year'?<Year d={d}/>:<Moves d={d}/>}
 <div className="rd-urdu" lang="ur" dir="rtl">{urduLines(d).map((t,i)=><p key={i}>{t}</p>)}</div>
 <p className="rd-fine">Sources: {d.sources.map((s,i)=><React.Fragment key={s.url}>{i?', ':''}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></React.Fragment>)}. Checks for updates every minute while visible.</p>
 </>}
 </section>
}
export default RateDrivers
