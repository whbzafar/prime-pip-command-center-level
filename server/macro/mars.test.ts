import {it,expect} from 'vitest'
import {validatedMars} from './mars'
const row={sol:2000,camera:{instrument:'SKYCAM'},credit:'NASA',image_files:{medium:'https://mars.nasa.gov/mars2020-raw-images/example.jpg'},date_taken_utc:'2026-12-20T00:30:00',date_received:'2026-12-20T01:00:00Z'}
it('accepts only NASA observations already received in chronological order',()=>{
 const now=Date.parse('2026-12-21')
 expect(validatedMars([row],now)).toHaveLength(1)
 for(const patch of [{date_received:'2026-12-30'},{date_received:'2026-12-19'},{date_taken_utc:'bad'},{image_files:{medium:'https://example.com/image.jpg'}}]){
   expect(validatedMars([{...row,...patch}],now)).toHaveLength(0)
 }
})
