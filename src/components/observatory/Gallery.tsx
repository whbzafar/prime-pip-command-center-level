import React,{useEffect,useRef,useState} from 'react'
const archive=['KSC-19690716-MH-NAS01-0001-Apollo_11_Launch_President_Johnson_Jack_King_Narration_Press_Site-B_1372','KSC-20090716-MH-NAS01-0001-Apollo_11_Restored_Moonwalk-HM_795']
const hubble='https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/'
const crab=(id:string)=>hubble+'2026/03/STScI-'+id+'.jpg/jcr:content/renditions/2000x2000.jpg'
export type Exhibit={title:string;date:string;note:string;image?:string;film?:string;compare?:string;audio?:boolean}
const collection:Exhibit[]=[
 ...archive.map((id,i)=>{
 const root='https://images-assets.nasa.gov/video/'+id+'/'+id
 const photo=i?'as11-40-5903':'S69-39961'
 return {title:i?'First steps':'Liftoff',date:i?'21 Jul 1969 UTC':'16 Jul 1969',image:'https://images-assets.nasa.gov/image/'+photo+'/'+photo+'~small.jpg',film:root+'~medium.mp4',
 note:i?'NASA · Apollo 11 restored moonwalk. Armstrong and Aldrin explored the surface while Collins remained in lunar orbit. Look at the way the dust falls back without drifting in air.':'NASA · Apollo 11 launch from Kennedy Space Center. Listen for the delay between ignition and the roar reaching the press site.'}
 }),
 {title:'Light echo',date:'2002 outburst',image:'https://science.nasa.gov/wp-content/uploads/2023/04/734502main_v838_hubble_full_full-jpg.webp?resize=768,840',note:'Hubble · NASA / ESA · V838 Monocerotis. A flash lit up older dust on successively longer paths to us. Explore the expanding ring in Physics.'},
 {title:'Gravity sings',date:'14 Sep 2015',audio:true,note:'GWOSC · GW150914. Compare Hanford and Livingston. These short chirps are filtered recordings of detector strain from merging black holes, played as audio. The waves travelled through space as changes in geometry.'},
 {title:'One star, twice',date:'Dec 2015',image:hubble+'2015/12/STScI-01EVT1YE4PPFP1WTSKJC6NQA03.tif/jcr:content/renditions/1236x824.jpg',note:'NASA / ESA · Hubble · Supernova Refsdal. A galaxy cluster bent light along multiple paths. Scientists predicted another appearance after the 2014 images, and Hubble saw it in 2015.'},
 {title:'Crab Nebula',date:'1999 → 2024',image:crab('01KJR33K9RKGM84B2RK8AGPT8W'),compare:crab('01KJQWS2TX2REXHGQ32X7EJ7V1'),film:hubble+'2026/03/STScI-01KJR7XREXJ8HP378VBXC82Q17.mp4',note:'NASA / ESA / STScI · Hubble. Move the divider across a filament near the rim. Look for expansion over 25 years. Instrument and processing differences can also change colour and detail.'}
]
export function Viewer({item,close,mute,next}:{key?:number;item:Exhibit;close:()=>void;mute:()=>void;next?:(step:number)=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [zoom,size]=useState(1),[split,move]=useState(50),[error,fail]=useState(false)
 useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[])
 const [hd,quality]=useState(false)
 const bad=()=>fail(true)
 return <dialog className="bh-viewer" ref={dialog} onCancel={close}>
 <header><small>{item.date} · Archive</small><button onClick={close}>Close ×</button></header>
 <h2>{item.title}</h2>
 {item.audio?(['H1','L1'].map((site,i)=><div key={site}>{i?'Livingston':'Hanford'}<audio controls preload="metadata" onPlay={mute} onError={bad} src={'https://gwosc.org/GW150914data/GW150914_'+site+'_whitenbp.wav'}/></div>)):
 <>{item.film&&!item.compare&&<div className="bh-row"><button aria-pressed={!hd} onClick={()=>{fail(false);quality(false)}}>Fast stream</button><button aria-pressed={hd} onClick={()=>{fail(false);quality(true)}}>Higher detail</button></div>}
 <div className="bh-pan"><div style={{width:zoom*100+'%',position:'relative'}}>
 {item.image&&(!item.film||item.compare)&&<img alt={item.title} src={item.image} onError={bad}/>}
 {item.compare&&<img alt="2024 observation" src={item.compare} onError={bad} style={{position:'absolute',inset:0,clipPath:'inset(0 0 0 '+split+'%)'}}/>}
 {item.film&&!item.compare&&<video controls playsInline preload="metadata" poster={item.image} src={hd?item.film:item.film.replace('~medium','~mobile')} onPlay={mute} onError={bad}/>}
 </div></div>
 {item.compare&&<label>1999 ← Compare → 2024<input type="range" value={split} onChange={e=>move(+e.target.value)}/></label>}
 <label>Zoom · {zoom}× · Scroll to inspect<input type="range" value={zoom} min="1" max="4" step=".25" onChange={e=>size(+e.target.value)}/></label>
 {item.compare&&<video controls playsInline preload="none" src={item.film} onPlay={mute} onError={bad}/>}</>}
 {error&&<strong>Archive media unavailable. Reopen to retry.</strong>}
 <p>{item.note}</p>
 {next&&<div className="bh-row"><button onClick={()=>next(-1)}>← Previous</button><button onClick={()=>next(1)}>Next exhibit →</button></div>}
 </dialog>
}
export function Gallery({mute}:{mute:()=>void}){
 const [index,open]=useState(-1)
 return <section className="bh-library"><small>Archive / 06 exhibits</small><h2>Recordings & photographs</h2><div className="bh-archive">{collection.map((c,i)=><button key={c.title} onClick={()=>open(i)}>
 <span style={c.image?{backgroundImage:'linear-gradient(transparent 30%,#030619ed),url('+c.image+')'}:{}}><small>{c.date}</small>{c.title}</span>
 </button>)}</div>
 {index>=0&&<Viewer key={index} item={collection[index]} mute={mute} close={()=>open(-1)} next={s=>open((index+s+collection.length)%collection.length)}/>}</section>
}
