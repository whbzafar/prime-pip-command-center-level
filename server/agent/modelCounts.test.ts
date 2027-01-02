import {it,expect} from 'vitest'
import {observedScript,readCounts} from './modelCounts'
import {modelQuestion,answerModel} from '../../src/utils/primeSbt'

it('reads a closed sample only when the counter is available',()=>{
 expect(observedScript('indicator("test")',1)).toBeNull()
 expect(observedScript('indicator("test")\nf_cnt(int slot, int dir, int d) =>\n    1',100)).toContain('time >= 100')
 expect(readCounts([])).toBeNull()
 expect(readCounts([{text:'PPFXOUT#counts:1,2'}])).toBeNull()
 expect(readCounts([{text:'PPFXOUT#counts:0,1,2,3,4,5,6,7,8,9,10,11,12,13'}])).toEqual([0,1,2,3,4,5,13,17,21,25])
})
it('understands Gold and currency pairs and uses the actual model course',async()=>{
 expect(modelQuestion('How many times has Model 1 appeared on H1 Gold?')).toMatchObject({symbol:'XAUUSD',number:1,frame:'H1',kind:'count'})
 expect(modelQuestion('count SBT Model 10 on EUR/USD 15m')).toMatchObject({symbol:'EURUSD',number:10,frame:'M15'})
 for(let number=1;number<=10;number++){
   const result=await answerModel({kind:'rules',number})
   expect(result).toContain('Invalidation')
   expect(result).not.toContain('undefined')
 }
})
