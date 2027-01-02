import React from 'react'
import {expect,it} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {policyBoard} from '../../server/macro/policyWatch'
import type {TvEvent} from '../../server/macro/sources/tvCalendar'
import {Summary,Drivers,change,outlook} from './PolicyWatch'

const now=Date.UTC(2026,4,12)
const banks=policyBoard(['US','EU','GB','JP','CA','AU','NZ','CH'].flatMap(country=>
 [-30,20].map(day=>({country,key:country==='EU'?'deposit facility rate':'interest rate',actual:day<0?4:null,forecast:null,timestamp:now+day*86400000} as TvEvent))),undefined,now)
it('keeps rate changes separate from forecasts and missing estimates for all currencies',()=>{
 expect(banks).toHaveLength(8)
 const reasons=new Set<string>()
 for(const b of banks){
   expect(outlook(b)).toBe('No forecast yet')
   expect(outlook({...b,forecast:4})).toBe('No change · forecast')
   expect(outlook({...b,forecast:4.25})).toBe('Higher · forecast')
   expect(outlook({...b,forecast:3.75})).toBe('Lower · forecast')
   expect(outlook({...b,stale:true,forecast:4.25})).toBe('Rate unconfirmed')
   reasons.add(renderToStaticMarkup(<Summary b={b}/>).split('What to watch')[1])
 }
 expect(reasons.size).toBe(8)
 expect(change(4.25-4)).toBe('Up 0.25 percentage points')
 expect(change(-1)).toBe('Down 1 percentage point')
})
it('explains both directions without inventing missing inflation data',()=>{
 const b=banks[0],metric={value:3,previous:2,date:'2026-04-01'}
 expect(renderToStaticMarkup(<Drivers b={b}/>)).toContain('No recent inflation')
 expect(renderToStaticMarkup(<Drivers b={{...b,pce:metric}}/>)).toContain('above the goal')
 expect(renderToStaticMarkup(<Drivers b={{...b,pce:{...metric,value:1}}}/>)).toContain('below the goal')
})
