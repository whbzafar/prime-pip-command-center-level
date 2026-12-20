import {it,expect} from 'vitest'
import {dailyHashrate} from './sources/crypto.js'
import {parseTreasuryCsv} from './sources/fred.js'
import {currentBundle} from './sources/snapshot.js'
import {toNum,registerSource,markSuccess,getSourceHealth} from './sources/http.js'
import {scoreCalendar,scoreCustom,type EngineContext,type CustomSpec} from './scoring.js'
import {parseTvEvent} from './sources/tvCalendar.js'
const day=86400000,now=Date.UTC(2026,11,20,12)
const rows=Array.from({length:40},(_,i)=>({timestamp:Date.UTC(2026,11,20-i)/1000,avgHashrate:8e20}))
it('normalizes daily H/s to TH/s and skips the current partial day',()=>{
 const h=dailyHashrate({hashrates:rows},now)
 expect(h.at(-1)).toEqual({date:'2026-12-19',value:8e8})
 expect(h.length).toBe(39)
})
it('rejects incomplete, conflicting and stale network history',()=>{
 for(const hashrates of [[],rows.filter((_,i)=>i!==17),[...rows,{...rows[4],avgHashrate:2}],rows.slice(4)])
 expect(()=>dailyHashrate({hashrates},now)).toThrow()
})
it('rejects expired, future and invalid company bundles',()=>{
 for(const t of [now-day,now+1,now-3*day])expect(currentBundle(new Date(t).toISOString(),now)).toBe(false)
 expect(currentBundle('invalid',now)).toBe(false)
 expect(currentBundle(new Date(now-1).toISOString(),now)).toBe(true)
})
it('parses quoted official Treasury tenors without mixing maturities',()=>{
 const r=parseTreasuryCsv('Date,"2 Yr","10 Yr"\n12/18/2026,4.81,4.98')
 expect(r.get('2026-12-18')).toEqual({'2YR':4.81,'10YR':4.98})
})
it('does not turn blanks into zero or mark empty responses successful',()=>{
 expect(toNum('  ')).toBeNull()
 expect(toNum('0')).toBe(0)
 registerSource('test-empty','test','')
 markSuccess('test-empty',0)
 expect(getSourceHealth().find(x=>x.id==='test-empty')).toMatchObject({status:'degraded',lastSuccess:null})
})
const ctx:EngineContext={now,policy:new Map(),results:new Map(),events:[]}
it('keeps old reports for audit but excludes their weights and future data',()=>{
 for(const age of [100,-.0001]){
 const event=parseTvEvent({id:'1',country:'US',title:'Non Farm Payrolls',date:new Date(now-age*day).toISOString(),actual:180,previous:100,forecast:150})!
 const out=scoreCalendar({kind:'cal',concept:'nfp',country:'US',id:'nfp',polarity:1,weight:1,polarityNote:''},{...ctx,events:[event]})
 expect(out.score).toBeNull()
 expect(out.effectiveWeight).toBe(0)
 if(age>0)expect(out.status).toBe('stale')
 }
})
it('rejects invalid custom observations and expires stale scores',()=>{
 for(const age of [10,0,-1]){
 const spec:CustomSpec={kind:'custom',name:'test',id:'test',desc:'',freq:'Daily',polarity:1,weight:1,polarityNote:'',compute:()=>({
 observation:{actual:age===0?NaN:1,forecast:null,previous:null,releasedAt:new Date(now-age*day).toISOString(),sourceTitle:'',sourceUrl:'',sourceName:'',unit:''},
 components:[{key:'trend',label:'x',weight:1,value:1,detail:''}],ageDays:age,intervalDays:1,reasoning:''})}
 expect(scoreCustom(spec,ctx)).toMatchObject({score:null,effectiveWeight:0})
 }
})

import {readBatch} from './sources/seriesBackup.js'
it('requires fresh collection and current, strictly ordered releases',()=>{
 const batch={generatedAt:new Date(now).toISOString(),fred:{NFCI:rows.map((r,i)=>({date:new Date(now-(i+1)*day).toISOString().slice(0,10),value:-.3})).reverse()}}
 expect(readBatch(batch,'NFCI',now)).toHaveLength(40)
 expect(readBatch(batch,'NFCI',now+day+1)).toHaveLength(0)
 expect(readBatch(batch,'NFCI',now-1)).toHaveLength(0)
 batch.fred.NFCI.reverse()
 expect(readBatch(batch,'NFCI',now)).toHaveLength(0)
})
