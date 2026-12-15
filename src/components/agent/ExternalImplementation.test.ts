import {it,expect} from 'vitest'
import {deploymentStatus} from './ExternalImplementation'
it('requires explicit compiler confirmation for success',()=>{
  expect(deploymentStatus({status:'done',result:{compiled:true}})).toMatch(/^Compiled/)
  for(const status of ['pending','sent','failed','done'])expect(deploymentStatus({status,result:{compiled:false}})).not.toMatch(/^Compiled/)
  expect(deploymentStatus({status:'failed',result:{compiled:true}})).not.toMatch(/^Compiled/)
})
