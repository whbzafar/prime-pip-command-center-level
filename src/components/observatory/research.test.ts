import {it,expect} from 'vitest'
import {prepare,depth,searchPeriod,clockFraction,echoRadius,orbitState,phase} from './research'
import data from './kic11446443.json'
it('replicates the known period without fitting on the later interval',()=>{
 const [train,test]=prepare(data)
 expect(train.length).toBe(995)
 expect(test.length).toBe(415)
 expect(train[994][0]).toBeLessThan(test[0][0])
 const {period,epoch}=searchPeriod(train)
 expect(period).toBeCloseTo(2.470613,2)
 expect(depth(test,period,epoch)).toBeCloseTo(1.303,3)
 expect(depth([],period,epoch)).toBeNull()
 expect(phase(epoch+period,period,epoch)).toBeCloseTo(0)
})
it('uses stationary time dilation, light path difference and Kepler units',()=>{
 expect(clockFraction(4/3)).toBeCloseTo(.5)
 expect(echoRadius(1,4)).toBeCloseTo(3)
 expect(orbitState(1,.7).period).toBe(1)
 for(const speed of [.65,.9,1.1,1.32])expect(orbitState(speed,0).radius).toBeCloseTo(1)
})