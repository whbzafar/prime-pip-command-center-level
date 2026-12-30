import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {worlds,angle,type View} from './science'

// Stylised lensing, not a general relativity solver. Trace a warped luminous
// disk behind the shadow, then add its near side in front of the silhouette.
const lens=`
uniform float clock;
varying vec2 xy;
void main(){
 vec2 p=xy*2.6;
 float r=length(p);
 float a=atan(p.y,p.x);
 float shade=smoothstep(.723,.747,r);
 float arc=abs(length(p*vec2(1.,1.06))-.825);
 float hot=exp(-abs(r-.748)*120.);
 float haze=exp(-abs(r-.84)*3.);
 float bend=.82*exp(-pow(abs(p.x)*1.05,3.))*(p.y>0.?1.:-.73);
 float d=abs(p.y-bend);
 float thin=abs(p.y+.11*cos(p.x*1.65));
 float radius=length(vec2(p.x,(p.y+.09)*6.));
 float wave=sin(radius*109.+cos(a*17.+clock*.4)*2.-clock*1.7);
 float dust=.75+.11*wave+.13*sin(87.*d+3.*sin(a*15.-clock*.6));
 vec3 blue=vec3(.04,.74,1.);
 vec3 gold=vec3(1.,.32,.045);
 vec3 tint=mix(blue,gold,smoothstep(-.95,.95,p.x));
 float beams=(.84*exp(-d*18.)+.15*exp(-d*4.))*dust;
 vec3 c=shade*(haze*tint*.52+vec3(1.3,1.03,.75)*hot+beams*(tint+vec3(.45,.31,.2))+.12*exp(-arc*40.));
 c+=exp(-thin*26.)*dust*(vec3(1.,.68,.38)+tint)*(.75+.3*sin(32.*thin));
 c+=vec3(1.,.94,.83)*exp(-thin*190.)*1.5;
 c+=tint*.57*exp(-abs(p.y)*8.-abs(p.x-1.)*2.);
 c+=shade*vec3(.45,.07,.78)*haze*(.4+.16*sin(clock*1.2+a*3.));
 float fade=1.-smoothstep(1.4,2.59,r);
 gl_FragColor=vec4(c,fade*(1.-shade+shade*min(1.,length(c)*1.9)));
}`

export function mount(host:HTMLDivElement,initial:View,motion:boolean,days:number,pick:(s:string)=>void){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'})
 renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio))
 host.appendChild(renderer.domElement)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1,.1,180)
 const orbit=new OrbitControls(camera,renderer.domElement)
 orbit.enablePan=false;orbit.minDistance=3;orbit.maxDistance=23
 const groups={Shadow:new T.Group(),Galaxy:new T.Group(),Orbits:new T.Group(),'Time cube':new T.Group()}
 scene.add(...Object.values(groups))
 let seed=1919
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 function stars(spiral:boolean){
   const g=new T.BufferGeometry(),pos:number[]=[],colors:number[]=[]
   const n=spiral?21000:4400
   for(let i=0;i<n;i++){
     const r=spiral?6.1*rand()**1.4:29+58*rand()
     const a=spiral?(i%4)*Math.PI/2+r*1.31+Math.pow(rand(),2)*1.65:rand()*Math.PI*2
     const z=2*rand()-1,b=spiral?r:r*Math.sqrt(1-z*z)
     const scatter=()=>spiral?(rand()-.5)*(.34+r*.14):0
     pos.push(b*Math.cos(a)+scatter(),spiral?scatter()*.43:z*r,b*Math.sin(a)+scatter())
     const c=new T.Color(spiral&&r<1.15?0xffc78f:rand()>.72?0xffdfcf:0x8cbaff).multiplyScalar(.22+rand()*.97)
     colors.push(c.r,c.g,c.b)
   }
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   return new T.Points(g,new T.PointsMaterial({vertexColors:true,transparent:true,size:spiral?.026:.119,blending:T.AdditiveBlending,depthWrite:false}))
 }
 const sky=stars(false),galaxy=stars(true)
 scene.add(sky);groups.Galaxy.add(galaxy)
 const shader=new T.ShaderMaterial({uniforms:{clock:{value:0}},transparent:true,depthWrite:false,
   vertexShader:'varying vec2 xy; void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:lens})
 const hole=new T.Mesh(new T.PlaneGeometry(11,11),shader)
 groups.Shadow.add(hole)
 // Project a rotating 4-cube from w=3.2. Vertices joined by one
 // changed bit form its 32 edges. Reuse the buffers on every frame.
 const cube=groups['Time cube']
 const vertices=Array.from({length:16},(_,i)=>[1,2,4,8].map(mask=>i&mask?1:-1))
 const links:number[]=[],rgb:number[]=[]
 vertices.forEach((_,i)=>{
   for(const mask of [1,2,4,8])if(!(i&mask)){
     links.push(i,i|mask)
     const color=new T.Color(mask===8?0xd490ff:i<8?0x4cfaff:0xffa548)
     rgb.push(color.r,color.g,color.b,color.r,color.g,color.b)
   }
 })
 const xyz=new T.BufferAttribute(new Float32Array(48),3).setUsage(T.DynamicDrawUsage)
 const lines=new T.BufferAttribute(new Float32Array(links.length*3),3).setUsage(T.DynamicDrawUsage)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',lines)
 geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 const wire=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.95,blending:T.AdditiveBlending}))
 const nodes=new T.Points(new T.BufferGeometry().setAttribute('position',xyz),new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:'void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(280./max(1.,-v.z),12.,85.);}',
   fragmentShader:'void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.64,.91,1.,exp(-10.*r)+exp(-55.*r)*2.);}'
 }))
 wire.frustumCulled=nodes.frustumCulled=false
 // A nested set of projected frames creates open corridors along the edges.
 const corridors=new T.Group()
 cube.add(wire,nodes,corridors)
 for(let i=1;i<=14;i++){
   const layer=new T.LineSegments(geometry,new T.LineBasicMaterial({
     transparent:true,opacity:i%5===0?.55:.19,color:i%5===0?0xffbb65:0x659bfc,
     blending:T.AdditiveBlending,depthWrite:false
   }))
   layer.scale.setScalar(Math.pow(.875,i))
   layer.frustumCulled=false
   corridors.add(layer)
 }
 const marker=new T.Mesh(new T.IcosahedronGeometry(.065,1),new T.MeshBasicMaterial({color:0xffe399}))
 marker.visible=false;cube.add(marker)
 let vertex=-1,phaseOffset=0
 function highlight(i:number){
   vertex=i;marker.visible=i>=0
   if(i>=0)marker.position.fromBufferAttribute(xyz,i)
   pick(i<0?'':'Vertex '+(i+1)+' · (x, y, z, w) = ('+vertices[i].join(', ')+')')
   wake()
 }
 function project(t:number){
   const u=.22*t+.35+phaseOffset
   const c=Math.cos(u),s=Math.sin(u)
   corridors.children.forEach((layer,i)=>{layer.rotation.z=(i+1)*(.048+.028*Math.sin(u))})
   vertices.forEach(([x,y,z,w],i)=>{
     const scale=3.12/(3.2-x*s-w*c)
     xyz.setXYZ(i,(x*c-w*s)*scale,y*scale,z*scale)
   })
   links.forEach((v,i)=>lines.setXYZ(i,xyz.getX(v),xyz.getY(v),xyz.getZ(v)))
   if(vertex>=0)marker.position.fromBufferAttribute(xyz,vertex)
   xyz.needsUpdate=lines.needsUpdate=true
   cube.rotation.set(.28+.15*Math.sin(t*.2),.53+t*.09,-.19)
 }
 const sun=new T.Mesh(new T.SphereGeometry(.46,32,24),new T.MeshBasicMaterial({color:0xffdfa1}))
 const light=new T.PointLight(0xffebce,32)
 groups.Orbits.add(sun,light,new T.AmbientLight(0xdfeaff,.65))
 const planets=worlds.map(([name,,color],i)=>{
   const r=.88+i*.614
   const path=new T.Mesh(new T.RingGeometry(r-.008,r+.008,144),new T.MeshBasicMaterial({side:T.DoubleSide,color:0x536488}))
   path.rotation.x=-Math.PI/2
   const planet=new T.Mesh(new T.SphereGeometry([.08,.11,.13,.1,.28,.24,.17,.17][i],32,20),new T.MeshStandardMaterial({color}))
   if(name==='Saturn'){
     const ring=new T.Mesh(new T.RingGeometry(.28,.42,72),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.65}))
     ring.rotation.x=1.23;planet.add(ring)
   }
   groups.Orbits.add(path,planet)
   return planet
 })
 let current=initial,moving=motion,elapsed=0,last=0,visible=true,raf=0,dirty=true
 let focused=-1
 const el=renderer.domElement,ray=new T.Raycaster()
 let start=[0,0]
 function down(e:PointerEvent){start=[e.clientX,e.clientY]}
 function up(e:PointerEvent){
   if(Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return
   const r=el.getBoundingClientRect()
   ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
   if(current==='Time cube'){
     const point=new T.Vector3()
     let nearest=-1,dist=26
     for(let i=0;i<16;i++){
       point.fromBufferAttribute(xyz,i).applyMatrix4(cube.matrixWorld).project(camera)
       if(Math.abs(point.z)>1)continue
       const d=Math.hypot((point.x+1)*r.width/2-e.clientX+r.left,(1-point.y)*r.height/2-e.clientY+r.top)
       if(d<dist){nearest=i;dist=d}
     }
     if(nearest!==-1)highlight(nearest)
     else {camera.position.setLength(Math.max(.32,camera.position.length()*.78));orbit.update();wake()}
   }else if(current==='Orbits'){
     const hit=ray.intersectObjects(planets,true)[0]
     if(hit)focus(worlds[planets.findIndex(p=>p===hit.object||p===hit.object.parent)][0])
   }else if(current==='Galaxy'||ray.intersectObject(hole).length){
     camera.position.setLength(Math.max(3,camera.position.length()*.72));orbit.update();pick(current);wake()
   }
 }
 function focus(name:string){
   focused=worlds.findIndex(w=>w[0]===name)
   if(focused<0)return
   const p=planets[focused]
   orbit.minDistance=.58
   orbit.target.copy(p.position);camera.position.copy(p.position).add(new T.Vector3(.1,.55,1.25))
   orbit.update();pick(name);wake()
 }
 el.addEventListener('pointerdown',down);el.addEventListener('pointerup',up)
 const reset=()=>{
   vertex=-1;marker.visible=false;focused=-1;orbit.minDistance=current==="Time cube"?.32:3;pick('')
   const v=current
   for(const [name,group] of Object.entries(groups))group.visible=name===v
   camera.position.set(0,v==='Orbits'?9:v==='Galaxy'?5:0,v==='Time cube'?7:v==='Orbits'?10:11)
   orbit.target.set(0,0,0);orbit.update();wake()
 }
 function setDay(d:number){
   planets.forEach((planet,i)=>{
     const phi=i*2.39+angle(d,worlds[i][1])*Math.PI/180,r=.88+i*.614
     planet.position.set(Math.cos(phi)*r,0,-Math.sin(phi)*r)
   })
   if(focused>=0)focus(worlds[focused][0]);else wake()
 }
 function draw(now:number){
   if(!visible||document.hidden)return
   if(moving)raf=requestAnimationFrame(draw)
   if(!dirty&&(!moving||now-last<33))return
   const dt=Math.min(.06,(now-last)/1000);last=now;dirty=false
   if(moving)elapsed+=dt
   sky.rotation.y=elapsed*.006;galaxy.rotation.y=elapsed*.035
   if(current==='Time cube')project(elapsed)
   shader.uniforms.clock.value=elapsed
   hole.quaternion.copy(camera.quaternion)
   hole.rotateZ(-.21+.04*Math.sin(elapsed*.23))
   renderer.render(scene,camera)
 }
 const wake=()=>{cancelAnimationFrame(raf);dirty=true;draw(performance.now())}
 const resize=new ResizeObserver(()=>{
   const {clientWidth:w,clientHeight:h}=host
   if(!w||!h)return
   camera.aspect=w/h;camera.fov=w<h?Math.min(105,70*h/w):52;camera.updateProjectionMatrix()
   renderer.setSize(w,h);wake()
 })
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;wake()})
 resize.observe(host);observer.observe(host)
 orbit.addEventListener('change',()=>{dirty=true;if(!moving)wake()})
 document.addEventListener('visibilitychange',wake)
 setDay(days);reset();wake()
 return {
   highlight,depth(count:number){corridors.children.forEach((layer,i)=>{layer.visible=i<count});wake()},
   slice(degrees:number){phaseOffset=degrees*Math.PI/180-.22*elapsed;wake()},focus, reset, setDay, change(v:View){current=v;reset()},motion(v:boolean){moving=v;wake()},
   zoom(f:number){camera.position.sub(orbit.target);camera.position.setLength(T.MathUtils.clamp(camera.position.length()*f,orbit.minDistance,23)).add(orbit.target);orbit.update();wake()},
   destroy(){
     cancelAnimationFrame(raf);el.removeEventListener('pointerup',up);el.removeEventListener('pointerdown',down);observer.disconnect();resize.disconnect();orbit.dispose()
     document.removeEventListener('visibilitychange',wake)
     scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.LineSegments||o instanceof T.Points){o.geometry.dispose();o.material.dispose()}})
     renderer.dispose();renderer.domElement.remove()
   }
 }
}
