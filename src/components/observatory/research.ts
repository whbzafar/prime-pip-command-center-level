export type Reading = number[]
// NASA Kepler Q1 long cadence, kplr011446443-2009166043257_llc.fits.
// TIME in BKJD, PDCSAP_FLUX in electrons/s. SAP_QUALITY=0 only.
export const file='kplr011446443-2009166043257_llc.fits'
export function median(numbers:number[]){
 if(!numbers.length)throw Error('No readings')
 const sorted=numbers.slice().sort((a,b)=>a-b),i=Math.floor(sorted.length/2)
 return (sorted[i]+sorted[sorted.length-i-1])/2
}
export function prepare(data:Reading[]){
 const split=data[0][0]+(data[data.length-1][0]-data[0][0])*.67
 const mid=median(data.filter(([t])=>t<split).map(r=>r[1]))
 return [data.filter(([t])=>t<split),data.filter(([t])=>t>=split)].map(a=>a.map(([t,f])=>[t,(f/mid-1)*100]))
}
export function phase(t:number,p:number,epoch:number){
 const x=(t-epoch)/p
 return (x-Math.round(x))*p
}
// Fold on trial periods. Slide an approximately 90-minute box across
// phase bins. The second time interval never enters the period search.
export function searchPeriod(points:Reading[]){
 let best=-Infinity,period=0,epoch=0
 const start=points[0][0]
 for(let i=1000;i<=5000;i+=2){
   const p=i/1000,n=Math.round(p*48)
   const sums=new Float64Array(n),counts=new Uint16Array(n)
   for(const [t,f] of points){
     const b=Math.floor((t-start)%p/p*n)%n
     sums[b]+=f;counts[b]++
   }
   for(let b=0;b<n;b++){
     const a=(b+n-1)%n,c=(b+1)%n
     const k=counts[a]+counts[b]+counts[c]
     if(k<9)continue
     const score=-(sums[a]+sums[b]+sums[c])/Math.sqrt(k)
     if(score>best){best=score;period=p;epoch=start+(b+.5)*p/n}
   }
 }
 return {period,epoch}
}
export function depth(points:Reading[],period:number,epoch:number){
 const inside:number[]=[],outside:number[]=[]
 for(const [t,y] of points){
   const delta=Math.abs(phase(t,period,epoch))
   if(delta<=.032)inside.push(y)
   if(delta>.09)outside.push(y)
 }
 if(inside.length<4||outside.length<4)return null
 return median(outside)-median(inside)
}
export const clockFraction=(r:number)=>Math.sqrt(1-1/r)
export const echoRadius=(years:number,dust:number)=>Math.sqrt(years*years+2*years*dust)
export function skyDate(date:string){
 const ms=Date.parse(date+'T00:00:00Z')
 const cycle=29.53059
 const phase=((ms-Date.UTC(2000,0,6,18,14))/86400000%cycle+cycle)%cycle/cycle
 return {phase,illumination:50*(1-Math.cos(2*Math.PI*phase)),years:(Date.now()-ms)/31557600000}
}
export function orbitState(speed:number,e:number){
 const energy=speed*speed/2-1
 if(energy>=0)return {period:null,radius:1}
 const a=-1/(2*energy),ecc=Math.abs(1-speed*speed)
 const period=Math.pow(a,1.5)
 let m=e/period*Math.PI*2+(speed<1?Math.PI:0),E=m
 for(let i=0;i<14;i++)E-=(E-ecc*Math.sin(E)-m)/(1-ecc*Math.cos(E))
 return {period,radius:a*(1-ecc*Math.cos(E)),a,ecc,E}
}