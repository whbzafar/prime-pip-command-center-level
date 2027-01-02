import {it,expect} from 'vitest'
import {readEvents,validBars} from './modelCounts'
import {historyFrame,reportLink} from '../../src/utils/historyFrame'
import {modelQuestion} from '../../src/utils/primeSbt'
const bars=Array.from({length:310},(_,i)=>({time:100000+i,open:3,low:2,close:4,high:5}))
const labels=[{text:'PPFXOUT#events:0,1,100300;7,-1,100305;13,1,100309'}]
const totals=[1,0,0,0,0,0,1,0,0,1]
it('maps actual event candles and both variants',()=>{
 expect(readEvents(labels,bars,totals)).toEqual([{model:1,dir:1,index:300,variant:''},{model:7,dir:-1,index:305,variant:'B'},{model:10,dir:1,index:309,variant:'B'}])
})
it('rejects mismatches, broken candles, warmup and unknown timestamps',()=>{
 expect(readEvents(labels,bars,Array(10).fill(0))).toBeNull()
 expect(validBars([...bars,bars[0]])).toBe(false)
 expect(validBars([...bars,{...bars[0],time:100400,high:2}])).toBe(false)
 for(const row of ['0,1,100299','14,1,100309','0,1,100310','0,0,100309'])
   expect(readEvents([{text:'PPFXOUT#events:'+row}],bars,[1,0,0,0,0,0,0,0,0,0])).toBeNull()
})
it('keeps minutes distinct from monthly and identifies history requests',()=>{
 expect(historyFrame('1m')).toBe('M1')
 expect(historyFrame('1M')).toBe('MN1')
 expect(historyFrame('60')).toBe('H1')
 expect(reportLink('Model 1 · FOREXCOM:XAUUSD · H1 — 5')).toEqual({initial:1,symbol:'XAUUSD',frame:'H1'})
 expect(modelQuestion('Which models formed on Gold H1?')?.kind).toBe('rank')
 expect(modelQuestion('Where did SBT 1 form on EUR/USD H4?')).toMatchObject({kind:'count',number:1,frame:'H4'})
})
