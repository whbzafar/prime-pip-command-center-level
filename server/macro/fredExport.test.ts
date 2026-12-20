import {expect,it,vi} from 'vitest'
import {getFredSeries} from './sources/fred.js'
it('rejects the wrong series and uses the matching full release export',async()=>{
 const date=new Date(Date.now()-86400000).toISOString().slice(0,10)
 const mock=vi.fn(async(url:string)=>{
   const id=url.endsWith('id=BAMLH0A0HYM2')?'BAMLH0A0HYM2':'OTHER'
   return new Response('observation_date,'+id+'\n'+date+','+(id==='OTHER'?'78':'3.71'))
 })
 vi.stubEnv('FRED_API_KEY','')
 vi.stubGlobal('fetch',mock)
 try {
   const points=await getFredSeries('BAMLH0A0HYM2')
   expect(points).toEqual([{date,value:3.71}])
   expect(mock).toHaveBeenCalledTimes(2)
 } finally {vi.unstubAllGlobals();vi.unstubAllEnvs()}
})
