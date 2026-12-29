import React,{useEffect,useState} from 'react'
import {Viewer,type Exhibit} from './Gallery'
const archive:Record<string,string[][]>={"Mercury":[["GSFC_20171208_Archive_e001918","From Orbit, Looking toward Mercury's Horizon","GSFC","2017-12-08"],["GSFC_20171208_Archive_e001625","Happy Little Crater on Mercury","GSFC","2017-12-08"]],"Venus":[["S91-50688","Global view of Venus from Magellan, Pioneer, and Venera data","JSC","1991-10-29"],["PIA00085","Venus - Lineated Plains in Lakshmi Region","JPL","1996-01-29"]],"Earth":[["PIA18033","Earth","JPL","2012-01-30"],["GSFC_20171208_Archive_e002131","NASA Blue Marble 2007 West","GSFC","2017-12-08"]],"Mars":[["PIA00407","Global Color Views of Mars","JPL","1998-06-08"],["PIA10132","Global View of Mars Topography","JPL","2007-12-11"]],"Jupiter":[["PIA01509","Jupiter Full Disk with Great Red Spot","JPL","1999-03-13"],["PIA01594","Hubble Views Ancient Storm in the Atmosphere of Jupiter - Full Disk","JPL","1999-08-24"]],"Saturn":[["PIA08823","Such Splendor","JPL","2006-12-18"],["PIA12557","Saturn Bright Through Rings","JPL","2010-02-25"]],"Uranus":[["PIA18182","Uranus as seen by NASA Voyager 2","JPL","1986-12-18"],["PIA00346","Color Voyager 2 Image Showing Crescent Uranus","JPL","1998-06-04"]],"Neptune":[["PIA02210","Neptune","JPL","1999-08-19"],["PIA01493","Neptune Rings","JPL","1998-10-30"]]}
const feeds=['Mars','Sun','Earth']
const sources=[
 '/api/macro/mars-observations',
 'https://services.swpc.noaa.gov/products/animations/suvi-primary-195.json',
 'https://epic.gsfc.nasa.gov/api/natural'
]
type Frame=Exhibit&{at:number;image:string}
function utc(at:number){return new Date(at).toISOString().slice(0,19).replace('T',' ')+' UTC'}
export function frames(body:any,planet:string,now:number){
 const list:Frame[]=[]
 const rows=planet==='Mars'?body?.images:body
 if(!Array.isArray(rows))return list
 for(const r of rows){
   if(!r)continue
   if(planet==='Mars'){
     const image=r.image_files?.medium,at=Date.parse(String(r.date_taken_utc).replace(/Z?$/,'Z')),received=Date.parse(r.date_received)
     if(typeof image!=='string'||!image.startsWith('https://mars.nasa.gov/mars2020-raw-images/')||!Number.isFinite(at)||!Number.isFinite(received)||received>now||received<at)continue
     list.push({image,at,title:'Perseverance · Sol '+r.sol+' · '+r.camera?.instrument,date:utc(at),note:'Received '+utc(received)+' · '+(r.credit||'NASA/JPL-Caltech')+'. '+(r.caption||'')})
   }else if(planet==='Sun'){
     const m=String(r.url).match(/^\/images\/animations\/suvi\/primary\/195\/or_suvi-l2-ci195_g(\d+)_s\d{8}T\d{6}Z_e(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z_v[\d-]+\.png$/)
     if(!m)continue
     const at=Date.parse(m[2]+'-'+m[3]+'-'+m[4]+'T'+m[5]+':'+m[6]+':'+m[7]+'Z')
     if(!Number.isFinite(at)||at>now)continue
     list.push({at,image:'https://services.swpc.noaa.gov'+r.url,title:'GOES-'+m[1]+' · Solar corona',date:utc(at),note:'NOAA SWPC · SUVI 195 Å. Extreme ultraviolet light shown in false colour. Time marks the end of the observation.'})
   }else if(planet==='Earth'){
     const at=Date.parse(String(r.date).replace(' ','T')+'Z')
     if(!/^epic_1b_\d+$/.test(r.image)||!Number.isFinite(at)||at>now)continue
     list.push({at,image:'https://epic.gsfc.nasa.gov/archive/natural/'+utc(at).slice(0,10).replaceAll('-','/')+'/jpg/'+r.image+'.jpg',title:'Earth · DSCOVR',date:utc(at),note:'NASA EPIC camera aboard NOAA’s DSCOVR spacecraft. Natural colour composite.'})
   }
 }
 return list.sort((a,b)=>b.at-a.at).slice(0,12)
}
const cache=new Map<string,Frame[]>()
function Feed({planet}:{planet:string;key?:string}){
 const [list,set]=useState<Frame[]>(cache.get(planet)||[]),[failed,fail]=useState(false)
 const [selected,select]=useState(''),[zoom,open]=useState<Frame>(),[retry,refresh]=useState(0),[broken,bad]=useState('')
 useEffect(()=>{
   let busy=false
   const ctl=new AbortController()
   async function read(){
     if(document.hidden||busy)return
     busy=true
     try{
       const r=await fetch(sources[feeds.indexOf(planet)],{cache:'no-store',signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(18000)])})
       if(!r.ok)throw Error()
       const body=await r.json()
       const rows=frames(body,planet,Date.now())
       if(!rows.length||rows[0].at<(cache.get(planet)?.[0]?.at||0))throw Error()
       if(!ctl.signal.aborted){cache.set(planet,rows);set(rows);fail(!!body.delayed);bad('')}
     }catch{if(!ctl.signal.aborted)fail(true)}finally{busy=false}
   }
   void read()
   const timer=setInterval(read,planet==='Sun'?120000:300000)
   document.addEventListener('visibilitychange',read)
   return ()=>{ctl.abort();clearInterval(timer);document.removeEventListener('visibilitychange',read)}
 },[planet,retry])
 const surface=list.find(frame=>/MCZ|NAVCAM|HAZCAM/.test(frame.title))
 const index=Math.max(0,list.findIndex(i=>i.image===selected)),item=list[index]
 return <div className="bh-feed"><small>{planet} / Published stills · checks every {planet==='Sun'?2:5} min</small>
 <p>Spacecraft observations arrive after capture. Times are UTC. Select Latest to follow new releases.</p>
 {failed&&<strong>Latest check pending or delayed. {list.length?'Showing saved observations.':''}</strong>}
 {!item&&!failed&&<p role="status">Checking the mission feed…</p>}
 {surface&&<button onClick={()=>select(surface.image!)}>Latest surface camera</button>}
 {item&&<><h2>{item.title}</h2>
 <p>{item.date} · {index+1} of {list.length} · newest first</p>
 {broken===item.image?<strong>Image unavailable. Try another frame.</strong>:<button className="bh-frame" onClick={()=>open(item)} aria-label="Magnify observation"><img key={item.image+retry} onError={()=>bad(item.image)} src={item.image} alt={item.title}/></button>}
 <p>{item.note}</p></>}
 <div className="bh-row"><button disabled={index>=list.length-1} onClick={()=>select(list[index+1].image)}>Older</button><button disabled={!index} onClick={()=>select(list[index-1].image)}>Newer</button><button aria-pressed={!selected} onClick={()=>select('')}>Latest</button><button onClick={()=>{bad('');refresh(n=>n+1)}}>Refresh</button></div>
 {zoom&&<Viewer item={zoom} close={()=>open(undefined)} mute={()=>{}}/>}</div>
}
export function Missions(){
 const [planet,pick]=useState('Mars')
 return <section className="bh-library"><div className="bh-row">{feeds.map(n=><button key={n} aria-pressed={n===planet} onClick={()=>pick(n)}>{n}</button>)}</div><Feed key={planet} planet={planet}/></section>
}
export function Planet({name}:{name:string}){
 const [selected,open]=useState<Exhibit>()
 return <><div className="bh-images">{archive[name]?.map(([id,title,center,date])=>{
 const root='https://images-assets.nasa.gov/image/'+id+'/'+id+'~'
 return <button key={id} onClick={()=>open({title,date:'NASA · '+id,note:'NASA / '+center+' · Archive record '+date+'. Images may be processed or composited.',image:root+(id.endsWith('e001918')?'orig.png':'orig.jpg')})}><img src={root+'thumb.jpg'} alt=""/>{title}</button>})}</div>
 {selected&&<Viewer item={selected} close={()=>open(undefined)} mute={()=>{}}/>}
 {feeds.includes(name)&&<Feed key={name} planet={name}/>}</>
}
