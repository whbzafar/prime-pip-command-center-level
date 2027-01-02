import React,{useEffect,useRef} from 'react'
type Item={x:number;y:number;kind:number}
export default function NightRun(){
 const ref=useRef<HTMLCanvasElement>(null),input=useRef((_:number)=>{})
 useEffect(()=>{
 const el=ref.current!,c=el.getContext('2d')!
 let state='Ready',frame=0,last=0,x=0,lane=0,hp=3,score=0,road=0,combo=0
 let items:Item[]=[],sparks:Item[]=[]
 input.current=d=>{
 if(d){lane=Math.max(-1,Math.min(1,lane+d));return}
 if(state==='Wrecked'){lane=x=score=road=combo=0;hp=3;items=[];sparks=[]}
 state=state?'':'Paused'
 }
 function key(e:KeyboardEvent){
 if(e.repeat||!['ArrowLeft','ArrowRight',' '].includes(e.key))return
 e.preventDefault();input.current(e.key===' '?0:e.key==='ArrowLeft'?-1:1)
 }
 const blur=()=>{if(!state)state='Paused'}
 el.addEventListener('keydown',key);window.addEventListener('blur',blur)
 function rect(color:string,a:number,b:number,w:number,h:number){c.fillStyle=color;c.fillRect(a,b,w,h)}
 function disk(color:string,a:number,b:number,r:number){c.fillStyle=color;c.beginPath();c.arc(a,b,r,0,Math.PI*2);c.fill()}
 const sky=c.createLinearGradient(0,0,0,500)
 sky.addColorStop(0,'#090718');sky.addColorStop(.32,'#a21caf');sky.addColorStop(.4,'#fb923c');sky.addColorStop(.41,'#341136');sky.addColorStop(1,'#080717')
 function draw(t:number){
 const dt=Math.min(.04,(t-last)/1000);last=t
 if(!state){
 const speed=Math.min(.95,.43+road*.009),old=road
 road+=dt*speed;score+=dt*35;x+=(lane-x)*Math.min(1,dt*14)
 if(Math.floor(road*2)>Math.floor(old*2)){
 const b=Math.floor(Math.random()*3)-1
 items.push({x:b,y:0,kind:0},{x:b===1?-1:b+1,y:0,kind:Math.random()<.12?2:1})
 }
 items=items.filter(o=>{
 o.y+=dt*speed
 if(o.y>=.87&&o.y<=1&&Math.abs(x-o.x)<.45){
 if(!o.kind){combo=0;if(--hp<=0)state='Wrecked'}
 else if(o.kind===2)hp=Math.min(3,hp+1)
 else score+=100*Math.min(5,++combo)
 for(let i=0;i<24;i++)sparks.push({x:360+x*178,y:425,kind:i})
 return false}
 return o.y<1.18})
 sparks=sparks.filter(p=>{p.x+=dt*230*Math.cos(p.kind);p.y-=dt*(60+9*p.kind);return p.y>300})
 }
 c.fillStyle=sky;c.fillRect(0,0,720,540)
 for(let i=0;i<78;i++)rect('#e0e7ff',i*191%720,i*71%150,1.5,1.5)
 disk('#ffca7e',360,160,57)
 for(let i=0;i<9;i++)rect('#d94680',300,146+i*8,120,1+i*.48)
 for(let i=0;i<80;i++){const h=10+i*41%76;rect('#211134',i*10,219-h,10,h);rect('#f472b6',i*10,224-h,3,2)}
 c.fillStyle='#171629';c.beginPath();c.moveTo(333,210);c.lineTo(387,210);c.lineTo(700,540);c.lineTo(20,540);c.fill()
 for(let i=0;i<22;i++){
 const z=(i/22+road)%1.1,p=z*z
 for(const k of [-1.5,-.5,.5,1.5])rect(Math.abs(k)>1?'#f472b6':'#9287cd',360+k*(16+177*p),210+270*p,2+5*p,2+22*p)
 rect('#22d3ee',360-325*p-45,210+270*p,2+5*p,-55*p);rect('#22d3ee',360+325*p+45,210+270*p,2+5*p,-55*p)
 }
 for(const o of [...items].reverse()){
 const p=o.y**2;c.save();c.translate(360+o.x*(16+177*p),210+270*p);c.scale(.09+p,.09+p)
 if(!o.kind){rect('#fb553d',-51,-46,102,46);for(let j=-42;j<50;j+=25)rect('#fef3c7',j,-40,12,30)}
 else if(o.kind===2){disk('#059669',0,-32,32);rect('white',-18,-36,36,9);rect('white',-4,-50,9,36)}
 else{rect('#4c1d95',-17,-55,34,55);rect('#84cc16',-35,-48,70,10);disk('#a3e635',0,-68,21);rect('#111827',-13,-73,26,9);rect('#ef4444',-9,-70,5,4);rect('#ef4444',5,-70,5,4)}
 c.restore()}
 c.save();c.translate(360+x*176,459);c.rotate((lane-x)*.09)
 for(const j of [-65,39])rect('#020617',j,-47,26,75)
 rect('#0e7490',-47,-77,94,75);rect('#0f172a',-39,-69,78,31);rect('#67e8f9',-61,-39,122,54);rect('#155e75',-51,-35,102,33)
 rect('#030712',-68,11,136,10)
 for(const j of [-58,36]){c.shadowBlur=16;c.shadowColor='#ff0033';rect('#fb174b',j,-1,22,10)}
 c.restore()
 for(const p of sparks)rect('#fde047',p.x,p.y,5,5)
 c.textAlign='center';c.fillStyle='white';c.font='bold 20px monospace';c.fillText('ARMOR '+hp+'   /   '+Math.floor(score)+' PTS   /   ×'+Math.max(1,Math.min(5,combo)),360,40)
 if(state){rect('#020617dc',0,226,720,98);c.font='bold 34px sans-serif';c.fillStyle='#a5f3fc';c.fillText(state==='Ready'?'DEAD HIGHWAY':state,360,285)}
 frame=requestAnimationFrame(draw)
 }
 frame=requestAnimationFrame(draw)
 return()=>{cancelAnimationFrame(frame);el.removeEventListener('keydown',key);window.removeEventListener('blur',blur)}
 },[])
 return <div className="mx-auto max-w-2xl text-center text-slate-200"><p className="py-2 text-sm">Hit zombies to build a combo. Dodge red barriers and collect repairs.</p>
 <canvas width={720} height={540} ref={ref} tabIndex={0} aria-label="Dead Highway. Use arrows to steer and space to play or pause." className="w-full rounded-xl"/>
 <div className="mt-2 flex gap-2">{['← Left','Play / Pause / Retry','Right →'].map((s,i)=><button key={i} className="flex-1 touch-manipulation rounded-xl bg-indigo-900 p-3 font-bold" onClick={()=>{ref.current?.focus({preventScroll:true});input.current(i-1)}}>{s}</button>)}</div></div>
}