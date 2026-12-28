import React,{useState} from 'react'
import {clockFraction,echoRadius,orbitState,skyDate} from './research'
export default function Physics(){
 const [r,radius]=useState(1.2),[years,advance]=useState(1),[speed,boost]=useState(1.12),[time,step]=useState(.2),[date,set]=useState('')
 const f=clockFraction(r),echo=echoRadius(years,4),o=orbitState(speed,time),sky=date?skyDate(date):null
 const a=o.a!,e=o.ecc!,E=o.E!,b=a*Math.sqrt(1-e*e),k=88/(a*(1+e))
 return <div className="bh-labs">
 <section><small>01 / Relativity</small><h2>Borrow an hour</h2>
 <svg viewBox="-160 -74 320 148" aria-label="Elapsed time on two clocks">
 {[1,f].map((v,i)=><g key={i} transform={'translate('+(i?75:-75)+' 0)'}><circle r="49" stroke="#35456c" strokeWidth="5"/><circle fill="none" r="49" pathLength="100" stroke={i?'#ffac69':'#74f9fc'} strokeWidth="5" transform="rotate(-90)" strokeDasharray={v*100+' 100'}/><text textAnchor="middle" fill="white" y="4">{(60*v).toFixed(1)} min</text><text textAnchor="middle" fill="#adbedc" y="70">{i?'Hovering':'Far away'}</text></g>)}</svg>
 <label>Radius · {r} horizon radii<input type="range" min="1.01" max="8" step=".01" value={r} onChange={x=>radius(+x.target.value)}/></label>
 <p>Compare stationary clocks outside a nonrotating black hole. Hovering requires extreme acceleration near the horizon. A freely falling observer follows a different path.</p></section>
 <section><small>02 / Optics</small><h2>Outrun light?</h2>
 <svg viewBox="-160 -80 320 160" aria-label="Ring of dust lit by a flash"><circle r={echo*10} fill="#ff98521a" stroke="#ffaa60" strokeWidth="4"/><circle r="4" fill="white"/></svg>
 <label>{years} years since the flash arrived<input type="range" min=".01" max="4" step=".01" value={years} onChange={x=>advance(+x.target.value)}/></label>
 <p>Apparent radius {echo.toFixed(2)} light-years · expanding at {((years+4)/echo).toFixed(2)}× light speed. A thin dust sheet sits four light-years in front of the star. Different grains light up in sequence. Nothing travels sideways that fast.</p></section>
 <section><small>03 / Newtonian dynamics</small><h2>Change Earth’s orbit</h2>
 <svg viewBox="-160 -100 320 200" aria-label="Orbit around a solar mass"><ellipse cx={-a*e*k} rx={a*k} ry={b*k} fill="none" stroke="#7293c6"/><circle r="5" fill="#ffcb83"/><circle cx={a*(Math.cos(E)-e)*k} cy={-b*Math.sin(E)*k} r="4" fill="#68eeff"/></svg>
 <label>Launch speed · {speed}× circular<input type="range" min=".65" max="1.32" step=".01" value={speed} onChange={x=>boost(+x.target.value)}/></label>
 <label>After {time} years<input type="range" min="0" max="10" step=".01" value={time} onChange={x=>step(+x.target.value)}/></label>
 <p>Period {o.period?.toFixed(2)} years · distance {o.radius.toFixed(2)} AU. Tangential launch at 1 AU. Two-body simulation, auto-scaled, ignoring other planets.</p></section>
 <section><small>04 / A personal sky</small><h2>When your light left</h2>
 <label>Choose a memory · midnight UTC<input type="date" max={new Date().toISOString().slice(0,10)} value={date} onChange={x=>set(x.target.value)}/></label>
 {sky&&sky.years>=0&&<><div className="bh-stat">{sky.years.toFixed(2)} <em>light-years</em></div>
 <p>Light leaving Earth on that date has travelled this far in vacuum. A distant observer at that radius could just now receive it.</p>
 <p>Estimated Moon illumination on that date · {sky.illumination.toFixed(0)}% · {sky.phase<.5?'waxing':'waning'}. Mean lunar cycle estimate, unsuitable for crescent sightings.</p></>}
 <p>This date stays in memory on this device while the lab is open.</p></section></div>
}